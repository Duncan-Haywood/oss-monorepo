// @ts-check
// Hip roof rafters: the hip and valley factor, the jack rafter common difference, and how
// many boards the jack rafters of a hip roof take when they are bought one board per jack
// against when the jacks are paired from longer boards.
//
// Every length comes from the free roof calculator's hip layout (ventures/wall-framing-takeoff/
// roof.mjs, `shape: "hip"`): commons from the ridge to the eave plus the overhang, four hips
// at sqrt(2 + (pitch/12)^2) per foot of common run, and jacks on the rafter spacing from each
// corner, cut back to the hip's face. The board order uses the engine's cutting-stock solver
// (`optimizeStock` in engine.mjs) over 8 to 20 ft and 24 ft boards priced by the foot, so its cost is
// lineal feet of lumber bought.
//
//   node hip-rafter-bench.mjs     # prints the tables quoted on ventures/wall-framing-takeoff/hip-roof-rafters.html
import { pathToFileURL } from "node:url";
// The free edition's engine (where the page is served); the bench lives here because this
// folder is not published, as roof-waste-bench.mjs explains.
import { layoutRoof, sampleRoof } from "../../../wall-framing-takeoff/roof.mjs";
import { optimizeStock } from "../../../wall-framing-takeoff/engine.mjs";
import { benchPlan } from "./roof-waste-bench.mjs";

/** The same footprints and pitches as the roof sheathing and shingle benches, in feet. */
export const HOUSES = /** @type {const} */ ([[24, 36], [28, 40], [32, 48], [36, 60]]);
export const PITCHES = /** @type {const} */ ([4, 6, 8, 10]);
/** Pitches in the factor table. */
export const TABLE_PITCHES = [3, 4, 5, 6, 7, 8, 9, 10, 12];
/** Board lengths, inches; priced at 1 per foot so the solver's cost is lineal feet bought. */
export const STOCK = [96, 120, 144, 168, 192, 216, 240, 288].map((length) => ({ length, price: length / 12 }));

/** Common rafter slope factor: sloped length per foot of level run. @param {number} pitch */
export const slopeFactor = (pitch) => Math.sqrt(1 + (pitch / 12) ** 2);
/** Hip or valley factor: hip length per foot of common run (the hip runs sqrt 2 feet in plan for each). @param {number} pitch */
export const hipFactor = (pitch) => Math.sqrt(2 + (pitch / 12) ** 2);
/** Jack rafter common difference, inches, at a spacing in inches. @param {number} pitch @param {number} spacing */
export const commonDifference = (pitch, spacing) => spacing * slopeFactor(pitch);

/** The roof used everywhere: 12 in overhang, 2x8 commons and jacks on 16 in, 2x10 hips, a ridge board. */
export function hipRoof(w, len, pitch, spacing = 16) {
  return { ...sampleRoof(), width: w * 12, length: len * 12, pitch, spacing, shape: /** @type {const} */ ("hip"), rafter: "2x8", hip: "2x10", collarTies: false, ceilingJoist: undefined };
}

/** The smallest listed board a piece fits in, kerf allowed. @param {number} length */
const boardFor = (length) => STOCK.find((s) => s.length >= length + 0.125) ?? null;

/**
 * One house at one pitch: the hip layout and the jack board order both ways.
 * @param {number} w feet @param {number} len feet @param {number} pitch rise in 12
 */
export function measure(w, len, pitch, plan = benchPlan()) {
  const l = layoutRoof(hipRoof(w, len, pitch), plan);
  if (!l.ok) throw new Error(`${w} x ${len} ft at ${pitch}:12: ${l.errors?.[0]}`);
  const jacks = l.jacks;
  const jackFeet = jacks.reduce((s, j) => s + j.length, 0) / 12;
  // one board per jack: the shortest listed length that holds it
  let singleFeet = 0;
  for (const j of jacks) {
    const b = boardFor(j.length);
    if (!b) throw new Error(`no board for a ${j.length} in jack`);
    singleFeet += b.length / 12;
  }
  // paired: the cutting-stock solver over the same boards
  const byLen = new Map();
  for (const j of jacks) byLen.set(j.length, (byLen.get(j.length) ?? 0) + 1);
  const pieces = [...byLen].map(([length, qty]) => ({ length, qty }));
  const sol = optimizeStock(pieces, STOCK);
  const pairedFeet = sol.bars.reduce((s, b) => s + b.length / 12, 0);
  const perBoard = sol.bars.map((b) => b.cuts.length);
  return {
    w, len, pitch,
    common: l.rafterLength, commons: l.rafters.length,
    hip: l.hipLength, hips: l.hips.length,
    jacks: jacks.length, shortJack: Math.min(...jacks.map((j) => j.length)), longJack: Math.max(...jacks.map((j) => j.length)),
    jackFeet,
    single: { boards: jacks.length, feet: singleFeet },
    paired: { boards: sol.bars.length, feet: pairedFeet, bound: sol.bound, proven: sol.proven, twoOrMore: perBoard.filter((n) => n >= 2).length },
    layout: l,
  };
}

