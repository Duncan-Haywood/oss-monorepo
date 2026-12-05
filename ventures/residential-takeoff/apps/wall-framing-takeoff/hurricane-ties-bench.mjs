// @ts-check
// How many hurricane ties (rafter-to-plate or truss-to-plate ties) does a roof take? The takeoff's
// fastener count (fasteners.mjs, rafterTies: one tie at the eave bearing of every common and jack
// rafter, two per truss) on the roof calculator's own layouts (roof.mjs), against the rules people
// count them with.
//
// Three measurements, on generated roofs, not real plans:
//  1. Four houses as gable roofs on 16 in rafters, gable roofs on 24 in trusses and hip roofs on
//     16 in rafters, at 6:12: the ties counted, set beside 2 x (length / spacing + 1) and the
//     building's perimeter / spacing.
//  2. Every hip footprint 20 to 28 ft wide and up to 50 ft long, in 6 in steps: how far perimeter /
//     16 in lands from the laid-out count.
//  3. The same roofs at 4:12 and 10:12: the count does not move with pitch.
//
//   node hurricane-ties-bench.mjs     # prints the figures quoted on how-many-hurricane-ties.html
import { layoutRoof, sampleRoof } from "./roof.mjs";
import { layoutFasteners } from "./fasteners.mjs";
import { benchPlan } from "./how-many-rafters-bench.mjs";
export { benchPlan };
import { pathToFileURL } from "node:url";

/** Houses, width x length in feet (the same as the rafter and sheathing pages). */
export const HOUSES = /** @type {const} */ ([[24, 36], [28, 40], [32, 48], [36, 60]]);
export const PITCH = 6;

/**
 * A roof as the calculator takes it: "gable", "truss" (gable on 24 in trusses) or "hip".
 * @param {number} wIn @param {number} lIn @param {"gable" | "truss" | "hip"} kind @param {number} pitch
 */
export function roofOf(wIn, lIn, kind, pitch = PITCH) {
  return {
    ...sampleRoof(), width: wIn, length: lIn, pitch, rafter: "2x8", ridge: "2x10", spacing: 16, ceilingJoist: undefined, collarTies: false,
    shape: kind === "hip" ? "hip" : "gable", ...(kind === "truss" ? { trusses: { spacing: 24 } } : {}),
  };
}

/**
 * Ties the takeoff counts for one roof (rafterTies on, one per bearing), or null when the roof does not lay out
 * on the listed boards (a hip longer than 24 ft).
 * @param {number} wIn @param {number} lIn @param {"gable" | "truss" | "hip"} kind
 */
export function ties(wIn, lIn, kind, pitch = PITCH, plan = benchPlan()) {
  const roof = /** @type {any} */ (layoutRoof(roofOf(wIn, lIn, kind, pitch), plan));
  if (!roof.ok) return null;
  const t = /** @type {any} */ (layoutFasteners({ rafterTies: true }, plan, /** @type {any} */ ({ walls: [], roof }))).rafterTies;
  return { count: t.count, rafters: (roof.rafters?.length || 0), jacks: (roof.jacks?.length || 0), hips: (roof.hips?.length || 0), trusses: t.trusses };
}

/** 2 x (length / spacing rounded up + 1): a pair of heels (or a truss's two ends) at every layout mark. @param {number} lIn @param {number} spacing */
export const pairRule = (lIn, spacing) => 2 * (Math.ceil(lIn / spacing - 1e-9) + 1);
/** The building's perimeter / spacing, rounded up. @param {number} wIn @param {number} lIn @param {number} spacing */
export const perimeterRule = (wIn, lIn, spacing) => Math.ceil((2 * (wIn + lIn)) / spacing - 1e-9);

/** One house, all three roofs. @param {number} wFt @param {number} lFt */
export function house(wFt, lFt, plan = benchPlan()) {
  const w = wFt * 12, l = lFt * 12;
  return {
    wFt, lFt,
    gable: ties(w, l, "gable", PITCH, plan), truss: ties(w, l, "truss", PITCH, plan), hip: ties(w, l, "hip", PITCH, plan),
    pair16: pairRule(l, 16), pair24: pairRule(l, 24), perim16: perimeterRule(w, l, 16), perim24: perimeterRule(w, l, 24),
  };
}

export function houses(plan = benchPlan()) {
  return HOUSES.map(([w, l]) => house(w, l, plan));
}

/** Every hip footprint 20..28 ft wide, width..50 ft long, 6 in steps: perimeter / 16 less the laid-out count. */
export function hipSweep(plan = benchPlan()) {
  /** @type {Record<string, number>} */
  const diffs = {};
  let n = 0, within3 = 0;
  for (let w = 240; w <= 336; w += 6) for (let l = w; l <= 600; l += 6) {
    const t = ties(w, l, "hip", PITCH, plan);
    if (!t) continue;
    n++;
    const d = perimeterRule(w, l, 16) - t.count;
    diffs[d] = (diffs[d] || 0) + 1;
    if (Math.abs(d) <= 3) within3++;
  }
  const ks = Object.keys(diffs).map(Number);
  return { n, min: Math.min(...ks), max: Math.max(...ks), within3, diffs };
}

/** The same houses at 4:12 and 10:12: true when every count equals the 6:12 one (or the roof does not lay out). */
export function pitchFree(plan = benchPlan()) {
  for (const [wFt, lFt] of HOUSES) for (const kind of /** @type {const} */ (["gable", "truss", "hip"])) {
    const base = ties(wFt * 12, lFt * 12, kind, PITCH, plan);
    for (const p of [4, 10]) {
      const t = ties(wFt * 12, lFt * 12, kind, p, plan);
      if (base && t && t.count !== base.count) return false;
    }
  }
  return true;
}

/** The table rows the page carries; the test checks the page holds each one. */
export function pageRows(plan = benchPlan()) {
  const cell = (/** @type {any} */ x) => `<td class="n">${x}</td>`;
  return houses(plan).map((h) => {
    const g = /** @type {any} */ (h.gable), t = /** @type {any} */ (h.truss), hp = h.hip;
    return `<tr><td>${h.wFt} x ${h.lFt} ft</td>${cell(g.count)}${cell(h.pair16)}${cell(t.count)}${cell(h.pair24)}${cell(hp ? hp.count : "over 24 ft hip")}${cell(h.perim16)}${cell(hp ? hp.hips : "-")}</tr>`;
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const plan = benchPlan();
  for (const h of houses(plan)) console.log(JSON.stringify(h));
  console.log(JSON.stringify(hipSweep(plan)));
  console.log("pitch-free", pitchFree(plan));
  for (const r of pageRows(plan)) console.log(r);
}
