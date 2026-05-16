import { indexRepository } from "../src/rag/indexer.js";

// CLI：把当前仓库或指定目录切块并写入 Qdrant。
const args = process.argv.slice(2);
const dryRun =
  args.includes("--dry-run") || args.includes("--check-only") || args.includes("check-only");
const root =
  args.find(
    (arg) => arg !== "--dry-run" && arg !== "--check-only" && arg !== "check-only",
  ) ?? process.cwd();

try {
  const result = await indexRepository({ root, dryRun });
  // 输出 JSON，方便 CI 或脚本读取。
  console.log(
    JSON.stringify(
      {
        ok: true,
        ...result,
      },
      null,
      2,
    ),
  );
} catch (error) {
  // CLI 失败时也输出结构化 JSON，并用 exit(1) 告诉调用方失败。
  console.error(
    JSON.stringify(
      {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      },
      null,
      2,
    ),
  );
  process.exit(1);
}
