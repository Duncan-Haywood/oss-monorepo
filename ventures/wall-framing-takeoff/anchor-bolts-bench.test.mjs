// Pins every figure how-many-anchor-bolts.html quotes to anchor-bolts-bench.mjs: a change to
// foundation.mjs that moves a bolt count fails here, and so does a page that drifts from the bench.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { houses, pieceTable, sweep, pageRows, pieceRows, perimeterRule, perPiece } from "./anchor-bolts-bench.mjs";

const html = readFileSync(new URL("./how-many-anchor-bolts.html", import.meta.url), "utf8");

test("the rules by hand", () => {
  assert.equal(perimeterRule(24 * 12, 36 * 12), 20);
  assert.equal(perPiece(16 * 12), 4); // 12 in, then 72, 72, then 12 in from the far end: 4 bolts
  assert.equal(perPiece(12 * 12), 3);
  assert.equal(perPiece(8 * 12), 2);
  assert.equal(perPiece(16 * 12, 48), 5);
});

test("the house table and its claims equal the benchmark", () => {
  for (const row of pageRows()) assert.ok(html.includes(row), row);
  const h = houses();
  assert.deepEqual(h.map((x) => x.bolts), [30, 30, 40, 50]);
  assert.deepEqual(h.map((x) => x.perim6), [20, 23, 27, 32]);
  assert.deepEqual(h.map((x) => x.twelve), [30, 42, 42, 48]);
  for (const x of h) assert.equal(x.plateFeet, x.perimFt); // the plate runs the full outside of each wall
  assert.ok(html.includes("20 bolts for the 24 x 36 ft house that takes 30, and 32 for the 36 x 60 ft house that takes 50"));
  assert.ok(html.includes("30 on 16 ft plates and 42 on 12 ft plates"));
  assert.ok(html.includes("48 on 12 ft plates against 50 on 16 ft"));
  assert.deepEqual(h.map((x) => x.four - x.bolts), [10, 10, 10, 14]);
  assert.ok(html.includes("Going from 6 ft to 4 ft spacing added 10 to 14 bolts"));
});

test("the piece table equals the rule, and the engine agrees row by row", () => {
  for (const row of pieceRows()) assert.ok(html.includes(row), row);
  assert.deepEqual(pieceTable().map((r) => r.six), [2, 3, 3, 3, 4, 4, 4]);
});

test("the sweep equals the benchmark", () => {
  const s = sweep();
  assert.deepEqual([s.n, s.under, s.minShortPct, s.medianShortPct, s.maxShortPct], [3185, 3185, 20, 33, 54]);
  assert.deepEqual([s.pExact, s.pWithin2, s.pMin, s.pMax], [451, 1994, -7, 4]);
  assert.equal(html.split("short on all 3,185, by 20 to 54% (33% at the median)").length - 1, 3); // body, FAQ, FAQ schema
  assert.ok(html.includes("exact on 451 of 3,185 and within 2 bolts on 1,994, but it ran from 7 under to 4 over"));
});
