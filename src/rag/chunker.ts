import { statSync } from "node:fs";
import { extname, relative } from "node:path";

export interface IndexableFile {
  absolutePath: string;
  relativePath: string;
  kind: IndexedDocumentKind;
}

export type IndexedDocumentKind =
  | "architecture"
  | "review-policy"
  | "code"
  | "readme"
  | "config"
  | "doc";

export interface TextChunk {
  id: string;
  path: string;
  kind: IndexedDocumentKind;
  chunkIndex: number;
  startLine: number;
  endLine: number;
  text: string;
}

const DEFAULT_IGNORES = [
  ".git",
  "node_modules",
  "dist",
  "coverage",
  ".next",
  ".turbo",
  ".cache",
  "dev-server.log",
  "dev-server.err.log",
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
];

const INDEXABLE_EXTENSIONS = new Set([
  ".md",
  ".mdx",
  ".txt",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".json",
  ".yml",
  ".yaml",
]);

export function shouldIndexPath(path: string): boolean {
  const normalized = path.replace(/\\/g, "/");
  if (DEFAULT_IGNORES.some((part) => normalized.split("/").includes(part))) return false;
  return INDEXABLE_EXTENSIONS.has(extname(path).toLowerCase());
}

export function classifyIndexedFile(relativePath: string): IndexedDocumentKind {
  const normalized = relativePath.replace(/\\/g, "/").toLowerCase();
  if (normalized === "readme.md") return "readme";
  if (normalized.includes("architecture")) return "architecture";
  if (normalized.includes("policy") || normalized.includes("review")) return "review-policy";
  if (normalized.startsWith("src/") || normalized.startsWith("scripts/")) return "code";
  if (normalized.endsWith(".json") || normalized.endsWith(".yml") || normalized.endsWith(".yaml")) {
    return "config";
  }
  return "doc";
}

export function toIndexableFile(root: string, absolutePath: string): IndexableFile | undefined {
  if (!shouldIndexPath(absolutePath)) return undefined;
  const size = statSync(absolutePath).size;
  if (size > 512_000) return undefined;

  const relativePath = relative(root, absolutePath).replace(/\\/g, "/");
  return {
    absolutePath,
    relativePath,
    kind: classifyIndexedFile(relativePath),
  };
}

export function chunkTextFile(file: IndexableFile, content: string): TextChunk[] {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const chunks: TextChunk[] = [];
  const maxChars = 2800;
  const overlapLines = 8;
  let cursor = 0;
  let chunkIndex = 0;

  while (cursor < lines.length) {
    let end = cursor;
    let size = 0;

    while (end < lines.length && size + lines[end].length + 1 <= maxChars) {
      size += lines[end].length + 1;
      end += 1;
    }

    if (end === cursor) end += 1;

    const selected = lines.slice(cursor, end);
    const text = selected.join("\n").trim();
    if (text) {
      chunks.push({
        id: `${file.relativePath}#${chunkIndex}`,
        path: file.relativePath,
        kind: file.kind,
        chunkIndex,
        startLine: cursor + 1,
        endLine: end,
        text,
      });
      chunkIndex += 1;
    }

    if (end >= lines.length) break;
    cursor = Math.max(end - overlapLines, cursor + 1);
  }

  return chunks;
}
