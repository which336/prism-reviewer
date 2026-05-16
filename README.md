# Prism Reviewer

Prism Reviewer 是一个自部署的 GitHub AI Code Review Bot。它通过 GitHub App 接收 PR 事件，拉取 diff 和文件内容，做 AST 感知分析、检索增强、多模型路由，然后把审查结果发布成 PR 总结、行内评论和 GitHub Checks。

这个项目默认面向自部署场景：你自己创建 GitHub App，自己部署服务，自己配置模型 API Key。它不是必须依赖作者服务器的托管 SaaS。

<p>
  <img src="./docs/assets/demo-pr-summary.png" alt="Prism Reviewer PR 总结效果" width="100%">
</p>

## 它能做什么

- 自动审查 PR：PR 创建、重新打开、从草稿变为可审查、追加提交时自动触发。
- 输出中文 Review：生成 PR 总结、问题列表、严重级别、文件路径、行号和修改建议。
- 行内评论：能定位到 diff 新增行的问题会发布到 `Files changed` 页面。
- Checks 标注：同一批 finding 会同步写入 GitHub Checks，方便在 CI 区域查看。
- AST 感知：JS/TS 文件会用 Babel 解析 AST，提取函数、类、方法、变量和 import。
- RAG 增强：可选接入 Qdrant 做仓库上下文检索，可选 bge-reranker 做重排。
- 多模型路由：普通 PR 走 DeepSeek，大 diff 可走 Qwen，安全敏感改动优先走 Claude。
- SSE 事件流：每次 Review run 都有阶段事件，适合以后接 Web Dashboard。

## Demo

真实 demo PR：[`which336/Temporal_Echo#1`](https://github.com/which336/Temporal_Echo/pull/1)

这个 demo 展示了两类效果：

- `Conversation` 页面：机器人给出本次 PR 的总体总结和问题列表。
- `Files changed` 页面：机器人在具体代码行下面留下行内 review comment。

<p>
  <img src="./docs/assets/demo-inline-comments.png" alt="Prism Reviewer 行内评论效果" width="100%">
</p>

更完整的 demo 说明见 [docs/demo-pr.md](docs/demo-pr.md)。

## 架构

```mermaid
flowchart LR
  GH["GitHub Pull Request"] --> WH["Webhook 签名校验"]
  WH --> JOB["Review 队列"]
  JOB --> FILES["拉取 PR 文件和 patch"]
  FILES --> AST["AST + Diff 摘要"]
  AST --> RAG["Qdrant 上下文检索"]
  RAG --> RERANK["bge-reranker 重排"]
  RERANK --> ROUTER["多模型路由"]
  ROUTER --> MODEL["DeepSeek / Qwen / Claude / 本地规则"]
  MODEL --> JSON["结构化 Finding"]
  JSON --> REVIEW["PR Review + 行内评论"]
  JSON --> CHECKS["GitHub Checks Annotation"]
  JSON --> SSE["SSE Run Events"]
```

## 快速启动

本地开发：

```bash
npm install
npm run dev
```

检查服务：

```bash
curl http://localhost:8080/healthz
curl http://localhost:8080/readyz
```

本地 Docker 验证：

```bash
cp .env.local-docker.example .env
docker compose --profile app up -d --build app
curl http://localhost:8080/healthz
curl http://localhost:8080/readyz
```

生产自部署：

```bash
cp .env.production.example .env
# 编辑 .env，填写 GitHub App 配置和至少一个模型 Key
docker compose --profile app up -d --build app
docker compose --profile app ps
```

服务器部署后，GitHub Webhook URL 填：

```text
http://你的服务器 IP:8080/webhooks/github
```

如果你有域名和 HTTPS，也可以填：

```text
https://你的域名/webhooks/github
```

## GitHub App 配置

创建 GitHub App 后至少需要这些权限：

| 权限 | 级别 | 用途 |
| --- | --- | --- |
| Contents | Read-only | 读取 PR 文件内容 |
| Pull requests | Read and write | 发布 PR Review 和行内评论 |
| Issues | Read and write | 作为普通 PR 评论的兜底发布通道 |
| Checks | Read and write | 发布 Checks annotation |
| Metadata | Read-only | GitHub App 默认权限 |

订阅事件：

- `Pull request`

必填环境变量：

```env
PUBLIC_BASE_URL=http://你的服务器 IP:8080
GITHUB_APP_ID=
GITHUB_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----"
GITHUB_WEBHOOK_SECRET=
DEEPSEEK_API_KEY=
```

完整教程见 [docs/github-app-setup.md](docs/github-app-setup.md)。

从零部署到云服务器的完整命令见 [docs/deployment.md](docs/deployment.md)。

## 模型路由

| 场景 | 默认路由 | 说明 |
| --- | --- | --- |
| 未配置任何模型 Key | 本地规则 | 可离线演示，但能力有限 |
| 普通 PR | DeepSeek | 成本低，速度快 |
| 大体量 diff | Qwen | 长上下文和成本更均衡 |
| 安全敏感改动 | Claude | 推理能力更强 |

常用生产配置：

```env
DEFAULT_FAST_MODEL=deepseek-chat
DEFAULT_DEEP_MODEL=claude-sonnet-4-5
EMBEDDING_PROVIDER=hash
REVIEW_CONCURRENCY=2
ALLOW_LOCAL_REVIEW=false
REQUIRE_GITHUB_APP=true
REQUIRE_MODEL_PROVIDER=true
REQUIRE_QDRANT=false
```

模型切换和路由细节见 [docs/model-routing.md](docs/model-routing.md)。

## API

### `POST /webhooks/github`

GitHub App Webhook 入口。服务会校验 `x-hub-signature-256`，接收 PR 事件并异步启动 Review run。

### `POST /api/reviews/local`

本地 Review 调试接口。生产环境建议设置：

```env
ALLOW_LOCAL_REVIEW=false
```

### `GET /api/runs/:runId/events`

SSE 事件流，事件类型包括：

- `phase`：Review 阶段变化。
- `chunk`：模型流式输出片段。
- `result`：最终 Review 结果。
- `error`：异常信息。

## 文档

- [GitHub App 接入教程](docs/github-app-setup.md)
- [生产部署指南](docs/deployment.md)
- [环境变量说明](docs/env-vars.md)
- [模型路由说明](docs/model-routing.md)
- [RAG 索引说明](docs/rag-indexing.md)
- [Demo PR 展示说明](docs/demo-pr.md)
- [故障排查](docs/troubleshooting.md)
- [开源发布清单](docs/open-source-checklist.md)
- [架构说明](docs/architecture.md)

## 开发命令

```bash
npm run typecheck
npm test
npm run build
npm run smoke
```

## Roadmap

- 接入 tree-sitter，补齐 Python / Go / Rust / Java / Kotlin 的 AST 摘要。
- 增加 LangGraph adapter，把当前 Review 阶段图映射成多 Agent 状态机。
- 增加 Review policy pack：安全、后端、前端、测试、基础设施。
- 增加 Web Dashboard，展示 Review run 历史、模型路由和 finding 趋势。
- 增加仓库级配置文件，例如 `.prism-reviewer.yml`。

## License

MIT
