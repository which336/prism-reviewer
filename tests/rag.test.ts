import { describe, expect, it } from "vitest";
import { classifyIndexedFile, chunkTextFile, shouldIndexPath } from "../src/rag/chunker.js";
import { hashEmbedding } from "../src/rag/embedding.js";

// 验证 RAG 索引的文件过滤、分类、切块和本地 hash embedding。
describe("RAG indexer", () => {
  it("过滤不该索引的路径", () => {
    expect(shouldIndexPath("src/review/workflow.ts")).toBe(true);
    expect(shouldIndexPath("docs/architecture.md")).toBe(true);
    expect(shouldIndexPath("node_modules/pkg/index.js")).toBe(false);
    expect(shouldIndexPath("dist/index.js")).toBe(false);
    expect(shouldIndexPath("package-lock.json")).toBe(false);
  });

  it("给文件分类", () => {
    expect(classifyIndexedFile("README.md")).toBe("readme");
    expect(classifyIndexedFile("docs/architecture.md")).toBe("architecture");
    expect(classifyIndexedFile("src/server.ts")).toBe("code");
  });

  it("按行切分文本块", () => {
    const chunks = chunkTextFile(
      {
        absolutePath: "/repo/docs/a.md",
        relativePath: "docs/a.md",
        kind: "doc",
      },
      Array.from({ length: 120 }, (_, index) => `line ${index + 1}`).join("\n"),
    );

    expect(chunks.length).toBeGreaterThan(0);
    expect(chunks[0]).toMatchObject({
      path: "docs/a.md",
      chunkIndex: 0,
      startLine: 1,
    });
  });

  it("生成确定性 hash embedding", () => {
    const first = hashEmbedding("代码审查 security auth", 32);
    const second = hashEmbedding("代码审查 security auth", 32);

    expect(first).toEqual(second);
    expect(first).toHaveLength(32);
    expect(Math.sqrt(first.reduce((sum, value) => sum + value * value, 0))).toBeCloseTo(1);
  });
});
