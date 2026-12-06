// @ts-check
// How many roof vents does a house need? ventilation.mjs (the code the attic ventilation
// calculator and the takeoff run) sizes the vents on eight invented roofs: gable and hip roofs
// on four footprints (36 x 24, 40 x 28, 48 x 32 and 60 x 36 ft, length x width), 6:12,
// 16 in eave overhangs, 12 in rake overhangs on the gables. Every figure is an input:
//
//   rule       IRC R806.2 as ventilation.mjs reads it: net free area (NFA) of 1/150 of the
//              attic floor, or 1/300 with 40% to 50% of it high (a ridge vent) and the rest
//              low (the 1/300 option also stands with a Class I or II vapor retarder on the
//              warm side of the ceiling, which these roofs are not given)
//   ridge vent 18 sq in of NFA per foot, 4 ft pieces, stopped 12 in short of each end of the
//              ridge (ventilation.mjs's placeholders, in the usual range, not one maker's)
//   soffit     16 in rectangular soffit vents of 56 sq in NFA each (placeholder, same)
//   box vent   50 sq in NFA each (a placeholder, ventilation.mjs's default): the high half at
//              1/300 or 1/150 in box vents instead of ridge, counted by ventilation.mjs's
//              `boxVents` option since 2026-12-03 (bench arithmetic before; same figures)
//
// Set against two habits:
//   full ridge   ridge vent the whole ridge, the usual install: how much NFA it puts high
//                against what the rule asks, and how many soffit vents it takes to keep the
//                high share at or under 50%
//   roof area    the rule applied to the roof's sloped area (overhangs in, as a shingle count
//                measures it) instead of the attic floor, at 4:12 to 12:12 on one house
//
// Not here: gable-end vents, power and turbine vents, baffles' count (ventilation.mjs lists one
// per rafter bay), cathedral or unvented (spray foam) roofs, and what a vent maker's label says.
//
//   node roof-vents-bench.mjs     # prints the tables quoted on how-many-roof-vents.html
import { pathToFileURL } from "node:url";
import { layoutRoof } from "./roof.mjs";
import { layoutVentilation } from "./ventilation.mjs";
import { samplePlan } from "./engine.mjs";

/** Footprints, ft, length x width (the gable end is the width). */
export const HOUSES = /** @type {const} */ ([[36, 24], [40, 28], [48, 32], [60, 36]]);
export const SHAPES = /** @type {const} */ (["gable", "hip"]);
export const PITCH = 6, OVERHANG = 16, RAKE = 12;
export const RIDGE_NFA = 18, SOFFIT_NFA = 56, BOX_NFA = 50, RIDGE_GAP = 12;
export const AREA_PITCHES = /** @type {const} */ ([4, 6, 8, 10, 12]);

const EPS = 1e-9;
const up = (/** @type {number} */ n) => Math.ceil(n - EPS);

function stockPlan() {
  const plan = samplePlan();
  // long boards, so no rafter or hip on the big houses is refused for its length
  for (const size of ["2x8", "2x10", "2x12"]) for (const length of [288, 336, 384]) plan.stock.push({ size, length, price: 0 });
  return plan;
}

/** @param {"gable" | "hip"} shape @param {number} L ft @param {number} W ft @param {number} [pitch] */
export function roofOf(shape, L, W, pitch = PITCH) {
  const roof = layoutRoof({ id: "Roof", shape, width: W * 12, length: L * 12, pitch, overhang: OVERHANG, gableOverhang: RAKE, rafter: "2x8", spacing: 16, ridge: "2x10", hip: "2x10" }, stockPlan());
  if (!roof.ok) throw new Error(`${shape} ${L} x ${W}: ${(roof.errors || []).join("; ")}`);
  return /** @type {any} */ (roof);
}

/** @param {any} roof @param {150 | 300} ratio @param {boolean} [box] box vents high in place of the ridge vent */
function vents(roof, ratio, box = false) {
  const v = /** @type {any} */ (layoutVentilation({ ratio, ridgeNfaPerFt: RIDGE_NFA, soffitUnitNfa: SOFFIT_NFA, ridgeEndGap: RIDGE_GAP, ...(box ? { boxVents: true, boxVentNfa: BOX_NFA } : {}) }, roof));
  if (!v.ok) throw new Error(v.errors[0]);
  return v;
}

