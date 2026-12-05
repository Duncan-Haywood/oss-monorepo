// Every CSV cell writer in PayApps either runs text through formulaSafe (csv-safe.ts) or says, with a
// "csv-safe: importer-only" comment just above it, that the file goes only to another system's
// importer. A new export that forgets both would hand a typed "=HYPERLINK(...)" to the customer's
// spreadsheet as a live formula (OWASP "CSV Injection"); this fails it in CI instead of waiting for a
// red-team run (red team, 2026-12-01).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..");
const DEFINES_CELL = /(?:function\s+csvCell\b|(?:const|let)\s+csvCell\s*=)/;

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === "node_modules" ? [] : sources(p);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [p] : [];
  });
}

describe("CSV cell writers", () => {
  const writers = sources(SRC).filter((f) => DEFINES_CELL.test(readFileSync(f, "utf8")));

  it("finds the known writers", () => {
    expect(writers.length).toBeGreaterThanOrEqual(5);
  });

  it.each(writers.map((f) => [relative(SRC, f), f]))(
    "%s guards formulas or says why not",
    (_, f) => {
      const text = readFileSync(f, "utf8");
      const lines = text.split("\n");
      const at = lines.findIndex((l) => DEFINES_CELL.test(l));
      const above = lines.slice(Math.max(0, at - 3), at).join("\n");
      const ok = /\bformulaSafe\(/.test(text) || /csv-safe: importer-only/.test(above);
      expect(
        ok,
        `${relative(SRC, f)}: call formulaSafe on text cells, or mark csvCell "// csv-safe: importer-only" with the reason`,
      ).toBe(true);
    },
  );
});
