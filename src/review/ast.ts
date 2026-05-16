import { parse } from "@babel/parser";
import type {
  ChangedRange,
  CodeSymbol,
  FileAstSummary,
  PullRequestFile,
} from "./types.js";
import { extractAddedLines, parseChangedRanges } from "./diff.js";

const JS_TS_EXTENSIONS = new Set([
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
]);

// 对 PR 里每个文件做 AST 摘要。当前 JS/TS 会真正解析，其他语言走 fallback。
export function summarizeFilesAst(files: PullRequestFile[]): FileAstSummary[] {
  return files.map(summarizeFileAst);
}

export function summarizeFileAst(file: PullRequestFile): FileAstSummary {
  const language = detectLanguage(file.filename);
  const changedRanges = parseChangedRanges(file.patch);

  // GitHub 有时只给 patch，没有完整 content；这种情况下只能从 patch 里猜符号。
  if (!file.content) {
    return {
      filename: file.filename,
      language,
      changedRanges,
      changedSymbols: fallbackSymbols(file, changedRanges),
      imports: [],
      parseOk: false,
      fallbackReason: "content_unavailable",
    };
  }

  // 目前只对 JS/TS 做 Babel AST 解析；其他语言先保留语言名和 diff 范围。
  if (!JS_TS_EXTENSIONS.has(extensionOf(file.filename))) {
    return {
      filename: file.filename,
      language,
      changedRanges,
      changedSymbols: fallbackSymbols(file, changedRanges),
      imports: [],
      parseOk: false,
      fallbackReason: "unsupported_language",
    };
  }

  try {
    // Babel parser 负责把源码变成 AST 树，后面 walk 会遍历这棵树。
    const ast = parse(file.content, {
      sourceType: "unambiguous",
      errorRecovery: true,
      plugins: [
        "jsx",
        "typescript",
        "decorators",
        "classProperties",
        "classPrivateProperties",
        "classPrivateMethods",
        "dynamicImport",
        "importAssertions",
      ],
    });

    const imports = new Set<string>();
    const symbols: CodeSymbol[] = [];

    walk(ast as unknown as AstNode, (node) => {
      // import 会影响模型路由，例如 auth/crypto 相关 import 会触发安全敏感路径。
      if (node.type === "ImportDeclaration") {
        const source = getNestedString(node, ["source", "value"]);
        if (source) imports.add(source);
      }

      const symbol = symbolFromNode(node);
      if (symbol) symbols.push(symbol);
    });

    // 只保留和 diff 行号有交集的函数/类/变量，避免把整文件无关符号塞给模型。
    const changedSymbols = symbols
      .filter((symbol) => overlapsAny(symbol, changedRanges))
      .sort((a, b) => a.startLine - b.startLine)
      .slice(0, 80);

    return {
      filename: file.filename,
      language,
      changedRanges,
      changedSymbols,
      imports: [...imports].sort(),
      parseOk: true,
    };
  } catch (error) {
    return {
      filename: file.filename,
      language,
      changedRanges,
      changedSymbols: fallbackSymbols(file, changedRanges),
      imports: [],
      parseOk: false,
      fallbackReason: error instanceof Error ? error.message : "parse_failed",
    };
  }
}

function detectLanguage(filename: string): string {
  const ext = extensionOf(filename);
  const byExt: Record<string, string> = {
    ".js": "javascript",
    ".jsx": "javascript-react",
    ".mjs": "javascript",
    ".cjs": "javascript",
    ".ts": "typescript",
    ".tsx": "typescript-react",
    ".mts": "typescript",
    ".cts": "typescript",
    ".py": "python",
    ".go": "go",
    ".rs": "rust",
    ".java": "java",
    ".kt": "kotlin",
    ".cs": "csharp",
  };
  return byExt[ext] ?? "unknown";
}

function extensionOf(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot >= 0 ? filename.slice(dot).toLowerCase() : "";
}

