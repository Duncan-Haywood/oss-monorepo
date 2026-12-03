import {
  emptyHint,
  lastYearFinalPayment,
  mergeSpans,
  nearestYearWithRows,
} from "@shared/books-span";
import { describe, expect, it } from "vitest";

const span = (first: string, last: string, years: number[]) => ({ first, last, years });

describe("nearestYearWithRows", () => {
  it("prefers the latest year before, then the earliest after", () => {
    expect(nearestYearWithRows([2024, 2025], 2027)).toBe(2025);
    expect(nearestYearWithRows([2024, 2028], 2026)).toBe(2024);
    expect(nearestYearWithRows([2028, 2029], 2026)).toBe(2028);
    expect(nearestYearWithRows([], 2026)).toBeNull();
  });
});

describe("emptyHint", () => {
  it("says nothing while the page has rows or the span is loading", () => {
    expect(
      emptyHint(span("2026-01-02", "2026-03-01", [2026]), "2026-01-01", "2026-12-31", true),
    ).toBeNull();
    expect(emptyHint(undefined, "2026-01-01", "2026-12-31", false)).toBeNull();
  });

  it("points a shop with no dated rows at its first import", () => {
    expect(
      emptyHint({ first: null, last: null, years: [] }, "2027-01-01", "2027-12-31", false),
    ).toEqual({
      kind: "no-books",
    });
  });

  it("offers last year's books in tax season", () => {
    expect(
      emptyHint(span("2025-03-02", "2026-12-30", [2025, 2026]), "2027-01-01", "2027-12-31", false),
    ).toEqual({ kind: "elsewhere", first: "2025-03-02", last: "2026-12-30", suggestYear: 2026 });
  });

  it("offers the whole year when only part of it is on screen", () => {
    expect(
      emptyHint(span("2026-11-03", "2026-12-20", [2026]), "2026-03-01", "2026-04-30", false),
    ).toMatchObject({ kind: "elsewhere", suggestYear: 2026 });
  });

  it("offers a later year when the range is set before the books start", () => {
    expect(
      emptyHint(span("2026-05-01", "2026-06-01", [2026]), "2024-01-01", "2024-12-31", false),
    ).toMatchObject({ suggestYear: 2026 });
  });

  it("does not offer the year already on screen", () => {
    // Rows in 2026, the whole of 2026 shown, the page still counted none (rows it leaves out).
    expect(
      emptyHint(span("2026-05-01", "2026-06-01", [2026]), "2026-01-01", "2026-12-31", false),
    ).toBeNull();
  });
});

describe("mergeSpans", () => {
  it("takes the earliest first, the latest last and every year once", () => {
    expect(
      mergeSpans([
        { first: "2025-04-01", last: "2025-12-01", years: ["2025"] },
        { first: null, last: null, years: [] },
        { first: "2024-12-30", last: "2026-01-02", years: ["2024", "2026", "2025", null] },
      ]),
    ).toEqual({ first: "2024-12-30", last: "2026-01-02", years: [2024, 2025, 2026] });
  });

  it("is empty for an empty shop", () => {
    expect(mergeSpans([{ first: null, last: null, years: [] }])).toEqual({
      first: null,
      last: null,
      years: [],
    });
  });
});

describe("lastYearFinalPayment", () => {
  const books = span("2026-02-03", "2026-12-30", [2026]);

  it("offers last year from January 1 through its fourth due date", () => {
    expect(lastYearFinalPayment(books, "2027-01-01", 2027)).toEqual({
      year: 2026,
      due: "2027-01-15",
    });
    expect(lastYearFinalPayment(books, "2027-01-15", 2027)).toEqual({
      year: 2026,
      due: "2027-01-15",
    });
  });

  it("follows the due date past a weekend", () => {
    // January 15, 2028 is a Saturday: the 2027 fourth payment is due Tuesday the 18th (the 17th is
    // Martin Luther King Jr. Day, a Washington, DC holiday).
    const later = span("2027-03-01", "2027-11-01", [2027]);
    expect(lastYearFinalPayment(later, "2028-01-17", 2028)).toEqual({
      year: 2027,
      due: "2028-01-18",
    });
    expect(lastYearFinalPayment(later, "2028-01-19", 2028)).toBeNull();
  });

  it("says nothing after the due date, on another year, or with no rows last year", () => {
    expect(lastYearFinalPayment(books, "2027-01-16", 2027)).toBeNull();
    expect(lastYearFinalPayment(books, "2027-01-05", 2026)).toBeNull();
    expect(
      lastYearFinalPayment(span("2025-01-01", "2025-05-01", [2025]), "2027-01-05", 2027),
    ).toBeNull();
    expect(lastYearFinalPayment(undefined, "2027-01-05", 2027)).toBeNull();
  });
});
