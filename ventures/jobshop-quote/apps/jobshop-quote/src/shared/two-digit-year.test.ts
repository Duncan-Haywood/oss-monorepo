// A two-digit year typed into a date box (Chrome keeps "26" as 0026) must be refused, not stored:
// a 0026 follow-up day read as nineteen centuries overdue, and a 0202 due date printed on a
// traveler as is (red team 2026-11-28, the sweep of the pay-app-guides fix into bet #2).
import { describe, expect, it } from "vitest";
import { calendarDaySchema } from "./api";
import { isShopDayString } from "./follow-up";
import { isCalendarDay as isShipDay } from "./shipment";
import { isCalendarDay as isTravelerDay } from "../worker/services/quotes/traveler";

const typos = [
  "0026-05-01",
  "0002-05-01",
  "0202-05-01",
  "1026-05-01",
  "1899-12-31",
];
const checks: [string, (s: string) => boolean][] = [
  ["calendarDaySchema", (s) => calendarDaySchema.safeParse(s).success],
  ["isShopDayString", isShopDayString],
  ["shipment isCalendarDay", isShipDay],
  ["traveler isCalendarDay", isTravelerDay],
];

describe("every jobshop-quote day validator refuses a year before 1900", () => {
  for (const [name, ok] of checks) {
    it(name, () => {
      for (const t of typos) expect(ok(t), `${name}(${t})`).toBe(false);
      for (const d of ["1900-01-01", "1999-12-31", "2026-05-01"])
        expect(ok(d), `${name}(${d})`).toBe(true);
    });
  }
});
