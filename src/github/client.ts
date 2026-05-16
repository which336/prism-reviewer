import { Buffer } from "node:buffer";
import { createAppAuth } from "@octokit/auth-app";
import { Octokit } from "@octokit/rest";
import { config, normalizePrivateKey } from "../config.js";
import { parseChangedRanges } from "../review/diff.js";
import { formatGitHubComment, formatInlineReviewComment } from "../review/format.js";
import {
  buildCheckRunAnnotations,
  checkConclusionFor,
  checkSummaryFor,
} from "./checks.js";
import type {
  PullRequestFile,
  ReviewFinding,
  ReviewRequest,
  ReviewResult,
  ReviewTarget,
} from "../review/types.js";

export function octokitForInstallation(installationId: number): Octokit {
  if (!config.GITHUB_APP_ID || !config.GITHUB_PRIVATE_KEY) {
    throw new Error("GitHub App credentials are not configured.");
  }

  return new Octokit({
    authStrategy: createAppAuth,
    auth: {
      appId: config.GITHUB_APP_ID,
      privateKey: normalizePrivateKey(config.GITHUB_PRIVATE_KEY),
      installationId,
    },
  });
}

export async function loadPullRequestFiles(request: ReviewRequest): Promise<PullRequestFile[]> {
  const target = request.target;
  const installationId = target?.installationId;
  if (!target || !installationId) {
    throw new Error("GitHub review request is missing installationId.");
  }

  const octokit = octokitForInstallation(installationId);
  const files = await octokit.paginate(octokit.pulls.listFiles, {
    owner: target.owner,
    repo: target.repo,
    pull_number: target.pullNumber,
    per_page: 100,
  });

  return Promise.all(
    files.map(async (file) => ({
      filename: file.filename,
      status: file.status,
      additions: file.additions,
      deletions: file.deletions,
      changes: file.changes,
      patch: file.patch,
      previousFilename: file.previous_filename,
      content:
        file.status === "removed"
          ? undefined
          : await loadFileContent(octokit, target, file.filename),
    })),
  );
}

export async function publishPullRequestComment(
  request: ReviewRequest,
  body: string,
): Promise<void> {
  const target = request.target;
  const installationId = target?.installationId;
  if (!target || !installationId) {
    throw new Error("GitHub review request is missing installationId.");
  }

  const octokit = octokitForInstallation(installationId);

  await octokit.issues.createComment({
    owner: target.owner,
    repo: target.repo,
    issue_number: target.pullNumber,
    body,
  });
}

export async function publishPullRequestReview(
  request: ReviewRequest,
  result: ReviewResult,
  files: PullRequestFile[],
): Promise<void> {
  const target = request.target;
  const installationId = target?.installationId;
  if (!target || !installationId) {
    throw new Error("GitHub review request is missing installationId.");
  }

  const octokit = octokitForInstallation(installationId);
  const body = formatGitHubComment(result);
  const comments = buildInlineReviewComments(result.findings, files);

  await publishCheckRun(octokit, target, result);

  if (!comments.length) {
    await publishPullRequestComment(request, body);
    return;
  }

  try {
    await octokit.pulls.createReview({
      owner: target.owner,
      repo: target.repo,
      pull_number: target.pullNumber,
      commit_id: target.headSha,
      event: "COMMENT",
      body,
      comments,
    });
  } catch {
    // GitHub 对行内评论位置很严格；失败时降级为普通 PR 评论，避免整次 Review 丢失。
    await publishPullRequestComment(request, body);
  }
}

async function publishCheckRun(
  octokit: Octokit,
  target: ReviewTarget,
  result: ReviewResult,
): Promise<void> {
  try {
    await octokit.checks.create({
      owner: target.owner,
      repo: target.repo,
      name: "Prism Reviewer",
      head_sha: target.headSha,
      status: "completed",
      conclusion: checkConclusionFor(result),
      completed_at: new Date().toISOString(),
      output: {
        title: "Prism Reviewer 代码审查结果",
        summary: checkSummaryFor(result),
        annotations: buildCheckRunAnnotations(result.findings),
      },
    });
  } catch {
    // Checks 权限不是最低可用配置的一部分；失败时继续发布 PR Review 评论。
  }
}

export function buildInlineReviewComments(
  findings: ReviewFinding[],
  files: PullRequestFile[],
) {
  const fileByName = new Map(files.map((file) => [file.filename, file]));

  return findings
    .filter((finding) => finding.line)
    .filter((finding) => isLineInPatch(fileByName.get(finding.file), finding.line))
    .slice(0, 30)
    .map((finding) => ({
      path: finding.file,
      line: finding.line as number,
      side: "RIGHT" as const,
      body: formatInlineReviewComment(finding).slice(0, 6000),
    }));
}

async function loadFileContent(
  octokit: Octokit,
  target: ReviewTarget,
  path: string,
): Promise<string | undefined> {
  try {
    const response = await octokit.repos.getContent({
      owner: target.owner,
      repo: target.repo,
      path,
      ref: target.headSha,
    });

    if (Array.isArray(response.data) || response.data.type !== "file") {
      return undefined;
    }

    if (!("content" in response.data) || !response.data.content) {
      return undefined;
    }

    return Buffer.from(response.data.content, "base64").toString("utf8");
  } catch {
    return undefined;
  }
}

function isLineInPatch(file: PullRequestFile | undefined, line: number | undefined): boolean {
  if (!file || !line) return false;
  return parseChangedRanges(file.patch).some(
    (range) => line >= range.start && line <= range.end,
  );
}
