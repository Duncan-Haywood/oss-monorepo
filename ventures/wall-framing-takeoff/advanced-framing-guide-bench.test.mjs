// Pins the figures the advanced framing takeoff guide quotes
// (docs/posts/2026-11-29-advanced-framing-takeoff-24-inch-studs-two-stud-corners-ladder-tees-single-top-plate.md),
// and checks that the paid copy in ventures/residential-takeoff gives the same answers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { load, run } from "./advanced-framing-guide-bench.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const free = here.includes("/residential-takeoff/") ? "../../../wall-framing-takeoff/" : "./";
const paid = here.includes("/residential-takeoff/") ? "./" : "../residential-takeoff/apps/wall-framing-takeoff/";

/** case: [wall height, pieces, boards, cost, % vs standard, studs, ladder blocks, plates, ties, nails, framing %, wall R, opaque UA] */
const PINNED = {
  standard: [97.125, 345, 253, 2384.44, 0, 131, 0, 51, 0, 1871, 25.6, 11.8, 80.6],
  at24: [97.125, 287, 210, 2039.92, -14.4, 89, 0, 51, 0, 1643, 22.5, 12.3, 77.6],
  corners: [97.125, 341, 249, 2353.56, -1.3, 131, 0, 51, 0, 1851, 25.1, 11.9, 80.2],
  tees: [97.125, 353, 248, 2291.8, -3.9, 131, 24, 51, 0, 1886, 24.6, 12, 79.7],
  cornersTees: [97.125, 349, 244, 2260.92, -5.2, 131, 24, 51, 0, 1866, 24.2, 12, 79.3],
  single: [95.625, 329, 238, 2173.88, -8.8, 131, 0, 35, 20, 1695, 24.2, 12, 77.9],
  singleSameHeight: [97.125, 334, 228, 2225.72, -6.7, 131, 0, 35, 20, 1715, 24, 12, 79.1],
  all16: [95.625, 333, 226, 2048.04, -14.1, 131, 24, 35, 20, 1691, 22.8, 12.2, 76.6],
  all24: [95.625, 275, 178, 1717.24, -28, 89, 24, 35, 20, 1460, 19.9, 12.7, 73.8],
  all24SameHeight: [97.125, 279, 168, 1752, -26.5, 89, 24, 35, 20, 1476, 19.7, 12.7, 75],
};
const FIELDS = ["wallHeight", "pieces", "boards", "cost", "vsStandard", "studs", "ladder", "plates", "ties", "nails", "framingFraction", "effectiveR", "opaqueUA"];

test("advanced framing guide: every quoted figure", async () => {
  const rows = run(await load(free));
  for (const [name, want] of Object.entries(PINNED)) {
    const got = FIELDS.map((f) => rows[name][f]);
    assert.deepEqual(got, want, name);
  }
});

test("advanced framing guide: the corner and tee counts behind the details", async () => {
  const rows = run(await load(free));
  assert.equal(rows.standard.corner, 8);
  assert.equal(rows.corners.corner, 4);
  assert.equal(rows.standard.tee, 16);
  assert.equal(rows.tees.tee, 0);
  // keeping the ceiling height under one top plate: the wall is back to 97-1/8 in and the stud is 94-1/8 in
  assert.equal(rows.singleSameHeight.wallHeight, rows.standard.wallHeight);
  assert.equal(rows.single.wallHeight, rows.standard.wallHeight - 1.5);
});

test("advanced framing guide: the paid copy gives the same answers", { skip: !existsSync(new URL(paid + "engine.mjs", import.meta.url)) }, async () => {
  assert.deepEqual(run(await load(paid)), run(await load(free)));
});
