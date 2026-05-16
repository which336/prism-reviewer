import { describe, expect, it } from "vitest";
import { routeModel } from "../src/review/model-router.js";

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
