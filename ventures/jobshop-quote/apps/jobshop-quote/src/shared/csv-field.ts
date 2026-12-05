// One CSV field, shared by the rate-card, cut-speed and win/loss exports. A leaf module with no
// imports: win-loss.ts needs only this, and importing it from rate-card-import.ts pulled that file's
// request schemas (and zod) into the Win/loss page (docs/history/jobshop-quote-api-schema-perf-2026-12-01.md).

/** One CSV field: quoted when needed; text a spreadsheet would run as a formula gets an apostrophe. */
export function csvField(v: string): string {
  const safe = /^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}
