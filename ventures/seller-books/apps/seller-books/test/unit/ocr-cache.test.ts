// The OCR engine's files are served for a year without revalidation (public/_headers), which is only safe
// because their directory is named for the versions of what is in it (vite.config.ts, OCR_DIR). Perf,
// 2026-12-01 (docs/history/seller-books-ocr-cache-perf-2026-12-01.md).
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { OCR_DIR } from "../../vite.config.ts";

const require = createRequire(import.meta.url);
const versionOf = (pkg: string): string => require(pkg).version;

describe("OCR asset caching", () => {
  it("names the directory for tesseract.js and the model package", () => {
    expect(OCR_DIR).toBe(
      `ocr/tesseract-${versionOf("tesseract.js/package.json")}-eng-${versionOf("@tesseract.js-data/eng/package.json")}`,
    );
  });

  it("caches /ocr/* for a year, immutable, and nothing else", () => {
    const headers = readFileSync(new URL("../../public/_headers", import.meta.url), "utf8");
    const rules = headers
      .split("\n")
      .filter((l) => l && !l.startsWith("#"))
      .join("\n");
    expect(rules).toMatch(/^\/ocr\/\*\n {2}Cache-Control: public, max-age=31536000, immutable$/m);
    expect(rules.match(/Cache-Control/g)).toHaveLength(1);
  });
});
