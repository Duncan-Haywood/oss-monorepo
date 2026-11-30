// findWalls runs the face check (faceCover) inside the pairing, before a pair
// is taken, not after. On the VA Small House prototype's page 47
// (docs/plan-pdf-real-sheet.md) a switch symbol beside the Den's wall face
// paired with that face first; the pair was then dropped as mostly undrawn,
// but the face was already used up, so the Den's real wall was missed. This
// made-up page reproduces it: a 20 ft wall's two faces, the inner one broken
// off 40 in short (a door), and a dashed run 6 in outside the outer face whose
// eleven 6.1 in dashes every 21 in (a line under 6 in is skipped as a mark) merge into one 216 in run (gaps of 14.9 in), so
// it overlaps the outer face further than the inner face does (216 > 200 in)
// and is the first candidate. That pair's dashed side is drawn along 67 of 228 in (29%).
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
const OUTER = [100, 100, 340, 100], INNER = [140, 106, 340, 106];
const DASHES = [];
for (let x = 100; x <= 310; x += 21) DASHES.push([x, 94, x + 6.1, 94]);

test("a mostly undrawn pair no longer uses up a real wall's face", () => {
  const r = /** @type {any} */ (findWalls(page([OUTER, INNER, ...DASHES]), TRACE, BOX));
  assert.ok(r.ok, r.error);
  assert.equal(r.walls.length, 1, JSON.stringify(r.walls));
  const [w] = r.walls;
  assert.equal(w.a.y, 103);
  assert.equal(w.b.y, 103);
  // the outer face runs 40 in past the inner face's end; it is stopped one
  // thickness (6 in) past it, at 134, so the centre starts at 137 (capOverhang)
  assert.deepEqual([Math.min(w.a.x, w.b.x), Math.max(w.a.x, w.b.x)], [137, 340], JSON.stringify(w));
  assert.equal(r.thin, 1, "the dashed pair is turned down once");
  assert.ok(Math.abs(w.thickness - 6) < 1e-9, "the thickness is the accepted pair's, not the turned-down one's");
});

test("without the dashed run the wall is found the same way", () => {
  const r = /** @type {any} */ (findWalls(page([OUTER, INNER]), TRACE, BOX));
  assert.ok(r.ok);
  assert.equal(r.walls.length, 1);
  assert.equal(r.walls[0].a.y, 103);
  assert.equal(r.thin, 0);
});

test("pairDoubleLines without accept pairs as before (the DXF import's path)", () => {
  const seg = ([x0, y0, x1, y1]) => ({ layer: "walls", a: { x: x0, y: y0 }, b: { x: x1, y: y1 } });
  const lines = [OUTER, INNER, ...DASHES].map(seg);
  const o = { minT: 2.5, maxT: 14, angTol: 0.5 * Math.PI / 180 };
  const plain = pairDoubleLines(lines, o);
  assert.equal(plain.pairs, 1);
  assert.equal(plain.rejected, 0);
  assert.equal(plain.segs[0].a.y, 97, "greedy by overlap takes the dashed run first");
  const all = pairDoubleLines(lines, { ...o, accept: () => true });
  assert.deepEqual(all.segs, plain.segs);
  const none = pairDoubleLines(lines, { ...o, accept: () => false });
  assert.equal(none.pairs, 0);
  assert.equal(none.rejected, 3, "each of the three candidate pairs is asked once");
});
