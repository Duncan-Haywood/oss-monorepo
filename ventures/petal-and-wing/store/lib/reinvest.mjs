// Petal & Wing: the reinvestment ledger (pure logic, browser and Node).
//
// The brand's promise (owner, 2026-12-02): what we make on each sale goes back
// into new designs. data/reinvest.json records every sale's margin and every
// amount spent on a new design; this module checks the file and sums it so
// story.html can show the running totals.
//
// Only real, recorded entries count. An empty ledger is shown as an empty
// ledger ("no sales yet"), never padded with examples.

export const KINDS = ['sale', 'design'];

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const round2 = (n) => Math.round(n * 100) / 100;

/** Validate one entry. Returns a list of problems (empty when it is fine). */
export function entryProblems(e) {
  const out = [];
  if (!e || typeof e !== 'object') return ['entry is not an object'];
  if (!KINDS.includes(e.kind)) out.push(`kind must be one of ${KINDS.join(', ')}`);
  if (typeof e.date !== 'string' || !ISO_DATE.test(e.date)) out.push('date must be YYYY-MM-DD');
  if (typeof e.amount !== 'number' || !Number.isFinite(e.amount) || e.amount < 0) out.push('amount must be a number >= 0');
  if (typeof e.label !== 'string' || !e.label.trim()) out.push('label is required');
  return out;
}

/** Validate a whole ledger file. Returns problems as "entries[i]: ..." strings. */
export function ledgerProblems(ledger) {
  const out = [];
  if (!ledger || typeof ledger !== 'object') return ['ledger is not an object'];
  if (!Array.isArray(ledger.entries)) return ['entries must be an array'];
  ledger.entries.forEach((e, i) => entryProblems(e).forEach((p) => out.push(`entries[${i}]: ${p}`)));
  return out;
}

/**
 * Running totals. Only valid entries are counted.
 * held = margin in, minus what has been spent so far on new designs.
 */
export function summarize(ledger) {
  const entries = (ledger && Array.isArray(ledger.entries) ? ledger.entries : [])
    .filter((e) => entryProblems(e).length === 0)
    .slice()
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const sum = (k) => round2(entries.filter((e) => e.kind === k).reduce((t, e) => t + e.amount, 0));
  const count = (k) => entries.filter((e) => e.kind === k).length;
  const marginIn = sum('sale');
  const designs = sum('design');
  return {
    sales: count('sale'),
    marginIn,
    designsSpent: designs,
    designsFunded: count('design'),
    held: round2(marginIn - designs),
    empty: entries.length === 0,
    recent: entries.slice(0, 10),
  };
}

/** "$1,234" style money, no cents for whole amounts. */
export function money(n, currency = 'USD') {
  const v = Number(n) || 0;
  const whole = Math.abs(v - Math.round(v)) < 0.005;
  return new Intl.NumberFormat('en-US', {
    style: 'currency', currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2,
  }).format(v);
}
