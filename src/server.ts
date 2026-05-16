import cors from "cors";
import express from "express";
import { pinoHttp } from "pino-http";
import { z } from "zod";
import { config, hasGitHubAppConfig, hasModelProviderConfig } from "./config.js";
import {
  loadPullRequestFiles,
  publishPullRequestComment,
  publishPullRequestReview,
} from "./github/client.js";
import { deliveryDedupe } from "./github/delivery-dedupe.js";
import {
  reviewRequestFromGitHubWebhook,
  verifyGitHubSignature,
  type GitHubPullRequestPayload,
} from "./github/webhook.js";
import { readinessReport } from "./health.js";
import { reviewRuns, type ReviewRunEvent } from "./review/events.js";
import { reviewQueue } from "./review/queue.js";
import type { PullRequestFile, ReviewRequest } from "./review/types.js";
import { createRunId, runReviewWorkflow } from "./review/workflow.js";
import { logger } from "./utils/logger.js";

const localReviewSchema = z.object({
  files: z.array(
    z.object({
      filename: z.string(),
      status: z.string().default("modified"),
      additions: z.number().int().nonnegative().default(0),
      deletions: z.number().int().nonnegative().default(0),
      changes: z.number().int().nonnegative().default(0),
      patch: z.string().optional(),
      content: z.string().optional(),
      previousFilename: z.string().optional(),
    }),
  ),
});

export function createServer() {
  const app = express();

  // 基础中间件：关闭 Express 指纹、信任反向代理、开启 CORS、挂接请求日志。
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(cors());
  app.use(pinoHttp({ logger }));

  app.get("/healthz", (_req, res) => {
    res.json({
      ok: true,
      githubAppConfigured: hasGitHubAppConfig(),
      modelProviderConfigured: hasModelProviderConfig(),
      reviewQueue: reviewQueue.stats(),
    });
  });

  // readiness 用来给 Docker / 负载均衡判断“这个实例是否可以接流量”。
  app.get("/readyz", async (_req, res) => {
    const report = await readinessReport();
    res.status(report.ok ? 200 : 503).json(report);
  });

  app.post(
    "/webhooks/github",
    // GitHub webhook 签名必须基于原始 body 校验，所以这里不能先 JSON parse。
    express.raw({ type: "application/json", limit: "10mb" }),
    async (req, res) => {
      const signature = req.header("x-hub-signature-256");
      const eventName = req.header("x-github-event");
      const deliveryId = req.header("x-github-delivery");

      if (!Buffer.isBuffer(req.body)) {
        res.status(400).json({ error: "Expected raw JSON body." });
        return;
      }

      if (!verifyGitHubSignature(req.body, signature)) {
        res.status(401).json({ error: "Invalid GitHub webhook signature." });
        return;
      }

      let payload: GitHubPullRequestPayload;
      try {
        payload = JSON.parse(req.body.toString("utf8")) as GitHubPullRequestPayload;
      } catch {
        res.status(400).json({ error: "Invalid JSON payload." });
        return;
      }

      const request = reviewRequestFromGitHubWebhook(eventName, payload);

      // ping、非 PR 事件、草稿 PR、无关 action 都会被忽略，但仍返回 202。
      if (!request) {
        res.status(202).json({ ignored: true, deliveryId });
        return;
      }

      const deliveryState = deliveryDedupe.mark(deliveryId);
      if (deliveryState === "duplicate") {
        res.status(202).json({ duplicate: true, deliveryId });
        return;
      }

      // Webhook 请求要尽快返回，真正耗时的 Review 放进队列后台跑。
      reviewQueue.enqueue(async () => {
        await runReviewWorkflow(request, {
          loadFiles: loadPullRequestFiles,
          publishReview: publishPullRequestReview,
          publishComment: publishPullRequestComment,
        }).catch((error) => logger.error({ error, deliveryId }, "Review workflow failed"));
      });

      res.status(202).json({
        runId: request.id,
        eventsUrl: `/api/runs/${request.id}/events`,
      });
    },
  );

  app.use(express.json({ limit: "10mb" }));

  // 本地调试入口：不用 GitHub App，也能把一组文件丢进 Review 工作流。
  app.post("/api/reviews/local", async (req, res) => {
    if (!config.ALLOW_LOCAL_REVIEW) {
      res.status(404).json({ error: "Local review endpoint is disabled." });
      return;
    }

    if (config.ADMIN_TOKEN && req.header("authorization") !== `Bearer ${config.ADMIN_TOKEN}`) {
      res.status(401).json({ error: "Missing or invalid admin token." });
      return;
    }

    const parsed = localReviewSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }

    const request: ReviewRequest = {
      id: createRunId("local"),
      source: "local",
      files: parsed.data.files as PullRequestFile[],
    };

    // 和 GitHub Webhook 一样，先返回 runId，再由后台队列执行 Review。
    reviewQueue.enqueue(async () => {
      await runReviewWorkflow(request).catch((error) =>
        logger.error({ error, runId: request.id }, "Local review workflow failed"),
      );
    });

    res.status(202).json({
      runId: request.id,
      eventsUrl: `/api/runs/${request.id}/events`,
    });
  });

  // SSE 事件流：前端或 curl 可以实时看到当前 Review 跑到哪个阶段。
  app.get("/api/runs/:runId/events", (req, res) => {
    const runId = req.params.runId;
    res.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    });

    for (const event of reviewRuns.historyFor(runId)) {
      writeSse(res, event);
    }

    const unsubscribe = reviewRuns.subscribe(runId, (event) => writeSse(res, event));
    req.on("close", unsubscribe);
  });

  // Express 的兜底错误处理，避免异常把进程打挂。
  app.use(
    (
      error: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      logger.error({ error }, "Unhandled request error");
      if (res.headersSent) return;
      const status = errorStatus(error);
      res.status(status).json({
        error: status === 400 ? "Invalid request body." : "Internal server error.",
      });
    },
  );

  return app;
}

function writeSse(res: express.Response, event: ReviewRunEvent): void {
  res.write(`event: ${event.type}\n`);
  res.write(`data: ${JSON.stringify(event)}\n\n`);
}

function errorStatus(error: unknown): number {
  if (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof error.status === "number"
  ) {
    return error.status >= 400 && error.status < 500 ? error.status : 500;
  }
  return 500;
}
