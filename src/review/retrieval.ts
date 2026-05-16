import { config } from "../config.js";
import { embedText } from "../rag/embedding.js";
import { searchQdrant } from "../rag/qdrant.js";
import type { FileAstSummary, PullRequestFile, RetrievalHit } from "./types.js";

export async function retrieveCodeContext(
  files: PullRequestFile[],
  ast: FileAstSummary[],
): Promise<RetrievalHit[]> {
  const query = buildRetrievalQuery(files, ast);
  if (!query.trim()) return [];

  const [lexicalHits, qdrantHits] = await Promise.all([
    Promise.resolve(localContextHints(files, ast)),
    tryQdrantSearch(query),
  ]);
  const hits = [...lexicalHits, ...qdrantHits].slice(0, 20);

  return rerank(query, hits);
}

function buildRetrievalQuery(files: PullRequestFile[], ast: FileAstSummary[]): string {
  return [
    files.map((file) => file.filename).join("\n"),
    ast
      .flatMap((file) => file.changedSymbols.map((symbol) => `${file.filename} ${symbol.name}`))
      .join("\n"),
  ].join("\n");
}

function localContextHints(files: PullRequestFile[], ast: FileAstSummary[]): RetrievalHit[] {
  const imports = ast.flatMap((file) =>
    file.imports.map((source) => ({
      id: `${file.filename}:${source}`,
      score: 0.45,
      text: `Changed file ${file.filename} imports ${source}. Review dependency boundaries and side effects around this import.`,
      source: "ast-imports",
      metadata: { filename: file.filename, import: source },
    })),
  );

  const testHints = files
    .filter((file) => !/\b(test|spec)\.[cm]?[tj]sx?$|__tests__/i.test(file.filename))
    .map((file) => ({
      id: `${file.filename}:tests`,
      score: 0.3,
      text: `If ${file.filename} changes behavior, look for nearby unit or integration tests that should move with it.`,
      source: "local-policy",
      metadata: { filename: file.filename },
    }));

  return [...imports, ...testHints].slice(0, 10);
}

async function tryQdrantScroll(query: string): Promise<RetrievalHit[]> {
  try {
    const response = await fetch(
      `${config.QDRANT_URL.replace(/\/+$/, "")}/collections/${config.QDRANT_COLLECTION}/points/scroll`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(config.QDRANT_API_KEY ? { "api-key": config.QDRANT_API_KEY } : {}),
        },
        body: JSON.stringify({
          limit: 10,
          with_payload: true,
          with_vector: false,
          filter: {
            must: [
              {
                key: "kind",
                match: { any: ["architecture", "review-policy", "code-owner-note"] },
              },
            ],
          },
        }),
        signal: AbortSignal.timeout(800),
      },
    );

    if (!response.ok) return [];

    const data = (await response.json()) as {
      result?: {
        points?: Array<{
          id: string | number;
          payload?: { text?: string; source?: string; [key: string]: unknown };
        }>;
      };
    };

    return (data.result?.points ?? [])
      .map((point) => ({
        id: String(point.id),
        score: scorePayload(query, point.payload?.text ?? ""),
        text: point.payload?.text ?? "",
        source: point.payload?.source,
        metadata: point.payload,
      }))
      .filter((hit) => hit.text);
  } catch {
    return [];
  }
}

async function tryQdrantSearch(query: string): Promise<RetrievalHit[]> {
  try {
    const vector = await embedText(query);
    const hits = await searchQdrant(vector);
    if (hits.length) return hits;
  } catch {
    return tryQdrantScroll(query);
  }

  return tryQdrantScroll(query);
}

async function rerank(query: string, hits: RetrievalHit[]): Promise<RetrievalHit[]> {
  if (!config.BGE_RERANK_URL || hits.length < 2) {
    return hits.sort((a, b) => b.score - a.score);
  }

  try {
    const response = await fetch(config.BGE_RERANK_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        query,
        documents: hits.map((hit) => hit.text),
      }),
      signal: AbortSignal.timeout(1200),
    });

    if (!response.ok) return hits.sort((a, b) => b.score - a.score);

    const data = (await response.json()) as {
      scores?: number[];
      results?: Array<{ index: number; relevance_score: number }>;
    };

    if (data.scores?.length === hits.length) {
      return hits
        .map((hit, index) => ({ ...hit, score: data.scores?.[index] ?? hit.score }))
        .sort((a, b) => b.score - a.score);
    }

    if (data.results?.length) {
      return data.results
        .map((result) => ({ ...hits[result.index], score: result.relevance_score }))
        .filter((hit): hit is RetrievalHit => Boolean(hit))
        .sort((a, b) => b.score - a.score);
    }
  } catch {
    return hits.sort((a, b) => b.score - a.score);
  }

  return hits.sort((a, b) => b.score - a.score);
}

function scorePayload(query: string, text: string): number {
  const queryTokens = new Set(query.toLowerCase().split(/\W+/).filter(Boolean));
  const textTokens = new Set(text.toLowerCase().split(/\W+/).filter(Boolean));
  let overlap = 0;
  for (const token of queryTokens) {
    if (textTokens.has(token)) overlap += 1;
  }
  return overlap / Math.max(queryTokens.size, 1);
}
