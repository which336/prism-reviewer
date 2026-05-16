import { createHash } from "node:crypto";
import { config } from "../config.js";

// 统一 embedding 入口：可以走 Qwen，也可以走本地 hash embedding。
export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (!texts.length) return [];

  if (config.EMBEDDING_PROVIDER === "qwen") {
    return embedWithQwen(texts);
  }

  return texts.map((text) => hashEmbedding(text, config.EMBEDDING_DIMENSIONS));
}

export async function embedText(text: string): Promise<number[]> {
  const [embedding] = await embedTexts([text]);
  return embedding ?? hashEmbedding(text, config.EMBEDDING_DIMENSIONS);
}

// hash embedding 不需要外部 API，适合低成本演示和本地验证。
// 它不是语义模型，但能把相同/相近 token 映射到稳定向量，支持基础检索。
export function hashEmbedding(text: string, dimensions: number): number[] {
  const vector = new Array<number>(dimensions).fill(0);
  const tokens = text.toLowerCase().split(/[^\p{L}\p{N}_]+/u).filter(Boolean);

  for (const token of tokens) {
    const digest = createHash("sha256").update(token).digest();
    const index = digest.readUInt32BE(0) % dimensions;
    const sign = digest[4] % 2 === 0 ? 1 : -1;
    vector[index] += sign * (1 + Math.log(token.length));
  }

  // 归一化向量，方便 Qdrant 用 cosine distance 计算相似度。
  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  if (!norm) return vector;
  return vector.map((value) => Number((value / norm).toFixed(8)));
}

async function embedWithQwen(texts: string[]): Promise<number[][]> {
  if (!config.QWEN_API_KEY) {
    throw new Error("EMBEDDING_PROVIDER=qwen 时必须配置 QWEN_API_KEY。");
  }

  // DashScope 兼容 OpenAI embeddings 接口，所以这里可以用统一 HTTP 调用。
  const endpoint = `${config.QWEN_BASE_URL.replace(/\/+$/, "")}/embeddings`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      authorization: `Bearer ${config.QWEN_API_KEY}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: config.DEFAULT_EMBED_MODEL,
      input: texts,
      dimensions: config.EMBEDDING_DIMENSIONS,
    }),
  });

  if (!response.ok) {
    throw new Error(`Qwen embedding failed: ${response.status} ${await response.text()}`);
  }

  const data = (await response.json()) as {
    data?: Array<{ embedding?: number[] }>;
  };

  const embeddings = data.data?.map((item) => item.embedding ?? []) ?? [];
  if (embeddings.length !== texts.length) {
    throw new Error("Qwen embedding 返回数量和请求数量不一致。");
  }

  return embeddings;
}
