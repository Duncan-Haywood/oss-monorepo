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
