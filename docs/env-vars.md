# 环境变量说明

Prism Reviewer 支持两类运行方式：

- 本地或 Docker 快速验证：使用 `.env.local-docker.example`。
- 生产自部署：使用 `.env.production.example`。

不要提交真实 `.env`、GitHub App 私钥或模型 API Key。仓库里的 `.gitignore` 已经默认忽略 `.env`。

## 快速验证配置

适合第一次启动服务、验证 Docker 是否正常、体验本地 Review 流程。

```bash
cp .env.local-docker.example .env
docker compose --profile app up -d --build app
```

Windows PowerShell 可以使用：

```powershell
copy .env.local-docker.example .env
docker compose --profile app up -d --build app
```

快速验证配置不要求 GitHub App，也不要求模型 Key：

```env
PUBLIC_BASE_URL=http://localhost:8080
ALLOW_LOCAL_REVIEW=true
REQUIRE_GITHUB_APP=false
REQUIRE_MODEL_PROVIDER=false
REQUIRE_QDRANT=false
```

这时 Review 会走本地规则，适合验证服务流程，不代表真实模型审查质量。

## 生产自部署配置

接入真实 GitHub PR 时使用：

```bash
cp .env.production.example .env
```

至少填写：

```env
PUBLIC_BASE_URL=https://reviewer.example.com
GITHUB_APP_ID=
GITHUB_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----"
GITHUB_WEBHOOK_SECRET=
DEEPSEEK_API_KEY=
```

模型 Key 至少填写一个即可：

- `DEEPSEEK_API_KEY`
- `QWEN_API_KEY`
- `ANTHROPIC_API_KEY`

生产环境建议：

```env
ALLOW_LOCAL_REVIEW=false
REQUIRE_GITHUB_APP=true
REQUIRE_MODEL_PROVIDER=true
REQUIRE_QDRANT=false
REVIEW_CONCURRENCY=2
```

## 常见变量

| 变量 | 说明 | 推荐值 |
| --- | --- | --- |
| `NODE_ENV` | 运行环境 | 生产用 `production` |
| `PORT` | 服务监听端口 | `8080` |
| `PUBLIC_BASE_URL` | GitHub 能访问到的服务地址 | `https://reviewer.example.com` 或 `http://服务器IP:8080` |
| `ADMIN_TOKEN` | 管理接口 Token | 生产填写强随机字符串 |
| `ALLOW_LOCAL_REVIEW` | 是否开放本地 Review 调试接口 | 生产用 `false` |
| `REVIEW_CONCURRENCY` | 并发 Review 数量 | 从 `2` 开始 |
| `REQUIRE_GITHUB_APP` | `/readyz` 是否强制检查 GitHub App 配置 | 生产用 `true` |
| `REQUIRE_MODEL_PROVIDER` | `/readyz` 是否强制检查模型 Key | 生产用 `true` |
| `REQUIRE_QDRANT` | `/readyz` 是否强制检查 Qdrant | 默认 `false` |
| `GITHUB_APP_ID` | GitHub App 页面里的 App ID | 必填 |
| `GITHUB_PRIVATE_KEY` | GitHub App 下载的 `.pem` 私钥内容 | 必填 |
| `GITHUB_WEBHOOK_SECRET` | GitHub App Webhook secret | 必填 |
| `DEFAULT_FAST_MODEL` | 普通 Review 模型 | `deepseek-chat` |
| `DEFAULT_DEEP_MODEL` | 深度 Review 模型 | `claude-sonnet-4-5` |
| `EMBEDDING_PROVIDER` | 向量生成方式 | 低成本用 `hash` |
| `QDRANT_URL` | Qdrant 地址 | Docker compose 用 `http://qdrant:6333` |
| `QDRANT_COLLECTION` | Qdrant collection 名称 | `code_review_context` |
| `BGE_RERANK_URL` | reranker 地址 | 不部署就留空 |

## GitHub private key 写法

GitHub App 下载的是 `.pem` 文件。写入 `.env` 时可以把换行转义成 `\n`：

```env
GITHUB_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----"
```

在 Linux 服务器上可以用脚本把 `.pem` 写入 `.env`：

```bash
python3 - <<'PY'
from pathlib import Path

key = Path("github-app.pem").read_text().strip().replace("\r\n", "\n").replace("\n", "\\n")
env_path = Path(".env")
lines = env_path.read_text().splitlines()

out = []
written = False
for line in lines:
    if line.startswith("GITHUB_PRIVATE_KEY="):
        out.append(f'GITHUB_PRIVATE_KEY="{key}"')
        written = True
    else:
        out.append(line)

if not written:
    out.append(f'GITHUB_PRIVATE_KEY="{key}"')

env_path.write_text("\n".join(out) + "\n")
PY
```

## 安全建议

- 不要把 `.env` 提交到 GitHub。
- 不要把模型 API Key 写进 README、Issue、公开内容或日志。
- 如果 Key 泄露，立即去对应平台重置。
- 生产环境建议关闭本地 Review 调试入口：`ALLOW_LOCAL_REVIEW=false`。
