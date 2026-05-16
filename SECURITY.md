# 安全策略

Prism Reviewer 会读取 Pull Request diff 和仓库文件内容，并把必要上下文发送给配置的模型 Provider。生产部署前请明确数据边界和权限范围。

## 生产建议

- 使用 GitHub App，不要使用个人 Token。
- 只给 GitHub App 配置所需仓库，避免全组织默认安装。
- 生产环境设置 `ALLOW_LOCAL_REVIEW=false`。
- 设置 `ADMIN_TOKEN`，避免调试接口被公网直接访问。
- 使用 `REQUIRE_GITHUB_APP=true` 和 `REQUIRE_MODEL_PROVIDER=true` 保护 `/readyz`。
- Webhook secret 必须使用强随机字符串。
- 不要把 `.env`、Private Key 或模型 API Key 提交到仓库。

## 数据发送范围

Review Prompt 默认包含：

- 文件名、增删行数量和截断后的 patch。
- JS/TS AST 摘要，包括改动符号和 import。
- 从 Qdrant 检索到的上下文片段。

如果仓库包含敏感代码或客户数据，请优先使用企业合规的模型 Provider，或把模型服务部署在可信网络内。

## 漏洞报告

如果你发现安全问题，请不要直接公开 PoC。建议通过私有 issue、邮件或维护者约定的安全渠道报告，并包含：

- 影响范围
- 复现步骤
- 预期影响
- 建议修复方式
