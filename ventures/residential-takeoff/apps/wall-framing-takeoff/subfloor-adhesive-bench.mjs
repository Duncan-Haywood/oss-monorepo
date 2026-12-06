// @ts-check
// How many tubes of subfloor adhesive does a floor take? The floor engine's count (floor.mjs:
// one round bead down every joist piece and rim board the sheets sit on, doubled joists glued
// once, a tube holding oz x 1.8047 cubic inches, 10% waste, tubes rounded up) on the eight
// generated floors subfloor-sheets.html counts, at 16 and 24 in on centre, for 28 oz and 10 oz
// tubes and a 3/8 in and 1/4 in bead.
//
// Every figure is geometry from typed defaults, not a maker's coverage claim: a real bead is not
// a perfect cylinder, and the label's coverage, tongue-and-groove seams and squeeze-out are the
// installer's.
//
//   node subfloor-adhesive-bench.mjs     # prints the tables quoted on how-many-tubes-of-subfloor-adhesive.html
import { layoutFloor } from "./floor.mjs";
import { samplePlan } from "./engine.mjs";
import { FLOORS, STAIR } from "./subfloor-bench.mjs";
import { pathToFileURL } from "node:url";

/** Cubic inches in one US fluid ounce, the figure floor.mjs uses. */
export const CUIN_PER_OZ = 1.8047;
/** Feet of round bead one tube lays, before waste. @param {number} oz @param {number} bead inches */
export const feetPerTube = (oz, bead) => (oz * CUIN_PER_OZ) / (Math.PI / 4 * bead * bead) / 12;

/**
 * One floor's adhesive, counted by the engine.
 * @param {number} wFt @param {number} dFt
 * @param {{ spacing?: number, oz?: number, bead?: number, stair?: boolean }} [o]
 */
export function glueFloor(wFt, dFt, o = {}) {
  const f = {
    id: "Floor", width: wFt * 12, depth: dFt * 12, joist: "2x10", spacing: o.spacing ?? 16, rim: true, beam: dFt * 6,
    adhesive: true, ...(o.oz != null ? { adhesiveTubeOz: o.oz } : {}), ...(o.bead != null ? { adhesiveBead: o.bead } : {}),
    ...(o.stair ? { openings: [STAIR] } : {}),
  };
  const l = /** @type {any} */ (layoutFloor(f, samplePlan()));
  if (!l.ok) throw new Error(l.errors.join("; "));
  return { wFt, dFt, feet: l.adhesive.feet, tubes: l.adhesive.tubes, sheets: l.sheets.count, area: wFt * dFt };
}

/** Every floor at 16 and 24 in on centre, 28 and 10 oz tubes, 3/8 and 1/4 in beads. */
export function cases() {
  return FLOORS.map(([w, d]) => {
    const a = glueFloor(w, d), b = glueFloor(w, d, { spacing: 24 });
    return {
      wFt: w, dFt: d, area: a.area, sheets: a.sheets, feet16: a.feet, feet24: b.feet,
      t28: a.tubes, t10: glueFloor(w, d, { oz: 10 }).tubes, t28quarter: glueFloor(w, d, { bead: 0.25 }).tubes,
      t28at24: b.tubes, t10at24: glueFloor(w, d, { spacing: 24, oz: 10 }).tubes,
      t28stair: glueFloor(w, d, { stair: true }).tubes,
    };
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  for (const [oz, bead] of [[28, 0.375], [10, 0.375], [28, 0.25], [10, 0.25]]) console.log(`${oz} oz, ${bead} in bead: ${feetPerTube(oz, bead).toFixed(1)} ft per tube, ${(feetPerTube(oz, bead) / 1.1).toFixed(1)} ft with 10% waste`);
  for (const c of cases()) console.log(`${c.wFt}x${c.dFt}: ${c.area} sq ft, ${c.sheets} sheets; bead ${c.feet16.toFixed(0)} ft at 16, ${c.feet24.toFixed(0)} ft at 24; 28oz ${c.t28} (24oc ${c.t28at24}, 1/4 bead ${c.t28quarter}, stair ${c.t28stair}); 10oz ${c.t10} (24oc ${c.t10at24}); sheets per 28oz tube ${(c.sheets / c.t28).toFixed(1)}`);
}
