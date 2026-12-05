// @ts-check
// How many sheets of plywood or OSB does a floor take? The floor engine's course-by-course count
// (floor.mjs: 4x8 sheets across the joists, every end joint on a joist centre, alternate courses
// started half a sheet in so the joints stagger, a last course narrower than 4 ft ripped, strips
// and offcuts pooled by the cutting-stock solver) against the rules people use: floor area / 32,
// and floor area / 32 plus 10%.
//
// The floors are generated rectangles, not real plans: eight footprints, joists running the
// short way (the depth) with a beam at mid-depth, 2x10 at 16 in on centre with a rim board front
// and back. Depths are chosen so the courses come out whole (24, 28, 32 ft) or leave a last
// course of 12, 24 or 36 in. Each floor is counted plain and with a 42 x 120 in stairwell cut
// out of the front span. 24 in on centre gives the same counts, since both spacings put a joist
// under every 4 ft sheet edge.
//
// The "with 1/8 in kerf" column is the count the engine gave before 2026-11-30, when it charged
// the subfloor the lumber's saw kerf (see the comment above `sheet` in floor.mjs).
//
//   node subfloor-bench.mjs     # prints the table quoted on subfloor-sheets.html
import { layoutFloor } from "./floor.mjs";
import { samplePlan } from "./engine.mjs";
import { pathToFileURL } from "node:url";

/** Floors in feet, as width (along the rim) x depth (along the joists). */
export const FLOORS = /** @type {const} */ ([[34, 25], [40, 24], [44, 26], [48, 28], [50, 25], [52, 30], [54, 27], [60, 32]]);
/** A 42 x 120 in stairwell 8 ft from the left edge and 18 in from the front, in the front span. */
export const STAIR = { x: 96, y: 18, width: 42, depth: 120 };

/** n sheets of 32 sq ft for an area, times a pad, rounded up. @param {number} sqft @param {number} [pad] */
export const ruleSheets = (sqft, pad = 1) => Math.ceil((sqft / 32) * pad - 1e-9);

/**
 * One floor, counted.
 * @param {number} wFt @param {number} dFt @param {{stair?: boolean, spacing?: number, kerf?: number}} [o]
 */
export function countFloor(wFt, dFt, o = {}) {
  const f = {
    id: "Floor", width: wFt * 12, depth: dFt * 12, joist: "2x10", spacing: o.spacing ?? 16, rim: true, beam: dFt * 6,
    ...(o.stair ? { openings: [STAIR] } : {}), ...(o.kerf != null ? { sheet: { kerf: o.kerf } } : {}),
  };
  const l = /** @type {any} */ (layoutFloor(f, samplePlan()));
  if (!l.ok) throw new Error(l.errors.join("; "));
  const area = l.sheets.area;
  const last = (dFt * 12) % 48;
  return {
    wFt, dFt, stair: !!o.stair, courses: l.courses.length, last, area,
    counted: l.sheets.count, bare: ruleSheets(area), padded: ruleSheets(area, 1.1), waste: l.sheets.waste,
    ripped: l.sheets.rows.filter((r) => r.width < 48).reduce((n, r) => n + r.count, 0),
    ripPieces: l.sheets.rows.filter((r) => r.width < 48).reduce((n, r) => n + r.pieces, 0),
  };
}

/** Every floor, plain and with the stairwell, with the old kerf count beside it. */
export function cases() {
  return FLOORS.flatMap(([w, d]) => [false, true].map((stair) => ({
    ...countFloor(w, d, { stair }),
    kerfCount: countFloor(w, d, { stair, kerf: 0.125 }).counted,
    at24: countFloor(w, d, { stair, spacing: 24 }).counted,
  })));
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  for (const c of cases()) console.log(`${c.wFt}x${c.dFt}${c.stair ? " stair" : ""}: ${c.courses} courses, last ${c.last || 48} in, ${c.area.toFixed(1)} sq ft; counted ${c.counted} (at 24 in ${c.at24}), area/32 ${c.bare}, +10% ${c.padded}, with 1/8 kerf ${c.kerfCount}, ripped ${c.ripped} sheets for ${c.ripPieces} pieces, waste ${(c.waste * 100).toFixed(1)}%`);
}
