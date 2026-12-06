// California estimated tax (Form 540-ES): each expected figure is worked by hand in the comment beside it
// from FTB's 2026 worksheet, the 2025 rate schedules and the 2025 Form 540 (sources in
// src/shared/ca-estimated-tax.ts), or printed by FTB itself.
import {
  CA_RULES,
  type CaInput,
  caDueDates,
  caEstimate,
  caExemptionCredits,
  caScheduleTax,
  type YearRules,
} from "@shared/ca-estimated-tax";
import { describe, expect, it } from "vitest";

const D = (n: number) => Math.round(n * 100);
const base: CaInput = {
  year: 2026,
  filing: "single",
  federalAgi: D(80_000),
  priorYearTax: null,
  priorYearAgi: null,
  withholding: 0,
  asOf: "2026-03-01",
};

describe("caScheduleTax", () => {
  it("matches FTB's own worked example: joint, $125,000 taxable -> $4,768.10", () => {
    // 2025 California Tax Rate Schedules, "How to Figure Tax", Chris and Pat Smith.
    expect(caScheduleTax(D(125_000), "mfj")).toBe(D(4_768.1));
    expect(caScheduleTax(D(125_000), "qss")).toBe(D(4_768.1));
  });
  it("lands on each schedule's printed base amount at a bracket edge", () => {
    expect(caScheduleTax(D(72_724), "single")).toBe(D(3_201.97)); // Schedule X, 9.3% row
    expect(caScheduleTax(D(742_953), "mfs")).toBe(D(72_219.84)); // Schedule X, 12.3% row
    expect(caScheduleTax(D(98_990), "hoh")).toBe(D(3_616.45)); // Schedule Z, 9.3% row
    expect(caScheduleTax(D(1_485_906), "mfj")).toBe(D(144_439.65)); // Schedule Y, 12.3% row
    expect(caScheduleTax(0, "single")).toBe(0);
  });
});

describe("caExemptionCredits", () => {
  const r = CA_RULES[2026] as YearRules;
  it("gives $153 per personal exemption and $475 per dependent under the AGI line", () => {
    expect(caExemptionCredits(r, "single", D(100_000), 0, 0)).toBe(D(153));
    expect(caExemptionCredits(r, "mfj", D(100_000), 0, 2)).toBe(D(153 * 2 + 475 * 2));
    expect(caExemptionCredits(r, "hoh", D(100_000), 1, 1)).toBe(D(153 * 2 + 475));
  });
  it("cuts $6 per exemption for each $2,500 (or part) over the line", () => {
    // Single: $262,203 is $10,000 over $252,203: 4 steps, $24 off each. 153 - 24 + 2 x (475 - 24) = 1,031.
    expect(caExemptionCredits(r, "single", D(262_203), 0, 2)).toBe(D(129 + 902));
    // One dollar over is a whole step.
    expect(caExemptionCredits(r, "single", D(252_204), 0, 0)).toBe(D(147));
    // Separate return: $1,250 steps, so $10,000 over is 8 steps, $48 off.
    expect(caExemptionCredits(r, "mfs", D(262_203), 0, 0)).toBe(D(105));
    // Far over the line: never below zero.
    expect(caExemptionCredits(r, "single", D(5_000_000), 0, 3)).toBe(0);
  });
});

describe("caDueDates", () => {
  it("gives FTB's 2026 dates", () => {
    expect(caDueDates(2026)).toEqual(["2026-04-15", "2026-06-15", "2026-09-15", "2027-01-15"]);
  });
  it("moves a date past a weekend or Martin Luther King Jr. Day", () => {
    // April 15, 2023 was a Saturday; January 15, 2024 was MLK Day (a Monday).
    expect(caDueDates(2023)).toEqual(["2023-04-17", "2023-06-15", "2023-09-15", "2024-01-16"]);
    // June 15, 2025 was a Sunday.
    expect(caDueDates(2025)[1]).toBe("2025-06-16");
  });
});

