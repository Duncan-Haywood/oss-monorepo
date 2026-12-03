// Which years the books hold anything in, and what an empty report page should say about it.
//
// The P&L and the Schedule C worksheet open on the current calendar year. From January to April, when
// most sellers actually do their books, that year is empty and last year's is the one they want, so an
// empty page full of $0.00 tiles and bare table headers reads as "the import did not work". These
// helpers turn the span of dated rows (GET /api/orgs/:orgId/getting-started/years) into one sentence and,
// where a year with rows exists, a one-click switch to it. Pure, so it is unit-tested without a database.

import { estimatedDueDates } from "./due-dates";

export interface BooksSpan {
  /** Earliest dated row (sale, refund, platform charge, expense or mileage trip), or null when none. */
  first: string | null;
  /** Latest dated row, or null when none. */
  last: string | null;
  /** Calendar years with at least one dated row, ascending. */
  years: number[];
}

export type EmptyHint =
  /** Nothing dated in the books at all: point at the first import. */
  | { kind: "no-books" }
  /** The books hold rows, just not in the range on screen: offer the year that does. */
  | { kind: "elsewhere"; first: string; last: string; suggestYear: number };

/**
 * The year to offer instead of an empty one: the latest year with rows before `year` (last year's books
 * in tax season), else the earliest after it (a range set too early), else null.
 */
export function nearestYearWithRows(years: number[], year: number): number | null {
  const before = years.filter((y) => y < year);
  if (before.length > 0) return before[before.length - 1] ?? null;
  const after = years.filter((y) => y > year);
  return after[0] ?? null;
}

/**
 * What to show when a page's range came back with no rows. `rangeHasRows` is the page's own answer
 * (the P&L's cells, the worksheet's figures); null means "say nothing" (the page has data, or the span
 * has not loaded yet).
 */
export function emptyHint(
  span: BooksSpan | undefined,
  from: string,
  to: string,
  rangeHasRows: boolean,
): EmptyHint | null {
  if (rangeHasRows || !span) return null;
  if (span.first == null || span.last == null || span.years.length === 0)
    return { kind: "no-books" };
  const fromYear = Number(from.slice(0, 4));
  const toYear = Number(to.slice(0, 4));
  const touched = span.years.filter((y) => y >= fromYear && y <= toYear);
  let suggestYear: number | null;
  if (touched.length > 0) {
    // A part of a year with rows elsewhere in it (March on screen, sales in December): offer that year
    // whole. If the whole year is already on screen and still empty, the rows are of a kind the page
    // leaves out, so say nothing rather than offer the same view again.
    const y = touched[touched.length - 1] as number;
    if (from <= `${y}-01-01` && to >= `${y}-12-31`) return null;
    suggestYear = y;
  } else {
    suggestYear = nearestYearWithRows(span.years, fromYear);
  }
  if (suggestYear == null) return null;
  return { kind: "elsewhere", first: span.first, last: span.last, suggestYear };
}

/** Builds the span from each table's distinct years and min/max dates (any may be null or empty). */
export function mergeSpans(
  parts: { first: string | null; last: string | null; years: (string | number | null)[] }[],
): BooksSpan {
  let first: string | null = null;
  let last: string | null = null;
  const years = new Set<number>();
  for (const p of parts) {
    if (p.first != null && (first == null || p.first < first)) first = p.first;
    if (p.last != null && (last == null || p.last > last)) last = p.last;
    for (const y of p.years) {
      const n = Number(y);
      if (y != null && Number.isInteger(n) && n > 0) years.add(n);
    }
  }
  return { first, last, years: [...years].sort((a, b) => a - b) };
}

/**
 * Early January's question on the Estimated tax page: the page opens on the new year, but the payment
 * actually due is the previous year's fourth one (1040-ES, January 15 or the next business day). From
 * January 1 to that due date, with the new year on screen and the previous year holding rows, returns the
 * year to offer and its due date; otherwise null. `today` is the seller's local date (YYYY-MM-DD).
 */
export function lastYearFinalPayment(
  span: BooksSpan | undefined,
  today: string,
  yearOnScreen: number,
): { year: number; due: string } | null {
  const thisYear = Number(today.slice(0, 4));
  if (!span || yearOnScreen !== thisYear) return null;
  const prev = thisYear - 1;
  const due = estimatedDueDates(prev)[3];
  if (due == null || today > due || !span.years.includes(prev)) return null;
  return { year: prev, due };
}
