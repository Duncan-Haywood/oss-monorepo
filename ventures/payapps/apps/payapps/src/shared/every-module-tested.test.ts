// Every module in src/shared is imported by at least one test (red team 2026-11-29). Two were not:
// change-order-request.ts, the model behind the before/after contract sums on every change order
// request PDF, and calendar-date.ts. A seeded bug in an unimported file can never be caught, so a
// new shared module now fails here until a test imports it.
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const here = dirname(fileURLToPath(import.meta.url));
const src = dirname(here);

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === "node_modules") return [];
    const p = join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

const isTest = (p: string) => /\.test\.tsx?$/.test(p);
const all = walk(src);
const tests = all.filter(isTest);
const testText = tests.map((t) => ({ dir: dirname(t), text: readFileSync(t, "utf8") }));
const imported = new Set<string>();
for (const t of testText) {
  for (const m of t.text.matchAll(
    /(?:from|import)\s*\(?\s*["']((?:\.{1,2}|@shared)\/[^"']+)["']/g,
  )) {
    const spec = m[1] as string;
    const path = spec.startsWith("@shared/") ? join(here, spec.slice(8)) : join(t.dir, spec);
    imported.add(path.replace(/\.tsx?$/, ""));
  }
}

const modules = walk(here).filter((p) => /\.ts$/.test(p) && !isTest(p) && !p.endsWith(".d.ts"));

describe("src/shared test coverage by import", () => {
  it("finds the modules and the tests", () => {
    expect(modules.length).toBeGreaterThan(50);
    expect(tests.length).toBeGreaterThan(50);
  });

  it("has a test importing every shared module", () => {
    const missing = modules
      .filter((p) => !imported.has(p.replace(/\.ts$/, "")) && !imported.has(dirname(p)))
      .map((p) => relative(src, p));
    expect(missing).toEqual([]);
  });
});
