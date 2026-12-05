// @ts-check
// How many rafters does a gable roof take, and how long are they? The roof calculator's gable layout
// (roof.mjs: a rafter pair at each gable wall, the rest on multiples of the spacing from the first
// gable wall, a layout mark that falls within 5-1/4 in of the far end rafter's centre dropped)
// against the rule people use: length in inches / spacing, rounded up, plus one, times two.
//
// Three measurements, on generated roofs, not real plans:
//  1. Every building length from 20 ft 0 in to 60 ft 0 in, an inch at a time, at 12, 16, 19.2 and
//     24 in on centre: how often the rule gives the engine's number of rafter pairs.
//  2. A rafter length chart: common rafter length (ridge board face to the tip of a 12 in eave
//     overhang, on the top edge) for building widths 20 to 40 ft and pitches 3:12 to 12:12, and the
//     board to buy (the shortest even-foot length, 8 to 24 ft, that holds it with a 1/8 in kerf). Set
//     beside the board you would buy from half the width times the slope factor, the overhang and the
//     ridge board left out.
//  3. The order, not the count: four houses at four pitches, 2x8 rafters at 16 in with a 2x10 ridge,
//     12 in eaves and 12 in rakes framed with a ladder. Commons, the four barge rafters and the rake
//     ladder blocks go through the cutting-stock solver over 8 to 24 ft 2x8s at $1 a foot, set beside
//     the rule's rafter count.
//
//   node how-many-rafters-bench.mjs     # prints the figures quoted on how-many-rafters.html
import { layoutRoof, roofCuts, sampleRoof, slopeFactor } from "./roof.mjs";
import { samplePlan, optimizeStock } from "./engine.mjs";
import { pathToFileURL } from "node:url";

export const SPACINGS = /** @type {const} */ ([12, 16, 19.2, 24]);
/** Building widths (eave wall to eave wall, outside), feet, and pitches in the length chart. */
export const WIDTHS = /** @type {const} */ ([20, 24, 28, 32, 36]);
export const PITCHES = /** @type {const} */ ([3, 4, 5, 6, 8, 10, 12]);
/** Houses for the order, width x length in feet (the same as the hip rafter and sheathing pages). */
export const HOUSES = /** @type {const} */ ([[24, 36], [28, 40], [32, 48], [36, 60]]);
export const ORDER_PITCHES = /** @type {const} */ ([4, 6, 8]);
/** Board lengths a yard lists, inches: 8 to 24 ft in 2 ft steps. */
export const BOARDS = [8, 10, 12, 14, 16, 18, 20, 22, 24].map((f) => f * 12);
const KERF = 0.125;

/** Every size in 8 to 24 ft at $1 a foot, so the solver's cost is lineal feet bought. */
export function benchPlan() {
  const plan = samplePlan();
  const stock = [];
  for (const size of ["2x4", "2x6", "2x8", "2x10", "2x12"]) for (const length of BOARDS) stock.push({ size, length, price: length / 12 });
  return { ...plan, stock };
}

/** The rule: length / spacing, rounded up, plus one, a pair at each. @param {number} lengthIn @param {number} spacing */
export const rulePairs = (lengthIn, spacing) => Math.ceil(lengthIn / spacing - 1e-9) + 1;

/** A gable roof as the calculator takes it. */
export function gable(widthIn, lengthIn, pitch, spacing = 16, extra = {}) {
  return { ...sampleRoof(), width: widthIn, length: lengthIn, pitch, spacing, rafter: "2x8", ridge: "2x10", ceilingJoist: undefined, collarTies: false, ...extra };
}

/** Rafter pairs the engine lays out along a length. @param {number} lengthIn @param {number} spacing @param {any} plan */
export function enginePairs(lengthIn, spacing, plan) {
  const l = /** @type {any} */ (layoutRoof(gable(336, lengthIn, 4, spacing), plan));
  if (!l.ok) throw new Error(l.errors.join("; "));
  return l.rafters.length / 2;
}

/** Every length 240..720 in at one spacing: how often the rule matches, and where it is over. @param {number} spacing */
export function sweep(spacing, plan = benchPlan()) {
  let match = 0, over = 0, under = 0, maxOver = 0;
  /** @type {number[]} */
  const past = [];
  for (let L = 240; L <= 720; L++) {
    const d = rulePairs(L, spacing) - enginePairs(L, spacing, plan);
    if (d === 0) match++;
    else if (d > 0) { over++; maxOver = Math.max(maxOver, d); past.push(Math.round((L - Math.floor(L / spacing - 1e-9) * spacing) * 100) / 100); } else under++;
  }
  return { spacing, lengths: 481, match, over, under, maxOver, past: past.length ? [Math.min(...past), Math.max(...past)] : [0, 0] };
}

/** The shortest listed board that holds a piece, or null. @param {number} length */
export const boardFor = (length) => BOARDS.find((b) => b >= length + KERF) ?? null;

