import { createHmac, timingSafeEqual } from "node:crypto";
import { config } from "../config.js";
import { createRunId } from "../review/workflow.js";
import type { ReviewRequest } from "../review/types.js";

// 这些 PR action 会触发审查；其他 action 比如 labeled、assigned 没必要跑模型。
const REVIEWABLE_ACTIONS = new Set([
  "opened",
  "reopened",
  "ready_for_review",
  "synchronize",
]);

export function verifyGitHubSignature(rawBody: Buffer, signatureHeader?: string): boolean {
  if (!config.GITHUB_WEBHOOK_SECRET || !signatureHeader) return false;

  const expected = createGitHubSignature(rawBody, config.GITHUB_WEBHOOK_SECRET);

  const actualBuffer = Buffer.from(signatureHeader);
  const expectedBuffer = Buffer.from(expected);
  // timingSafeEqual 用来避免签名比较时泄露时间侧信道。
  return (
    actualBuffer.length === expectedBuffer.length &&
    timingSafeEqual(actualBuffer, expectedBuffer)
  );
}

export function createGitHubSignature(rawBody: Buffer, secret: string): string {
  return `sha256=${createHmac("sha256", secret).update(rawBody).digest("hex")}`;
}

export function reviewRequestFromGitHubWebhook(
  eventName: string | undefined,
  payload: GitHubPullRequestPayload,
): ReviewRequest | undefined {
  // 把 GitHub 原始 payload 转成项目内部统一的 ReviewRequest。
  if (eventName === "ping") return undefined;
  if (eventName !== "pull_request") return undefined;
  if (!REVIEWABLE_ACTIONS.has(payload.action)) return undefined;
  if (payload.pull_request.draft) return undefined;

  return {
    id: createRunId("gh"),
    source: "github",
    target: {
      owner: payload.repository.owner.login,
      repo: payload.repository.name,
      pullNumber: payload.pull_request.number,
      headSha: payload.pull_request.head.sha,
      baseSha: payload.pull_request.base.sha,
      installationId: payload.installation?.id,
    },
  };
}

export interface GitHubPullRequestPayload {
  action: string;
  installation?: { id: number };
  repository: {
    name: string;
    owner: { login: string };
  };
  pull_request: {
    number: number;
    draft?: boolean;
    head: { sha: string };
    base: { sha: string };
  };
}
