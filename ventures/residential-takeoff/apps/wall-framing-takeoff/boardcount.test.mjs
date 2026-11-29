import { test } from "node:test";
import assert from "node:assert/strict";
import { boardCount, optimizeStock } from "./engine.mjs";

// boardCount skips optimizeStock when first fit decreasing meets the trivial bound; its count must
// be optimizeStock's on every cut list, whichever way it answers.
function rng(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
const full = (lengths, board, kerf) => optimizeStock(lengths.map((length) => ({ length, qty: 1 })), [{ length: board, price: 1 }], kerf).bars.length;

test("boardCount is optimizeStock's bar count on 600 random cut lists (both branches taken)", () => {
  const r = rng(20261129);
  let shortcut = 0;
  for (let n = 0; n < 600; n++) {
    const board = [96, 120, 144][n % 3];
    const kerf = [0.125, 0, 0.25][Math.floor(n / 3) % 3];
    const count = 1 + Math.floor(r() * 18);
    // whole sixteenths and odd fractions, short offcuts and pieces near the board's length
    const lengths = Array.from({ length: count }, () => (r() < 0.5 ? Math.round(r() * board * 16) / 16 : r() * board) || 1);
    const got = boardCount(lengths, board, kerf);
    assert.equal(got, full(lengths, board, kerf), `board ${board}, kerf ${kerf}, ${lengths.join(", ")}`);
    const w = lengths.map((l) => Math.ceil(l * 16 - 1e-6) + Math.round(kerf * 16));
    if (got === Math.ceil(w.reduce((a, b) => a + b, 0) / (Math.floor(board * 16 + 1e-6) + Math.round(kerf * 16)))) shortcut++;
  }
  assert.ok(shortcut > 100 && shortcut < 600, `bound met on ${shortcut} of 600: both branches must run`);
});

test("boardCount: no pieces is no boards; a piece longer than the board throws optimizeStock's message", () => {
  assert.equal(boardCount([], 96, 0.125), 0);
  assert.equal(boardCount([96], 96, 0.125), 1);
  assert.throws(() => boardCount([40, 97], 96, 0.125), /longer than every board/);
});
