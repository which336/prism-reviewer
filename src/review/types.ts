export type ReviewSource = "github" | "local";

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

export interface ChangedRange {
  start: number;
  end: number;
}

export interface FileAstSummary {
  filename: string;
  language: string;
  changedRanges: ChangedRange[];
  changedSymbols: CodeSymbol[];
  imports: string[];
  parseOk: boolean;
  fallbackReason?: string;
}

export interface CodeSymbol {
  name: string;
  kind: "function" | "class" | "method" | "variable" | "export" | "unknown";
  startLine: number;
  endLine: number;
}

export interface RetrievalHit {
  id: string;
  score: number;
  text: string;
  source?: string;
  metadata?: Record<string, unknown>;
}

export type Severity = "critical" | "high" | "medium" | "low" | "nit";

export interface ReviewFinding {
  file: string;
  line?: number;
  severity: Severity;
  title: string;
  body: string;
  suggestion?: string;
}

export interface ReviewResult {
  runId: string;
  summary: string;
  findings: ReviewFinding[];
  rawModelOutput?: string;
  filesReviewed: number;
}

export type ModelTask = "triage" | "deep-review" | "security" | "summarize";

export interface RoutedModel {
  provider: "deepseek" | "qwen" | "anthropic" | "mock";
  model: string;
  reason: string;
  maxTokens: number;
}

export interface LlmMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ReviewContext {
  request: ReviewRequest;
  files: PullRequestFile[];
  ast: FileAstSummary[];
  retrieval: RetrievalHit[];
  route: RoutedModel;
}
