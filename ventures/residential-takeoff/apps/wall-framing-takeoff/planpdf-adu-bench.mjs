// @ts-check
// findWalls on a real residential permit set, scored wall by wall against a
// hand-traced ground truth (2026-12-05, residential-plan-wall-bench).
//
// The sheet: City of Escondido Pre-Approved ADU, Plan 1, sheet A1-101 "Floor
// plan with covered front porch" (page 11 of the 38-page public set, dated
// 10/08/2024, PDF from Bluebeam, 36 x 24 in at 1/4" = 1'-0"). A one-bedroom,
// 22 x 22 ft detached ADU: exterior walls drawn as a grey stud fill with a
// hatched band and finish lines, interior partitions as grey fills, doors with
// swing arcs, a bifold laundry and a bypass closet. The sheet says "these
// plans are provided by the City of Escondido as part of the Pre-Approved ADU
// program and are public domain". The PDF (11.6 MB) is not committed; the
// script fetches it or takes a local path.
//
//   node planpdf-adu-bench.mjs [path/to/PAADU-Planset-1.pdf]
//
// TRUTH is the plan's wall centre lines traced by hand from a 300 dpi render
// (docs/plan-pdf-adu-sheet.md says how). A wall broken by a door is one wall
// here, as a framer lays it out: the opening goes in the wall.
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { inflateSync } from "node:zlib";
import { pathToFileURL } from "node:url";
import { readPlanPdf, planUnderlay, findWalls } from "./planpdf.mjs";

export const SOURCE = "https://www.escondido.gov/DocumentCenter/View/7245/PAADU-Planset-1";
export const SHA256 = "a72b98170c2689eac0ee6f8e0e5b0560273192b08c951ad7421f42dcd714bf4e"; // read 2026-12-05
export const PAGE = 11;
/** Grid inches (the sheet is 1728 x 1152 in at 1/4" = 1'-0"): a box dragged round the floor plan with its dimension strings left out. */
export const BOX = { x0: 800, y0: 150, x1: 1180, y1: 500 };

/** @typedef {{ x: number, y: number }} Pt */
/** @type {{ name: string, a: Pt, b: Pt }[]} hand-traced centre lines, grid inches */
export const TRUTH = [
  { name: "exterior, rear", a: { x: 829.5, y: 180.4 }, b: { x: 1087.5, y: 180.4 } },
  { name: "exterior, front (porch side)", a: { x: 829.5, y: 438.3 }, b: { x: 1087.5, y: 438.3 } },
  { name: "exterior, kitchen side", a: { x: 829.5, y: 180.4 }, b: { x: 829.5, y: 438.3 } },
  { name: "exterior, bedroom side", a: { x: 1087.5, y: 180.4 }, b: { x: 1087.5, y: 438.3 } },
  { name: "kitchen/living to bath, closet and bed (doors 5, 6)", a: { x: 986.7, y: 180.4 }, b: { x: 986.7, y: 438.3 } },
  { name: "bath to bedroom closet (hatched)", a: { x: 986.7, y: 287.6 }, b: { x: 1087.5, y: 287.6 } },
  { name: "bedroom closet front (bypass doors)", a: { x: 986.7, y: 317.7 }, b: { x: 1087.5, y: 317.7 } },
  { name: "water-heater closet, side", a: { x: 1051.7, y: 180.4 }, b: { x: 1051.7, y: 216.4 } },
  { name: "water-heater closet, front", a: { x: 1051.7, y: 216.4 }, b: { x: 1087.5, y: 216.4 } },
  { name: "laundry, side", a: { x: 917.8, y: 180.4 }, b: { x: 917.8, y: 224.1 } },
  { name: "coat closet front (door 3)", a: { x: 860.9, y: 394.5 }, b: { x: 860.9, y: 438.3 } },
  { name: "coat closet, back", a: { x: 829.5, y: 394.5 }, b: { x: 860.9, y: 394.5 } },
];

