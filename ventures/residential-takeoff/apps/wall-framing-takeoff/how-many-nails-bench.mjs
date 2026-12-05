// @ts-check
// How many nails does it take to frame a house? The example ranch (samplePlan(): 8 walls, 211.5 ft of
// wall, 2x4 at 16 in, a 40 x 28 ft stick-framed 4:12 gable roof from sampleRoof()) framed by the tool's
// own modules, and every nail the takeoff counts added up by connection: wall framing and wall
// sheathing (fasteners.mjs), roof framing (fasteners.mjs, roofNails) and roof sheathing (roof.mjs,
// sheet.edgeNailSpacing / fieldNailSpacing). Then one input changed at a time.
//
//   node how-many-nails-bench.mjs     # prints the figures quoted on how-many-nails-to-frame-a-house.html
//
// Every nails-per-connection figure is the tool's typed default (two end nails per stud end, plates at
// 16 in, sheathing at 6 in on edges and 12 in in the field, three toenails per rafter at the plate and
// three at the ridge, four per collar tie end), common practice, not a code table. Floor framing and
// subfloor nails are opt-in in floor.mjs with no shipped default, so they are not in these totals.
// Shingle nails are a different nail and are on how-many-bundles-of-shingles.html.
import { pathToFileURL } from "node:url";
import { samplePlan, takeoff } from "./engine.mjs";
import { layoutRoof, roofCuts, sampleRoof } from "./roof.mjs";
import { sheathe } from "./sheathing.mjs";
import { layoutFasteners } from "./fasteners.mjs";

const ALL = { twoStudCorners: true, ladderTees: true, singleTopPlate: true };

/**
 * The cases, as changes to the example: `plan` merges into samplePlan(), `roof` into sampleRoof(),
 * `nails` into the fastener settings, `edge` is the sheathing edge spacing for walls and roof.
 * @type {readonly { key: string, name: string, plan?: any, roof?: any, nails?: any, edge?: number }[]}
 */
export const CASES = [
  { key: "drawn", name: "As drawn: 2x4 walls and 2x8 rafters at 16 in, sheathing nailed 6 in at edges" },
  { key: "edge4", name: "Sheathing nailed 4 in at edges", edge: 4 },
  { key: "edge3", name: "Sheathing nailed 3 in at edges", edge: 3 },
  { key: "at24", name: "Walls and rafters at 24 in", plan: { studSpacing: 24 }, roof: { spacing: 24 } },
  { key: "adv24", name: "Advanced framing at 24 in (two-stud corners, ladder tees, one top plate)", plan: { studSpacing: 24, advanced: ALL }, roof: { spacing: 24 } },
  { key: "trusses", name: "Trusses at 24 in instead of rafters (3 toenails per bearing)", roof: { trusses: {} }, nails: { roofNails: { trussToPlate: 3 } } },
];

const WALL_SHEATHING = "Sheathing nails";
/** The wall framing connections fasteners.mjs names; every other connection but the sheathing is the roof's. */
export const WALL_FRAMING = new Set(["Stud, king and cripple ends", "Jack to king", "Header ends", "Header plies together", "Rough sills", "Corner and tee backing", "Blocking ends", "Bottom plate to floor", "Cap plate to top plate", "Wall braces"]);

/** Frame one case and count its nails. @param {typeof CASES[number]} c */
export function count(c) {
  const plan = /** @type {any} */ ({ ...samplePlan(), ...(c.plan || {}) });
  const roofIn = { ...sampleRoof(), ...(c.roof || {}), ...(c.edge ? { sheet: { ...(sampleRoof().sheet || {}), edgeNailSpacing: c.edge } } : {}) };
  const roof = /** @type {any} */ (layoutRoof(roofIn, plan));
  if (!roof.ok) throw new Error(`${c.key} roof: ${roof.errors.join("; ")}`);
  const r = /** @type {any} */ (takeoff(plan, roofCuts(roof)));
  if (!r.ok) throw new Error(`${c.key}: ${r.errors.join("; ")}`);
  const s = /** @type {any} */ (sheathe(plan, r));
  if (!s.ok) throw new Error(`${c.key} sheathing: ${s.errors.join("; ")}`);
  const settings = { sheathing: true, roofNails: true, ...(c.edge ? { edgeSpacing: c.edge } : {}), ...(c.nails || {}) };
  const f = /** @type {any} */ (layoutFasteners(settings, plan, { ...r, sheathing: s, roof }));
  if (!f.ok) throw new Error(`${c.key} nails: ${f.errors.join("; ")}`);
  /** @type {Record<string, number>} */
  const by = Object.fromEntries(f.connections.map((/** @type {any} */ x) => [x.name, x.nails]));
  const wallSheathing = by[WALL_SHEATHING] ?? 0;
  const wallFraming = f.connections.filter((/** @type {any} */ x) => WALL_FRAMING.has(x.name)).reduce((t, /** @type {any} */ x) => t + x.nails, 0);
  const roofFraming = f.total - wallSheathing - wallFraming;
  const roofSheathing = roof.sheets.count * roof.sheets.nailsPerSheet;
  const total = wallFraming + wallSheathing + roofFraming + roofSheathing;
  return {
    key: c.key, name: c.name, by, wallFeet: r.summary.wallFeet,
    wallSheets: s.summary.sheets, roofSheets: roof.sheets.count, roofNailsPerSheet: roof.sheets.nailsPerSheet,
    wallFraming, wallSheathing, roofFraming, roofSheathing, total,
    sheathingShare: (wallSheathing + roofSheathing) / total,
    perWallFoot: (wallFraming + wallSheathing) / r.summary.wallFeet,
    order: Math.ceil(total * 1.1 - 1e-9),
  };
}

export const table = () => CASES.map(count);

/** Thousands separator, the way the page prints counts. @param {number} n */
export const fmt = (n) => Math.round(n).toLocaleString("en-US");

/** The rows of the page's comparison table, as HTML, for the test to find on the page. */
export function pageRows() {
  return table().map((x) => `<tr><td>${x.name}</td><td class="n">${fmt(x.wallFraming)}</td><td class="n">${fmt(x.wallSheathing)}</td><td class="n">${fmt(x.roofFraming)}</td><td class="n">${fmt(x.roofSheathing)}</td><td class="n">${fmt(x.total)}</td><td class="n">${fmt(x.order)}</td></tr>`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const base = count(CASES[0]);
  console.log(`Example ranch, ${base.wallFeet} ft of wall, ${base.wallSheets} wall sheets, ${base.roofSheets} roof sheets (${base.roofNailsPerSheet} nails each)`);
  for (const [k, v] of Object.entries(base.by)) console.log(`  ${String(v).padStart(6)}  ${k}`);
  console.log(`  ${String(base.roofSheathing).padStart(6)}  Roof sheathing nails`);
  console.log(`  total ${base.total}, order with 10% ${base.order}; sheathing ${(100 * base.sheathingShare).toFixed(1)}%; walls ${base.perWallFoot.toFixed(1)} per ft of wall\n`);
  for (const x of table()) console.log(`${x.name.slice(0, 70).padEnd(70)} walls ${String(x.wallFraming).padStart(5)} + ${String(x.wallSheathing).padStart(5)}  roof ${String(x.roofFraming).padStart(4)} + ${String(x.roofSheathing).padStart(5)}  total ${String(x.total).padStart(6)}  order ${String(x.order).padStart(6)}  sheathing ${(100 * x.sheathingShare).toFixed(0)}%  ${x.perWallFoot.toFixed(1)}/ft`);
}
