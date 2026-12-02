import {
  emptyHint,
  mergeSpans,
  nearestYearWithRows,
  yearChoices,
  yearsOf,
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

describe("yearsOf", () => {
  it("takes each date's year once, ascending, and skips blanks and junk", () => {
    expect(
      yearsOf(["2025-03-01", "2023-12-31", "2025-11-30", null, undefined, "", "soon"]),
    ).toEqual([2023, 2025]);
    expect(yearsOf([])).toEqual([]);
  });
});

describe("yearChoices", () => {
  it("offers this year and the two before it when the stock is inside that window", () => {
    expect(yearChoices(2027, [2026])).toEqual([2027, 2026, 2025]);
  });
  it("adds older years that hold stock, newest first, without repeats", () => {
    expect(yearChoices(2027, [2021, 2025, 2025])).toEqual([2027, 2026, 2025, 2021]);
  });
  it("keeps a future-dated purchase pickable too", () => {
    expect(yearChoices(2027, [2028])).toEqual([2028, 2027, 2026, 2025]);
  });
});
