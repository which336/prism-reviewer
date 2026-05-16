import { describe, expect, it } from "vitest";
import {
  buildCheckRunAnnotations,
  checkConclusionFor,
  checkSummaryFor,
} from "../src/github/checks.js";

// 验证 GitHub Checks annotation 的严重级别、结论和摘要统计。
describe("GitHub Checks annotation", () => {
  it("把 finding 映射为 GitHub Checks annotation", () => {
    const annotations = buildCheckRunAnnotations([
      {
        file: "src/demo.ts",
        line: 12,
        severity: "high",
        title: "危险调用",
        body: "这里会触发注入风险。",
        suggestion: "改用白名单映射。",
      },
      {
        file: "src/no-line.ts",
        severity: "low",
        title: "无行号",
        body: "无行号 finding 不能转成 annotation。",
      },
    ]);

    expect(annotations).toEqual([
      {
        path: "src/demo.ts",
        start_line: 12,
        end_line: 12,
        annotation_level: "failure",
        title: "危险调用",
        message: "这里会触发注入风险。",
        raw_details: "建议：改用白名单映射。",
      },
    ]);
  });

  it("根据严重级别生成 check conclusion", () => {
    expect(
      checkConclusionFor({
        runId: "run",
        summary: "ok",
        findings: [],
        filesReviewed: 1,
      }),
    ).toBe("success");

    expect(
      checkConclusionFor({
        runId: "run",
        summary: "warn",
        findings: [
          {
            file: "src/demo.ts",
            line: 1,
            severity: "medium",
            title: "类型风险",
            body: "需要补类型。",
          },
        ],
        filesReviewed: 1,
      }),
    ).toBe("neutral");

    expect(
      checkConclusionFor({
        runId: "run",
        summary: "blocking",
        findings: [
          {
            file: "src/demo.ts",
            line: 1,
            severity: "critical",
            title: "安全风险",
            body: "需要阻塞合并。",
          },
        ],
        filesReviewed: 1,
      }),
    ).toBe("action_required");
  });

  it("生成中文摘要", () => {
    expect(
      checkSummaryFor({
        runId: "run",
        summary: "发现 1 个问题。",
        findings: [
          {
            file: "src/demo.ts",
            line: 1,
            severity: "nit",
            title: "小问题",
            body: "格式可以更好。",
          },
        ],
        filesReviewed: 2,
      }),
    ).toContain("已审查文件数：2");
  });
});
