import { randomUUID } from "node:crypto";
import type { ReviewRequest, ReviewResult } from "./types.js";
import {
  executeReviewWorkflowGraph,
  type ReviewWorkflowDependencies,
} from "./workflow-graph.js";

export type { ReviewWorkflowDependencies } from "./workflow-graph.js";

// 每次 Review 都有独立 runId，SSE 和日志都靠它串起来。
export function createRunId(prefix = "run"): string {
  return `${prefix}_${randomUUID()}`;
}

// 对外暴露的 Review 主入口。真正的步骤定义在 workflow-graph.ts。
export async function runReviewWorkflow(
  request: ReviewRequest,
  dependencies: ReviewWorkflowDependencies = {},
): Promise<ReviewResult> {
  return executeReviewWorkflowGraph(request, dependencies);
}
