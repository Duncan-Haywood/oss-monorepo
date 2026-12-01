// @ts-check
// How many floor joists does a floor take? The floor engine's layout (floor.mjs: a joist at each
// edge, the rest centred on multiples of the spacing from the left edge, a layout mark that falls
// within 3 in of the far edge joist's face dropped because that joist already carries the sheet
// edge there) against the rule people use: width in inches / spacing, rounded up, plus one.
//
// Two measurements, both on generated floors, not real plans:
//  1. Every width from 20 ft 0 in to 60 ft 0 in, an inch at a time, at 12, 16, 19.2 and 24 in on
//     centre: how often the rule gives the engine's number of joist lines.
//  2. The order, not the count: eight rectangles (the same footprints as subfloor-bench.mjs),
//     joists running the short way, 2x10 at 16 in on centre, a rim board front and back and a
//     beam at mid-depth, each counted plain, with a 42 x 120 in stairwell in the front span, and
//     with one wall running along the joists at mid-width (a doubled joist under it), plus the plain
//     floor at 24 in. Every piece goes through the cutting-stock solver against the sample plan's
//     2x10 lengths (8 to 16 ft) to give the boards bought, set beside the shortcut "joist lines
//     x 2 (the beam splits each line) plus the rim boards".
//
//   node floor-joist-bench.mjs     # prints the figures quoted on how-many-floor-joists.html
import { layoutFloor, floorCuts, joistCentres } from "./floor.mjs";
import { samplePlan, optimizeStock } from "./engine.mjs";
import { pathToFileURL } from "node:url";

/** Floors in feet, as width (along the rim) x depth (along the joists). */
export const FLOORS = /** @type {const} */ ([[34, 25], [40, 24], [44, 26], [48, 28], [50, 25], [52, 30], [54, 27], [60, 32]]);
/** A 42 x 120 in stairwell 8 ft from the left edge and 18 in from the front, in the front span. */
export const STAIR = { x: 96, y: 18, width: 42, depth: 120 };
export const SPACINGS = /** @type {const} */ ([12, 16, 19.2, 24]);

/** The rule: width / spacing, rounded up, plus one. @param {number} widthIn @param {number} spacing */
export const ruleJoists = (widthIn, spacing) => Math.ceil(widthIn / spacing - 1e-9) + 1;

/** Joist lines the engine lays out across a width. @param {number} widthIn @param {number} spacing */
export const engineJoists = (widthIn, spacing) => joistCentres(widthIn, spacing).length;

/** Every width 240..720 in at one spacing: how often the rule matches, and by how much it misses. @param {number} spacing */
export function sweep(spacing) {
  let match = 0, over = 0, under = 0;
  /** @type {number[]} */
  const overBy = [];
  /** @type {number[]} */
  const overAt = [];
  for (let w = 240; w <= 720; w++) {
    const d = ruleJoists(w, spacing) - engineJoists(w, spacing);
    if (d === 0) match++;
    else if (d > 0) { over++; overBy.push(d); overAt.push(w); } else under++;
  }
  // the overshoot past the last multiple of the spacing, on the widths where the rule is over
  const past = overAt.map((w) => Math.round((w - Math.floor(w / spacing - 1e-9) * spacing) * 100) / 100);
  return { spacing, widths: 481, match, over, under, maxOver: Math.max(0, ...overBy), past: [Math.min(...past), Math.max(...past)] };
}

/**
 * One floor, laid out and bought.
 * @param {number} wFt @param {number} dFt @param {{variant?: "plain"|"stair"|"wall", spacing?: number}} [o]
 */
export function countFloor(wFt, dFt, o = {}) {
  const variant = o.variant ?? "plain", spacing = o.spacing ?? 16;
  const f = {
    id: "Floor", width: wFt * 12, depth: dFt * 12, joist: "2x10", spacing, rim: true, beam: dFt * 6,
    ...(variant === "stair" ? { openings: [STAIR] } : {}), ...(variant === "wall" ? { doubleUnder: [wFt * 6] } : {}),
  };
  const plan = samplePlan();
  const l = /** @type {any} */ (layoutFloor(f, plan));
  if (!l.ok) throw new Error(l.errors.join("; "));
  const cuts = floorCuts(l);
  /** @type {Record<string, number>} */
  const kinds = {};
  for (const c of cuts) kinds[c.kind] = (kinds[c.kind] || 0) + c.qty;
  const stock = plan.stock.filter((s) => s.size === "2x10");
  const res = optimizeStock(cuts.map((c) => ({ length: c.length, qty: c.qty })), stock, plan.kerf);
  const lines = l.centres.length;
  const rims = kinds["rim board"] || 0;
  return {
    wFt, dFt, variant, spacing, lines, rule: ruleJoists(wFt * 12, spacing),
    joistPieces: kinds["floor joist"] || 0, tails: kinds["tail joist"] || 0, trimmers: kinds["trimmer joist"] || 0,
    headers: kinds["floor header"] || 0, doubled: kinds["doubled floor joist"] || 0, rims,
    hangers: l.hangers.count, boards: res.bars.length, shortcut: lines * 2 + rims,
    feet: Math.round(cuts.reduce((t, c) => t + c.length * c.qty, 0) / 12),
  };
}

/** Every floor in every variant, plus the plain floor at 24 in. */
export function cases() {
  return FLOORS.flatMap(([w, d]) => [
    countFloor(w, d), countFloor(w, d, { variant: "stair" }), countFloor(w, d, { variant: "wall" }), countFloor(w, d, { spacing: 24 }),
  ]);
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  for (const s of SPACINGS) console.log(JSON.stringify(sweep(s)));
  for (const c of cases()) console.log(`${c.wFt}x${c.dFt} ${c.variant} @${c.spacing}: lines ${c.lines} (rule ${c.rule}); joists ${c.joistPieces}, tails ${c.tails}, trimmers ${c.trimmers}, headers ${c.headers}, doubled ${c.doubled}, rims ${c.rims}; hangers ${c.hangers}; boards ${c.boards} (shortcut ${c.shortcut}); ${c.feet} lf`);
}
