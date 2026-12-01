// @ts-check
// How many roof trusses does a gable roof take? The roof calculator's truss layout (roof.mjs: one at each
// gable wall, the rest on multiples of the spacing from the first gable wall, a layout mark that falls
// within 5-1/4 in of the far end truss's centre dropped) against the rule people use: length in inches /
// spacing, rounded up, plus one.
//
// Two measurements, on generated roofs, not real plans:
//  1. Every building length from 20 ft 0 in to 60 ft 0 in, an inch at a time, at 24, 19.2 and 16 in on
//     centre: how often the rule gives the engine's truss count.
//  2. Trusses against stick framing on the same four houses (6:12, 12 in eaves and rakes): trusses at
//     24 in on centre beside 2x8 rafters at 16 in with a 2x10 ridge and a ladder rake. Pieces set on the
//     walls, the uplift ties at their bearings (one per rafter, two per truss), the roof sheathing sheets
//     and the sheathing nails (a support line every 24 in or every 16 in across each sheet).
//
//   node how-many-trusses-bench.mjs     # prints the figures quoted on how-many-trusses.html
import { layoutRoof, sampleRoof } from "./roof.mjs";
import { samplePlan } from "./engine.mjs";
import { layoutFasteners } from "./fasteners.mjs";
import { pathToFileURL } from "node:url";

export const SPACINGS = /** @type {const} */ ([24, 19.2, 16]);
/** Houses, width x length in feet (the same four as the rafter, hip rafter and sheathing pages). */
export const HOUSES = /** @type {const} */ ([[24, 36], [28, 40], [32, 48], [36, 60]]);
export const PITCH = 6;
/** Board lengths a yard lists, inches: 8 to 24 ft in 2 ft steps (so the rafters on the wider houses fit). */
export const BOARDS = [8, 10, 12, 14, 16, 18, 20, 22, 24].map((f) => f * 12);

/** Every size in 8 to 24 ft at $1 a foot. */
export function benchPlan() {
  const plan = samplePlan();
  const stock = [];
  for (const size of ["2x4", "2x6", "2x8", "2x10", "2x12"]) for (const length of BOARDS) stock.push({ size, length, price: length / 12 });
  return { ...plan, stock };
}

/** The rule: length / spacing, rounded up, plus one. @param {number} lengthIn @param {number} spacing */
export const ruleTrusses = (lengthIn, spacing) => Math.ceil(lengthIn / spacing - 1e-9) + 1;

/** A gable roof as the calculator takes it, framed with trusses or with rafters. @param {number} widthIn @param {number} lengthIn @param {"trusses" | "rafters"} framing @param {number} spacing */
export function gable(widthIn, lengthIn, framing, spacing) {
  const base = { ...sampleRoof(), width: widthIn, length: lengthIn, pitch: PITCH, overhang: 12, gableOverhang: 12, ceilingJoist: undefined, collarTies: false };
  return framing === "trusses"
    ? { ...base, trusses: { spacing } }
    : { ...base, spacing, rafter: "2x8", ridge: "2x10", rakeFraming: { method: /** @type {const} */ ("ladder") } };
}

/** @param {any} roof @param {any} plan */
function laid(roof, plan) {
  const l = /** @type {any} */ (layoutRoof(roof, plan));
  if (!l.ok) throw new Error(l.errors.join("; "));
  return l;
}

/** Trusses the engine lays out along a length. @param {number} lengthIn @param {number} spacing @param {any} plan */
export const engineTrusses = (lengthIn, spacing, plan) => laid(gable(336, lengthIn, "trusses", spacing), plan).trusses.count;

/** Every length 240..720 in at one spacing: how often the rule matches, and where it is over. @param {number} spacing */
export function sweep(spacing, plan = benchPlan()) {
  let match = 0, over = 0, under = 0, maxOver = 0;
  for (let L = 240; L <= 720; L++) {
    const d = ruleTrusses(L, spacing) - engineTrusses(L, spacing, plan);
    if (d === 0) match++;
    else if (d > 0) { over++; maxOver = Math.max(maxOver, d); } else under++;
  }
  return { spacing, lengths: 481, match, over, under, maxOver };
}

/** Uplift ties at the bearings, as the fastener takeoff counts them. @param {any} l @param {any} plan */
const ties = (l, plan) => /** @type {any} */ (layoutFasteners({ rafterTies: true }, plan, /** @type {any} */ ({ walls: [], roof: l }))).rafterTies.count;

/** One house, framed both ways. @param {number} wFt @param {number} lenFt */
export function compare(wFt, lenFt, plan = benchPlan()) {
  const t = laid(gable(wFt * 12, lenFt * 12, "trusses", 24), plan);
  const r = laid(gable(wFt * 12, lenFt * 12, "rafters", 16), plan);
  return {
    wFt, lenFt,
    trusses: t.trusses.count, rule: ruleTrusses(lenFt * 12, 24),
    rafters: r.rafters.length, barges: r.barges.length, ridges: r.ridges.length, blocks: r.rakeBlocks.length,
    trussTies: ties(t, plan), rafterTies: ties(r, plan),
    sheets: t.sheets.count, rafterSheets: r.sheets.count,
    trussNails: t.sheets.nails, rafterNails: r.sheets.nails, trussPerSheet: t.sheets.nailsPerSheet, rafterPerSheet: r.sheets.nailsPerSheet,
  };
}

/** Every house. */
export const compares = (plan = benchPlan()) => HOUSES.map(([w, len]) => compare(w, len, plan));

/** The table rows the page carries; the test checks the page holds each one. */
export function pageRows(plan = benchPlan()) {
  const cell = (/** @type {any} */ x) => `<td class="n">${x}</td>`;
  const n = (/** @type {number} */ x) => x.toLocaleString("en-US");
  const sweepRows = SPACINGS.map((s) => { const r = sweep(s, plan); return `<tr><td>${s} in on centre</td>${cell(r.match)}${cell(r.over)}${cell(r.under)}</tr>`; });
  const houseRows = compares(plan).map((c) => `<tr><td>${c.wFt} x ${c.lenFt} ft</td>${cell(c.rule)}${cell(c.trusses)}${cell(`${c.rafters} + ${c.barges}`)}${cell(`${c.trussTies} / ${c.rafterTies}`)}${cell(c.sheets)}${cell(`${n(c.trussNails)} / ${n(c.rafterNails)}`)}</tr>`);
  return { sweepRows, houseRows };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const plan = benchPlan();
  for (const s of SPACINGS) console.log(JSON.stringify(sweep(s, plan)));
  for (const c of compares(plan)) console.log(JSON.stringify(c));
}
