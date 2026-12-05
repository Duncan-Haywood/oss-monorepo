/**
 * "1 day", "0 days", "12 days": a count of days for a sentence a person reads. A plain
 * `${n} days` printed "is 1 days late" on the cash page and "(1 days past due)" in the follow-up
 * email to the GC (red team, 2026-11-30); day-word.test.ts scans src for that pattern.
 */
export const dayWord = (n: number): string => `${n} day${n === 1 ? "" : "s"}`;
