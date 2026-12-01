// @ts-check
// How many sheets of drywall does a house really take? The inside faces of the
// outside walls and a flat ceiling over the whole footprint, hung by drywall.mjs
// (horizontal 48 in courses, runs packed into sheets, a ripped top course cut as
// strips side by side), on the four one-storey footprints of siding-bench.mjs with
// its door and window pattern, with 8 ft and 9 ft walls and 8 ft and 12 ft sheets,
// against the usual rule: the net area (walls less doors and windows, plus the
// ceiling) divided by one sheet's area, plus 10% (and plus 15%) for waste.
//
// Two hangs:
//   packed     end joints wherever they fall, an offcut reused anywhere it fits
//              (the engine's default; the fewest sheets the layout can buy)
//   on framing every wall end joint snapped back to the last stud, king or jack a
//              sheet reaches, every ceiling end joint to a joist at 16 in centres
//              (jointsOnStuds, ceilingJoistSpacing 16)
// Neither count adds waste: they are the sheets the layout cuts, no breakage.
//
// The inputs, all assumptions: the houses are invented rectangles measured on
// their outside dimensions (the engine measures a wall's inside face at the wall's
// length, so a 2x4 wall's real inside face is about 7 in shorter); one flat ceiling
// covers the footprint; no interior partitions, closets, soffits or garage; the
// 9 ft wall is hung to 108 in. Not here: screws, tape and compound (the engine
// counts them, at rates you type), moisture- or fire-rated board, 54 in sheets,
// vertical hanging, and broken sheets.
//
//   node drywall-bench.mjs     # prints the table quoted on how-many-sheets-of-drywall.html
import { pathToFileURL } from "node:url";
import { HOUSES, housePlan } from "./siding-bench.mjs";
import { layoutDrywall } from "./drywall.mjs";

export { HOUSES };
export const HEIGHTS = /** @type {const} */ ([96, 108]); // in: 8 ft and 9 ft walls
export const SHEETS = /** @type {const} */ ([96, 144]); // in: 4 x 8 and 4 x 12 ft sheets
export const WASTE = /** @type {const} */ ([0.1, 0.15]);
const EPS = 1e-9;

/** The rule: net sq ft x (1 + waste) / one sheet's sq ft, rounded up. @param {number} sqFt @param {number} sheetLen @param {number} waste */
export const ruleSheets = (sqFt, sheetLen, waste) => Math.ceil((sqFt * (1 + waste)) / ((48 * sheetLen) / 144) - EPS);

/** One house, one wall height, one sheet length. @param {number} wFt @param {number} lenFt @param {number} height @param {number} sheetLength */
export function count(wFt, lenFt, height, sheetLength) {
  const plan = housePlan(wFt, lenFt, 0);
  const base = { height, sheetLength, ceiling: [{ width: wFt * 12, depth: lenFt * 12 }] };
  const packed = /** @type {any} */ (layoutDrywall(base, plan));
  const framed = /** @type {any} */ (layoutDrywall({ ...base, jointsOnStuds: true, ceilingJoistSpacing: 16 }, plan));
  if (!packed.ok) throw new Error(packed.errors[0]);
  if (!framed.ok) throw new Error(framed.errors[0]);
  const net = packed.netSqFt;
  const ceilingSqFt = wFt * lenFt;
  return {
    netSqFt: net, wallSqFt: net - ceilingSqFt, ceilingSqFt,
    bare: ruleSheets(net, sheetLength, 0), rule10: ruleSheets(net, sheetLength, 0.1), rule15: ruleSheets(net, sheetLength, 0.15),
    packed: packed.sheets.count, framed: framed.sheets.count,
  };
}

/** Every case: 4 houses x 2 wall heights x 2 sheet lengths. */
export function table() {
  const rows = [];
  for (const sheetLength of SHEETS) for (const height of HEIGHTS) for (const [w, len] of HOUSES) rows.push({ w, len, height, sheetLength, ...count(w, len, height, sheetLength) });
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = table();
  console.log("sheet | wall | house | walls sq ft | ceiling sq ft | net | bare | +10% | +15% | packed | on framing");
  for (const r of rows) console.log(`${r.sheetLength / 12} ft | ${r.height / 12} ft | ${r.w} x ${r.len} | ${r.wallSqFt.toFixed(0)} | ${r.ceilingSqFt} | ${r.netSqFt.toFixed(0)} | ${r.bare} | ${r.rule10} | ${r.rule15} | ${r.packed} | ${r.framed}`);
  const worst = (/** @type {"packed"|"framed"} */ k) => Math.max(...rows.map((r) => r[k]));
  for (const k of /** @type {const} */ (["packed", "framed"])) {
    const s10 = rows.filter((r) => r.rule10 < r[k]), s15 = rows.filter((r) => r.rule15 < r[k]);
    const over = rows.map((r) => r[k] / r.bare - 1);
    console.log(`${k}: +10% short on ${s10.length}/${rows.length} (${s10.map((r) => `${r.w}x${r.len} ${r.height / 12}ft ${r.sheetLength / 12}ft by ${r[k] - r.rule10}`).join(", ") || "-"}); +15% short on ${s15.length}; over the bare area count ${(Math.min(...over) * 100).toFixed(1)}% to ${(Math.max(...over) * 100).toFixed(1)}%; most ${worst(k)}`);
    const extra = rows.map((r) => r.rule10 - r[k]);
    console.log(`  +10% minus ${k}: ${Math.min(...extra)} to ${Math.max(...extra)} sheets`);
  }
}
