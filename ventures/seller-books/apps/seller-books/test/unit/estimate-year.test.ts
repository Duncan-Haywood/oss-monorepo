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

describe("estimatedDueDates", () => {
  it("lists April, June, September and the next January", () => {
    expect(estimatedDueDates(2026)).toEqual([
      "2026-04-15",
      "2026-06-15",
      "2026-09-15",
      "2027-01-15",
    ]);
  });

  it("moves April past Emancipation Day observed on Friday (April 16 on a Saturday)", () => {
    // 2022: April 15 is the observed holiday, so the first payment was due Monday, April 18 (IRS).
    expect(estimatedDueDates(2022)).toEqual([
      "2022-04-18",
      "2022-06-15",
      "2022-09-15",
      "2023-01-17",
    ]);
  });

  it("moves April past Emancipation Day observed on Monday (April 16 on a Sunday)", () => {
    // 2023: April 15 is a Saturday and Monday the 17th is the observed holiday: due Tuesday, April 18.
    expect(estimatedDueDates(2023)).toEqual([
      "2023-04-18",
      "2023-06-15",
      "2023-09-15",
      "2024-01-16",
    ]);
  });
});
