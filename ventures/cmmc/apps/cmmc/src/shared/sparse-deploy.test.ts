// The production deploy (.github/workflows/priv-cmmc-deploy.yml) checks out ventures/cmmc alone
// and runs this suite before it builds. A test that opens a file elsewhere in the monorepo (the
// free pages in ventures/machine-shop-guides) passes in PR CI, where everything is checked out,
// and then fails the deploy, so nothing merged after it goes live (PR #20166, then the corrective
// action log template on 2026-11-30). This catches the next one in PR CI instead: a test that
// reaches outside the venture must skip itself when the file is absent.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL("..", import.meta.url));

function testFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return testFiles(p);
    return e.name.endsWith(".test.ts") ? [p] : [];
  });
}

// A path literal that climbs five or more levels up to a sibling venture's folder.
const OUTSIDE = /["'`](?:\.\.\/){5,}(?!cmmc\/)[\w-]+\//;

describe("tests that read outside ventures/cmmc", () => {
  it("skip themselves when the deploy's sparse checkout leaves the file out", () => {
    const self = fileURLToPath(import.meta.url);
    const offenders = testFiles(SRC).filter((f) => {
      if (f === self) return false;
      const text = readFileSync(f, "utf8");
      return OUTSIDE.test(text) && !(/existsSync/.test(text) && /\.skipIf\(/.test(text));
    });
    expect(offenders.map((f) => f.slice(SRC.length))).toEqual([]);
  });
});
