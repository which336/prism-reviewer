# Demo PR 展示说明

这个页面用于给开源访客快速理解 Prism Reviewer 的真实效果。

## 在线 Demo

Demo PR：[`which336/Temporal_Echo#1`](https://github.com/which336/Temporal_Echo/pull/1)

这个 PR 修改了 `scripts/ui.gd`，把硬编码常量替换成 `GameConstants` 里的配置。Prism Reviewer 自动完成了以下动作：

- 在 PR Conversation 页面发布总体总结。
- 列出问题清单，包括严重级别、文件路径、行号和建议。
- 在 Files changed 页面发布行内评论。
- 在 Checks 区域发布 `Prism Reviewer` 检查结果。

## 截图

PR 总结效果：

<p>
  <img src="./assets/demo-pr-summary.png" alt="Prism Reviewer PR 总结效果" width="100%">
</p>

行内评论效果：

<p>
  <img src="./assets/demo-inline-comments.png" alt="Prism Reviewer 行内评论效果" width="100%">
</p>

## 如何准备自己的 Demo PR

建议准备一个很小的 PR，只改 1 到 3 个文件，让访客能快速看懂机器人为什么评论。

推荐 demo 改动类型：

- 把硬编码数字替换成常量。
- 引入一个轻微性能问题，例如循环内重复字符串拼接。
- 引入一个可读性问题，例如命名不清晰。
- 引入一个安全问题，例如 `eval`、命令拼接、SQL 字符串拼接。

不推荐第一版 demo 使用超大 PR。太大的 PR 会让访客看不清机器人能力，也更容易受模型输出波动影响。

## README 里建议展示什么

README 首页只放两类内容：

- 一张 PR 总结截图，说明机器人能在 Conversation 里给出完整 review。
- 一张行内评论截图，说明机器人能定位到具体代码行。

更多部署细节放到 `docs/` 目录，避免 README 变成长篇教程。

## 验证 checklist

- GitHub App 已安装到 demo 仓库。
- PR 事件能在服务日志里看到 `x-github-event: pull_request`。
- PR 页面出现 Prism Reviewer 的总结评论。
- Files changed 页面出现至少一条行内评论。
- Checks 区域出现 `Prism Reviewer`。
- README 里的 demo 链接能打开。
