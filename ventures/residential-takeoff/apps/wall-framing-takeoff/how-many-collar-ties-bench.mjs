// @ts-check
// How many collar ties does a gable roof take, how long are they, and where can they go? The roof
// calculator's collar ties (roof.mjs: a 2x4 tie on every other rafter pair, `collarDrop` inches below
// the ridge's top, as long as the roof is wide at that height plus the ridge board) against the rules
// people use: one tie every 4 ft (length / 48 + 1), and one fixed drop for every roof.
//
// Three measurements, on generated roofs, not real plans:
//  1. Every building length from 20 ft 0 in to 60 ft 0 in, an inch at a time, at 16 and 24 in on
//     centre: the engine's tie count (every other pair) against length / 48, rounded up, plus one.
//  2. Widths 20 to 40 ft and pitches 3:12 to 12:12: whether the default 24 in drop keeps the tie in
//     the upper third of the roof's rise, the deepest drop that does (rise / 3), and the tie's length
//     at that drop, which works out to a third of the width plus the ridge board at every pitch.
//  3. The order for four houses at 6:12, 16 and 24 in: ties at the deepest drop in the upper third,
//     cut from 8 to 24 ft 2x4s by the cutting-stock solver, against the 4 ft rule's count.
//
// "Rise" here is the roof's theoretical rise, plate line to ridge line (half the width x pitch / 12);
// a real attic is shorter by the ceiling joist and the heel, so measure your own before you cut.
//
//   node how-many-collar-ties-bench.mjs     # prints the figures quoted on how-many-collar-ties.html
import { layoutRoof, roofCuts } from "./roof.mjs";
import { optimizeStock } from "./engine.mjs";
import { benchPlan, gable, ftIn, HOUSES } from "./how-many-rafters-bench.mjs";
import { pathToFileURL } from "node:url";

export const SPACINGS = /** @type {const} */ ([16, 24]);
/** Building widths, feet, and pitches for the upper-third chart. */
export const WIDTHS = /** @type {const} */ ([20, 24, 28, 32, 36, 40]);
export const PITCHES = /** @type {const} */ ([3, 4, 5, 6, 8, 10, 12]);
export const ORDER_PITCH = 6;
const KERF = 0.125;
const DEFAULT_DROP = 24;

/** The 4 ft rule: one tie every 48 in along the ridge, rounded up, plus one. @param {number} lengthIn */
export const ruleTies = (lengthIn) => Math.ceil(lengthIn / 48 - 1e-9) + 1;

/** The roof's rise, plate line to ridge line, inches. @param {number} widthIn @param {number} pitch */
export const rise = (widthIn, pitch) => (widthIn / 2) * pitch / 12;

/** The deepest drop below the ridge, to the inch, that stays in the upper third of the rise. @param {number} widthIn @param {number} pitch */
export const maxDrop = (widthIn, pitch) => Math.floor(rise(widthIn, pitch) / 3 + 1e-9);

/** A gable roof with collar ties. @param {number} widthIn @param {number} lengthIn @param {number} pitch @param {number} spacing @param {number} drop */
const roof = (widthIn, lengthIn, pitch, spacing, drop) => gable(widthIn, lengthIn, pitch, spacing, { collarTies: true, collarDrop: drop });

/** Lay a roof out or throw. @param {any} r @param {any} plan */
function lay(r, plan) {
  const l = /** @type {any} */ (layoutRoof(r, plan));
  if (!l.ok) throw new Error(l.errors.join("; "));
  return l;
}

/** Collar ties the engine lays out along a length (a 28 ft wide 6:12 roof, default drop). @param {number} lengthIn @param {number} spacing */
export function engineTies(lengthIn, spacing, plan = benchPlan()) {
  return lay(roof(336, lengthIn, 6, spacing, DEFAULT_DROP), plan).collarTies.length;
}

/** Every length 240..720 in at one spacing: the engine's count against the 4 ft rule. @param {number} spacing */
export function sweep(spacing, plan = benchPlan()) {
  let match = 0, more = 0, fewer = 0, extra = 0;
  for (let L = 240; L <= 720; L++) {
    const d = engineTies(L, spacing, plan) - ruleTies(L);
    if (d === 0) match++; else if (d > 0) { more++; extra += d; } else fewer++;
  }
  return { spacing, lengths: 481, match, more, fewer, extra };
}

