// @ts-check
// How many ceiling joists does a gable roof take, and what boards do you buy for them? The roof
// calculator's ceiling joists (roof.mjs, ceilingJoistRows: one joist beside each rafter pair, the full
// building width when one board spans it, else two pieces lapped 6 in over an interior bearing wall)
// against the rules people use: length / spacing + 1 for the count, and one board the width of the
// house (or two half-width boards) for the length.
//
// Four measurements, on generated roofs, not real plans:
//  1. Every building length from 20 ft 0 in to 60 ft 0 in, an inch at a time, at 16 and 24 in on
//     centre: how often length / spacing + 1 gives the engine's number of joists.
//  2. Widths from 20 to 40 ft in 2 ft steps, 2x6 joists, 8 to 24 ft boards: the piece the engine
//     cuts, the board the cutting-stock solver buys for it, and the feet bought per joist line.
//  3. The same widths with the bearing wall moved off centre, up to 2 ft either way an inch at a
//     time: the fewest feet per joist line any position needs, against the centred wall.
//  4. The order for four houses at 16 and 24 in: joists, pieces, boards and lineal feet bought.
//
//   node how-many-ceiling-joists-bench.mjs     # prints the figures quoted on how-many-ceiling-joists.html
import { layoutRoof, roofCuts } from "./roof.mjs";
import { optimizeStock } from "./engine.mjs";
import { benchPlan, gable, rulePairs, ftIn, HOUSES } from "./how-many-rafters-bench.mjs";
import { pathToFileURL } from "node:url";

export const SPACINGS = /** @type {const} */ ([16, 24]);
/** Building widths (eave wall to eave wall, outside), feet. */
export const WIDTHS = [20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40];
const KERF = 0.125;
const SIZE = "2x6";

/** A gable roof with 2x6 ceiling joists. @param {number} widthIn @param {number} lengthIn @param {number} spacing @param {object} [extra] */
export const roof = (widthIn, lengthIn, spacing = 16, extra = {}) => gable(widthIn, lengthIn, 6, spacing, { ceilingJoist: SIZE, ...extra });

/** Lay a roof out or throw. @param {any} r @param {any} plan */
function lay(r, plan) {
  const l = /** @type {any} */ (layoutRoof(r, plan));
  if (!l.ok) throw new Error(l.errors.join("; "));
  return l;
}

/** Joist lines (one per rafter pair) the engine lays out along a length; a 20 ft wide house, so one piece each. */
export function engineJoists(/** @type {number} */ lengthIn, /** @type {number} */ spacing, plan = benchPlan()) {
  return lay(roof(240, lengthIn, spacing), plan).ceilingJoists.length;
}

/** Every length 240..720 in at one spacing: how often the rule matches. @param {number} spacing */
export function sweep(spacing, plan = benchPlan()) {
  let match = 0, over = 0, under = 0;
  for (let L = 240; L <= 720; L++) {
    const d = rulePairs(L, spacing) - engineJoists(L, spacing, plan);
    if (d === 0) match++; else if (d > 0) over++; else under++;
  }
  return { spacing, lengths: 481, match, over, under };
}

/** Boards the solver buys for a list of pieces. @param {{ length: number, qty: number }[]} pieces */
export function buy(pieces, plan = benchPlan()) {
  const res = optimizeStock(pieces, plan.stock.filter((s) => s.size === SIZE), KERF);
  /** @type {Record<number, number>} */
  const boards = {};
  for (const b of res.bars) boards[b.length / 12] = (boards[b.length / 12] || 0) + 1;
  return { count: res.bars.length, feet: res.bars.reduce((t, b) => t + b.length, 0) / 12, boards };
}

