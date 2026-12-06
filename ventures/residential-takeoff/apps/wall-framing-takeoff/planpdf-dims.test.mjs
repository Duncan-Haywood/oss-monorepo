// Dimension and leader lines in a box round the floor plan. On the Escondido
// ADU permit set (docs/plan-pdf-adu-sheet.md) they were the largest share of
// what findWalls found that is not a wall: a dimension line beside an exterior
// wall, a keynote leader down the cabinets. `dimensionLines` now drops a line
// that ends in a tick or an arrowhead at both ends, or in an arrowhead at
// either, before the face pairing. Made-up sheets only: the real sheet's host
// refused this session, so its count waits for a re-bench.
import { test } from "node:test";
import assert from "node:assert/strict";
import { findWalls, lineEnds, dimensionLines } from "./planpdf.mjs";

const W = 600, H = 400;
/** A page in sheet points (y up) placed one point to one grid inch; `arcs` are flagged as curve pieces. */
function page(lines, arcs = []) {
  const segs = [], curve = [];
  for (const [x0, y0, x1, y1] of lines) { segs.push(x0, H - y0, x1, H - y1); curve.push(false); }
  for (const [x0, y0, x1, y1] of arcs) { segs.push(x0, H - y0, x1, H - y1); curve.push(true); }
  return { box: [0, 0, W, H], rotate: 0, segs, paint: [], curve, runs: [] };
}
const TRACE = { x: 0, y: 0, w: W, h: H };
const BOX = { x0: 50, y0: 50, x1: 400, y1: 250 };
const pt = (x, y) => ({ x, y });
const ln = ([x0, y0, x1, y1]) => ({ a: pt(x0, y0), b: pt(x1, y1) });
const mark = (q) => ({ ...ln(q), curve: false });
const key = (w) => {
  const k = [w.a.x, w.a.y, w.b.x, w.b.y].map((v) => Math.round(v * 16) / 16);
  return k[0] > k[2] || (k[0] === k[2] && k[1] > k[3]) ? [k[2], k[3], k[0], k[1]] : k;
};
const sorted = (walls) => walls.map(key).sort((p, q) => p[1] - q[1] || p[0] - q[0]);

/** a 45 degree architectural tick through (x, y), 6 in long */
const tick = (x, y) => [x - 2.1, y - 2.1, x + 2.1, y + 2.1];
/** an open arrowhead with its tip at (x, y), pointing the way (dx, dy) */
const arrow = (x, y, dx, dy) => {
  const L = 5, s = Math.tan(20 * Math.PI / 180) * L;
  return [[x, y, x - dx * L - dy * s, y - dy * L + dx * s], [x, y, x - dx * L + dy * s, y - dy * L - dx * s]];
};

// a 20 ft wall, faces 6 in apart
const WALL = [[100, 100, 340, 100], [100, 106, 340, 106]];
// two dimension strings stacked 8 in apart above it (an overall and a detail
// string), ticks where they meet their extension lines, which stop 3 in short
// of the wall and run 4 in past the outer string
const DIMS = [
  [100, 78, 340, 78], [100, 70, 340, 70],
  tick(100, 78), tick(340, 78), tick(100, 70), tick(340, 70),
  [100, 66, 100, 97], [340, 66, 340, 97],
];

