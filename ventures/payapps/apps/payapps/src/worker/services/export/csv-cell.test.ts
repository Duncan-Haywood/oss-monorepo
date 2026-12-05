// The formula guard on CSV cells: text a spreadsheet would run is defused, a plain number is not.
import { describe, expect, it } from "vitest";
import { sampleDocument } from "../../../../test/unit/fixtures";
import { continuationCsv, csvCell, summaryCsv } from "./csv";

describe("csvCell", () => {
  it("prefixes every formula trigger with an apostrophe", () => {
    for (const s of ["=1+1", "+cmd", "-2+3", "@SUM(A1)", "\tx", "\rx"]) {
      expect(csvCell(s).replace(/^"|"$/g, "")).toBe(`'${s}`);
    }
  });

  it("lets a plain negative or signed-free number through as a number", () => {
    expect(csvCell("-12.50")).toBe("-12.50");
    expect(csvCell("-3")).toBe("-3");
    expect(csvCell(-12.5)).toBe("-12.5");
  });

  it("quotes commas and quotes (RFC 4180)", () => {
    expect(csvCell('a,"b"')).toBe('"a,""b"""');
    expect(csvCell(null)).toBe("");
  });
});

// The sheets themselves, on the edges a sample job never reaches: one unit-price line, a quantity
// entered in dollars, a job with no contract sum yet, and the summary's optional rows.
describe("continuationCsv and summaryCsv edges", () => {
  const qty = {
    unit: "LF",
    unitPriceMicros: 12_500_000,
    contractQuantityMilli: 800_000,
    thisPeriodMilli: 200_000,
    toDateMilli: 200_000,
    exact: true,
  };

  it("adds the quantity columns for a job with a single unit-price line", () => {
    const rows = continuationCsv({ ...sampleDocument(), quantities: { L1: qty } })
      .trim()
      .split("\r\n");
    expect(rows[0]).toContain("Unit price");
    expect(rows[1]?.endsWith(",LF,12.5,800,200,200")).toBe(true);
    // A line with no quantities keeps the column count, empty.
    expect(rows[2]?.endsWith(",,,,,")).toBe(true);
  });

  it("leaves 'quantity this period' empty when the period's work was entered in dollars", () => {
    const rows = continuationCsv({
      ...sampleDocument(),
      quantities: { L1: { ...qty, thisPeriodMilli: null, exact: false } },
    })
      .trim()
      .split("\r\n");
    expect(rows[1]?.endsWith(",LF,12.5,800,,about 200")).toBe(true);
  });

  it("leaves the totals' % empty, never NaN, on a job with no scheduled value", () => {
    const doc = sampleDocument({ lines: 0 });
    const rows = continuationCsv(doc).trim().split("\r\n");
    expect(rows.at(-1)).toBe(",TOTALS,0,0,0,0,0,,0,0,");
    expect(continuationCsv(doc)).not.toContain("NaN");
  });

  it("says 'none' for per-line rates and adds no line 7 note when certificates match", () => {
    const csv = summaryCsv(sampleDocument());
    expect(csv).toContain("Lines held at their own retainage rate,none\r\n");
    expect(csv).not.toContain("Line 7 note");
  });
});
