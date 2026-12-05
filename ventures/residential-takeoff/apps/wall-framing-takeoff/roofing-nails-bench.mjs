// @ts-check
// How many roofing nails does a shingle roof really take? Every field shingle
// and cut piece laid course by course on the 16 rectangular roofs of
// shingle-bench.mjs (four house sizes at four pitches, each as a gable and as a
// hip, 12 in overhang), nailed piece by piece, then counted against the usual
// rule: 320 nails a square plus the roof's waste (roof.mjs's default rate,
// 4 nails x 80 three-tab shingles to the square; 480 for six nails), 10% on a
// gable and 15% on a hip as roof.mjs adds.
//
// The shingles, all inputs (common sizes, not any one maker's product or instructions):
//   laminated   39-3/8 x 13-1/4 in at a 5-5/8 in exposure (shingle-bench.mjs's SHINGLE)
//   three-tab   36 x 12 in at a 5 in exposure, joints stepped 6 in per course
//
// The nailing, typed rules (the shingle maker's wrapper decides the real pattern):
//   a whole shingle   `perShingle` nails: 4 (standard) or 6 (high-wind), one 1 in in from
//                     each end and the rest evenly between
//   a cut piece       one nail 1 in in from each end and the pattern's spacing between, so
//                     2 + floor((piece - 2 in) / spacing); a piece of 2 in or less gets 1
//   offcuts           a piece cut from an offcut is still a piece laid, so the nail count does
//                     not depend on whether offcuts are reused
//
// Field shingles only. Starter strip, ridge and hip cap, underlayment fasteners,
// valleys, flashing, dormers, misses and dropped nails are not here.
//
//   node roofing-nails-bench.mjs     # prints the tables quoted on how-many-roofing-nails.html
import { pathToFileURL } from "node:url";
import { HOUSES, PITCHES, SHINGLE, coursePieces, planeArea, planes } from "./shingle-bench.mjs";

export { HOUSES, PITCHES };

/** The two shingles, in inches (shingle-bench.mjs's shape). */
export const SHINGLES = /** @type {const} */ ({
  laminated: { label: "Laminated, 39-3/8 x 13-1/4 in, 5-5/8 in exposure", ...SHINGLE },
  threeTab: { label: "Three-tab, 36 x 12 in, 5 in exposure", length: 36, height: 12, exposure: 5, perBundle: 26, stagger: 6, staggerCourses: 6, minOffcut: 6 },
});
export const EDGE = 1; // in, first and last nail in from a shingle's or a piece's end
export const RULE_PER_SQUARE = 320; // roof.mjs's default nailsPerSquare
export const NAILS_PER_LB = 150; // roof.mjs's default; read the box
const EPS = 1e-9;

/** Nails in a piece `len` in long cut from a shingle nailed with `perShingle`. @param {number} len @param {number} shingleLength @param {number} perShingle */
export function pieceNails(len, shingleLength, perShingle) {
  if (len >= shingleLength - EPS) return perShingle;
  if (len <= 2 * EDGE + EPS) return 1;
  const spacing = (shingleLength - 2 * EDGE) / (perShingle - 1);
  return 2 + Math.floor((len - 2 * EDGE) / spacing - EPS);
}

/**
 * One roof, nailed: pieces laid, nails, area, nails a square, and the rule's count.
 * @param {number} wFt @param {number} lenFt @param {number} pitch @param {"gable"|"hip"} shape
 * @param {number} perShingle @param {{ length: number, exposure: number, stagger: number, staggerCourses: number }} [s]
 */
