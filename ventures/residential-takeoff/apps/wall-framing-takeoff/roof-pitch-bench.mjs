// @ts-check
// The roof pitch multiplier chart quoted on roof-pitch-multiplier.html, and a worked
// house (28 x 40 ft, 12 in overhang) priced in squares at nine pitches, gable and hip.
//
//   pitch multiplier   sqrt(1 + (rise/12)^2): roof surface per sq ft of plan, and rafter
//                      length per foot of run (roof.mjs's slopeFactor)
//   hip/valley factor  sqrt(rise^2 + 288) / 12: hip or valley length per foot of the
//                      common rafter's run, the framing square's "length hip or valley per foot run"
//   angle              atan(rise/12), degrees
//
// roof-pitch-bench.test.mjs checks every figure against roof.mjs's layoutRoof (squares,
// rafter slope length and hip feet), so the page cannot drift from the takeoff.
//
//   node roof-pitch-bench.mjs     # prints the tables
import { pathToFileURL } from "node:url";
import { slopeFactor } from "./roof.mjs";

export const CHART_PITCHES = /** @type {const} */ ([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 16, 18]);
export const WORKED = /** @type {const} */ ({ width: 28, length: 40, overhang: 1 }); // feet
export const WORKED_PITCHES = /** @type {const} */ ([3, 4, 5, 6, 7, 8, 9, 10, 12]);

/** @param {number} rise inches per 12 in of run */
export const hipFactor = (rise) => Math.sqrt(rise * rise + 288) / 12;
/** @param {number} rise */
export const angle = (rise) => (Math.atan(rise / 12) * 180) / Math.PI;

export function chart() {
  return CHART_PITCHES.map((rise) => ({ rise, angle: angle(rise), multiplier: slopeFactor(rise), hip: hipFactor(rise) }));
}

/** roof.mjs's default gable order: squares x 3 bundles x 1.10, rounded up. @param {number} squares */
export const gableBundles = (squares) => Math.ceil(squares * 3 * 1.1 - 1e-9);

/** Squares for the worked house at each pitch: with the overhang, and with it forgotten. */
export function worked(w = WORKED) {
  const plan = (w.width + 2 * w.overhang) * (w.length + 2 * w.overhang);
  const walls = w.width * w.length;
  const run = w.width / 2 + w.overhang;
  return WORKED_PITCHES.map((rise) => {
    const k = slopeFactor(rise);
    return {
      rise,
      plan,
      squares: (plan * k) / 100,
      wallsOnly: (walls * k) / 100,
      rafterFt: run * k,
      hipFt: run * hipFactor(rise),
      bundles: gableBundles((plan * k) / 100),
      wallsOnlyBundles: gableBundles((walls * k) / 100),
    };
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  console.log("pitch  angle  multiplier  hip/valley");
  for (const r of chart()) console.log(`${r.rise}:12`.padEnd(7), r.angle.toFixed(1).padStart(5), r.multiplier.toFixed(3).padStart(10), r.hip.toFixed(3).padStart(10));
  console.log("\npitch  squares  walls-only  rafter ft  hip ft  bundles  walls-only bundles");
  for (const r of worked()) console.log(`${r.rise}:12`.padEnd(7), r.squares.toFixed(2).padStart(7), r.wallsOnly.toFixed(2).padStart(10), r.rafterFt.toFixed(2).padStart(9), r.hipFt.toFixed(2).padStart(7), String(r.bundles).padStart(8), String(r.wallsOnlyBundles).padStart(8));
}
