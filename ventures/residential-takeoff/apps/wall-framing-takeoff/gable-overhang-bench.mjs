// @ts-check
// Gable (rake) overhang framing: the barge rafters and the ladder blocks or lookouts that hold a
// gable roof's overhang past the end walls, counted on 12 invented gable roofs, and what they add
// to the roof's lumber order once the cutting-stock solver has packed them in with the rafters.
//
// Every piece comes from the free roof takeoff (ventures/wall-framing-takeoff/roof.mjs,
// `layoutRoof` with `rakeFraming`, since 2026-12-01): a barge rafter of the common rafter's length on
// each plane at each gable end, and blocks (ladder) or flat 2x4 lookouts every 24 in along the slope,
// floor(barge / 24) + 1 per barge. The order packs each size's pieces into 8 to 20 ft and 24 ft boards
// priced by the foot (the engine's `optimizeStock`, 1/8 in kerf), so its cost is lineal feet bought.
// "Added" is the order with the rake framing less the same roof's order with `method: "none"`.
//
//   node gable-overhang-bench.mjs     # prints the tables quoted on gable-overhang-framing.html
import { pathToFileURL } from "node:url";
// The free edition's engine (where the page is served); the bench lives here because this folder is
// not published, as roof-waste-bench.mjs explains.
import { optimizeStock, samplePlan } from "../../../wall-framing-takeoff/engine.mjs";
import { layoutRoof, roofCuts, sampleRoof } from "../../../wall-framing-takeoff/roof.mjs";
import { ftIn } from "./hip-rafter-bench.mjs";

/** Roof widths (gable end walls), feet; every roof is 40 ft long. */
export const WIDTHS = /** @type {const} */ ([24, 28, 32, 36]);
export const PITCHES = /** @type {const} */ ([4, 6, 8]);
/** Board lengths, inches; priced at 1 per foot so the solver's cost is lineal feet bought. */
export const LENGTHS = [96, 120, 144, 168, 192, 216, 240, 288];
const SIZES = ["2x4", "2x6", "2x8", "2x10", "2x12"];
/** The three ways the table frames each roof's rake: [rake inches, method]. */
export const CASES = /** @type {const} */ ([[12, "ladder"], [24, "ladder"], [24, "lookouts"]]);
const RAKE_KINDS = ["barge rafter", "rake ladder block", "rake lookout"];

/** A plan with no walls and every size listed 8 to 20 ft and 24 ft. */
export function benchPlan() {
  return { ...samplePlan(), walls: [], stock: SIZES.flatMap((size) => LENGTHS.map((length) => ({ size, length, price: length / 12 }))) };
}

/**
 * One gable roof: 40 ft long, 12 in eaves, rafters 16 in o.c. (2x8 up to 28 ft wide, 2x10 past it),
 * the sample roof's 2x10 ridge, 2x6 ceiling joists and collar ties.
 * @param {number} widthFt @param {number} pitch @param {number} rake inches @param {string} method
 */
export function benchRoof(widthFt, pitch, rake, method) {
  return { ...sampleRoof(), width: widthFt * 12, length: 480, pitch, gableOverhang: rake, rafter: widthFt >= 32 ? "2x10" : "2x8", rakeFraming: { method: /** @type {any} */ (method) } };
}

/** Boards and lineal feet bought for a cut list, each size packed on its own. @param {{size: string, length: number, qty: number}[]} cuts */
export function order(cuts) {
  let boards = 0, feet = 0;
  for (const size of new Set(cuts.map((c) => c.size))) {
    const res = optimizeStock(cuts.filter((c) => c.size === size).map((c) => ({ length: c.length, qty: c.qty })), LENGTHS.map((length) => ({ length, price: length / 12 })), 0.125);
    boards += res.bars.length;
    feet += res.bars.reduce((s, b) => s + b.length, 0) / 12;
  }
  return { boards, feet };
}

/**
 * The rake framing of one roof and what it adds to the order.
 * @param {number} w feet @param {number} pitch @param {number} rake inches @param {string} method
 */
export function measure(w, pitch, rake, method) {
  const plan = benchPlan();
  const l = /** @type {any} */ (layoutRoof(benchRoof(w, pitch, rake, method), plan));
  const n = /** @type {any} */ (layoutRoof(benchRoof(w, pitch, rake, "none"), plan));
  if (!l.ok || !n.ok) throw new Error(`${w} ft at ${pitch}:12: ${(l.errors || n.errors).join(" ")}`);
  const cuts = roofCuts(l), rk = cuts.filter((c) => RAKE_KINDS.includes(c.kind));
  const blocks = rk.filter((c) => c.kind !== "barge rafter");
  const withRake = order(cuts), without = order(roofCuts(n));
  return {
    w, pitch, rake, method: l.rakeFraming.method, rafter: l.rafterSize,
    barge: l.rafterLength, barges: l.barges.length, perBarge: l.rakeFraming.perBarge,
    blocks: blocks.reduce((s, c) => s + c.qty, 0), blockSize: blocks[0].size, blockLength: blocks[0].length, backTo: l.rakeFraming.backTo,
    pieceFeet: rk.reduce((s, c) => s + c.qty * c.length, 0) / 12,
    boardsAdded: withRake.boards - without.boards, feetAdded: withRake.feet - without.feet,
    roofFeet: without.feet, roofBoards: without.boards,
  };
}

