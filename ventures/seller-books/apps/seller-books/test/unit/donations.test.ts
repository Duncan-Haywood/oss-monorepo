// Donated stock on the Schedule C worksheet (IRS Publication 526, "Inventory"): listed with the most a
// charitable deduction can be, never moving line 35 by itself. The figures match the site's
// /unsold-inventory worked year (the coat from opening inventory, the mixer bought and donated in 2026).
import { buildScheduleC, listDonations, type ScInput } from "@worker/services/books/schedule-c";
import { describe, expect, it } from "vitest";

const items: ScInput["items"] = [
  // In opening inventory, donated in March, worth less than it cost.
  {
    title: "Wool coat",
    sku: "COAT-1",
    acquiredDate: "2025-10-04",
    costCents: 6000,
    status: "written_off",
    disposedDate: "2026-03-14",
    donatedValueCents: 2500,
  },
  // In opening inventory, donated, worth more than it cost: the ceiling is the cost.
  {
    title: "Record player",
    acquiredDate: "2025-12-01",
    costCents: 1500,
    status: "written_off",
    disposedDate: "2026-04-01",
    donatedValueCents: 4000,
  },
  // Bought and donated in 2026: no charitable deduction.
  {
    title: "Stand mixer",
    acquiredDate: "2026-04-18",
    costCents: 5000,
    status: "written_off",
    disposedDate: "2026-09-20",
    donatedValueCents: 3000,
  },
  // Thrown away: a write-off, not a donation.
  {
    title: "Table lamp",
    acquiredDate: "2025-11-20",
    costCents: 2500,
    status: "written_off",
    disposedDate: "2026-05-02",
    donatedValueCents: null,
  },
  // Donated the year before: not this year's.
  {
    title: "Old jacket",
    acquiredDate: "2025-01-10",
    costCents: 900,
    status: "written_off",
    disposedDate: "2025-11-01",
    donatedValueCents: 500,
  },
  {
    title: "Band tees",
    acquiredDate: "2025-08-30",
    costCents: 4000,
    status: "in_stock",
    disposedDate: null,
  },
];

const base: ScInput = {
  year: 2026,
  sales: [],
  charges: [],
  expenses: [],
  items,
  unallocatedLots: [],
  businessMiles: 0,
  mileageRateCents: null,
};

describe("listDonations", () => {
  it("lists the year's donations with Publication 526's ceiling on each", () => {
    const d = listDonations(items, 2026, "2026-12-31");
    expect(d?.items.map((i) => [i.title, i.fromOpening, i.deductibleCents])).toEqual([
      ["Wool coat", true, 2500],
      ["Record player", true, 1500],
      ["Stand mixer", false, 0],
    ]);
    expect(d).toMatchObject({ costCents: 12500, openingCostCents: 7500, deductibleCents: 4000 });
  });

  it("stops at the period's last day and is null with no donations", () => {
    expect(listDonations(items, 2026, "2026-03-31")?.items.map((i) => i.title)).toEqual([
      "Wool coat",
    ]);
    expect(listDonations(items, 2026, "2026-03-13")).toBeNull();
    expect(listDonations(items.slice(3), 2027, "2027-12-31")).toBeNull();
  });

  it("ignores a value left on an item that is not written off", () => {
    const back = [{ ...items[0], status: "in_stock", disposedDate: null }] as ScInput["items"];
    expect(listDonations(back, 2026, "2026-12-31")).toBeNull();
  });
});

describe("Schedule C worksheet with donations", () => {
  const ws = buildScheduleC(base);
  const p3 = (l: string) => ws.partIII.find((x) => x.line === l)?.amountCents;

  it("keeps every donated cost in cost of goods sold: line 35 is not moved", () => {
    // Opening: coat, record player, lamp, tees (the jacket left in 2025).
    expect(p3("35")).toBe(6000 + 1500 + 2500 + 4000);
    expect(p3("41")).toBe(4000);
    expect(p3("42")).toBe(6000 + 1500 + 2500 + 5000);
    expect(ws.donations?.deductibleCents).toBe(4000);
  });

  it("warns once about the opening-inventory donations, naming the ceiling", () => {
    const w = ws.warnings.filter((x) => x.includes("Publication 526"));
    expect(w).toHaveLength(1);
    expect(w[0]).toContain("2 items donated in 2026");
    expect(w[0]).toContain("$75.00");
    expect(w[0]).toContain("$40.00 in all");
    expect(w[0]).toContain("never both");
  });

  it("has no warning when every donation was bought the same year", () => {
    const only = buildScheduleC({ ...base, items: items.slice(2, 3) });
    expect(only.donations?.items).toHaveLength(1);
    expect(only.warnings.some((x) => x.includes("Publication 526"))).toBe(false);
  });
});
