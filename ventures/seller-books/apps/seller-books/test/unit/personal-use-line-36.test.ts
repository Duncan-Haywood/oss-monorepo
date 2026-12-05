// Line 36 goes below zero when stock bought in an earlier year is taken for personal use in a year with fewer
// purchases. The worksheet warned only when store refunds caused it (red team 2026-12-05).
import { buildScheduleC, type ScInput } from "@worker/services/books/schedule-c";
import { describe, expect, it } from "vitest";

const base: ScInput = {
  year: 2026,
  sales: [],
  charges: [],
  expenses: [],
  items: [
    // On hand at the end of 2025 ($40), taken for personal use in 2026.
    {
      acquiredDate: "2025-10-01",
      costCents: 4000,
      status: "personal_use",
      disposedDate: "2026-03-01",
    },
  ],
  unallocatedLots: [],
  businessMiles: 0,
  mileageRateCents: null,
};
const p3 = (w: ReturnType<typeof buildScheduleC>, n: string) => w.partIII.find((l) => l.line === n);
const neg = (w: ReturnType<typeof buildScheduleC>) =>
  w.warnings.find((x) => x.startsWith("Line 36 is below zero"));

describe("negative line 36 from personal use", () => {
  it("warns when personal-use withdrawals exceed the year's purchases", () => {
    const w = buildScheduleC(base);
    expect(p3(w, "36")?.amountCents).toBe(-4000);
    expect(p3(w, "42")?.amountCents).toBe(0);
    const msg = neg(w);
    expect(msg).toContain("minus $40.00");
    expect(msg).toContain("$40.00 of stock was taken for personal use in 2026");
    expect(msg).toContain("$0.00 of purchases");
  });

  it("stays quiet when the year's purchases cover the withdrawals", () => {
    const w = buildScheduleC({
      ...base,
      items: [
        ...base.items,
        { acquiredDate: "2026-04-01", costCents: 4000, status: "in_stock", disposedDate: null },
      ],
    });
    expect(p3(w, "36")?.amountCents).toBe(0);
    expect(neg(w)).toBeUndefined();
  });
  // The class, not the instance: whatever makes line 36 negative, the worksheet says so.
  it("warns on every negative line 36 across seeded random books", () => {
    let seed = 20261205;
    const rnd = (n: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % n;
    };
    const day = (y: number) => `${y}-${String(1 + rnd(12)).padStart(2, "0")}-15`;
    const statuses = ["in_stock", "sold", "personal_use", "written_off"] as const;
    let negatives = 0;
    for (let i = 0; i < 300; i++) {
      const items: ScInput["items"] = Array.from({ length: 1 + rnd(5) }, () => {
        const status = statuses[rnd(4)] ?? "in_stock";
        return {
          acquiredDate: day(2025 + rnd(2)),
          costCents: 100 * (1 + rnd(90)),
          status,
          disposedDate: status === "in_stock" ? null : day(2026),
          ...(status === "written_off" && rnd(2) ? { storeRefundCents: 100 * (1 + rnd(50)) } : {}),
        };
      });
      const w = buildScheduleC({ ...base, items });
      if ((p3(w, "36")?.amountCents ?? 0) < 0) {
        negatives++;
        expect(neg(w), JSON.stringify(items)).toBeDefined();
      }
    }
    expect(negatives).toBeGreaterThan(10);
  });
});
