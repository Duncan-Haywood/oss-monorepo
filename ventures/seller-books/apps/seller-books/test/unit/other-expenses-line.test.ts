// Part V's total (line 48) goes on Schedule C line 27b on the 2025 and later forms, and on line 27a on the 2024
// and earlier ones (Instructions for Schedule C (2025), "What's New"; the 2024, 2025 and 2026 forms). The
// worksheet and the year-end expense list print the line for the worksheet's year.
import { buildScheduleC, otherExpensesLine, type ScInput } from "@worker/services/books/schedule-c";
import { expenseList } from "@worker/services/books/year-end";
import { describe, expect, it } from "vitest";

const yearOf = (year: number): ScInput => ({
  year,
  sales: [
    {
      kind: "order",
      date: `${year}-03-01`,
      itemCents: 50_000,
      shippingChargedCents: 0,
      refundCents: 0,
      shippingLabelCents: 700,
      fees: [],
    },
  ],
  charges: [],
  expenses: [{ date: `${year}-04-01`, category: "software_subscriptions", amountCents: 2_900 }],
  items: [],
  unallocatedLots: [],
  businessMiles: 0,
  mileageRateCents: null,
});

describe("the other expenses line follows the form's year", () => {
  it("is 27b from 2025 and 27a through 2024", () => {
    expect(otherExpensesLine(2023)).toBe("27a");
    expect(otherExpensesLine(2024)).toBe("27a");
    expect(otherExpensesLine(2025)).toBe("27b");
    expect(otherExpensesLine(2026)).toBe("27b");
  });

  for (const [year, want, other] of [
    [2026, "27b", "27a"],
    [2025, "27b", "27a"],
    [2024, "27a", "27b"],
  ] as const) {
    it(`prints line ${want} on the ${year} worksheet, Part V rows included`, () => {
      const ws = buildScheduleC(yearOf(year));
      const total = ws.lines.find((l) => l.line === want);
      expect(total?.amountCents).toBe(3_600);
      expect(total?.label).toMatch(/line 48/);
      expect(ws.lines.some((l) => l.line === other)).toBe(false);
      expect(ws.otherExpenses.map((l) => l.line)).toEqual([want, want]);
      expect(ws.lines.find((l) => l.line === "28")?.amountCents).toBe(3_600);
    });

    it(`labels the ${year} expense list's rows line ${want}`, () => {
      const { rows } = expenseList(
        year,
        [
          {
            date: `${year}-04-01`,
            category: "software_subscriptions",
            amountCents: 2_900,
            vendor: "Crosslister",
            memo: null,
            platform: null,
          },
        ],
        { category: (c) => c, platform: (p) => p },
      );
      const row = rows.find((r) => r[1] === "Crosslister");
      expect(row?.[3]).toBe(want);
    });
  }
});
