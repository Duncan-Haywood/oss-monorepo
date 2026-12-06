// findWalls reads two more kinds of door on a wall drawn whole through the
// doorway (2026-12-06, bifold-bypass-doors): a leaf drawn part open with a
// short arc back to the latch (`leafDoors`; the Escondido ADU sheet's coat
// closet door 3 and laundry pair 4, both 20 degrees open), and a bypass pair,
// two thin leaves staggered along the wall and overlapping where they meet
// (`bypassDoors`; that sheet's bedroom closet, door 7). Made-up pages in sheet
// points placed one point to one grid inch, the way planpdf-swing.test.mjs
// builds them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { findWalls, leafDoors, bypassDoors } from "./planpdf.mjs";
import { emptySketch, addWall, addOpening } from "./sketch.mjs";
import { planFromSketch } from "./sketchplan.mjs";
import { takeoff, samplePlan } from "./engine.mjs";

const W = 800, H = 600;
const TRACE = { x: 0, y: 0, w: W, h: H };
const BOX = { x0: 20, y0: 20, x1: 780, y1: 580 };

/** @param {number[][]} lines straight pieces @param {number[][]} [arcs] pieces flagged as curve chords */
function page(lines, arcs = []) {
  const segs = [], curve = [];
  for (const [x0, y0, x1, y1] of lines) { segs.push(x0, H - y0, x1, H - y1); curve.push(false); }
  for (const [x0, y0, x1, y1] of arcs) { segs.push(x0, H - y0, x1, H - y1); curve.push(true); }
  return { box: [0, 0, W, H], rotate: 0, segs, paint: [], curve, runs: [] };
}

/** A whole 6 in wall along y = 100 (faces at 97 and 103) from x 100 to 500, ends closed. */
const WALL = [[100, 97, 500, 97], [100, 103, 500, 103], [100, 97, 100, 103], [500, 97, 500, 103]];

/** An arc round (cx, cy) of radius r from angle a0 to a1 (degrees, 0 = +x, 90 = +y on the grid), in n chords. */
function arc(cx, cy, r, a0, a1, n = 3) {
  const out = [];
  for (let k = 0; k < n; k++) {
    const t0 = (a0 + (a1 - a0) * k / n) * Math.PI / 180, t1 = (a0 + (a1 - a0) * (k + 1) / n) * Math.PI / 180;
    out.push([cx + r * Math.cos(t0), cy + r * Math.sin(t0), cx + r * Math.cos(t1), cy + r * Math.sin(t1)]);
  }
  return out;
}

const rad = (/** @type {number} */ d) => d * Math.PI / 180;

/**
 * A door hinged at (hx, 103) on the wall's lower face, drawn `open` degrees
 * open into the room below, its latch toward +x (`dir` 1) or -x (-1): the
 * leaf as a line, and the short arc from its free end back to the latch.
 */
function partOpen(hx, w, open = 20, dir = 1) {
  const a = dir > 0 ? open : 180 - open, b = dir > 0 ? 0 : 180;
  return { leaf: [[hx, 103, hx + w * Math.cos(rad(a)), 103 + w * Math.sin(rad(a))]], arc: arc(hx, 103, w, a, b) };
}

/** A thin rectangle from x0 to x1 between y0 and y1: a sliding leaf drawn along the wall. */
const rect = (/** @type {number} */ x0, /** @type {number} */ x1, /** @type {number} */ y0, /** @type {number} */ y1) =>
  [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];

const ops = (/** @type {any} */ r) => r.openings.map((/** @type {any} */ o) => [o.kind, o.offset, o.width, !!o.swing, !!o.bypass]);
const fromLeft = (/** @type {any} */ r, /** @type {number} */ x, /** @type {number} */ wd) => r.walls[0].a.x < r.walls[0].b.x ? x - 100 : 500 - x - wd;

