// Quarterly estimated tax: each expected figure is worked by hand in the comment beside it, or printed
// on the 2025 Form 2210 Schedule AI (irs.gov/pub/irs-pdf/f2210.pdf, read 2026-11-11 for ai-bookkeeper).
import {
  annualizedSeTax,
  BRACKETS,
  bracketTax,
  type EstimateInput,
  estimate,
  estimatedDueDates,
  FILING_LABELS,
  FILINGS,
  priorAgiLimit,
  priorYearPercent,
  SS_WAGE_BASE,
  selfEmploymentTax,
  yearTax,
} from "@shared/estimated-tax";
import { buildScheduleC, type ScInput } from "@worker/services/books/schedule-c";
import { describe, expect, it } from "vitest";

describe("estimatedDueDates", () => {
  it("gives April, June, September and January, past weekends", () => {
    expect(estimatedDueDates(2026)).toEqual([
      "2026-04-15",
      "2026-06-15",
      "2026-09-15",
      "2027-01-15",
    ]);
    // June 15 2025 was a Sunday.
    expect(estimatedDueDates(2025)).toEqual([
      "2025-04-15",
      "2025-06-16",
      "2025-09-15",
      "2026-01-15",
    ]);
  });
  it("moves past DC holidays: Emancipation Day 2022 and MLK Day 2024", () => {
    // April 16 2022 was a Saturday, observed Friday the 15th, so the date became Monday the 18th.
    expect(estimatedDueDates(2022)[0]).toBe("2022-04-18");
    // January 15 2024 was the third Monday of January.
    expect(estimatedDueDates(2023)[3]).toBe("2024-01-16");
  });
});

describe("self-employment tax", () => {
  it("caps social security at the 2026 wage base", () => {
    // $200,000 x 92.35% = 184,700; 184,500 x 12.4% = 22,878; 184,700 x 2.9% = 5,356.30; half 14,117.15.
    const se = selfEmploymentTax(20_000_000, SS_WAGE_BASE[2026]);
    expect(se).toEqual({
      netEarnings: 18_470_000,
      socialSecurity: 2_287_800,
      medicare: 535_630,
      tax: 2_823_430,
      deduction: 1_411_715,
    });
  });
  it("is nothing under $400 of net earnings", () => {
    expect(selfEmploymentTax(43_000, SS_WAGE_BASE[2026]).tax).toBe(0); // 430 x 0.9235 = 397.11
  });
  it("prorates the wage base as Schedule AI line 29 prints it", () => {
    const line29 = [0, 1, 2, 3].map((i) => annualizedSeTax(1e9, i, SS_WAGE_BASE[2025]).line29);
    expect(line29).toEqual([4_402_500, 7_337_500, 11_740_000, 17_610_000]);
  });
  it("annualizes the first period's tax with the Schedule AI line 34 and 35 factors", () => {
    // $10,000 to Mar 31: 9,235 net earnings; 9,235 x 0.496 = 4,580.56 social security (under the
    // 46,125 prorated base); 9,235 x 0.116 = 1,071.26 Medicare; half 2,825.91; annualized 36,940.
    expect(annualizedSeTax(1_000_000, 0, SS_WAGE_BASE[2026])).toEqual({
      netEarnings: 3_694_000,
      socialSecurity: 458_056,
      medicare: 107_126,
      tax: 565_182,
      deduction: 282_591,
      line29: 4_612_500,
    });
  });
});

describe("bracket tables", () => {
  // Rev. Proc. 2024-40 (2025, standard deductions as amended by the 2025 law) and Rev. Proc. 2025-32
  // (2026). A one-cent slip in a bound moves the tax by under a cent, so only a pinned copy catches it.
  const t = (std: number, bounds: number[]) => ({
    std: std * 100,
    b: [
      ...bounds.map((x, i) => [x * 100, [0.1, 0.12, 0.22, 0.24, 0.32, 0.35][i]]),
      [Infinity, 0.37],
    ],
  });
  it("matches the published brackets and standard deductions", () => {
    expect(BRACKETS).toEqual({
      2025: {
        single: t(15750, [11925, 48475, 103350, 197300, 250525, 626350]),
        mfj: t(31500, [23850, 96950, 206700, 394600, 501050, 751600]),
        mfs: t(15750, [11925, 48475, 103350, 197300, 250525, 375800]),
        hoh: t(23625, [17000, 64850, 103350, 197300, 250500, 626350]),
        qss: t(31500, [23850, 96950, 206700, 394600, 501050, 751600]),
      },
      2026: {
        single: t(16100, [12400, 50400, 105700, 201775, 256225, 640600]),
        mfj: t(32200, [24800, 100800, 211400, 403550, 512450, 768700]),
        mfs: t(16100, [12400, 50400, 105700, 201775, 256225, 384350]),
        hoh: t(24150, [17700, 67450, 105700, 201750, 256200, 640600]),
        qss: t(32200, [24800, 100800, 211400, 403550, 512450, 768700]),
      },
    });
  });
  it("adds up to the tax each revenue procedure prints at the top of the separate-return table", () => {
    // Table 4: "Over $375,800: $101,077.25 plus 37%" (2025); "Over $384,350: $103,291.75 plus 37%" (2026).
    expect(bracketTax(37_580_000, BRACKETS[2025]?.mfs.b ?? [])).toBe(10_107_725);
    expect(bracketTax(38_435_000, BRACKETS[2026]?.mfs.b ?? [])).toBe(10_329_175);
    // "Over $105,700 but not over $201,775: $17,966 plus 24%" (2026).
    expect(bracketTax(10_570_000, BRACKETS[2026]?.mfs.b ?? [])).toBe(1_796_600);
  });
  it("labels every filing status the page offers", () => {
    expect(FILINGS.map((f) => FILING_LABELS[f])).toEqual([
      "Single",
      "Married filing jointly",
      "Married filing separately",
      "Head of household",
      "Qualifying surviving spouse",
    ]);
  });
});

