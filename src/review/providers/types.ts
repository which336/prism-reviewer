import type { LlmMessage, RoutedModel } from "../types.js";

export interface ModelCompleteInput {
  route: RoutedModel;
  messages: LlmMessage[];
  temperature?: number;
}

export interface ModelClient {
  complete(input: ModelCompleteInput): Promise<string>;
  stream(input: ModelCompleteInput): AsyncIterable<string>;
}
