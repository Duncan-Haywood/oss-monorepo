// @ts-check
// What does reusing the offcuts cut at angled hips and valleys save on roof sheathing?
// The all-hip roof over an outline with angled sides (a 45-degree bay, clipped corners), sheathed
// in courses by outlinesheathing.mjs two ways:
//
//   square only   hip offcuts reused only off square corners (angledOffcuts: false, the layout
//                 before 2026-11-28)
//   angled too    an angled corner's triangle also goes to a corner of the same angle, in a
//                 course of its band or a narrower one (cut down), kept only when it saves a sheet
//
// On seeded outlines: 100 rectangles with a 45-degree bay on the front wall and 100 random
// square-cornered outlines with some outside corners clipped at 45 degrees, at 4:12 to 10:12,
// eave overhang 0, 12 or 18 in. The same generators as outlinesheathing-angled.test.mjs; the
// houses are invented, not real plans.
//
//   node angled-offcut-bench.mjs     # prints the table quoted in the README and the ROADMAP
import { pathToFileURL } from "node:url";
import { outlineRoof } from "./roofoutline.mjs";
import { regularize } from "./hiproof.mjs";
import { sheatheOutlineRoof } from "./outlinesheathing.mjs";

const P = (/** @type {number[][]} */ a) => a.map(([x, y]) => ({ x, y }));
function rng(/** @type {number} */ seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

/** A random square-cornered wall outline on a 24 in grid. @param {number} seed */
export function randomOutline(seed) {
  const rand = rng(seed);
  const n = 3 + Math.floor(rand() * 5), m = 3 + Math.floor(rand() * 5);
  const xs = [0], ys = [0];
  for (let i = 0; i < n; i++) xs.push(xs[i] + 24 * (2 + Math.floor(rand() * 8)));
  for (let j = 0; j < m; j++) ys.push(ys[j] + 24 * (2 + Math.floor(rand() * 8)));
  const on = Array.from({ length: m }, () => Array(n).fill(false));
  let ci = Math.floor(rand() * n), cj = Math.floor(rand() * m);
  on[cj][ci] = true;
  const steps = 3 + Math.floor(rand() * 2 * n * m);
  for (let k = 0; k < steps; k++) {
    const d = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(rand() * 4)];
    ci = Math.max(0, Math.min(n - 1, ci + d[0])); cj = Math.max(0, Math.min(m - 1, cj + d[1]));
    on[cj][ci] = true;
  }
  const seen = Array.from({ length: m + 2 }, () => Array(n + 2).fill(false));
  const stack = [[0, 0]];
  while (stack.length) {
    const [i, j] = /** @type {number[]} */ (stack.pop());
    if (i < 0 || j < 0 || i > n + 1 || j > m + 1 || seen[j][i]) continue;
    if (i >= 1 && j >= 1 && i <= n && j <= m && on[j - 1][i - 1]) continue;
    seen[j][i] = true;
    stack.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) if (!seen[j + 1][i + 1]) on[j][i] = true;
  const loops = [];
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) if (on[j][i]) loops.push(P([[xs[i], ys[j]], [xs[i + 1], ys[j]], [xs[i + 1], ys[j + 1]], [xs[i], ys[j + 1]]]));
  const union = regularize(loops);
  return union.length === 1 ? union[0] : null;
}

/** The same outline with some outside corners clipped at 45 degrees. @param {number} seed */
export function chamfered(seed) {
  const base = randomOutline(seed);
  if (!base) return null;
  const r = rng(seed * 7 + 3), n = base.length, out = [];
  let cut = 0;
  for (let i = 0; i < n; i++) {
    const a = base[(i + n - 1) % n], c = base[i], b = base[(i + 1) % n];
    const convex = (c.x - a.x) * (b.y - c.y) - (c.y - a.y) * (b.x - c.x) > 0;
    const room = Math.min(Math.hypot(c.x - a.x, c.y - a.y), Math.hypot(b.x - c.x, b.y - c.y)) / 2 - 1;
    if (convex && room > 12 && r() < 0.5) {
      const d = Math.min(room, 12 + Math.floor(r() * 4) * 6);
      const u = { x: Math.sign(a.x - c.x), y: Math.sign(a.y - c.y) }, w = { x: Math.sign(b.x - c.x), y: Math.sign(b.y - c.y) };
      out.push({ x: c.x + d * u.x, y: c.y + d * u.y }, { x: c.x + d * w.x, y: c.y + d * w.y });
      cut++;
    } else out.push({ x: c.x, y: c.y });
  }
  return cut ? out : null;
}

/** A rectangle with a 45-degree bay on its front wall. @param {number} seed */
export function bayHouse(seed) {
  const r = rng(seed * 13 + 5);
  const L = 24 * (12 + Math.floor(r() * 10)), W = 24 * (8 + Math.floor(r() * 6));
  const deep = 12 * (1 + Math.floor(r() * 4)), front = 24 * (1 + Math.floor(r() * 4)), at = 24 + Math.floor(r() * (L - 2 * deep - front - 48));
  return P([[0, deep], [at, deep], [at + deep, 0], [at + deep + front, 0], [at + 2 * deep + front, deep], [L, deep], [L, W + deep], [0, W + deep]]);
}

/**
 * Both layouts on `n` seeded outlines of one kind.
 * @param {"bay" | "clipped"} kind @param {number} n
 */
export function run(kind, n) {
  /** @type {{ seed: number, pitch: number, overhang: number, area: number, square: number, angled: number, reused: number }[]} */
  const rows = [];
  for (let seed = 1; rows.length < n && seed < 5000; seed++) {
    const walls = kind === "bay" ? bayHouse(seed) : chamfered(seed);
    if (!walls) continue;
    const pitch = 4 + (seed % 7), overhang = [0, 12, 18][seed % 3];
    const ro = /** @type {any} */ (outlineRoof(walls, { pitch, overhang }));
    if (!ro.ok || !ro.angled) continue;
    const a = /** @type {any} */ (sheatheOutlineRoof(ro, { angledOffcuts: false }));
    const b = /** @type {any} */ (sheatheOutlineRoof(ro));
    if (!a.ok || !b.ok) continue;
    rows.push({ seed, pitch, overhang, area: b.sheets.area, square: a.sheets.count, angled: b.sheets.count, reused: b.sheets.angledReused });
  }
  return rows;
}

/** @param {ReturnType<typeof run>} rows */
export function summary(rows) {
  const square = rows.reduce((t, r) => t + r.square, 0), angled = rows.reduce((t, r) => t + r.angled, 0);
  return {
    roofs: rows.length, square, angled, saved: square - angled, pct: square ? (100 * (square - angled)) / square : 0,
    fewer: rows.filter((r) => r.angled < r.square).length, more: rows.filter((r) => r.angled > r.square).length,
    reused: rows.reduce((t, r) => t + r.reused, 0), best: rows.reduce((m, r) => Math.max(m, r.square - r.angled), 0),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  console.log("kind     roofs  sheets (square only)  sheets (angled too)  saved  fewer on  more on  angled triangles placed  most saved on one roof");
  for (const kind of /** @type {const} */ (["bay", "clipped"])) {
    const s = summary(run(kind, 100));
    console.log(`${kind.padEnd(8)} ${String(s.roofs).padStart(5)}  ${String(s.square).padStart(20)}  ${String(s.angled).padStart(19)}  ${(s.saved + ` (${s.pct.toFixed(2)}%)`).padStart(5)}  ${String(s.fewer).padStart(8)}  ${String(s.more).padStart(7)}  ${String(s.reused).padStart(23)}  ${String(s.best).padStart(22)}`);
  }
}
