// A wall that changes thickness with one face flush: a 2x6 plumbing wall run
// on as a 2x4, or an exterior wall furred out for part of its length. The plan
// draws it as one long face and two shorter faces at two spacings. The pairing
// took each face once, so the long face went to the thicker part and the
// thinner part was missed (docs/plan-pdf-real-sheet.md, "Still open").
// pairDoubleLines' `stepFaces`, which findWalls sets, now lets the long face
// pair again on the same side over the stretch it has not used, and ends both
// centre lines at the step. Made-up sheets only.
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
const BOX = { x0: 50, y0: 50, x1: 400, y1: 200 };
const seg = ([x0, y0, x1, y1]) => ({ layer: "walls", a: { x: x0, y: y0 }, b: { x: x1, y: y1 } });
const O = { minT: 2.5, maxT: 14, angTol: 0.5 * Math.PI / 180 };
const key = (w) => {
  const k = [w.a.x, w.a.y, w.b.x, w.b.y].map((v) => Math.round(v * 16) / 16);
  return k[0] > k[2] || (k[0] === k[2] && k[1] > k[3]) ? [k[2], k[3], k[0], k[1]] : k;
};
const sorted = (walls) => walls.map(key).sort((p, q) => p[0] - q[0] || p[1] - q[1]);

// a 20 ft wall: the outer face (y = 100) runs the whole length; the inner face
// is 6.5 in off for the first 10 ft (2x6 and two layers of drywall, about) and
// 4.5 in off for the rest, with the 2 in step at x = 220 too short to be read
const OUTER = [100, 100, 340, 100];
const THICK = [100, 106.5, 220, 106.5], THIN = [220, 104.5, 340, 104.5];

test("both parts of a stepped wall are found, each on its own centre line and thickness", () => {
  const r = /** @type {any} */ (findWalls(page([OUTER, THICK, THIN]), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.deepEqual(sorted(r.walls), [[100, 103.25, 220, 103.25], [220, 102.25, 340, 102.25]], JSON.stringify(r.walls));
  const byX = [...r.walls].sort((p, q) => Math.min(p.a.x, p.b.x) - Math.min(q.a.x, q.b.x));
  assert.deepEqual(byX.map((w) => w.thickness), [6.5, 4.5]);
  assert.equal(r.thin, 0);
  // the whole 20 ft is counted once: the two parts meet at the step, no overlap
  const len = r.walls.reduce((s, w) => s + Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y), 0);
  assert.equal(len, 240);
});

test("faces drawn either way, and the thin part first, give the same walls", () => {
  const flip = ([x0, y0, x1, y1]) => [x1, y1, x0, y0];
  for (const lines of [[flip(OUTER), THICK, THIN], [OUTER, flip(THICK), flip(THIN)], [THIN, THICK, OUTER]]) {
    const r = /** @type {any} */ (findWalls(page(lines), TRACE, BOX));
    assert.ok(r.ok, r.error);
    assert.deepEqual(sorted(r.walls), [[100, 103.25, 220, 103.25], [220, 102.25, 340, 102.25]], JSON.stringify(lines));
  }
});

test("before the change (no stepFaces) the thinner part was lost", () => {
  const lines = [OUTER, THICK, THIN].map(seg);
  const old = pairDoubleLines(lines, { ...O, capOverhang: true });
  assert.equal(old.pairs, 1);
  const now = pairDoubleLines(lines, { ...O, capOverhang: true, stepFaces: true });
  assert.equal(now.pairs, 2);
  assert.equal(now.single, 0);
});

test("a line on the face's other side never takes the stopped-off remainder", () => {
  // the outer face's partner stops 120 in short; a line 6 in outside the outer
  // face along that stretch (a slab edge, a dashed line) is not a second wall
  const r = pairDoubleLines([OUTER, THICK, [220, 94, 340, 94]].map(seg), { ...O, capOverhang: true, stepFaces: true });
  assert.equal(r.pairs, 1);
  assert.deepEqual(key(r.segs[0]), [100, 103.25, 223.25, 103.25]);
});

test("two partners on the same side that overlap along most of the face are not both taken", () => {
  // the inner face and a counter edge 3 in further in, both the wall's full
  // length: one wall, not two
  const r = pairDoubleLines([OUTER, [100, 106, 340, 106], [100, 109, 340, 109]].map(seg), { ...O, capOverhang: true, stepFaces: true });
  assert.equal(r.pairs, 1);
});

test("a building with one stepped wall: every corner still joins", () => {
  // 20 x 15 ft, 6 in walls, mitred corners; the bottom wall's right half is
  // 4 in thick, its inner face on y = 104, and the right wall's inner face runs down to it
  const lines = [
    [100, 100, 340, 100], [340, 100, 340, 280], [340, 280, 100, 280], [100, 280, 100, 100],
    [106, 106, 220, 106], [220, 104, 334, 104], [334, 104, 334, 274], [334, 274, 106, 274], [106, 274, 106, 106],
  ];
  const r = /** @type {any} */ (findWalls(page(lines), TRACE, { x0: 20, y0: 20, x1: 520, y1: 320 }));
  assert.ok(r.ok, r.error);
  assert.equal(r.walls.length, 5, JSON.stringify(r.walls));
  const s = sorted(r.walls);
  assert.deepEqual(s.find((k) => k[0] === 220), [220, 102, 337, 102]);
  assert.deepEqual(s.find((k) => k[2] === 220), [103, 103, 220, 103]);
});

test("on 500 seeded plans with one wall thickness, stepFaces changes nothing", () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const C = { ...O, capOverhang: true };
  for (let n = 0; n < 500; n++) {
    const t = [3.5, 4.5, 5.5, 6.5][Math.floor(rnd() * 4)];
    const w = 120 + Math.round(rnd() * 400), h = 120 + Math.round(rnd() * 300);
    const L = [[0, 0, w, 0], [w, 0, w, h], [w, h, 0, h], [0, h, 0, 0], [t, t, w - t, t], [w - t, t, w - t, h - t], [w - t, h - t, t, h - t], [t, h - t, t, t]];
    // partitions teeing into the top and bottom walls
    for (let i = Math.floor(rnd() * 3); i > 0; i--) { const x = 40 + Math.round(rnd() * (w - 80)); L.push([x, t, x, h - t], [x + t, t, x + t, h - t]); }
    const segs = L.map(seg);
    const ends = (r) => r.segs.map((s) => [s.a, s.b]);
    assert.deepEqual(ends(pairDoubleLines(segs, { ...C, stepFaces: true })), ends(pairDoubleLines(segs, C)), JSON.stringify(L));
  }
});

