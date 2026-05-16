import { randomUUID } from "node:crypto";
import type { ReviewRequest, ReviewResult } from "./types.js";
import {
  executeReviewWorkflowGraph,
  type ReviewWorkflowDependencies,
} from "./workflow-graph.js";

export type { ReviewWorkflowDependencies } from "./workflow-graph.js";

export function createRunId(prefix = "run"): string {
  return `${prefix}_${randomUUID()}`;
}

export async function runReviewWorkflow(
  request: ReviewRequest,
  dependencies: ReviewWorkflowDependencies = {},
): Promise<ReviewResult> {
  return executeReviewWorkflowGraph(request, dependencies);
}