/** Every roof, each framed the three ways. */
export function table() {
  const rows = [];
  for (const pitch of PITCHES) for (const w of WIDTHS) rows.push({ w, pitch, cases: CASES.map(([rake, method]) => measure(w, pitch, rake, method)) });
  return rows;
}

/** The worked roof (28 x 40 ft at 6:12) at four rakes, both ways where both apply. */
export function worked() {
  return [[6, "ladder"], [12, "ladder"], [12, "lookouts"], [16, "ladder"], [16, "lookouts"], [24, "ladder"], [24, "lookouts"]].map(([rake, method]) => measure(28, 6, /** @type {number} */ (rake), /** @type {string} */ (method)));
}

/** Totals for the page's findings. */
export function totals(rows = table()) {
  const col = (/** @type {number} */ i) => rows.map((r) => r.cases[i]);
  const span = (/** @type {any[]} */ xs, /** @type {(x: any) => number} */ f) => [Math.min(...xs.map(f)), Math.max(...xs.map(f))];
  const out = CASES.map(([rake, method], i) => {
    const xs = col(i);
    return {
      rake, method,
      boardsAdded: span(xs, (x) => x.boardsAdded), feetAdded: span(xs, (x) => x.feetAdded), pieceFeet: span(xs, (x) => x.pieceFeet),
      share: span(xs, (x) => x.feetAdded / x.roofFeet),
      onlyBarges: xs.filter((x) => x.boardsAdded === x.barges).length,
      // lineal feet bought per foot of rake pieces: under 1 when blocks come out of rafter offcuts
      bought: span(xs, (x) => x.feetAdded / x.pieceFeet),
    };
  });
  // lookouts against a ladder at the same 24 in rake, roof by roof
  const extra = rows.map((r) => r.cases[2].feetAdded - r.cases[1].feetAdded);
  return { cases: out, lookoutExtra: [Math.min(...extra), Math.max(...extra)] };
}

const pct = (/** @type {number} */ x) => `${(x * 100).toFixed(1)}%`;

/** Table rows the page carries; the test checks the page holds each one. */
export function pageRows() {
  const cell = (/** @type {any} */ x) => `<td class="n">${x}</td>`;
  const how = (/** @type {any} */ m) => (m.method === "ladder" ? `${m.blocks} ${m.blockSize} blocks, ${ftIn(m.blockLength)}` : `${m.blocks} ${m.blockSize} lookouts, ${ftIn(m.blockLength)}`);
  const workedRows = worked().map((m) => `<tr data-worked="${m.rake}-${m.method}"><td>${m.rake} in</td><td>${m.method}</td>${cell(how(m))}${cell(m.pieceFeet.toFixed(1))}${cell(`+${m.boardsAdded}`)}${cell(`+${m.feetAdded}`)}</tr>`);
  const benchRows = table().map((r) => {
    const [a, b, c] = r.cases;
    const k = (/** @type {any} */ m) => cell(`+${m.boardsAdded} / +${m.feetAdded} ft`);
    return `<tr data-roof="${r.w}-${r.pitch}"><td>${r.w} x 40 ft</td>${cell(`${r.pitch}:12`)}${cell(`${a.rafter}, ${ftIn(a.barge)}`)}${cell(a.perBarge)}${cell(a.roofFeet)}${k(a)}${k(b)}${k(c)}</tr>`;
  });
  return { workedRows, benchRows };
}

export { pct };

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log("worked 28 x 40 at 6:12");
  for (const m of worked()) console.log(m.rake, m.method, m.barges, ftIn(m.barge), m.perBarge, m.blocks, m.blockSize, ftIn(m.blockLength), "backTo", m.backTo, "pieces ft", m.pieceFeet.toFixed(1), "+boards", m.boardsAdded, "+ft", m.feetAdded, "roof", m.roofBoards, m.roofFeet);
  const rows = table();
  for (const r of rows) console.log(r.w, r.pitch, r.cases.map((m) => `${m.rake}${m.method[1]} ${m.blocks}x${ftIn(m.blockLength)} pcs ${m.pieceFeet.toFixed(1)} +${m.boardsAdded}b +${m.feetAdded}ft (${pct(m.feetAdded / m.roofFeet)})`).join(" | "), "roof", r.cases[0].roofFeet);
  console.log(JSON.stringify(totals(rows), null, 1));
}
