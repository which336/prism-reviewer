import type { LlmMessage } from "../types.js";
import type { ModelClient, ModelCompleteInput } from "./types.js";

interface AnthropicOptions {
  apiKey: string;
}

export class AnthropicClient implements ModelClient {
  constructor(private readonly options: AnthropicOptions) {}

  async complete(input: ModelCompleteInput): Promise<string> {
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
    yield await this.complete(input);
  }
}

function splitSystemMessage(messages: LlmMessage[]): {
  system: string;
  messages: Array<{ role: "user" | "assistant"; content: string }>;
} {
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
