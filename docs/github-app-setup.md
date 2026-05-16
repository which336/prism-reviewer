# GitHub App 端到端接入指南

这份文档用于把 Prism Reviewer 接到真实 GitHub Pull Request 上。目标是跑通完整闭环：PR 触发 Webhook，服务拉取 diff，生成 Review，发布 PR 行内评论和 Checks Annotation。

## 1. 创建 GitHub App

进入 GitHub：

```text
Settings -> Developer settings -> GitHub Apps -> New GitHub App
```

建议填写：

- GitHub App name：`Prism Reviewer Dev`
- Homepage URL：本地调试可以先填仓库地址
- Webhook URL：先填临时地址，后面用 ngrok 替换
- Webhook secret：生成一个强随机字符串，写入 `.env` 的 `GITHUB_WEBHOOK_SECRET`

## 2. 配置权限

Repository permissions：

| 权限 | 级别 | 用途 |
| --- | --- | --- |
| Contents | Read-only | 读取 PR head 版本文件内容，用于 AST 分析 |
| Pull requests | Read and write | 拉取 PR 文件列表，发布 PR Review 和行内评论 |
| Issues | Read and write | 行内评论失败时降级发布普通 PR 评论 |
| Checks | Read and write | 发布 GitHub Checks Annotation |
| Metadata | Read-only | GitHub App 默认权限 |

Subscribe to events：

- Pull request

保存后生成 Private key，把下载的 `.pem` 内容写入 `.env`。

## 3. 配置本地环境

复制环境变量：

```bash
cp .env.production.example .env
```

填写：

```env
GITHUB_APP_ID=你的 App ID
GITHUB_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----"
GITHUB_WEBHOOK_SECRET=你的 webhook secret
```

启动服务：

```bash
npm install
npm run dev
```

确认服务可用：

```bash
curl http://localhost:8080/healthz
```

如果返回 `githubAppConfigured: true`，说明 GitHub App 基础配置已经就绪。

## 4. 暴露 Webhook

本地调试可以用 ngrok：

```bash
ngrok http 8080
```

把 ngrok 给出的 HTTPS 地址填回 GitHub App 的 Webhook URL：

```text
https://xxxx.ngrok-free.app/webhooks/github
```

## 5. 安装 GitHub App

在 GitHub App 页面点击 `Install App`，选择一个测试仓库。建议先用小仓库验证，避免第一次测试就拉取很大的 PR。

## 6. 创建测试 PR

在测试仓库里创建一个 PR，例如新增：

```ts
export function demo(input: string) {
  console.log(input);
  return eval(input);
}
```

服务会在 PR `opened`、`reopened`、`ready_for_review`、`synchronize` 时触发 Review。

预期效果：

- PR Conversation 中出现 Prism Reviewer 总结。
- Files changed 中有行内 Review 评论。
- Checks 页面出现 `Prism Reviewer` check run 和 annotation。

## 7. 本地模拟 Webhook

仓库里带了一个 PR fixture：

```text
fixtures/github/pull_request.opened.json
```

生成签名和 curl 命令：

```bash
npm run github:sign-webhook -- fixtures/github/pull_request.opened.json prism-dev-secret
```

如果要直接打本地 webhook，需要 `.env` 里的 `GITHUB_WEBHOOK_SECRET` 与命令里的 secret 一致。

注意：fixture 只验证 Webhook 入口和签名。真实拉取 PR 文件仍然需要有效的 GitHub App installation。

## 8. 常见问题

### `githubAppConfigured` 是 false

检查 `.env` 是否包含：

- `GITHUB_APP_ID`
- `GITHUB_PRIVATE_KEY`
- `GITHUB_WEBHOOK_SECRET`

Private key 必须保留换行。可以用 `\n` 写在单行字符串里。

### Webhook 返回 401

通常是 `GITHUB_WEBHOOK_SECRET` 和 GitHub App 页面配置的不一致。用 `npm run github:sign-webhook` 生成的签名也必须用同一个 secret。

### 没有 Checks Annotation

确认 GitHub App 权限里 `Checks` 是 `Read and write`。如果没有这个权限，服务会跳过 Checks，继续发布 PR Review 评论。

### 没有行内评论

GitHub 只允许评论 diff 中可评论的位置。Prism Reviewer 会过滤不在新增行范围内的 finding；如果 GitHub 仍拒绝评论，会降级成普通 PR 评论。
