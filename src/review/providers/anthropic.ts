import type { LlmMessage } from "../types.js";
import type { ModelClient, ModelCompleteInput } from "./types.js";

interface AnthropicOptions {
  apiKey: string;
}

// Claude 的 API 和 OpenAI 不完全一样，所以单独做一个适配器。
export class AnthropicClient implements ModelClient {
  constructor(private readonly options: AnthropicOptions) {}

  async complete(input: ModelCompleteInput): Promise<string> {
    // Anthropic 把 system message 放在单独字段里，不放进 messages 数组。
    const { system, messages } = splitSystemMessage(input.messages);
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": this.options.apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: input.route.model,
        system,
        messages,
        max_tokens: input.route.maxTokens,
        temperature: input.temperature ?? 0.1,
      }),
    });

    if (!response.ok) {
      throw new Error(`Anthropic failed: ${response.status} ${await response.text()}`);
    }

    const data = (await response.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };
    return data.content?.map((part) => part.text ?? "").join("") ?? "";
  }

  async *stream(input: ModelCompleteInput): AsyncIterable<string> {
    // 这里先用非流式结果模拟 stream，外部调用方仍然能统一 for await。
    yield await this.complete(input);
  }
}

function splitSystemMessage(messages: LlmMessage[]): {
  system: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
} {
  // 把内部统一消息格式拆成 Anthropic 需要的 system + user/assistant messages。
  const system = messages
    .filter((message) => message.role === "system")
    .map((message) => message.content)
    .join("\n\n");

  return {
    system,
    messages: messages
      .filter(
        (message): message is { role: "user" | "assistant"; content: string } =>
          message.role !== "system",
      )
      .map((message) => ({
        role: message.role,
        content: message.content,
      })),
  };
}
