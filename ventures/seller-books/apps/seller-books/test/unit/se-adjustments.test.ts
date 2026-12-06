// Self-employed health insurance (Schedule 1 line 17) and retirement contributions (line 16) on the
// estimated-tax page and the worksheet's Form 8995 line 2 (shared/estimated-tax.ts,
// `selfEmployedAdjustments`, `qbiOf`, `yearTax`). Each expected figure is worked by hand beside it.
import {
  estimate,
  qbiOf,
  SS_WAGE_BASE,
  selfEmployedAdjustments,
  selfEmploymentTax,
  yearTax,
} from "@shared/estimated-tax";
import { form8995Figures } from "@worker/services/books/qbi-carryforward";
import { describe, expect, it } from "vitest";

describe("selfEmployedAdjustments", () => {
  it("takes both in full when the profit supports them", () => {
    // $50,000 profit: SE base 50,000 x 0.9235 = 46,175; 12.4% = 5,725.70, 2.9% = 1,339.08 (1,339.075
    // rounded), tax 7,064.78, half 3,532.39. Room: 50,000 - 3,532.39 = 46,467.61.
    const se = selfEmploymentTax(5_000_000, SS_WAGE_BASE[2026]);
    expect(se.deduction).toBe(353_239);
    expect(selfEmployedAdjustments(5_000_000, se, 600_000, 500_000)).toEqual({
      health: 600_000,
      retirement: 500_000,
    });
  });

  it("holds retirement to the profit less half SE tax, then health insurance to what is left", () => {
    // $10,000 profit: SE base 9,235; 12.4% = 1,145.14, 2.9% = 267.82 (267.815), tax 1,412.96, half 706.48.
    // Room 9,293.52: retirement $20,000 typed takes all of it, health insurance gets nothing.
    const se = selfEmploymentTax(1_000_000, SS_WAGE_BASE[2026]);
    expect(se.deduction).toBe(70_648);
    expect(selfEmployedAdjustments(1_000_000, se, 500_000, 2_000_000)).toEqual({
      health: 0,
      retirement: 929_352,
    });
    // Retirement $3,000: health insurance is held to 9,293.52 - 3,000 = 6,293.52.
    expect(selfEmployedAdjustments(1_000_000, se, 900_000, 300_000)).toEqual({
      health: 629_352,
      retirement: 300_000,
    });
  });

  it("supports neither in a loss year, and ignores negative or missing amounts", () => {
    const se = selfEmploymentTax(-50_000, SS_WAGE_BASE[2026]);
    expect(selfEmployedAdjustments(-50_000, se, 100_000, 100_000)).toEqual({
      health: 0,
      retirement: 0,
    });
    const se2 = selfEmploymentTax(5_000_000, SS_WAGE_BASE[2026]);
    expect(selfEmployedAdjustments(5_000_000, se2, -5, Number.NaN)).toEqual({
      health: 0,
      retirement: 0,
    });
    expect(selfEmployedAdjustments(5_000_000, se2)).toEqual({ health: 0, retirement: 0 });
  });
});