describe("caEstimate", () => {
  it("returns null for a year whose worksheet is not on file", () => {
    expect(caEstimate({ ...base, year: 2025 })).toBeNull();
  });

  it("works the worksheet for a single seller and splits it 30/40/0/30", () => {
    const e = caEstimate({ ...base, priorYearTax: D(3_000), priorYearAgi: D(70_000) });
    if (!e) throw new Error("no estimate");
    // Line 3: 80,000 - 5,706 = 74,294. Line 4: 3,201.97 + 9.3% x 1,570 = 3,347.98. Less $153 = 3,194.98.
    expect(e.taxable).toBe(D(74_294));
    expect(e.scheduleTax).toBe(D(3_347.98));
    expect(e.tax).toBe(D(3_194.98));
    // 19a: 90% = 2,875.48 (2,875.482); 19b: 3,000 at 100% (AGI under $150,000). The lesser is 19a.
    expect(e.safeHarbor).toMatchObject({
      current90: D(2_875.48),
      prior: D(3_000),
      priorPercent: 100,
    });
    expect(e.safeHarbor.required).toBe(D(2_875.48));
    // 30% = 862.644 -> 862.64; 40% = 1,150.192 -> 1,150.19; the last takes the cent the rounding lost.
    expect(e.rows.map((r) => r.amount)).toEqual([D(862.64), D(1_150.19), 0, D(862.65)]);
    expect(e.rows.at(-1)?.cumulativeTarget).toBe(e.balance);
    expect(e.next).toEqual({ due: "2026-04-15", stillToPay: D(862.64) });
  });

  it("uses 110% of last year's tax when last year's AGI was over $150,000", () => {
    const e = caEstimate({
      ...base,
      federalAgi: D(200_000),
      priorYearTax: D(2_000),
      priorYearAgi: D(160_000),
    });
    expect(e?.safeHarbor).toMatchObject({ priorPercent: 110, prior: D(2_200), required: D(2_200) });
  });

  it("uses $75,000 as the 110% line on a separate return", () => {
    const e = caEstimate({
      ...base,
      filing: "mfs",
      federalAgi: D(200_000),
      priorYearTax: D(2_000),
      priorYearAgi: D(80_000),
    });
    expect(e?.safeHarbor.priorPercent).toBe(110);
  });

  it("ignores last year at a California AGI of $1,000,000 and adds the 1% over $1,000,000", () => {
    const e = caEstimate({
      ...base,
      filing: "mfj",
      federalAgi: D(1_200_000),
      priorYearTax: D(10_000),
      priorYearAgi: D(900_000),
    });
    if (!e) throw new Error("no estimate");
    // Taxable 1,200,000 - 11,412 = 1,188,588; 1% of 188,588 = 1,885.88.
    expect(e.behavioralHealthTax).toBe(D(1_885.88));
    expect(e.safeHarbor.highIncome).toBe(true);
    expect(e.safeHarbor.required).toBe(e.safeHarbor.current90);
  });

  it("asks for nothing when the balance after withholding is under $500", () => {
    const e = caEstimate({ ...base, federalAgi: D(30_000), withholding: D(500) });
    // Taxable 24,294: 110.79 + 2% x 13,215 = 375.09; less 153 = 222.09; 90% = 199.88, all withheld.
    expect(e?.balance).toBe(0);
    expect(e?.noPaymentDue).toBe(true);
    expect(e?.rows.every((r) => r.amount === 0)).toBe(true);
    expect(e?.next).toBeNull();
  });

  it("counts payments sent and points at the next date", () => {
    const e = caEstimate({
      ...base,
      priorYearTax: D(3_000),
      priorYearAgi: D(70_000),
      paid: [D(862.64)],
      asOf: "2026-05-01",
    });
    // By June 15: 862.64 + 1,150.19 = 2,012.83 owed in total, 862.64 sent.
    expect(e?.next).toEqual({ due: "2026-06-15", stillToPay: D(1_150.19) });
  });

  it("uses a typed California AGI and itemized deductions over the standard one", () => {
    const e = caEstimate({ ...base, caAgi: D(90_000), itemized: D(20_000) });
    expect(e?.agi).toBe(D(90_000));
    expect(e?.deductionKind).toBe("itemized");
    expect(e?.taxable).toBe(D(70_000));
    // Itemized below the standard deduction: the standard one is used.
    expect(caEstimate({ ...base, itemized: D(1_000) })?.deductionKind).toBe("standard");
  });
});
