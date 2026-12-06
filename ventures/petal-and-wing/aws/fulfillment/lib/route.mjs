// Vendor choice with a margin guard. Pure: quotes come in as data from the adapters.
//
// Rules (the owner's: never operate at a loss):
// 1. A quote is usable only if it is for this step, unexpired, and within the step budget
//    times (1 + tolerancePct).
// 2. Committing it must keep the whole order's margin:
//    amountPaid - cardFees - (committed + this quote + remaining budgets) >= minMarginPct * amountPaid.
//    `minMarginPct` defaults to 0 (break-even floor for at-cost orders; the store's markup is the profit).
// 3. Among usable quotes: cheapest total (price + shipping), then shortest lead time, then vendor rank.
// 4. If no quote is usable, the job escalates to the owner instead of committing at a loss.

export const DEFAULTS = { tolerancePct: 0.15, minMarginPct: 0 };

export function usableQuotes(job, quotes, nowMs, opts = DEFAULTS) {
  const cap = job.budget * (1 + (opts.tolerancePct ?? DEFAULTS.tolerancePct));
  return quotes.filter((q) => q.step === job.step && q.jobId === job.id && Number.isFinite(q.total)
    && q.total >= 0 && q.total <= cap && (!q.expiresAt || Date.parse(q.expiresAt) > nowMs));
}

export function orderMarginOk(plan, job, quote, opts = DEFAULTS) {
  const committed = plan.jobs.filter((j) => j.id !== job.id && j.committedCost != null)
    .reduce((s, j) => s + j.committedCost, 0);
  const remaining = plan.jobs.filter((j) => j.id !== job.id && j.committedCost == null)
    .reduce((s, j) => s + j.budget, 0);
  const net = plan.amountPaid - plan.cardFees - (committed + quote.total + remaining);
  return net >= (opts.minMarginPct ?? 0) * plan.amountPaid - 1e-9;
}

export function chooseQuote(plan, job, quotes, nowMs, vendorRank = {}, opts = DEFAULTS) {
  const ok = usableQuotes(job, quotes, nowMs, opts).filter((q) => orderMarginOk(plan, job, q, opts));
  ok.sort((a, b) => a.total - b.total || (a.leadDays ?? 99) - (b.leadDays ?? 99)
    || (vendorRank[a.vendor] ?? 99) - (vendorRank[b.vendor] ?? 99));
  return ok[0] || null;
}
