import { describe, expect, it } from "vitest";
import { summarizeFileAst } from "../src/review/ast.js";

// 验证 AST 摘要能从 TypeScript 文件里提取 import、类和方法。
describe("AST summary", () => {
  it("extracts changed TypeScript symbols", () => {
    const content = [
      "import { z } from 'zod';",
      "",
      "export function parseUser(input: unknown) {",
      "  return z.object({ id: z.string() }).parse(input);",
      "}",
      "",
      "export class UserService {",
      "  findUser(id: string) {",
      "    return id;",
      "  }",
      "}",
    ].join("\n");

    const summary = summarizeFileAst({
      filename: "src/user.ts",
      status: "modified",
      additions: 1,
      deletions: 0,
      changes: 1,
      content,
      patch: [
        "@@ -6,6 +6,6 @@ export class UserService {",
        " export class UserService {",
        "   findUser(id: string) {",
        "+    console.log(id);",
        "     return id;",
      ].join("\n"),
    });

    expect(summary.parseOk).toBe(true);
    expect(summary.imports).toEqual(["zod"]);
    expect(summary.changedSymbols.map((symbol) => symbol.name)).toContain("UserService");
    expect(summary.changedSymbols.map((symbol) => symbol.name)).toContain("findUser");
  });
});
