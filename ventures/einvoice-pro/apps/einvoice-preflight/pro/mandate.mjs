// @ts-check
// When must this client start *issuing* structured e-invoices? From the client's country and one
// size class the accountant picks ("large": above the country's first threshold, "small": at or
// below it), never from a stored turnover figure. Poland adds a third class, "micro" (monthly
// invoiced sales up to PLN 10,000, gross), whose start is the KSeF's last wave; elsewhere "micro"
// reads as "small", since a micro business is at or below every first threshold. The dates and
// cut-offs are the ones the free tool's `whichapplies.mjs` and its country pages cite;
// `pro/mandate.test.mjs` fails if the two drift apart. Estimates for planning, not legal or tax advice. Proprietary (see ../LICENSE, part 2).

/** @typedef {"" | "large" | "small" | "micro"} ClientSize */
/**
 * @typedef {{ date: string, basis: "size" | "all", size: ClientSize, page: string }} Mandate
 *   `basis: "all"`: one date for every business (Belgium), so no size is needed.
 */

export const SIZES = /** @type {const} */ (["", "large", "small", "micro"]);

/**
 * `threshold`: the first wave's cut-off, for the workspace's labels (`null` where the law uses
 * size classes, France). `large`/`small`: the issuing start for each class. `micro` (Poland only):
 * the start for a business below `microLimit` a month, which the free tool's `whichapplies.mjs`
 * names in its note (it cannot place a yearly figure there); `pro/mandate.test.mjs` checks it
 * against that note and the Poland page.
 * @type {Record<string, { large: string, small: string, threshold: { currency: string, amount: number } | null, page: string, micro?: string, microLimit?: { currency: string, amount: number } }>}
 */
export const BY_SIZE = {
  DE: { large: "2027-01-01", small: "2028-01-01", threshold: { currency: "EUR", amount: 800000 }, page: "germany-e-invoice-mandate.html" },
  FR: { large: "2026-09-01", small: "2027-09-01", threshold: null, page: "france-e-invoice-mandate.html" },
  ES: { large: "2027-10-06", small: "2028-10-06", threshold: { currency: "EUR", amount: 8000000 }, page: "spain-verifactu-e-invoice-mandate.html" },
  PL: { large: "2026-02-01", small: "2026-04-01", threshold: { currency: "PLN", amount: 200000000 }, page: "poland-ksef-e-invoice-mandate.html",
    micro: "2027-01-01", microLimit: { currency: "PLN", amount: 10000 } },
  AE: { large: "2027-01-01", small: "2027-07-01", threshold: { currency: "AED", amount: 50000000 }, page: "uae-e-invoice-mandate.html" },
  OM: { large: "2027-04-01", small: "2027-10-01", threshold: { currency: "OMR", amount: 5000000 }, page: "oman-fawtara-e-invoice-mandate.html" },
};

/** One date for every VAT-registered business. */
export const FOR_ALL = {
  BE: { date: "2026-01-01", page: "belgium-e-invoice-mandate.html" },
};

/** @param {unknown} v @returns {ClientSize} */
export function clientSize(v) {
  return v === "large" || v === "small" || v === "micro" ? v : "";
}

/** True when the country has a "micro" class of its own (Poland). @param {string} country */
export const hasMicro = (country) => {
  const c = String(country ?? "").toUpperCase();
  return Object.hasOwn(BY_SIZE, c) && Boolean(BY_SIZE[c].micro);
};

/** True when the country's start date depends on the size class. @param {string} country */
export const needsSize = (country) => Object.hasOwn(BY_SIZE, String(country).toUpperCase());

/**
 * The issuing start for one client, or null when the country is not covered (or needs a size and
 * none is set).
 * @param {string} country ISO 3166 alpha-2 @param {unknown} size
 * @returns {Mandate | null}
 */
export function mandateFor(country, size) {
  const c = String(country ?? "").toUpperCase();
  const all = Object.hasOwn(FOR_ALL, c) ? FOR_ALL[/** @type {keyof typeof FOR_ALL} */ (c)] : null;
  if (all) return { date: all.date, basis: "all", size: "", page: all.page };
  if (!Object.hasOwn(BY_SIZE, c)) return null;
  const s = clientSize(size);
  if (!s) return null;
  const row = BY_SIZE[c];
  // "micro" outside Poland is a small business: the small class's date, and the class said as "small"
  if (s === "micro") return row.micro ? { date: row.micro, basis: "size", size: "micro", page: row.page } : { date: row.small, basis: "size", size: "small", page: row.page };
  return { date: row[s], basis: "size", size: s, page: row.page };
}

/** Whole days from `now` to the start date (0 on the day, negative once it has passed). @param {string} date @param {Date} now */
export function daysUntil(date, now) {
  const day = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((Date.parse(`${date}T00:00:00Z`) - day) / 86_400_000);
}

/** The dashboard and the summary email count a start within this many days as "soon". */
export const SOON_DAYS = 180;
