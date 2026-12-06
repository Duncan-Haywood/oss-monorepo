// A closet's 2 ft return beside a bypass door (2026-12-06, second-drafter-sheet).
// On the County of San Diego's Plan C sheet (planpdf-sdc-bench.mjs,
// docs/plan-pdf-sdc-sheet.md) bedroom 1's closet front is a 24 in return, an
// 8 ft bypass door and a 26 in return. findWalls dropped every pair under 2 ft
// (a jamb, a text mask), so the left return went, the door was never bridged
// and the 149 in wall came in as a 26 in stub. Now a pair 1 to 2 ft long is
// kept when one end lands on a wall already found and a wall of its thickness
// lies in line a door's width away; it then stays only if the gap is bridged.
// Made-up pages in sheet points placed one point to one grid inch, built the
// way planpdf-doors.test.mjs builds them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { findWalls } from "./planpdf.mjs";

const W = 600, H = 500;
const TRACE = { x: 0, y: 0, w: W, h: H };
const BOX = { x0: 20, y0: 20, x1: 580, y1: 480 };

/** @param {number[][]} lines straight pieces [x0, y0, x1, y1] in grid inches */
function page(lines) {
  const segs = [], curve = [];
  for (const [x0, y0, x1, y1] of lines) { segs.push(x0, H - y0, x1, H - y1); curve.push(false); }
  return { box: [0, 0, W, H], rotate: 0, segs, paint: [], curve, runs: [] };
}

/** A horizontal wall piece at centre y, `t` thick, from x0 to x1, its ends closed. */
const hpiece = (x0, x1, y, t = 4) => [[x0, y - t / 2, x1, y - t / 2], [x0, y + t / 2, x1, y + t / 2], [x0, y - t / 2, x0, y + t / 2], [x1, y - t / 2, x1, y + t / 2]];
/** A vertical wall piece at centre x, `t` thick, from y0 to y1. */
const vpiece = (x, y0, y1, t = 6) => [[x - t / 2, y0, x - t / 2, y1], [x + t / 2, y0, x + t / 2, y1], [x - t / 2, y0, x + t / 2, y0], [x - t / 2, y1, x + t / 2, y1]];
/** Two bypass door panels in the gap from x0 to x1 on the wall at y: each half the gap, one either side of the centre line. */
const bypass = (x0, x1, y) => { const m = (x0 + x1) / 2; return [[x0, y - 1, m + 4, y - 1], [m - 4, y + 1, x1, y + 1]]; };

// an exterior wall at x = 100 (6 in), a 4 in partition at x = 300, and the
// closet front at y = 250 between them: a 20 in return off the exterior wall's
// inside face (103 to 123; a pair of 2 ft or more was always kept), a 100 in
// bypass door, and a 75 in piece (223 to 298)
const EXT = vpiece(100, 50, 400), PART = vpiece(300, 50, 400, 4);

test("a 2 ft return off a wall, across a bypass door from the rest of the closet front, comes in as one wall with the door", () => {
  const r = /** @type {any} */ (findWalls(page([...EXT, ...PART, ...hpiece(103, 123, 250), ...bypass(123, 223, 250), ...hpiece(223, 298, 250)]), TRACE, BOX));
  assert.ok(r.ok, r.error);
  const front = r.walls.filter((/** @type {any} */ w) => w.a.y === 250 && w.b.y === 250);
  assert.equal(front.length, 1, JSON.stringify(r.walls));
  const [w] = front;
  assert.deepEqual([Math.min(w.a.x, w.b.x), Math.max(w.a.x, w.b.x)], [100, 300]);
  const ops = r.openings.filter((/** @type {any} */ o) => r.walls[o.wall] === w);
  assert.equal(ops.length, 1, JSON.stringify(r.openings));
  assert.equal(ops[0].kind, "door");
  assert.equal(ops[0].width, 100);
  assert.equal(r.walls.length, 3);
});

test("the same short piece with no wall in line across a door's width stays dropped", () => {
  const r = /** @type {any} */ (findWalls(page([...EXT, ...PART, ...hpiece(103, 123, 250)]), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.equal(r.walls.length, 2, JSON.stringify(r.walls));
  assert.equal(r.openings.length, 0);
});

test("a short piece that touches no wall stays dropped, though a wall lies in line with it", () => {
  // 22 in off the exterior wall's face: its end is out of the join's reach
  const r = /** @type {any} */ (findWalls(page([...EXT, ...PART, ...hpiece(125, 145, 250), ...bypass(145, 223, 250), ...hpiece(223, 298, 250)]), TRACE, BOX));
  assert.ok(r.ok, r.error);
  const front = r.walls.filter((/** @type {any} */ w) => w.a.y === 250 && w.b.y === 250);
  assert.equal(front.length, 1, JSON.stringify(r.walls));
  assert.deepEqual([Math.min(front[0].a.x, front[0].b.x), Math.max(front[0].a.x, front[0].b.x)], [223, 300]);
  assert.equal(r.openings.length, 0);
});

test("a short pair of another thickness (casework against a wall) is not taken for a return", () => {
  // a 12 in deep counter end off the exterior wall, in line with the 4 in front
  const r = /** @type {any} */ (findWalls(page([...EXT, ...PART, ...hpiece(103, 123, 250, 12), ...bypass(123, 223, 250), ...hpiece(223, 298, 250)]), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.ok(!r.walls.some((/** @type {any} */ w) => Math.abs(w.thickness - 12) < 1), JSON.stringify(r.walls));
  assert.equal(r.openings.length, 0);
});
