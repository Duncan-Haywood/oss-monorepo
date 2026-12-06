// @ts-check
// How much drywall tape and joint compound does a house take? drywall.mjs measures the tape from the
// hang itself: every flat joint between courses, every butt joint where a run outgrows a sheet, the
// wall-to-ceiling angle and the inside corners floor to ceiling. This bench runs it on
//   - the four one-storey shells of drywall-bench.mjs (outside walls' inside faces and a flat ceiling,
//     no partitions), with the four room corners marked so their inside angles are taped, and
//   - the engine's sample house (40 x 28 ft, a hall and three partitions hung on both faces, tees),
// with 8 ft and 9 ft walls and 4 x 8 and 4 x 12 sheets, and reports the tape per 1,000 sq ft of board
// hung: the figure a per-area rule would have to use.
//
// Compound is not measured. drywall.mjs multiplies the board area by a rate you type (default
// 0.01 gal per sq ft, 4.5 gal pails); the page says so and shows what that default gives, nothing more.
// Corner bead is measured (both jambs and the head of every opening, each drywalled face).
//
// The inputs are assumptions: invented houses, measured on outside dimensions; no closets, stairs,
// soffits or garage; tape is the seam length with no lap or waste; one flat ceiling over the footprint.
//
//   node drywall-tape-bench.mjs     # prints the figures quoted on how-much-drywall-tape-and-mud.html
import { pathToFileURL } from "node:url";
import { HOUSES, housePlan } from "./siding-bench.mjs";
import { layoutDrywall } from "./drywall.mjs";
import { samplePlan } from "./engine.mjs";

export const HEIGHTS = /** @type {const} */ ([96, 108]);
export const SHEETS = /** @type {const} */ ([96, 144]);

/** A drywall-bench shell with its four corners marked (each wall meets the one before it). @param {number} wFt @param {number} lenFt */
export function shell(wFt, lenFt) {
  const p = housePlan(wFt, lenFt, 0);
  return { ...p, walls: p.walls.map((w) => ({ ...w, corner: true })) };
}

/** One plan hung at one height and sheet length. @param {any} plan @param {number} wIn @param {number} dIn @param {number} height @param {number} sheetLength */
export function hang(plan, wIn, dIn, height, sheetLength) {
  const r = /** @type {any} */ (layoutDrywall({ height, sheetLength, ceiling: [{ width: wIn, depth: dIn }] }, plan));
  if (!r.ok) throw new Error(r.errors[0]);
  const f = r.finishing;
  return {
    netSqFt: Math.round(r.netSqFt), sheets: r.sheets.count,
    seamFt: f.seamFt, angleFt: f.cornerFt, insideFt: f.insideCornerFt, tapeFt: f.tapeFt,
    per1000: Math.round((f.tapeFt / r.netSqFt) * 1000),
    rolls250: f.tapeRolls, rolls500: Math.ceil(f.tapeFt / 500),
    compoundGal: f.compoundGal, pails: f.compoundPails, beadFt: f.beadFt, beadSticks: f.beadSticks,
  };
}

/** Every case: the four shells and the sample house, 2 heights x 2 sheet lengths. */
export function table() {
  const rows = [];
  for (const sheetLength of SHEETS) for (const height of HEIGHTS) {
    for (const [w, len] of HOUSES) rows.push({ house: `${w} x ${len} ft shell`, partitions: false, height, sheetLength, ...hang(shell(w, len), w * 12, len * 12, height, sheetLength) });
    rows.push({ house: "40 x 28 ft with partitions", partitions: true, height, sheetLength, ...hang(samplePlan(), 480, 336, height, sheetLength) });
  }
  return rows;
}

/** Tape per 1,000 sq ft: lowest and highest over some rows. @param {ReturnType<typeof table>} rows */
export const span = (rows) => ({ lo: Math.min(...rows.map((r) => r.per1000)), hi: Math.max(...rows.map((r) => r.per1000)) });

/** What 12 ft sheets save in tape on each house and height: feet, 4 x 8 minus 4 x 12. */
export function longSheetSaving() {
  const rows = table();
  return rows.filter((r) => r.sheetLength === 96).map((r) => {
    const t = /** @type {any} */ (rows.find((x) => x.sheetLength === 144 && x.height === r.height && x.house === r.house));
    return { house: r.house, height: r.height, ft: r.tapeFt - t.tapeFt, pct: Math.round(((r.tapeFt - t.tapeFt) / r.tapeFt) * 100) };
  });
}

/** One table row as the page prints it. @param {ReturnType<typeof table>[number]} r */
export const rowHtml = (r) => `<tr><td>${r.house}</td><td class="n">${r.height / 12} ft</td><td class="n">${r.netSqFt.toLocaleString("en-US")}</td><td class="n">${r.sheets}</td><td class="n">${r.seamFt}</td><td class="n">${r.angleFt}</td><td class="n">${r.insideFt}</td><td class="n">${r.tapeFt.toLocaleString("en-US")}</td><td class="n">${r.per1000}</td><td class="n">${r.rolls500}</td></tr>`;

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = table();
  for (const r of rows) console.log(rowHtml(r), `| compound ${r.compoundGal} gal ${r.pails} pails | bead ${r.beadFt} ft ${r.beadSticks} sticks | rolls250 ${r.rolls250}`);
  for (const sl of SHEETS) for (const p of [false, true]) console.log(`sheet ${sl / 12} ft partitions ${p}:`, span(rows.filter((r) => r.sheetLength === sl && r.partitions === p)));
  console.log("all:", span(rows));
  console.log("12 ft saving:", longSheetSaving());
}