/**
 * The doors, jamb to jamb on the traced wall line, grid inches. The swing
 * doors (1, 2, 5, 6) were read from each arc's end points in the PDF and
 * checked on a 150 dpi render (2026-12-06, door-swing-arc-whole-wall). Doors
 * 3, 4 and 7 were added 2026-12-06 (bifold-bypass-doors) from the PDF's own
 * line work, checked on 400 dpi crops: door 3 (the coat closet) is one 30 in
 * leaf drawn 20 degrees open, from the jamb stubs at y 400.4 and 430.4; door
 * 4 (the laundry) is a pair of 30 in leaves drawn 20 degrees open, hinged at x
 * 922.2 and 982.2 and meeting at 952.2, on the 3.5 in filled band across the
 * alcove at y 224.1 (TRUTH leaves that band out as no wall, judged
 * 2026-12-05; it is drawn the same way as the coat closet front, which TRUTH
 * keeps, so it is not re-judged here); door 7 (the bedroom closet) is two
 * 37.5 in bypass leaves from jamb to jamb, x 1000.4 to 1072.4. The earlier
 * doc called 3 and 4 bifolds; the line work shows swing leaves drawn part
 * open.
 * @type {{ name: string, a: Pt, b: Pt }[]}
 */
export const DOORS = [
  { name: "door 1, entry", a: { x: 868.6, y: 438.3 }, b: { x: 904.5, y: 438.3 } },
  { name: "door 2, water-heater closet (drawn 45 degrees open)", a: { x: 1087.5, y: 184.4 }, b: { x: 1087.5, y: 214.4 } },
  { name: "door 5, bath", a: { x: 986.7, y: 246.4 }, b: { x: 986.7, y: 282.4 } },
  { name: "door 6, bedroom", a: { x: 986.7, y: 323.3 }, b: { x: 986.7, y: 359.3 } },
  { name: "door 3, coat closet (one leaf drawn 20 degrees open)", a: { x: 860.9, y: 400.4 }, b: { x: 860.9, y: 430.4 } },
  { name: "door 4, laundry (a pair drawn 20 degrees open)", a: { x: 922.2, y: 224.1 }, b: { x: 982.2, y: 224.1 } },
  { name: "door 7, bedroom closet (bypass pair)", a: { x: 1000.4, y: 317.7 }, b: { x: 1072.4, y: 317.7 } },
];

/**
 * Matches found openings to traced doors: an opening is a hit when both its
 * ends are within `tol` inches of a traced door's ends (either way round).
 * @param {{ a: Pt, b: Pt }[]} walls found walls
 * @param {{ wall: number, offset: number, width: number }[]} openings
 * @param {{ name: string, a: Pt, b: Pt }[]} doors
 * @param {number} [tol]
 */
export function scoreDoors(walls, openings, doors, tol = 3) {
  const hit = doors.map(() => false);
  let wrong = 0;
  for (const o of openings) {
    const w = walls[o.wall];
    if (!w) { wrong++; continue; }
    const L = len(w);
    const at = (/** @type {number} */ t) => ({ x: w.a.x + (w.b.x - w.a.x) * t / L, y: w.a.y + (w.b.y - w.a.y) * t / L });
    const p = at(o.offset), q = at(o.offset + o.width);
    const d = (/** @type {Pt} */ u, /** @type {Pt} */ v) => Math.hypot(u.x - v.x, u.y - v.y);
    const k = doors.findIndex((t) => (d(p, t.a) <= tol && d(q, t.b) <= tol) || (d(p, t.b) <= tol && d(q, t.a) <= tol));
    if (k < 0) wrong++; else hit[k] = true;
  }
  return { hit, found: hit.filter(Boolean).length, wrong };
}

const len = (/** @type {{ a: Pt, b: Pt }} */ s) => Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);

/**
 * Scores found centre lines against traced ones. A found wall lies on a traced
 * one where it is within 2 degrees of parallel and both its ends are within
 * `tol` inches of the traced line; the part of it inside the traced span (plus
 * `tol`) counts. Per traced wall, `covered` is the union of what lies on it
 * (recall), and anything beyond that (a second copy of the same wall) is
 * `doubled`. What lies on no traced wall is `falseLen`. Lengths in inches.
 * @param {{ a: Pt, b: Pt }[]} found
 * @param {{ a: Pt, b: Pt }[]} truth
 * @param {number} [tol]
 */