// Guards added 2026-12-06 after the Escondido ADU sheet (planpdf-adu-bench.mjs):
// without them the option added 8 false walls there (100.8 -> 115.0 ft of
// centre line on no wall, recall 99.6% -> 99.4%); with them, 103.5 ft and 99.6%.
test("a second partner of the same thickness is not a step", () => {
  // the inner face broken in two, both parts 4.5 in off: one thickness, so
  // the far face's second stretch is not paired as its own wall
  const r = pairDoubleLines([OUTER, [100, 104.5, 220, 104.5], [226, 104.5, 340, 104.5]].map(seg), { ...O, capOverhang: true, stepFaces: true });
  assert.ok(r.pairs <= 2);
  const thick = r.segs.slice(0, r.pairs).map((s) => /** @type {any} */ (s).thickness);
  assert.ok(thick.every((t) => t === 4.5));
  const steps = pairDoubleLines([OUTER, THICK, [220, 106.5 + 0.25, 340, 106.5 + 0.25]].map(seg), { ...O, capOverhang: true, stepFaces: true });
  assert.equal(steps.pairs, 1, "a 0.25 in difference is a drawing wobble, not a step");
});

test("a jump of 6 in or more is layered finish lines, not a step", () => {
  const r = pairDoubleLines([OUTER, [100, 103.5, 220, 103.5], [220, 112, 340, 112]].map(seg), { ...O, capOverhang: true, stepFaces: true });
  assert.equal(r.pairs, 1);
});

test("a short second stretch (a jamb or hatch line) is not a step", () => {
  // 12 in past the thick part: under stepMin (24 in)
  const r = pairDoubleLines([[100, 100, 232, 100], THICK, [220, 104.5, 232, 104.5]].map(seg), { ...O, capOverhang: true, stepFaces: true });
  assert.equal(r.pairs, 1);
  const lower = pairDoubleLines([[100, 100, 232, 100], THICK, [220, 104.5, 232, 104.5]].map(seg), { ...O, capOverhang: true, stepFaces: true, stepMin: 0 });
  assert.equal(lower.pairs, 2);
});
