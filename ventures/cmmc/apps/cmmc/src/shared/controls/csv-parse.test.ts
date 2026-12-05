// Pins the split that keeps the CMMC catalog out of the non-control import panels
// (docs/history/cmmc-sheet-import-lazy-perf-2026-12-01.md): csv-parse.ts and sheet-csv.ts import
// nothing, the readers and panels that never match a requirement id take their helpers from them,
// and the old modules re-export the very same functions, so every caller gets one implementation.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as csvImport from "./csv-import";
import * as csvParse from "./csv-parse";
import * as sheetCsv from "./sheet-csv";
import * as sheetImport from "./sheet-import";

const src = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
const importsOf = (text: string) =>
  [...text.matchAll(/^\s*(?:import|export)\b[^;]*?\bfrom\s+"([^"]+)"/gms)].map((m) => m[1]);

describe("catalog-free CSV helpers", () => {
  it("csv-parse.ts and sheet-csv.ts import nothing", () => {
    expect(importsOf(src("./csv-parse.ts"))).toEqual([]);
    expect(importsOf(src("./sheet-csv.ts"))).toEqual([]);
  });

  it("the old modules re-export the same functions and limits", () => {
    expect(csvImport.parseCsv).toBe(csvParse.parseCsv);
    expect(csvImport.IMPORT_MAX_BYTES).toBe(csvParse.IMPORT_MAX_BYTES);
    expect(csvImport.IMPORT_MAX_ROWS).toBe(csvParse.IMPORT_MAX_ROWS);
    expect(sheetImport.gridToCsv).toBe(sheetCsv.gridToCsv);
    expect(sheetImport.looksLikeWorkbook).toBe(sheetCsv.looksLikeWorkbook);
  });

  const readers = ["assets", "suppliers", "gauges", "ncr", "ca", "personnel", "documents"];
  const panels = ["Asset", "Supplier", "Gauge", "Ncr", "Ca", "People", "Document"];
  it.each(readers)("%s-import.ts takes the CSV reader from csv-parse", (r) => {
    const from = importsOf(src(`../${r}-import.ts`));
    expect(from).toContain("./controls/csv-parse");
    expect(from).not.toContain("./controls/csv-import");
    expect(from).not.toContain("./controls/sheet-import");
  });
  it.each(panels)("views/%sImport.tsx takes the sheet helpers from sheet-csv", (p) => {
    const from = importsOf(src(`../../client/views/${p}Import.tsx`));
    expect(from).toContain("@shared/controls/sheet-csv");
    expect(from).not.toContain("@shared/controls/sheet-import");
    expect(from).not.toContain("@shared/controls/csv-import");
  });
});

// Red team 2026-12-01: this file pinned only the imports, so every mutant of the reader itself got
// past it. These pin the reader's behaviour where it lives.
describe("parseCsv", () => {
  const { parseCsv, IMPORT_MAX_ROWS } = csvParse;

  it("keeps the 3000-row limit the panels quote", () => {
    expect(IMPORT_MAX_ROWS).toBe(3000);
  });

  it("reads quoted cells, doubled quotes and quoted newlines", () => {
    expect(parseCsv('"a, b","say ""hi""","two\nlines",plain')).toEqual([
      ["a, b", 'say "hi"', "two\nlines", "plain"],
    ]);
    // A quote inside an unquoted cell is just a character.
    expect(parseCsv('5" pipe,x')).toEqual([['5" pipe', "x"]]);
  });

  it("keeps a last cell with no newline, and adds no row for a trailing newline", () => {
    expect(parseCsv("only")).toEqual([["only"]]);
    expect(parseCsv("a\r\n")).toEqual([["a"]]);
    expect(parseCsv("a,\nb,")).toEqual([
      ["a", ""],
      ["b", ""],
    ]);
  });

  it("picks the delimiter from the first 10 lines, comma on a tie", () => {
    expect(parseCsv("a;b,c")).toEqual([["a;b", "c"]]);
    const lines = [...Array.from({ length: 10 }, () => "a;b"), ",".repeat(30)];
    expect(parseCsv(lines.join("\n"))[0]).toEqual(["a", "b"]);
  });
});
