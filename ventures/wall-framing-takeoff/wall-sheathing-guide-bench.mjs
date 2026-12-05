// @ts-check
// Re-runs the worked walls in the wall sheathing and bracing takeoff guide
// (docs/posts/2026-11-29-wall-sheathing-takeoff-osb-sheets-nails-rim-lap-and-wall-bracing.md).
// `node wall-sheathing-guide-bench.mjs` prints every figure the guide quotes; wall-sheathing-guide-bench.test.mjs
// pins them, so a change to sheathing.mjs, fasteners.mjs or braces.mjs that moves a number fails a test. The
// paid copy (ventures/residential-takeoff/apps/wall-framing-takeoff/) is run by the same test and must agree.
//
// The house is the tool's own example plan (samplePlan(): 28 x 40 ft, 8 ft walls, 2x4 at 16 in, 8 exterior
// openings, interior walls not sheathed). Sheet prices default to $1 a square foot; nothing here is a
// shear-wall schedule, a braced-wall-line design or a code value.
import { pathToFileURL } from "node:url";

/** The rule of thumb: perimeter times wall height over 32 sq ft a sheet, openings not taken off. @param {any} plan */
export function rule(plan, heightFt = 8) {
  const perimeter = plan.walls.filter((/** @type {any} */ w) => w.sheathed !== false).reduce((t, /** @type {any} */ w) => t + w.length, 0) / 12;
  return { perimeter, sheets: Math.ceil((perimeter * heightFt) / 32) };
}

/** @param {any} base */
export function cases(base) {
  const sh = (/** @type {any} */ o) => ({ ...base, sheathing: { ...(base.sheathing || {}), ...o } });
  const only = (/** @type {number} */ len) => [{ label: `4x${len / 12}`, width: 48, length: len, price: (48 * len) / 144 }];
  return {
    base: { plan: base },
    only4x8: { plan: sh({ sheets: only(96) }) },
    only4x8low: { plan: sh({ sheets: only(96), coverHeight: 96 }) },
    rimLap: { plan: sh({ rimLap: 12 }) },
    overhang: { plan: sh({ overhang: true }) },
    at24: { plan: { ...base, studSpacing: 24 } },
    at19: { plan: { ...base, studSpacing: 19.2 } },
    horizontal: { plan: sh({ orientation: "horizontal" }) },
    nine: { plan: { ...base, studLength: 104.625, stock: [...base.stock, { size: "2x4", length: 104.625, price: 8.72, label: "precut stud" }] } },
  };
}

/**
 * @param {{ takeoff: Function, samplePlan: Function }} engine
 * @param {{ sheathe: Function }} sheathing
 * @param {{ layoutFasteners: Function }} fasteners
 * @param {{ braceReport: Function }} braces
 */
export function runWith(engine, sheathing, fasteners, braces) {
  const base = engine.samplePlan();
  /** @type {Record<string, any>} */
  const out = {};
  for (const [k, c] of Object.entries(cases(base))) {
    const r = engine.takeoff(c.plan);
    if (!r.ok) { out[k] = { errors: r.errors }; continue; }
    const s = sheathing.sheathe(c.plan, r);
    if (!s.ok) { out[k] = { errors: s.errors }; continue; }
    const f = fasteners.layoutFasteners({ sheathing: true }, c.plan, { ...r, sheathing: s });
    const nails = f.connections.find((/** @type {any} */ x) => x.name === "Sheathing nails")?.nails ?? 0;
    const widths = s.walls.flatMap((/** @type {any} */ w) => w.panels.map((/** @type {any} */ p) => p.width));
    out[k] = {
      panels: s.summary.panels, sheets: s.summary.sheets, orders: s.orders.map((/** @type {any} */ o) => `${o.qty} x ${o.label}`),
      cost: s.summary.cost, bound: Math.round(s.summary.bound * 100) / 100, naive: s.summary.naiveCost ?? null,
      bought: Math.round(s.summary.areaBought), covered: Math.round(s.summary.areaCovered), cutOut: Math.round(s.summary.areaCutOut ?? 0),
      waste: Math.round(s.summary.waste * 1000) / 1000,
      narrow: widths.filter((w) => w < 48 - 1e-6).length, narrowest: Math.min(...widths),
      nailers: (s.nailerLumber?.cuts || []).reduce((t, /** @type {any} */ x) => t + x.qty, 0),
      jointBlocks: s.walls.reduce((t, /** @type {any} */ w) => t + (w.jointBlocks?.length || 0), 0),
      overhangs: s.walls.map((/** @type {any} */ w) => w.overhang),
      checks: s.walls.flatMap((/** @type {any} */ w) => w.check),
      sheathingNails: nails, notes: s.notes,
    };
  }
  const ext = base.walls.filter((/** @type {any} */ w) => w.sheathed !== false).map((/** @type {any} */ w) => w.length);
  const height = base.studLength + 3 * 1.5;
  out.braces = braces.braceReport({ walls: ext, height });
  out.braces60 = braces.braceReport({ walls: ext, height, angle: 60 });
  out.rule = rule(base);
  out.wallHeight = height;
  return out;
}

export async function run(dir = ".") {
  const imp = (/** @type {string} */ f) => import(new URL(`${dir}/${f}`, import.meta.url).href);
  return runWith(await imp("engine.mjs"), await imp("sheathing.mjs"), await imp("fasteners.mjs"), await imp("braces.mjs"));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(await run(), null, 1));
