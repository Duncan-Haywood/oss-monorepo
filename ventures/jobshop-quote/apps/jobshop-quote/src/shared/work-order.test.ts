import { describe, expect, it } from "vitest";
import {
  nextWorkOrder,
  normalizeWorkOrder,
  workOrderError,
  workOrderInput,
  workOrderPrefixError,
  workOrderPrefixInput,
  workOrderStartInput,
} from "./work-order";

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
  it("counts on from the longest number it accepts, 15 digits", () => {
    expect(nextWorkOrder(`${"0".repeat(14)}7`)).toBe(`${"0".repeat(14)}8`);
  });
});

describe("a shop's series", () => {
  it("writes the prefix before the count", () => {
    const wo = { prefix: "WO-", start: null };
    expect(nextWorkOrder(null, wo)).toBe("WO-1001");
    expect(nextWorkOrder("1041", wo)).toBe("WO-1042");
    expect(nextWorkOrder("0099", wo)).toBe("WO-0100");
  });
  it("starts from the set number, and jumps to it when it is above the highest", () => {
    expect(nextWorkOrder(null, { prefix: null, start: "5000" })).toBe("5000");
    expect(nextWorkOrder("1200", { prefix: null, start: "5000" })).toBe("5000");
    expect(nextWorkOrder("5000", { prefix: null, start: "5000" })).toBe("5001");
    expect(nextWorkOrder("6100", { prefix: null, start: "5000" })).toBe("6101");
  });
  it("takes its width from the set number when that is wider", () => {
    expect(nextWorkOrder(null, { prefix: "26-", start: "001" })).toBe("26-001");
    expect(nextWorkOrder("1", { prefix: "26-", start: "001" })).toBe("26-002");
    expect(nextWorkOrder("009", { prefix: "26-", start: "001" })).toBe("26-010");
    expect(nextWorkOrder("999", { prefix: "26-", start: "001" })).toBe("26-1000");
  });
  it("every number it gives is one a shop could type", () => {
    for (const prefix of ["WO-", "J", "26-", "A#", "WO ", "x".repeat(16)]) {
      const s = normalizeWorkOrder(prefix) ?? "";
      expect(workOrderPrefixError(s), s).toBeNull();
      expect(
        workOrderError(nextWorkOrder("9".repeat(15), { prefix: s, start: null })),
        s,
      ).toBeNull();
    }
  });
  it("checks the settings fields", () => {
    expect(workOrderPrefixInput.parse("  WO-  ")).toBe("WO-");
    expect(workOrderPrefixInput.parse("")).toBeNull();
    expect(workOrderPrefixInput.parse(null)).toBeNull();
    for (const bad of ["-WO", "WO<", "x".repeat(17), "=1"]) {
      expect(workOrderPrefixInput.safeParse(bad).success, bad).toBe(false);
    }
    expect(workOrderStartInput.parse(" 0001 ")).toBe("0001");
    expect(workOrderStartInput.parse("")).toBeNull();
    expect(workOrderStartInput.parse("1".repeat(15))).toBe("1".repeat(15));
    for (const bad of ["12a", "-5", "1.5", "1".repeat(16)]) {
      expect(workOrderStartInput.safeParse(bad).success, bad).toBe(false);
    }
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
