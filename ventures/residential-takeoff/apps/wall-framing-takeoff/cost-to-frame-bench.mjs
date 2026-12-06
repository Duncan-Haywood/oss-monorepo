// @ts-check
// How much does it cost to frame a house? The cost is a price times a quantity, and the
// quantities are what a counted takeoff knows: the example ranch (invented, 40 x 28 ft) framed
// whole by whole-house-bench.mjs, its board order line by line, its sheets, and the labour bases
// a framer prices on (feet of wall, square feet of floor, squares of roof). No price is shipped:
// the page's worksheet multiplies the reader's own yard and crew prices against these counts.
//
//   node cost-to-frame-bench.mjs    # prints the figures quoted in how-much-does-it-cost-to-frame-a-house.html
//
// The figures below that read "per $100 per thousand board feet" or "per $1 a sheet" are
// arithmetic on the counts (board feet x price), not market prices.
import { pathToFileURL } from "node:url";
import { frame, boardFeet, VARIANTS } from "./whole-house-bench.mjs";

const fmtLen = (/** @type {number} */ inches) => (inches === 92.625 ? "precut stud (92-5/8 in)" : `${inches / 12} ft`);
const SIZE_ORDER = ["2x4", "2x4 PT", "2x6", "2x6 PT", "2x8", "2x10", "2x12"];

/** The example ranch's board order as priced lines: one per size and length, as a yard quotes it. */
export function orderLines(v = {}) {
  const r = frame(v);
  /** @type {{ size: string, length: number, label: string, qty: number, bdft: number }[]} */
  const lines = [];
  for (const o of r.orders) for (const l of o.lines) lines.push({ size: o.size, length: l.length, label: `${o.size} x ${fmtLen(l.length)}`, qty: l.qty, bdft: boardFeet(o.size, l.length, l.qty) });
  lines.sort((a, b) => SIZE_ORDER.indexOf(a.size) - SIZE_ORDER.indexOf(b.size) || a.length - b.length);
  return lines;
}

/** Everything the cost of framing this house is a multiple of. */
export function bases(v = {}) {
  const r = frame(v);
  return {
    area: r.area,
    boards: r.boards,
    bdft: r.bdft,
    sheets: r.sheets,
    sheetTotal: r.sheets.wall + r.sheets.floor + r.sheets.roof,
    wallFeet: r.wallFeet,
    floorArea: v.floor === false ? 0 : r.area,
    roofSquares: r.roofSquares,
  };
}

/**
 * Price an order: lumber from per-board prices keyed by line label, sheets from per-sheet prices,
 * labour from per-unit rates. A line with no price is reported, not guessed.
 * @param {{ boards?: Record<string, number>, sheet?: { wall?: number, floor?: number, roof?: number }, labour?: { wallFoot?: number, floorSqFt?: number, roofSquare?: number } }} prices
 */
export function price(prices, v = {}) {
  const b = bases(v);
  let lumber = 0;
  /** @type {string[]} */
  const unpriced = [];
  for (const l of orderLines(v)) {
    const p = prices.boards?.[l.label];
    if (p == null) unpriced.push(l.label);
    else lumber += p * l.qty;
  }
  const s = prices.sheet || {};
  const sheets = (s.wall || 0) * b.sheets.wall + (s.floor || 0) * b.sheets.floor + (s.roof || 0) * b.sheets.roof;
  const L = prices.labour || {};
  const labour = (L.wallFoot || 0) * b.wallFeet + (L.floorSqFt || 0) * b.floorArea + (L.roofSquare || 0) * b.roofSquares;
  const total = lumber + sheets + labour;
  return { lumber, sheets, labour, total, perSqFt: total / b.area, unpriced };
}

/** What each pricing unit is worth on this house: the arithmetic the page quotes. */
export function sensitivities(v = {}) {
  const b = bases(v);
  return {
    per100Mbf: (b.bdft / 1000) * 100, // dollars per $100 per thousand board feet on every board
    perSheetDollar: b.sheetTotal,
    perWallFootDollar: b.wallFeet,
    perFloorSqFtDollar: b.floorArea,
    perRoofSquareDollar: b.roofSquares,
  };
}

/** The variants table: how each choice moves the bases a price multiplies. */
export function variantRows() {
  const base = bases();
  return VARIANTS.map(([name, v]) => {
    const b = bases(v);
    const dBdft = Math.round(b.bdft) - Math.round(base.bdft);
    return { name, bdft: b.bdft, dBdft, sheets: b.sheetTotal, dSheets: b.sheetTotal - base.sheetTotal, floorArea: b.floorArea, roofSquares: b.roofSquares, per100Mbf: dBdft / 10 };
  });
}

export const fmt = (/** @type {number} */ n, d = 0) => n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
/** Signed, with a real minus sign as the page writes it. */
export const signed = (/** @type {number} */ n, d = 0) => (Math.round(n * 10 ** d) === 0 ? "0" : n > 0 ? `+${fmt(n, d)}` : `&minus;${fmt(-n, d)}`);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const b = bases();
  console.log(`bases: ${b.area} sq ft floor, ${b.boards} boards, ${fmt(b.bdft)} bd ft, ${b.sheetTotal} sheets (${JSON.stringify(b.sheets)}), ${b.wallFeet} ft wall, ${b.roofSquares.toFixed(2)} squares`);
  console.log("sensitivities:", sensitivities());
  console.log("\norder lines:");
  for (const l of orderLines()) console.log(`  ${l.label.padEnd(36)} ${String(l.qty).padStart(4)}  ${fmt(l.bdft)} bd ft`);
  console.log("\nvariants:");
  for (const r of variantRows()) console.log(`  ${r.name.slice(0, 60).padEnd(60)} ${fmt(r.bdft).padStart(6)} ${signed(r.dBdft).padStart(14)} sheets ${r.sheets} (${signed(r.dSheets)}) per $100/MBF ${signed(r.per100Mbf)} squares ${r.roofSquares.toFixed(2)}`);
}
