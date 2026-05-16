import { describe, expect, it } from "vitest";
import { buildInlineReviewComments } from "../src/github/client.js";

// 验证只有落在 diff 新增行范围里的 finding 才会被转换为行内评论。
describe("GitHub inline review comments", () => {
  it("only creates inline comments for lines present in the patch", () => {
    const comments = buildInlineReviewComments(
      [
        {
          file: "src/demo.ts",
          line: 2,
          severity: "high",
          title: "Unsafe eval",
          body: "eval is unsafe here.",
        },
        {
          file: "src/demo.ts",
          line: 20,
          severity: "low",
          title: "Outside patch",
          body: "This line is not commentable on the GitHub diff.",
        },
      ],
      [
        {
          filename: "src/demo.ts",
          status: "modified",
          additions: 1,
          deletions: 0,
          changes: 1,
          patch: ["@@ -1,2 +1,3 @@", " export function demo() {", "+  eval(code);"].join(
            "\n",
          ),
        },
      ],
    );

    expect(comments).toEqual([
      expect.objectContaining({
        path: "src/demo.ts",
        line: 2,
        side: "RIGHT",
      }),
    ]);
  });
});
