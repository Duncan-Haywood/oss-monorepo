import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { dayWord } from "./day-word";

describe("dayWord", () => {
  it("says 1 day, and days for every other count", () => {
    expect(dayWord(1)).toBe("1 day");
    expect(dayWord(0)).toBe("0 days");
    expect(dayWord(2)).toBe("2 days");
    expect(dayWord(45)).toBe("45 days");
  });
});

// A count printed as `${n} days late` reads "1 days late" the first day it is true. Every such
// template in src either goes through dayWord, handles 1 on the same line (`n === 1 ? ...`), or is
// listed here with the reason its count is never 1.
const NEVER_ONE: Record<string, string> = {
  "src/shared/cash-report.ts: out ${first.ageDays} days ago":
    "only shown past OWNER_PAYMENT_FOLLOW_UP_DAYS (30)",
};

const ROOT = join(__dirname, "..", "..");
function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return sources(p);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

describe("day counts in sentences", () => {
  it("never print a bare `${n} days` that can read '1 days'", () => {
    const pattern = /(\w+ )?\$\{[^}]+\} days (late|past due|overdue|later|old|out|ago)\b/g;
    const found: string[] = [];
    for (const file of sources(join(ROOT, "src"))) {
      const rel = relative(ROOT, file);
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (line.includes("=== 1")) return;
          for (const m of line.matchAll(pattern)) {
            if (!NEVER_ONE[`${rel}: ${m[0]}`]) found.push(`${rel}:${i + 1}: ${m[0]}`);
          }
        });
    }
    expect(found).toEqual([]);
  });
});
