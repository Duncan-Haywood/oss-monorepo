// @ts-check
// Re-runs the worked roof replacement estimate in the roofing estimate guide
// (how-to-estimate-a-roofing-job.html). `node roof-estimate-guide-bench.mjs` prints every
// figure the page quotes; roof-estimate-guide-bench.test.mjs pins them, so a change to roof.mjs
// or shingle-bench.mjs that moves a number fails a test.
//
// The roof: a 28 x 40 ft house, hip roof at 6:12, 12 in overhang all round, ice and water
// shield 24 in inside the wall: one of the 16 test roofs of shingle-bench.mjs, so the shingle
// layout count on the page is the same one that page reports. The quantities come from
// layoutRoof (roof.mjs) at its default coverage rates with 15% waste for a hip.
// EVERY PRICE, LABOR RATE AND MARKUP BELOW IS AN EXAMPLE INPUT chosen for round arithmetic, not a
// market price, a quote or a survey figure. The tool ships no prices; the page says so beside
// every table.
import { pathToFileURL } from "node:url";
import { layoutRoof } from "./roof.mjs";
import { samplePlan } from "./engine.mjs";
import { count } from "./shingle-bench.mjs";

export const ROOF = {
  id: "Main roof", shape: /** @type {"hip"} */ ("hip"), width: 28 * 12, length: 40 * 12, pitch: 6, overhang: 12, gableOverhang: 12,
  rafter: "2x8", spacing: 16, ridge: "2x10", hip: "2x10",
  roofing: { waste: 1.15, iceShield: 24, capNailsPerFoot: 4, starterNailsPerFoot: 4 },
};

/** Example unit prices (dollars), labor rates (dollars a square) and markups (fractions). */
export const PRICES = {
  shingleBundle: 40, capBundle: 60, starterBundle: 50, underlaymentRoll: 100, iceShieldRoll: 90,
  dripEdgePiece: 10, nailBox: 70, deckSheet: 25,
  tearOffSquare: 50, installSquare: 90, deckSheetLabor: 20,
  tax: 0.08, overhead: 0.1, profit: 0.1,
};
export const ALLOWANCES = { "Dumpster and haul-off": 500, "Permit (example)": 150 };
/** Rotten decking carried in the bid as a count at a unit price, the rest billed per sheet if found. */
export const DECK_SHEETS = 5;

const r2 = (/** @type {number} */ x) => Math.round(x * 100) / 100;

export function takeoff() {
  const plan = samplePlan();
  plan.stock = /** @type {any} */ ([...plan.stock, ...["2x8", "2x10", "2x12"].flatMap((size) => [18, 20, 22, 24].map((f) => ({ size, length: f * 12 })))]);
  /** @type {any} */
  const l = layoutRoof(ROOF, plan);
  if (!l.ok) throw new Error(`roof does not lay out: ${l.errors?.[0]}`);
  return l;
}

