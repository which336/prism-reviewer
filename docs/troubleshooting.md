# 故障排查

这份文档按症状排查，不需要先读源码。

## 服务是否还活着

```bash
cd /root/ai_agent
docker compose --profile app ps
curl http://localhost:8080/healthz
curl http://localhost:8080/readyz
```

正常情况下：

- `app` 状态是 `Up` 或 `healthy`。
- `/healthz` 返回 `ok: true`。
- `/readyz` 返回 `ok: true`。

## 看最近日志

```bash
cd /root/ai_agent
docker compose --profile app logs --tail=200 app
```

只看错误和关键事件：

```bash
docker compose --profile app logs --since 15m app | grep -i -E "error|failed|pull_request|model|github|review"
```

日志里不要公开粘贴 API Key、private key、webhook secret。

## GitHub 发了 Webhook，但 PR 没评论

先确认日志里有这个事件：

```text
"x-github-event":"pull_request"
"statusCode":202
```

如果有，说明 GitHub 已经打到服务。继续排查：

- PR 是否是草稿。草稿 PR 默认不会做完整 Review。
- PR 事件是否是 `opened`、`reopened`、`ready_for_review` 或 `synchronize`。
- GitHub App 是否安装到了这个仓库。
- GitHub App 权限是否包含 Pull requests write、Checks write、Contents read。
- 模型 Key 是否有效。
- `DEFAULT_FAST_MODEL` 是否填成了真实存在的模型名，例如 DeepSeek 常用 `deepseek-chat`。

重新触发 Review 的简单方式：

- 给 PR 分支再推一个小提交。
- 或者关闭 PR 后重新打开。

## `/readyz` 不是 true

常见原因：

| 字段 | 可能原因 | 处理方式 |
| --- | --- | --- |
| `githubApp: false` | GitHub App ID、private key、webhook secret 没填完整 | 检查 `.env` |
| `modelProvider: false` | 没填任何模型 Key | 至少填写 `DEEPSEEK_API_KEY` |
| `qdrant: false` | 开启了 `REQUIRE_QDRANT=true` 但 Qdrant 不可用 | 启动 Qdrant 或改成 `false` |

修改 `.env` 后需要重启容器：

```bash
docker compose --profile app up -d app
```

## Webhook 返回 401

通常是 `GITHUB_WEBHOOK_SECRET` 和 GitHub App 页面里的 Webhook secret 不一致。

处理方式：

- GitHub App 页面重新复制 Webhook secret。
- 更新服务器 `.env`。
- 重启 app 容器。

## Webhook 返回 202，但没有行内评论

202 只代表服务已接收任务，不代表一定有行内评论。可能原因：

- 模型只输出了总结，没有输出可定位 finding。
- finding 的行号不在 GitHub diff 可评论范围内。
- GitHub 拒绝了某个行内评论，服务会降级成普通 PR 评论。

看 PR 的三个位置：

- Conversation
- Files changed
- Checks

## 模型报错

常见错误：

| 状态码 | 含义 | 处理方式 |
| --- | --- | --- |
| 401 / 403 | Key 不正确或无权限 | 重新生成 Key，更新 `.env` |
| 404 | 模型名不存在 | 检查 `DEFAULT_FAST_MODEL` / `DEFAULT_DEEP_MODEL` |
| 429 | 额度或频率限制 | 降低 `REVIEW_CONCURRENCY` |
| 5xx | 模型服务异常 | 等待或临时切换模型 |

推荐 DeepSeek 起步配置：

```env
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEFAULT_FAST_MODEL=deepseek-chat
```

## 端口安全

公网入口建议只开放业务必需端口：

- `22`：SSH 登录。
- `8080`：GitHub Webhook 和健康检查。

不要长期开放：

- `6333/6334`：Qdrant 只给容器内部访问。

## 重新部署

```bash
cd /root/ai_agent
docker compose --profile app up -d --build app
docker compose --profile app ps
curl http://localhost:8080/readyz
```

## 停止服务

```bash
docker compose --profile app down
```

这会停止 app。Qdrant 数据在 Docker volume 里，默认不会因为 `down` 丢失。
