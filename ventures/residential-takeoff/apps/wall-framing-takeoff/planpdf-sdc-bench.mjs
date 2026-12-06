// @ts-check
// findWalls on a second drafter's residential permit set, scored wall by wall
// against a hand-traced ground truth (2026-12-06, second-drafter-sheet).
//
// The sheet: County of San Diego standard plans, "Detached Dwelling Unit (Plan
// C - 1200 SF)", sheet A1 "Floor Plan" (page 4 of the 13-page set, form PDS 675,
// PDF plotted from AutoCAD LT 2023, 36 x 24 in turned 270 degrees, at
// 3/8" = 1'-0"). Two bedrooms, two baths, a laundry closet, a kitchen with a
// 4 ft pony wall at the bar, and an open living and dining room: exterior walls
// as a 2x6 hatched band, partitions as 2x4 cross-hatched bands, the plumbing
// walls 2x6. A different drafter, CAD package and scale from the Escondido
// sheet (planpdf-adu-bench.mjs). The County publishes the set free for anyone
// to use as a detached ADU or house; the PDF (19 MB) is not committed, and the
// script fetches it or takes a local path.
//
//   node planpdf-sdc-bench.mjs [path/to/pds675_24x36.pdf]
//
// TRUTH is the plan's wall centre lines, each set midway between its two face
// lines as the PDF draws them, chosen by eye from a 160 dpi render
// (docs/plan-pdf-sdc-sheet.md says how). A wall broken by a door is one wall,
// as a framer lays it out.
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { inflateSync } from "node:zlib";
import { pathToFileURL } from "node:url";
import { readPlanPdf, planUnderlay, findWalls } from "./planpdf.mjs";
import { score } from "./planpdf-adu-bench.mjs";

export const SOURCE = "https://www.sandiegocounty.gov/content/dam/sdc/pds/bldg/adu_info/pds675_24x36.pdf";
export const SHA256 = "2e57608ce833c30d0afaff3ed1415c2b756b5ac401c3853b8234bff9327f5a20"; // read 2026-12-06
export const PAGE = 4;
/** Grid inches (the sheet is 1152 x 768 in at 3/8" = 1'-0"): a box dragged round the floor plan with its dimension strings left out. */
export const BOX = { x0: 125, y0: 142, x1: 552, y1: 575 };

/** @typedef {{ x: number, y: number }} Pt */
const w = (/** @type {string} */ name, /** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1) => ({ name, a: { x: x0, y: y0 }, b: { x: x1, y: y1 } });
/** @type {{ name: string, a: Pt, b: Pt }[]} hand-traced centre lines, grid inches */
export const TRUTH = [
  w("exterior, rear (2x6)", 134.3, 152.8, 539.3, 152.8),
  w("exterior, front (2x6, door 1)", 134.3, 566.8, 539.3, 566.8),
  w("exterior, bedrooms side (2x6)", 134.3, 152.8, 134.3, 566.8),
  w("exterior, kitchen side (2x6)", 539.3, 152.8, 539.3, 566.8),
  w("bedroom 2 to bath 1 (2x6)", 134.3, 290.8, 237.3, 290.8),
  w("bath 1 to hall", 233.3, 290.8, 233.3, 351.8),
  w("bath 1 to bedroom 1 (door 6)", 134.3, 391.8, 235.3, 391.8),
  w("hall and living room to bedroom 1", 283.3, 347.8, 283.3, 566.8),
  w("bedroom 1 closet front (bypass door 5)", 134.3, 537.8, 283.3, 537.8),
  w("hall stub between the two doors 2", 271.3, 227.8, 271.3, 292.8),
  w("bedroom 2 closet back", 271.3, 233.8, 299.3, 233.8),
  w("bedroom 2 closet to bath 2", 299.3, 152.8, 299.3, 235.8),
  w("bath 2 to hall (2x4)", 305.3, 290.8, 376.3, 290.8),
  w("bath 2 to kitchen (2x6)", 376.3, 152.8, 376.3, 290.8),
  w("laundry to kitchen (2x4)", 377.3, 290.8, 377.3, 330.8),
  w("laundry back", 335.3, 330.8, 377.3, 330.8),
  w("kitchen bar pony wall, 4 ft", 422.3, 277.8, 539.3, 277.8),
];

const inflate = async (/** @type {Uint8Array} */ b) => { try { return inflateSync(b); } catch { return null; } };

/** @param {Uint8Array} bytes */
export async function measure(bytes) {
  const r = await readPlanPdf(bytes, inflate, { pages: [PAGE] });
  const page = r.pages.find(Boolean);
  const u = planUnderlay(page);
  if ("error" in u) return { error: u.error };
  const f = findWalls(page, u.trace, BOX);
  if ("error" in f) return { error: f.error };
  const kinds = { door: 0, window: 0, cased: 0 };
  for (const o of f.openings) kinds[o.cased ? "cased" : o.kind]++;
  return { scale: u.scale, walls: f.walls, found: f.walls.length, ...kinds, score: score(f.walls, TRUTH) };
}

async function main() {
  const path = process.argv[2] && !process.argv[2].startsWith("--") ? process.argv[2] : null;
  /** @type {Uint8Array} */
  let bytes;
  if (path) bytes = new Uint8Array(await readFile(path));
  else {
    const res = await fetch(SOURCE);
    if (!res.ok) throw new Error(`${SOURCE} answered ${res.status}; download it by hand and pass the path`);
    bytes = new Uint8Array(await res.arrayBuffer());
  }
  const sha = createHash("sha256").update(bytes).digest("hex");
  if (sha !== SHA256) console.log(`note: sha256 ${sha} is not the copy measured on 2026-12-06 (${SHA256}); the counts may differ`);
  const m = await measure(bytes);
  if ("error" in m) { console.log(`page ${PAGE}: ${m.error}`); return; }
  const s = m.score, ft = (/** @type {number} */ v) => (v / 12).toFixed(1);
  console.log(`page ${PAGE} (A1): scale ${m.scale?.label} (${m.scale?.how})`);
  console.log(`${m.found} walls, ${ft(s.foundLen)} ft of centre line against ${TRUTH.length} traced walls, ${ft(s.truthLen)} ft`);
  console.log(`recall ${(100 * s.recall).toFixed(1)}% (${ft(s.covered)} ft covered); ${ft(s.doubled)} ft doubled (a second copy of a found wall); ${ft(s.falseLen)} ft on no wall`);
  console.log(`openings joined: ${m.door} doors, ${m.window} windows, ${m.cased} cased`);
  TRUTH.forEach((t, k) => console.log(`  ${t.name}: ${(100 * s.walls[k].covered).toFixed(0)}% covered, ${s.walls[k].copies} piece(s)`));
  if (process.argv.includes("--json")) console.log(JSON.stringify(m.walls));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
