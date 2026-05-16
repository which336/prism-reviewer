import { describe, expect, it } from "vitest";
import { routeModel } from "../src/review/model-router.js";

// 验证没有模型 Key 时能自动走本地 mock 路由，保证 demo 可离线运行。
describe("model router", () => {
  it("falls back to local heuristics when no provider keys are configured", () => {
    const route = routeModel(
      "deep-review",
      [{ filename: "src/a.ts", status: "modified", additions: 1, deletions: 0, changes: 1 }],
      [],
    );

    expect(route.provider).toBe("mock");
    expect(route.model).toBe("local-heuristic-reviewer");
  });
});
