import { config } from "../../config.js";
import type { RoutedModel } from "../types.js";
import type { ModelClient } from "./types.js";
import { AnthropicClient } from "./anthropic.js";
import { HeuristicReviewClient } from "./mock.js";
import { OpenAICompatibleClient } from "./openai-compatible.js";

// 根据模型路由结果创建具体客户端。
// DeepSeek / Qwen 走 OpenAI 兼容接口，Claude 走 Anthropic 原生接口。
export function createModelClient(route: RoutedModel): ModelClient {
  if (route.provider === "mock") return new HeuristicReviewClient();

  if (route.provider === "deepseek") {
    if (!config.DEEPSEEK_API_KEY) throw new Error("DEEPSEEK_API_KEY is required.");
    return new OpenAICompatibleClient({
      apiKey: config.DEEPSEEK_API_KEY,
      baseUrl: config.DEEPSEEK_BASE_URL,
    });
  }

  if (route.provider === "qwen") {
    if (!config.QWEN_API_KEY) throw new Error("QWEN_API_KEY is required.");
    return new OpenAICompatibleClient({
      apiKey: config.QWEN_API_KEY,
      baseUrl: config.QWEN_BASE_URL,
    });
  }

  if (!config.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is required.");
  return new AnthropicClient({ apiKey: config.ANTHROPIC_API_KEY });
}