test("a leaf drawn 20 degrees open with three chords of arc is a door from the hinge to the latch (the ADU sheet's door 3)", () => {
  const d = partOpen(220, 30);
  const r = /** @type {any} */ (findWalls(page([...WALL, ...d.leaf, ...d.arc]), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.equal(r.walls.length, 1);
  assert.deepEqual(ops(r), [["door", fromLeft(r, 220, 30), 30, true, false]]);
});

test("the same with the arc flagged as curves, the latch on the other hand, and drawn 10 degrees open", () => {
  for (const [open, dir] of [[20, -1], [10, 1], [60, 1]]) {
    const d = partOpen(300, 32, open, dir);
    const r = /** @type {any} */ (findWalls(page([...WALL, ...d.leaf], d.arc), TRACE, BOX));
    assert.ok(r.ok, r.error);
    const x0 = dir > 0 ? 300 : 268;
    assert.deepEqual(ops(r), [["door", fromLeft(r, x0, 32), 32, true, false]], `${open} degrees, dir ${dir}`);
  }
});

test("a pair of leaves drawn part open and meeting in the middle is one opening (the ADU sheet's laundry, door 4)", () => {
  const left = partOpen(200, 30, 20, 1), right = partOpen(260, 30, 20, -1);
  const r = /** @type {any} */ (findWalls(page([...WALL, ...left.leaf, ...left.arc, ...right.leaf, ...right.arc]), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.deepEqual(ops(r), [["door", fromLeft(r, 200, 60), 60, true, false]]);
});

test("a leaf drawn as a thin rectangle (both edges) is still one door", () => {
  const d = partOpen(220, 30);
  const [[hx, hy, ex, ey]] = d.leaf;
  const nx = -(ey - hy) / 30 * 1.4, ny = (ex - hx) / 30 * 1.4; // 1.4 in toward the wall-side of the leaf
  const r = /** @type {any} */ (findWalls(page([...WALL, ...d.leaf, [hx + nx, hy + ny, ex + nx, ey + ny], [ex, ey, ex + nx, ey + ny], ...d.arc]), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.equal(r.openings.length, 1);
  assert.equal(r.openings[0].width, 30);
});

test("a leaf with no arc, or an arc only at its free end, is not a door", () => {
  const d = partOpen(220, 30);
  const bare = /** @type {any} */ (findWalls(page([...WALL, ...d.leaf]), TRACE, BOX));
  assert.ok(bare.ok, bare.error);
  assert.deepEqual(bare.openings, []);
  // the arc's last chord (the one at the latch) left out
  const half = /** @type {any} */ (findWalls(page([...WALL, ...d.leaf, ...d.arc.slice(0, 2)]), TRACE, BOX));
  assert.deepEqual(half.openings, []);
  // and the chord at the leaf's free end left out: the latch piece alone is not enough
  const latchOnly = /** @type {any} */ (findWalls(page([...WALL, ...d.leaf, ...d.arc.slice(1)]), TRACE, BOX));
  assert.deepEqual(latchOnly.openings, []);
});

test("a jamb's end line across the wall at the latch point does not stand in for the arc", () => {
  const d = partOpen(220, 30);
  // the leaf's end arc piece is there, and at the latch a jamb line running across the wall away from the leaf
  const r = /** @type {any} */ (findWalls(page([...WALL, ...d.leaf, d.arc[0], [250, 103, 250, 97]]), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.deepEqual(r.openings, []);
});

test("a leaf lying almost along the wall (under 8 degrees) is not read", () => {
  const d = partOpen(220, 30, 5);
  const r = /** @type {any} */ (findWalls(page([...WALL, ...d.leaf, ...d.arc]), TRACE, BOX));
  assert.deepEqual(r.openings, []);
});

/** Two bypass leaves on the wall's centre band: 37.5 x 1.7 in, staggered 1.7 in, overlapping 3 in, x 200 to 272 (the ADU sheet's door 7 in miniature). */
const BYPASS = [...rect(200, 237.5, 100, 101.7), ...rect(234.5, 272, 98.3, 100)];

test("two staggered leaves overlapping where they meet are one bypass door over their whole run", () => {
  const r = /** @type {any} */ (findWalls(page([...WALL, ...BYPASS]), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.equal(r.walls.length, 1);
  assert.deepEqual(ops(r), [["door", fromLeft(r, 200, 72), 72, false, true]]);
});

test("three leaves (an 8 ft closet) are one door; a leaf drawn twice is one leaf", () => {
  const three = [...rect(150, 184, 100, 101.7), ...rect(181, 215, 98.3, 100), ...rect(212, 246, 100, 101.7)];
  const r = /** @type {any} */ (findWalls(page([...WALL, ...three, ...rect(150, 184, 100, 101.7)]), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.deepEqual(ops(r), [["door", fromLeft(r, 150, 96), 96, false, true]]);
});

test("strips that butt end to end (an exterior wall's finish lines broken at its windows) are not a bypass door", () => {
  const butted = [...rect(200, 240, 100, 101.5), ...rect(240, 280, 98.5, 100)];
  const r = /** @type {any} */ (findWalls(page([...WALL, ...butted]), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.deepEqual(r.openings, []);
});

test("a sliding window's sashes (single lines 3/4 in apart, ends an inch off) and a lone leaf are not a bypass door", () => {
  const sashes = [[225, 99.3, 247, 99.3], [224, 100, 248, 100], [201, 100.7, 223, 100.7], [200, 100, 224, 100]];
  const a = /** @type {any} */ (findWalls(page([...WALL, ...sashes]), TRACE, BOX));
  assert.deepEqual(a.openings, []);
  const b = /** @type {any} */ (findWalls(page([...WALL, ...rect(200, 237.5, 100, 101.7)]), TRACE, BOX));
  assert.deepEqual(b.openings, []);
});

test("leaves set off the wall (a door leaf lying in the room) are not on it", () => {
  const off = [...rect(200, 237.5, 110, 111.7), ...rect(234.5, 272, 108.3, 110)];
  const r = /** @type {any} */ (findWalls(page([...WALL, ...off]), TRACE, BOX));
  assert.deepEqual(r.openings, []);
});

test("bypass: false and swings: false turn each reader off", () => {
  const d = partOpen(350, 30);
  const lines = [...WALL, ...BYPASS, ...d.leaf, ...d.arc];
  const both = /** @type {any} */ (findWalls(page(lines), TRACE, BOX));
  assert.equal(both.openings.length, 2);
  const noBypass = /** @type {any} */ (findWalls(page(lines), TRACE, BOX, { bypass: false }));
  assert.deepEqual(noBypass.openings.map((/** @type {any} */ o) => !!o.swing), [true]);
  const noSwing = /** @type {any} */ (findWalls(page(lines), TRACE, BOX, { swings: false }));
  assert.deepEqual(noSwing.openings.map((/** @type {any} */ o) => !!o.bypass), [true]);
});

test("leafDoors and bypassDoors on nothing add nothing", () => {
  assert.equal(leafDoors([], []), 0);
  assert.equal(bypassDoors([], []), 0);
  const w = [{ a: { x: 0, y: 0 }, b: { x: 100, y: 0 }, thickness: 4, openings: [] }];
  assert.equal(leafDoors(w, []), 0);
  assert.equal(bypassDoors(w, []), 0);
});

test("the bypass door frames a header, kings and jacks in the takeoff", () => {
  const r = /** @type {any} */ (findWalls(page([...WALL, ...BYPASS]), TRACE, BOX));
  const sk = emptySketch();
  const ids = r.walls.map((/** @type {any} */ w) => addWall(sk, w.a, w.b)?.id);
  for (const o of r.openings) assert.ok(addOpening(sk, ids[o.wall], o.kind, o.offset + o.width / 2, o.width).ok);
  const p = planFromSketch(sk);
  assert.ok(p.ok, (p.errors || []).join(" "));
  assert.equal(p.stats.openings, 1);
  const t = /** @type {any} */ (takeoff({ ...samplePlan(), walls: p.plan.walls }));
  assert.ok(t.ok, (t.errors || []).join(" "));
  const headers = t.cuts.filter((/** @type {any} */ c) => c.kind === "header");
  assert.equal(headers.length, 1);
  assert.equal(headers[0].qty, 2);
  assert.ok(headers[0].length >= 72, `header ${headers[0].length} in spans the 72 in opening`);
});
