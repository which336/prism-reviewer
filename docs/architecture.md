# 架构说明

Prism Reviewer 的主线是“先把 PR diff 变成结构化上下文，再让模型只围绕可审查事实输出 finding”。这样做比直接拼接 diff 更稳定，也更容易扩展到多语言、多模型和团队级 Review 策略。

## 状态机阶段

当前实现位于 `src/review/workflow-graph.ts`，每个阶段都只读写显式 state：

1. **加载 PR 改动文件**：从 GitHub 拉取 PR 文件列表、patch 和 head 版本文件内容。
2. **构建 AST 感知的 Diff 摘要**：解析新增行范围，并用 Babel 提取 JS/TS 的改动符号。
3. **检索项目审查上下文**：从本地规则和 Qdrant 中取架构约束、Review policy、代码 owner 提示。
4. **执行多模型路由**：根据 diff 大小、敏感 import、任务类型选择 DeepSeek / Qwen / Claude / 本地规则。
5. **运行 AI Review**：生成 Prompt，流式接收模型输出，并解析为结构化 JSON。
6. **发布 Review 结果**：优先发布 GitHub Checks Annotation 和 PR Review 行内评论，失败时降级为普通 PR 评论。

这个结构可以直接映射到 LangGraph：

```mermaid
stateDiagram-v2
  [*] --> LoadFiles
  LoadFiles --> BuildAst
  BuildAst --> RetrieveContext
  RetrieveContext --> RouteModel
  RouteModel --> RunModel
  RunModel --> PublishResult
  PublishResult --> [*]
```

## Prompt 设计

Prompt 只让模型关注这些信息：

- PR 目标仓库、分支和 commit。
- 文件级 diff、增删行数量和截断后的 patch。
- AST 摘要：语言、改动行范围、命中的函数/类/方法、import。
- 检索到的架构约束和 Review policy。
- 多模型路由原因。

模型必须返回结构化 JSON：

```json
{
  "summary": "string",
  "findings": [
    {
      "file": "string",
      "line": 123,
      "severity": "critical|high|medium|low|nit",
      "title": "string",
      "body": "string",
      "suggestion": "string"
    }
  ]
}
```

## GitHub 发布策略

GitHub 对行内评论位置要求严格：评论行必须落在 PR diff 可评论的行上。因此发布前会先用 patch 解析新增行范围，只保留可评论 finding。

如果 `pulls.createReview` 失败，服务会自动降级到 `issues.createComment`，保证 Review 结果不会因为单条行内评论位置错误而全部丢失。

Checks Annotation 不依赖 PR diff 可评论位置，因此会把所有带行号的 finding 映射成 annotation。`critical` 和 `high` 会映射为 `failure`，`medium` 映射为 `warning`，`low` 和 `nit` 映射为 `notice`。

## 后续扩展点

- AST 层：用 tree-sitter 增加多语言解析器。
- 检索层：增加仓库索引 worker，把 `docs/`、历史 PR、代码片段写入 Qdrant。
- Agent 层：把当前阶段图替换成 LangGraph，并拆分为 Reviewer、Security、Test、Summarizer 多 Agent。
- 发布层：增加只在高危问题时 request changes，并把 Checks 结果接入分支保护策略。
