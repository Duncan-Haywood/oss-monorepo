// Knowify's published plan prices and a seat-cost calculator for knowify-alternatives.html.
// Source: https://knowify.com/pricing/, read 2026-11-29 (the vendor's own page):
//   Core: $99 / month billed yearly, $149 / month billed monthly, "Includes 1 user".
//   Advanced: $329 / month billed yearly, $399 / month billed monthly, "Includes 10 users".
//   Both: "Each additional user is $29/month." Enterprise: "Talk to us" (no price published).
// The page shows one $29 figure for both billing terms, so it is applied to both here.
// Prices change; the page says when they were read and links the source.

export const READ_ON = "2026-11-29";
export const SOURCE = "https://knowify.com/pricing/";
export const EXTRA_USER_CENTS = 2_900;

export const PLANS = [
  { key: "core", name: "Core", yearlyCents: 9_900, monthlyCents: 14_900, includedUsers: 1 },
  { key: "advanced", name: "Advanced", yearlyCents: 32_900, monthlyCents: 39_900, includedUsers: 10 },
];

/** Whole users, at least 1. Throws on anything that is not a whole number from 1 to 500. */
export function parseUsers(v) {
  const s = String(v ?? "").trim();
  if (!/^\d+$/.test(s)) throw new Error("Enter a whole number of users, 1 or more.");
  const n = Number(s);
  if (n < 1 || n > 500) throw new Error("Enter between 1 and 500 users.");
  return n;
}

/**
 * The published monthly price of `plan` for `users` people logging in, in cents.
 * `term` is "yearly" (the per-month price when billed yearly) or "monthly".
 */
export function monthlyCents(plan, users, term = "yearly") {
  if (term !== "yearly" && term !== "monthly") throw new Error(`unknown term: ${term}`);
  const base = term === "yearly" ? plan.yearlyCents : plan.monthlyCents;
  return base + Math.max(0, users - plan.includedUsers) * EXTRA_USER_CENTS;
}

/** One row per plan: monthly and twelve-month cost at the published prices. */
export function quote(users, term = "yearly") {
  return PLANS.map((p) => {
    const m = monthlyCents(p, users, term);
    return { key: p.key, name: p.name, includedUsers: p.includedUsers, monthlyCents: m, yearCents: m * 12 };
  });
}

/** The cheaper of Core and Advanced for this many users and term, by published price. */
export function cheaperPlan(users, term = "yearly") {
  const [core, adv] = quote(users, term);
  return core.monthlyCents <= adv.monthlyCents ? core : adv;
}

/** Users at which Advanced (10 included) costs no more than Core plus extra users. */
export function breakEvenUsers(term = "yearly") {
  for (let n = 1; n <= 500; n++) {
    const [core, adv] = quote(n, term);
    if (adv.monthlyCents <= core.monthlyCents) return n;
  }
  return null;
}

export const dollars = (cents) => {
  // Whole dollars print without cents ($1,884); anything else with two digits ($99.50).
  const format = (value) => {
    const digits = Number.isInteger(Math.round(value * 100) / 100) ? 0 : 2;
    return `$${value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
  };
  const text = format(Math.abs(cents / 100));
  return cents < 0 && /[1-9]/.test(text) ? `-${text}` : text;
};
