// Self-employed health insurance (Schedule 1 line 17, Form 7206) and retirement contributions (line 16) in
// the estimated-tax figures and on Form 8995 line 2. Each expected figure is worked by hand beside it.
// Rules: Form 7206 (2026) lines 4 to 14 (the deduction is held to the business's net profit less the
// deductible half of SE tax and less retirement contributions for the business), and the Form 8995
// instructions, "Qualified business income" (QBI is reduced by the deductible part of SE tax, the
// self-employed health insurance deduction and contributions to qualified retirement plans). Both PDFs
// read from irs.gov on 2026-12-01.
import {
  type EstimateInput,
  estimate,
  qbiOf,
  SS_WAGE_BASE,
  selfEmployedAdjustments,
  selfEmploymentTax,
  yearTax,
} from "@shared/estimated-tax";
import { form8995Figures } from "@worker/services/books/qbi-carryforward";
import { businessQbi } from "@worker/services/books/service";
import { describe, expect, it } from "vitest";

const SINGLE = { year: 2026, filing: "single", wages: 0, otherIncome: 0 } as const;

describe("selfEmployedAdjustments", () => {
  // $10,000 profit: net earnings 9,235; SS 1,145.14 + Medicare 267.82 = 1,412.96; half 706.48.
  // Form 7206 line 8: 10,000 - 706.48 = 9,293.52.
  const se = selfEmploymentTax(1_000_000, SS_WAGE_BASE[2026]);
  it("works out the half SE tax the limit starts from", () => {
    expect(se.deduction).toBe(70_648);
  });
  it("allows both in full when the profit covers them", () => {
    expect(
      selfEmployedAdjustments(1_000_000, se, { healthInsurance: 300_000, retirement: 200_000 }),
    ).toEqual({ retirement: 200_000, healthInsurance: 300_000, limited: false });
  });
  it("holds health insurance to profit less half SE tax less retirement (Form 7206 line 10)", () => {
    // $12,000 of premiums against 9,293.52: all of it is the limit.
    expect(selfEmployedAdjustments(1_000_000, se, { healthInsurance: 1_200_000 })).toEqual({
      retirement: 0,
      healthInsurance: 929_352,
      limited: true,
    });
    // $5,000 to a SEP first: 9,293.52 - 5,000 = 4,293.52 left for premiums.
    expect(
      selfEmployedAdjustments(1_000_000, se, { healthInsurance: 1_200_000, retirement: 500_000 }),
    ).toEqual({ retirement: 500_000, healthInsurance: 429_352, limited: true });
  });
  it("allows nothing against a loss, and ignores negative or blank figures", () => {
    const loss = selfEmploymentTax(-500_000, SS_WAGE_BASE[2026]);
    expect(
      selfEmployedAdjustments(-500_000, loss, { healthInsurance: 300_000, retirement: 100_000 }),
    ).toEqual({ retirement: 0, healthInsurance: 0, limited: true });
    expect(
      selfEmployedAdjustments(1_000_000, se, { healthInsurance: -5, retirement: Number.NaN }),
    ).toEqual({ retirement: 0, healthInsurance: 0, limited: false });
  });
  it("takes both off QBI", () => {
    expect(qbiOf(1_000_000, se, 500_000)).toBe(1_000_000 - 70_648 - 500_000);
  });
});

describe("yearTax with the adjustments", () => {
  it("takes them off AGI, not off self-employment tax", () => {
    // $40,000 profit, single 2026: SE 5,651.82, half 2,825.91 (the estimated-tax test's own case).
    // $4,000 to a SEP and $6,000 of premiums: AGI 37,174.09 - 10,000 = 27,174.09; before QBI 11,074.09.
    // QBI 27,174.09 x 20% = 5,434.82, held to 20% x 11,074.09 = 2,214.82. Taxable 8,859.27, all at 10%:
    // 885.93. Total 885.93 + 5,651.82 = 6,537.75 (7,426.93 without them).
    const t = yearTax(4_000_000, { ...SINGLE, seHealthInsurance: 600_000, seRetirement: 400_000 });
    expect(t).toMatchObject({
      agi: 2_717_409,
      qbi: 2_717_409,
      qbiDeduction: 221_482,
      taxable: 885_927,
      incomeTax: 88_593,
      total: 653_775,
      adjustments: { retirement: 400_000, healthInsurance: 600_000, limited: false },
    });
    expect(t?.se.tax).toBe(565_182);
  });
  it("lowers the QBI deduction when the taxable-income cap does not bind", () => {
    // Same profit, $60,000 of other income, $10,000 to a solo 401(k): AGI 37,174.09 - 10,000 + 60,000 =
    // 87,174.09; before QBI 71,074.09. QBI 27,174.09 x 20% = 5,434.82 (it would be 7,434.82 without the
    // contribution); the cap, 20% x 71,074.09 = 14,214.82, does not bind. Taxable 65,639.27.
    const t = yearTax(4_000_000, { ...SINGLE, otherIncome: 6_000_000, seRetirement: 1_000_000 });
    expect(t).toMatchObject({
      agi: 8_717_409,
      qbi: 2_717_409,
      qbiDeduction: 543_482,
      taxable: 6_563_927,
    });
    const without = yearTax(4_000_000, { ...SINGLE, otherIncome: 6_000_000 });
    expect(without?.qbiDeduction).toBe(743_482);
  });
  it("changes nothing when neither is entered", () => {
    const a = yearTax(4_000_000, SINGLE);
    const b = yearTax(4_000_000, { ...SINGLE, seHealthInsurance: 0, seRetirement: 0 });
    expect(b).toEqual(a);
    expect(a?.adjustments).toEqual({ retirement: 0, healthInsurance: 0, limited: false });
  });
});

