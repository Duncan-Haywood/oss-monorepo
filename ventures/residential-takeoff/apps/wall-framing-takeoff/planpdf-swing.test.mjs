// findWalls reads a door off its swing arc when the wall is drawn whole
// through the doorway (`swingArcDoors`, `swingArcs`): the arc's centre is the
// hinge on the wall face, one end the latch on the wall, the other the open
// leaf off it. On the Escondido ADU sheet (docs/plan-pdf-adu-sheet.md) doors 1,
// 2, 5 and 6 came in as plain wall before this. Made-up pages in sheet points
// placed one point to one grid inch (y up on the sheet, down on the grid), the
// way planpdf-doors.test.mjs builds them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { findWalls, swingArcs, swingArcDoors } from "./planpdf.mjs";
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
function arc(cx, cy, r, a0, a1, n = 12) {
  const out = [];
  for (let k = 0; k < n; k++) {
    const t0 = (a0 + (a1 - a0) * k / n) * Math.PI / 180, t1 = (a0 + (a1 - a0) * (k + 1) / n) * Math.PI / 180;
    out.push([cx + r * Math.cos(t0), cy + r * Math.sin(t0), cx + r * Math.cos(t1), cy + r * Math.sin(t1)]);
  }
  return out;
}

/** A door hinged at (hx, 103) on the wall's lower face, swinging into the room below: leaf straight down, arc back to the latch at (hx + w, 103). */
const swing = (hx, w, n = 12) => ({ leaf: [[hx, 103, hx, 103 + w]], arc: arc(hx, 103, w, 0, 90, n) });

const doorsOf = (/** @type {any} */ r) => r.openings.map((/** @type {any} */ o) => [o.wall, o.kind, o.offset, o.width, !!o.cased]);

