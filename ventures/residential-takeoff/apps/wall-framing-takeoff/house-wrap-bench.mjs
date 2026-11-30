// @ts-check
// How many rolls of house wrap does a house really take? Every course rolled out
// round the 20 one-storey houses of siding-bench.mjs (four footprints, level walls
// and gables at 4:12 to 10:12), with 8 ft and with 9 ft walls, counted against the
// rule siding.mjs ordered by until 2026-11-30 (wall area less openings, plus 10%
// for laps, divided by the roll's area) and against the same rule on the gross
// wall area. siding.mjs now orders the larger of the area rule and this layout
// (its own layWrap; the test checks the two agree on every house and roll).
//
// The rolls, all inputs (common sizes, not any one maker's product or instructions):
//   9 x 150    108 in wide, 150 ft long (1,350 sq ft)
//   10 x 150   120 in wide, 150 ft long (1,500 sq ft)
//   9 x 100    108 in wide, 100 ft long (900 sq ft)
// Laps, also inputs: 6 in where one course laps over the one below, 6 in where a
// roll ends inside a course and where a course closes on itself round the house.
//
// The layout:
//   start      the first course at the bottom plate; each next course up by the roll's width
//              less the 6 in lap. One more table starts it 2 in lower, lapping the sill joint
//              (an assumed figure), which on a 9 ft wall needs a second course of 9 ft wrap
//   ring       a course whose bottom edge is below the top of the wall runs the whole way
//              round the house in one piece and laps 6 in over its own start. It runs
//              straight over the doors and windows: a course of 9 ft wrap cannot stop at
//              a window, so what is cut out of the openings is bought anyway
//   gables     above the top of the wall, each gable wall's courses are as long as the
//              triangle is wide at the course's bottom edge (cut to the slope)
//   rolls      rolled out in order, ring courses first, then gable by gable; a roll's
//              remnant starts the next course, a join inside a course costs one end lap,
//              and a remnant under 24 in is thrown away (underlayment-bench.mjs's rollsFor)
//
// Not here: the rim joist or a second storey, bump-outs and inside corners, seam
// tape and fasteners (siding.mjs counts the sill and jamb flashing tape), torn
// wrap, and any maker's instructions on laps or direction.
//
//   node house-wrap-bench.mjs     # prints the tables quoted on how-much-house-wrap.html
import { pathToFileURL } from "node:url";
import { HOUSES, PITCHES, housePlan } from "./siding-bench.mjs";
import { courseCount, rollsFor } from "./underlayment-bench.mjs";
import { layoutSiding } from "./siding.mjs";

export { HOUSES, PITCHES };

/** Roll sizes in inches; `rated` is the sq ft the rule divides by. */
export const ROLLS = /** @type {const} */ ({
  r9x150: { label: "9 ft x 150 ft", width: 108, length: 1800, rated: 1350 },
  r10x150: { label: "10 ft x 150 ft", width: 120, length: 1800, rated: 1500 },
  r9x100: { label: "9 ft x 100 ft", width: 108, length: 1200, rated: 900 },
});
export const WALLS = /** @type {const} */ ([96, 108]); // in: 8 ft and 9 ft walls
export const HEAD_LAP = 6; // in, a course over the one below
export const END_LAP = 6; // in, a join inside a course, and where a ring course closes
export const BELOW = 0; // in below the bottom plate
export const SILL_LAP = 2; // in, the variant that laps the sill joint
export const LAP_ALLOWANCE = 0.1; // the rule's 10% (siding.mjs's wrapLap default)

const EPS = 1e-9;

/**
 * Course lengths, in inches, round one house: ring courses, then each gable wall's courses.
 * @param {number} wFt gable-end width @param {number} lenFt @param {number} pitch 0 = level walls
 * @param {number} height wall height, in @param {{ width: number }} roll @param {number} below
 */
export function courses(wFt, lenFt, pitch, height, roll, below = BELOW) {
  const w = wFt * 12, len = lenFt * 12, step = roll.width - HEAD_LAP;
  const rise = pitch > 0 ? (w / 2) * (pitch / 12) : 0;
  const ring = courseCount(height + below, roll.width, HEAD_LAP);
  const out = Array.from({ length: ring }, () => 2 * (w + len) + END_LAP);
  if (rise > 0) for (let g = 0; g < 2; g++) {
    for (let k = ring; ; k++) {
      const up = -below + k * step - height; // the course's bottom edge above the top of the wall
      if (up >= rise - EPS) break;
      out.push(up <= 0 ? w : w * (1 - up / rise));
    }
  }
  return out;
}

