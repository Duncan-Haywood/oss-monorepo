// A two-digit year typed into a date box (Chrome keeps "26" as 0026) must be refused on every date the
// builder types: schedule start, holidays, weather days, notBefore, the order-by need date and today.
// Before 2026-11-29 the order-by calculator took 0026 and called an item 730,727 days late; schedule()
// already refused it. This sweep keeps every entry point on the same 1990 to 2100 range.
import { test } from "node:test";
import assert from "node:assert/strict";
import { schedule } from "./schedule.mjs";
import { procurement, isDate } from "./procurement.mjs";
import { orderByFromLines } from "./orderby.mjs";

const typos = ["0026-05-04", "0202-05-04", "1026-05-04", "1989-12-29", "2101-05-04"];
const base = { start: "2026-05-04", activities: [{ id: "a", name: "Framing", days: 2 }] };

test("every typed date refuses a year outside 1990 to 2100 and keeps a real one", () => {
  for (const t of typos) {
    assert.equal(isDate(t), false, `isDate ${t}`);
    assert.equal(schedule({ ...base, start: t }).ok, false, `start ${t}`);
    assert.equal(schedule({ ...base, holidays: [t] }).ok, false, `holidays ${t}`);
    assert.equal(schedule({ ...base, weatherDays: [t] }).ok, false, `weatherDays ${t}`);
    assert.equal(schedule({ ...base, activities: [{ ...base.activities[0], notBefore: t }] }).ok, false, `notBefore ${t}`);
    assert.equal(orderByFromLines(`Windows, 30, 5, ${t}`).ok, false, `need date ${t}`);
    assert.equal(orderByFromLines("Windows, 30, 5, 2026-06-01", t).ok, false, `today ${t}`);
  }
  const s = schedule(base);
  assert.equal(s.ok, true);
  assert.equal(procurement(s, [{ item: "Trusses", for: s.rows[0].id, leadDays: 28 }], "2026-04-01").ok, true);
  assert.equal(isDate("1990-01-01") && isDate("2100-12-31"), true);
});
