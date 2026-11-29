// faceCover: how much of a found wall's length its two faces are drawn along.
// findWalls drops a pair whose faces are drawn along less than 30% of it on
// either side. Measured on a real sheet (docs/plan-pdf-real-sheet.md), those
// pairs were door leaves, lines across door openings, shelving, a leader and
// a room fill's edge. These cases are made up, in grid inches.
import { test } from "node:test";
import assert from "node:assert/strict";
import { faceCover } from "./planpdf.mjs";

const seg = (x0, y0, x1, y1) => ({ a: { x: x0, y: y0 }, b: { x: x1, y: y1 } });
const WALL = seg(0, 0, 120, 0); // a 10 ft centre line along x

test("a wall drawn with both faces its whole length is fully covered", () => {
  assert.equal(faceCover(WALL, [seg(0, -3, 120, -3), seg(0, 3, 120, 3)]), 1);
});

test("a tee breaking one face for a few inches still leaves it well over the bar", () => {
  const c = faceCover(WALL, [seg(0, -3, 120, -3), seg(0, 3, 50, 3), seg(55, 3, 120, 3)]);
  assert.ok(Math.abs(c - 115 / 120) < 1e-9, String(c));
});

test("the smaller side counts: a lone line beside a dashed one is mostly undrawn", () => {
  // 6 in dashes every 24 in, a quarter drawn, the way a
  // clerestory boundary or an upper-cabinet outline is drawn
  const dashes = [];
  for (let x = 0; x + 6 <= 120; x += 24) dashes.push(seg(x, 4, x + 6, 4));
  const c = faceCover(WALL, [seg(0, -3, 120, -3), ...dashes]);
  assert.ok(Math.abs(c - 0.25) < 1e-9, String(c));
});

test("lines closer than a wall's half thickness are not its faces (a door leaf's two edges)", () => {
  // a leaf 1.8 in thick, its edges either side of the centre line
  assert.equal(faceCover(WALL, [seg(0, -0.9, 120, -0.9), seg(0, 0.9, 120, 0.9)]), 0);
});

test("faces on one side only, or lines across the wall, cover nothing on the other side", () => {
  assert.equal(faceCover(WALL, [seg(0, -3, 120, -3), seg(0, -6, 120, -6)]), 0);
  assert.equal(faceCover(WALL, [seg(0, -3, 120, -3), seg(60, -4, 60, 4)]), 0);
});

test("a face line past the wall's ends counts only along the wall, and a degenerate wall is 0", () => {
  assert.equal(faceCover(WALL, [seg(-50, -3, 200, -3), seg(-50, 3, 200, 3)]), 1);
  assert.equal(faceCover(seg(5, 5, 5, 5), [seg(0, -3, 120, -3)]), 0);
});

test("the same holds for a wall at an angle", () => {
  const k = Math.SQRT1_2, w = seg(0, 0, 100 * k, 100 * k);
  const off = (d) => seg(-d * k, d * k, 100 * k - d * k, 100 * k + d * k);
  assert.ok(Math.abs(faceCover(w, [off(3), off(-3)]) - 1) < 1e-9);
});
