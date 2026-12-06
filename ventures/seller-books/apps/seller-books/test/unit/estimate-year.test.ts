// Which tax year the quarterly estimate page opens on (shared/due-dates.ts, estimateYearOn): last year
// until its January payment's due date, then the new year.
import { estimatedDueDates, estimateYearOn } from "@shared/due-dates";
import { describe, expect, it } from "vitest";

describe("estimateYearOn", () => {
  it("keeps last year through its January 15 due date", () => {
    expect(estimatedDueDates(2025)[3]).toBe("2026-01-15");
    expect(estimateYearOn("2026-01-01")).toBe(2025);
    expect(estimateYearOn("2026-01-15")).toBe(2025);
    expect(estimateYearOn("2026-01-16")).toBe(2026);
  });

  it("follows the due date when January 15 falls on a weekend", () => {
    // January 15, 2028 is a Saturday and Monday the 17th is Martin Luther King Jr. Day: due Tuesday.
    expect(estimatedDueDates(2027)[3]).toBe("2028-01-18");
    expect(estimateYearOn("2028-01-17")).toBe(2027);
    expect(estimateYearOn("2028-01-18")).toBe(2027);
    expect(estimateYearOn("2028-01-19")).toBe(2028);
  });

  it("is the calendar year the rest of the year", () => {
    expect(estimateYearOn("2026-04-15")).toBe(2026);
    expect(estimateYearOn("2026-12-31")).toBe(2026);
  });
});
