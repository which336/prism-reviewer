import type { LlmMessage, RoutedModel } from "../types.js";
import type { ModelClient, ModelCompleteInput } from "./types.js";

interface OpenAICompatibleOptions {
  apiKey: string;
  baseUrl: string;
}

// DeepSeek 和 Qwen 都提供 OpenAI-compatible chat completions 接口。
export class OpenAICompatibleClient implements ModelClient {
  constructor(private readonly options: OpenAICompatibleOptions) {}

  async complete(input: ModelCompleteInput): Promise<string> {
    // 非流式调用，主要用于测试或未来同步场景。
    const response = await fetch(endpointFor(this.options.baseUrl), {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.options.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: input.route.model,
        messages: input.messages,
        temperature: input.temperature ?? 0.1,
        max_tokens: input.route.maxTokens,
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      throw new Error(
        `OpenAI-compatible provider failed: ${response.status} ${await response.text()}`,
      );
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content ?? "";
  }

  async *stream(input: ModelCompleteInput): AsyncIterable<string> {
    // 流式调用：读取 SSE 格式的 data: 行，并逐段 yield 文本。
    const response = await fetch(endpointFor(this.options.baseUrl), {
      method: "POST",
      headers: {
        authorization: `Bearer ${this.options.apiKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: input.route.model,
        messages: input.messages,
        temperature: input.temperature ?? 0.1,
        max_tokens: input.route.maxTokens,
        stream: true,
      }),
    });

    if (!response.ok || !response.body) {
      throw new Error(
        `OpenAI-compatible stream failed: ${response.status} ${await response.text()}`,
      );
    }

    const decoder = new TextDecoder();
    let buffer = "";

    // response.body 是 Web Stream；Node 22 可以直接 for await 读取。
    for await (const chunk of response.body) {
      buffer += decoder.decode(chunk, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const data = trimmed.slice("data:".length).trim();
        if (data === "[DONE]") return;

        const parsed = JSON.parse(data) as {
          choices?: Array<{ delta?: { content?: string } }>;
        };
        const content = parsed.choices?.[0]?.delta?.content;
        if (content) yield content;
      }
    }
  }
}

function endpointFor(baseUrl: string): string {
  // 允许用户填 https://api.xxx.com 或 https://api.xxx.com/v1，两种都兼容。
  const trimmed = baseUrl.replace(/\/+$/, "");
  if (trimmed.endsWith("/v1")) return `${trimmed}/chat/completions`;
  return `${trimmed}/v1/chat/completions`;
}

export function openAICompatibleMessages(messages: LlmMessage[]): LlmMessage[] {
  return messages;
}

export function assertOpenAICompatibleRoute(route: RoutedModel): void {
  if (route.provider !== "deepseek" && route.provider !== "qwen") {
    throw new Error(`Route ${route.provider} is not OpenAI-compatible.`);
  }
}
