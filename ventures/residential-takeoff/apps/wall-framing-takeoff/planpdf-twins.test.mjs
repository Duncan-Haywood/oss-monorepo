// One wall per wall (mergeTwins, residential-plan-wall-bench, 2026-12-05). On
// the Escondido ADU sheet (planpdf-adu-bench.mjs, docs/plan-pdf-adu-sheet.md)
// each exterior wall is drawn with four or more parallel lines, so the pairing
// returned it two or three times under an inch apart: 409.6 ft of centre line
// for a house with 140.2 ft of walls, 159.5 ft of it second copies. These
// made-up pages and walls check the merge by hand, and that a plumbing chase
// (two walls about 4 in apart) stays two walls.
import { test } from "node:test";
import assert from "node:assert/strict";
import { findWalls, mergeTwins, TWIN_MAX } from "./planpdf.mjs";
import { score } from "./planpdf-adu-bench.mjs";

const W = 600, H = 400;
/** A page in sheet points (y up) placed one point to one grid inch. */
function page(lines) {
  const segs = [];
  for (const [x0, y0, x1, y1] of lines) segs.push(x0, H - y0, x1, H - y1);
  return { box: [0, 0, W, H], rotate: 0, segs, paint: [], curve: [], runs: [] };
}
const TRACE = { x: 0, y: 0, w: W, h: H };
const BOX = { x0: 50, y0: 50, x1: 400, y1: 200 };
const wall = (x0, y0, x1, y1, t = 6) => ({ a: { x: x0, y: y0 }, b: { x: x1, y: y1 }, thickness: t });

test("an exterior wall drawn with four lines comes in once", () => {
  // finish 100, sheathing 101, stud face 105.5, gypsum 107: the pairing takes
  // 100 with 105.5 (centre 102.75) and 101 with 107 (centre 104), 1.25 in apart
  const lines = [[100, 100, 340, 100], [100, 101, 340, 101], [100, 105.5, 340, 105.5], [100, 107, 340, 107]];
  const r = /** @type {any} */ (findWalls(page(lines), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.equal(r.walls.length, 1, JSON.stringify(r.walls));
  const [w] = r.walls;
  assert.equal(Math.abs(w.b.x - w.a.x), 240);
  assert.ok(w.a.y >= 102.75 && w.a.y <= 104, JSON.stringify(w));
});

test("the longer wall keeps its line and stretches over the shorter's ends", () => {
  const walls = [wall(100, 100, 300, 100), wall(250, 101, 340, 101), wall(80, 99.5, 200, 99.5)];
  mergeTwins(walls);
  assert.equal(walls.length, 1);
  assert.deepEqual(walls[0], wall(80, 100, 340, 100));
});

test("a plumbing chase stays two walls", () => {
  // the pair across the chase's outer faces (centre 105.5, 11 in) and one of its
  // thin walls (centre 101.5) are 4 in apart: more than TWIN_MAX
  const walls = [wall(100, 105.5, 200, 105.5, 11), wall(100, 101.5, 200, 101.5, 3)];
  mergeTwins(walls);
  assert.equal(walls.length, 2);
  assert.ok(4 > TWIN_MAX);
});

test("walls that only touch end to end, cross, or overlap under half stay apart", () => {
  const walls = [
    wall(100, 100, 200, 100), wall(200, 100, 300, 100), // in line, end to end
    wall(150, 50, 150, 150), // crossing
    wall(260, 101, 360, 101), // 40 of 100 in alongside the second
  ];
  mergeTwins(walls);
  assert.equal(walls.length, 4);
});

test("score: recall, second copies and false length by hand", () => {
  const truth = [{ a: { x: 0, y: 0 }, b: { x: 120, y: 0 } }, { a: { x: 0, y: 0 }, b: { x: 0, y: 60 } }];
  const found = [
    { a: { x: 0, y: 1 }, b: { x: 120, y: 1 } }, // the first wall, 1 in off
    { a: { x: 60, y: -1 }, b: { x: 120, y: -1 } }, // a second copy of half of it
    { a: { x: 0, y: 0 }, b: { x: 0, y: 30 } }, // half the second wall
    { a: { x: 50, y: 40 }, b: { x: 50, y: 64 } }, // on no wall
  ];
  const s = score(found, truth);
  assert.equal(s.truthLen, 180);
  assert.equal(s.covered, 150);
  assert.equal(s.doubled, 60);
  assert.equal(s.falseLen, 24);
  assert.equal(s.foundLen, 234);
  assert.deepEqual(s.walls.map((w) => [w.covered, w.copies]), [[1, 2], [0.5, 1]]);
});
