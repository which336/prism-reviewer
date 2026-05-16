import { createHash } from "node:crypto";
import { config } from "../config.js";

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

export function hashEmbedding(text: string, dimensions: number): number[] {
  const vector = new Array<number>(dimensions).fill(0);
  const tokens = text.toLowerCase().split(/[^\p{L}\p{N}_]+/u).filter(Boolean);

  for (const token of tokens) {
    const digest = createHash("sha256").update(token).digest();
    const index = digest.readUInt32BE(0) % dimensions;
    const sign = digest[4] % 2 === 0 ? 1 : -1;
    vector[index] += sign * (1 + Math.log(token.length));
  }

  const norm = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0));
  if (!norm) return vector;
  return vector.map((value) => Number((value / norm).toFixed(8)));
}

async function embedWithQwen(texts: string[]): Promise<number[][]> {
  if (!config.QWEN_API_KEY) {
    throw new Error("EMBEDDING_PROVIDER=qwen 时必须配置 QWEN_API_KEY。");
  }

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