test("a whole wall with a swing arc beside it gets a door from the hinge to the latch", () => {
  const d = swing(220, 36);
  const r = /** @type {any} */ (findWalls(page([...WALL, ...d.leaf], d.arc), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.equal(r.walls.length, 1);
  const w = r.walls[0];
  assert.deepEqual(doorsOf(r), [[0, "door", w.a.x < w.b.x ? 120 : 244, 36, false]]);
  assert.equal(r.openings[0].swing, true, "marked as read from a swing, so the page can say so");
});

test("an arc flattened into straight chords with no curve flag reads the same (the ADU sheet's doors 5 and 6)", () => {
  const d = swing(220, 36);
  const r = /** @type {any} */ (findWalls(page([...WALL, ...d.leaf, ...d.arc]), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.equal(r.openings.length, 1);
  assert.equal(r.openings[0].width, 36);
});

test("a door on the other face, hinged at the right, swinging up, is found too", () => {
  const a = arc(400, 97, 32, 180, 270);
  const r = /** @type {any} */ (findWalls(page([...WALL, [400, 97, 400, 65]], a), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.equal(r.openings.length, 1);
  const o = r.openings[0], w = r.walls[0];
  assert.equal(o.width, 32);
  assert.equal(w.a.x < w.b.x ? o.offset : 400 - o.offset - o.width, 268);
});

test("a door drawn swung 45 degrees open is still read, the radius wide (the ADU sheet's door 2)", () => {
  const a = arc(220, 103, 30, 0, 45, 6);
  const r = /** @type {any} */ (findWalls(page([...WALL], a), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.equal(r.openings.length, 1);
  assert.equal(r.openings[0].width, 30);
});

test("circles, small arcs and far arcs put no door on the wall", () => {
  const sink = arc(300, 130, 8, 0, 360, 24); // a basin beside the wall
  const bowl = arc(200, 140, 20, 0, 360, 24); // a whole circle at door size
  const tub = arc(450, 112, 6, 0, 90, 6); // a tub corner, too small
  const away = arc(150, 300, 30, 0, 90); // a quarter arc in the room, no wall at its centre
  const half = arc(320, 103, 30, 0, 180, 16); // a half turn: not a swing
  const r = /** @type {any} */ (findWalls(page([...WALL], [...sink, ...bowl, ...tub, ...away, ...half]), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.deepEqual(r.openings, []);
});

test("an arc whose latch end is off the wall (a curved counter, a stair) is not a door", () => {
  // centre on the wall but both ends standing off it
  const a = arc(300, 103, 30, 30, 120);
  const r = /** @type {any} */ (findWalls(page([...WALL], a), TRACE, BOX));
  assert.ok(r.ok);
  assert.deepEqual(r.openings, []);
});

test("swings: false leaves the wall whole", () => {
  const d = swing(220, 36);
  const r = /** @type {any} */ (findWalls(page([...WALL, ...d.leaf], d.arc), TRACE, BOX, { swings: false }));
  assert.ok(r.ok);
  assert.deepEqual(r.openings, []);
});

test("a door already bridged from a gap is not counted again from its arc", () => {
  const piece = (/** @type {number} */ x0, /** @type {number} */ x1) => [[x0, 97, x1, 97], [x0, 103, x1, 103], [x0, 97, x0, 103], [x1, 97, x1, 103]];
  const d = swing(220, 36);
  const r = /** @type {any} */ (findWalls(page([...piece(100, 220), ...piece(256, 500), ...d.leaf], d.arc), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.equal(r.walls.length, 1);
  assert.equal(r.openings.length, 1);
  assert.equal(r.openings[0].width, 36);
  assert.equal(r.openings[0].swing, undefined);
});

test("a pair of doors meeting in the middle is one opening, both leaves wide", () => {
  const left = arc(200, 103, 30, 0, 90), right = arc(260, 103, 30, 90, 180);
  const r = /** @type {any} */ (findWalls(page([...WALL, [200, 103, 200, 133], [260, 103, 260, 133]], [...left, ...right]), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.equal(r.openings.length, 1);
  assert.equal(r.openings[0].width, 60);
});

test("swingArcs keeps a quarter turn and drops a straight run and a right-angle corner", () => {
  const q = arc(0, 0, 36, 0, 90).map(([x0, y0, x1, y1]) => ({ a: { x: x0, y: y0 }, b: { x: x1, y: y1 } }));
  const found = swingArcs(q);
  assert.equal(found.length, 1);
  assert.ok(Math.abs(found[0].r - 36) < 0.01 && Math.hypot(found[0].c.x, found[0].c.y) < 0.01);
  const straight = [0, 1, 2, 3, 4].map((k) => ({ a: { x: 4 * k, y: 0 }, b: { x: 4 * k + 4, y: 0 } }));
  const corner = [{ a: { x: 0, y: 0 }, b: { x: 10, y: 0 } }, { a: { x: 10, y: 0 }, b: { x: 10, y: 10 } }, { a: { x: 10, y: 10 }, b: { x: 0, y: 10 } }, { a: { x: 0, y: 10 }, b: { x: 0, y: 0 } }];
  assert.deepEqual(swingArcs([...straight, ...corner]), []);
});

test("swingArcDoors on no marks or no walls adds nothing", () => {
  assert.equal(swingArcDoors([], []), 0);
  assert.equal(swingArcDoors([{ a: { x: 0, y: 0 }, b: { x: 100, y: 0 }, thickness: 4, openings: [] }], []), 0);
});

test("the door read from its arc frames a header, kings and jacks in the takeoff", () => {
  const d = swing(220, 36);
  const r = /** @type {any} */ (findWalls(page([...WALL, ...d.leaf], d.arc), TRACE, BOX));
  const sk = emptySketch();
  const ids = r.walls.map((/** @type {any} */ w) => addWall(sk, w.a, w.b)?.id);
  for (const o of r.openings) assert.ok(addOpening(sk, ids[o.wall], o.kind, o.offset + o.width / 2, o.width).ok);
  const p = planFromSketch(sk);
  assert.ok(p.ok, (p.errors || []).join(" "));
  assert.equal(p.stats.openings, 1);
  const t = /** @type {any} */ (takeoff({ ...samplePlan(), walls: p.plan.walls }));
  assert.ok(t.ok, (t.errors || []).join(" "));
  assert.deepEqual(t.cuts.filter((/** @type {any} */ c) => c.kind === "header").map((/** @type {any} */ c) => [c.size, c.length, c.qty]), [["2x10", 39, 2]]);
});

test("the ADU bench's door score matches openings to traced doors end to end, either way round", async () => {
  const { scoreDoors } = await import("./planpdf-adu-bench.mjs");
  const walls = [{ a: { x: 0, y: 0 }, b: { x: 200, y: 0 } }];
  const doors = [{ name: "d", a: { x: 50, y: 0 }, b: { x: 86, y: 0 } }, { name: "e", a: { x: 150, y: 0 }, b: { x: 120, y: 0 } }];
  const s = scoreDoors(walls, [{ wall: 0, offset: 51, width: 36 }, { wall: 0, offset: 120, width: 30 }, { wall: 0, offset: 10, width: 20 }, { wall: 3, offset: 0, width: 30 }], doors);
  assert.deepEqual(s, { hit: [true, true], found: 2, wrong: 2 });
  assert.equal(scoreDoors(walls, [{ wall: 0, offset: 55, width: 36 }], doors).found, 0, "4 in off is a miss at 3 in tolerance");
});
