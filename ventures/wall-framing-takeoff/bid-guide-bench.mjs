// @ts-check
// Re-runs the worked bid in the framing bid guide (how-to-bid-a-framing-job.html and
// docs/posts/2026-11-29-how-to-bid-a-framing-job-...). `node bid-guide-bench.mjs` prints every
// figure the page quotes; bid-guide-bench.test.mjs pins them, so a change to budget.mjs,
// sensitivity.mjs or the layout engine that moves a number fails a test.
//
// The house is the same one the framing takeoff guide works (Open House Plans 1, CC0, generated):
// its walls from takeoff-example.mjs, plus a 34 x 26 ft 2x10 floor platform from floor.mjs.
// EVERY PRICE AND RATE BELOW IS AN EXAMPLE INPUT chosen for round arithmetic, not a market price,
// a quote or a survey figure. The tool ships no prices; the page says so beside every table.
import { pathToFileURL } from "node:url";
import { takeoff } from "./engine.mjs";
import { layoutFloor, floorCuts } from "./floor.mjs";
import { budget } from "./budget.mjs";
import { sensitivity } from "./sensitivity.mjs";
import { examplePlan } from "./takeoff-example.mjs";

/** Example dollars per lineal foot by size; a precut stud is priced each. */
export const PER_FOOT = { "2x4": 0.8, "2x4 PT": 1.1, "2x6": 1.2, "2x6 PT": 1.6, "2x8": 1.5, "2x10": 1.9, "2x12": 2.4 };
export const PRECUT_STUD = 6;

/** The example yard: 8-16 ft boards at PER_FOOT, precut studs at PRECUT_STUD. */
export function stock(studLength = 92.625) {
  const out = [];
  for (const [size, pf] of Object.entries(PER_FOOT)) for (const f of [8, 10, 12, 14, 16]) out.push({ size, length: f * 12, price: Math.round(pf * f * 100) / 100 });
  for (const size of ["2x4", "2x6"]) out.push({ size, length: studLength, price: PRECUT_STUD, label: "precut stud" });
  return out;
}

/** Example unit prices, labor rates and markups (fractions). */
export const PRICES = {
  floorSheet: 32, floorAdhesiveTube: 6, floorFastenerBox: 45,
  laborWallFoot: 9, laborFloorSqFt: 2.25, laborOpening: 40,
  tax: 0.08, contingency: 0.05, overhead: 0.1, profit: 0.1,
};
export const ALLOWANCES = { "Lumber delivery": 150, "Dumpster": 450 };

export const FLOOR = { id: "Main floor", width: 34 * 12, depth: 26 * 12, joist: "2x10", spacing: 16, rim: true, beam: 13 * 12, blockingRows: 1, adhesive: true, subfloorFasteners: true, fastenerEdgeSpacing: 6, fastenerFieldSpacing: 12 };

/** The house at a stud and joist spacing, taken off and budgeted with the example prices. */
export function bidAt(spacing = 16, prices = PRICES) {
  const plan = { ...examplePlan(spacing), stock: stock() };
  const floor = layoutFloor({ ...FLOOR, spacing }, plan);
  if (!floor.ok) throw new Error(`floor does not lay out: ${floor.errors?.[0]}`);
  /** @type {any} */
  const r = takeoff(plan, floorCuts(floor));
  if (!r.ok) throw new Error(`house does not lay out: ${r.errors?.[0]}`);
  r.floor = floor;
  return { r, b: budget(r, prices, ALLOWANCES) };
}

export function run() {
  const { r, b } = bidAt(16);
  const s = sensitivity(b, 10);
  const at24 = bidAt(24).b;
  // What the same job bid with markup mistaken for margin: 20% "margin" priced as cost x 1.2.
  const markupAsMargin = { bid: Math.round(b.total * 1.2 * 100) / 100 };
  const trueTwentyPctMargin = Math.round((b.total / 0.8) * 100) / 100;
  const typo = budget(r, { ...PRICES, laborWallFt: 9, laborWallFoot: undefined }, ALLOWANCES);
  return {
    wallFeet: b.wallFeet, floorSqFt: b.floorSqFt, boards: r.summary.boards, openings: b.lines.find((l) => l.item === "Door and window setting")?.qty ?? 0,
    lines: b.lines.map((l) => ({ section: l.section, item: l.item, qty: l.qty, unit: l.unit, unitPrice: l.unitPrice, amount: l.amount })),
    sections: b.sections, materials: b.materials, tax: b.tax, contingency: b.contingency, labor: b.labor, allowances: b.allowances, total: b.total,
    overhead: b.overhead, profit: b.profit, bid: b.bid, marginPct: b.marginPct, markupPct: Math.round(10000 * (b.bid / b.total - 1)) / 100, ohpShareOfBid: Math.round(10000 * (b.overhead + b.profit) / b.bid) / 100,
    perFloorSqFt: b.perFloorSqFt, perWallFoot: b.perWallFoot, bidPerFloorSqFt: b.bidPerFloorSqFt, bidPerWallFoot: b.bidPerWallFoot, laborPct: b.laborPct,
    sensitivity: s.rows.map((x) => ({ section: x.section, bidUp: x.bidUp, bidUpPct: x.bidUpPct, profitAbsorbsPct: x.profitAbsorbsPct })), allUp: s.allUp,
    at24: { total: at24.total, bid: at24.bid, bidPerFloorSqFt: at24.bidPerFloorSqFt, diffTotal: Math.round((at24.total - b.total) * 100) / 100, diffBid: Math.round((at24.bid - b.bid) * 100) / 100 },
    markupAsMargin, trueTwentyPctMargin, typo: { ignored: typo.ignoredPrices, unpriced: typo.unpriced, bid: typo.bid },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(run(), null, 1));
