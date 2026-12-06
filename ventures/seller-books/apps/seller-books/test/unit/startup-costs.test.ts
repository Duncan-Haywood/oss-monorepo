import {
  STARTUP_AMORTIZATION_MONTHS,
  startupCostsForYear,
  startupElection,
} from "@shared/startup-costs";
import { buildScheduleC, type ScInput } from "@worker/services/books/schedule-c";
import { describe, expect, it } from "vitest";

describe("startup costs (section 195)", () => {
  it("deducts up to $5,000 and reduces it by the excess over $50,000", () => {
    expect(startupElection(90_897)).toEqual({ deductedCents: 90_897, amortizedCents: 0 });
    expect(startupElection(500_000)).toEqual({ deductedCents: 500_000, amortizedCents: 0 });
    expect(startupElection(720_000)).toEqual({ deductedCents: 500_000, amortizedCents: 220_000 });
    expect(startupElection(5_000_000)).toEqual({
      deductedCents: 500_000,
      amortizedCents: 4_500_000,
    });
    expect(startupElection(5_300_000)).toEqual({
      deductedCents: 200_000,
      amortizedCents: 5_100_000,
    });
    // At $55,000 and above nothing is deducted at once.
    expect(startupElection(5_500_000).deductedCents).toBe(0);
    expect(startupElection(9_000_000).deductedCents).toBe(0);
    expect(startupElection(-5).deductedCents).toBe(0);
  });

  it("amortizes the rest by month from the month the business began", () => {
    const input = { totalCents: 720_000, began: "2026-04-15" };
    const y1 = startupCostsForYear(input, 2026);
    expect(y1).toMatchObject({
      firstYear: true,
      deductedThisYearCents: 500_000,
      months: 9,
      amortizationCents: 11_000,
      totalThisYearCents: 511_000,
      remainingCents: 209_000,
    });
    const y2 = startupCostsForYear(input, 2027);
    expect(y2).toMatchObject({
      firstYear: false,
      deductedThisYearCents: 0,
      months: 12,
      amortizationCents: 14_667,
    });
    // The year before it began counts nothing.
    expect(startupCostsForYear(input, 2025).totalThisYearCents).toBe(0);
  });

  it("adds up to the amortized amount to the cent and stops after 180 months", () => {
    const input = { totalCents: 1_234_567, began: "2026-11-02" };
    let sum = 0;
    let months = 0;
    for (let y = 2026; y <= 2042; y++) {
      const r = startupCostsForYear(input, y);
      sum += r.amortizationCents;
      months += r.months;
    }
    expect(months).toBe(STARTUP_AMORTIZATION_MONTHS);
    expect(sum).toBe(startupElection(1_234_567).amortizedCents);
    expect(startupCostsForYear(input, 2041).remainingCents).toBe(0);
  });

  it("counts the year to date for quarterly estimates", () => {
    const input = { totalCents: 720_000, began: "2026-04-15" };
    expect(startupCostsForYear(input, 2026, 3).months).toBe(0);
    // January is a whole month of a quarter-to-date estimate, not a bad month.
    const jan = { totalCents: 720_000, began: "2026-01-10" };
    expect(startupCostsForYear(jan, 2026, 1)).toMatchObject({
      months: 1,
      amortizationCents: 1_222,
    });
    expect(startupCostsForYear(input, 2026, 6)).toMatchObject({
      months: 3,
      amortizationCents: 3_667,
    });
  });

  it("rejects a malformed date or month", () => {
    expect(() => startupCostsForYear({ totalCents: 1, began: "April 2026" }, 2026)).toThrow();
    expect(() => startupCostsForYear({ totalCents: 1, began: "2026-13-01" }, 2026)).toThrow();
    expect(() => startupCostsForYear({ totalCents: 1, began: "2026-01-01" }, 2026, 0)).toThrow();
  });
});

describe("startup costs on the Schedule C worksheet", () => {
  const base: ScInput = {
    year: 2026,
    sales: [
      {
        kind: "order",
        date: "2026-05-05",
        itemCents: 1_000_000,
        shippingChargedCents: 0,
        refundCents: 0,
        shippingLabelCents: 0,
        fees: [],
      },
    ],
    charges: [],
    expenses: [],
    items: [],
    unallocatedLots: [],
    businessMiles: 0,
    mileageRateCents: null,
  };
  const line = (ws: ReturnType<typeof buildScheduleC>, l: string) =>
    ws.lines.find((x) => x.line === l)?.amountCents;

  it("puts the deduction and the amortization on Part V rows, in line 27b", () => {
    const ws = buildScheduleC({
      ...base,
      startupCosts: { totalCents: 720_000, began: "2026-04-15" },
    });
    const rows = ws.otherExpenses.filter((l) => /startup/.test(l.label));
    expect(rows.map((r) => r.amountCents)).toEqual([500_000, 11_000]);
    expect(rows[1]?.label).toContain("9 of 180 months");
    expect(line(ws, "27b")).toBe(511_000);
    expect(line(ws, "28")).toBe(511_000);
    expect(ws.startupCosts?.remainingCents).toBe(209_000);
    expect(ws.warnings.some((w) => w.includes("Form 4562, Part VI"))).toBe(true);
  });

  it("is one deduction row with no Form 4562 warning when all of it is deductible", () => {
    const ws = buildScheduleC({
      ...base,
      startupCosts: { totalCents: 90_897, began: "2026-04-15" },
    });
    const rows = ws.otherExpenses.filter((l) => /startup/.test(l.label));
    expect(rows.map((r) => r.amountCents)).toEqual([90_897]);
    expect(ws.warnings.some((w) => w.includes("Form 4562, Part VI"))).toBe(false);
  });

  it("takes only amortization in a later year, and nothing when none was entered", () => {
    const later = buildScheduleC({
      ...base,
      year: 2027,
      sales: base.sales.map((s) => ({ ...s, date: "2027-05-05" })),
      startupCosts: { totalCents: 720_000, began: "2026-04-15" },
    });
    expect(
      later.otherExpenses.filter((l) => /startup/.test(l.label)).map((r) => r.amountCents),
    ).toEqual([14_667]);
    expect(buildScheduleC(base).startupCosts).toBeNull();
  });
});
