// Money and percentage formatting/parsing. Money is integer cents; percentages are basis points.

// Made on first use, not at module load: building it was the largest single statement in the
// Worker's cold start (docs/history/payapps-worker-cold-start-perf-2026-11-28.md), and most API
// requests format no money.
let usd: Intl.NumberFormat | undefined;

/**
 * The largest amount one money field takes: $1,000,000,000.00 (a schedule-of-values line, a change
 * order, a payment). The API schemas cap every cents field here, and an estimate line or bid item
 * past it cannot become a job (src/shared/estimate.ts).
 */
export const MAX_CENTS = 1_000_000_000_00;

/** 123456 -> "$1,234.56"; negatives as "-$1,234.56". */
export function formatCents(cents: number): string {
  usd ??= new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  });
  return usd.format(cents / 100);
}

/** 123456 -> "1234.56" (plain, for CSV and inputs). */
export function centsToDecimal(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`;
}

/**
 * A number cell with its thousands commas removed ("1,234.5" -> "1234.5", an optional leading "-"
 * kept); null when a comma is anything but a thousands separator. "1234,56" (a comma-decimal cell)
 * or "1,00" (a typo for "1.00") used to lose the comma and read as 100 times the value, in money and
 * in payroll hours alike, so both read numbers through this one rule.
 */
export function withoutThousandsCommas(s: string): string | null {
  if (!s.includes(",")) return s;
  if (!/^-?\d{1,3}(?:,\d{3})+(?:\.\d*)?$/.test(s)) return null;
  return s.replace(/,/g, "");
}

/**
 * Parses a dollar amount typed by a person ("$1,234.5", "-20", "(1,000.00)") to cents.
 * Returns null when the text is not a valid amount, has more than two decimals, or has a comma
 * that is not a thousands separator.
 */
export function parseDollarsToCents(input: string): number | null {
  let s = input.trim().replace(/[$\s]/g, "");
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (s.startsWith("-")) {
    // "(-5)" is malformed: reading it as a double negative turned a typed refund into a charge.
    if (negative) return null;
    negative = true;
    s = s.slice(1);
  }
  const plain = withoutThousandsCommas(s);
  if (plain === null) return null;
  s = plain;
  const m = /^(\d*)(?:\.(\d{0,2}))?$/.exec(s);
  if (!m || (m[1] === "" && (m[2] ?? "") === "")) return null;
  const cents = Number(m[1] || "0") * 100 + Number((m[2] ?? "").padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) return null;
  return negative && cents !== 0 ? -cents : cents;
}

/** 1000 -> "10%", 750 -> "7.5%", 1234 -> "12.34%". */
export function formatBps(bps: number): string {
  const pct = bps / 100;
  return `${Number.isInteger(pct) ? pct : pct.toFixed(2).replace(/0$/, "")}%`;
}

/** "10" / "7.5" / "12.34%" -> basis points; null when invalid or outside 0–100% (0 to `maxBps`). */
export function parsePercentToBps(input: string, maxBps = 10_000): number | null {
  const s = input.trim().replace(/%$/, "").trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(s)) return null;
  const bps = Math.round(Number(s) * 100);
  return bps >= 0 && bps <= maxBps ? bps : null;
}
