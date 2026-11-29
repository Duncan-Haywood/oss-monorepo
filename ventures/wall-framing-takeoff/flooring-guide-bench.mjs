// Re-runs the worked house in the flooring takeoff guide
// (docs/posts/2026-11-29-flooring-takeoff-plank-boxes-tile-grout-and-carpet-from-the-roll.md).
// `node flooring-guide-bench.mjs` prints every figure the guide quotes; flooring-guide-bench.test.mjs
// pins them, so a change to flooring.mjs that moves a number fails a test.
import { layoutFlooring } from "./flooring.mjs";
import { pathToFileURL } from "node:url";

const ft = (f, i = 0) => f * 12 + i;

/** A three-bedroom single-storey house's finish floors, every size invented for the guide. */
export const ROOMS = [
  { name: "Living room", width: ft(15), depth: ft(12), kind: "plank", doorways: 0 },
  { name: "Kitchen", width: ft(14), depth: ft(12), kind: "plank", doorways: 0 },
  { name: "Dining room", width: ft(11), depth: ft(10), kind: "plank", diagonal: true },
  { name: "Hall", width: ft(12), depth: ft(3, 6), kind: "plank" },
  { name: "Bath", width: ft(8), depth: ft(5), kind: "tile", doorways: 1 },
  { name: "Laundry", width: ft(7), depth: ft(6), kind: "tile", doorways: 1 },
  { name: "Bedroom 1", width: ft(14), depth: ft(13), kind: "carpet", doorways: 1 },
  { name: "Bedroom 2", width: ft(12), depth: ft(12), kind: "carpet", doorways: 1 },
  { name: "Bedroom 3", width: ft(12), depth: ft(11), kind: "carpet", doorways: 1 },
];

/** Prices typed for the guide's budget line; invented, not a supplier's. */
export const PRICES = {
  plank: { boxPrice: 62, underlayment: true, underlaymentPrice: 35 },
  tile: { tilePrice: 2.4, thinsetPrice: 22, groutPrice: 28 },
  carpet: { carpetPrice: 30, padPrice: 6, tackPrice: 1.5 },
  transition: { barPrice: 24 },
};

export const CASES = {
  house: { rooms: ROOMS, ...PRICES },
  best: { rooms: ROOMS, ...PRICES, carpet: { ...PRICES.carpet, rollDirection: "best" } },
  /** The same bath and laundry in 4 x 4 in tile with the same 1/8 in joint, 1/4 in thick. */
  small: { rooms: ROOMS.filter((r) => r.kind === "tile"), tile: { tileWidth: 4, joint: 0.125, thickness: 0.25 } },
  /** The same bath and laundry in 24 x 24 in tile, 3/8 in thick, 1/8 in joint. */
  large: { rooms: ROOMS.filter((r) => r.kind === "tile"), tile: { tileWidth: 24, joint: 0.125 } },
  /** A 13 ft room is wider than the 12 ft roll: one room alone, both ways. */
  wide: { rooms: [ROOMS[6]] },
  wideBest: { rooms: [ROOMS[6]], carpet: { rollDirection: "best" } },
};

const sqft = (rs) => rs.reduce((s, r) => s + (r.width * r.depth) / 144, 0);

/** The rule of thumb: area plus 10%, in boxes, tiles (1 sq ft each at 12 in) and square yards. */
export function rule(rooms, boxSqFt = 20, tileSqFt = 1) {
  const of = (k) => rooms.filter((r) => r.kind === k);
  return {
    plankBoxes: Math.ceil((sqft(of("plank")) * 1.1) / boxSqFt),
    tiles: Math.ceil((sqft(of("tile")) * 1.1) / tileSqFt),
    carpetSqYd: +((sqft(of("carpet")) / 9) * 1.1).toFixed(1),
  };
}

export function run() {
  const out = {};
  for (const [k, d] of Object.entries(CASES)) {
    const f = layoutFlooring(d);
    if (!f.ok) { out[k] = { errors: f.errors }; continue; }
    out[k] = {
      plank: f.plank && { sqFt: f.plank.sqFt, orderSqFt: +f.plank.orderSqFt.toFixed(1), boxes: f.plank.boxes, leftover: +f.plank.leftoverSqFt.toFixed(1), rolls: f.plank.underlaymentRolls, cost: f.plank.cost },
      tile: f.tile && { sqFt: f.tile.sqFt, orderSqFt: +f.tile.orderSqFt.toFixed(1), tiles: f.tile.tiles, thinsetBags: f.tile.thinsetBags, groutLb: +f.tile.groutLb.toFixed(1), groutBags: f.tile.groutBags, cost: f.tile.cost == null ? null : +f.tile.cost.toFixed(2) },
      carpet: f.carpet && { sqFt: f.carpet.sqFt, linFt: +f.carpet.rollLinearFeet.toFixed(1), sqYd: +f.carpet.rollSqYd.toFixed(1), seams: f.carpet.seams, padSqYd: +f.carpet.padSqYd.toFixed(1), tackFt: f.carpet.tackFeet, perRoom: f.carpet.perRoom, cost: f.carpet.cost == null ? null : +f.carpet.cost.toFixed(2) },
      transitions: f.transitions && { doorways: f.transitions.doorways, bars: f.transitions.bars, perBar: f.transitions.piecesPerBar },
      cost: f.cost == null ? null : +f.cost.toFixed(2),
      rule: rule(d.rooms),
    };
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(run(), null, 1));
