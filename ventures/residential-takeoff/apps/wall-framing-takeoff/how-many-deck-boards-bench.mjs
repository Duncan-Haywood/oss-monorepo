// @ts-check
// How many deck boards does a deck take? The deck calculator's decking layout (deck.mjs: rows of 5/4x6 boards
// at a 3/16 in gap running along the house, every butt joint on a joist centre, the starting joint stepping
// row to row, the cut pieces bought from 8, 12, 16 and 20 ft boards by the cutting optimizer) against the two
// rules people use:
//   rows rule:   deck depth / (board width + gap), rounded up, times boards per row (width / board length, up);
//   area rule:   square feet x 12 / board face width = linear feet, plus 10% waste.
//
// Two measurements, on generated rectangular decks with no picture frame, not real plans:
//  1. Every deck from 8 to 30 ft wide (along the house) and 8 to 16 ft deep, a foot at a time (207 decks):
//     how the linear feet the calculator buys compare with the area rule, and where the waste goes.
//  2. Five decks in detail: rows, boards by length, linear feet, waste and screws.
//
//   node how-many-deck-boards-bench.mjs     # prints the figures quoted on how-many-deck-boards.html
import { layoutDeck, sampleDeck } from "./deck.mjs";
import { pathToFileURL } from "node:url";

export const WIDTHS = Array.from({ length: 23 }, (_, i) => 8 + i);
export const DEPTHS = Array.from({ length: 9 }, (_, i) => 8 + i);
/** The detailed decks, width (along the house) x depth in feet. */
export const DECKS = /** @type {const} */ ([[12, 10], [16, 12], [18, 12], [20, 14], [24, 16]]);
export const FACE = 5.5, GAP = 0.1875;

/** Rows across the depth with the gap counted. @param {number} depthIn */
export const ruleRows = (depthIn) => Math.ceil(depthIn / (FACE + GAP) - 1e-9);
/** Rows with the gap left out (depth / 5.5), the shortcut most tables use. @param {number} depthIn */
export const ruleRowsNoGap = (depthIn) => Math.ceil(depthIn / FACE - 1e-9);
/** Area rule: square feet x 12 / 5.5 in face, plus 10%, in linear feet. @param {number} wFt @param {number} dFt */
export const areaRuleLf = (wFt, dFt) => Math.ceil(((wFt * dFt * 12) / FACE) * 1.1 - 1e-9);

/** One deck as the calculator lays it out. @param {number} wFt @param {number} dFt */
export function deck(wFt, dFt) {
  const l = /** @type {any} */ (layoutDeck({ ...sampleDeck(), width: wFt * 12, depth: dFt * 12 }));
  if (!l.ok) throw new Error(l.errors.join("; "));
  const o = l.orders.find((/** @type {any} */ x) => x.size === "5/4x6 deck");
  const byLength = o.lines.map((/** @type {any} */ x) => ({ ft: x.length / 12, qty: x.qty }));
  return {
    wFt, dFt, rows: l.rows, pieces: l.deckBoards.length, joints: l.joints, boards: o.boards, byLength,
    neededLf: Math.round(o.needed / 12), boughtLf: Math.round(o.bought / 12),
    waste: Math.round((o.bought / o.needed - 1) * 1000) / 10,
    ruleRows: ruleRows(dFt * 12), ruleRowsNoGap: ruleRowsNoGap(dFt * 12), areaLf: areaRuleLf(wFt, dFt),
    screws: l.screws, screwsPer100: Math.round((l.screws / (wFt * dFt)) * 100),
  };
}

/** Every deck in the sweep, summarised. */
export function sweep() {
  let n = 0, rowsMatch = 0, areaShort = 0, maxShort = 0, zeroWaste = 0, maxWaste = 0, maxWasteAt = "", over15 = 0, sumBought = 0, sumNeeded = 0;
  for (const w of WIDTHS) for (const dd of DEPTHS) {
    const d = deck(w, dd);
    n++;
    if (d.rows === d.ruleRows) rowsMatch++;
    if (d.areaLf < d.boughtLf) { areaShort++; maxShort = Math.max(maxShort, d.boughtLf - d.areaLf); }
    if (d.boughtLf === d.neededLf) zeroWaste++;
    if (d.waste > maxWaste) { maxWaste = d.waste; maxWasteAt = `${w} x ${dd} ft`; }
    if (d.waste > 15) over15++;
    sumBought += d.boughtLf; sumNeeded += d.neededLf;
  }
  // depths where leaving the gap out (depth / 5.5) buys one row more than the layout lays
  const noGapExtraDepths = DEPTHS.filter((dd) => ruleRowsNoGap(dd * 12) > ruleRows(dd * 12));
  const shortWidths = WIDTHS.filter((w) => DEPTHS.some((dd) => { const d = deck(w, dd); return d.areaLf < d.boughtLf; }));
  return { decks: n, rowsMatch, noGapExtraDepths, areaShort, maxShort, shortWidths, zeroWaste, over15, maxWaste, maxWasteAt, overallWaste: Math.round((sumBought / sumNeeded - 1) * 1000) / 10 };
}

/** Which widths buy with no offcut at all (every depth). */
export const zeroWasteWidths = () => WIDTHS.filter((w) => DEPTHS.every((dd) => { const d = deck(w, dd); return d.boughtLf === d.neededLf; }));

/** The table rows the page carries; the test checks the page holds each one. */
export function pageRows() {
  const cell = (/** @type {any} */ x) => `<td class="n">${x}</td>`;
  const n = (/** @type {number} */ x) => x.toLocaleString("en-US");
  return DECKS.map(([w, dd]) => {
    const d = deck(w, dd);
    const mix = d.byLength.map((/** @type {any} */ b) => `${b.qty} x ${b.ft} ft`).join(", ");
    return `<tr><td>${w} x ${dd} ft</td>${cell(d.rows)}${cell(`${d.boards} <small>(${mix})</small>`)}${cell(n(d.boughtLf))}${cell(`${d.waste}%`)}${cell(n(d.areaLf))}${cell(n(d.screws))}</tr>`;
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(sweep()));
  console.log("zero-waste widths", JSON.stringify(zeroWasteWidths()));
  for (const [w, dd] of DECKS) console.log(JSON.stringify(deck(w, dd)));
  for (const r of pageRows()) console.log(r);
}
