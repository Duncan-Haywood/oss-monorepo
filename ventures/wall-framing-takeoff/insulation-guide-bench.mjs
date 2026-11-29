// Re-runs the worked house in the insulation takeoff guide
// (docs/posts/2026-11-29-insulation-takeoff-...). `node insulation-guide-bench.mjs` prints every figure the
// guide quotes; insulation-guide-bench.test.mjs pins them, so a change to insulation.mjs that moves a number
// fails a test. Every bag coverage, R-value and R per inch below is a figure typed for the example, not a
// product's label: type your own.
import { samplePlan, takeoff } from "./engine.mjs";
import { layoutInsulation } from "./insulation.mjs";
import { pathToFileURL } from "node:url";

/** The sample 40 x 28 ft ranch (four exterior walls, four partitions), with a 2x10 floor and a 6/12 roof on 24 in trusses. */
export function house(stud = "2x4") {
  const p = /** @type {any} */ (samplePlan());
  p.walls = p.walls.map((/** @type {any} */ w) => (w.sheathed === false ? w : { ...w, stud }));
  p.floor = { id: "Main floor", width: 40 * 12, depth: 28 * 12, joist: "2x10", spacing: 16, rim: true };
  p.roof = { width: 28 * 12, length: 40 * 12, pitch: 6, spacing: 24 };
  return p;
}

/** The rule of thumb: (perimeter x wall height - openings) / bag coverage, plus 10%. */
export function rule(p, bag = 88) {
  let sq = 0;
  for (const w of p.walls) if (w.sheathed !== false) {
    sq += (w.length * 97.125) / 144; // 92-5/8 in precut stud + three 1-1/2 in plates
    for (const o of w.openings || []) sq -= (o.width * o.height) / 144;
  }
  return { sqFt: sq, bags: Math.ceil((sq / bag) * 1.1 - 1e-9) };
}

const ATTIC = { rValue: 49, rPerInch: 2.5, bagCuFt: 20 };
export const CASES = {
  walls: [house(), {}],
  wallsOldDefault: [house(), { partitions: true }],
  r: [house(), { assembly: true }],
  r2x6: [house("2x6"), { assembly: true }],
  rContinuous: [house(), { assembly: { continuousR: 5 } }],
  rim: [house(), { rim: true }],
  attic: [house(), { attic: ATTIC }],
  atticHeel: [house(), { attic: { ...ATTIC, heel: 4.5, baffles: true } }],
  atticEnergyHeel: [house(), { attic: { ...ATTIC, heel: 20 } }],
  heat: [house(), { attic: ATTIC, assembly: { windowU: 0.3, doorU: 0.4, ceilingFromAttic: true, designDeltaF: 60 } }],
};

const r1 = (/** @type {number} */ x) => Math.round(x * 10) / 10;
export function run() {
  /** @type {Record<string, any>} */
  const out = { rule: rule(house()) };
  out.rule.sqFt = Math.round(out.rule.sqFt);
  for (const [k, [p, d]] of Object.entries(CASES)) {
    const t = takeoff(p);
    const l = /** @type {any} */ (layoutInsulation(d, p, t));
    if (!l.ok) { out[k] = { errors: l.errors }; continue; }
    const o = /** @type {Record<string, any>} */ ({ cavitySqFt: Math.round(l.cavitySqFt), bags: l.bags, framingSharePct: r1(100 * l.framingShare), openingSqFt: Math.round(l.openingSqFt) });
    if (l.partitions) o.partitions = { sqFt: Math.round(l.partitions.cavitySqFt), bags: l.partitions.bags };
    if (l.assembly) o.assembly = { effectiveR: r1(l.assembly.effectiveR), atAssumed: r1(l.assembly.effectiveRAtAssumed), clearWallR: r1(l.assembly.clearWallR), framingPct: r1(100 * l.assembly.sizes[0].framingFraction), opaqueSqFt: Math.round(l.assembly.opaqueSqFt), ua: r1(l.assembly.heat.ua) };
    if (l.assembly?.heat.designBtuh != null) { const h = l.assembly.heat; o.heat = { opaqueUA: r1(h.opaqueUA), windowSqFt: Math.round(h.windowSqFt), windowUA: r1(h.windowUA), doorSqFt: Math.round(h.doorSqFt), doorUA: r1(h.doorUA), ceilingR: r1(h.ceilingR), ceilingUA: r1(h.ceilingUA), ua: r1(h.ua), designBtuh: Math.round(h.designBtuh) }; }
    if (l.rim) o.rim = { sqFt: Math.round(l.rim.sqFt), bags: l.rim.bags };
    if (l.attic) {
      const a = l.attic;
      o.attic = { sqFt: Math.round(a.sqFt), depthIn: r1(a.depthIn), cuFt: Math.round(a.cuFt), bags: a.bags };
      if (a.eave) o.attic.eave = { runIn: r1(a.eave.runIn), bandSqFt: Math.round(a.eave.bandSqFt), lostCuFt: Math.round(a.eave.lostCuFt) };
      if (a.baffles) o.attic.baffles = { count: a.baffles.count, bays: a.baffles.bays };
    }
    out[k] = o;
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(run(), null, 1));
