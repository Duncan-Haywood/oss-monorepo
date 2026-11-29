import { test } from "node:test";
import assert from "node:assert/strict";
import { layoutWallTile, surfaceLayoutTiles, validateWallTile, wallTileText } from "./walltile.mjs";

// Tub surround by hand: three walls 60 x 72, 30 x 72 and 30 x 72 in, a 12 x 12 niche on the long wall.
const tub = { surfaces: [
  { name: "back", width: 60, height: 72, openings: [{ width: 12, height: 12 }] },
  { name: "left", width: 30, height: 72 }, { name: "right", width: 30, height: 72 },
] };

test("by hand: net area, tiles, thinset, grout", () => {
  // gross (4320 + 2160 + 2160) / 144 = 60 sq ft; niche 1 sq ft; net 59
  const p = layoutWallTile({ ...tub, tile: { tileWidth: 3, tileLength: 6, joint: 0.125, thickness: 0.3125 } });
  assert.equal(p.ok, true);
  assert.ok(Math.abs(p.grossSqFt - 60) < 1e-9);
  assert.ok(Math.abs(p.sqFt - 59) < 1e-9);
  const perTile = 3.125 * 6.125 / 144;
  assert.equal(p.tiles, Math.ceil(59 * 1.1 / perTile - 1e-9)); // 489
  assert.equal(p.thinsetBags, 1);
  const cuIn = 144 * (1 / 3.125 + 1 / 6.125) * 0.125 * 0.3125;
  assert.ok(Math.abs(p.groutLb - 59 * cuIn / 1728 * 100) < 1e-9);
  assert.equal(p.groutBags, 1);
});

test("backer board is cut round the niche, not saved; screws and membrane", () => {
  const p = layoutWallTile({ ...tub, membrane: true });
  assert.equal(p.backerSqFt, 60);
  assert.equal(p.backerSheets, Math.ceil(66 / 15 - 1e-9)); // 5
  assert.equal(p.screws, Math.ceil(5 * 15 * 1.2 - 1e-9)); // 90
  assert.equal(p.screwBoxes, 1);
  assert.equal(p.membraneGallons, 2); // 60 / 50
});

test("a backsplash with no backer or membrane, diagonal waste, prices", () => {
  const p = layoutWallTile({ backer: false, surfaces: [{ width: 120, height: 18, diagonal: true }], tile: { tileWidth: 4, tileLength: 4, tilePrice: 0.5, thinsetPrice: 20, groutPrice: 15 } });
  assert.equal(p.backerSheets, 0);
  assert.equal(p.membraneGallons, 0);
  assert.ok(Math.abs(p.orderSqFt - 15 * 1.15) < 1e-9);
  assert.equal(p.cost, p.tiles * 0.5 + 20 + 15);
});

test("refusals", () => {
  assert.match(validateWallTile(null)[0], /object/);
  assert.match(validateWallTile({})[0], /surfaces/);
  assert.ok(validateWallTile({ surfaces: [{ width: "60", height: 72 }] }).length);
  assert.ok(validateWallTile({ surfaces: [{ width: 10, height: 10, openings: [{ width: 10, height: 10 }] }] })[0].includes("cover all"));
  assert.ok(validateWallTile({ surfaces: [{ width: 10, height: 10 }], tile: { tileWidth: 0 } }).length);
  assert.ok(validateWallTile({ surfaces: [{ width: 10, height: 10 }], tile: { waste: 0.9 } }).length);
  assert.equal(layoutWallTile({ surfaces: [] }).ok, false);
});

test("text names the parts and the limits", () => {
  const t = wallTileText(layoutWallTile({ ...tub, membrane: true })).join("\n");
  assert.match(t, /tiles with waste/);
  assert.match(t, /Backer board/);
  assert.match(t, /membrane/);
  assert.match(t, /not counted/);
});

test("edge trim from typed edges, whole pieces with waste", () => {
  const p = layoutWallTile({ surfaces: [{ width: 60, height: 72, trimEdges: ["top", "left", "left"] }], tile: { trimPrice: 12 } });
  assert.equal(p.trimInches, 132); // 60 + 72, duplicate ignored
  assert.equal(p.trimPieces, Math.ceil(132 * 1.1 / 96 - 1e-9)); // 2
  assert.equal(p.cost, 24); // 2 pieces x 12
  assert.equal(layoutWallTile({ surfaces: [{ width: 60, height: 72 }] }).trimPieces, 0);
  assert.ok(validateWallTile({ surfaces: [{ width: 10, height: 10, trimEdges: ["roof"] }] }).length);
  assert.match(wallTileText(p).join("\n"), /Edge trim/);
});

test("large tile on a tub surround: laid row by row it takes more than area plus 10%", () => {
  // 12 x 24 in tile, length across, 1/8 in joints. Back wall 60 x 72: 2 full columns (48.25 in) leave an
  // 11.75 in cut column (2 pieces a tile, 5 rows -> 3 tiles); 5 full rows (60.625 in) leave an 11.375 in
  // cut row (1 piece a tile, 2 columns -> 2 tiles); 1 corner: 10 + 3 + 2 + 1 = 16. Each 30 x 72 end wall:
  // 1 full column, a 5.875 in cut column (4 a tile -> 2), the cut row 1, corner 1: 5 + 2 + 1 + 1 = 9.
  const tub12 = { surfaces: [{ width: 60, height: 72 }, { width: 30, height: 72 }, { width: 30, height: 72 }], tile: { tileWidth: 12, tileLength: 24 } };
  const p = layoutWallTile(tub12);
  assert.deepEqual(p.surfaces.map((s) => s.layoutTiles), [16, 9, 9]);
  assert.equal(p.areaTiles, Math.ceil(60 * 1.1 / (12.125 * 24.125 / 144) - 1e-9)); // 33
  assert.equal(p.layoutTiles, 34);
  assert.equal(p.tiles, 34);
  assert.equal(p.tileBasis, "layout");
  assert.match(wallTileText(p).join("\n"), /Ordered by layout: .* 34 tiles against 33/);
  // stood on end the back wall is 4 full columns (48.5 in) + an 11.5 in cut column, 2 full rows + a 23.75 in cut row
  const v = layoutWallTile({ ...tub12, surfaces: [{ width: 60, height: 72, vertical: true }] });
  assert.equal(v.surfaces[0].layoutTiles, 8 + 2 + 4 + 1);
  assert.ok(validateWallTile({ surfaces: [{ width: 60, height: 72, vertical: "yes" }] })[0].includes("vertical"));
});

test("whole tiles inside an opening come off only where one fits wherever the grid falls", () => {
  // 3 x 6 tile laid across (6.125 x 3.125 in pitch): a 12 x 24 in niche surely holds 0 x 6 -> 0 tiles,
  // a 24 x 36 in niche (3 - 1) x (11 - 1) = 20.
  const plain = surfaceLayoutTiles({ width: 60, height: 72 }, 6, 3, 0.125);
  assert.equal(surfaceLayoutTiles({ width: 60, height: 72, openings: [{ width: 12, height: 24 }] }, 6, 3, 0.125), plain);
  assert.equal(surfaceLayoutTiles({ width: 60, height: 72, openings: [{ width: 24, height: 36 }] }, 6, 3, 0.125), plain - 20);
  // small tile: the area count with 10% stays the order
  assert.equal(layoutWallTile(tub).tileBasis, "area");
  assert.equal(layoutWallTile(tub).tiles, 489); // area plus 10%; the layout count is 466
});
