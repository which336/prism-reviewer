import { describe, expect, it } from "vitest";
import { DeliveryDedupe } from "../src/github/delivery-dedupe.js";

// 验证同一个 GitHub delivery id 不会重复触发 Review。
describe("GitHub delivery dedupe", () => {
  it("标记重复 delivery", () => {
    const dedupe = new DeliveryDedupe();

    expect(dedupe.mark(undefined)).toBe("missing");
    expect(dedupe.mark("delivery-1")).toBe("new");
    expect(dedupe.mark("delivery-1")).toBe("duplicate");
  });
});
