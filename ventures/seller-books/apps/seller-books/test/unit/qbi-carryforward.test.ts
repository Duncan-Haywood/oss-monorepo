// The qualified business loss carryforward (Form 8995 lines 2, 3, 4 and 16; 2025 form read 2026-12-01).
// Each expected figure is worked by hand in the comment beside it.
import { carryIn } from "@client/lib/estimate-figures";
import { estimate, qbiCarry, yearTax } from "@shared/estimated-tax";
import {
  findPriorQbiLoss,
  priorQbiLossNote,
  QBI_LOOKBACK_YEARS,
} from "@worker/services/books/qbi-carryforward";
import { describe, expect, it } from "vitest";

describe("qbiCarry (Form 8995 lines 4 and 16)", () => {
  it("nets the loss carried in against this year's QBI", () => {
    expect(qbiCarry(1000, 300)).toEqual({ net: 700, used: 300, out: 0 });
    // Line 2 + line 3 = 200 - 500 = -300: line 4 is 0, line 16 carries 300.
    expect(qbiCarry(200, 500)).toEqual({ net: 0, used: 200, out: 300 });
    // A loss year adds its own loss to what it carries.
    expect(qbiCarry(-400, 100)).toEqual({ net: 0, used: 0, out: 500 });
    expect(qbiCarry(0, 0)).toEqual({ net: 0, used: 0, out: 0 });
    // A negative or broken carry-in counts as none.
    expect(qbiCarry(1000, -50)).toEqual({ net: 1000, used: 0, out: 0 });
    expect(qbiCarry(1000, Number.NaN)).toEqual({ net: 1000, used: 0, out: 0 });
  });
});

