import { config } from "../config.js";
import { diffSizeScore } from "./diff.js";
import type { FileAstSummary, ModelTask, PullRequestFile, RoutedModel } from "./types.js";

// 根据任务类型、diff 大小、AST 里 import 的依赖，决定用哪个模型。
export function routeModel(
  task: ModelTask,
  files: PullRequestFile[],
  ast: FileAstSummary[],
): RoutedModel {
  const totalDelta = diffSizeScore(files);
  // 如果改动文件 import 了认证、加密、权限等依赖，就认为安全敏感。
  const touchesSecuritySensitiveCode = ast.some((file) =>
    file.imports.some((source) =>
      /auth|jwt|crypto|passport|session|permission|acl|oauth/i.test(source),
    ),
  );
  const hasAnthropic = Boolean(config.ANTHROPIC_API_KEY);
  const hasDeepSeek = Boolean(config.DEEPSEEK_API_KEY);
  const hasQwen = Boolean(config.QWEN_API_KEY);

  // 没有任何模型 Key 时，走本地规则，保证项目仍然可以离线演示。
  if (!hasAnthropic && !hasDeepSeek && !hasQwen) {
    return {
      provider: "mock",
      model: "local-heuristic-reviewer",
      reason: "未配置模型 API Key，使用本地确定性规则审查。",
      maxTokens: 4096,
    };
  }

  // 安全敏感代码优先使用更强推理模型。
  if ((task === "security" || touchesSecuritySensitiveCode) && hasAnthropic) {
    return {
      provider: "anthropic",
      model: config.DEFAULT_DEEP_MODEL,
      reason: "改动触达安全敏感代码，路由到推理能力更强的模型。",
      maxTokens: 8192,
    };
  }

  // 大 diff 如果有 Qwen，就走长上下文更友好的模型。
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

  // 默认优先 DeepSeek，成本低，适合普通 PR。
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
