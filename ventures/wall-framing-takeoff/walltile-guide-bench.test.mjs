// Pins every figure the shower and wall tile takeoff guide quotes
// (docs/posts/2026-11-29-shower-and-wall-tile-takeoff-tiles-thinset-grout-backer-board-and-membrane.md),
// and checks the paid copy in ventures/residential-takeoff gives the same order.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { run } from "./walltile-guide-bench.mjs";

const out = await run();
const row = (k) => { const g = out.grid[k]; return [g.noWaste, g.layoutTiles, g.areaTiles, g.tiles, g.basis, g.cutWastePct]; };

test("the waste table: cuts alone cost 2 to 7% on small tile, 10 to 15% on 12 x 24", () => {
  assert.deepEqual(row("tub 3x6"), [452, 466, 497, 497, "area", 3.2]);
  assert.deepEqual(row("tub 4x12"), [173, 178, 191, 191, "area", 3]);
  assert.deepEqual(row("tub 12x24"), [30, 34, 33, 34, "layout", 15.1]);
  assert.deepEqual(row("tub 2x2 mosaic"), [2032, 2070, 2235, 2235, "area", 1.9]);
  assert.deepEqual(row("shower 3x6"), [648, 682, 712, 712, "area", 5.4]);
  assert.deepEqual(row("shower 12x24"), [43, 47, 47, 47, "area", 11]);
  assert.deepEqual(row("splash 3x6"), [181, 192, 199, 199, "area", 6.3]);
  assert.deepEqual(row("splash 4x12"), [70, 74, 77, 77, "area", 7.1]);
  assert.deepEqual(row("splash 12x24"), [12, 13, 13, 13, "area", 10]);
  for (const g of Object.values(out.grid)) assert.equal(g.tiles, Math.max(g.areaTiles, g.layoutTiles));
});

test("the worked jobs", () => {
  assert.deepEqual(out.tub, { sqFt: 60, grossSqFt: 60, tiles: 497, thinsetBags: 1, groutLb: 9.4, groutBags: 1, backerSheets: 5, screws: 90, screwBoxes: 1, membraneGallons: 0, trimPieces: 0, cost: null });
  assert.deepEqual(out.shower, { sqFt: 86, grossSqFt: 88, tiles: 47, thinsetBags: 3, groutLb: 3.5, groutBags: 1, backerSheets: 7, screws: 126, screwBoxes: 2, membraneGallons: 2, trimPieces: 0, cost: null });
  assert.equal(out.showerVertical, 47);
  assert.equal(out.splash.tiles, 199);
  assert.equal(out.splash.backerSheets, 0);
  assert.equal(out.splashDiagonal.tiles, 241);
});

test("grout per 100 sq ft rises as the tile shrinks", () => {
  assert.deepEqual(out.grout, { "12x24 1/8": 4, "3x6 1/8": 15.7, "3x6 1/16": 8, "4x4 1/16": 6.4, "2x2 mosaic 1/16": 12.6, "1x1 mosaic 1/16": 24.5 });
});

test("edge trim on the tub: 22 ft of edge, 4 pieces of 8 ft", () => {
  assert.deepEqual(out.trim, { inches: 264, pieces: 4 });
});

const paid = fileURLToPath(new URL("../residential-takeoff/apps/wall-framing-takeoff/walltile.mjs", import.meta.url));
test("the paid copy orders every job the same", { skip: !existsSync(paid) && "paid copy not in this checkout" }, async () => {
  assert.deepEqual(await run("../residential-takeoff/apps/wall-framing-takeoff"), out);
});
