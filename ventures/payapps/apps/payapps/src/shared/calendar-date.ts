/**
 * True for a real calendar day written YYYY-MM-DD ("2026-02-31" and "2026-13-01" are not), from 1900
 * on: a year before that is a two-digit typo (a browser date box keeps "26" as 0026), and Date.UTC
 * reads years 0 to 99 as 1900 to 1999, so a 0026 last day dated its Miller Act suit in 1927.
 */
export function isCalendarDate(d: unknown): d is string {
  if (typeof d !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(d) || d < "1900") return false;
  const t = Date.parse(`${d}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d;
}