describe("yearTax", () => {
  it("works a $40,000 profit for a single filer in 2026", () => {
    // SE: 36,940 net earnings; 4,580.56 + 1,071.26 = 5,651.82; half 2,825.91.
    // AGI 37,174.09; less the 16,100 standard deduction = 21,074.09 before QBI.
    // QBI: smaller of 20% x 37,174.09 and 20% x 21,074.09 = 4,214.82. Taxable 16,859.27.
    // Brackets: 1,240.00 + 12% x 4,459.27 = 1,775.11. Total 1,775.11 + 5,651.82 = 7,426.93.
    const t = yearTax(4_000_000, { year: 2026, filing: "single", wages: 0, otherIncome: 0 });
    expect(t).toMatchObject({
      agi: 3_717_409,
      qbiDeduction: 421_482,
      taxable: 1_685_927,
      incomeTax: 177_511,
      addlMedicare: 0,
      total: 742_693,
    });
  });
  it("phases QBI out over $75,000 from 2026 (it was $50,000)", () => {
    // AGI 3,717,409 + 21,817,591 other = 25,535,000; less 1,610,000 = 23,925,000 before QBI, which is
    // 3,750,000 over the 20,175,000 threshold: half the 2026 range, so half of 20% x 3,717,409.
    const t = yearTax(4_000_000, {
      year: 2026,
      filing: "single",
      wages: 0,
      otherIncome: 21_817_591,
    });
    expect(t?.qbiDeduction).toBe(371_741);
  });
  it("gives the $400 minimum QBI deduction from 2026 (IRC 199A(i))", () => {
    // $2,000 profit: SE 282.59, half 141.30; QBI 1,858.70 x 20% = 371.74, under $400. Before QBI there is
    // 21,858.70 - 16,100 = 5,758.70 of room, so the deduction is $400.
    const ctx = { filing: "single", wages: 0, otherIncome: 2_000_000 } as const;
    expect(yearTax(200_000, { ...ctx, year: 2026 })?.qbiDeduction).toBe(40_000);
    expect(yearTax(200_000, { ...ctx, year: 2025 })?.qbiDeduction).toBe(37_174);
  });
  it("starts the Additional Medicare Tax at $125,000 on a separate return", () => {
    // $160,000 profit: 147,760 net earnings; SS 18,322.24 + Medicare 4,285.04 = 22,607.28; half 11,303.64.
    // AGI 148,696.36; less 16,100 = 132,596.36 before QBI (under the 201,775 separate-return threshold).
    // QBI: 20% x 132,596.36 = 26,519.27. Taxable 106,077.09: 17,966 + 24% x 377.09 = 18,056.50.
    // Additional Medicare: 0.9% x (147,760 - 125,000) = 204.84. Total 40,868.62.
    const ctx = { year: 2026, wages: 0, otherIncome: 0 } as const;
    expect(yearTax(16_000_000, { ...ctx, filing: "mfs" })).toMatchObject({
      agi: 14_869_636,
      standardDeduction: 1_610_000,
      qbiDeduction: 2_651_927,
      taxable: 10_607_709,
      incomeTax: 1_805_650,
      addlMedicare: 20_484,
      total: 4_086_862,
    });
    // The same year for a single filer: the same brackets this far up, under the $200,000 threshold.
    expect(yearTax(16_000_000, { ...ctx, filing: "single" })?.addlMedicare).toBe(0);
  });
  it("gives a qualifying surviving spouse the joint table but the single QBI threshold", () => {
    // $40,000 profit: AGI 37,174.09 as above; less the 32,200 joint standard deduction = 4,974.09.
    // QBI 20% x 4,974.09 = 994.82; taxable 3,979.27; 10% = 397.93; plus SE 5,651.82 = 6,049.75.
    const ctx = { year: 2026, wages: 0, otherIncome: 0 } as const;
    expect(yearTax(4_000_000, { ...ctx, filing: "qss" })).toMatchObject({
      qbiDeduction: 99_482,
      taxable: 397_927,
      incomeTax: 39_793,
      total: 604_975,
    });
    // 23,925,000 before QBI, as in the phase-out case above (other income raised by the 16,100 extra
    // deduction): half phased out against the 201,750 threshold. A joint return keeps it all.
    const high = { year: 2026, wages: 0, otherIncome: 23_427_591 } as const;
    expect(yearTax(4_000_000, { ...high, filing: "qss" })?.qbiDeduction).toBe(371_741);
    expect(yearTax(4_000_000, { ...high, filing: "mfj" })?.qbiDeduction).toBe(743_482);
  });
  it("has no table for a year the IRS has not published", () => {
    expect(
      yearTax(4_000_000, { year: 2031, filing: "single", wages: 0, otherIncome: 0 }),
    ).toBeNull();
  });
});