/** One cell of the upper-third chart. @param {number} wFt @param {number} pitch */
export function chartCell(wFt, pitch, plan = benchPlan()) {
  const W = wFt * 12, d = maxDrop(W, pitch);
  const base = { wFt, pitch, rise: rise(W, pitch), maxDrop: d, defaultFits: DEFAULT_DROP <= rise(W, pitch) / 3 + 1e-9 };
  // the widest, steepest roofs need a rafter longer than a 24 ft board; the tie is not measured there
  const l = /** @type {any} */ (layoutRoof(roof(W, 480, pitch, 16, d), plan));
  if (!l.ok) return { ...base, length: null, defaultLength: null };
  const atDefault = lay(roof(W, 480, pitch, 16, DEFAULT_DROP), plan);
  return { ...base, length: l.collarTies[0]?.length ?? null, defaultLength: atDefault.collarTies[0]?.length ?? null };
}

/** The whole chart, a row per width. */
export function chart(plan = benchPlan()) {
  return WIDTHS.map((w) => PITCHES.map((p) => chartCell(w, p, plan)));
}

/** How many chart cells the 24 in default fits, and the narrowest width it fits at each pitch. */
export function defaultFit(plan = benchPlan()) {
  const cells = chart(plan).flat();
  /** @type {Record<number, number | null>} */
  const narrowest = {};
  for (const p of PITCHES) narrowest[p] = cells.filter((c) => c.pitch === p && c.defaultFits).map((c) => c.wFt).sort((a, b) => a - b)[0] ?? null;
  return { cells: cells.length, fits: cells.filter((c) => c.defaultFits).length, narrowest };
}

/** One house at one spacing, ties at the deepest upper-third drop, bought. @param {number} wFt @param {number} lenFt @param {number} spacing */
export function order(wFt, lenFt, spacing, plan = benchPlan()) {
  const W = wFt * 12, d = maxDrop(W, ORDER_PITCH);
  const l = lay(roof(W, lenFt * 12, ORDER_PITCH, spacing, d), plan);
  const cuts = roofCuts(l).filter((c) => c.kind === "collar tie");
  const res = optimizeStock(cuts.map((c) => ({ length: c.length, qty: c.qty })), plan.stock.filter((s) => s.size === "2x4"), KERF);
  return {
    wFt, lenFt, spacing, drop: d, rule: ruleTies(lenFt * 12), ties: l.collarTies.length, piece: l.collarTies[0].length,
    boards: res.bars.length, feet: res.bars.reduce((t, b) => t + b.length, 0) / 12,
  };
}

/** Every house at both spacings. */
export function orders(plan = benchPlan()) {
  return SPACINGS.flatMap((s) => HOUSES.map(([w, len]) => order(w, len, s, plan)));
}

/** The table rows the page carries; the test checks the page holds each one. */
export function pageRows(plan = benchPlan()) {
  const cell = (/** @type {any} */ x) => `<td class="n">${x}</td>`;
  const sweepRows = SPACINGS.map((s) => { const r = sweep(s, plan); return `<tr><td>${s} in on centre</td>${cell(r.match)}${cell(r.more)}${cell(r.fewer)}</tr>`; });
  const chartRows = chart(plan).map((row) => `<tr><td>${row[0].wFt} ft</td>${row.map((c) => cell(`${c.maxDrop} in${c.defaultFits ? "" : "*"}`)).join("")}${cell(ftIn(/** @type {number} */ (row.find((c) => c.length != null)?.length)))}</tr>`);
  const orderRows = orders(plan).map((o) => `<tr><td>${o.wFt} x ${o.lenFt} ft</td>${cell(`${o.spacing} in`)}${cell(o.rule)}${cell(o.ties)}${cell(`${o.drop} in`)}${cell(ftIn(o.piece))}${cell(o.boards)}${cell(o.feet)}</tr>`);
  return { sweepRows, chartRows, orderRows };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const plan = benchPlan();
  for (const s of SPACINGS) console.log(JSON.stringify(sweep(s, plan)));
  for (const row of chart(plan)) console.log(JSON.stringify(row.map((c) => [c.pitch, c.maxDrop, c.defaultFits, c.length, c.defaultLength])), row[0].wFt);
  console.log(JSON.stringify(defaultFit(plan)));
  for (const o of orders(plan)) console.log(JSON.stringify(o));
}
