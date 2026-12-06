// @ts-check
// Re-runs the worked re-siding estimate in the siding estimate guide
// (how-to-estimate-a-siding-job.html). `node siding-estimate-guide-bench.mjs` prints every
// figure the page quotes; siding-estimate-guide-bench.test.mjs pins them, so a change to
// siding.mjs or siding-bench.mjs that moves a number fails a test.
//
// The house: a 28 x 40 ft one-storey house with 8 ft walls and a 6:12 gable on both end walls,
// 2 doors and 4 windows: one of the 20 test houses of siding-bench.mjs, so the layout count
// on the page is the one how-much-siding.html reports for the same house. The siding: 12 ft lap
// boards at a 7 in exposure (an 8-1/4 in fibre-cement plank), every butt joint on a stud at
// 16 in centres (siding.mjs `joints: "studs"`), 5% on top of the laid-out count for breakage
// and mistakes (an example allowance, not a measured rate). The accessories are siding.mjs's own
// counts at its default coverage: starter, corner boards, window and door trim, head flashing,
// sill and jamb tape, nails, caulk and house wrap.
// EVERY PRICE, LABOR RATE AND MARKUP BELOW IS AN EXAMPLE INPUT chosen for round arithmetic, not a
// market price, a quote or a survey figure. The tool ships no prices; the page says so beside
// every table.
import { pathToFileURL } from "node:url";
import { layoutSiding } from "./siding.mjs";
import { housePlan, count, boardSqFt } from "./siding-bench.mjs";

export const HOUSE = /** @type {const} */ ({ width: 28, length: 40, pitch: 6 });
export const SIDING = {
  stock: 144, exposure: 7, waste: 0.05, joints: /** @type {"studs"} */ ("studs"), studSpacing: 16,
  starter: true, openingTrim: true, headFlashing: true, openingTape: true, nails: true, caulk: true,
};

/** Example unit prices (dollars), labor rates (dollars a square of wall or an opening) and markups (fractions). */
export const PRICES = {
  board: 16, starterBoard: 16, cornerBoard: 30, trimBoard: 20, wrapRoll: 180, flashingPiece: 8, tapeRoll: 30, nailBox: 45, caulkTube: 9,
  tearOffSquare: 60, installSquare: 250, openingLabor: 75,
  tax: 0.08, overhead: 0.1, profit: 0.1,
};
export const ALLOWANCES = { "Dumpster and haul-off": 450, "Permit (example)": 150 };
/** Rotten sheathing carried in the bid as a count at a unit price, the rest billed per sheet if found. */
export const SHEATHING_SHEETS = 4;
export const SHEATHING = { sheet: 25, labor: 30 };

const r2 = (/** @type {number} */ x) => Math.round(x * 100) / 100;

export function takeoff(opts = SIDING) {
  /** @type {any} */
  const s = layoutSiding(opts, housePlan(HOUSE.width, HOUSE.length, HOUSE.pitch));
  if (!s.ok) throw new Error(`siding does not lay out: ${s.errors?.[0]}`);
  return s;
}

/**
 * The estimate at a set of prices and a labor basis: "net" prices labor on the wall area less
 * openings (with a per-opening charge for the trim and flashing); "gross" on the whole wall,
 * openings not deducted, which is how many per-square rates are quoted.
 */
