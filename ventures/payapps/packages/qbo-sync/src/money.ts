import type { Cents } from "./port.ts";

/** Integer cents to the decimal amount QuickBooks Online expects (e.g. 123456 -> 1234.56). */
export function centsToAmount(cents: Cents): number {
  if (!Number.isSafeInteger(cents)) throw new RangeError(`cents must be an integer, got ${cents}`);
  return cents / 100;
}

/**
 * A decimal amount from QuickBooks Online to integer cents, rounded half away from zero on the
 * decimal digits as written (QBO unit prices and some amounts carry more than two places).
 * `n * 100` would round 1.005 down to 100 (binary 1.005 is 1.00499...) and -0.125 to -12 while
 * 0.125 goes to 13, so a credit and its debit would disagree by a cent.
 */
export function amountToCents(amount: number | string | undefined | null): Cents {
  if (amount === undefined || amount === null || amount === "") return 0;
  const n = typeof amount === "string" ? Number(amount) : amount;
  if (!Number.isFinite(n)) throw new RangeError(`not a finite amount: ${String(amount)}`);
  // The shortest decimal that round-trips to n is the amount as QBO wrote it.
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(String(n));
  let cents: number;
  if (!m) {
    cents = n < 0 ? -Math.round(-n * 100) : Math.round(n * 100); // exponent form: huge or tiny
  } else {
    const [, minus, whole, frac = ""] = m;
    const digits = `${frac}000`;
    cents = Number(whole) * 100 + Number(digits.slice(0, 2));
    if (Number(digits[2]) >= 5) cents += 1;
    if (minus) cents = -cents;
  }
  // Past 2**53 a double cannot hold every cent, so totals built on it would be off with no error
  // (1e21 came back as 1e23 "cents"; red team, 2026-11-30). centsToAmount already refuses these.
  if (!Number.isSafeInteger(cents))
    throw new RangeError(`amount too large for exact cents: ${String(amount)}`);
  return cents === 0 ? 0 : cents; // never -0 (a tiny negative such as -5e-7)
}

/** amount × rate (basis points), rounded half away from zero to whole cents. */
export function applyRateBps(amountCents: Cents, rateBps: number): Cents {
  const sign = amountCents < 0 ? -1 : 1;
  const product = Math.abs(amountCents) * rateBps;
  let r: number;
  if (Number.isSafeInteger(product)) {
    r = Math.round(product / 10_000);
  } else {
    // Past 2**53 the double product is inexact and can round the wrong way by a cent
    // (12,569,375,727.79 at 81.81% came out one cent high; red team, 2026-11-28).
    if (!Number.isSafeInteger(amountCents) || !Number.isInteger(rateBps)) {
      throw new RangeError(`applyRateBps needs integer cents and basis points`);
    }
    const n = BigInt(Math.abs(amountCents)) * BigInt(rateBps);
    let q = n / 10_000n;
    if ((n % 10_000n) * 2n >= 10_000n) q += 1n;
    r = Number(q);
  }
  return r === 0 ? 0 : sign * r;
}

export function formatRateBps(rateBps: number): string {
  return `${(rateBps / 100).toFixed(2).replace(/\.?0+$/, "")}%`;
}
