# 开源发布清单

这份清单用于把 Prism Reviewer 从“能跑”整理成“适合别人点 Star、安装、复现”的开源项目。

## README 首页

- 项目一句话说明清楚。
- 首页有 demo 截图。
- 首页有架构图。
- 首页有 3 到 5 条核心能力，不堆技术名词。
- 首页有最短启动命令。
- 首页有 GitHub App 权限表。
- 首页有真实 demo PR 链接。

## Demo

- 准备一个小 PR，不要超过 3 个文件。
- PR 里至少有一条机器人总结评论。
- PR 里至少有一条行内评论。
- Checks 区域能看到 Prism Reviewer。
- demo PR 不要泄露真实业务代码、密钥、服务器地址。

## 部署文档

- 写清楚 Docker 启动方式。
- 写清楚 `.env.production.example` 每个字段怎么填。
- 写清楚 GitHub App private key 怎么放进 `.env`。
- 写清楚健康检查 URL。
- 写清楚日志查看命令。
- 写清楚端口安全建议。

## 产品化说明

- 模型切换说明放到 `docs/model-routing.md`。
- 故障排查放到 `docs/troubleshooting.md`。
- RAG 索引说明放到 `docs/rag-indexing.md`。
- 生产部署说明放到 `docs/deployment.md`。

## 发布前检查

```bash
npm run typecheck
npm test
npm run build
```

确认不提交这些文件：

- `.env`
- GitHub App `.pem` 私钥
- 模型 API Key
- 本地数据库或缓存

确认 GitHub 仓库设置：

- Description 写清楚：`AI code review bot for GitHub Pull Requests`
- Topics 添加：`ai-code-review`、`github-app`、`webhook`、`ast`、`llm`、`qdrant`
- README 第一屏能看到 demo 效果。
- Issues 开启。
- Discussions 可选开启。

## 第一版 Release 建议

版本号：`v0.1.0`

Release notes 建议包含：

- GitHub App Webhook 接入。
- PR 总结和行内评论。
- Checks annotation。
- AST 感知 diff 摘要。
- DeepSeek / Qwen / Claude 多模型路由。
- Qdrant RAG 和 bge-reranker 可选增强。
- Docker Compose 部署。
