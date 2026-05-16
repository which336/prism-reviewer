# 生产部署指南

这份文档给出从零自部署 Prism Reviewer 的完整步骤。目标是让用户用自己的服务器、自己的 GitHub App、自己的模型 Key 跑一个独立的 AI Code Review Bot。

## 1. 准备条件

你需要准备：

- 一台能被 GitHub 访问的服务器。
- 服务器已安装 Docker 和 Docker Compose。
- 一个 GitHub App。
- 至少一个模型 API Key：DeepSeek、Qwen 或 Claude。

推荐服务器配置：

- 2 vCPU
- 2 GiB 内存或更高
- Ubuntu 22.04 / 24.04
- 开放 `22` 和 `8080` 端口

`6333`、`6334`、`8010` 默认只绑定 `127.0.0.1`，用于本机调试，不需要对公网开放。

## 2. 本地 Docker 快速验证

这一步不需要 GitHub App，也不需要模型 Key，只验证服务和容器能跑。

```bash
cp .env.local-docker.example .env
docker compose --profile app up -d --build app
docker compose --profile app ps
curl http://localhost:8080/healthz
curl http://localhost:8080/readyz
```

Windows PowerShell：

```powershell
copy .env.local-docker.example .env
docker compose --profile app up -d --build app
docker compose --profile app ps
curl http://localhost:8080/healthz
curl http://localhost:8080/readyz
```

停止本地容器：

```bash
docker compose --profile app down
```

## 3. 云服务器安装 Docker

如果服务器已经安装 Docker，可以跳过本节。

Ubuntu 示例：

```bash
sudo apt update
sudo apt install -y ca-certificates curl git
curl -fsSL https://get.docker.com | sudo sh
sudo systemctl enable docker
sudo systemctl start docker
docker --version
docker compose version
```

如果你用 `root` 登录服务器，可以不加 `sudo`。

## 4. 拉取项目代码

在服务器上执行：

```bash
cd /opt
git clone https://github.com/which336/prism-reviewer.git
cd prism-reviewer
```

如果你 fork 了本项目，请把上面的仓库地址换成你自己的 fork 地址。正式部署推荐使用 `git clone`，方便后续 `git pull` 更新。

## 5. 创建生产环境变量

```bash
cp .env.production.example .env
```

生成一个管理 Token：

```bash
openssl rand -hex 32
```

编辑 `.env`：

```bash
nano .env
```

至少填写这些字段：

```env
PUBLIC_BASE_URL=http://你的服务器IP:8080

GITHUB_APP_ID=
GITHUB_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----"
GITHUB_WEBHOOK_SECRET=

DEEPSEEK_API_KEY=
ADMIN_TOKEN=上一步生成的随机字符串
```

如果你有域名和 HTTPS，`PUBLIC_BASE_URL` 推荐写：

```env
PUBLIC_BASE_URL=https://reviewer.example.com
```

生产建议保持：

```env
ALLOW_LOCAL_REVIEW=false
REQUIRE_GITHUB_APP=true
REQUIRE_MODEL_PROVIDER=true
REQUIRE_QDRANT=false
REVIEW_CONCURRENCY=2
```

## 6. 写入 GitHub App 私钥

GitHub App 下载的 `.pem` 私钥可以放到项目目录，例如：

```bash
ls github-app.pem
```

用脚本把 `.pem` 写进 `.env`：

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

完成后不要提交 `.env` 和 `.pem` 文件。

## 7. 启动服务

```bash
docker compose --profile app up -d --build app
docker compose --profile app ps
```

看日志：

```bash
docker compose --profile app logs --tail=100 app
```

健康检查：

```bash
curl http://localhost:8080/healthz
curl http://localhost:8080/readyz
```

预期 `/readyz` 返回：

```json
{
  "ok": true
}
```

## 8. 配置 GitHub App Webhook

进入 GitHub App 设置页面，把 Webhook URL 填成：

```text
http://你的服务器IP:8080/webhooks/github
```

如果有 HTTPS 域名：

```text
https://reviewer.example.com/webhooks/github
```

Webhook secret 必须和 `.env` 里的 `GITHUB_WEBHOOK_SECRET` 一致。

权限和事件配置见 [github-app-setup.md](github-app-setup.md)。

## 9. 安装 GitHub App 并测试 PR

在 GitHub App 页面点击 `Install App`，选择测试仓库。

创建一个小 PR，等待 30 到 60 秒。预期效果：

- PR Conversation 出现 `Prism Reviewer` 总结评论。
- Files changed 页面出现行内评论。
- Checks 区域出现 `Prism Reviewer` 检查结果。

查看是否收到 Webhook：

```bash
docker compose --profile app logs --since 10m app | grep -i "pull_request"
```

## 10. 仓库索引

Qdrant 会随 Docker Compose 启动。索引当前仓库：

```bash
npm install
npm run index:repo -- .
```

先 dry-run：

```bash
npm run index:repo -- . check-only
```

默认使用 `hash` embedding，不需要外部 Key。要使用 Qwen embedding：

```env
EMBEDDING_PROVIDER=qwen
QWEN_API_KEY=
DEFAULT_EMBED_MODEL=text-embedding-v3
EMBEDDING_DIMENSIONS=1024
```

切换 embedding 维度后，需要重建 Qdrant collection，或者换新的 `QDRANT_COLLECTION` 名称。

## 11. 更新部署

代码更新后：

```bash
git pull
docker compose --profile app up -d --build app
curl http://localhost:8080/readyz
```

## 12. 停止服务

```bash
docker compose --profile app down
```

Qdrant 数据保存在 Docker volume 里，普通 `down` 不会删除数据。

## 13. 上线前检查清单

- `npm run typecheck` 通过。
- `npm test` 通过。
- `npm run build` 通过。
- `.env` 已填写 GitHub App 配置。
- `.env` 已填写至少一个模型 Key。
- GitHub App Webhook URL 指向 `/webhooks/github`。
- GitHub App 权限包含 Contents、Pull requests、Issues、Checks。
- 服务器安全组只开放必要端口。
- `/readyz` 返回 200。
