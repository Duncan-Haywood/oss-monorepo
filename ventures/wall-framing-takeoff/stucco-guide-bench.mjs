// @ts-check
// Re-runs the worked house in the stucco takeoff guide
// (docs/posts/2026-11-29-stucco-takeoff-lath-plaster-bags-weep-screed-casing-bead-and-control-joints.md).
// `node stucco-guide-bench.mjs` prints every figure the guide quotes; stucco-guide-bench.test.mjs pins them, so a
// change to stucco.mjs or siding.mjs that moves a number fails a test. The paid copy
// (ventures/residential-takeoff/apps/wall-framing-takeoff/) is run by the same test and must agree.
//
// The house is the tool's own example plan (samplePlan(): 28 x 40 ft, 8 ft walls, 8 exterior openings, interior
// walls not sheathed). Coat thicknesses, rebound, bag yield, laps and panel limits are the engine's typed defaults,
// not a code value or a plaster maker's figure; nothing is priced.
import { pathToFileURL } from "node:url";

/** @param {any} base */
export function cases(base) {
  const st = (/** @type {any} */ o) => ({ d: o, plan: base });
  const gable = { ...base, walls: base.walls.map((/** @type {any} */ w) => (w.id === "Right" || w.id === "Left" ? { ...w, gable: { pitch: 4 } } : w)) };
  const noOpenings = { ...base, walls: base.walls.map((/** @type {any} */ w) => (w.sheathed === false ? w : { ...w, openings: [] })) };
  return {
    base: st({}),
    gross: { d: {}, plan: noOpenings },
    noRebound: st({ rebound: 0 }),
    oneCoat: st({ scratch: 0.25, brown: 0, finish: 0.25 }),
    threeQuarter: st({ scratch: 0.375, brown: 0.25, finish: 0.125 }),
    oneLayer: st({ barrierLayers: 1 }),
    studs24: st({ studSpacing: 24 }),
    nineFoot: st({ height: 108 }),
    runOnly: st({ maxPanelSqFt: 1000 }),
    panelOnly: st({ maxRunFt: 60 }),
    gables: { d: {}, plan: gable },
    stock12: st({ trimStock: 144 }),
  };
}

/** @param {{ samplePlan: Function }} engine @param {{ layoutStucco: Function, screedRuns: Function }} stucco */
export function runWith(engine, stucco) {
  const base = engine.samplePlan();
  /** @type {Record<string, any>} */
  const out = {};
  const r1 = (/** @type {number} */ x) => Math.round(x * 10) / 10;
  for (const [k, c] of Object.entries(cases(base))) {
    const s = stucco.layoutStucco(c.d, c.plan);
    if (!s.ok) { out[k] = { errors: s.errors }; continue; }
    out[k] = {
      height: s.height, netSqFt: r1(s.netSqFt), openingSqFt: r1(s.openingSqFt),
      barrierRolls: s.barrier.rolls, barrierSqFt: Math.round(s.barrier.sqFt),
      lathSqFt: Math.round(s.lath.sqFt), lathSheets: s.lath.sheets, fasteners: s.lath.fasteners, fastenerBoxes: s.lath.fastenerBoxes,
      thickness: s.plaster.thickness, volumeCuFt: r1(s.plaster.volumeCuFt), bags: s.plaster.bags, totalLb: s.plaster.totalLb,
      screedFt: r1(s.trim.screed.feet), screedPieces: s.trim.screed.pieces,
      casingFt: r1(s.trim.casing.feet), casingPieces: s.trim.casing.pieces,
      cornerFt: r1(s.trim.corner.feet), cornerPieces: s.trim.corner.pieces,
      joints: s.trim.joints.count, jointPieces: s.trim.joints.pieces,
    };
  }
  // The screed runs on the front wall (entry door) and the back wall (patio door).
  out.frontRuns = stucco.screedRuns(base.walls.find((/** @type {any} */ w) => w.id === "Front"));
  out.backRuns = stucco.screedRuns(base.walls.find((/** @type {any} */ w) => w.id === "Back"));
  // The rule of thumb: perimeter x height, openings left in, divided by a bag's coverage at the full thickness with
  // nothing lost: (area x 7/8 in / 12) / 0.6 cu ft.
  const perimeter = base.walls.filter((/** @type {any} */ w) => w.sheathed !== false).reduce((t, /** @type {any} */ w) => t + w.length, 0) / 12;
  const area = perimeter * 8;
  out.rule = { perimeter, area, bags: Math.ceil((area * 0.875) / 12 / 0.6), sqFtPerBag: r1(0.6 / (0.875 / 12)) };
  return out;
}

export async function run(dir = ".") {
  const imp = (/** @type {string} */ f) => import(new URL(`${dir}/${f}`, import.meta.url).href);
  return runWith(await imp("engine.mjs"), await imp("stucco.mjs"));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(await run(), null, 1));
