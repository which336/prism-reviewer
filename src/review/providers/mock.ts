import { extractAddedLines } from "../diff.js";
import type { PullRequestFile, ReviewFinding } from "../types.js";
import type { ModelClient, ModelCompleteInput } from "./types.js";

// 没有模型 Key 时使用的本地规则审查器。
// 它让项目在离线环境也能演示完整流程，但不能替代真实 LLM。
export class HeuristicReviewClient implements ModelClient {
  async complete(input: ModelCompleteInput): Promise<string> {
    return JSON.stringify(reviewFromPrompt(input.messages.at(-1)?.content ?? ""), null, 2);
  }

  async *stream(input: ModelCompleteInput): AsyncIterable<string> {
    yield await this.complete(input);
  }
}

function reviewFromPrompt(prompt: string): { summary: string; findings: ReviewFinding[] } {
  const files = extractFilesFromPrompt(prompt);
  const findings: ReviewFinding[] = [];

  // 简单扫描新增行，命中 eval / console / any / TODO 等规则时生成 finding。
  for (const file of files) {
    for (const added of extractAddedLines(file.patch)) {
      const text = added.text;
      if (/\beval\s*\(/.test(text)) {
        findings.push({
          file: file.filename,
          line: added.line,
          severity: "high",
          title: "Avoid eval on reviewed code paths",
          body: "The added code evaluates a string as executable code. That makes injection bugs likely unless the input is fully trusted and constrained.",
          suggestion: "Replace eval with a typed parser or an explicit command map.",
        });
      }

      if (/\bconsole\.(log|debug|trace)\s*\(/.test(text)) {
        findings.push({
          file: file.filename,
          line: added.line,
          severity: "low",
          title: "Debug logging left in the diff",
          body: "The diff adds console logging. In services and libraries this usually creates noisy logs or leaks runtime data.",
          suggestion: "Use the project logger with an appropriate level, or remove the log.",
        });
      }

      if (/\bas\s+any\b|:\s*any\b/.test(text)) {
        findings.push({
          file: file.filename,
          line: added.line,
          severity: "medium",
          title: "Type safety is being bypassed",
          body: "The change introduces any-typed code. That hides contract drift from the compiler and makes review harder.",
          suggestion: "Model the expected shape with a narrow interface, zod schema, or a generic parameter.",
        });
      }

      if (/\bTODO\b|\bFIXME\b/i.test(text)) {
        findings.push({
          file: file.filename,
          line: added.line,
          severity: "nit",
          title: "Unresolved TODO in new code",
          body: "The new code carries an unresolved note. It should either be tracked in an issue or handled before merge.",
        });
      }
    }
  }

  return {
    summary:
      findings.length > 0
        ? `Found ${findings.length} review comments from deterministic local heuristics.`
        : "No blocking issues found by deterministic local heuristics.",
    findings,
  };
}

function extractFilesFromPrompt(prompt: string): PullRequestFile[] {
  // mock 客户端复用真实 prompt，从里面提取上下文 JSON。
  const marker = "```json\n";
  const start = prompt.indexOf(marker);
  const end = prompt.lastIndexOf("\n```");
  if (start < 0 || end < start) return [];

  try {
    const data = JSON.parse(prompt.slice(start + marker.length, end)) as {
      files?: PullRequestFile[];
    };
    return data.files ?? [];
  } catch {
    return [];
  }
}
