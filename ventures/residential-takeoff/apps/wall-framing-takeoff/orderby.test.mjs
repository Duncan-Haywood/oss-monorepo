import { test } from "node:test";
import assert from "node:assert/strict";
import { orderByFromLines } from "./orderby.mjs";

test("trusses: need 2026-06-01 (Mon), 28 d lead + 3 d buffer = 2026-05-01 (Fri)", () => {
  const r = orderByFromLines("Trusses, 28, 3, 2026-06-01, Acme Truss");
  assert.equal(r.ok, true);
  assert.equal(r.rows[0].orderBy, "2026-05-01"); // 06-01 minus 31 d = 05-01 (Fri)
  assert.equal(r.rows[0].supplier, "Acme Truss");
});
test("a result that lands on a weekend rolls back to Friday", () => {
  // need 2026-06-08 minus 10 d = 2026-05-29 Fri; minus 9 d = 05-30 Sat -> Fri 05-29
  assert.equal(orderByFromLines("Windows, 9, 0, 2026-06-08").rows[0].orderBy, "2026-05-29");
});
test("late items against today", () => {
  const r = orderByFromLines("Windows, 42, 0, 2026-06-01", "2026-05-01");
  assert.equal(r.rows[0].status, "late");
  assert.equal(r.rows[0].earliestStart, "2026-06-12");
  assert.equal(r.rows[0].daysLate, 11);
});
test("bad lines are refused with a reason; comments and blanks are skipped", () => {
  assert.equal(orderByFromLines("Trusses, x, 0, 2026-06-01").ok, false);
  assert.equal(orderByFromLines("Trusses, 5, 0, 2026-13-45").ok, false);
  assert.equal(orderByFromLines("a, b").ok, false);
  assert.equal(orderByFromLines("# note\n\nDoors, 5, 0, 2026-06-01").ok, true);
  assert.equal(orderByFromLines("").ok, false);
});
test("a two-digit year is refused, not dated 0026 and called 730,000 days late (red team 2026-11-29)", async () => {
  // A browser date box keeps "26" as 0026; before this the item came back late by 730,727 days.
  for (const d of ["0026-05-01", "0202-05-01", "1026-05-01", "1989-12-31", "2101-01-01"]) {
    const r = orderByFromLines(`Windows, 30, 5, ${d}`, "2026-11-29");
    assert.equal(r.ok, false, d);
    assert.match(r.errors.join(" "), /need date/, d);
  }
  assert.equal(orderByFromLines("Windows, 30, 5, 1990-06-01").ok, true);
  assert.equal(orderByFromLines("Windows, 30, 5, 2100-06-01").ok, true);
  const { procurement } = await import("./procurement.mjs");
  const sched = { ok: true, rows: [{ id: "A", name: "Framing", startDate: "2026-06-01", critical: false }] };
  assert.equal(procurement(sched, [{ item: "Trusses", for: "A", leadDays: 28 }], "0026-11-29").ok, false);
  assert.equal(procurement(sched, [{ item: "Trusses", for: "A", leadDays: 28 }], "2026-11-29").ok, true);
});
