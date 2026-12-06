// @ts-check
// The figures roofsnap-alternative.html quotes: RoofSnap's listed prices, what a year of
// measurement reports costs at a few roofs a month, and the material list the free roof
// calculator gives for the worked roof of the roofing estimate guide.
//
// RoofSnap's prices are as its own pricing page (https://www.roofsnap.com/pricing/) listed them
// when it was read on 2026-12-06. They are "starting at" prices; the page dates them and sends the
// reader there for today's. Nothing here models what a subscription's included images or member
// pricing would save a given business: the year table multiplies listed prices, nothing more.
//
// The material list is layoutRoof (roof.mjs) on the guide's 28 x 40 ft hip roof at 6:12 with a
// 12 in overhang (roof-estimate-guide-bench.mjs), so a change to roof.mjs that moves a quantity
// fails this page's test as well as the guide's.
//
//   node roofsnap-alternative-bench.mjs   # prints every figure

import { pathToFileURL } from "node:url";
import { takeoff, ROOF } from "./roof-estimate-guide-bench.mjs";

export const SOURCE = "https://www.roofsnap.com/pricing/";
export const READ_ON = "2026-12-06";

/** Per-report prices, pay-as-you-go and with a subscription, low and high as listed. */
export const REPORTS = [
  { name: "Half Snap (any size roof)", payGo: [13, 13], member: [10, 10] },
  { name: "Full Snap, small residential (up to 80 squares)", payGo: [35, 55], member: [11, 37] },
  { name: "Gutter measurements", payGo: [15, 15], member: [11, 11] },
];

/** Subscription prices per user per month, as listed ("starting at"). */
export const SUBSCRIPTION = {
  monthly: 105,
  annual: [
    { users: "2 to 4 users", perMonth: 78 },
    { users: "5 to 9 users", perMonth: 61 },
    { users: "10 or more users", perMonth: 52 },
  ],
};

export const money = (/** @type {number} */ usd) => {
  const format = (/** @type {number} */ v) => `$${v.toLocaleString("en-US")}`;
  const text = format(Math.abs(usd));
  return usd < 0 && /[1-9]/.test(text) ? `-${text}` : text;
};
const range = (/** @type {number[]} */ [lo, hi]) => (lo === hi ? money(lo) : `${money(lo)} to ${money(hi)}`);

/** The price table's rows, exactly as the page prints them. */
export function reportRows() {
  return REPORTS.map((r) => `<tr><td>${r.name}</td><td class="n">${range(r.payGo)}</td><td class="n">${range(r.member)}</td></tr>`);
}

/** Roofs a month the year table prints. */
export const VOLUMES = [2, 5, 10, 20];

/** A year of pay-as-you-go reports at `roofs` a month and a per-report price. */
export const yearPayGo = (/** @type {number} */ roofs, /** @type {number} */ perReport) => roofs * 12 * perReport;

/** The year table's rows: Half Snap and the low end of a Full Snap, pay-as-you-go, and the free calculator. */
export function yearRows() {
  const half = REPORTS[0].payGo[0], full = REPORTS[1].payGo[0];
  return VOLUMES.map((n) => `<tr><td class="n">${n}</td><td class="n">${money(yearPayGo(n, half))}</td><td class="n">${money(yearPayGo(n, full))}</td><td class="n">$0</td></tr>`);
}

/** One user's monthly subscription for a year, before any report orders. */
export const subscriptionYear = () => SUBSCRIPTION.monthly * 12;

/** The free roof calculator's material list for the guide's worked roof. */
export function materialList() {
  const l = takeoff(), g = l.roofing;
  return {
    roof: `${ROOF.width / 12} x ${ROOF.length / 12} ft house, hip roof at ${ROOF.pitch}:12, ${ROOF.overhang} in overhang`,
    squares: Math.round(g.squares * 100) / 100,
    rows: [
      ["Shingles", `${g.shingleBundles} bundles`],
      ["Hip and ridge cap", `${g.ridgeBundles} bundles`],
      ["Starter strip", `${g.starterBundles} bundles`],
      ["Underlayment", `${g.underlaymentRolls} rolls`],
      [`Ice and water shield, ${ROOF.roofing.iceShield} in inside the wall`, `${g.iceShieldRolls} rolls (${g.iceShieldCourses} courses)`],
      ["Drip edge", `${g.dripEdgePieces} pieces of 10 ft`],
      ["Roofing nails", `${g.nailBoxes} boxes`],
    ],
    edges: { eaveFeet: Math.round(g.eaveFeet), hipAndRidgeFeet: Math.round(g.ridgeFeet), hipFeet: Math.round(g.hipFeet) },
  };
}

/** The material table's rows, exactly as the page prints them. */
export function materialRows() {
  return materialList().rows.map(([item, qty]) => `<tr><td>${item}</td><td class="n">${qty}</td></tr>`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  console.log(`RoofSnap prices as listed on ${READ_ON} (${SOURCE})`);
  for (const r of reportRows()) console.log(r);
  console.log(`monthly subscription for a year, one user: ${money(subscriptionYear())}`);
  for (const r of yearRows()) console.log(r);
  const m = materialList();
  console.log(`${m.roof}: ${m.squares} squares`, m.edges);
  for (const r of materialRows()) console.log(r);
}
