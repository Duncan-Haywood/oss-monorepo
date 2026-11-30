import { describe, expect, it } from "vitest";
import { nextWorkOrder, normalizeWorkOrder, workOrderError, workOrderInput } from "./work-order";

describe("nextWorkOrder", () => {
  it("starts at 1001 and counts on, keeping leading zeros", () => {
    expect(nextWorkOrder(null)).toBe("1001");
    expect(nextWorkOrder("1001")).toBe("1002");
    expect(nextWorkOrder("0099")).toBe("0100");
    expect(nextWorkOrder("9999")).toBe("10000");
    expect(nextWorkOrder("007")).toBe("008");
  });
  it("ignores what it cannot count from", () => {
    expect(nextWorkOrder("WO-12")).toBe("1001");
    expect(nextWorkOrder("1".repeat(16))).toBe("1001");
  });
});

describe("typed numbers", () => {
  it("normalizes spaces and blanks", () => {
    expect(normalizeWorkOrder("  WO  12 ")).toBe("WO 12");
    expect(normalizeWorkOrder("   ")).toBeNull();
    expect(normalizeWorkOrder(null)).toBeNull();
  });
  it("accepts shop formats and refuses the rest", () => {
    for (const ok of ["1001", "WO-1042", "24-117", "J 5/3", "A#7", "a.b_c"]) {
      expect(workOrderError(ok), ok).toBeNull();
    }
    for (const bad of ["-1", "1-", "WO<1>", "1 2", "x".repeat(33), "=1+1"]) {
      expect(workOrderError(bad), bad).not.toBeNull();
    }
  });
  it("the schema turns blank into null and refuses a bad one", () => {
    expect(workOrderInput.parse(undefined)).toBeNull();
    expect(workOrderInput.parse(" ")).toBeNull();
    expect(workOrderInput.parse(" WO 7 ")).toBe("WO 7");
    expect(workOrderInput.safeParse("<x>").success).toBe(false);
  });
});