const yearOver = (over: Partial<EstimateInput>): EstimateInput => ({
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

describe("estimate", () => {
  it("lets a fourth-quarter seller pay nothing until January under Schedule AI", () => {
    // Required: smaller of 90% x 7,426.93 = 6,684.24 and last year's 6,000 = 6,000; 1,500 a quarter.
    const e = estimate(yearOver({ priorYearTax: 600_000 }));
    expect(e.safeHarbor).toEqual({
      current90: 668_424,
      prior: 600_000,
      required: 600_000,
      priorPercent: 100,
      priorPercentFrom: "default",
      agiLimit: 15_000_000,
    });
    expect(e.rows.map((r) => r.regularInstallment)).toEqual([150_000, 150_000, 150_000, 150_000]);
    // No profit until the last period; then 90% x 7,426.93 is capped by the four regular quarters.
    expect(e.rows.map((r) => r.annualizedInstallment)).toEqual([0, 0, 0, 600_000]);
    expect(e.rows.map((r) => r.cumulativeTarget)).toEqual([0, 0, 0, 600_000]);
    expect(e.rows.every((r) => r.status === "complete")).toBe(true);
    // January 2: the fourth date (January 15) is still ahead, with the whole $6,000 to send.
    expect(e.next).toEqual({ due: "2027-01-15", stillToPay: 600_000 });
  });
  it("adds 10% to last year's tax when last year's AGI was over $150,000", () => {
    const e = estimate(yearOver({ priorYearTax: 600_000, priorAgiOver150k: true }));
    expect(e.safeHarbor.prior).toBe(660_000);
    expect(e.safeHarbor.required).toBe(660_000);
    expect(e.safeHarbor.priorPercentFrom).toBe("checkbox");
  });
  it("decides 100% or 110% from last year's AGI when it is typed, over the checkbox", () => {
    // $150,000.01 is "more than $150,000" (IRC 6654(d)(1)(C)(i)): 110% of $6,000 = $6,600.
    const over = estimate(yearOver({ priorYearTax: 600_000, priorYearAgi: 15_000_001 }));
    expect(over.safeHarbor).toMatchObject({
      prior: 660_000,
      priorPercent: 110,
      priorPercentFrom: "agi",
    });
    // Exactly $150,000 is not over it, and a typed AGI overrides a ticked box left from before.
    const at = estimate(
      yearOver({ priorYearTax: 600_000, priorYearAgi: 15_000_000, priorAgiOver150k: true }),
    );
    expect(at.safeHarbor).toMatchObject({
      prior: 600_000,
      priorPercent: 100,
      priorPercentFrom: "agi",
    });
    // A loss year's negative AGI is under any line.
    expect(
      estimate(yearOver({ priorYearTax: 600_000, priorYearAgi: -500_000 })).safeHarbor.prior,
    ).toBe(600_000);
  });
  it("uses the $75,000 line for a separate return in the year being estimated", () => {
    // IRC 6654(d)(1)(C)(ii): $80,000 of AGI is over it when filing separately, not on any other status.
    expect(priorAgiLimit("mfs")).toBe(7_500_000);
    for (const f of FILINGS.filter((x) => x !== "mfs")) expect(priorAgiLimit(f)).toBe(15_000_000);
    const mfs = estimate(
      yearOver({ filing: "mfs", priorYearTax: 600_000, priorYearAgi: 8_000_000 }),
    );
    expect(mfs.safeHarbor).toMatchObject({
      prior: 660_000,
      priorPercent: 110,
      agiLimit: 7_500_000,
    });
    expect(
      priorYearPercent({ filing: "mfj", priorAgiOver150k: false, priorYearAgi: 8_000_000 }).percent,
    ).toBe(100);
  });
  it("counts payments and withholding against the target", () => {
    const even = [1_000_000, 1_666_667, 2_666_667, 4_000_000];
    const e = estimate(
      yearOver({
        profitToDate: even,
        priorYearTax: 600_000,
        withholding: 40_000,
        paid: [150_000, 0, 0, 0],
      }),
    );
    const r0 = e.rows[0];
    // Credited by April 15: the 1,500 paid plus a quarter of the 400 withheld.
    expect(r0?.credited).toBe(160_000);
    expect(r0?.stillToPay).toBe(Math.max(0, (r0?.cumulativeTarget ?? 0) - 160_000));
  });
  it("needs no payments when tax after withholding is under $1,000", () => {
    const e = estimate(yearOver({ profitToDate: [0, 0, 0, 500_000], withholding: 0 }));
    // $5,000 profit: SE 706.48, no income tax after the standard deduction.
    expect(e.projected?.total).toBe(70_648);
    expect(e.exempt).toBe(true);
    expect(e.rows.every((r) => r.stillToPay === 0)).toBe(true);
  });
  it("still needs payments at exactly $1,000 after withholding (6654(e)(1) is 'less than')", () => {
    const base = estimate(yearOver({ profitToDate: [0, 0, 0, 2_000_000], withholding: 0 }));
    const total = base.projected?.total ?? 0;
    expect(total).toBeGreaterThan(100_000);
    const at = estimate(
      yearOver({ profitToDate: [0, 0, 0, 2_000_000], withholding: total - 100_000 }),
    );
    expect(at.exempt).toBe(false);
    const under = estimate(
      yearOver({ profitToDate: [0, 0, 0, 2_000_000], withholding: total - 99_999 }),
    );
    expect(under.exempt).toBe(true);
  });
  it("projects a year in progress and figures only the periods begun", () => {
    // 2026-02-14 is day 45 of 365: $1,000 so far projects to $8,111.11.
    const e = estimate(
      yearOver({
        asOf: "2026-02-14",
        profitToDate: [100_000, null, null, null],
        priorYearTax: 600_000,
      }),
    );
    expect(e.projectedProfit).toBe(811_111);
    expect(e.rows.map((r) => r.status)).toEqual([
      "in-progress",
      "not-started",
      "not-started",
      "not-started",
    ]);
    expect(e.rows[1]?.annualizedInstallment).toBeNull();
    expect(e.next?.due).toBe("2026-04-15");
  });
  it("uses only last year's tax for a year with no brackets on file", () => {
    const e = estimate(yearOver({ year: 2031, asOf: "2032-01-02", priorYearTax: 400_000 }));
    expect(e.bracketsOnFile).toBe(false);
    expect(e.safeHarbor).toMatchObject({ current90: null, prior: 400_000, required: 400_000 });
    expect(e.rows.map((r) => r.cumulativeTarget)).toEqual([100_000, 200_000, 300_000, 400_000]);
  });
});

describe("buildScheduleC through a date", () => {
  const input: ScInput = {
    year: 2026,
    sales: [
      {
        kind: "order",
        date: "2026-02-01",
        itemCents: 5000,
        shippingChargedCents: 0,
        refundCents: 0,
        shippingLabelCents: 0,
        fees: [],
      },
      {
        kind: "order",
        date: "2026-07-01",
        itemCents: 9000,
        shippingChargedCents: 0,
        refundCents: 0,
        shippingLabelCents: 0,
        fees: [],
      },
    ],
    charges: [],
    expenses: [],
    items: [
      { acquiredDate: "2026-01-10", costCents: 2000, status: "sold", disposedDate: "2026-02-01" },
      { acquiredDate: "2026-01-10", costCents: 3000, status: "sold", disposedDate: "2026-07-01" },
    ],
    unallocatedLots: [],
    businessMiles: 0,
    mileageRateCents: null,
  };
  it("counts only sales to the date and keeps later-sold items in closing inventory", () => {
    const ws = buildScheduleC({ ...input, through: "2026-03-31" });
    const line = (l: string) => ws.lines.find((x) => x.line === l)?.amountCents;
    expect(line("1")).toBe(5000);
    expect(ws.partIII.find((x) => x.line === "41")?.amountCents).toBe(3000);
    expect(line("29")).toBe(3000); // 5,000 sales less 2,000 cost of the item sold
    expect(buildScheduleC(input).lines.find((x) => x.line === "29")?.amountCents).toBe(9000);
  });
  it("refuses a date outside the year", () => {
    expect(() => buildScheduleC({ ...input, through: "2027-01-01" })).toThrow();
  });
});
