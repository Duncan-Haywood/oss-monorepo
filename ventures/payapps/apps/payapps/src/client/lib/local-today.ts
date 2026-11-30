// The browser's own date as YYYY-MM-DD. Kept in its own module so a small component (the org
// page's submittals alert) can use it without importing a whole page and what that page pulls in
// (the submittals page's PDF reader: docs/history/payapps-project-page-perf-2026-11-30.md).

/** The browser's own date, so "overdue" turns over at the user's midnight, not UTC's. */
export const localToday = () => new Date().toLocaleDateString("en-CA");
