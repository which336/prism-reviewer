import { config } from "../config.js";
import { diffSizeScore } from "./diff.js";
import type { FileAstSummary, ModelTask, PullRequestFile, RoutedModel } from "./types.js";

export function routeModel(
  task: ModelTask,
  files: PullRequestFile[],
  ast: FileAstSummary[],
): RoutedModel {
  const totalDelta = diffSizeScore(files);
  const touchesSecuritySensitiveCode = ast.some((file) =>
    file.imports.some((source) =>
      /auth|jwt|crypto|passport|session|permission|acl|oauth/i.test(source),
    ),
  );
  const hasAnthropic = Boolean(config.ANTHROPIC_API_KEY);
  const hasDeepSeek = Boolean(config.DEEPSEEK_API_KEY);
  const hasQwen = Boolean(config.QWEN_API_KEY);

  if (!hasAnthropic && !hasDeepSeek && !hasQwen) {
    return {
      provider: "mock",
      model: "local-heuristic-reviewer",
      reason: "未配置模型 API Key，使用本地确定性规则审查。",
      maxTokens: 4096,
    };
  }

  if ((task === "security" || touchesSecuritySensitiveCode) && hasAnthropic) {
    return {
      provider: "anthropic",
      model: config.DEFAULT_DEEP_MODEL,
      reason: "改动触达安全敏感代码，路由到推理能力更强的模型。",
      maxTokens: 8192,
    };
  }

  if (totalDelta > 1200 && hasQwen) {
    return {
      provider: "qwen",
      model: "qwen-plus",
      reason: "大体量 diff 路由到长上下文且成本可控的模型。",
      maxTokens: 8192,
    };
  }

  if (task === "deep-review" && hasAnthropic) {
    return {
      provider: "anthropic",
      model: config.DEFAULT_DEEP_MODEL,
      reason: "深度 Review 优先使用推理能力更强的模型。",
      maxTokens: 8192,
    };
  }

  if (hasDeepSeek) {
    return {
      provider: "deepseek",
      model: config.DEFAULT_FAST_MODEL,
      reason: "普通 PR 默认使用快速审查模型。",
      maxTokens: 4096,
    };
  }

  if (hasQwen) {
    return {
      provider: "qwen",
      model: "qwen-plus",
      reason: "使用已配置的 OpenAI 兼容模型作为兜底路由。",
      maxTokens: 4096,
    };
  }

  return {
    provider: "anthropic",
    model: config.DEFAULT_DEEP_MODEL,
    reason: "当前只配置了 Anthropic 凭证。",
    maxTokens: 8192,
  };
}
