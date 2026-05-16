# 贡献指南

欢迎提交 issue 和 PR。这个项目的核心目标是做一个真正可上线的 AI Code Review 机器人，因此贡献优先级按“能否提升真实 Review 质量和部署可靠性”排序。

## 本地开发

```bash
npm install
npm run dev
```

提交前请运行：

```bash
npm run typecheck
npm test
npm run build
```

## 推荐贡献方向

- 增加 tree-sitter 多语言 AST 解析。
- 增加 Review policy pack。
- 优化 Prompt 和结构化输出解析。
- 增加更多 GitHub App 端到端测试 fixture。
- 改进 Qdrant 索引策略和 rerank。
- 增加部署平台模板。

## 代码风格

- TypeScript 严格模式。
- 文档和必要注释使用中文。
- 业务逻辑尽量拆成可测试的纯函数。
- 外部服务失败时优先降级，不要让整次 Review 静默丢失。
