// @ts-check
// Re-runs the worked house in the advanced framing takeoff guide
// (docs/posts/2026-11-29-advanced-framing-takeoff-24-inch-studs-two-stud-corners-ladder-tees-single-top-plate.md).
// `node advanced-framing-guide-bench.mjs` prints every figure the guide quotes; advanced-framing-guide-bench.test.mjs
// pins them, so a change to the engine, the nail count or the insulation layout that moves a number fails a test.
// The paid copy (ventures/residential-takeoff/apps/wall-framing-takeoff/) is run by the same test and must agree.
//
// The house is the tool's own example (samplePlan(): 8 walls, 211.5 ft of wall, 2x4 at 16 in, 92-5/8 in precut
// studs, its own priced stock). Nail counts per connection and the insulation layer R-values are the tools'
// typed defaults, not a code table; whether a wall may use any of these details is a code and engineer's call.
import { pathToFileURL } from "node:url";

/** @param {string} [dir] the folder holding the engine (default: this one) */
export async function load(dir = ".") {
  const base = new URL(dir.endsWith("/") ? dir : dir + "/", import.meta.url);
  const engine = await import(new URL("engine.mjs", base).href);
  const fasteners = await import(new URL("fasteners.mjs", base).href);
  const insulation = await import(new URL("insulation.mjs", base).href);
  return { ...engine, ...fasteners, ...insulation };
}

const ALL = { twoStudCorners: true, ladderTees: true, singleTopPlate: true };

/** The cases the guide works, as changes to the example plan. */
export const CASES = {
  standard: {},
  at24: { studSpacing: 24 },
  corners: { advanced: { twoStudCorners: true } },
  tees: { advanced: { ladderTees: true } },
  cornersTees: { advanced: { twoStudCorners: true, ladderTees: true } },
  single: { advanced: { singleTopPlate: true } },
  // the same ceiling height with one top plate: the stud grows by the missing 1-1/2 in (94-1/8 in, cut from an 8 footer)
  singleSameHeight: { advanced: { singleTopPlate: true }, studLength: 94.125 },
  all16: { advanced: ALL },
  all24: { studSpacing: 24, advanced: ALL },
  all24SameHeight: { studSpacing: 24, advanced: ALL, studLength: 94.125 },
};

/** Members by kind, ladder blocks and plate ties counted apart. @param {any} r takeoff result */
function members(r) {
  /** @type {Record<string, number>} */
  const kinds = {};
  let ties = 0;
  for (const w of r.walls) {
    for (const m of w.members) kinds[m.kind] = (kinds[m.kind] ?? 0) + 1;
    ties += w.plateTies ?? 0;
  }
  return { kinds, ties };
}

/** @param {any} lib from load() */
export function run(lib) {
  /** @type {Record<string, any>} */
  const out = {};
  for (const [name, change] of Object.entries(CASES)) {
    const plan = { ...lib.samplePlan(), ...change };
    const r = lib.takeoff(plan);
    if (!r.ok) throw new Error(`${name}: ${r.errors.join("; ")}`);
    const f = lib.layoutFasteners({}, plan, r);
    const ins = lib.layoutInsulation({ assembly: true }, plan, r);
    if (!f.ok || !ins.ok) throw new Error(`${name}: ${(f.errors || []).concat(ins.errors || []).join("; ")}`);
    const { kinds, ties } = members(r);
    out[name] = {
      wallHeight: r.walls[0].height,
      pieces: r.summary.pieces,
      boards: r.summary.boards,
      cost: Math.round(r.summary.cost * 100) / 100,
      studs: kinds.stud ?? 0,
      cripples: kinds.cripple ?? 0,
      corner: kinds.corner ?? 0,
      tee: kinds.tee ?? 0,
      ladder: kinds.blocking ?? 0,
      plates: kinds.plate ?? 0,
      kings: kinds.king ?? 0,
      jacks: kinds.jack ?? 0,
      ties,
      nails: f.total,
      cavitySqFt: Math.round(ins.cavitySqFt * 10) / 10,
      framingFraction: Math.round(ins.assembly.sizes[0].framingFraction * 1000) / 10,
      effectiveR: Math.round(ins.assembly.effectiveR * 10) / 10,
      opaqueUA: Math.round(ins.assembly.heat.opaqueUA * 10) / 10,
    };
  }
  const base = out.standard.cost;
  for (const v of Object.values(out)) v.vsStandard = Math.round(((v.cost - base) / base) * 1000) / 10;
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = run(await load(process.argv[2] ?? "."));
  console.log("case | wall in | pieces | boards | cost | vs std % | studs | cripples | corner | tee | ladder | plates | ties | nails | cavity sq ft | framing % | wall R | opaque UA");
  for (const [n, v] of Object.entries(rows)) {
    console.log([n, v.wallHeight, v.pieces, v.boards, v.cost.toFixed(2), v.vsStandard, v.studs, v.cripples, v.corner, v.tee, v.ladder, v.plates, v.ties, v.nails, v.cavitySqFt, v.framingFraction, v.effectiveR, v.opaqueUA].join(" | "));
  }
}
