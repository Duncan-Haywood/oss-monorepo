import { describe, expect, it } from "vitest";
import {
  form1099Csv,
  form1099DefaultYear,
  form1099DueDate,
  form1099Sheet,
  form1099Threshold,
  form1099Years,
} from "./form-1099";

const sum = (
  vendor: string,
  subcontractCents: number,
  extra: Partial<{ otherCents: number; costs: number; projectIds: string[] }> = {},
) => ({
  vendor,
  subcontractCents,
  otherCents: 0,
  costs: 1,
  projectIds: ["p1"],
  ...extra,
});

describe("form1099Threshold", () => {
  it("is $600 through 2025 and $2,000 from 2026, indexed from 2027", () => {
    expect(form1099Threshold(2024)).toEqual({ cents: 60_000, indexed: false });
    expect(form1099Threshold(2025)).toEqual({ cents: 60_000, indexed: false });
    expect(form1099Threshold(2026)).toEqual({ cents: 200_000, indexed: false });
    expect(form1099Threshold(2027)).toEqual({ cents: 200_000, indexed: true });
  });
});

describe("form1099DueDate", () => {
  it("is January 31, moved to Monday when it falls on a weekend", () => {
    expect(form1099DueDate(2024)).toBe("2025-01-31"); // a Friday
    expect(form1099DueDate(2025)).toBe("2026-02-02"); // Saturday -> Monday
    expect(form1099DueDate(2026)).toBe("2027-02-01"); // Sunday -> Monday
  });
});

describe("years", () => {
  it("offers the first cost's year to this year, newest first", () => {
    expect(form1099Years("2026-12-03", "2024-05-01")).toEqual([2026, 2025, 2024]);
    expect(form1099Years("2026-12-03", null)).toEqual([2026]);
    expect(form1099Years("2026-12-03", "2030-01-01")).toEqual([2026]);
    expect(form1099Years("2026-12-03", "1990-01-01")[0]).toBe(2026);
    expect(form1099Years("2026-12-03", "1990-01-01").at(-1)).toBe(2020);
  });
  it("opens on last year in January and February, this year otherwise", () => {
    expect(form1099DefaultYear("2027-01-15")).toBe(2026);
    expect(form1099DefaultYear("2027-02-28")).toBe(2026);
    expect(form1099DefaultYear("2027-03-01")).toBe(2027);
  });
});

describe("form1099Sheet", () => {
  it("groups spellings of one sub, nets credits, counts only subcontract costs", () => {
    const s = form1099Sheet(2026, [
      sum("Ace Drywall, Inc.", 150_000, { costs: 3, otherCents: 5_000, projectIds: ["p1"] }),
      sum("ace  drywall LLC", 60_000, { projectIds: ["p2"] }),
      sum("Sun Valley Electric", 250_000, { costs: 2 }),
      sum("Sun Valley Electric ", -50_000),
      sum("ABC Supply", 0, { otherCents: 99_000 }),
      sum("Refund Only", -10_000),
      sum("  ", 5_000),
    ]);
    expect(s.rows.map((r) => [r.name, r.subcontractCents, r.overThreshold])).toEqual([
      ["Ace Drywall, Inc.", 210_000, true],
      ["Sun Valley Electric", 200_000, true],
    ]);
    expect(s.rows[0]).toMatchObject({
      alsoSavedAs: ["ace drywall LLC"],
      otherCents: 5_000,
      costs: 4,
      jobs: 2,
    });
    expect(s.overThreshold).toBe(2);
    expect(s.dueDate).toBe("2027-02-01");
  });
  it("uses the year's threshold: $1,000 is reportable in 2025, not in 2026", () => {
    expect(form1099Sheet(2025, [sum("Ace", 100_000)]).rows[0]?.overThreshold).toBe(true);
    expect(form1099Sheet(2026, [sum("Ace", 100_000)]).rows[0]?.overThreshold).toBe(false);
    expect(form1099Sheet(2026, [sum("Ace", 200_000)]).rows[0]?.overThreshold).toBe(true);
  });
  it("reports unnamed subcontract costs as given, zero when none, never negative", () => {
    // The page warns about costs with no vendor only when this is above zero.
    expect(form1099Sheet(2026, [sum("Ace", 100_000)]).unnamedSubcontractCents).toBe(0);
    expect(form1099Sheet(2026, [], 12_345).unnamedSubcontractCents).toBe(12_345);
    expect(form1099Sheet(2026, [], -500).unnamedSubcontractCents).toBe(0);
  });
});

describe("form1099Csv", () => {
  it("writes one row per sub, amounts as decimals, formulas defused", () => {
    const csv = form1099Csv(
      form1099Sheet(2026, [sum('=HYPERLINK("x")', 250_000), sum("Smith, Jones & Co", 1_050)]),
    );
    const lines = csv.trimEnd().split("\r\n");
    expect(lines[0]).toContain("Subcontract costs 2026");
    expect(lines[0]).toContain("At or over $2,000");
    expect(lines[1]).toBe(`"'=HYPERLINK(""x"")",,2500.00,yes,0.00,1,1,,,`);
    expect(lines[2]).toBe(`"Smith, Jones & Co",,10.50,no,0.00,1,1,,,`);
  });
});
