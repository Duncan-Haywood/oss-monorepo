// Guard (red team 2026-12-03): money times a basis-point rate goes through applyBps, which rounds
// half away from zero and stays exact past 2**53. A hand-rolled `Math.round((cents * bps) / 10_000)`
// rounds a negative half toward zero and can be a cent off on large figures; three copies were
// found and replaced (tm-tickets markup, payroll-report and timesheets burden).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const HAND_ROLLED = /\*\s*\w*bps\w*\s*\)?\s*\/\s*(?:10_?000|BPS_DENOMINATOR)\b/i;

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return e.name === "node_modules" ? [] : sources(p);
    return /\.(ts|tsx|mjs)$/.test(e.name) && !/\.test\./.test(e.name) ? [p] : [];
  });
}

describe("basis-point money math", () => {
  it("goes through applyBps, not a hand-rolled cents * bps / 10_000", () => {
    const root = join(__dirname, "..");
    const offenders = sources(root).flatMap((file) =>
      readFileSync(file, "utf8")
        .split("\n")
        .map((line, i) => ({ file: file.slice(root.length + 1), n: i + 1, line }))
        .filter(({ file: f, line }) => HAND_ROLLED.test(line) && !f.endsWith("payapp-math.ts")),
    );
    expect(offenders.map((o) => `${o.file}:${o.n}: ${o.line.trim()}`)).toEqual([]);
  });

  it("the pattern it looks for matches the copies it replaced", () => {
    expect(HAND_ROLLED.test("Math.round((subtotal * bps) / 10_000)")).toBe(true);
    expect(HAND_ROLLED.test("Math.round((c.wagesCents * burdenBps) / 10_000)")).toBe(true);
    expect(HAND_ROLLED.test("applyBps(subtotal, bps)")).toBe(false);
  });
});