export function nailRoof(wFt, lenFt, pitch, shape, perShingle, s = SHINGLE) {
  let whole = 0, cut = 0, nails = 0, area = 0;
  for (const p of planes(wFt, lenFt, pitch, shape)) {
    area += planeArea(p) * p.count;
    for (let c = 0; c < p.count; c++) for (const course of coursePieces(p, /** @type {any} */ (s))) {
      whole += course.whole;
      nails += course.whole * perShingle;
      for (const e of course.ends) { cut++; nails += pieceNails(e.length, s.length, perShingle); }
    }
  }
  const waste = shape === "hip" ? 1.15 : 1.1;
  return { whole, cut, nails, area, perSquare: (nails / area) * 100, rule: ruleNails(area, waste, (RULE_PER_SQUARE * perShingle) / 4) };
}

/** roof.mjs's rule: squares x waste x 320, rounded up. @param {number} area sq ft @param {number} waste @param {number} [rate] */
export const ruleNails = (area, waste, rate = RULE_PER_SQUARE) => Math.ceil((area / 100) * waste * rate - EPS);

/** Nails one square of whole shingles takes with no cuts: 100 sq ft / exposed area x nails. @param {{ length: number, exposure: number }} s @param {number} perShingle */
export const flatSquare = (s, perShingle) => (14400 / (s.length * s.exposure)) * perShingle;

/** Every roof, both shingles, 4 and 6 nails. */
export function table() {
  const rows = [];
  for (const pitch of PITCHES) for (const [w, len] of HOUSES) {
    /** @type {any} */
    const row = { w, len, pitch };
    for (const shape of /** @type {const} */ (["gable", "hip"])) {
      /** @type {any} */
      const cell = {};
      for (const [key, s] of Object.entries(SHINGLES)) cell[key] = { four: nailRoof(w, len, pitch, shape, 4, s), six: nailRoof(w, len, pitch, shape, 6, s) };
      row[shape] = cell;
    }
    rows.push(row);
  }
  return rows;
}

/** Lowest and highest of a list. @param {number[]} xs */
const range = (xs) => ({ min: Math.min(...xs), max: Math.max(...xs) });

/** The summary the page quotes: per shingle, shape and pattern, nails a square and rule over laid. */
export function summary(rows = table()) {
  const out = [];
  for (const key of Object.keys(SHINGLES)) for (const shape of ["gable", "hip"]) for (const pat of ["four", "six"]) {
    const cells = rows.map((r) => r[shape][key][pat]);
    out.push({
      shingle: key, shape, perShingle: pat === "four" ? 4 : 6,
      perSquare: range(cells.map((c) => c.perSquare)),
      ruleOver: range(cells.map((c) => c.rule / c.nails - 1)),
      ruleShort: cells.filter((c) => c.rule < c.nails).length,
    });
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pct = (/** @type {number} */ x) => `${(x * 100).toFixed(1)}%`;
  for (const [key, s] of Object.entries(SHINGLES)) console.log(`${s.label}: ${flatSquare(s, 4).toFixed(1)} nails a flat square at 4, ${flatSquare(s, 6).toFixed(1)} at 6`);
  const rows = table();
  for (const key of Object.keys(SHINGLES)) {
    console.log(`\n${SHINGLES[/** @type {keyof typeof SHINGLES} */ (key)].label}: house | pitch | surface | gable 4 / 6 nails (rule) | hip 4 / 6 nails (rule)`);
    for (const r of rows) {
      const g = r.gable[key], h = r.hip[key];
      console.log(`${r.w} x ${r.len} | ${r.pitch}:12 | ${Math.round(g.four.area)} | ${g.four.nails} / ${g.six.nails} (${g.four.rule}) | ${h.four.nails} / ${h.six.nails} (${h.four.rule})`);
    }
  }
  console.log("\nshingle | shape | nails each | nails a square laid | rule over laid | rule short");
  for (const x of summary(rows)) console.log(`${x.shingle} | ${x.shape} | ${x.perShingle} | ${x.perSquare.min.toFixed(0)} to ${x.perSquare.max.toFixed(0)} | ${pct(x.ruleOver.min)} to ${pct(x.ruleOver.max)} | ${x.ruleShort}/16`);
}
