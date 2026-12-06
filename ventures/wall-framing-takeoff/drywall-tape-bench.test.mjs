// Pins every figure how-much-drywall-tape-and-mud.html quotes to drywall-tape-bench.mjs: a change to
// drywall.mjs that moves a seam, an angle or a corner fails here, and so does a page that drifts from the bench.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { table, span, longSheetSaving, rowHtml } from "./drywall-tape-bench.mjs";
import { samplePlan } from "./engine.mjs";

const html = readFileSync(new URL("./how-much-drywall-tape-and-mud.html", import.meta.url), "utf8");
const rows = table();
const pick = (/** @type {string} */ house, /** @type {number} */ height, /** @type {number} */ sheetLength) => /** @type {any} */ (rows.find((r) => r.house === house && r.height === height && r.sheetLength === sheetLength));

test("every table row is the bench's row, and the tape is the sum of its parts", () => {
  assert.equal(rows.length, 20);
  for (const r of rows) {
    assert.ok(html.includes(rowHtml(r)), rowHtml(r));
    assert.equal(r.tapeFt, r.seamFt + r.angleFt + r.insideFt);
  }
});

test("tape per 1,000 sq ft spans 316 to 477, and each claim on the page holds", () => {
  assert.deepEqual(span(rows), { lo: 316, hi: 477 });
  assert.ok(html.includes("Tape ran 316 to 477 ft per 1,000 sq ft of board."));
  const shells = (/** @type {number} */ h, /** @type {number} */ sl) => span(rows.filter((r) => !r.partitions && r.height === h && r.sheetLength === sl));
  assert.deepEqual(shells(96, 96), { lo: 359, hi: 373 });
  assert.deepEqual(shells(108, 96), { lo: 404, hi: 418 });
  assert.deepEqual(shells(96, 144), { lo: 316, hi: 334 });
  assert.ok(html.includes("359 to 373 ft per 1,000 sq ft at 8 ft and 404 to 418 ft at 9 ft"));
  const s = longSheetSaving();
  assert.equal(Math.min(...s.map((x) => x.pct)), 7);
  assert.equal(Math.max(...s.map((x) => x.pct)), 14);
  assert.equal(Math.min(...s.map((x) => x.ft)), 76);
  assert.equal(Math.max(...s.map((x) => x.ft)), 202);
  assert.ok(html.includes("12 ft sheets saved 7 to 14% of the tape.</strong> Fewer butt joints: 76 to 202 ft less"));
});

test("the house with partitions: tape, rolls, bead and compound at the default rate", () => {
  const h = pick("40 x 28 ft with partitions", 96, 96), h12 = pick("40 x 28 ft with partitions", 96, 144), h9 = pick("40 x 28 ft with partitions", 108, 96);
  assert.deepEqual([h.netSqFt, h.tapeFt, h12.tapeFt, h.insideFt, h.angleFt, h.per1000], [3103, 1282, 1178, 160, 287, 413]);
  assert.deepEqual([h.rolls500, h12.rolls500, h.rolls250, h12.rolls250], [3, 3, 6, 5]);
  assert.deepEqual([h.beadFt, h.beadSticks, h.compoundGal, h.pails, h9.compoundGal, h9.pails], [238, 33, 34.2, 8, 37.3, 9]);
  assert.equal(h9.per1000, 477);
  const openings = samplePlan().walls.reduce((t, w) => t + (w.openings || []).length, 0);
  assert.equal(openings, 12);
  assert.ok(html.includes("twelve doors and windows"));
  assert.ok(html.includes("34.2 gal (8 pails) at 8 ft and 37.3 gal (9 pails) at 9 ft"));
  // the FAQ and its schema copy say the same thing
  assert.equal(html.split("came to 1,282 ft with 4 x 8 sheets and 1,178 ft with 4 x 12").length - 1, 2);
  const shell = pick("36 x 60 ft shell", 96, 96), shell12 = pick("36 x 60 ft shell", 96, 144);
  assert.deepEqual([shell.tapeFt, shell12.tapeFt], [1328, 1136]);
});
