import { indexRepository } from "../src/rag/indexer.js";

const args = process.argv.slice(2);
const dryRun =
  args.includes("--dry-run") || args.includes("--check-only") || args.includes("check-only");
const root =
  args.find(
    (arg) => arg !== "--dry-run" && arg !== "--check-only" && arg !== "check-only",
  ) ?? process.cwd();

try {
  const result = await indexRepository({ root, dryRun });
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