export function estimate(prices = PRICES, laborBasis = "net") {
  const s = takeoff();
  const netSquares = s.netSqFt / 100, grossSquares = (s.netSqFt + s.openingSqFt) / 100;
  const laborSquares = laborBasis === "gross" ? grossSquares : netSquares;
  const openings = s.trim.doors + s.trim.windows;
  const mat = [
    ["Siding boards, 12 ft", s.boards, "boards", prices.board],
    ["Starter strip", s.starter.boards, "12 ft boards", prices.starterBoard],
    ["Corner boards, 10 ft", s.cornerBoards, "boards", prices.cornerBoard],
    ["Window and door trim, 8 ft", s.trim.boards, "boards", prices.trimBoard],
    ["House wrap", s.wrapRolls, "rolls", prices.wrapRoll],
    ["Head flashing, 10 ft", s.flashing.pieces, "pieces", prices.flashingPiece],
    ["Sill and jamb tape", s.tape.rolls, "rolls", prices.tapeRoll],
    ["Siding nails", s.nails.boxes, "5 lb boxes", prices.nailBox],
    ["Caulk", s.caulk.tubes, "tubes", prices.caulkTube],
    ["Replacement sheathing (carried)", SHEATHING_SHEETS, "sheets", SHEATHING.sheet],
  ].map(([item, qty, unit, unitPrice]) => ({ item: String(item), qty: Number(qty), unit: String(unit), unitPrice: Number(unitPrice), amount: r2(Number(qty) * Number(unitPrice)) }));
  const lab = [
    ["Tear-off, old siding", r2(grossSquares), "squares", prices.tearOffSquare],
    ["Install siding, wrap and corners", r2(laborSquares), "squares", prices.installSquare],
    ["Trim and flash openings", openings, "openings", prices.openingLabor],
    ["Sheathing replaced", SHEATHING_SHEETS, "sheets", SHEATHING.labor],
  ].map(([item, qty, unit, unitPrice]) => ({ item: String(item), qty: Number(qty), unit: String(unit), unitPrice: Number(unitPrice), amount: r2(Number(qty) * Number(unitPrice)) }));
  const materials = r2(mat.reduce((t, x) => t + x.amount, 0));
  const tax = r2(materials * prices.tax);
  const labor = r2(lab.reduce((t, x) => t + x.amount, 0));
  const allowances = r2(Object.values(ALLOWANCES).reduce((t, x) => t + x, 0));
  const cost = r2(materials + tax + labor + allowances);
  const overhead = r2(cost * prices.overhead), profit = r2((cost + overhead) * prices.profit);
  const bid = r2(cost + overhead + profit);
  return {
    netSquares: r2(netSquares), grossSquares: r2(grossSquares), openings, mat, lab, materials, tax, labor, allowances, cost, overhead, profit, bid,
    marginPct: r2((100 * profit) / bid), markupPct: r2(100 * (bid / cost - 1)), ohpShareOfBid: r2((100 * (overhead + profit)) / bid),
    perSquare: r2(bid / netSquares), perGrossSquare: r2(bid / grossSquares), costPerSquare: r2(cost / netSquares),
    materialsShare: r2((100 * (materials + tax)) / cost), laborShare: r2((100 * labor) / cost),
  };
}

export function run() {
  const s = takeoff(), e = estimate();
  // The same house laid with butt joints anywhere (vinyl, or a maker that allows it), and with no waste added.
  const laidStuds = takeoff({ ...SIDING, waste: 0 }).boards, laidAnywhere = takeoff({ ...SIDING, joints: /** @type {any} */ ("anywhere"), waste: 0 }).boards;
  const c = count(HOUSE.width, HOUSE.length, HOUSE.pitch);
  const grossBasis = estimate(PRICES, "gross");
  const boardsUp = estimate({ ...PRICES, board: PRICES.board * 1.1 });
  const markupAsMargin = r2(e.cost * 1.2), trueTwentyPctMargin = r2(e.cost / 0.8);
  return {
    house: { netSqFt: s.netSqFt, openingSqFt: s.openingSqFt, grossSqFt: s.netSqFt + s.openingSqFt, doors: s.trim.doors, windows: s.trim.windows, courses: s.courses, runFeet: s.runFeet, perimeterFeet: s.starter.feet, boardSqFt },
    boards: {
      laidStuds, laidAnywhere, ordered: s.boards,
      ruleNet: c.ruleNet, ruleGross: c.ruleGross,
      overNetPct: r2((100 * (laidStuds * boardSqFt)) / s.netSqFt - 100),
    },
    quantities: {
      boards: s.boards, starterBoards: s.starter.boards, cornerBoards: s.cornerBoards, trimBoards: s.trim.boards, trimFeet: r2(s.trim.feet),
      wrapRolls: s.wrapRolls, wrapAreaRolls: s.wrapAreaRolls, wrapCourses: s.wrapLaid.courses,
      flashingPieces: s.flashing.pieces, tapeRolls: s.tape.rolls, tapeFeet: Math.round(s.tape.feet),
      nailCount: s.nails.count, nailBoxes: s.nails.boxes, caulkFeet: Math.round(s.caulk.feet), caulkTubes: s.caulk.tubes,
    },
    estimate: e,
    grossBasis: { labor: grossBasis.labor, bid: grossBasis.bid, diffBid: r2(grossBasis.bid - e.bid) },
    boardsUp10: { diffCost: r2(boardsUp.cost - e.cost), profitLeftIfFixed: r2(e.profit - (boardsUp.cost - e.cost)) },
    markupAsMargin, trueTwentyPctMargin,
    // With the bid fixed and overhead held in dollars: the rise that uses up the whole profit.
    boardRiseToZeroPct: r2((100 * e.profit) / (e.mat[0].amount * (1 + PRICES.tax))),
    materialsRiseToZeroPct: r2((100 * e.profit) / (e.materials + e.tax)),
    laborOverrunToZeroPct: r2((100 * e.profit) / e.labor),
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(run(), null, 1));
