import type { LlmMessage, RoutedModel } from "../types.js";

// 所有模型客户端都接收同一种输入，方便路由后统一调用。
export interface ModelCompleteInput {
  route: RoutedModel;
  messages: LlmMessage[];
  temperature?: number;
}

// 模型适配器接口：真实模型和本地 mock 都实现这两个方法。
export interface ModelClient {
  complete(input: ModelCompleteInput): Promise<string>;
  stream(input: ModelCompleteInput): AsyncIterable<string>;
}