/** The rule: area x 1.10 / the roll's area, rounded up. @param {number} sqFt @param {number} rated */
export const ruleRolls = (sqFt, rated) => Math.ceil((sqFt * (1 + LAP_ALLOWANCE)) / rated - EPS);

/** One house at one wall height, counted for every roll. @param {number} wFt @param {number} lenFt @param {number} pitch @param {number} height @param {number} below */
export function count(wFt, lenFt, pitch, height, below = BELOW) {
  const plan = housePlan(wFt, lenFt, pitch);
  const s = /** @type {any} */ (layoutSiding({ height }, plan));
  if (!s.ok) throw new Error(s.errors[0]);
  /** @param {{ width: number, rated: number }} roll */
  const engine = (roll) => /** @type {any} */ (layoutSiding({ height, wrapRollSqFt: roll.rated, wrapRollWidth: roll.width, wrapBelow: below }, plan));
  const net = s.netSqFt, gross = s.netSqFt + s.openingSqFt;
  /** @type {Record<string, any>} */ const by = {};
  for (const [key, roll] of Object.entries(ROLLS)) {
    const c = courses(wFt, lenFt, pitch, height, roll, below);
    const e = engine(roll);
    const r = rollsFor(c, { length: roll.length, endLap: END_LAP });
    by[key] = {
      courses: c.length, rolls: r.rolls, usedFeet: r.used / 12,
      laidSqFt: (r.used * roll.width) / 144,
      rule: ruleRolls(net, roll.rated), gross: ruleRolls(gross, roll.rated),
      engine: e.wrapRolls, engineArea: e.wrapAreaRolls,
    };
  }
  return { netSqFt: net, grossSqFt: gross, openingSqFt: s.openingSqFt, ...by };
}

/** Every case: 20 houses x 2 wall heights (or one height and a `below`). @param {number} below @param {readonly number[]} walls */
export function table(below = BELOW, walls = WALLS) {
  const rows = [];
  for (const height of walls) for (const pitch of PITCHES) for (const [w, len] of HOUSES) rows.push({ w, len, pitch, height, ...count(w, len, pitch, height, below) });
  return rows;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = [...table(), ...table(SILL_LAP, [108]).map((r) => ({ ...r, height: 1080 }))];
  const pct = (/** @type {number} */ x) => `${(x * 100).toFixed(1)}%`;
  for (const height of [...WALLS, 1080]) {
    console.log(`\n${height === 1080 ? "9 ft walls, wrap 2 in below the plate" : `${height / 12} ft walls`}: house | gable | net | gross | ` + Object.values(ROLLS).map((r) => `${r.label}: courses, laid ft, laid, rule net, rule gross`).join(" | "));
    for (const r of rows.filter((x) => x.height === height)) {
      console.log(`${r.w} x ${r.len} | ${r.pitch || "none"} | ${r.netSqFt.toFixed(0)} | ${r.grossSqFt.toFixed(0)} | ` + Object.keys(ROLLS).map((k) => `${r[k].courses}, ${r[k].usedFeet.toFixed(0)}, ${r[k].rolls}, ${r[k].rule}, ${r[k].gross}`).join(" | "));
    }
    for (const k of Object.keys(ROLLS)) {
      const sub = rows.filter((x) => x.height === height);
      if (sub.some((x) => x[k].engine !== x[k].rolls)) console.log(`  ${k}: ENGINE DIFFERS`);
      const short = sub.filter((x) => x[k].rule < x[k].rolls), over = sub.filter((x) => x[k].rule > x[k].rolls);
      const gShort = sub.filter((x) => x[k].gross < x[k].rolls), gOver = sub.filter((x) => x[k].gross > x[k].rolls);
      const extra = sub.map((x) => x[k].laidSqFt / x.netSqFt - 1);
      console.log(`  ${k}: rule short on ${short.length}/20 (by ${short.map((x) => x[k].rolls - x[k].rule).join(",") || "-"}), over on ${over.length}; gross short ${gShort.length}, over ${gOver.length}; laid over net ${pct(Math.min(...extra))} to ${pct(Math.max(...extra))}`);
    }
  }
}
