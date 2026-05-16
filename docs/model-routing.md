# 模型路由说明

Prism Reviewer 的模型路由目标是：普通 PR 用便宜快速的模型，大改动或高风险改动再切到更强模型。

## 路由规则

当前默认规则：

| 条件 | Provider | 模型变量 | 说明 |
| --- | --- | --- | --- |
| 没有配置任何模型 Key | `mock` | `local-heuristic-reviewer` | 本地确定性规则，适合演示服务流程 |
| 任务是安全审查，或 AST import 命中 `auth/jwt/crypto/session/oauth` 等关键词 | `anthropic` | `DEFAULT_DEEP_MODEL` | 安全敏感改动优先走 Claude |
| diff 体量较大，并且配置了 Qwen Key | `qwen` | `qwen-plus` | 大 PR 走长上下文模型 |
| 任务是深度 Review，并且配置了 Claude Key | `anthropic` | `DEFAULT_DEEP_MODEL` | 深度审查优先走 Claude |
| 配置了 DeepSeek Key | `deepseek` | `DEFAULT_FAST_MODEL` | 普通 PR 默认走 DeepSeek |
| 只配置了 Qwen Key | `qwen` | `qwen-plus` | 作为兜底 OpenAI 兼容模型 |
| 只配置了 Claude Key | `anthropic` | `DEFAULT_DEEP_MODEL` | 作为兜底深度模型 |

## 推荐配置

只想低成本上线：

```env
DEEPSEEK_API_KEY=
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEFAULT_FAST_MODEL=deepseek-chat
```

想支持大 PR：

```env
QWEN_API_KEY=
QWEN_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
```

想支持安全敏感审查：

```env
ANTHROPIC_API_KEY=
DEFAULT_DEEP_MODEL=claude-sonnet-4-5
```

## Embedding 与 RAG

默认配置：

```env
EMBEDDING_PROVIDER=hash
EMBEDDING_DIMENSIONS=1024
QDRANT_URL=http://qdrant:6333
QDRANT_COLLECTION=code_review_context
QDRANT_SEARCH_LIMIT=12
```

`hash` embedding 不需要外部 API，适合低成本部署。要提升语义检索质量，可以切换到 Qwen embedding：

```env
EMBEDDING_PROVIDER=qwen
QWEN_API_KEY=
DEFAULT_EMBED_MODEL=text-embedding-v3
EMBEDDING_DIMENSIONS=1024
```

切换 embedding 维度后，需要重建 Qdrant collection，或者换一个新的 `QDRANT_COLLECTION` 名称。

## Rerank

`BGE_RERANK_URL` 是可选项。没有部署 reranker 时留空即可：

```env
BGE_RERANK_URL=
```

如果部署了 bge-reranker，再填写内部服务地址或公网地址。

## 调试路由

看服务是否识别到了模型配置：

```bash
curl http://localhost:8080/healthz
```

返回里应看到：

```json
{
  "modelProviderConfigured": true
}
```

如果 PR 没有产生模型输出，优先检查：

- `.env` 里的 API Key 是否为空。
- `DEFAULT_FAST_MODEL` 是否是当前供应商真实支持的模型名。
- 容器是否重启过。
- 日志里是否出现模型 API 的 401、403、404、429 或 5xx。