/** One roof at both ratios, and the full-ridge and box-vent alternatives. @param {"gable" | "hip"} shape @param {number} L @param {number} W */
export function house(shape, L, W) {
  const roof = roofOf(shape, L, W);
  const a = vents(roof, 150), b = vents(roof, 300);
  // Ridge vent the whole ridge (less the end gaps): its NFA, and the soffit vents that keep it at or under half.
  const fullSqIn = a.ridgeVentFeet * RIDGE_NFA;
  const fullSoffit = (/** @type {number} */ required) => up(Math.max(required - fullSqIn, fullSqIn) / SOFFIT_NFA);
  return {
    shape, L, W, atticSqFt: a.atticSqFt, eaveFeet: roof.roofing.eaveFeet,
    req150: a.requiredSqIn, req300: b.requiredSqIn, ridgeAvail: a.ridgeVentFeet,
    ridge150: a.ridgePieces, soffit150: a.soffitUnits, high150: a.upperShare,
    ridge300: b.ridgePieces, soffit300: b.soffitUnits, high300: b.upperShare, ok300: b.upperShare >= 0.4 - EPS,
    box150: vents(roof, 150, true).boxVents, box300: vents(roof, 300, true).boxVents,
    fullPieces: up((a.ridgeVentFeet * 12) / 48), fullSqIn, fullOver150: fullSqIn / (a.requiredSqIn / 2), fullOver300: fullSqIn / (b.requiredSqIn / 2),
    fullSoffit150: fullSoffit(a.requiredSqIn), fullSoffit300: fullSoffit(b.requiredSqIn),
    fits150: a.soffitFits, maxSoffit: a.maxSoffitUnits,
  };
}

export function rows() {
  const out = [];
  for (const shape of SHAPES) for (const [L, W] of HOUSES) out.push(house(shape, L, W));
  return out;
}

/** The rule on the sloped roof area instead of the attic floor, 40 x 28 gable, by pitch. */
export function areaRows(L = 40, W = 28) {
  return AREA_PITCHES.map((pitch) => {
    const roof = roofOf("gable", L, W, pitch);
    const roofSqFt = roof.roofing.squares * 100, floor = L * W;
    return { pitch, floor, roofSqFt, over: roofSqFt / floor - 1, soffitFloor: vents(roof, 150).soffitUnits, soffitRoof: up(((roofSqFt / 150) * 144) / 2 / SOFFIT_NFA) };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pct = (/** @type {number} */ x) => `${Math.round(x * 100)}%`;
  console.log("roof | attic sq ft | NFA 1/150 | NFA 1/300 | ridge ft avail | 1/150: ridge pcs + soffit (high) | 1/300: ridge pcs + soffit (high, ok) | box vents 1/150 / 1/300 | full ridge sq in (x half at 1/150, 1/300) | soffit with full ridge 1/150 / 1/300 | soffit room");
  for (const r of rows()) console.log(`${r.shape} ${r.L} x ${r.W} | ${r.atticSqFt} | ${r.req150.toFixed(0)} | ${r.req300.toFixed(0)} | ${r.ridgeAvail.toFixed(0)} | ${r.ridge150} + ${r.soffit150} (${pct(r.high150)}) | ${r.ridge300} + ${r.soffit300} (${pct(r.high300)}, ${r.ok300 ? "ok" : "under 40%"}) | ${r.box150} / ${r.box300} | ${r.fullSqIn.toFixed(0)} (${r.fullOver150.toFixed(2)}, ${r.fullOver300.toFixed(2)}) | ${r.fullSoffit150} / ${r.fullSoffit300} | ${r.maxSoffit}`);
  console.log("\npitch | attic floor | roof area (overhangs in) | over | soffit vents on floor / on roof area (1/150)");
  for (const r of areaRows()) console.log(`${r.pitch}:12 | ${r.floor} | ${r.roofSqFt.toFixed(0)} | ${pct(r.over)} | ${r.soffitFloor} / ${r.soffitRoof}`);
}
