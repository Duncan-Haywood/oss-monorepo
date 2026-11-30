// @ts-check
// Rake (gable end) wall studs: how much each stud grows per space, what a gable end wall's
// studs are when laid out, and how many boards they take ordered three ways: every stud
// bought at the tallest stud's board, one board per stud cut to its own length, and the
// studs paired from longer boards by the cutting-stock solver.
//
// Every length comes from the free wall takeoff's gable layout (ventures/wall-framing-takeoff/
// engine.mjs, `layoutWall` with `gable: { pitch }`): a level bottom plate, studs on the
// layout from the wall start, each cut to the long point of the slope above it, the eaves at
// the plan's stud length (a 92-5/8 in precut for an 8 ft wall). The board order uses the
// engine's cutting-stock solver (`optimizeStock`) over 8 to 20 ft and 24 ft boards priced by
// the foot, so its cost is lineal feet of lumber bought.
//
//   node rake-wall-bench.mjs     # prints the tables quoted on ventures/wall-framing-takeoff/rake-wall-studs.html
import { pathToFileURL } from "node:url";
// The free edition's engine (where the page is served); the bench lives here because this
// folder is not published, as roof-waste-bench.mjs explains.
import { layoutWall, optimizeStock, PRECUT, samplePlan } from "../../../wall-framing-takeoff/engine.mjs";
import { ftIn } from "./hip-rafter-bench.mjs";

/** Gable end widths, feet: the end walls of the hip and sheathing benches' houses. */
export const WIDTHS = /** @type {const} */ ([24, 28, 32, 36]);
export const PITCHES = /** @type {const} */ ([4, 6, 8, 10]);
/** Pitches in the step table. */
export const TABLE_PITCHES = [3, 4, 5, 6, 7, 8, 9, 10, 12];
/** Board lengths, inches; priced at 1 per foot so the solver's cost is lineal feet bought. */
export const STOCK = [96, 120, 144, 168, 192, 216, 240, 288].map((length) => ({ length, price: length / 12 }));

/** How much each stud is longer than the last, inches. @param {number} pitch @param {number} spacing */
export const studStep = (pitch, spacing) => (spacing * pitch) / 12;

/**
 * A plan with one gable end wall, no openings, 2x4 on 16 in, 8 ft eaves (92-5/8 in precut).
 * @param {number} widthFt @param {number} pitch @param {number} [spacing] @param {number} [studLength]
 */
export function rakePlan(widthFt, pitch, spacing = 16, studLength = PRECUT["8ft"]) {
  /** @type {import("../../../wall-framing-takeoff/engine.mjs").Wall} */
  const wall = { id: "Gable end", length: widthFt * 12, stud: "2x4", gable: { pitch } };
  return { ...samplePlan(), studSpacing: spacing, studLength, walls: [wall] };
}

/** The smallest listed board a piece fits in, kerf allowed. @param {number} length */
const boardFor = (length) => STOCK.find((s) => s.length >= length + 0.125) ?? null;

/**
 * One gable end wall: the studs and their order three ways.
 * @param {number} w feet @param {number} pitch rise in 12 @param {number} [spacing] inches
 */
export function measure(w, pitch, spacing = 16) {
  const plan = rakePlan(w, pitch, spacing);
  const wall = layoutWall(plan, plan.walls[0]);
  const studs = wall.members.filter((m) => m.orient === "v").map((m) => m.length);
  const plates = wall.members.filter((m) => m.kind === "plate");
  const studFeet = studs.reduce((s, l) => s + l, 0) / 12;
  const longest = Math.max(...studs);
  const tall = boardFor(longest);
  if (!tall) throw new Error(`no board for a ${longest} in stud`);
  // (a) every stud bought at the tallest stud's board: what a count of studs without a layout buys
  const tallest = { boards: studs.length, feet: (studs.length * tall.length) / 12, board: tall.length };
  // (b) one board per stud, the shortest listed length that holds it
  let singleFeet = 0;
  for (const l of studs) singleFeet += /** @type {{length:number}} */ (boardFor(l)).length / 12;
  // (c) paired: the cutting-stock solver over the same boards
  const byLen = new Map();
  for (const l of studs) byLen.set(l, (byLen.get(l) ?? 0) + 1);
  const sol = optimizeStock([...byLen].map(([length, qty]) => ({ length, qty })), STOCK);
  const pairedFeet = sol.bars.reduce((s, b) => s + b.length / 12, 0);
  return {
    w, pitch, spacing,
    studs: studs.length, shortest: Math.min(...studs), longest, studFeet,
    peakRise: /** @type {any} */ (wall).gable?.peakRise ?? 0,
    slopedPlate: plates.filter((p) => p.sloped).reduce((s, p) => s + p.length, 0),
    tallest,
    single: { boards: studs.length, feet: singleFeet },
    paired: { boards: sol.bars.length, feet: pairedFeet, bound: sol.bound, proven: sol.proven, twoOrMore: sol.bars.filter((b) => b.cuts.length >= 2).length },
    wall, bars: sol.bars,
  };
}

/** Every width and pitch. */
export function table() {
  const rows = [];
  for (const pitch of PITCHES) for (const w of WIDTHS) rows.push(measure(w, pitch));
  return rows;
}

/** The stud step table. */
export function steps() {
  return TABLE_PITCHES.map((pitch) => ({ pitch, s16: studStep(pitch, 16), s24: studStep(pitch, 24) }));
}