/** Pieces in one joist line at a width, and the boards for that line. @param {number} wFt */
export function widthRow(wFt, plan = benchPlan()) {
  const l = lay(roof(wFt * 12, 480), plan);
  const per = l.ceilingJoists.length / rulePairs(480, 16); // 40 ft at 16 in: 31 joist lines
  const piece = l.ceilingJoists[0].length;
  const line = buy([{ length: piece, qty: per }], plan);
  return { wFt, pieces: per, piece, boardFt: Math.max(...Object.keys(line.boards).map(Number)), feet: line.feet, over: line.feet - wFt };
}

/** Fewest feet per joist line with the bearing wall anywhere within 2 ft of centre, an inch at a time. @param {number} wFt */
export function bearingRow(wFt, plan = benchPlan()) {
  const W = wFt * 12;
  const centred = buy([{ length: W / 2 + 3, qty: 2 }], plan).feet;
  let best = Infinity, at = 0;
  for (let d = 0; d <= 24; d++) {
    const mid = W / 2 - d; // the wall d in off centre (either way is the same by symmetry)
    const r = lay(roof(W, 480, 16, { ceilingBearing: mid }), plan);
    const ps = r.ceilingJoists.slice(0, 2).map((/** @type {any} */ j) => j.length);
    const feet = buy(ps.map((length) => ({ length, qty: 1 })), plan).feet;
    if (feet < best - 1e-9) { best = feet; at = d; }
  }
  return { wFt, centred, best, at };
}

/** One house at one spacing, ordered. @param {number} wFt @param {number} lenFt @param {number} spacing */
export function order(wFt, lenFt, spacing, plan = benchPlan()) {
  const l = lay(roof(wFt * 12, lenFt * 12, spacing), plan);
  const cuts = roofCuts(l).filter((c) => c.kind === "ceiling joist");
  const b = buy(cuts.map((c) => ({ length: c.length, qty: c.qty })), plan);
  const lines = rulePairs(lenFt * 12, spacing);
  return { wFt, lenFt, spacing, rule: lines, pieces: l.ceilingJoists.length, piece: l.ceilingJoists[0].length, boards: b.count, feet: b.feet, widthFeet: lines * wFt };
}

/** Every house at both spacings. */
export function orders(plan = benchPlan()) {
  return SPACINGS.flatMap((s) => HOUSES.map(([w, len]) => order(w, len, s, plan)));
}

/** The table rows the page carries; the test checks the page holds each one. */
export function pageRows(plan = benchPlan()) {
  const cell = (/** @type {any} */ x) => `<td class="n">${x}</td>`;
  const sweepRows = SPACINGS.map((s) => { const r = sweep(s, plan); return `<tr><td>${s} in on centre</td>${cell(r.match)}${cell(r.over)}${cell(r.under)}</tr>`; });
  const widthRows = WIDTHS.map((w) => {
    const r = widthRow(w, plan), b = w >= 26 ? bearingRow(w, plan) : null;
    return `<tr><td>${w} ft</td>${cell(r.pieces === 1 ? "one" : "two, lapped")}${cell(ftIn(r.piece))}${cell(`${r.boardFt} ft`)}${cell(r.feet)}${cell(b ? (b.best < b.centred ? `${b.best} (${b.at}+ in off centre)` : "same") : "-")}</tr>`;
  });
  const orderRows = orders(plan).map((o) => `<tr><td>${o.wFt} x ${o.lenFt} ft</td>${cell(`${o.spacing} in`)}${cell(o.rule)}${cell(o.pieces)}${cell(ftIn(o.piece))}${cell(o.boards)}${cell(o.feet)}${cell(o.widthFeet)}</tr>`);
  return { sweepRows, widthRows, orderRows };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const plan = benchPlan();
  for (const s of SPACINGS) console.log(JSON.stringify(sweep(s, plan)));
  for (const w of WIDTHS) console.log(JSON.stringify({ ...widthRow(w, plan), ...(w >= 26 ? { bearing: bearingRow(w, plan) } : {}) }));
  for (const o of orders(plan)) console.log(JSON.stringify(o));
}