describe("yearTax with self-employed adjustments", () => {
  const ctx = { year: 2026, filing: "single" as const, wages: 0, otherIncome: 3_000_000 };

  it("takes them off AGI and off QBI before the 20%", () => {
    // $50,000 profit, $30,000 other income, $6,000 health insurance, $5,000 retirement, 2026 single.
    // AGI = 50,000 - 3,532.39 - 6,000 - 5,000 + 30,000 = 65,467.61.
    // QBI = 50,000 - 3,532.39 - 11,000 = 35,467.61; 20% = 7,093.52 (7,093.522).
    // Before QBI: 65,467.61 - 16,100 = 49,367.61; 20% of that (9,873.52) does not bind.
    // Taxable = 49,367.61 - 7,093.52 = 42,274.09.
    const t = yearTax(5_000_000, { ...ctx, seHealthInsurance: 600_000, seRetirement: 500_000 });
    expect(t?.agi).toBe(6_546_761);
    expect(t?.qbi).toBe(3_546_761);
    expect(t?.qbiDeduction).toBe(709_352);
    expect(t?.taxable).toBe(4_227_409);
    expect(t?.seHealthInsurance).toBe(600_000);
    expect(t?.seRetirement).toBe(500_000);
    // Without them: AGI 76,467.61, QBI 46,467.61, deduction 9,293.52, taxable 51,074.09.
    const none = yearTax(5_000_000, ctx);
    expect(none?.agi).toBe(7_646_761);
    expect(none?.qbiDeduction).toBe(929_352);
    expect(none?.taxable).toBe(5_107_409);
    expect(none?.seHealthInsurance).toBe(0);
    // Self-employment tax does not change: these come off income tax only.
    expect(t?.se.tax).toBe(none?.se.tax);
    expect((t?.incomeTax ?? 0) < (none?.incomeTax ?? 0)).toBe(true);
  });

  it("qbiOf takes the same adjustments off", () => {
    const se = selfEmploymentTax(5_000_000, SS_WAGE_BASE[2026]);
    expect(qbiOf(5_000_000, se)).toBe(4_646_761);
    expect(qbiOf(5_000_000, se, { health: 600_000, retirement: 500_000 })).toBe(3_546_761);
  });
});

describe("estimate with self-employed adjustments", () => {
  const base = {
    year: 2026,
    asOf: "2026-12-31",
    filing: "single" as const,
    wages: 0,
    otherIncome: 3_000_000,
    withholding: 0,
    priorYearTax: null,
    priorAgiOver150k: false,
    paid: [0, 0, 0, 0],
    profitToDate: [1_250_000, 2_500_000, 3_750_000, 5_000_000],
  };

  it("lowers the projected tax and says why", () => {
    const with_ = estimate({ ...base, seHealthInsurance: 600_000, seRetirement: 500_000 });
    const without = estimate(base);
    expect(with_.projected?.taxable).toBe(4_227_409);
    expect((with_.projected?.total ?? 0) < (without.projected?.total ?? 0)).toBe(true);
    expect(with_.warnings.some((w) => /Schedule 1 line 17/.test(w))).toBe(true);
    expect(without.warnings.some((w) => /Schedule 1 line 17/.test(w))).toBe(false);
  });

  it("warns when the profit cannot support what was typed", () => {
    const e = estimate({ ...base, otherIncome: 0, seRetirement: 9_000_000 });
    expect(e.projected?.seRetirement).toBe(4_646_761);
    expect(e.warnings.some((w) => /only part of what you typed/.test(w))).toBe(true);
  });
});

describe("form8995Figures line 2 with the adjustments", () => {
  it("names what came off", () => {
    const f = form8995Figures({
      year: 2026,
      qbiCents: 3_546_761,
      carryInCents: 0,
      source: "books",
      savedFigures: true,
      adjustments: { health: 600_000, retirement: 500_000 },
    });
    const l2 = f.lines.find((l) => l.line === "2");
    expect(l2?.amountCents).toBe(3_546_761);
    expect(l2?.label).toMatch(/health insurance and retirement/);
    expect(l2?.note).toBe(
      "Less $6,000.00 self-employed health insurance and $5,000.00 retirement contributions, as saved with 2026's estimated-tax figures (held to what the profit supports).",
    );
  });

  it("says none is saved, or that a viewer cannot see them", () => {
    const owner = form8995Figures({
      year: 2026,
      qbiCents: 100,
      carryInCents: 0,
      source: "books",
      savedFigures: true,
    });
    expect(owner.lines[0]?.note).toMatch(/none is saved/);
    const viewer = form8995Figures({
      year: 2026,
      qbiCents: 100,
      carryInCents: 0,
      source: "books",
      savedFigures: false,
    });
    expect(viewer.lines[0]?.note).toMatch(/only by owners and admins/);
  });
});