/**
 * The same studs paired from boards no longer than maxLen inches, over the walls whose tallest
 * stud fits one: what pairing saves when the yard's long boards are dear or out of stock.
 * @param {number} maxLen
 */
export function shortStock(maxLen, rows = table()) {
  const stock = STOCK.filter((s) => s.length <= maxLen);
  const fit = rows.filter((r) => r.longest + 0.125 <= maxLen);
  let single = 0, paired = 0, boards = 0, pairedBoards = 0;
  for (const r of fit) {
    const byLen = new Map();
    for (const m of r.wall.members) if (m.orient === "v") byLen.set(m.length, (byLen.get(m.length) ?? 0) + 1);
    const sol = optimizeStock([...byLen].map(([length, qty]) => ({ length, qty })), stock);
    single += r.single.feet; boards += r.single.boards;
    paired += sol.bars.reduce((s, b) => s + b.length / 12, 0); pairedBoards += sol.bars.length;
  }
  return { maxLen, walls: fit.length, single, paired, boards, pairedBoards };
}

/** Totals across the bench, for the page's findings. */
export function totals(rows = table()) {
  const sum = (/** @type {(r: any) => number} */ f) => rows.reduce((s, r) => s + f(r), 0);
  const over = (/** @type {number} */ feet, /** @type {number} */ need) => feet / need - 1;
  const span = (/** @type {(r: any) => number} */ f) => [Math.min(...rows.map(f)), Math.max(...rows.map(f))];
  return {
    studFeet: sum((r) => r.studFeet),
    tallestFeet: sum((r) => r.tallest.feet), singleFeet: sum((r) => r.single.feet), pairedFeet: sum((r) => r.paired.feet),
    tallestBoards: sum((r) => r.tallest.boards), singleBoards: sum((r) => r.single.boards), pairedBoards: sum((r) => r.paired.boards),
    tallestOver: span((r) => over(r.tallest.feet, r.studFeet)),
    singleOver: span((r) => over(r.single.feet, r.studFeet)),
    pairedOver: span((r) => over(r.paired.feet, r.studFeet)),
    proven: rows.filter((r) => r.paired.proven).length,
    maxGap: Math.max(...rows.map((r) => r.paired.feet - r.paired.bound)),
  };
}

const pct = (/** @type {number} */ x) => `${(x * 100).toFixed(1)}%`;

/** Table rows the page carries; the test checks the page holds each one. */
export function pageRows() {
  const cell = (/** @type {any} */ x) => `<td class="n">${x}</td>`;
  const stepRows = steps().map((s) => `<tr data-pitch="${s.pitch}"><td>${s.pitch}:12</td>${cell(`${s.s16.toFixed(2)} in`)}${cell(`${s.s24.toFixed(2)} in`)}</tr>`);
  const worked = measure(28, 6);
  const studRows = worked.wall.members.filter((m) => m.orient === "v").slice(0, Math.ceil(worked.studs / 2)).map((m, i) => `<tr data-stud="${i + 1}"><td>${i + 1}${i === 0 ? " (end stud)" : ""}</td>${cell(`${m.x} in`)}${cell(ftIn(m.length))}</tr>`);
  const benchRows = table().map((r) => `<tr data-rake="${r.w}-${r.pitch}"><td>${r.w} ft</td>${cell(`${r.pitch}:12`)}${cell(r.studs)}${cell(`${ftIn(r.shortest)} to ${ftIn(r.longest)}`)}${cell(r.studFeet.toFixed(0))}${cell(`${r.tallest.feet} (${pct(r.tallest.feet / r.studFeet - 1)})`)}${cell(`${r.single.feet} (${pct(r.single.feet / r.studFeet - 1)})`)}${cell(r.paired.boards)}${cell(`${r.paired.feet} (${pct(r.paired.feet / r.studFeet - 1)})`)}</tr>`);
  return { stepRows, studRows, benchRows, worked };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log("pitch | step 16 | step 24");
  for (const s of steps()) console.log(`${s.pitch}:12 | ${s.s16.toFixed(3)} | ${s.s24.toFixed(3)}`);
  console.log("width | pitch | studs | short-long | stud ft | tallest boards/ft | single ft | paired boards/ft | bound | proven | 2+");
  const rows = table();
  for (const r of rows) console.log(`${r.w} | ${r.pitch} | ${r.studs} | ${ftIn(r.shortest)}-${ftIn(r.longest)} | ${r.studFeet.toFixed(1)} | ${r.tallest.boards}x${r.tallest.board}/${r.tallest.feet} (${pct(r.tallest.feet / r.studFeet - 1)}) | ${r.single.feet} (${pct(r.single.feet / r.studFeet - 1)}) | ${r.paired.boards}/${r.paired.feet} (${pct(r.paired.feet / r.studFeet - 1)}) | ${r.paired.bound.toFixed(1)} | ${r.paired.proven} | ${r.paired.twoOrMore}`);
  console.log(totals(rows));
  for (const max of [192, 216, 240]) console.log(shortStock(max, rows));
  const w = measure(28, 6);
  console.log("28 ft at 6:12 bars:", w.bars.map((b) => `${b.length}: ${b.cuts.map((c) => c.length ?? c).join("+")}`).join(" | "), "sloped plate", w.slopedPlate, "peak rise", w.peakRise);
}