/** The estimate at a set of prices and a labor basis ("roof": measured squares; "ordered": squares of shingles bought). */
export function estimate(prices = PRICES, laborBasis = "roof") {
  const l = takeoff(), g = l.roofing;
  const squares = g.squares, orderedSquares = g.shingleBundles / 3, laborSquares = laborBasis === "ordered" ? orderedSquares : squares;
  const mat = [
    ["Shingles", g.shingleBundles, "bundles", prices.shingleBundle],
    ["Hip and ridge cap", g.ridgeBundles, "bundles", prices.capBundle],
    ["Starter strip", g.starterBundles, "bundles", prices.starterBundle],
    ["Underlayment", g.underlaymentRolls, "rolls", prices.underlaymentRoll],
    ["Ice and water shield", g.iceShieldRolls, "rolls", prices.iceShieldRoll],
    ["Drip edge", g.dripEdgePieces, "10 ft pieces", prices.dripEdgePiece],
    ["Roofing nails", g.nailBoxes, "boxes", prices.nailBox],
    ["Replacement decking", DECK_SHEETS, "sheets", prices.deckSheet],
  ].map(([item, qty, unit, unitPrice]) => ({ item: String(item), qty: Number(qty), unit: String(unit), unitPrice: Number(unitPrice), amount: r2(Number(qty) * Number(unitPrice)) }));
  const lab = [
    ["Tear-off, one layer", r2(laborSquares), "squares", prices.tearOffSquare],
    ["Install", r2(laborSquares), "squares", prices.installSquare],
    ["Decking replaced", DECK_SHEETS, "sheets", prices.deckSheetLabor],
  ].map(([item, qty, unit, unitPrice]) => ({ item: String(item), qty: Number(qty), unit: String(unit), unitPrice: Number(unitPrice), amount: r2(Number(qty) * Number(unitPrice)) }));
  const materials = r2(mat.reduce((t, x) => t + x.amount, 0));
  const tax = r2(materials * prices.tax);
  const labor = r2(lab.reduce((t, x) => t + x.amount, 0));
  const allowances = r2(Object.values(ALLOWANCES).reduce((t, x) => t + x, 0));
  const cost = r2(materials + tax + labor + allowances);
  const overhead = r2(cost * prices.overhead), profit = r2((cost + overhead) * prices.profit);
  const bid = r2(cost + overhead + profit);
  return {
    squares: r2(squares), orderedSquares: r2(orderedSquares), mat, lab, materials, tax, labor, allowances, cost, overhead, profit, bid,
    marginPct: r2((100 * profit) / bid), markupPct: r2(100 * (bid / cost - 1)), ohpShareOfBid: r2((100 * (overhead + profit)) / bid),
    perSquare: r2(bid / squares), costPerSquare: r2(cost / squares), materialsShare: r2((100 * (materials + tax)) / cost), laborShare: r2((100 * labor) / cost),
  };
}

export function run() {
  const l = takeoff(), g = l.roofing, e = estimate();
  const laid = count(28, 40, 6, "hip", false), reused = count(28, 40, 6, "hip", true);
  const orderedBasis = estimate(PRICES, "ordered");
  const shinglesUp = estimate({ ...PRICES, shingleBundle: PRICES.shingleBundle * 1.1 });
  // A 20% "margin" priced as cost x 1.2 is a 16.67% margin; a true 20% margin is cost / 0.8.
  const markupAsMargin = r2(e.cost * 1.2), trueTwentyPctMargin = r2(e.cost / 0.8);
  return {
    roof: { squares: e.squares, surfaceSqFt: Math.round(g.squares * 100), eaveFeet: g.eaveFeet, ridgeFeet: g.ridgeFeet, hipFeet: g.hipFeet, sheets: l.sheets.count, iceShieldCourses: g.iceShieldCourses, iceShieldLaid: Math.round(g.iceShieldLaid) },
    quantities: { shingleBundles: g.shingleBundles, ridgeBundles: g.ridgeBundles, starterBundles: g.starterBundles, underlaymentRolls: g.underlaymentRolls, iceShieldRolls: g.iceShieldRolls, dripEdgePieces: g.dripEdgePieces, nailBoxes: g.nailBoxes, nailLb: g.nailLb },
    layout: { thrownBundles: laid.bundles, reusedBundles: reused.bundles, reuseSaves: r2((g.shingleBundles - reused.bundles) * PRICES.shingleBundle) },
    estimate: e,
    orderedBasis: { laborSquares: orderedBasis.orderedSquares, labor: orderedBasis.labor, bid: orderedBasis.bid, diffBid: r2(orderedBasis.bid - e.bid) },
    shinglesUp10: { bid: shinglesUp.bid, diffCost: r2(shinglesUp.cost - e.cost), profitLeftIfFixed: r2(e.profit - (shinglesUp.cost - e.cost)) },
    markupAsMargin, trueTwentyPctMargin,
    // With the bid fixed and overhead held in dollars: the rise that uses up the whole profit.
    shingleRiseToZeroPct: r2((100 * e.profit) / (e.mat[0].amount * (1 + PRICES.tax))),
    materialsRiseToZeroPct: r2((100 * e.profit) / (e.materials + e.tax)),
    laborOverrunToZeroPct: r2((100 * e.profit) / e.labor),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(run(), null, 1));
