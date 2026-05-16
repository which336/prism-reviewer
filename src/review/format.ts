import { z } from "zod";
import type { ReviewFinding, ReviewResult } from "./types.js";

// 模型必须返回的 finding 结构。zod 会帮我们验证模型输出是否合规。
const findingSchema = z.object({
  file: z.string(),
  line: z.number().int().positive().optional(),
  severity: z.enum(["critical", "high", "medium", "low", "nit"]),
  title: z.string(),
  body: z.string(),
  suggestion: z.string().optional(),
});

const resultSchema = z.object({
  summary: z.string(),
  findings: z.array(findingSchema).default([]),
});

export function parseReviewJson(raw: string): Pick<ReviewResult, "summary" | "findings"> {
  const json = extractJson(raw);
  if (!json) {
    // 模型偶尔会不按 JSON 返回；这时保留前 1000 字作为总结，避免整次失败。
    return {
      summary: raw.trim().slice(0, 1000) || "模型返回了空结果。",
      findings: [],
    };
  }

  const parsed = resultSchema.safeParse(JSON.parse(json));
  if (!parsed.success) {
    return {
      summary: "模型返回结果不符合 Review JSON 结构。",
      findings: [],
    };
  }

  return parsed.data;
}

// 把结构化结果排版成 PR Conversation 页面的一条 Markdown 评论。
export function formatGitHubComment(result: ReviewResult): string {
  const lines = [
    "## Prism Reviewer",
    "",
    result.summary,
    "",
    `已审查文件数：${result.filesReviewed}`,
  ];

  if (!result.findings.length) {
    return [...lines, "", "未发现阻塞性问题。"].join("\n");
  }

  lines.push("", "### 问题列表");
  for (const finding of result.findings) {
    lines.push(
      "",
      `- **${finding.severity.toUpperCase()}** ${finding.file}${finding.line ? `:${finding.line}` : ""} - ${finding.title}`,
      `  ${finding.body}`,
    );
    if (finding.suggestion) {
      lines.push(`  建议：${finding.suggestion}`);
    }
  }

  return lines.join("\n");
}

// 简短列表格式，适合日志或未来 Dashboard 使用。
export function findingsToMarkdown(findings: ReviewFinding[]): string {
  if (!findings.length) return "没有问题。";
  return findings
    .map((finding) => {
      const location = finding.line ? `${finding.file}:${finding.line}` : finding.file;
      return `- [${finding.severity}] ${location} ${finding.title}`;
    })
    .join("\n");
}

// 单条行内评论的格式。GitHub 会把它展示在 Files changed 的具体代码行下面。
export function formatInlineReviewComment(finding: ReviewFinding): string {
  const lines = [
    `**${finding.severity.toUpperCase()}：${finding.title}**`,
    "",
    finding.body,
  ];

  if (finding.suggestion) {
    lines.push("", `建议：${finding.suggestion}`);
  }

  return lines.join("\n");
}

function extractJson(raw: string): string | undefined {
  // 兼容三种常见输出：纯 JSON、```json fenced block、文本中夹着 JSON。
  const trimmed = raw.trim();
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) return trimmed;

  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
  if (fenced?.[1]) return fenced[1].trim();

  const first = raw.indexOf("{");
  const last = raw.lastIndexOf("}");
  if (first >= 0 && last > first) return raw.slice(first, last + 1);

  return undefined;
}
