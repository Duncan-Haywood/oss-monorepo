// @ts-check
// How many pieces of step flashing does a wall take? One piece per shingle course the wall
// crosses (stepflash.mjs), counted on three kinds of wall and checked against three shortcuts
// people order by:
//   plan     the wall's length read off the plan (horizontal), divided by the exposure
//   slope    the wall's length along the slope, divided by the exposure, rounded up once over
//            the whole job (no extra piece for a partial course or the starter)
//   5 in     the slope length divided by a 5 in exposure, when the shingle is laid at 5-5/8 in
//
// The walls (all inputs, invented, not any real house):
//   sidewall   a lower roof's rake against a taller wall, from the eave edge up: plan runs of
//              6, 8, 10 and 12 ft at 4, 6, 8, 10 and 12 in 12; one wall; starts on a course
//              line, with a piece over the starter course
//   dormer     a gable dormer's two cheek walls (dormer.mjs geometry): the cheek runs back
//              eaveHeight x 12 / mainPitch in plan from the front wall; front walls 4, 5 and
//              6 ft from bottom plate to eave on 6, 8, 10 and 12 in 12 main roofs; the courses
//              can fall anywhere on the cheeks, so the range is shown and the larger is ordered
//   chimney    a chimney's two sides, 24, 32 and 48 in deep in plan, on 4 to 12 in 12; the
//              same range
// The shingle: a 5-5/8 in exposure (a common laminated shingle, shingle-bench.mjs); a typed
// figure, check your wrapper.
//
//   node step-flashing-bench.mjs     # prints the tables quoted on how-much-step-flashing.html
import { pathToFileURL } from "node:url";
import { slopeFactor, stepFlashing } from "./stepflash.mjs";

export const EXPOSURE = 5.625;
export const SIDEWALL_RUNS = /** @type {const} */ ([6, 8, 10, 12]); // ft in plan
export const PITCHES = /** @type {const} */ ([4, 6, 8, 10, 12]);
export const DORMER_HEIGHTS = /** @type {const} */ ([48, 60, 72]); // in, front wall bottom plate to eave
export const DORMER_PITCHES = /** @type {const} */ ([6, 8, 10, 12]);
export const CHIMNEY_DEPTHS = /** @type {const} */ ([24, 32, 48]); // in, in plan

const EPS = 1e-9;

/** The three shortcuts for walls of `count` equal runs. @param {number} plan in @param {number} pitch @param {number} count */
export function shortcuts(plan, pitch, count) {
  const slope = plan * slopeFactor(pitch);
  return {
    byPlan: Math.ceil((plan * count) / EXPOSURE - EPS),
    bySlope: Math.ceil((slope * count) / EXPOSURE - EPS),
    byFive: Math.ceil((slope * count) / 5 - EPS),
  };
}

export function sidewalls() {
  const rows = [];
  for (const pitch of PITCHES) for (const ft of SIDEWALL_RUNS) {
    const s = stepFlashing({ plan: ft * 12, pitch, exposure: EXPOSURE, fromEave: true });
    rows.push({ ft, pitch, slopeFt: s.slope / 12, laid: s.pieces, ...shortcuts(ft * 12, pitch, 1) });
  }
  return rows;
}

export function dormers() {
  const rows = [];
  for (const mainPitch of DORMER_PITCHES) for (const H of DORMER_HEIGHTS) {
    const plan = (H * 12) / mainPitch;
    const s = stepFlashing({ plan, pitch: mainPitch, exposure: EXPOSURE });
    rows.push({ H, mainPitch, plan, slopeIn: s.slope, min: 2 * s.min, laid: 2 * s.max, ...shortcuts(plan, mainPitch, 2) });
  }
  return rows;
}

export function chimneys() {
  const rows = [];
  for (const pitch of PITCHES) for (const depth of CHIMNEY_DEPTHS) {
    const s = stepFlashing({ plan: depth, pitch, exposure: EXPOSURE });
    rows.push({ depth, pitch, slopeIn: s.slope, min: 2 * s.min, laid: 2 * s.max, ...shortcuts(depth, pitch, 2) });
  }
  return rows;
}

/** min, max of a list of differences and how many are short (< 0). @param {number[]} d */
export const spread = (d) => ({ min: Math.min(...d), max: Math.max(...d), short: d.filter((x) => x < 0).length, n: d.length });

export function summary() {
  const groups = { sidewall: sidewalls(), dormer: dormers(), chimney: chimneys() };
  /** @type {Record<string, Record<string, ReturnType<typeof spread>>>} */
  const out = {};
  for (const [name, rows] of Object.entries(groups)) {
    out[name] = {};
    for (const key of /** @type {const} */ (["byPlan", "bySlope", "byFive"])) out[name][key] = spread(rows.map((r) => r[key] - r.laid));
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log("SIDEWALL plan ft | pitch | slope ft | laid | plan/exp | slope/exp | slope/5");
  for (const r of sidewalls()) console.log(`${r.ft} | ${r.pitch}:12 | ${r.slopeFt.toFixed(2)} | ${r.laid} | ${r.byPlan} | ${r.bySlope} | ${r.byFive}`);
  console.log("DORMER (2 cheeks) eave ht | main pitch | cheek plan in | cheek slope in | min-max | plan/exp | slope/exp | slope/5");
  for (const r of dormers()) console.log(`${r.H} | ${r.mainPitch}:12 | ${r.plan.toFixed(1)} | ${r.slopeIn.toFixed(1)} | ${r.min}-${r.laid} | ${r.byPlan} | ${r.bySlope} | ${r.byFive}`);
  console.log("CHIMNEY (2 sides) depth | pitch | slope in | min-max | plan/exp | slope/exp | slope/5");
  for (const r of chimneys()) console.log(`${r.depth} | ${r.pitch}:12 | ${r.slopeIn.toFixed(1)} | ${r.min}-${r.laid} | ${r.byPlan} | ${r.bySlope} | ${r.byFive}`);
  console.log(JSON.stringify(summary(), null, 1));
}
