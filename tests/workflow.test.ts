import { describe, expect, it } from "vitest";
import { runReviewWorkflow } from "../src/review/workflow.js";

describe("review workflow", () => {
  it("runs a local review without external model credentials", async () => {
    const result = await runReviewWorkflow({
      id: "test-run",
      source: "local",
      files: [
        {
          filename: "src/demo.ts",
          status: "modified",
          additions: 1,
          deletions: 0,
          changes: 1,
          content: "export function demo(input: string) {\n  return eval(input);\n}\n",
          patch: [
            "@@ -1,2 +1,3 @@",
            " export function demo(input: string) {",
            "+  console.log(input);",
            "+  return eval(input);",
            " }",
          ].join("\n"),
        },
      ],
    });

    expect(result.filesReviewed).toBe(1);
    expect(result.findings.map((finding) => finding.title)).toContain(
      "Avoid eval on reviewed code paths",
    );
    expect(result.findings.map((finding) => finding.title)).toContain(
      "Debug logging left in the diff",
    );
  });
});
