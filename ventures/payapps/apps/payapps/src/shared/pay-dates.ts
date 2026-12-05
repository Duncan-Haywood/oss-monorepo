// Pay terms and calendar-day arithmetic: when an application is due, how its terms read, and the
// days between two dates. Moved out of cash-report.ts (which re-exports all of it) so a page that
// only needs these, such as the org dashboard's pay-terms fields, does not download the whole cash
// report with the lien-deadline and public-job rules it imports
// (docs/history/payapps-project-page-perf-2026-11-30.md).
import type { OutstandingApp } from "./cash-report";
import type { PayTermsBasis } from "./enums";

const DAY_MS = 86_400_000;

/** Whole days from `from` to `to` (both YYYY-MM-DD, UTC), never negative. */
export function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  // Date.parse rolls 30 February over to 2 March: an impossible day counts as no days.
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  if (
    new Date(a).toISOString().slice(0, 10) !== from ||
    new Date(b).toISOString().slice(0, 10) !== to
  )
    return 0;
  return Math.max(0, Math.round((b - a) / DAY_MS));
}

/** `iso` (YYYY-MM-DD) plus `days` calendar days, UTC. */
export function addDays(iso: string, days: number): string {
  const t = Date.parse(`${iso}T00:00:00Z`);
  if (Number.isNaN(t)) return iso;
  return new Date(t + days * DAY_MS).toISOString().slice(0, 10);
}

/**
 * Pay terms typed by a person: blank is "not set" (null), "net 30" or "30" is 30. Undefined when it
 * is not a whole number of days from 0 to 365.
 */
export function parsePayTermsDays(text: string): number | null | undefined {
  const t = text
    .trim()
    .toLowerCase()
    .replace(/^net\s*/, "")
    .replace(/\s*days?$/, "");
  if (t === "") return null;
  if (!/^\d{1,3}$/.test(t)) return undefined;
  const n = Number(t);
  return n <= 365 ? n : undefined;
}

/**
 * A pay-when-paid outer limit typed by a person ("90", "90 days"): blank is none (null). Undefined
 * when it is not a whole number of days from 1 to 365.
 */
export function parseOuterLimitDays(text: string): number | null | undefined {
  const n = parsePayTermsDays(text);
  return n === 0 ? undefined : n;
}

/** Pay-when-paid: an application this many days old with no owner payment recorded gets a next step. */
export const OWNER_PAYMENT_FOLLOW_UP_DAYS = 30;

/**
 * When an application is due under the job's pay terms: its application date, the end of the period
 * it bills, or the day the owner paid the GC for it (pay-when-paid), plus the days. Null when the
 * job has no pay terms, or on a pay-when-paid job until the owner's payment is recorded. A
 * pay-when-paid job's outer limit (days from the application date, "and in any event within 90 days")
 * caps it: the earlier of the two dates, and the outer date alone while the owner's payment is not
 * recorded. The outer limit is ignored under any other basis. Also used
 * for the due date of the QuickBooks invoice (services/quickbooks.ts), so both say the same date.
 */
export function payDueOn(
  terms: number | null,
  basis: PayTermsBasis,
  app: { applicationDate: string; periodTo: string; ownerPaidOn?: string | null },
  outerDays: number | null = null,
): string | null {
  if (terms === null) return null;
  if (basis === "owner_paid") {
    const fromOwner = app.ownerPaidOn ? addDays(app.ownerPaidOn, terms) : null;
    const outer = outerLimitOn(app.applicationDate, outerDays);
    // biome-ignore lint/complexity/useMathMinMax: ISO date strings compared as text, not numbers.
    if (fromOwner && outer) return fromOwner < outer ? fromOwner : outer;
    return fromOwner ?? outer;
  }
  return addDays(basis === "period_end" ? app.periodTo : app.applicationDate, terms);
}

/** The application date plus a pay-when-paid outer limit, or null without one. */
export function outerLimitOn(applicationDate: string, outerDays: number | null | undefined) {
  return outerDays ? addDays(applicationDate, outerDays) : null;
}

/**
 * "30 days" (from the application date, as before), "30 days after the period end", "7 days after
 * the owner pays the GC" or, with an outer limit, "7 days after the owner pays the GC, and in any
 * event within 90 days of the application date".
 */
export function termsPhrase(
  terms: number,
  basis: PayTermsBasis,
  outerDays: number | null = null,
): string {
  const days = `${terms} day${terms === 1 ? "" : "s"}`;
  if (basis === "period_end") return `${days} after the period end`;
  if (basis === "owner_paid") {
    return outerDays
      ? `${days} after the owner pays the GC, and in any event within ${outerDays} day${outerDays === 1 ? "" : "s"} of the application date`
      : `${days} after the owner pays the GC`;
  }
  return days;
}

/**
 * Pay-when-paid, the owner's payment to the GC is not recorded and the application is not past due:
 * worth asking the GC whether the owner has paid (with an outer limit, an earlier owner payment
 * makes it due sooner than the outer date).
 */
export function ownerPaymentUnknown(
  basis: PayTermsBasis,
  o: Pick<OutstandingApp, "ownerPaidOn" | "daysPastDue">,
): boolean {
  return basis === "owner_paid" && o.ownerPaidOn === null && o.daysPastDue === 0;
}
