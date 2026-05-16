import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { embedTexts } from "./embedding.js";
import { chunkTextFile, toIndexableFile, type TextChunk } from "./chunker.js";
import { ensureQdrantCollection, upsertChunksToQdrant } from "./qdrant.js";

// 仓库索引脚本的返回值，方便 CLI 打印和 CI 检查。
export interface IndexRepositoryResult {
  root: string;
  filesIndexed: number;
  chunksIndexed: number;
  dryRun: boolean;
}

export interface IndexRepositoryOptions {
  root?: string;
  dryRun?: boolean;
}

export async function indexRepository(
  options: IndexRepositoryOptions = {},
): Promise<IndexRepositoryResult> {
  const root = options.root ?? process.cwd();
  const absoluteRoot = resolve(root);
  const chunks: TextChunk[] = [];
  let filesIndexed = 0;

  // 遍历仓库，把可索引文件切成 chunk。
  for (const path of walkFiles(absoluteRoot)) {
    const file = toIndexableFile(absoluteRoot, path);
    if (!file) continue;

    const content = readFileSync(file.absolutePath, "utf8");
    const fileChunks = chunkTextFile(file, content);
    if (!fileChunks.length) continue;

    filesIndexed += 1;
    chunks.push(...fileChunks);
  }

  if (options.dryRun) {
    // dry-run 只统计文件和 chunk 数量，不写 Qdrant。
    return {
      root: absoluteRoot,
      filesIndexed,
      chunksIndexed: chunks.length,
      dryRun: true,
    };
  }

  await ensureQdrantCollection();

  // 分批 embedding + upsert，避免一次请求太大。
  for (let index = 0; index < chunks.length; index += 64) {
    const batch = chunks.slice(index, index + 64);
    const embeddings = await embedTexts(batch.map((chunk) => chunk.text));
    await upsertChunksToQdrant(batch, embeddings);
  }

  return {
    root: absoluteRoot,
    filesIndexed,
    chunksIndexed: chunks.length,
    dryRun: false,
  };
}

function* walkFiles(root: string): Generator<string> {
  // 简单递归遍历目录，跳过常见依赖、构建产物和覆盖率目录。
  for (const entry of readdirSync(root, { withFileTypes: true })) {
    const path = join(root, entry.name);
    if (entry.isDirectory()) {
      if ([".git", "node_modules", "dist", "coverage"].includes(entry.name)) continue;
      yield* walkFiles(path);
      continue;
    }

    if (entry.isFile()) yield path;
  }
}
