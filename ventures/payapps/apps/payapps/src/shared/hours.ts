// Hours and pay arithmetic (pure, no imports): hours are integer hundredths of an hour, money integer
// cents. Shared by the certified payroll forms and crew timesheets. A leaf on purpose: the Timesheets
// page needs these three helpers, and taking them from certified-payroll.ts also brought that file's
// zod schemas (and zod, about 24 kB gzipped) into the page (perf, 2026-12-01).

/** hundredths of an hour x cents per hour, rounded half up to the cent. */
export function payFor(hundredths: number, rate: number): number {
  return Math.round((hundredths * rate) / 100);
}

/** 850 -> "8.5", 800 -> "8", 825 -> "8.25". */
export function formatHours(hundredths: number): string {
  const s = (hundredths / 100).toFixed(2);
  return s.replace(/\.?0+$/, "");
}

/** "8.5" -> 850; ".5" -> 50; "" -> 0; null when not a number of hours with up to two decimals. */
export function parseHours(input: string): number | null {
  const s = input.trim();
  if (s === "") return 0;
  // A leading point (".5", as calculators and many payroll exports write half an hour) reads; a
  // lone "." does not.
  const m = /^(\d{0,2})(?:\.(\d{0,2}))?$/.exec(s);
  if (!m || (m[1] === "" && !m[2])) return null;
  return Number(m[1] || "0") * 100 + Number((m[2] ?? "").padEnd(2, "0"));
}
