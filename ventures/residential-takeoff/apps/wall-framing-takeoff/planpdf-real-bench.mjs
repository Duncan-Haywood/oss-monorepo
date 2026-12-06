// @ts-check
// findWalls on a real plan PDF: the VA's "Prototype: Residential: Small Home
// Model" (Department of Veterans Affairs, Office of Construction and Facilities
// Management, November 2016), a vector floor plan exported to a 17 x 11 in
// sheet at 1/16" = 1'-0". Its two floor plans (pages 43 and 47) are read with
// the boxes below, which are drawn round each building the way a user would
// drag them. The PDF is not committed (it is the VA's publication, served
// by WBDG); pass a local copy or let the script fetch it.
//
//   node planpdf-real-bench.mjs [path/to/prototype_res_small_house_model.pdf]
//   node planpdf-real-bench.mjs --compare cap [path]   (each page with the
//     slab-edge cap on and off: the walls only one side finds, in grid inches)
//
// It prints the scale the sheet was sized by, the walls found, the face lines
// read, how many pairs the face-coverage check dropped and the openings the
// door-gap bridge joined, by kind. What each find
// is (wall, door leaf, casework, slab edge) was judged by eye on overlays of
// the found centre lines on a 300 dpi render; that audit, and how to repeat
// it, is in docs/plan-pdf-real-sheet.md.
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { inflateSync } from "node:zlib";
import { pathToFileURL } from "node:url";
import { readPlanPdf, planUnderlay, findWalls } from "./planpdf.mjs";

export const SOURCE = "https://www.wbdg.org/FFC/VA/VAHP/prototype_res_small_house_model.pdf";
export const SHA256 = "44c25f44fd04e3f8a8586cabf357d5a6dab706d4d232d6751cd5f87c2ec64ce3"; // read 2026-11-29
/** Grid-inch boxes round each building (the sheet is 3264 x 2112 in at 1/16" = 1'-0"). */
export const SHEETS = [
  { page: 43, name: "Option 1 (with garage)", box: { x0: 640, y0: 400, x1: 2320, y1: 1808 } },
  { page: 47, name: "Option 2 (no garage)", box: { x0: 656, y0: 416, x1: 2272, y1: 1776 } },
];

const inflate = async (/** @type {Uint8Array} */ b) => { try { return inflateSync(b); } catch { return null; } };

const wallKey = (/** @type {{ a: { x: number, y: number }, b: { x: number, y: number } }} */ w) => [w.a.x, w.a.y, w.b.x, w.b.y].map((v) => v.toFixed(1)).join(",");
const inches = (/** @type {{ a: { x: number, y: number }, b: { x: number, y: number } }} */ w) => Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);

/**
 * findWalls with one option switched off and on (`capOverhang`, `swings`,
 * `cased`): what each side finds that the other does not, per page.
 * @param {Uint8Array} bytes
 * @param {"capOverhang" | "swings" | "cased"} opt
 */
export async function compare(bytes, opt) {
  const out = [];
  for (const s of SHEETS) {
    const r = await readPlanPdf(bytes, inflate, { pages: [s.page] });
    const page = r.pages.find(Boolean);
    const u = planUnderlay(page);
    if ("error" in u) { out.push({ ...s, error: u.error }); continue; }
    const on = findWalls(page, u.trace, s.box), off = findWalls(page, u.trace, s.box, { [opt]: false });
    if ("error" in on) { out.push({ ...s, error: on.error }); continue; }
    if ("error" in off) { out.push({ ...s, error: off.error }); continue; }
    const kOn = new Set(on.walls.map(wallKey)), kOff = new Set(off.walls.map(wallKey));
    const feet = (/** @type {any[]} */ ws) => Math.round(ws.reduce((t, w) => t + inches(w), 0) / 12);
    out.push({
      ...s, on: { walls: on.walls.length, feet: feet(on.walls) }, off: { walls: off.walls.length, feet: feet(off.walls) },
      onlyOn: on.walls.filter((w) => !kOff.has(wallKey(w))), onlyOff: off.walls.filter((w) => !kOn.has(wallKey(w))),
    });
  }
  return out;
}

/** @param {Uint8Array} bytes */
export async function measure(bytes) {
  const out = [];
  for (const s of SHEETS) {
    const r = await readPlanPdf(bytes, inflate, { pages: [s.page] });
    const page = r.pages.find(Boolean);
    const u = planUnderlay(page);
    if ("error" in u) { out.push({ ...s, error: u.error }); continue; }
    const f = findWalls(page, u.trace, s.box);
    if ("error" in f) { out.push({ ...s, error: f.error }); continue; }
    const feet = f.walls.reduce((t, w) => t + Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y), 0) / 12;
    const kinds = { door: 0, window: 0, cased: 0 };
    for (const o of f.openings) kinds[o.cased ? "cased" : o.kind]++;
    out.push({ ...s, scale: u.scale, walls: f.walls.length, thin: f.thin, lines: f.lines, filled: f.filled, feet: Math.round(feet), ...kinds });
  }
  return out;
}

const OPTS = { cap: "capOverhang", swings: "swings", cased: "cased", faint: "faint" };

async function main() {
  const args = process.argv.slice(2);
  const ci = args.indexOf("--compare");
  /** @type {"capOverhang" | "swings" | "cased" | undefined} */
  let opt;
  if (ci >= 0) {
    opt = /** @type {any} */ (OPTS[/** @type {keyof typeof OPTS} */ (args[ci + 1])]);
    if (!opt) throw new Error(`--compare takes one of ${Object.keys(OPTS).join(", ")}`);
    args.splice(ci, 2);
  }
  const path = args[0];
  /** @type {Uint8Array} */
  let bytes;
  if (path) bytes = new Uint8Array(await readFile(path));
  else {
    const res = await fetch(SOURCE);
    if (!res.ok) throw new Error(`${SOURCE} answered ${res.status}; download it by hand and pass the path`);
    bytes = new Uint8Array(await res.arrayBuffer());
  }
  const sha = createHash("sha256").update(bytes).digest("hex");
  if (sha !== SHA256) console.log(`note: sha256 ${sha} is not the copy measured on 2026-11-29 (${SHA256}); the counts may differ`);
  if (opt) {
    for (const m of await compare(bytes, opt)) {
      if ("error" in m) { console.log(`page ${m.page} ${m.name}: ${m.error}`); continue; }
      console.log(`page ${m.page} ${m.name}: ${opt} on ${m.on.walls} walls, ${m.on.feet} ft; off ${m.off.walls} walls, ${m.off.feet} ft; ${m.onlyOn.length} walls only with it on, ${m.onlyOff.length} only with it off`);
      for (const w of m.onlyOff) console.log(`  off only: ${wallKey(w)} (${Math.round(inches(w))} in)`);
      for (const w of m.onlyOn) console.log(`  on only:  ${wallKey(w)} (${Math.round(inches(w))} in)`);
    }
    return;
  }
  for (const m of await measure(bytes)) {
    if ("error" in m) { console.log(`page ${m.page} ${m.name}: ${m.error}`); continue; }
    console.log(`page ${m.page} ${m.name}: scale ${m.scale?.label} (${m.scale?.how}); ${m.walls} walls, ${m.feet} ft of centre line; ${m.thin} pairs dropped by the face check; ${m.lines} face lines read, ${m.filled} from fills; openings joined: ${m.door} doors, ${m.window} windows, ${m.cased} cased`);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