export function score(found, truth, tol = 3) {
  const per = truth.map(() => /** @type {[number, number][]} */ ([]));
  let falseLen = 0;
  for (const f of found) {
    const L = len(f);
    if (!(L > 0)) continue;
    let best = -1, bestIv = /** @type {[number, number] | null} */ (null);
    truth.forEach((t, k) => {
      const T = len(t), ux = (t.b.x - t.a.x) / T, uy = (t.b.y - t.a.y) / T;
      const cross = Math.abs(ux * (f.b.y - f.a.y) - uy * (f.b.x - f.a.x)) / L;
      if (cross > Math.sin(2 * Math.PI / 180)) return;
      const perp = (/** @type {Pt} */ p) => Math.abs((p.x - t.a.x) * -uy + (p.y - t.a.y) * ux);
      if (perp(f.a) > tol || perp(f.b) > tol) return;
      const s = (/** @type {Pt} */ p) => (p.x - t.a.x) * ux + (p.y - t.a.y) * uy;
      const lo = Math.max(Math.min(s(f.a), s(f.b)), -tol), hi = Math.min(Math.max(s(f.a), s(f.b)), T + tol);
      if (hi - lo <= 0) return;
      if (!bestIv || hi - lo > bestIv[1] - bestIv[0]) { best = k; bestIv = [lo, hi]; }
    });
    if (best < 0 || !bestIv) { falseLen += L; continue; }
    per[best].push(bestIv);
    falseLen += Math.max(0, L - (bestIv[1] - bestIv[0]));
  }
  let truthLen = 0, covered = 0, doubled = 0;
  const walls = truth.map((t, k) => {
    const T = len(t);
    truthLen += T;
    const iv = per[k].map(([lo, hi]) => /** @type {[number, number]} */ ([Math.max(lo, 0), Math.min(hi, T)])).filter(([lo, hi]) => hi > lo).sort((p, q) => p[0] - q[0]);
    let cov = 0, sum = 0, end = -Infinity;
    for (const [lo, hi] of iv) {
      sum += hi - lo;
      if (hi > end) { cov += hi - Math.max(lo, end); end = hi; }
    }
    covered += cov;
    doubled += sum - cov;
    return { covered: cov / T, copies: iv.length };
  });
  const foundLen = found.reduce((t, f) => t + len(f), 0);
  return { truthLen, foundLen, covered, doubled, falseLen, recall: truthLen ? covered / truthLen : 0, walls };
}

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
  return { scale: u.scale, walls: f.walls, found: f.walls.length, ...kinds, score: score(f.walls, TRUTH), doors: scoreDoors(f.walls, f.openings, DOORS) };
}

async function main() {
  const path = process.argv[2];
  /** @type {Uint8Array} */
  let bytes;
  if (path) bytes = new Uint8Array(await readFile(path));
  else {
    const res = await fetch(SOURCE);
    if (!res.ok) throw new Error(`${SOURCE} answered ${res.status}; download it by hand and pass the path`);
    bytes = new Uint8Array(await res.arrayBuffer());
  }
  const sha = createHash("sha256").update(bytes).digest("hex");
  if (sha !== SHA256) console.log(`note: sha256 ${sha} is not the copy measured on 2026-12-05 (${SHA256}); the counts may differ`);
  const m = await measure(bytes);
  if ("error" in m) { console.log(`page ${PAGE}: ${m.error}`); return; }
  const s = m.score, ft = (/** @type {number} */ v) => (v / 12).toFixed(1);
  console.log(`page ${PAGE} (A1-101): scale ${m.scale?.label} (${m.scale?.how})`);
  console.log(`${m.found} walls, ${ft(s.foundLen)} ft of centre line against ${TRUTH.length} traced walls, ${ft(s.truthLen)} ft`);
  console.log(`recall ${(100 * s.recall).toFixed(1)}% (${ft(s.covered)} ft covered); ${ft(s.doubled)} ft doubled (a second copy of a found wall); ${ft(s.falseLen)} ft on no wall`);
  console.log(`openings joined: ${m.door} doors, ${m.window} windows, ${m.cased} cased`);
  console.log(`doors placed: ${m.doors.found} of ${DOORS.length}; ${m.doors.wrong} opening(s) on no traced door`);
  DOORS.forEach((d, k) => console.log(`  ${d.name}: ${m.doors.hit[k] ? "placed" : "missed"}`));
  TRUTH.forEach((t, k) => console.log(`  ${t.name}: ${(100 * s.walls[k].covered).toFixed(0)}% covered, ${s.walls[k].copies} piece(s)`));
  if (process.argv.includes("--json")) console.log(JSON.stringify(m.walls));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await main();
