import { z } from "zod";
import type { ReviewFinding, ReviewResult } from "./types.js";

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

export function findingsToMarkdown(findings: ReviewFinding[]): string {
  if (!findings.length) return "没有问题。";
  return findings
    .map((finding) => {
      const location = finding.line ? `${finding.file}:${finding.line}` : finding.file;
      return `- [${finding.severity}] ${location} ${finding.title}`;
    })
    .join("\n");
}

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
  const trimmed = raw.trim();
  if (trimmed.startsWith("{") && trimmed.endsWith("}")) return trimmed;

  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
  if (fenced?.[1]) return fenced[1].trim();

  const first = raw.indexOf("{");
  const last = raw.lastIndexOf("}");
  if (first >= 0 && last > first) return raw.slice(first, last + 1);

  return undefined;
}
