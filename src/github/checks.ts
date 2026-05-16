import type { ReviewFinding, ReviewResult } from "../review/types.js";

// GitHub Checks annotation 支持 notice / warning / failure 三档展示。
export type CheckAnnotationLevel = "notice" | "warning" | "failure";
export type CheckConclusion = "success" | "neutral" | "action_required";

export interface CheckRunAnnotation {
  path: string;
  start_line: number;
  end_line: number;
  annotation_level: CheckAnnotationLevel;
  message: string;
  title: string;
  raw_details?: string;
}

export function buildCheckRunAnnotations(
  findings: ReviewFinding[],
): CheckRunAnnotation[] {
  // GitHub 对 annotations 数量有限制，这里最多取 50 条，避免一次 Review 太大。
  return findings
    .filter((finding) => finding.line)
    .slice(0, 50)
    .map((finding) => ({
      path: finding.file,
      start_line: finding.line as number,
      end_line: finding.line as number,
      annotation_level: annotationLevelFor(finding.severity),
      title: truncate(finding.title, 255),
      message: truncate(finding.body, 64000),
      raw_details: finding.suggestion
        ? truncate(`建议：${finding.suggestion}`, 64000)
        : undefined,
    }));
}

export function checkConclusionFor(result: ReviewResult): CheckConclusion {
  if (!result.findings.length) return "success";

  // high / critical 代表需要人处理；medium 以下只给 neutral，避免阻塞合并。
  const hasBlockingFinding = result.findings.some((finding) =>
    finding.severity === "critical" || finding.severity === "high",
  );
  return hasBlockingFinding ? "action_required" : "neutral";
}

export function checkSummaryFor(result: ReviewResult): string {
  // 统计不同严重级别的数量，让 Checks 页面一眼能看到风险分布。
  const counts = result.findings.reduce<Record<string, number>>((acc, finding) => {
    acc[finding.severity] = (acc[finding.severity] ?? 0) + 1;
    return acc;
  }, {});

  const countText = Object.entries(counts)
    .map(([severity, count]) => `${severity}: ${count}`)
    .join(", ");

  return [
    result.summary,
    "",
    `已审查文件数：${result.filesReviewed}`,
    countText ? `Finding 统计：${countText}` : "未发现 finding。",
  ].join("\n");
}

function annotationLevelFor(severity: ReviewFinding["severity"]): CheckAnnotationLevel {
  if (severity === "critical" || severity === "high") return "failure";
  if (severity === "medium") return "warning";
  return "notice";
}

function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  return value.slice(0, maxLength - 1).trimEnd() + "…";
}