test("two stacked dimension strings no longer come in as a wall between them", () => {
  const off = /** @type {any} */ (findWalls(page([...WALL, ...DIMS]), TRACE, BOX, { dimensions: false }));
  assert.ok(off.ok, off.error);
  assert.deepEqual(sorted(off.walls), [[100, 74, 340, 74], [100, 103, 340, 103]], "the false wall this fixes");
  const r = /** @type {any} */ (findWalls(page([...WALL, ...DIMS]), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.deepEqual(sorted(r.walls), [[100, 103, 340, 103]]);
  assert.equal(r.dims, 2);
});

test("a dimension line that runs a few inches past its ticks is still one", () => {
  const lines = [...WALL, [96, 78, 344, 78], [96, 70, 344, 70], tick(100, 78), tick(340, 78), tick(100, 70), tick(340, 70)];
  const r = /** @type {any} */ (findWalls(page(lines), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.deepEqual(sorted(r.walls), [[100, 103, 340, 103]]);
});

test("a dimension line with arrowheads instead of ticks", () => {
  const lines = [...WALL, [100, 78, 340, 78], [100, 70, 340, 70],
    ...arrow(100, 78, -1, 0), ...arrow(340, 78, 1, 0), ...arrow(100, 70, -1, 0), ...arrow(340, 70, 1, 0)];
  const r = /** @type {any} */ (findWalls(page(lines), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.deepEqual(sorted(r.walls), [[100, 103, 340, 103]]);
  assert.equal(r.dims, 2);
});

test("a keynote leader alongside a counter edge is not a wall", () => {
  // the leader's arrow is on its left end; the counter edge 7 in below it is a plain line
  const lines = [...WALL, [150, 180, 300, 180], [150, 187, 300, 187], ...arrow(150, 180, -1, 0)];
  const off = /** @type {any} */ (findWalls(page(lines), TRACE, BOX, { dimensions: false }));
  assert.equal(off.walls.length, 2);
  const r = /** @type {any} */ (findWalls(page(lines), TRACE, BOX));
  assert.deepEqual(sorted(r.walls), [[100, 103, 340, 103]]);
  assert.equal(r.dims, 1);
});

test("real walls are kept: a hatched band, corners and tees, a door's swing arc at a jamb", () => {
  // an L of walls: the 20 ft wall, a 10 ft wall down from its left end, a tee
  // partition at x = 220, and 45 degree hatch strokes across the band whose
  // ends sit on the faces (the poché Revit prints)
  const walls = [
    ...WALL,
    [100, 100, 100, 220], [106, 106, 106, 220],
    [217, 106, 217, 220], [223, 106, 223, 220],
  ];
  const hatch = [];
  for (let x = 106; x < 334; x += 6) hatch.push([x, 100, x + 6, 106]);
  // a 30 in door's arc drawn as chords, from the jamb at (223, 190) round to the leaf's tip
  const arcs = [];
  for (let k = 0; k < 6; k++) {
    const t0 = (k / 6) * Math.PI / 2, t1 = ((k + 1) / 6) * Math.PI / 2;
    arcs.push([223 + 30 * Math.sin(t0), 220 - 30 * Math.cos(t0), 223 + 30 * Math.sin(t1), 220 - 30 * Math.cos(t1)]);
  }
  const plain = /** @type {any} */ (findWalls(page([...walls, ...hatch], arcs), TRACE, BOX, { dimensions: false }));
  const r = /** @type {any} */ (findWalls(page([...walls, ...hatch], arcs), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.equal(r.dims, 0);
  assert.deepEqual(sorted(r.walls), sorted(plain.walls));
  assert.equal(r.walls.length, 3);
});

test("an extension line in line with a side wall's outer face does not take the face with it", () => {
  // dimensions on two sides: each extension line runs on in line with the
  // side wall's outer face (x = 100), with a 3 in gap, and is ticked at its
  // outer end only; the face between them has no tick of its own
  const lines = [
    ...WALL, [100, 100, 100, 220], [106, 106, 106, 220], [100, 220, 340, 220], [106, 214, 340, 214],
    [100, 60, 100, 97], tick(100, 64), [100, 223, 100, 240], tick(100, 236),
  ];
  const r = /** @type {any} */ (findWalls(page(lines), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.equal(r.dims, 0);
  assert.equal(r.walls.length, 3);
});

test("lineEnds reads ticks and arrowheads only at the ends", () => {
  const l = ln([0, 0, 100, 0]);
  assert.deepEqual(lineEnds(l, [mark(tick(0, 0)), mark(tick(100, 0))]), ["tick", "tick"]);
  // a tick across the middle (a chained dimension's inner witness) ends nothing
  assert.deepEqual(lineEnds(l, [mark(tick(50, 0))]), [null, null]);
  // a stroke touching the line without crossing it (a hatch end on a face)
  assert.deepEqual(lineEnds(l, [mark([0, 0, 4, 4]), mark([100, 0, 96, -4])]), [null, null]);
  // a perpendicular line through the end (a corner) is not a tick
  assert.deepEqual(lineEnds(l, [mark([0, -3, 0, 3])]), [null, null]);
  // an arrowhead needs a stroke on each side of the line
  const [s1, s2] = arrow(100, 0, 1, 0);
  assert.deepEqual(lineEnds(l, [mark(s1)]), [null, null]);
  assert.deepEqual(lineEnds(l, [mark(s1), mark(s2)]), [null, "arrow"]);
  // curve pieces are never terminators
  assert.deepEqual(lineEnds(l, [{ ...ln(tick(0, 0)), curve: true }, { ...ln(tick(100, 0)), curve: true }]), [null, null]);
  // a tick longer than half a short line is a crossing line, not its end
  assert.deepEqual(lineEnds(ln([0, 0, 20, 0]), [mark([-6, -6, 6, 6]), mark([14, -6, 26, 6])]), [null, null]);
});

test("dimensionLines keeps a line with a tick at one end only", () => {
  const lines = [ln([0, 0, 100, 0]), ln([0, 20, 100, 20])];
  const marks = [mark(tick(0, 0)), mark(tick(0, 20)), mark(tick(100, 20))];
  assert.deepEqual([...dimensionLines(lines, marks)], [1]);
});
