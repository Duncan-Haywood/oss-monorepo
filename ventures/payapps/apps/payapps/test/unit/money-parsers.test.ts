// Guard (red team, 2026-11-29): dollar text is parsed in one place, `parseDollarsToCents` in
// src/shared/money.ts. Three copies elsewhere stripped every comma before reading the number, so
// "1234,56" (a comma-decimal spreadsheet cell) or "1,00" (a typo for 1.00) became 100 times the
// amount. This fails when a new copy of that comma-stripping pattern appears outside money.ts.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..", "..");
const SRC = join(ROOT, "src");
// A regex literal that deletes "$" and "," together: /[$,\s]/g, /[,$]/g, /[\$,]/g and the like.
const STRIP = /replace\(\s*\/\[(?=[^\]]*,)(?=[^\]]*\$)[^\]]*\]\+?\/g/;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [p] : [];
  });
}

describe("money parsing", () => {
  it("has one dollar parser: nothing outside money.ts strips commas from dollar text", () => {
    const offenders = files(SRC)
      .filter((p) => relative(SRC, p) !== join("shared", "money.ts"))
      .flatMap((p) =>
        readFileSync(p, "utf8")
          .split("\n")
          .map((line, i) => (STRIP.test(line) ? `${relative(ROOT, p)}:${i + 1}` : null))
          .filter((x): x is string => x !== null),
      );
    expect(offenders, "use parseDollarsToCents from src/shared/money.ts").toEqual([]);
  });

  it("the pattern matches the copies it exists to stop", () => {
    expect(STRIP.test('s.trim().replace(/[$,\\s]/g, "")')).toBe(true);
    expect(STRIP.test('t.replace(/[,$]/g, "")')).toBe(true);
    expect(STRIP.test('t.replace(/[\\s]/g, "")')).toBe(false);
  });
});
