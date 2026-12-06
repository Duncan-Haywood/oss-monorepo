// A patio or entry slab drawn in line with an exterior wall's outer face: the
// face merge (runs on one line joined across gaps up to 15 in) makes the face
// and the slab's edge one run, and the pair's averaged ends then carried the
// wall half the slab's length past the building's corner. On the VA Small House
// prototype (docs/plan-pdf-real-sheet.md) this was 3 false finds on each page.
// pairDoubleLines' `capOverhang` (set by findWalls) now stops a face that runs
// on more than the wall's thickness past the other face's end, one thickness
// past it, which is where a mitred corner's outer face ends anyway. Made-up
// sheets only: the real sheet's host refused this session (see the doc).
import { test } from "node:test";
import assert from "node:assert/strict";
import { findWalls } from "./planpdf.mjs";
import { pairDoubleLines } from "./dxf.mjs";

const W = 600, H = 400;
/** A page in sheet points (y up) placed one point to one grid inch. */
function page(lines) {
  const segs = [];
  for (const [x0, y0, x1, y1] of lines) segs.push(x0, H - y0, x1, H - y1);
  return { box: [0, 0, W, H], rotate: 0, segs, paint: [], curve: [], runs: [] };
}
const TRACE = { x: 0, y: 0, w: W, h: H };
const BOX = { x0: 20, y0: 20, x1: 520, y1: 320 };
// a 20 x 15 ft building, 6 in walls, mitred corners: outer faces on 100..340 x
// 100..280, inner faces on 106..334 x 106..274
const BUILDING = [
  [100, 100, 340, 100], [340, 100, 340, 280], [340, 280, 100, 280], [100, 280, 100, 100],
  [106, 106, 334, 106], [334, 106, 334, 274], [334, 274, 106, 274], [106, 274, 106, 106],
];
// a 10 x 5 ft patio slab off the bottom right corner, its near edge drawn on
// in line with the bottom wall's outer face (touching it, or 8 in off it)
const slab = (gap) => [[340 + gap, 100, 460, 100], [460, 100, 460, 40], [460, 40, 340, 40]];
const key = (w) => [w.a.x, w.a.y, w.b.x, w.b.y].map((v) => Math.round(v * 16) / 16);
const sorted = (walls) => walls.map((w) => {
  const k = key(w);
  return k[0] > k[2] || (k[0] === k[2] && k[1] > k[3]) ? [k[2], k[3], k[0], k[1]] : k;
}).sort((p, q) => p[1] - q[1] || p[0] - q[0]);

test("the building alone: four walls on the faces' centre, corner to corner", () => {
  const r = /** @type {any} */ (findWalls(page(BUILDING), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.deepEqual(sorted(r.walls), [[103, 103, 337, 103], [103, 103, 103, 277], [337, 103, 337, 277], [103, 277, 337, 277]]);
});

for (const gap of [0, 8]) {
  test(`a slab edge ${gap ? `${gap} in off` : "drawn on from"} the outer face no longer carries the wall past the corner`, () => {
    const r = /** @type {any} */ (findWalls(page([...BUILDING, ...slab(gap)]), TRACE, BOX));
    assert.ok(r.ok, r.error);
    assert.deepEqual(sorted(r.walls), [[103, 103, 337, 103], [103, 103, 103, 277], [337, 103, 337, 277], [103, 277, 337, 277]], JSON.stringify(r.walls));
  });
}

test("findWalls' capOverhang: false (the bench's A/B switch) carries the wall on past the corner again", () => {
  const r = /** @type {any} */ (findWalls(page([...BUILDING, ...slab(0)]), TRACE, BOX, { capOverhang: false }));
  assert.ok(r.ok, r.error);
  const bottom = sorted(r.walls).find((k) => k[1] === 103 && k[3] === 103);
  assert.ok(bottom && bottom[2] > 337, JSON.stringify(r.walls));
});

const seg = ([x0, y0, x1, y1]) => ({ layer: "walls", a: { x: x0, y: y0 }, b: { x: x1, y: y1 } });
const O = { minT: 2.5, maxT: 14, angTol: 0.5 * Math.PI / 180 };

test("without the cap (the DXF import's pairing) the merged run still carries the wall on", () => {
  const r = pairDoubleLines([[100, 100, 340, 100], [340, 100, 460, 100], [106, 106, 334, 106]].map(seg), O);
  assert.equal(r.pairs, 1);
  assert.deepEqual(key(r.segs[0]), [103, 103, 397, 103], "half the 120 in slab edge added");
  const c = pairDoubleLines([[100, 100, 340, 100], [340, 100, 460, 100], [106, 106, 334, 106]].map(seg), { ...O, capOverhang: true });
  assert.deepEqual(key(c.segs[0]), [103, 103, 337, 103]);
});

test("the cap works at either end, on either face, with the faces drawn either way", () => {
  // the inner face is the long one here, running 50 in past both of the outer face's ends
  const cases = [
    [[150, 100, 300, 100], [100, 106, 350, 106]],
    [[300, 100, 150, 100], [100, 106, 350, 106]],
    [[150, 100, 300, 100], [350, 106, 100, 106]],
  ];
  for (const lines of cases) {
    const r = pairDoubleLines(lines.map(seg), { ...O, capOverhang: true });
    assert.equal(r.pairs, 1);
    const [k] = sorted([r.segs[0]]);
    assert.deepEqual(k, [147, 103, 303, 103], JSON.stringify(lines));
  }
});

test("a mitred corner's overhang (the thickness) and a butt joint's (none) are left alone", () => {
  for (const lines of [
    [[100, 100, 340, 100], [106, 106, 334, 106]],
    [[100, 100, 340, 100], [100, 106, 340, 106]],
    [[100, 100, 340, 100], [100, 108, 333, 108]], // 8 in apart, a 7 in overhang: under thickness + 1 in
  ]) {
    const a = pairDoubleLines(lines.map(seg), O), b = pairDoubleLines(lines.map(seg), { ...O, capOverhang: true });
    assert.deepEqual(b.segs, a.segs, JSON.stringify(lines));
  }
});
