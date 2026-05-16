import type { ReviewContext } from "./types.js";

// 把所有 Review 上下文组装成模型消息。
// system 消息定义角色和硬约束；user 消息放 diff、AST、RAG 等具体数据。
export function buildReviewMessages(context: ReviewContext) {
  return [
    {
      role: "system" as const,
      content: [
        "你是 Prism Reviewer，一个资深 AI Code Review 机器人。",
        "优先审查正确性、安全风险、数据丢失、并发问题、API 契约漂移和缺失测试。",
        "除非 diff 让旧代码变得相关，否则不要评论未改动代码。",
        "必须只返回严格 JSON，不要输出 Markdown 代码块。",
      ].join("\n"),
    },
    {
      role: "user" as const,
      content: [
        "请审查下面这个 Pull Request diff。",
        "",
        "所有 summary、title、body、suggestion 都用中文写。返回 JSON 结构必须严格匹配：",
        '{"summary":"string","findings":[{"file":"string","line":123,"severity":"critical|high|medium|low|nit","title":"string","body":"string","suggestion":"string"}]}',
        "",
        "上下文载荷：",
        "```json",
        // 这里把结构化上下文序列化成 JSON，模型比读散乱文本更容易稳定输出。
        JSON.stringify(
          {
            route: context.route,
            target: context.request.target,
            files: context.files.map((file) => ({
              filename: file.filename,
              status: file.status,
              additions: file.additions,
              deletions: file.deletions,
              patch: trimPatch(file.patch),
            })),
            ast: context.ast,
            retrieval: context.retrieval.slice(0, 8),
          },
          null,
          2,
        ),
        "```",
      ].join("\n"),
    },
  ];
}

function trimPatch(patch?: string): string | undefined {
  if (!patch) return patch;
  if (patch.length <= 12000) return patch;
  // 防止超大 patch 把模型上下文撑爆，超过阈值就截断。
  return `${patch.slice(0, 12000)}\n...<patch 已截断>`;
}
