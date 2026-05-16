# 仓库索引和 RAG 检索

Prism Reviewer 的 RAG 目标是让模型在 Review 时看到仓库自己的架构约束、Review policy、README 和关键代码片段，而不是只依赖当前 diff。

## 索引流程

```mermaid
flowchart LR
  FS["仓库文件"] --> FILTER["路径过滤"]
  FILTER --> CHUNK["按行切块"]
  CHUNK --> EMBED["生成 embedding"]
  EMBED --> QDRANT["写入 Qdrant"]
  QDRANT --> REVIEW["Review 时向量检索"]
```

## 默认索引范围

会索引这些扩展名：

- `.md`
- `.mdx`
- `.txt`
- `.ts`
- `.tsx`
- `.js`
- `.jsx`
- `.json`
- `.yml`
- `.yaml`

会跳过：

- `.git`
- `node_modules`
- `dist`
- `coverage`
- `.next`
- `.turbo`
- `.cache`
- 日志文件

单文件超过 512KB 会跳过，避免把 lockfile 或大生成文件写入向量库。

## 执行索引

```bash
npm run index:repo -- .
```

只验证扫描和切块，不写入 Qdrant：

```bash
npm run index:repo -- . check-only
```

输出示例：

```json
{
  "ok": true,
  "root": "/repo/prism-reviewer",
  "filesIndexed": 24,
  "chunksIndexed": 88
}
```

## Embedding Provider

### hash

默认值：

```env
EMBEDDING_PROVIDER=hash
EMBEDDING_DIMENSIONS=1024
```

优点是无外部依赖、便宜、可离线跑通；缺点是语义检索能力弱于真实 embedding 模型。

### qwen

```env
EMBEDDING_PROVIDER=qwen
QWEN_API_KEY=
DEFAULT_EMBED_MODEL=text-embedding-v3
EMBEDDING_DIMENSIONS=1024
```

适合生产环境。切换 provider 或 dimensions 后，建议使用新的 `QDRANT_COLLECTION`。

## Review 时如何使用

Review workflow 会把文件路径、改动符号和 import 拼成检索 query：

- 优先生成 query embedding 并调用 Qdrant vector search。
- 如果 Qdrant 不可用或 collection 未准备好，会降级到本地提示和旧的 scroll 查询。
- 如果配置了 `BGE_RERANK_URL`，会对候选上下文再做一次 rerank。
