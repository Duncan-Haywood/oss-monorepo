/**
 * True for a real calendar day written YYYY-MM-DD ("2026-02-31" and "2026-13-01" are not), from 1900
 * on: a year before that is a two-digit typo (a browser date box keeps "26" as 0026), which would
 * otherwise date a POA&M item or an incident report nineteen centuries overdue.
 */
export function isCalendarDate(d: unknown): d is string {
  if (typeof d !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(d) || d < "1900") return false;
  const t = Date.parse(`${d}T00:00:00Z`);
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === d;
}

const parse = (s: string) => {
  const [y, m, d] = s.split("-").map(Number) as [number, number, number];
  return { y, m, d };
};

/**
 * The same day `months` later. A day the target month lacks (31 Aug + 6 months) becomes that
 * month's last day, never the 1st of the next: a review date a day early is safe, a day late is not.
 */
export function addMonths(date: string, months: number): string {
  const { y, m, d } = parse(date);
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay))).toISOString().slice(0, 10);
}
