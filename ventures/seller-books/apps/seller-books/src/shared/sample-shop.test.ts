import { describe, expect, it } from "vitest";
import { isSampleMetadata, sampleShop, sampleWindow } from "./sample-shop";

const dates = (csv: string, re: RegExp) => [...csv.matchAll(re)].map((m) => m[1] as string);

describe("sample shop dates", () => {
  it("spreads over this year up to yesterday", () => {
    const w = sampleWindow(new Date("2026-11-29T15:00:00Z"));
    expect(w).toMatchObject({ year: 2026, lastYear: false });
    expect(new Date(w.start).toISOString().slice(0, 10)).toBe("2026-01-02");
    expect(new Date(w.end).toISOString().slice(0, 10)).toBe("2026-11-28");
  });

  it("uses last year in the first weeks of January", () => {
    expect(sampleWindow(new Date("2027-01-10T12:00:00Z"))).toMatchObject({
      year: 2026,
      lastYear: true,
    });
    expect(sampleWindow(new Date("2027-02-05T12:00:00Z"))).toMatchObject({
      year: 2027,
      lastYear: false,
    });
  });

  for (const now of [
    "2026-02-01T00:00:00Z",
    "2026-07-04T12:00:00Z",
    "2026-12-31T23:59:00Z",
    "2027-01-01T00:00:00Z",
  ]) {
    it(`every date falls in the window and no sale comes before its item, ${now}`, () => {
      const s = sampleShop(new Date(now));
      const w = sampleWindow(new Date(now));
      const lo = new Date(w.start).toISOString().slice(0, 10);
      const hi = new Date(w.end).toISOString().slice(0, 10);
      const bought = dates(s.sourcingSheet, /,(\d{4}-\d{2}-\d{2})$/gm);
      expect(bought).toHaveLength(9);
      const all = [...bought, ...s.expenses.map((e) => e.date), ...s.trips.map((t) => t.date)];
      for (const d of all) {
        expect(d >= lo && d <= hi, d).toBe(true);
        expect(d.startsWith(String(s.year))).toBe(true);
      }
      const sold = dates(s.ebayReport, /^"([A-Z][a-z]{2} \d{1,2}, \d{4})",Order,/gm).map((d) =>
        new Date(`${d} UTC`).toISOString().slice(0, 10),
      );
      expect(sold).toHaveLength(7);
      // The sheet lists the sold items first, in the same order as the report.
      for (const [i, d] of sold.entries()) expect(d >= (bought[i] as string)).toBe(true);
      for (const d of sold) expect(d <= hi).toBe(true);
    });
  }

  it("reads the flag only from the server's own value", () => {
    expect(isSampleMetadata('{"sample":true}')).toBe(true);
    expect(isSampleMetadata('{"sample":"true"}')).toBe(false);
    expect(isSampleMetadata("not json")).toBe(false);
    expect(isSampleMetadata(null)).toBe(false);
  });
});