/** One cell of the length chart. @param {number} wFt @param {number} pitch */
export function chartCell(wFt, pitch, plan = benchPlan()) {
  const l = /** @type {any} */ (layoutRoof(gable(wFt * 12, 480, pitch), plan));
  const naive = (wFt * 6) * slopeFactor(pitch);
  if (!l.ok) return { wFt, pitch, length: null, board: null, naive, naiveBoard: boardFor(naive) };
  return { wFt, pitch, length: l.rafterLength, board: boardFor(l.rafterLength), naive, naiveBoard: boardFor(naive) };
}

/** Chart cells where half the width x the slope factor (no overhang, no ridge board) picks a shorter board than the rafter needs. */
export function shortBoards(plan = benchPlan()) {
  const cells = chart(plan).flat().filter((c) => c.length != null);
  const short = cells.filter((c) => /** @type {number} */ (c.naiveBoard) < /** @type {number} */ (c.board));
  return { cells: cells.length, short: short.length };
}

/** The whole chart, row per width. */
export function chart(plan = benchPlan()) {
  return WIDTHS.map((w) => PITCHES.map((p) => chartCell(w, p, plan)));
}

/**
 * One house at one pitch, laid out and bought.
 * @param {number} wFt @param {number} lenFt @param {number} pitch
 */
export function order(wFt, lenFt, pitch, plan = benchPlan()) {
  const l = /** @type {any} */ (layoutRoof(gable(wFt * 12, lenFt * 12, pitch, 16, { rakeFraming: { method: "ladder" } }), plan));
  if (!l.ok) throw new Error(`${wFt} x ${lenFt} at ${pitch}: ${l.errors.join("; ")}`);
  const cuts = roofCuts(l).filter((c) => c.size === "2x8");
  /** @type {Record<string, number>} */
  const kinds = {};
  for (const c of cuts) kinds[c.kind] = (kinds[c.kind] || 0) + c.qty;
  const res = optimizeStock(cuts.map((c) => ({ length: c.length, qty: c.qty })), plan.stock.filter((s) => s.size === "2x8"), KERF);
  const rafters = kinds["rafter"] || 0, barges = kinds["barge rafter"] || 0, blocks = kinds["rake ladder block"] || 0;
  return {
    wFt, lenFt, pitch, length: l.rafterLength, board: boardFor(l.rafterLength),
    rule: 2 * rulePairs(lenFt * 12, 16), rafters, barges, blocks, boards: res.bars.length,
    feet: res.bars.reduce((t, b) => t + b.length, 0) / 12,
  };
}

/** Every house at every pitch. */
export function orders(plan = benchPlan()) {
  return ORDER_PITCHES.flatMap((p) => HOUSES.map(([w, len]) => order(w, len, p, plan)));
}

/** Lengths as a framer reads them, to the nearest 1/16 in. @param {number} inches */
export function ftIn(inches) {
  const n = Math.round(inches * 16);
  const ft = Math.floor(n / 192), rest = n - ft * 192, whole = Math.floor(rest / 16), frac = rest % 16;
  let f = "";
  if (frac) { let a = frac, b = 16; while (a % 2 === 0) { a /= 2; b /= 2; } f = `-${a}/${b}`; }
  return `${ft}' ${whole}${f}"`;
}

/** The table rows the page carries; the test checks the page holds each one. */
export function pageRows(plan = benchPlan()) {
  const cell = (/** @type {any} */ x) => `<td class="n">${x}</td>`;
  const sweepRows = SPACINGS.map((s) => { const r = sweep(s, plan); return `<tr><td>${s} in on centre</td>${cell(r.match)}${cell(r.over)}${cell(r.under)}</tr>`; });
  const chartRows = chart(plan).map((row) => `<tr><td>${row[0].wFt} ft</td>${row.map((c) => cell(c.length == null ? "over 24 ft" : `${ftIn(c.length)} <small>(${c.board / 12} ft)</small>`)).join("")}</tr>`);
  const orderRows = orders(plan).map((o) => `<tr><td>${o.wFt} x ${o.lenFt} ft</td>${cell(`${o.pitch}:12`)}${cell(ftIn(o.length))}${cell(`${o.board / 12} ft`)}${cell(o.rule)}${cell(o.rafters)}${cell(o.barges)}${cell(o.blocks)}${cell(`${o.boards} (+${o.boards - o.rafters - o.barges})`)}</tr>`);
  return { sweepRows, chartRows, orderRows };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const plan = benchPlan();
  for (const s of SPACINGS) console.log(JSON.stringify(sweep(s, plan)));
  for (const row of chart(plan)) console.log(row.map((c) => `${c.wFt}@${c.pitch}: ${c.length == null ? "-" : ftIn(c.length)} (${c.board ? c.board / 12 : "-"}) naive ${c.naive == null ? "-" : c.naive.toFixed(1)} (${c.naiveBoard ? c.naiveBoard / 12 : "-"})`).join(" | "));
  console.log(JSON.stringify(shortBoards(plan)));
  for (const o of orders(plan)) console.log(`${o.wFt}x${o.lenFt} @${o.pitch}: ${ftIn(o.length)} (${o.board / 12} ft); rule ${o.rule}, rafters ${o.rafters}, barges ${o.barges}, blocks ${o.blocks}; boards ${o.boards}, ${o.feet} ft`);
}
