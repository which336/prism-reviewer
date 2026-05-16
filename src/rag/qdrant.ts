import { createHash } from "node:crypto";
import { config } from "../config.js";
import type { RetrievalHit } from "../review/types.js";
import type { TextChunk } from "./chunker.js";

interface QdrantPoint {
  id: string;
  vector: number[];
  payload: Record<string, unknown>;
}

export async function ensureQdrantCollection(): Promise<void> {
  const exists = await qdrantFetch(`/collections/${config.QDRANT_COLLECTION}`, {
    method: "GET",
  });

  if (exists.ok) return;

  const created = await qdrantFetch(`/collections/${config.QDRANT_COLLECTION}`, {
    method: "PUT",
    body: JSON.stringify({
      vectors: {
        size: config.EMBEDDING_DIMENSIONS,
        distance: "Cosine",
      },
    }),
  });

  if (!created.ok) {
    throw new Error(`创建 Qdrant collection 失败：${created.status} ${await created.text()}`);
  }
}

export async function upsertChunksToQdrant(
  chunks: TextChunk[],
  embeddings: number[][],
): Promise<void> {
  if (chunks.length !== embeddings.length) {
    throw new Error("chunks 和 embeddings 数量不一致。");
  }

  const points: QdrantPoint[] = chunks.map((chunk, index) => ({
    id: uuidFromText(chunk.id),
    vector: embeddings[index],
    payload: {
      text: chunk.text,
      source: chunk.path,
      path: chunk.path,
      kind: chunk.kind,
      chunkIndex: chunk.chunkIndex,
      startLine: chunk.startLine,
      endLine: chunk.endLine,
      indexedAt: new Date().toISOString(),
    },
  }));

  for (let index = 0; index < points.length; index += 64) {
    const batch = points.slice(index, index + 64);
    const response = await qdrantFetch(
      `/collections/${config.QDRANT_COLLECTION}/points?wait=true`,
      {
        method: "PUT",
        body: JSON.stringify({ points: batch }),
      },
    );

    if (!response.ok) {
      throw new Error(`写入 Qdrant 失败：${response.status} ${await response.text()}`);
    }
  }
}

export async function searchQdrant(
  vector: number[],
  limit = config.QDRANT_SEARCH_LIMIT,
): Promise<RetrievalHit[]> {
  const response = await qdrantFetch(
    `/collections/${config.QDRANT_COLLECTION}/points/search`,
    {
      method: "POST",
      body: JSON.stringify({
        vector,
        limit,
        with_payload: true,
        with_vector: false,
      }),
      signal: AbortSignal.timeout(1500),
    },
  );

  if (!response.ok) return [];

  const data = (await response.json()) as {
    result?: Array<{
      id: string | number;
      score: number;
      payload?: { text?: string; source?: string; [key: string]: unknown };
    }>;
  };

  return (data.result ?? [])
    .map((point) => ({
      id: String(point.id),
      score: point.score,
      text: point.payload?.text ?? "",
      source: point.payload?.source,
      metadata: point.payload,
    }))
    .filter((hit) => hit.text);
}

export async function qdrantHealth(): Promise<boolean> {
  try {
    const response = await qdrantFetch("/collections", {
      method: "GET",
      signal: AbortSignal.timeout(1000),
    });
    return response.ok;
  } catch {
    return false;
  }
}

function qdrantFetch(path: string, init: RequestInit): Promise<Response> {
  return fetch(`${config.QDRANT_URL.replace(/\/+$/, "")}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(config.QDRANT_API_KEY ? { "api-key": config.QDRANT_API_KEY } : {}),
      ...init.headers,
    },
  });
}

function uuidFromText(text: string): string {
  const hex = createHash("sha256").update(text).digest("hex").slice(0, 32);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}