describe("estimate with the adjustments", () => {
  const input = (over: Partial<EstimateInput>): EstimateInput => ({
    year: 2026,
    asOf: "2027-01-02",
    filing: "single",
    wages: 0,
    otherIncome: 0,
    withholding: 0,
    priorYearTax: null,
    priorAgiOver150k: false,
    paid: [0, 0, 0, 0],
    profitToDate: [0, 0, 0, 4_000_000],
    ...over,
  });
  it("lowers the 90% target and says how they were counted", () => {
    // 90% x 6,537.75 = 5,883.98 (6,684.24 without them).
    const e = estimate(input({ seHealthInsurance: 600_000, seRetirement: 400_000 }));
    expect(e.safeHarbor.current90).toBe(588_398);
    expect(e.warnings.join(" ")).toMatch(/Schedule 1 line 16.*line 17/);
    expect(e.warnings.join(" ")).toMatch(/plan's own limits/);
    expect(e.warnings.join(" ")).not.toMatch(/Form 7206's limit/);
  });
  it("warns when the profit cannot carry what was typed", () => {
    const e = estimate(input({ profitToDate: [0, 0, 0, 1_000_000], seHealthInsurance: 1_200_000 }));
    expect(e.projected?.adjustments).toEqual({
      retirement: 0,
      healthInsurance: 929_352,
      limited: true,
    });
    expect(e.warnings.join(" ")).toMatch(/Form 7206's limit/);
  });
  it("uses the year's full amounts in each annualized period", () => {
    // The fourth period is the whole year, so its annualized tax is the projection's.
    const e = estimate(input({ seHealthInsurance: 600_000, seRetirement: 400_000 }));
    expect(e.rows[3]?.annualizedTax).toBe(653_775);
  });
});

describe("Form 8995 line 2 on the worksheet", () => {
  it("is line 31 less half SE tax and the saved adjustments", () => {
    // $40,000 profit, $4,000 SEP and $6,000 premiums saved: 40,000 - 2,825.91 - 10,000 = 27,174.09.
    const q = businessQbi(4_000_000, 2026, {
      wages: 0,
      seHealthInsurance: 6_000,
      seRetirement: 4_000,
    });
    expect(q.qbiCents).toBe(2_717_409);
    const f = form8995Figures({
      year: 2026,
      qbiCents: q.qbiCents,
      adjustments: q.adjustments,
      carryInCents: 0,
      source: "books",
      savedFigures: true,
    });
    const l2 = f.lines.find((l) => l.line === "2");
    expect(l2?.amountCents).toBe(2_717_409);
    expect(l2?.label).toMatch(/retirement contributions and health insurance/);
    expect(l2?.note).toBe(
      "Less $4,000.00 of retirement contributions (Schedule 1 line 16) and $6,000.00 of self-employed health insurance (Schedule 1 line 17), as saved on the estimated-tax page.",
    );
  });
  it("says when nothing is saved, and when the viewer cannot see the saved figures", () => {
    const q = businessQbi(4_000_000, 2026, null);
    expect(q.qbiCents).toBe(4_000_000 - 282_591);
    const note = (savedFigures: boolean) =>
      form8995Figures({
        year: 2026,
        qbiCents: q.qbiCents,
        adjustments: q.adjustments,
        carryInCents: 0,
        source: "books",
        savedFigures,
      }).lines.find((l) => l.line === "2")?.note;
    expect(note(true)).toMatch(/No self-employed health insurance or retirement contributions/);
    expect(note(false)).toMatch(/seen only by owners and admins/);
  });
  it("names the Form 7206 limit when it cut the premiums", () => {
    const q = businessQbi(1_000_000, 2026, { wages: 0, seHealthInsurance: 12_000 });
    expect(q.qbiCents).toBe(0);
    const l2 = form8995Figures({
      year: 2026,
      qbiCents: q.qbiCents,
      adjustments: q.adjustments,
      carryInCents: 0,
      source: "books",
      savedFigures: true,
    }).lines.find((l) => l.line === "2");
    expect(l2?.note).toMatch(/\$9,293\.52 of self-employed health insurance.*Form 7206's limit/);
  });
});
