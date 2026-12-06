// @ts-check
// How many anchor bolts does a sill plate take? The foundation takeoff's own count (foundation.mjs,
// anchorBolts: each side's plate cut into equal pieces no longer than the stock board, every piece
// with at least two bolts, one within the end distance of each end, the rest no more than the
// spacing apart) against the rules people count with.
//
// Three measurements, on generated rectangular foundations, not real plans:
//  1. Four houses (the same footprints as the rafter, sheathing and hurricane tie pages) at 6 ft
//     spacing on 16 ft plates, then at 4 ft spacing and on 12 ft plates: the bolts counted beside
//     perimeter / 6 and perimeter / 6 + one per plate piece.
//  2. Bolts per plate piece, 8 to 20 ft (the stock lengths the engine takes), by the rule; each row checked against the engine on a
//     square whose sides are three pieces each (so the engine's count is 12 x the row).
//  3. Every footprint 16 to 40 ft wide and up to 60 ft long, in 6 in steps: how far the two
//     perimeter rules land from the count, on 16 ft plates.
//
//   node anchor-bolts-bench.mjs     # prints the figures quoted on how-many-anchor-bolts.html
import { layoutFoundation } from "./foundation.mjs";
import { pathToFileURL } from "node:url";

/** Houses, width x length in feet, outside of the walls. */
export const HOUSES = /** @type {const} */ ([[24, 36], [28, 40], [32, 48], [36, 60]]);
export const STEM = 8, FOOTING = 16;

/**
 * The engine's anchor bolt count for a stem-wall foundation whose stem is `wIn` x `lIn` outside
 * (the footing is wider by FOOTING - STEM; the sill plate sits on the stem).
 * @param {number} wIn @param {number} lIn @param {{ spacing?: number, endDistance?: number, plateStock?: number }} [ab]
 */
export function bolts(wIn, lIn, ab = {}) {
  const r = /** @type {any} */ (layoutFoundation({
    type: "stem", width: wIn + FOOTING - STEM, depth: lIn + FOOTING - STEM,
    footing: { width: FOOTING, depth: 8 }, stem: { thickness: STEM },
    anchorBolts: { spacing: 72, endDistance: 12, plateStock: 192, ...ab },
  }));
  if (!r.ok) throw new Error(r.errors.join("; "));
  return /** @type {{ bolts: number, pieces: number, plateFeet: number }} */ (r.anchors);
}

/** Perimeter in feet / spacing in feet, rounded up: the shortcut. */
export const perimeterRule = (/** @type {number} */ wIn, /** @type {number} */ lIn, spacing = 72) => Math.ceil(2 * (wIn + lIn) / spacing - 1e-9);

/** Bolts on one plate piece by hand: two at the ends, then one every `spacing` between them. */
export const perPiece = (/** @type {number} */ pieceIn, spacing = 72, end = 12) => Math.max(2, Math.ceil((pieceIn - 2 * end) / spacing - 1e-9) + 1);

/** @param {number} wFt @param {number} lFt */
export function house(wFt, lFt) {
  const w = wFt * 12, l = lFt * 12;
  const six = bolts(w, l), four = bolts(w, l, { spacing: 48 }), twelve = bolts(w, l, { plateStock: 144 });
  return {
    wFt, lFt, perimFt: 2 * (wFt + lFt), bolts: six.bolts, pieces: six.pieces, plateFeet: six.plateFeet,
    perim6: perimeterRule(w, l), perim6Pieces: perimeterRule(w, l) + six.pieces,
    four: four.bolts, perim4: perimeterRule(w, l, 48), twelve: twelve.bolts, twelvePieces: twelve.pieces,
  };
}

export const houses = () => HOUSES.map(([w, l]) => house(w, l));

/** Bolts per piece, 8..20 ft, at 6 ft and 4 ft; each checked against the engine on a square cut three pieces a side. */
export function pieceTable() {
  const rows = [];
  for (let ft = 8; ft <= 20; ft += 2) {
    const s = ft * 12;
    const e6 = bolts(3 * s, 3 * s, { plateStock: s }), e4 = bolts(3 * s, 3 * s, { plateStock: s, spacing: 48 });
    const r6 = perPiece(s), r4 = perPiece(s, 48);
    if (e6.pieces !== 12 || e6.bolts !== 12 * r6 || e4.bolts !== 12 * r4) throw new Error(`piece table disagrees with the engine at ${ft} ft`);
    rows.push({ ft, six: r6, four: r4 });
  }
  return rows;
}

/** Every footprint 16..40 ft wide by width..60 ft long, 6 in steps, 6 ft spacing on 16 ft plates. */
export function sweep() {
  let n = 0, under = 0, exact = 0, pExact = 0, pWithin2 = 0, worst = 0;
  /** @type {number[]} */ const shortPct = [];
  let pMin = Infinity, pMax = -Infinity;
  for (let w = 192; w <= 480; w += 6) for (let l = w; l <= 720; l += 6) {
    const b = bolts(w, l), p = perimeterRule(w, l), pp = p + b.pieces;
    n++;
    if (p < b.bolts) under++;
    if (p === b.bolts) exact++;
    shortPct.push((b.bolts - p) / b.bolts);
    worst = Math.max(worst, b.bolts - p);
    const d = pp - b.bolts;
    if (d === 0) pExact++;
    if (Math.abs(d) <= 2) pWithin2++;
    pMin = Math.min(pMin, d); pMax = Math.max(pMax, d);
  }
  shortPct.sort((a, b) => a - b);
  const pc = (/** @type {number} */ x) => Math.round(x * 100);
  return { n, under, exact, minShortPct: pc(shortPct[0]), medianShortPct: pc(shortPct[Math.floor(n / 2)]), maxShortPct: pc(shortPct[n - 1]), worst, pExact, pWithin2, pMin, pMax };
}

/** The table rows the page carries; the test checks the page holds each one. */
export function pageRows() {
  const cell = (/** @type {number | string} */ x) => `<td class="n">${x}</td>`;
  return houses().map((h) => `<tr><td>${h.wFt} x ${h.lFt} ft</td>${cell(h.perimFt)}${cell(h.pieces)}${cell(h.bolts)}${cell(h.perim6)}${cell(h.perim6Pieces)}${cell(h.four)}${cell(h.twelve)}</tr>`);
}

export function pieceRows() {
  return pieceTable().map((r) => `<tr><td>${r.ft} ft</td><td class="n">${r.six}</td><td class="n">${r.four}</td></tr>`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const h of houses()) console.log(JSON.stringify(h));
  console.log(JSON.stringify(pieceTable()));
  console.log(JSON.stringify(sweep()));
  for (const r of pageRows()) console.log(r);
  for (const r of pieceRows()) console.log(r);
}
