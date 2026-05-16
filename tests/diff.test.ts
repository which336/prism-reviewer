import { describe, expect, it } from "vitest";
import { extractAddedLines, parseChangedRanges } from "../src/review/diff.js";

// 验证 Git patch 解析逻辑，确保后续行内评论能落到正确的新行号。
describe("diff parsing", () => {
  it("tracks added line ranges in unified patches", () => {
    const patch = [
      "@@ -10,6 +10,8 @@ function demo() {",
      " const a = 1;",
      "+const b = 2;",
      "+const c = 3;",
      " return a;",
      "-console.log(a);",
      "+console.log(b);",
    ].join("\n");

    expect(parseChangedRanges(patch)).toEqual([
      { start: 11, end: 12 },
      { start: 14, end: 14 },
    ]);
    expect(extractAddedLines(patch)).toEqual([
      { line: 11, text: "const b = 2;" },
      { line: 12, text: "const c = 3;" },
      { line: 14, text: "console.log(b);" },
    ]);
  });
});
