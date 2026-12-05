// Form 8829 (Schedule C line 30 by the regular method), worked by hand from the 2026 form's line arithmetic
// and the Instructions for Form 8829's line 41 table.
import { describe, expect, it } from "vitest";
import {
  depreciationPct,
  type Form8829Input,
  f8829Text,
  form8829,
  form8829Through,
} from "../../src/worker/services/books/form-8829";

const base: Form8829Input = {
  itemizes: false,
  mortgageInterestCents: 1_200_000,
  realEstateTaxesCents: 400_000,
  insuranceCents: 120_000,
  rentCents: 0,
  repairsCents: 80_000,
  utilitiesCents: 360_000,
  otherCents: 0,
  directRepairsCents: 15_000,
  carryoverOperatingCents: 0,
  carryoverDepreciationCents: 0,
  depreciation: { basisCents: 30_000_000, landCents: 6_000_000, firstUsed: "2022-03" },
};
const line = (r: ReturnType<typeof form8829>, n: string) => r.lines.find((l) => l.line === n);
const must = (r: ReturnType<typeof form8829>, n: string) => {
  const l = line(r, n);
  if (!l) throw new Error(`no line ${n}`);
  return l;
};
const dep = { basisCents: 30_000_000, landCents: 6_000_000, firstUsed: "2022-03" };

describe("form8829", () => {
  it("works a reseller's 200 of 2,000 sq ft with the standard deduction and room under line 8", () => {
    const r = form8829(base, 200, 2000, 2_000_000, 2026);
    expect(r.businessPctHundredths).toBe(1000); // 10.00%
    // Standard deduction: mortgage interest and taxes on lines 16 and 17, not 10 and 11.
    expect(line(r, "10")?.indirect).toBe(0);
    expect(line(r, "16")?.indirect).toBe(1_200_000);
    expect(line(r, "17")?.indirect).toBe(400_000);
    expect(line(r, "15")?.amount).toBe(2_000_000);
    // Line 23 (b): 12,000 + 4,000 + 1,200 + 800 + 3,600 = $21,600; line 24 is 10% of it.
    expect(line(r, "23")?.indirect).toBe(2_160_000);
    expect(line(r, "23")?.direct).toBe(15_000);
    expect(line(r, "24")?.amount).toBe(216_000);
    expect(line(r, "26")?.amount).toBe(231_000);
    expect(line(r, "27")?.amount).toBe(231_000);
    // Part III: ($300,000 − $60,000) × 10% × 2.564% = $615.36.
    expect(line(r, "39")?.amount).toBe(24_000_000);
    expect(line(r, "40")?.amount).toBe(2_400_000);
    expect(line(r, "41")?.amount).toBe(2564);
    expect(r.depreciationCents).toBe(61_536);
    expect(line(r, "33")?.amount).toBe(61_536);
    // Line 36: $2,310 + $615.36.
    expect(r.line36Cents).toBe(292_536);
    expect(r.carryoverOperatingCents).toBe(0);
    expect(r.carryoverDepreciationCents).toBe(0);
    expect(f8829Text(must(r, "7"))).toBe("10.00%");
    expect(f8829Text(must(r, "41"))).toBe("2.564%");
    expect(f8829Text(must(r, "20"))).toBe("(a) 150.00  (b) 800.00");
  });

  it("holds operating costs and depreciation to line 8 and carries the rest (lines 43 and 44)", () => {
    const r = form8829(base, 200, 2000, 100_000, 2026);
    expect(line(r, "27")?.amount).toBe(100_000);
    expect(line(r, "28")?.amount).toBe(0);
    expect(line(r, "33")?.amount).toBe(0);
    expect(r.line36Cents).toBe(100_000);
    expect(r.carryoverOperatingCents).toBe(131_000);
    expect(r.carryoverDepreciationCents).toBe(61_536);
    expect(r.warnings.join(" ")).toMatch(/\$1,925\.36 carries to next year/);
  });

  it("lets an itemizer's mortgage interest and taxes through line 14 even past line 8", () => {
    const r = form8829({ ...base, itemizes: true }, 200, 2000, 100_000, 2026);
    expect(line(r, "12")?.indirect).toBe(1_600_000);
    expect(line(r, "14")?.amount).toBe(160_000);
    expect(line(r, "15")?.amount).toBe(0);
    expect(line(r, "16")?.indirect).toBe(0);
    expect(line(r, "27")?.amount).toBe(0);
    expect(r.line36Cents).toBe(160_000);
    expect(r.warnings.join(" ")).toMatch(/Line 11 Worksheet/);
  });

  it("uses last year's carryovers on lines 25 and 31", () => {
    const r = form8829(
      { ...base, carryoverOperatingCents: 50_000, carryoverDepreciationCents: 20_000 },
      200,
      2000,
      2_000_000,
      2026,
    );
    expect(line(r, "26")?.amount).toBe(281_000);
    expect(line(r, "32")?.amount).toBe(81_536);
    expect(r.line36Cents).toBe(281_000 + 81_536);
  });

  it("a renter has rent on line 19 and no Part III", () => {
    const r = form8829(
      {
        ...base,
        mortgageInterestCents: 0,
        realEstateTaxesCents: 0,
        rentCents: 1_800_000,
        depreciation: null,
      },
      150,
      1000,
      2_000_000,
      2026,
    );
    // 15% of (18,000 + 1,200 + 800 + 3,600) = $3,540, plus the $150 direct repair.
    expect(r.line36Cents).toBe(354_000 + 15_000);
    expect(line(r, "42")?.amount).toBeNull();
  });

  it("takes line 41 from the instructions' table", () => {
    expect(depreciationPct("2026-01", 2026).pct).toBe(2.461);
    expect(depreciationPct("2026-03", 2026).pct).toBe(2.033);
    expect(depreciationPct("2026-12", 2026).pct).toBe(0.107);
    expect(depreciationPct("2010-06", 2026).pct).toBe(2.564);
    expect(depreciationPct("1990-06", 2026).pct).toBeNull();
    expect(depreciationPct("2027-01", 2026).pct).toBeNull();
    // First year: ($240,000 × 10%) × 2.033% = $487.92.
    const r = form8829(
      { ...base, depreciation: { ...dep, firstUsed: "2026-03" } },
      200,
      2000,
      2_000_000,
      2026,
    );
    expect(r.depreciationCents).toBe(48_792);
    expect(line(r, "41")?.note).toMatch(/Form 4562, line 19j/);
  });

  it("leaves depreciation out, with a warning, where the table does not reach", () => {
    const r = form8829(
      { ...base, depreciation: { ...dep, firstUsed: "1985-01" } },
      200,
      2000,
      2_000_000,
      2026,
    );
    expect(r.depreciationCents).toBe(0);
    expect(r.warnings.join(" ")).toMatch(/Pub\. 946/);
  });

  it("scales the year's costs and depreciation to a quarterly period, carryovers whole", () => {
    const q = form8829Through({ ...base, carryoverOperatingCents: 10_000 }, 3);
    expect(q.utilitiesCents).toBe(90_000);
    expect(q.carryoverOperatingCents).toBe(10_000);
    const r = form8829(q, 200, 2000, 2_000_000, 2026);
    expect(r.depreciationCents).toBe(15_384); // $615.36 × 3/12
  });
});
