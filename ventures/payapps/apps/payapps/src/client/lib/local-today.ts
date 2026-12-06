// The browser's own date as YYYY-MM-DD. Kept in its own module so a small component (the org
// page's submittals alert) can use it without importing a whole page and what that page pulls in
// (the submittals page's PDF reader: docs/history/payapps-project-page-perf-2026-11-30.md).

/** The browser's own date, so "overdue" turns over at the user's midnight, not UTC's. */
export const localToday = () => new Date().toLocaleDateString("en-CA");

/**
 * A timestamp's day in the browser's own zone, as YYYY-MM-DD, so it reads like the ISO dates the
 * rest of a card shows (a payment's received date, a waiver's sent date) rather than in the
 * locale's own order ("11/28/2026" beside "2026-10-24"). Local, not UTC: an invoice sent at 9 pm
 * in California is sent that evening, not the next day.
 */
export const localDay = (iso: string) => new Date(iso).toLocaleDateString("en-CA");
