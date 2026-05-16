import { reviewRuns } from "./events.js";
import { formatGitHubComment, parseReviewJson } from "./format.js";
import { routeModel } from "./model-router.js";
import { createModelClient } from "./providers/index.js";
import { buildReviewMessages } from "./prompts.js";
import { retrieveCodeContext } from "./retrieval.js";
import { summarizeFilesAst } from "./ast.js";
import type {
  FileAstSummary,
  LlmMessage,
  PullRequestFile,
  RetrievalHit,
  ReviewRequest,
  ReviewResult,
  RoutedModel,
} from "./types.js";

export interface ReviewWorkflowDependencies {
  loadFiles?: (request: ReviewRequest) => Promise<PullRequestFile[]>;
  publishReview?: (
    request: ReviewRequest,
    result: ReviewResult,
    files: PullRequestFile[],
  ) => Promise<void>;
  publishComment?: (request: ReviewRequest, body: string) => Promise<void>;
}

// 状态机上下文。每跑完一个阶段，就把新数据写回 state。
interface ReviewWorkflowState {
  request: ReviewRequest;
  runId: string;
  files: PullRequestFile[];
  ast: FileAstSummary[];
  retrieval: RetrievalHit[];
  route?: RoutedModel;
  messages?: LlmMessage[];
  rawModelOutput: string;
  result?: ReviewResult;
}

// 一个 Review 阶段：id 给机器看，label 给日志/SSE 看，run 是实际逻辑。
interface ReviewWorkflowStage {
  id: string;
  label: string;
  run: (
    state: ReviewWorkflowState,
    dependencies: ReviewWorkflowDependencies,
  ) => Promise<ReviewWorkflowState>;
}

export const REVIEW_WORKFLOW_GRAPH: ReviewWorkflowStage[] = [
  // 每个阶段只读写显式 state，后续迁移到 LangGraph 时可以一一映射为节点。
  {
    id: "load-files",
    label: "加载 PR 改动文件",
    run: async (state, dependencies) => ({
      ...state,
      // 本地 Review 会直接带 files；GitHub Review 则需要通过 loadFiles 去拉 PR 文件。
      files: state.request.files ?? (await dependencies.loadFiles?.(state.request)) ?? [],
    }),
  },
  {
    id: "build-ast",
    label: "构建 AST 感知的 Diff 摘要",
    run: async (state) => ({
      ...state,
      ast: summarizeFilesAst(state.files),
    }),
  },
  {
    id: "retrieve-context",
    label: "检索项目审查上下文",
    run: async (state) => ({
      ...state,
      retrieval: await retrieveCodeContext(state.files, state.ast),
    }),
  },
  {
    id: "route-model",
    label: "执行多模型路由",
    run: async (state) => {
      const route = routeModel("deep-review", state.files, state.ast);
      reviewRuns.phase(
        state.runId,
        `模型路由：${route.provider}/${route.model}，原因：${route.reason}`,
      );

      return {
        ...state,
        route,
        // prompt 里会包含 diff、AST 摘要、RAG 上下文和模型路由原因。
        messages: buildReviewMessages({
          request: state.request,
          files: state.files,
          ast: state.ast,
          retrieval: state.retrieval,
          route,
        }),
      };
    },
  },
  {
    id: "run-model",
    label: "运行 AI Review",
    run: async (state) => {
      if (!state.route || !state.messages) {
        throw new Error("模型路由阶段未生成 route 或 messages。");
      }

      const client = createModelClient(state.route);
      let rawModelOutput = "";

      // 模型输出一边流式累积，一边写入 SSE，这样前端可以实时展示进度。
      for await (const chunk of client.stream({
        route: state.route,
        messages: state.messages,
        temperature: 0.1,
      })) {
        rawModelOutput += chunk;
        reviewRuns.chunk(state.runId, chunk);
      }

      // 模型必须返回 JSON；parseReviewJson 会尽量从原始文本里提取合法 JSON。
      const parsed = parseReviewJson(rawModelOutput);
      return {
        ...state,
        rawModelOutput,
        result: {
          runId: state.runId,
          summary: parsed.summary,
          findings: parsed.findings,
          rawModelOutput,
          filesReviewed: state.files.length,
        },
      };
    },
  },
  {
    id: "publish-result",
    label: "发布 Review 结果",
    run: async (state, dependencies) => {
      if (!state.result) {
        throw new Error("AI Review 阶段未生成结果。");
      }

      if (state.request.source !== "github") return state;

      // GitHub 场景发布到 PR；本地场景只保留 SSE 结果，不写远程平台。
      if (dependencies.publishReview) {
        await dependencies.publishReview(state.request, state.result, state.files);
        return state;
      }

      if (dependencies.publishComment) {
        await dependencies.publishComment(state.request, formatGitHubComment(state.result));
      }

      return state;
    },
  },
];

export async function executeReviewWorkflowGraph(
  request: ReviewRequest,
  dependencies: ReviewWorkflowDependencies = {},
): Promise<ReviewResult> {
  // 初始 state 是空壳，后续阶段逐步补上 files、ast、retrieval、route、result。
  let state: ReviewWorkflowState = {
    request,
    runId: request.id,
    files: [],
    ast: [],
    retrieval: [],
    rawModelOutput: "",
  };

  try {
    // 顺序执行每个阶段；任何一个阶段报错都会进入 catch，并通过 SSE 暴露错误。
    for (const stage of REVIEW_WORKFLOW_GRAPH) {
      reviewRuns.phase(state.runId, stage.label);
      state = await stage.run(state, dependencies);
    }

    if (!state.result) {
      throw new Error("Review 状态机结束时没有生成结果。");
    }

    reviewRuns.result(state.runId, state.result);
    return state.result;
  } catch (error) {
    reviewRuns.error(state.runId, error);
    throw error;
  }
}
