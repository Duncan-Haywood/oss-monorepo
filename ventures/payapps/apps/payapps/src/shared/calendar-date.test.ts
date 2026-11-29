// isCalendarDate had no test of its own (red team 2026-11-29); every date the lien, bond and cash
// pages read goes through it.
import { describe, expect, it } from "vitest";
import { isCalendarDate } from "./calendar-date";

describe("isCalendarDate", () => {
  it("accepts real days, leap days included, from 1900 on", () => {
    for (const d of ["2026-11-29", "2024-02-29", "2000-02-29", "1900-01-01", "2026-12-31"]) {
      expect(isCalendarDate(d)).toBe(true);
    }
  });

  it("rejects impossible days, other shapes, two-digit-year typos and non-strings", () => {
    for (const d of [
      "2026-02-29",
      "1900-02-29",
      "2026-02-31",
      "2026-13-01",
      "2026-00-10",
      "2026-1-5",
      "2026-11-29T00:00:00Z",
      "0026-11-29",
      "1899-12-31",
      "",
      null,
      undefined,
      20261129,
    ]) {
      expect(isCalendarDate(d)).toBe(false);
    }
  });
});