function fallbackSymbols(file: PullRequestFile, changedRanges: ChangedRange[]): CodeSymbol[] {
  const addedLines = extractAddedLines(file.patch);
  const symbols: CodeSymbol[] = [];

  for (const line of addedLines) {
    // 不支持 AST 的场景，用简单正则从新增行里提取函数、类、变量名。
    const match =
      /^\s*(?:export\s+)?(?:async\s+)?function\s+([\w$]+)/.exec(line.text) ??
      /^\s*(?:export\s+)?class\s+([\w$]+)/.exec(line.text) ??
      /^\s*(?:const|let|var)\s+([\w$]+)\s*=/.exec(line.text);

    if (!match) continue;

    symbols.push({
      name: match[1] ?? "anonymous",
      kind: line.text.includes("class ") ? "class" : "function",
      startLine: line.line,
      endLine: line.line,
    });
  }

  if (symbols.length) return symbols;

  return changedRanges.slice(0, 20).map((range) => ({
    name: `changed lines ${range.start}-${range.end}`,
    kind: "unknown",
    startLine: range.start,
    endLine: range.end,
  }));
}

interface AstNode {
  type?: string;
  loc?: {
    start: { line: number };
    end: { line: number };
  };
  id?: { name?: string };
  key?: { name?: string; value?: string };
  [key: string]: unknown;
}

function symbolFromNode(node: AstNode): CodeSymbol | undefined {
  const loc = node.loc;
  if (!loc) return undefined;

  const startLine = loc.start.line;
  const endLine = loc.end.line;

  // 不同 AST 节点类型映射成统一 CodeSymbol，方便后续 prompt 处理。
  switch (node.type) {
    case "FunctionDeclaration":
      return {
        name: node.id?.name ?? "anonymous",
        kind: "function",
        startLine,
        endLine,
      };
    case "ClassDeclaration":
      return {
        name: node.id?.name ?? "AnonymousClass",
        kind: "class",
        startLine,
        endLine,
      };
    case "ClassMethod":
    case "ClassPrivateMethod":
    case "ObjectMethod":
      return {
        name: node.key?.name ?? node.key?.value ?? "anonymous_method",
        kind: "method",
        startLine,
        endLine,
      };
    case "VariableDeclaration": {
      const names = variableNames(node).join(", ");
      if (!names) return undefined;
      return {
        name: names,
        kind: "variable",
        startLine,
        endLine,
      };
    }
    case "ExportNamedDeclaration":
    case "ExportDefaultDeclaration":
      return {
        name: node.type === "ExportDefaultDeclaration" ? "default export" : "named export",
        kind: "export",
        startLine,
        endLine,
      };
    default:
      return undefined;
  }
}

function variableNames(node: AstNode): string[] {
  const declarations = Array.isArray(node.declarations) ? node.declarations : [];
  return declarations
    .map((declaration) => {
      if (!isObject(declaration)) return undefined;
      const id = declaration.id;
      if (!isObject(id)) return undefined;
      return typeof id.name === "string" ? id.name : undefined;
    })
    .filter((name): name is string => Boolean(name));
}

function overlapsAny(symbol: CodeSymbol, ranges: ChangedRange[]): boolean {
  if (!ranges.length) return true;
  return ranges.some(
    (range) => symbol.startLine <= range.end && symbol.endLine >= range.start,
  );
}

function walk(root: AstNode, visit: (node: AstNode) => void): void {
  const stack: AstNode[] = [root];

  // 用显式 stack 遍历，避免递归太深时栈溢出。
  while (stack.length) {
    const node = stack.pop();
    if (!node || !node.type) continue;
    visit(node);

    for (const [key, value] of Object.entries(node)) {
      if (key === "loc" || key === "start" || key === "end") continue;
      if (Array.isArray(value)) {
        for (const item of value) {
          if (isAstNode(item)) stack.push(item);
        }
      } else if (isAstNode(value)) {
        stack.push(value);
      }
    }
  }
}

function isAstNode(value: unknown): value is AstNode {
  return isObject(value) && typeof value.type === "string";
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getNestedString(obj: Record<string, unknown>, path: string[]): string | undefined {
  let current: unknown = obj;
  for (const part of path) {
    if (!isObject(current)) return undefined;
    current = current[part];
  }
  return typeof current === "string" ? current : undefined;
}
