// @ts-check
// Re-runs the worked roofs in the roof framing takeoff guide
// (docs/posts/2026-11-29-roof-framing-takeoff-rafters-hips-valleys-ceiling-joists-and-trusses.md).
// `node roof-framing-guide-bench.mjs` prints every figure the guide quotes; roof-framing-guide-bench.test.mjs
// pins them, so a change to roof.mjs that moves a number fails a test. The paid copy
// (ventures/residential-takeoff/apps/wall-framing-takeoff/) is run by the same test and must agree.
//
// The house is the tool's own example roof (sampleRoof(): 28 x 40 ft, 4:12, 2x8 rafters at 16 in, 2x10
// ridge, 2x6 ceiling joists, collar ties). Board lengths and the $1-a-foot price are typed figures, not a
// yard's list; nothing here is a span table, a code value or a truss maker's design.
import { pathToFileURL } from "node:url";

/**
 * The yard's list: 2x4 to 2x12 in 8 to 16 ft at $1 a foot, with longer boards (to 24 ft) only in the sizes named
 * in `longer` ({size: longest feet}), as a yard that special-orders long rafter stock would quote it.
 * @param {Record<string, number>} [longer]
 */
export function stock(longer = {}) {
  const out = [];
  for (const size of ["2x4", "2x6", "2x8", "2x10", "2x12"]) for (let f = 8; f <= (longer[size] ?? 16); f += 2) out.push({ size, length: f * 12, price: f });
  return out;
}

/** The rules of thumb a roofer uses without a layout. @param {{width: number, length: number, pitch: number, overhang?: number, spacing?: number}} r */
export function rule(r) {
  const spacing = r.spacing ?? 16, overhang = r.overhang ?? 12;
  const pairs = Math.ceil(r.length / spacing) + 1;
  const k = Math.sqrt(1 + (r.pitch / 12) ** 2);
  return { rafters: 2 * pairs, rafterLength: (r.width / 2 + overhang) * k, slopeFactor: k };
}

/** @param {any} base */
export function cases(base) {
  return {
    gable: { r: base },
    at24: { r: { ...base, spacing: 24 } },
    pitch6: { r: { ...base, pitch: 6 } },
    pitch6long: { r: { ...base, pitch: 6 }, longer: { "2x8": 18, "2x10": 18 } },
    pitch8: { r: { ...base, pitch: 8 }, longer: { "2x8": 18, "2x10": 20 } },
    pitch8x10: { r: { ...base, pitch: 8, rafter: "2x10" }, longer: { "2x10": 20 } },
    pitch12: { r: { ...base, pitch: 12, rafter: "2x10" }, longer: { "2x10": 24 } },
    pitch12x12: { r: { ...base, pitch: 12, rafter: "2x12", ridge: "2x12" }, longer: { "2x12": 24 } },
    trusses: { r: { ...base, trusses: { spacing: 24 } } },
    hip16: { r: { ...base, shape: "hip", hip: "2x10" } },
    hip: { r: { ...base, shape: "hip", hip: "2x10" }, longer: { "2x10": 22 } },
    wing: { r: { ...base, wing: { width: 240, projection: 192, valley: "2x10" } } },
  };
}

/**
 * Every case laid out, cut and bought.
 * @param {{ layoutRoof: Function, roofCuts: Function, sampleRoof: Function }} roof
 * @param {{ optimizeStock: Function, samplePlan: Function }} engine
 */
export function runWith(roof, engine) {
  /** @type {Record<string, any>} */
  const out = {};
  for (const [k, c] of Object.entries(cases(roof.sampleRoof()))) {
    const r = c.r, plan = { ...engine.samplePlan(), stock: stock(/** @type {any} */ (c).longer) };
    const l = roof.layoutRoof(r, plan);
    if (!l.ok) { out[k] = { errors: l.errors }; continue; }
    const cuts = roof.roofCuts(l);
    /** @type {Record<string, number>} */
    const pieces = {};
    for (const c of cuts) pieces[c.kind] = (pieces[c.kind] || 0) + c.qty;
    /** @type {Record<string, Record<string, number>>} */
    const boards = {};
    let total = 0, feet = 0;
    for (const size of [...new Set(cuts.map((/** @type {any} */ c) => c.size))]) {
      const res = engine.optimizeStock(cuts.filter((/** @type {any} */ c) => c.size === size).map((/** @type {any} */ c) => ({ length: c.length, qty: c.qty, ref: c.kind })), plan.stock.filter((s) => s.size === size), 0.125);
      boards[size] = {};
      for (const b of res.bars) { boards[size][b.length / 12] = (boards[size][b.length / 12] || 0) + 1; total++; feet += b.length / 12; }
    }
    out[k] = {
      rise: l.rise, slope: Math.round(l.slope * 16) / 16, rafterLength: l.rafterLength, hipLength: l.hipLength ?? null,
      rafters: l.rafters?.length ?? 0, jacks: l.jacks?.length ?? 0, hips: l.hips?.length ?? 0, ridges: l.ridges.map((/** @type {any} */ x) => x.length),
      ceilingJoists: l.ceilingJoists.length, collarTies: l.collarTies.length, collarLength: l.collarTies[0]?.length ?? null,
      trusses: l.trusses ? l.trusses.count : null,
      birdsmouth: l.birdsmouth ? { plumb: +l.birdsmouth.plumb.toFixed(3), notch: +l.birdsmouth.notch.toFixed(3), fraction: +l.birdsmouth.fraction.toFixed(3), maxBearing: +l.birdsmouth.maxBearing.toFixed(2), ok: l.birdsmouth.ok } : null,
      wing: l.wing ? { rafters: l.wingRafters.length, jacks: l.wingJacks.length, valleys: l.valleys.map((/** @type {any} */ v) => v.length), ridges: l.wingRidges.map((/** @type {any} */ x) => x.length), ceilingJoists: l.wingCeilingJoists.length, collarTies: l.wingCollarTies.length } : null,
      pieces, boards, totalBoards: total, boardFeet: feet,
      cuts: cuts.map((/** @type {any} */ c) => `${c.qty} x ${c.size} ${c.length} ${c.kind}`),
      rule: rule(r), notes: l.notes,
    };
  }
  return out;
}

export async function run(dir = ".") {
  const roof = await import(new URL(`${dir}/roof.mjs`, import.meta.url).href);
  const engine = await import(new URL(`${dir}/engine.mjs`, import.meta.url).href);
  return runWith(roof, engine);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(await run(), null, 1));
