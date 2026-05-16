// 这个文件只放类型定义，帮助你理解系统里各类数据长什么样。
// 运行时不会产生业务逻辑，但 TypeScript 会用这些类型帮我们检查错误。

export type ReviewSource = "github" | "local";

// GitHub PR 的目标信息：仓库、PR 编号、head commit、base commit、App installation。
export interface ReviewTarget {
  owner: string;
  repo: string;
  pullNumber: number;
  headSha: string;
  baseSha: string;
  installationId?: number;
}

export interface ReviewRequest {
  id: string;
  source: ReviewSource;
  target?: ReviewTarget;
  files?: PullRequestFile[];
}

// GitHub 返回的单个 PR 文件。patch 是 diff，content 是 head 版本完整文件内容。
export interface PullRequestFile {
  filename: string;
  status: "added" | "removed" | "modified" | "renamed" | "changed" | string;
  additions: number;
  deletions: number;
  changes: number;
  patch?: string;
  content?: string;
  previousFilename?: string;
}

// 一个 diff 中可评论的新行范围，例如第 10 到 12 行。
export interface ChangedRange {
  start: number;
  end: number;
}

// AST 摘要：告诉模型“这次改动命中了哪些符号、import 了哪些依赖”。
export interface FileAstSummary {
  filename: string;
  language: string;
  changedRanges: ChangedRange[];
  changedSymbols: CodeSymbol[];
  imports: string[];
  parseOk: boolean;
  fallbackReason?: string;
}

// 代码符号，例如函数、类、方法、变量。
export interface CodeSymbol {
  name: string;
  kind: "function" | "class" | "method" | "variable" | "export" | "unknown";
  startLine: number;
  endLine: number;
}

// RAG 检索结果：可能来自 Qdrant，也可能来自本地规则提示。
export interface RetrievalHit {
  id: string;
  score: number;
  text: string;
  source?: string;
  metadata?: Record<string, unknown>;
}

export type Severity = "critical" | "high" | "medium" | "low" | "nit";

// 模型输出的单条审查意见。line 可选，因为有些问题只能评论整个文件或 PR。
export interface ReviewFinding {
  file: string;
  line?: number;
  severity: Severity;
  title: string;
  body: string;
  suggestion?: string;
}

// 一次 Review 的最终结果，会被格式化成 GitHub 评论和 Checks。
export interface ReviewResult {
  runId: string;
  summary: string;
  findings: ReviewFinding[];
  rawModelOutput?: string;
  filesReviewed: number;
}

export type ModelTask = "triage" | "deep-review" | "security" | "summarize";

// 路由后的模型选择：provider 是厂商，model 是具体模型名，reason 会进入日志/SSE。
export interface RoutedModel {
  provider: "deepseek" | "qwen" | "anthropic" | "mock";
  model: string;
  reason: string;
  maxTokens: number;
}

// 兼容 OpenAI/Anthropic 风格的聊天消息。
export interface LlmMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

// 拼 prompt 时需要的完整上下文。
export interface ReviewContext {
  request: ReviewRequest;
  files: PullRequestFile[];
  ast: FileAstSummary[];
  retrieval: RetrievalHit[];
  route: RoutedModel;
}
