// The figures takeoff-software-cost.html quotes: what residential takeoff software is listed at,
// and how many houses a month it takes before a monthly plan costs less than paying per house.
//
// The listed prices are the ones portfolio/monetization/bets.md (bet #6, "Prices") gathered on
// 2026-11-24 with a link to each source; they were not re-read for this page (the session could
// not reach outside hosts), so the page dates them and sends the reader to each vendor's page.
// The per-house price is this product's Job report (plans.mjs, PLANS.report: $29), not on sale
// until checkout opens.
//
//   node takeoff-software-cost-bench.mjs   # prints the tables

import { pathToFileURL } from "node:url";

/** $29 a house: the Job report (plans.mjs). */
export const REPORT_USD = 29;

/**
 * Monthly listed prices, low end and high end of what each source shows.
 * @type {{ name: string, low: number, high: number, basis: string, href: string }[]}
 */
export const MONTHLY = [
  { name: "Handoff", low: 149, high: 149, basis: "from $149 a month, as listed on Capterra", href: "https://www.capterra.com/p/10026318/Handoff/pricing/" },
  { name: "Buildxact", low: 199, high: 199, basis: "about $199 a month, as listed on Software Advice", href: "https://www.softwareadvice.com/ca/construction/buildxact-profile/" },
  { name: "Togal.AI", low: 249.99, high: 299.99, basis: "$249.99 to $299.99 a month on its pricing page", href: "https://togal.ai/en-au/pricing-licenses" },
];

/** Per-report roof measurement services: about $13 to $38 a report (RoofSnap, as listed on Capterra). */
export const ROOF_REPORT = { low: 13, high: 38, href: "https://www.capterra.com/p/174071/RoofSnap/" };

const cents = (/** @type {number} */ usd) => Math.round(usd * 100);

/** Fewest houses a month at which the monthly price is below `houses x perHouse`. */
export function breakEvenHouses(monthlyUsd, perHouseUsd = REPORT_USD) {
  if (!(monthlyUsd > 0) || !(perHouseUsd > 0)) throw new RangeError("prices must be positive");
  // strictly cheaper: houses * perHouse > monthly, in whole cents
  return Math.floor(cents(monthlyUsd) / cents(perHouseUsd)) + 1;
}

/** What a year of the monthly plan costs, and how many $29 houses that buys (rounded down). */
export function yearOf(monthlyUsd, perHouseUsd = REPORT_USD) {
  const yearCents = cents(monthlyUsd) * 12;
  return { yearUsd: yearCents / 100, housesForSame: Math.floor(yearCents / cents(perHouseUsd)) };
}

/** Cost of `houses` a month at the per-house price against one monthly plan. */
export function monthCost(houses, monthlyUsd, perHouseUsd = REPORT_USD) {
  return { perHouse: (houses * cents(perHouseUsd)) / 100, monthly: monthlyUsd };
}

export const money = (/** @type {number} */ usd) => {
  const format = (/** @type {number} */ v) =>
    `$${v.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 })}`;
  const text = format(Math.abs(usd));
  return usd < 0 && /[1-9]/.test(text) ? `-${text}` : text;
};

/** Each monthly price point on the page, low ends then any distinct high end. */
export function pricePoints() {
  const out = [];
  for (const m of MONTHLY) {
    out.push({ label: m.high !== m.low ? `${m.name} (low end)` : m.name, usd: m.low });
    if (m.high !== m.low) out.push({ label: `${m.name} (high end)`, usd: m.high });
  }
  return out;
}

/** The break-even table's rows, exactly as the page prints them. */
export function breakEvenRows() {
  return pricePoints().map(({ label, usd }) => {
    const n = breakEvenHouses(usd);
    const y = yearOf(usd);
    return `<tr><td>${label}</td><td class="n">${money(usd)}</td><td class="n">${n}</td><td class="n">${money(y.yearUsd)}</td><td class="n">${y.housesForSame}</td></tr>`;
  });
}

/** Houses a month 1..12: per-house total against the lowest and highest monthly price listed. */
export function volumeRows(max = 12) {
  const lo = Math.min(...MONTHLY.map((m) => m.low));
  const hi = Math.max(...MONTHLY.map((m) => m.high));
  const rows = [];
  for (let h = 1; h <= max; h++) {
    const per = monthCost(h, lo).perHouse;
    const cheaper = per < lo ? "per house" : per < hi ? "depends on the plan" : "any monthly plan listed";
    rows.push(`<tr><td class="n">${h}</td><td class="n">${money(per)}</td><td class="n">${money(lo)} to ${money(hi)}</td><td>${cheaper}</td></tr>`);
  }
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const r of breakEvenRows()) console.log(r);
  for (const r of volumeRows()) console.log(r);
}
