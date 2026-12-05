// @ts-check
// Re-runs the worked jobs in the shower and wall tile takeoff guide
// (docs/posts/2026-11-29-shower-and-wall-tile-takeoff-tiles-thinset-grout-backer-board-and-membrane.md).
// `node walltile-guide-bench.mjs` prints every figure the guide quotes; walltile-guide-bench.test.mjs pins
// them, so a change to walltile.mjs that moves a number fails a test. The paid copy
// (ventures/residential-takeoff/apps/wall-framing-takeoff/) is run by the same test and must agree.
//
// The jobs are invented: an alcove tub surround (60 x 72 back wall, two 30 x 72 end walls), a walk-in shower
// tiled to 96 in (60 in back, two 36 in sides) and a kitchen backsplash (a 10 ft run and a 6 ft return, 18 in
// high). Tile sizes, joints, coverage and the screw rate are the engine's typed defaults or the figures named
// here, not a tile maker's or a board maker's.
import { pathToFileURL } from "node:url";

export const JOBS = {
  tub: { surfaces: [{ name: "back", width: 60, height: 72 }, { name: "left end", width: 30, height: 72 }, { name: "right end", width: 30, height: 72 }] },
  shower: { membrane: true, surfaces: [{ name: "back", width: 60, height: 96, openings: [{ width: 12, height: 24 }] }, { name: "left", width: 36, height: 96 }, { name: "right", width: 36, height: 96 }] },
  splash: { backer: false, surfaces: [{ name: "run", width: 120, height: 18 }, { name: "return", width: 72, height: 18 }] },
};

/** tile sizes: [width up the wall, length across, joint] */
export const TILES = { "3x6": [3, 6, 0.125], "4x12": [4, 12, 0.125], "12x24": [12, 24, 0.125], "4x4": [4, 4, 0.0625], "2x2 mosaic": [2, 2, 0.0625] };

/** @param {string} [dir] */
export async function run(dir = ".") {
  const m = await import(pathToFileURL(new URL(`${dir}/walltile.mjs`, import.meta.url).pathname).href);
  /** @type {Record<string, any>} */
  const out = { grid: {} };
  for (const [job, d] of Object.entries(JOBS)) for (const [name, [w, l, j]] of Object.entries(TILES)) {
    const p = m.layoutWallTile({ ...d, tile: { tileWidth: w, tileLength: l, joint: j } });
    const perTile = (w + j) * (l + j) / 144;
    out.grid[`${job} ${name}`] = { sqFt: Math.round(p.sqFt * 100) / 100, noWaste: Math.ceil(p.sqFt / perTile - 1e-9), areaTiles: p.areaTiles, layoutTiles: p.layoutTiles, tiles: p.tiles, basis: p.tileBasis, cutWastePct: Math.round((p.layoutTiles / (p.sqFt / perTile) - 1) * 1000) / 10, extraPct: Math.round((p.tiles / (p.sqFt / perTile) - 1) * 1000) / 10 };
  }
  const pick = (/** @type {any} */ p) => ({ sqFt: p.sqFt, grossSqFt: p.grossSqFt, tiles: p.tiles, thinsetBags: p.thinsetBags, groutLb: Math.round(p.groutLb * 10) / 10, groutBags: p.groutBags, backerSheets: p.backerSheets, screws: p.screws, screwBoxes: p.screwBoxes, membraneGallons: p.membraneGallons, trimPieces: p.trimPieces, cost: p.cost });
  out.tub = pick(m.layoutWallTile({ ...JOBS.tub, tile: { tileWidth: 3, tileLength: 6 } }));
  out.shower = pick(m.layoutWallTile({ ...JOBS.shower, tile: { tileWidth: 12, tileLength: 24, thinsetSqFtPerBag: 40 } }));
  out.showerVertical = m.layoutWallTile({ ...JOBS.shower, surfaces: JOBS.shower.surfaces.map((s) => ({ ...s, vertical: true })), tile: { tileWidth: 12, tileLength: 24 } }).tiles;
  out.splash = pick(m.layoutWallTile({ ...JOBS.splash, tile: { tileWidth: 3, tileLength: 6 } }));
  out.splashDiagonal = pick(m.layoutWallTile({ ...JOBS.splash, surfaces: JOBS.splash.surfaces.map((s) => ({ ...s, diagonal: true })), tile: { tileWidth: 4, tileLength: 4, joint: 0.0625 } }));
  // grout per 100 sq ft by tile, 5/16 in thick unless named
  out.grout = {};
  for (const [name, w, l, j, th] of [["12x24 1/8", 12, 24, 0.125, 0.3125], ["3x6 1/8", 3, 6, 0.125, 0.3125], ["3x6 1/16", 3, 6, 0.0625, 0.3125], ["4x4 1/16", 4, 4, 0.0625, 0.25], ["2x2 mosaic 1/16", 2, 2, 0.0625, 0.25], ["1x1 mosaic 1/16", 1, 1, 0.0625, 0.25]]) {
    const p = m.layoutWallTile({ backer: false, surfaces: [{ width: 120, height: 120 }], tile: { tileWidth: w, tileLength: l, joint: j, thickness: th } });
    out.grout[name] = Math.round(p.groutLb * 10) / 10;
  }
  // edge trim on the tub's open edges: the top of all three walls and the outer edge of both end walls
  out.trim = m.layoutWallTile({ surfaces: [{ width: 60, height: 72, trimEdges: ["top"] }, { width: 30, height: 72, trimEdges: ["top", "left"] }, { width: 30, height: 72, trimEdges: ["top", "right"] }] });
  out.trim = { inches: out.trim.trimInches, pieces: out.trim.trimPieces };
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) console.log(JSON.stringify(await run(), null, 1));
