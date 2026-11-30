// Part III lines 38 and 39: materials and hauling put into an item after it was bought are in its cost, but the
// worksheet takes them out of line 36 and lists them on line 38 (materials) or 39 (other costs) in the year
// each is dated. An item on hand on a day before an addition counts without it.
import { buildScheduleC, costOnDate, type ScInput } from "@worker/services/books/schedule-c";
import { describe, expect, it } from "vitest";

const base = (year: number, items: ScInput["items"]): ScInput => ({
  year,
  sales: [],
  charges: [],
  expenses: [],
  items,
  unallocatedLots: [],
  businessMiles: 0,
  mileageRateCents: null,
});
const part = (w: ReturnType<typeof buildScheduleC>) =>
  Object.fromEntries(w.partIII.map((l) => [l.line, l.amountCents]));

describe("costOnDate", () => {
  it("leaves out additions dated after the day", () => {
    const it = {
      costCents: 4360,
      additions: [{ date: "2026-11-20", kind: "materials" as const, amountCents: 1860 }],
    };
    expect(costOnDate(it, "2026-11-19")).toBe(2500);
    expect(costOnDate(it, "2026-11-20")).toBe(4360);
    expect(costOnDate({ costCents: 900 }, "2026-01-01")).toBe(900);
  });
});

describe("Part III with added cost", () => {
  // A coffee table bought for $25 on November 1, hauled home for $40 that day, stained ($18.60) on November 20.
  const table = {
    acquiredDate: "2026-11-01",
    costCents: 2500 + 4000 + 1860,
    status: "in_stock",
    disposedDate: null,
    additions: [
      { date: "2026-11-01", kind: "other" as const, amountCents: 4000 },
      { date: "2026-11-20", kind: "materials" as const, amountCents: 1860 },
    ],
  };

  it("puts materials on line 38 and hauling on line 39, not line 36", () => {
    const p = part(buildScheduleC(base(2026, [table])));
    expect(p).toMatchObject({
      "35": 0,
      "36": 2500,
      "38": 1860,
      "39": 4000,
      "40": 8360,
      "41": 8360,
    });
    expect(p["42"]).toBe(0);
  });

  it("sends the whole cost to line 42 when the piece sells", () => {
    const sold = { ...table, status: "sold", disposedDate: "2026-12-05" };
    const p = part(buildScheduleC(base(2026, [sold])));
    expect(p).toMatchObject({ "36": 2500, "38": 1860, "39": 4000, "41": 0, "42": 8360 });
  });

  it("leaves lines 38 and 39 out when nothing was added", () => {
    const plain = {
      acquiredDate: "2026-03-01",
      costCents: 1200,
      status: "in_stock",
      disposedDate: null,
    };
    const w = buildScheduleC(base(2026, [plain]));
    expect(w.partIII.map((l) => l.line)).toEqual(["35", "36", "40", "41", "42"]);
  });

  it("counts an addition in the year it is dated, not the year the item was bought", () => {
    // Bought December 1, 2025 for $25; new pulls ($10) put on January 10, 2026; sold March 2, 2026.
    const chest = {
      acquiredDate: "2025-12-01",
      costCents: 3500,
      status: "sold",
      disposedDate: "2026-03-02",
      additions: [{ date: "2026-01-10", kind: "materials" as const, amountCents: 1000 }],
    };
    const y2025 = part(buildScheduleC(base(2025, [chest])));
    expect(y2025).toMatchObject({ "36": 2500, "41": 2500, "42": 0 });
    expect(y2025["38"]).toBeUndefined();
    const y2026 = part(buildScheduleC(base(2026, [chest])));
    expect(y2026).toMatchObject({ "35": 2500, "38": 1000, "41": 0, "42": 3500 });
    expect(y2026["36"]).toBe(0);
  });

  it("leaves an addition after a year-to-date cut out of lines 38 and 41", () => {
    const w = buildScheduleC({ ...base(2026, [table]), through: "2026-11-15" });
    const p = part(w);
    expect(p).toMatchObject({ "36": 2500, "39": 4000, "41": 6500, "42": 0 });
    expect(p["38"]).toBeUndefined();
  });

  it("takes the whole cost off line 36 when the piece is taken for personal use", () => {
    const kept = { ...table, status: "personal_use", disposedDate: "2026-12-01" };
    const p = part(buildScheduleC(base(2026, [kept])));
    // 2,500 bought − 8,360 withdrawn at cost; 38 and 39 as spent: the year's cost of goods is nil.
    expect(p).toMatchObject({ "36": 2500 - 8360, "38": 1860, "39": 4000, "41": 0, "42": 0 });
  });

  it("counts what was added before amounts were dated in the year the item was bought", () => {
    // $30 of materials on the item's total, $10 of it dated 2027-01-05: the other $20 is 2026's line 38.
    const piece = {
      acquiredDate: "2026-12-01",
      costCents: 5000 + 3000,
      materialsCents: 3000,
      status: "in_stock",
      disposedDate: null,
      additions: [{ date: "2027-01-05", kind: "materials" as const, amountCents: 1000 }],
    };
    expect(part(buildScheduleC(base(2026, [piece])))).toMatchObject({
      "36": 5000,
      "38": 2000,
      "41": 7000,
    });
    expect(part(buildScheduleC(base(2027, [piece])))).toMatchObject({
      "35": 7000,
      "38": 1000,
      "41": 8000,
    });
  });
});
