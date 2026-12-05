import { describe, expect, it } from "vitest";
import {
  actByOnOrBefore,
  actByReason,
  federalHolidayOn,
  federalHolidays,
} from "./federal-holidays";
import { federalHolidays as fromSchedule } from "./schedule";

describe("federal holidays for deadlines", () => {
  it("is the same list the job schedule offers", () => {
    for (const y of [2026, 2027, 2028]) expect(fromSchedule(y)).toEqual(federalHolidays(y));
  });
  // OPM's published lists (opm.gov, "Federal Holidays"), whole, so a wrong month, weekday or
  // weekend shift on any one holiday fails here (red team 2026-11-30: five such mutants escaped).
  it("matches OPM's observed dates for 2026 and 2027", () => {
    expect(federalHolidays(2026).map((h) => h.on)).toEqual([
      "2026-01-01",
      "2026-01-19",
      "2026-02-16",
      "2026-05-25", // 31 May 2026 is a Sunday: the last Monday is the 25th
      "2026-06-19",
      "2026-07-03",
      "2026-09-07",
      "2026-10-12",
      "2026-11-11",
      "2026-11-26",
      "2026-12-25",
    ]);
    expect(federalHolidays(2027).map((h) => [h.on, h.name])).toEqual([
      ["2027-01-01", "New Year's Day"],
      ["2027-01-18", "Birthday of Martin Luther King, Jr."],
      ["2027-02-15", "Washington's Birthday"],
      ["2027-05-31", "Memorial Day"],
      ["2027-06-18", "Juneteenth National Independence Day"], // Saturday, kept Friday
      ["2027-07-05", "Independence Day"], // Sunday, kept Monday
      ["2027-09-06", "Labor Day"],
      ["2027-10-11", "Columbus Day"],
      ["2027-11-11", "Veterans Day"],
      ["2027-11-25", "Thanksgiving Day"],
      ["2027-12-24", "Christmas Day"],
      ["2027-12-31", "New Year's Day"],
    ]);
  });
  it("names the observed holiday on a date", () => {
    expect(federalHolidayOn("2026-07-03")).toBe("Independence Day"); // 4 July 2026 is a Saturday
    expect(federalHolidayOn("2026-07-04")).toBeNull();
    expect(federalHolidayOn("2027-12-31")).toBe("New Year's Day"); // 1 January 2028 is a Saturday
    expect(federalHolidayOn("2026-11-26")).toBe("Thanksgiving Day");
  });
  it("steps back past weekends and holidays, listing the holidays it passed", () => {
    expect(actByOnOrBefore("2026-11-24")).toEqual({ on: "2026-11-24", holidays: [] });
    expect(actByOnOrBefore("2026-11-26")).toEqual({
      on: "2026-11-25",
      holidays: ["Thanksgiving Day"],
    });
    expect(actByOnOrBefore("2026-07-05")).toEqual({
      on: "2026-07-02",
      holidays: ["Independence Day"],
    });
    // Christmas 2027 is a Saturday, kept Friday 24 December.
    expect(actByOnOrBefore("2027-12-25")).toEqual({
      on: "2027-12-23",
      holidays: ["Christmas Day"],
    });
  });
  it("says why the date moved", () => {
    expect(actByReason("2026-11-24")).toBeNull();
    expect(actByReason("2026-11-28")).toBe("a weekend");
    expect(actByReason("2026-11-26")).toBe("Thanksgiving Day, a federal holiday");
    expect(actByReason("2026-07-04")).toBe("a weekend, and Independence Day comes just before it");
  });
  it("never moves a date later, on every day of three years", () => {
    let d = Date.UTC(2026, 0, 1);
    for (let i = 0; i < 365 * 3; i++, d += 86_400_000) {
      const iso = new Date(d).toISOString().slice(0, 10);
      const { on } = actByOnOrBefore(iso);
      expect(on <= iso).toBe(true);
      const w = new Date(`${on}T00:00:00Z`).getUTCDay();
      expect(w !== 0 && w !== 6 && federalHolidayOn(on) === null).toBe(true);
    }
  });
});
