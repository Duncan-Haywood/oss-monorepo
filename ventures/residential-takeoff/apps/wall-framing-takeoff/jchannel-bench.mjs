// @ts-check
// How much J-channel does a vinyl-sided house take, and where do the usual estimates go
// wrong? siding.mjs (the code the siding calculator and the material list run) trims the
// 20 one-storey houses of siding-bench.mjs: four footprints, each with level walls all round
// (a hip roof) and with a gable triangle on both end walls at 4:12, 6:12, 8:12 and 10:12,
// 36 x 80 in doors and 36 x 48 in windows. The J-channel it buys is counted and set against
// the two ways people estimate it.
//
// The J-channel: 12 ft 6 in pieces (150 in, a common length; an input), round every window
// a head and a sill 1 in past each jamb and two jambs, round every door a head and two
// jambs, and up the two sloped edges of every gable triangle, where the siding ends under the
// rake. Undersill trim: one run under each window, the window's width plus 1 in each side.
//
// The layouts:
//   packed   siding.mjs as it ships: every cut packed into 12 ft 6 in pieces by first fit
//            decreasing, so the offcut from one window's head makes another window's jamb
//   per opening  each opening (and each rake edge) cut from its own pieces, the offcut binned
// The two estimates:
//   openings only  the perimeter of every window and door, / 12.5 ft, plus 10%: the rakes forgotten
//   all edges      the openings' perimeter plus the rake edges, / 12.5 ft, plus 10%
//
// Not here: the soffit's J-channel along the wall top (eaves.mjs counts it with the soffit),
// the lap at a splice up a long rake, mitred tabs at window corners, gable vents and inside
// corners (none on these houses), and damaged pieces.
//
//   node jchannel-bench.mjs     # prints the tables quoted on how-much-j-channel.html
import { pathToFileURL } from "node:url";
import { layoutSiding } from "./siding.mjs";
import { packPieces } from "./trim.mjs";
import { BOARD, HOUSES, PITCHES, housePlan } from "./siding-bench.mjs";

export const STOCK = 150; // in, a 12 ft 6 in piece
export const EXTEND = 1; // in past each jamb at the head and sill
export { HOUSES, PITCHES };

/** The cuts round one opening, as siding.mjs makes them. @param {{ kind: string, width: number, height: number }} o */
export function openingCuts(o) {
  const out = [o.width + 2 * EXTEND, o.height, o.height];
  if (o.kind !== "door") out.push(o.width + 2 * EXTEND);
  return out;
}

/** The two sloped edges of a gable end wall, in inches. @param {number} lengthIn @param {number} pitch */
export function rakeEdges(lengthIn, pitch) {
  const run = lengthIn / 2, rise = run * (pitch / 12);
  return [Math.hypot(run, rise), Math.hypot(run, rise)];
}

/** Perimeter / 12.5 ft x 1.10, rounded up. @param {number} feet */
export const ruleCount = (feet) => Math.ceil((feet * 12 / STOCK) * 1.1 - 1e-9);

/** One house, counted. @param {number} wFt @param {number} lenFt @param {number} pitch */
export function count(wFt, lenFt, pitch) {
  const plan = housePlan(wFt, lenFt, pitch);
  const base = { stock: BOARD.stock, exposure: BOARD.exposure, jChannel: true, jChannelStock: STOCK, jChannelExtend: EXTEND, undersillTrim: true, undersillStock: STOCK };
  const s0 = /** @type {any} */ (layoutSiding({ ...base, waste: 0 }, plan));
  const s10 = /** @type {any} */ (layoutSiding(base, plan));
  if (!s0.ok || !s10.ok) throw new Error((s0.errors || s10.errors)[0]);
  const ops = plan.walls.flatMap((w) => w.openings);
  const doors = ops.filter((o) => o.kind === "door").length, windows = ops.length - doors;
  const edges = plan.walls.flatMap((w) => (w.gable ? rakeEdges(w.length, w.gable.pitch) : []));
  const openingFeet = ops.reduce((t, o) => t + openingCuts(o).reduce((a, b) => a + b, 0), 0) / 12;
  const rakeFeet = edges.reduce((a, b) => a + b, 0) / 12;
  const perOpening = ops.reduce((t, o) => t + packPieces(openingCuts(o), STOCK).boards, 0)
    + edges.reduce((t, e) => t + packPieces([e], STOCK).boards, 0);
  return {
    doors, windows, openingFeet, rakeFeet, feet: s0.jChannel.feet,
    packed: s0.jChannel.pieces, packed10: s10.jChannel.pieces, perOpening,
    ruleOpenings: ruleCount(openingFeet), ruleAll: ruleCount(openingFeet + rakeFeet),
    undersillFeet: s0.undersill.feet, undersill: s0.undersill.pieces, undersill10: s10.undersill.pieces,
  };
}

/** Every case, in siding-bench.mjs's order (pitch, then house). */
export function table() {
  const rows = [];
  for (const pitch of PITCHES) for (const [w, len] of HOUSES) rows.push({ w, len, pitch, ...count(w, len, pitch) });
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = table();
  console.log("house | gable | doors + windows | opening ft | rake ft | packed | packed +10% | per opening | openings-only rule | all-edges rule | undersill pieces (+10%)");
  for (const r of rows) console.log(`${r.w} x ${r.len} | ${r.pitch ? `${r.pitch}:12` : "none"} | ${r.doors} + ${r.windows} | ${r.openingFeet.toFixed(1)} | ${r.rakeFeet.toFixed(1)} | ${r.packed} | ${r.packed10} | ${r.perOpening} | ${r.ruleOpenings} | ${r.ruleAll} | ${r.undersill} (${r.undersill10})`);
  const gabled = rows.filter((r) => r.pitch > 0);
  const short = (/** @type {"ruleOpenings"|"ruleAll"} */ k) => rows.filter((r) => r[k] < r.packed10);
  console.log(`openings-only rule under the packed +10% count on ${short("ruleOpenings").length}/${rows.length} (${gabled.filter((r) => r.ruleOpenings < r.packed10).length}/${gabled.length} gabled); by ${Math.min(...rows.map((r) => r.packed10 - r.ruleOpenings))} to ${Math.max(...rows.map((r) => r.packed10 - r.ruleOpenings))} pieces`);
  console.log(`all-edges rule under the packed +10% count on ${short("ruleAll").length}/${rows.length}; rule minus packed +10%: ${Math.min(...rows.map((r) => r.ruleAll - r.packed10))} to ${Math.max(...rows.map((r) => r.ruleAll - r.packed10))}`);
  const share = gabled.map((r) => r.rakeFeet / (r.openingFeet + r.rakeFeet));
  console.log(`rake share of the J-channel on gabled houses: ${(Math.min(...share) * 100).toFixed(0)}% to ${(Math.max(...share) * 100).toFixed(0)}%`);
  console.log(`per opening minus packed: ${Math.min(...rows.map((r) => r.perOpening - r.packed))} to ${Math.max(...rows.map((r) => r.perOpening - r.packed))} pieces`);
}