describe("yearTax with a QBI loss carried in", () => {
  // $30,000 of other income keeps the 20%-of-taxable-income cap from binding.
  const ctx = { year: 2026, filing: "single" as const, wages: 0, otherIncome: 3_000_000 };

  it("takes the carry-in off QBI before the 20%", () => {
    // $40,000 profit: QBI 40,000 - 2,825.91 = 37,174.09 (yearTax's own test). Before QBI:
    // 37,174.09 + 30,000 - 16,100 = 51,074.09, under the threshold; the cap is 10,214.82.
    // No carry: 20% x 37,174.09 = 7,434.82. $5,000 carried: 20% x 32,174.09 = 6,434.82.
    const none = yearTax(4_000_000, ctx);
    const carried = yearTax(4_000_000, { ...ctx, qbiLossCarryforward: 500_000 });
    expect(none).toMatchObject({ qbi: 3_717_409, qbiDeduction: 743_482, qbiLossUsed: 0 });
    expect(carried).toMatchObject({
      qbi: 3_717_409,
      qbiDeduction: 643_482,
      qbiLossUsed: 500_000,
      qbiLossCarriedOut: 0,
    });
    expect((carried?.taxable ?? 0) - (none?.taxable ?? 0)).toBe(100_000);
  });

  it("carries the rest on when the loss is larger, and a loss year carries its own", () => {
    const big = yearTax(4_000_000, { ...ctx, qbiLossCarryforward: 5_000_000 });
    // 37,174.09 - 50,000 = -12,825.91 on line 16.
    expect(big).toMatchObject({
      qbiDeduction: 0,
      qbiLossUsed: 3_717_409,
      qbiLossCarriedOut: 1_282_591,
    });
    const loss = yearTax(-250_000, { ...ctx, qbiLossCarryforward: 100_000 });
    expect(loss).toMatchObject({ qbi: -250_000, qbiDeduction: 0, qbiLossCarriedOut: 350_000 });
  });

  it("tests the 2026 $400 minimum on QBI after the carry-in", () => {
    // $1,500 profit: net earnings 1,385.25; SE 171.77 + 40.17 = 211.94, half 105.97; QBI 1,394.03.
    // No carry: 20% is 278.81, under $400, and QBI is over $1,000, so $400.
    expect(yearTax(150_000, ctx)?.qbiDeduction).toBe(40_000);
    // $1,000 carried: QBI 394.03 is under $1,000, so no minimum: 20% x 394.03 = 78.81.
    expect(yearTax(150_000, { ...ctx, qbiLossCarryforward: 100_000 })?.qbiDeduction).toBe(7_881);
  });

  it("passes the carry-in through estimate() and says so", () => {
    const input = {
      year: 2026,
      asOf: "2026-12-31",
      filing: "single" as const,
      wages: 0,
      otherIncome: 3_000_000,
      withholding: 0,
      priorYearTax: null,
      priorAgiOver150k: false,
      paid: [0, 0, 0, 0],
      profitToDate: [1_000_000, 2_000_000, 3_000_000, 4_000_000],
    };
    const e = estimate({ ...input, qbiLossCarryforward: 500_000 });
    expect(e.projected?.qbiDeduction).toBe(643_482);
    expect(e.warnings.join(" ")).toMatch(/comes off this year's QBI before the 20% deduction/);
    const over = estimate({ ...input, qbiLossCarryforward: 5_000_000 });
    expect(over.warnings.join(" ")).toMatch(/rest carries to next year \(Form 8995 line 16\)/);
    expect(estimate(input).warnings.join(" ")).not.toMatch(/loss carried in/);
  });
});

describe("findPriorQbiLoss", () => {
  it("rolls forward from the seller's typed carry-in", async () => {
    const data: Record<number, { qbiCents: number; typedCarryInCents: number | null }> = {
      2026: { qbiCents: 200_000, typedCarryInCents: null },
      2025: { qbiCents: -500_000, typedCarryInCents: null },
      2024: { qbiCents: -50_000, typedCarryInCents: 100_000 },
      2023: { qbiCents: -9_999_999, typedCarryInCents: null },
    };
    const asked: number[] = [];
    const p = await findPriorQbiLoss(2027, async (y) => {
      asked.push(y);
      return data[y] ?? { qbiCents: 0, typedCarryInCents: null };
    });
    // 2024: 100,000 + 50,000 = 150,000; 2025: + 500,000 = 650,000; 2026: 650,000 - 200,000 = 450,000.
    expect(asked).toEqual([2026, 2025, 2024]);
    expect(p).toEqual({
      cents: 450_000,
      typedFrom: 2024,
      years: [
        { year: 2024, qbiCents: -50_000, carryInCents: 100_000, carryOutCents: 150_000 },
        { year: 2025, qbiCents: -500_000, carryInCents: 150_000, carryOutCents: 650_000 },
        { year: 2026, qbiCents: 200_000, carryInCents: 650_000, carryOutCents: 450_000 },
      ],
    });
    expect(priorQbiLossNote(2027, p)).toMatch(
      /^A qualified business loss of \$4,500\.00 carries into 2027 \(Form 8995 line 3\), worked out from this shop's books for 2024 to 2026, starting from the \$1,000\.00 you entered for 2024 \(a loss in 2024, 2025\)\./,
    );
  });

  it("starts from nothing after the lookback, and a profit year absorbs the loss", async () => {
    const asked: number[] = [];
    const p = await findPriorQbiLoss(2026, async (y) => {
      asked.push(y);
      return {
        qbiCents: y === 2023 ? -100_000 : y === 2025 ? 250_000 : 0,
        typedCarryInCents: null,
      };
    });
    expect(asked).toHaveLength(QBI_LOOKBACK_YEARS);
    expect(asked.at(-1)).toBe(2026 - QBI_LOOKBACK_YEARS);
    expect(p.cents).toBe(0);
    expect(p.typedFrom).toBeNull();
    expect(priorQbiLossNote(2026, p)).toBeNull();
  });
});

describe("carryIn (the page's typed figure)", () => {
  it("reads a loss typed with parentheses or a minus sign as the same positive figure", () => {
    expect(carryIn("(1,250.50)")).toBe(1250.5);
    expect(carryIn("-300")).toBe(300);
    expect(carryIn("$0")).toBe(0);
    expect(carryIn("")).toBeNull();
    expect(carryIn("abc")).toBeNull();
  });
});
