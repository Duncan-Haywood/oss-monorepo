// Re-runs the worked floor in the floor framing takeoff guide
// (docs/posts/2026-11-29-floor-framing-takeoff-...). `node floor-guide-bench.mjs` prints every figure the
// guide quotes; floor-guide-bench.test.mjs pins them, so a change to floor.mjs that moves a number fails a test.
import { layoutFloor, floorCuts } from "./floor.mjs";
import { optimizeStock } from "./engine.mjs";
import { pathToFileURL } from "node:url";

const ft = (f, i = 0) => f * 12 + i;
/** 16 ft boards are the longest a yard stocks by default here; 8-16 ft in 2 ft steps, priced at $1 a foot. */
export const STOCK = [8, 10, 12, 14, 16].map((f) => ({ size: "2x10", length: f * 12, price: f }));
export const BASE = { id: "Main floor", width: ft(40), depth: ft(28), joist: "2x10", spacing: 16, rim: true, beam: ft(14), blockingRows: 1 };

/** The rule of thumb: joists = length x 12 / spacing + 1, two rims, sheets = area / 32 + 10%. */
export function rule(f) {
  const joists = Math.ceil((f.width / f.spacing) + 1);
  const area = (f.width * (f.depth + (f.cantilever || 0))) / 144;
  return { joists, sheets: Math.ceil((area / 32) * 1.1), area };
}

/** Buy the floor's lumber: pack the cut rows into the stock lengths. */
export function order(l) {
  const pieces = floorCuts(l).map((c) => ({ length: c.length, qty: c.qty, ref: c.kind }));
  const res = optimizeStock(pieces, STOCK, 0.125);
  const byLen = {};
  for (const b of res.bars) byLen[b.length / 12] = (byLen[b.length / 12] || 0) + 1;
  return { boards: res.bars.length, byLen, feet: res.bars.reduce((t, b) => t + b.length, 0) / 12 };
}

export const CASES = {
  base: BASE,
  at24: { ...BASE, spacing: 24 },
  stair: { ...BASE, openings: [{ x: ft(20), y: ft(16), width: 42, depth: ft(10) }], hangerNails: { single: 10, double: 16 } },
  wall: { ...BASE, doubleUnder: [ft(12, 3)] },
  cantilever: { ...BASE, cantilever: 24 },
  cantileverKerf: { ...BASE, cantilever: 24, sheet: { kerf: 0.125 } },
  halvesKerf: { ...BASE, sheet: { kerf: 0.125 } },
  holes: { ...BASE, penetrations: [{ type: "hole", at: 40, size: 3 }, { type: "hole", at: 40, size: 3.5 }, { type: "notch", at: 54, size: 1.5, length: 3 }, { type: "notch", at: 20, size: 1.5, length: 3 }] },
  full: {
    ...BASE, openings: [{ x: ft(20), y: ft(16), width: 42, depth: ft(10) }], doubleUnder: [ft(12, 3)],
    adhesive: true, subfloorFasteners: true, fastenerEdgeSpacing: 6, fastenerFieldSpacing: 12,
    joistEndNails: 3, rimNailSpacing: 16, blockEndNails: 2, hangerNails: { single: 10, double: 16 },
  },
};

export function run() {
  const out = {};
  for (const [k, f] of Object.entries(CASES)) {
    const l = layoutFloor(f, { stock: STOCK });
    if (!l.ok) { out[k] = { errors: l.errors }; continue; }
    out[k] = {
      lines: l.centres.length, pieces: l.joists.length, rims: l.rims.length, rimLens: l.rims.map((r) => r.length / 12),
      blocks: l.blocks.length, sheets: l.sheets.count, sheetRows: l.sheets.rows, area: Math.round(l.sheets.area), waste: +(100 * l.sheets.waste).toFixed(1),
      hangers: l.hangers, penetrations: l.penetrations, doubled: l.doubled.length, trimmers: l.trimmers.length,
      adhesive: l.adhesive, fasteners: l.fasteners, framingNails: l.framingNails,
      courses: l.courses.map((c) => ({ y: c.y, w: c.width, pieces: c.pieces.map((p) => p.length + (p.notches ? "n" : "")) })),
      cuts: floorCuts(l).map((c) => `${c.qty} x ${c.length} ${c.kind}`), order: order(l), rule: rule(f), notes: l.notes,
    };
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log(JSON.stringify(run(), null, 1));
