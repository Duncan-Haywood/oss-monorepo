import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { formulaSafe } from "./csv-safe";

describe("formulaSafe", () => {
  it("prefixes text a spreadsheet would run", () => {
    for (const s of ["=1+1", '=HYPERLINK("http://x","y")', "+1", "-cmd", "@SUM(A1)", "\tx", "\rx"])
      expect(formulaSafe(s)).toBe(`'${s}`);
  });
  it("leaves plain numbers and ordinary text alone", () => {
    for (const s of ["-12.50", "12", "0.5", "-3", "Mobilization", "", "a=b", "Total"])
      expect(formulaSafe(s)).toBe(s);
  });
});

// Red team 2026-11-29: the Procore invoice and placement sheets each had their own CSV quoting with no
// formula guard, so a GC's SOV description such as =HYPERLINK(...) ran in the sub's spreadsheet. Every
// file under src that defines its own csvCell must now call formulaSafe, unless it builds a file only
// another system's importer reads (listed here with the reason).
const IMPORTER_ONLY: Record<string, string> = {
  "shared/gc-export/trimble-pay-sov.ts":
    "uploaded to Trimble Pay's Bulk upload, which would store the apostrophe in the line description",
  "shared/il-ctp.ts":
    "uploaded to IDOL's CTP Full Import, which would store the apostrophe in the field",
};

const src = dirname(dirname(fileURLToPath(import.meta.url)));
function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === "node_modules") return [];
    const p = join(dir, e.name);
    if (e.isDirectory()) return walk(p);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : [];
  });
}

describe("every CSV writer guards formulas", () => {
  it("each csvCell definition calls formulaSafe or is an importer-only file", () => {
    const writers = walk(src)
      .map((p) => ({ rel: relative(src, p).split("\\").join("/"), text: readFileSync(p, "utf8") }))
      .filter((f) => /(function csvCell\b|const csvCell\s*=)/.test(f.text));
    expect(writers.length).toBeGreaterThan(3);
    const unguarded = writers
      .filter((f) => !f.text.includes("formulaSafe(") && !(f.rel in IMPORTER_ONLY))
      .map((f) => f.rel);
    expect(unguarded).toEqual([]);
    for (const rel of Object.keys(IMPORTER_ONLY)) expect(writers.map((f) => f.rel)).toContain(rel);
  });
});
