// Contract labor (a helper who photographs, lists or packs, paid as a non-employee) is Schedule C line 11, and
// each person's total for the year is checked against the Form 1099-NEC threshold: $600 through 2025, $2,000
// for payments after 2025 (IRC 6041(a) as amended by Public Law 119-21, section 70433).
import {
  buildScheduleC,
  contractLaborPayees,
  expenseLine,
  form1099NecThresholdCents,
  type ScInput,
} from "@worker/services/books/schedule-c";
import { describe, expect, it } from "vitest";

const base = (year: number, expenses: ScInput["expenses"]): ScInput => ({
  year,
  sales: [
    {
      kind: "order",
      date: `${year}-03-01`,
      itemCents: 900_000,
      shippingChargedCents: 0,
      refundCents: 0,
      shippingLabelCents: 0,
      fees: [{ kind: "final_value", amountCents: 10_000 }],
    },
  ],
  charges: [],
  expenses,
  items: [],
  unallocatedLots: [],
  businessMiles: 0,
  mileageRateCents: null,
});

const labor = (date: string, amountCents: number, vendor?: string | null) => ({
  date,
  category: "contract_labor" as const,
  amountCents,
  vendor,
});

describe("contract labor", () => {
  it("goes on line 11, after line 10 and before line 13", () => {
    expect(expenseLine("contract_labor", 50_000)).toBe("11");
    const ws = buildScheduleC(
      base(2026, [
        labor("2026-02-01", 30_000, "Sam Lister"),
        { date: "2026-02-02", category: "equipment", amountCents: 300_000 },
      ]),
    );
    const order = ws.lines.map((l) => l.line);
    expect(order.indexOf("10")).toBeLessThan(order.indexOf("11"));
    expect(order.indexOf("11")).toBeLessThan(order.indexOf("13"));
    expect(ws.lines.find((l) => l.line === "11")?.amountCents).toBe(30_000);
    expect(ws.lines.find((l) => l.line === "28")?.amountCents).toBe(10_000 + 30_000);
  });

  it("uses $600 through 2025 and $2,000 from 2026", () => {
    expect(form1099NecThresholdCents(2024)).toBe(60_000);
    expect(form1099NecThresholdCents(2025)).toBe(60_000);
    expect(form1099NecThresholdCents(2026)).toBe(200_000);
  });

  it("totals each payee across entries, ignoring case and spacing, and keeps unnamed entries apart", () => {
    const r = contractLaborPayees(2026, [
      labor("2026-01-10", 120_000, "Sam  Lister"),
      labor("2026-06-10", 90_000, "sam lister "),
      labor("2026-06-11", 40_000, "Pack Pals LLC"),
      labor("2026-06-12", 5_000, "  "),
      labor("2026-06-13", 2_500, null),
      labor("2025-12-31", 99_999, "Sam Lister"),
      { date: "2026-06-14", category: "supplies", amountCents: 500_000, vendor: "Sam Lister" },
    ]);
    expect(r.payees).toEqual([
      { name: "Sam Lister", cents: 210_000, count: 2 },
      { name: "Pack Pals LLC", cents: 40_000, count: 1 },
    ]);
    expect(r.unnamedCents).toBe(7_500);
    expect(r.unnamedCount).toBe(2);
  });

  it("names a payee at or over the 2026 threshold, and not one under it", () => {
    const ws = buildScheduleC(
      base(2026, [
        labor("2026-01-10", 120_000, "Sam Lister"),
        labor("2026-06-10", 80_000, "Sam Lister"),
        labor("2026-06-11", 199_999, "Pack Pals LLC"),
      ]),
    );
    const w = ws.warnings.find((x) => x.startsWith("Contract labor:"));
    expect(w).toContain("Sam Lister ($2000.00)");
    expect(w).not.toContain("Pack Pals");
    expect(w).toContain("Form 1099-NEC");
    expect(w).toContain("January 31, 2027");
    expect(w).toContain("Form 1099-K");
  });

  it("uses $600 on a 2025 worksheet", () => {
    const ws = buildScheduleC(base(2025, [labor("2025-05-01", 60_000, "Sam Lister")]));
    expect(ws.warnings.some((x) => x.includes("$600.00 or more paid in 2025: Sam Lister"))).toBe(
      true,
    );
  });

  it("asks for the payee's name when an entry has none", () => {
    const ws = buildScheduleC(base(2026, [labor("2026-05-01", 25_000, null)]));
    expect(ws.warnings.some((x) => x.startsWith("Contract labor:"))).toBe(false);
    expect(
      ws.warnings.some((x) =>
        x.startsWith("1 contract labor expense ($250.00 in all) names no one"),
      ),
    ).toBe(true);
  });

  it("says nothing when no contract labor is entered", () => {
    const ws = buildScheduleC(base(2026, []));
    expect(ws.warnings.some((x) => /contract labor/i.test(x))).toBe(false);
    expect(ws.lines.find((l) => l.line === "11")?.amountCents).toBe(0);
  });
});