/** Every house and pitch. */
export function table() {
  const plan = benchPlan();
  const rows = [];
  for (const pitch of PITCHES) for (const [w, len] of HOUSES) rows.push(measure(w, len, pitch, plan));
  return rows;
}

/** The factor table. */
export function factors() {
  return TABLE_PITCHES.map((pitch) => ({ pitch, slope: slopeFactor(pitch), hip: hipFactor(pitch), cd16: commonDifference(pitch, 16), cd24: commonDifference(pitch, 24) }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pct = (/** @type {number} */ x) => `${(x * 100).toFixed(1)}%`;
  console.log("pitch | slope | hip | cd16 | cd24");
  for (const f of factors()) console.log(`${f.pitch}:12 | ${f.slope.toFixed(3)} | ${f.hip.toFixed(3)} | ${f.cd16.toFixed(3)} | ${f.cd24.toFixed(3)}`);
  console.log("house | pitch | common | hip | commons | jacks | short-long | jack ft | single boards/ft | paired boards/ft | bound | proven");
  for (const r of table()) {
    console.log(`${r.w}x${r.len} | ${r.pitch} | ${r.common} | ${r.hip} | ${r.commons} | ${r.jacks} | ${r.shortJack}-${r.longJack} | ${r.jackFeet.toFixed(1)} | ${r.single.boards}/${r.single.feet} (${pct(r.single.feet / r.jackFeet - 1)}) | ${r.paired.boards}/${r.paired.feet} (${pct(r.paired.feet / r.jackFeet - 1)}) | ${r.paired.bound.toFixed(1)} | ${r.paired.proven} | 2+ ${r.paired.twoOrMore}`);
  }
}

/** Lengths as a framer reads them, to the nearest 1/16 in. @param {number} inches */
export function ftIn(inches) {
  const n = Math.round(inches * 16);
  const ft = Math.floor(n / 192), rest = n - ft * 192, whole = Math.floor(rest / 16), frac = rest % 16;
  let f = "";
  if (frac) { let a = frac, b = 16; while (a % 2 === 0) { a /= 2; b /= 2; } f = `-${a}/${b}`; }
  return `${ft}' ${whole}${f}"`;
}

/** Table rows the page carries; the test checks the page holds each one. */
export function pageRows() {
  const cell = (/** @type {any} */ x) => `<td class="n">${x}</td>`;
  const pct = (/** @type {number} */ x) => `${(x * 100).toFixed(1)}%`;
  const factorRows = factors().map((f) => `<tr data-pitch="${f.pitch}"><td>${f.pitch}:12</td>${cell(f.slope.toFixed(3))}${cell(f.hip.toFixed(3))}${cell(`${f.cd16.toFixed(2)} in`)}${cell(`${f.cd24.toFixed(2)} in`)}</tr>`);
  const w = measure(28, 40, 6);
  const ds = [...new Set(w.layout.jacks.map((j) => j.d))];
  const jackRows = ds.map((d) => { const js = w.layout.jacks.filter((j) => j.d === d); return `<tr data-jack="${d}"><td>${d} in</td>${cell(ftIn(js[0].length))}${cell(js.length)}</tr>`; });
  const benchRows = table().map((r) => `<tr data-hip="${r.w}x${r.len}-${r.pitch}"><td>${r.w} x ${r.len} ft</td>${cell(`${r.pitch}:12`)}${cell(ftIn(r.common))}${cell(ftIn(r.hip))}${cell(r.jacks)}${cell(r.jackFeet.toFixed(0))}${cell(r.single.boards)}${cell(`${r.single.feet} (${pct(r.single.feet / r.jackFeet - 1)})`)}${cell(r.paired.boards)}${cell(`${r.paired.feet} (${pct(r.paired.feet / r.jackFeet - 1)})`)}</tr>`);
  return { factorRows, jackRows, benchRows, worked: w };
}
