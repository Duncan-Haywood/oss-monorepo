// Contractor Foreman's published plans and a "cheapest plan that does what you need" picker for
// contractor-foreman-alternatives.html.
// Source: https://contractorforeman.com/pricing/, read 2026-12-02 (the vendor's own page; the
// plan-comparison table's check marks were read from the page's HTML, one per plan column).
//   Billed yearly (per month, then the yearly total the page states):
//     Basic $49 (1 user, $588), Standard $105 (up to 3, $1,264), Plus $166 (up to 8, $1,997),
//     Pro $221 (up to 15, $2,654), Unlimited $332 (unlimited users, $3,984).
//   Billed monthly: Basic "Not Available", Standard $139, Plus $199, Pro $279, Unlimited $399.
//   The fee "is the fee for the company as a whole", not per user.
//   Comparison rows used here (first plan with a check mark; every plan above it has one too):
//     Schedule of Values: Standard. Change Orders, "Progress Invoicing ($ and % and #)",
//     "Retainage and Retention Held", Sub-Contracts, Document Writer, Job Costing Reports,
//     "Quickbooks Online": Plus. "AIA Style Invoicing (G702 and G703)", Submittals, Takeoffs: Pro.
// Prices change; the page says when they were read and links the source.

export const READ_ON = "2026-12-02";
export const SOURCE = "https://contractorforeman.com/pricing/";

// Feature keys a subcontractor billing GCs asks about, with the first plan that lists each.
export const FEATURES = [
  { key: "sov", label: "Schedule of values", from: "standard" },
  { key: "changeOrders", label: "Change orders", from: "plus" },
  { key: "progress", label: "Progress invoicing", from: "plus" },
  { key: "retainage", label: "Retainage", from: "plus" },
  { key: "quickbooks", label: "QuickBooks Online", from: "plus" },
  { key: "jobCosting", label: "Job costing reports", from: "plus" },
  { key: "aia", label: "AIA-style invoicing (G702 and G703)", from: "pro" },
];

// yearCents is the yearly total the page states (not always 12 x the rounded monthly figure).
export const PLANS = [
  { key: "basic", name: "Basic", maxUsers: 1, yearlyCents: 4_900, yearCents: 58_800, monthlyCents: null },
  { key: "standard", name: "Standard", maxUsers: 3, yearlyCents: 10_500, yearCents: 126_400, monthlyCents: 13_900 },
  { key: "plus", name: "Plus", maxUsers: 8, yearlyCents: 16_600, yearCents: 199_700, monthlyCents: 19_900 },
  { key: "pro", name: "Pro", maxUsers: 15, yearlyCents: 22_100, yearCents: 265_400, monthlyCents: 27_900 },
  { key: "unlimited", name: "Unlimited", maxUsers: null, yearlyCents: 33_200, yearCents: 398_400, monthlyCents: 39_900 },
];

const rank = (key) => PLANS.findIndex((p) => p.key === key);

/** Whole users, 1 to 500. Throws on anything else. */
export function parseUsers(v) {
  const s = String(v ?? "").trim();
  if (!/^\d+$/.test(s)) throw new Error("Enter a whole number of users, 1 or more.");
  const n = Number(s);
  if (n < 1 || n > 500) throw new Error("Enter between 1 and 500 users.");
  return n;
}

/** Does `plan` list every feature in `needs` (feature keys) and allow `users` people? */
export function fits(plan, users, needs = []) {
  if (plan.maxUsers !== null && users > plan.maxUsers) return false;
  return needs.every((k) => {
    const f = FEATURES.find((x) => x.key === k);
    if (!f) throw new Error(`unknown feature: ${k}`);
    return rank(plan.key) >= rank(f.from);
  });
}

/**
 * The cheapest plan that fits, with what it costs for twelve months.
 * `term` is "yearly" (pay for the year) or "monthly" (pay month to month; Basic is not offered).
 * Plans rise in price with each step, so the first that fits is the cheapest.
 */
export function cheapest(users, needs = [], term = "yearly") {
  if (term !== "yearly" && term !== "monthly") throw new Error(`unknown term: ${term}`);
  for (const p of PLANS) {
    if (term === "monthly" && p.monthlyCents === null) continue;
    if (!fits(p, users, needs)) continue;
    const perMonth = term === "yearly" ? p.yearlyCents : p.monthlyCents;
    const year = term === "yearly" ? p.yearCents : p.monthlyCents * 12;
    return { key: p.key, name: p.name, perMonthCents: perMonth, yearCents: year };
  }
  return null;
}

/** What needing G702/G703 adds over the cheapest plan without it, for twelve months. */
export function aiaPremium(users, needs = [], term = "yearly") {
  const without = cheapest(users, needs.filter((k) => k !== "aia"), term);
  const withAia = cheapest(users, [...new Set([...needs, "aia"])], term);
  return { without, withAia, extraYearCents: withAia.yearCents - without.yearCents };
}

export const dollars = (cents) => {
  const value = Math.abs(cents / 100);
  const digits = Number.isInteger(Math.round(value * 100) / 100) ? 0 : 2;
  const text = `$${value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
  return cents < 0 && /[1-9]/.test(text) ? `-${text}` : text;
};
