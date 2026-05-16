import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  createGitHubSignature,
  reviewRequestFromGitHubWebhook,
} from "../src/github/webhook.js";

// 验证 webhook 签名生成和 GitHub payload 到内部 ReviewRequest 的转换。
describe("GitHub webhook", () => {
  it("为 fixture 生成 sha256 签名", () => {
    const body = readFileSync("fixtures/github/pull_request.opened.json");

    expect(createGitHubSignature(body, "prism-dev-secret")).toMatch(/^sha256=[a-f0-9]{64}$/);
  });

  it("从 pull_request fixture 构造 ReviewRequest", () => {
    const payload = JSON.parse(
      readFileSync("fixtures/github/pull_request.opened.json", "utf8"),
    );
    const request = reviewRequestFromGitHubWebhook("pull_request", payload);

    expect(request?.source).toBe("github");
    expect(request?.target).toMatchObject({
      owner: "octo-org",
      repo: "demo-repo",
      pullNumber: 42,
      installationId: 123456,
    });
  });
});
