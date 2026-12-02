// @ts-check
// How many roofing nails does a shingle roof take, and where does "320 a square" come from?
// Every field shingle laid course by course (shingle-bench.mjs's layout) on the same 16
// rectangular roofs, each as a gable and as a hip, for two shingles at 4 and at 6 nails a
// shingle, then counted against roof.mjs's default order: squares x 320 x its waste factor
// (1.10 on a gable, 1.15 on a hip).
//
// The shingles (every figure an input, a common size, not one maker's product):
//   laminated  39-3/8 x 13-1/4 in at a 5-5/8 in exposure (shingle-bench.mjs's SHINGLE)
//   3-tab      36 x 12 in at a 5 in exposure, joints stepped 6 in a course
// A square (100 sq ft) holds 14,400 / (length x exposure) exposed shingles: 80 of the 3-tab,
// 65.0 of the laminated. 80 x 4 = 320, roof.mjs's default rate.
//
// Nails a laid piece takes (the bench's own rule, typed here, not a maker's schedule):
//   a whole shingle      the typed count, 4 or 6
//   an end piece         its share of the count by length, rounded up, never fewer than 2
//                        (a piece fixed at one point swings): ceil(n x piece / shingle), min 2
// Offcuts reused at the far end of a course are pieces like any other, so the count is the
// same whether the offcut came from the bin or a new shingle.
//
// Field shingles only: starter strip, ridge and hip cap, and underlayment fasteners are
// separate lines (roof.mjs counts cap and starter nails only when their rates are typed).
// Dropped and bent nails are not here; the laid count is what holds the shingles on.
//
//   node roofing-nails-bench.mjs     # prints the tables quoted on how-many-roofing-nails.html
import { pathToFileURL } from "node:url";
import { HOUSES, PITCHES, SHINGLE, coursePieces, planes, planeArea } from "./shingle-bench.mjs";

/** The two shingles, in inches. */
export const SHINGLES = /** @type {const} */ ({
  laminated: SHINGLE,
  threeTab: { length: 36, height: 12, exposure: 5, perBundle: 26, stagger: 6, staggerCourses: 6, minOffcut: 6 },
});
export const NAILS = /** @type {const} */ ([4, 6]);
/** roof.mjs's defaults: nails a square, nails a pound, pounds a box, waste by shape. */
export const ENGINE = /** @type {const} */ ({ nailsPerSquare: 320, nailsPerLb: 150, nailBoxLb: 30, waste: { gable: 1.1, hip: 1.15 } });

const EPS = 1e-9;

/** Nails one laid piece takes. @param {number} piece in @param {number} shingle in @param {number} n */
export const pieceNails = (piece, shingle, n) => (piece >= shingle - EPS ? n : Math.max(2, Math.ceil((n * piece) / shingle - EPS)));

/**
 * One roof, nailed.
 * @param {number} wFt @param {number} lenFt @param {number} pitch @param {"gable"|"hip"} shape
 * @param {keyof typeof SHINGLES} kind @param {number} n nails a whole shingle
 */
export function nail(wFt, lenFt, pitch, shape, kind, n) {
  const s = SHINGLES[kind];
  let nails = 0, whole = 0, ends = 0, area = 0;
  for (const p of planes(wFt, lenFt, pitch, shape)) {
    area += planeArea(p) * p.count;
    for (let c = 0; c < p.count; c++) for (const course of coursePieces(p, /** @type {typeof SHINGLE} */ (/** @type {unknown} */ (s)))) { // shingle-bench types its shingle as the laminated literal
      whole += course.whole;
      nails += course.whole * n;
      for (const e of course.ends) { ends++; nails += pieceNails(e.length, s.length, n); }
    }
  }
  const squares = area / 100;
  const engine = Math.ceil(squares * ENGINE.waste[shape] * ENGINE.nailsPerSquare - EPS);
  // The area rule a roofer can do in their head: squares x shingles a square x nails a shingle.
  const perSquareRule = (14400 / (s.length * s.exposure)) * n;
  return { nails, whole, ends, area, squares, perSquare: nails / squares, engine, areaRule: Math.ceil(squares * perSquareRule - EPS), perSquareRule };
}

/** Every case: { w, len, pitch, shape, kind, n, ...nail() }. */
export function table() {
  const rows = [];
  for (const kind of /** @type {(keyof typeof SHINGLES)[]} */ (Object.keys(SHINGLES))) for (const n of NAILS)
    for (const shape of /** @type {const} */ (["gable", "hip"])) for (const pitch of PITCHES) for (const [w, len] of HOUSES)
      rows.push({ w, len, pitch, shape, kind, n, ...nail(w, len, pitch, shape, kind, n) });
  return rows;
}

/** Lowest, highest and mean of a list. @param {number[]} xs */
export function spread(xs) {
  return { min: Math.min(...xs), max: Math.max(...xs), mean: xs.reduce((t, x) => t + x, 0) / xs.length };
}

/** The page's summary: per shingle, nails and shape, nails a square and engine minus laid. */
export function summary(rows = table()) {
  const out = [];
  for (const kind of Object.keys(SHINGLES)) for (const n of NAILS) for (const shape of ["gable", "hip"]) {
    const rs = rows.filter((r) => r.kind === kind && r.n === n && r.shape === shape);
    const perSquare = spread(rs.map((r) => r.perSquare));
    const over = spread(rs.map((r) => r.engine / r.nails - 1));
    const overArea = spread(rs.map((r) => r.nails / r.areaRule - 1));
    out.push({ kind, n, shape, perSquare, over, overArea, engineShort: rs.filter((r) => r.engine < r.nails).length, cases: rs.length });
  }
  return out;
}

const LABEL = { laminated: "Laminated", threeTab: "3-tab" };
const signed = (/** @type {number} */ x) => `${x >= 0 ? "+" : "−"}${Math.abs(x * 100).toFixed(1)}%`;

/** The page's summary table rows, as HTML. */
export function pageSummaryRows(rows = table()) {
  return summary(rows).map((s) => `<tr><td>${LABEL[/** @type {keyof typeof LABEL} */ (s.kind)]}</td><td class="n">${s.n}</td><td>${s.shape}</td><td class="n">${s.perSquare.min.toFixed(0)} to ${s.perSquare.max.toFixed(0)}</td><td class="n">${signed(s.overArea.min)} to ${signed(s.overArea.max)}</td><td class="n">${signed(s.over.min)} to ${signed(s.over.max)}</td><td class="n">${s.engineShort} of ${s.cases}</td></tr>`);
}

/** The worked 28 x 40 ft roof at 6:12, as HTML rows. */
export function pageWorkedRows() {
  const out = [];
  for (const kind of /** @type {const} */ (["laminated", "threeTab"])) for (const n of NAILS) for (const shape of /** @type {const} */ (["gable", "hip"])) {
    const r = nail(28, 40, 6, shape, kind, n);
    out.push(`<tr><td>${LABEL[kind]}, ${n} a shingle</td><td>${shape}</td><td class="n">${r.whole.toLocaleString("en-US")}</td><td class="n">${r.ends}</td><td class="n">${r.nails.toLocaleString("en-US")}</td><td class="n">${(r.nails / ENGINE.nailsPerLb).toFixed(1)}</td><td class="n">${r.engine.toLocaleString("en-US")}</td></tr>`);
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes("--html")) { console.log(pageSummaryRows().join("\n")); console.log(pageWorkedRows().join("\n")); process.exit(0); }
  const pct = (/** @type {number} */ x) => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)}%`;
  const rows = table();
  for (const s of summary(rows)) {
    console.log(`${s.kind} x ${s.n} ${s.shape}: laid ${s.perSquare.min.toFixed(0)} to ${s.perSquare.max.toFixed(0)} a square (mean ${s.perSquare.mean.toFixed(0)}); engine 320 x waste vs laid ${pct(s.over.min)} to ${pct(s.over.max)}, short on ${s.engineShort}/${s.cases}; laid over area rule ${pct(s.overArea.min)} to ${pct(s.overArea.max)}`);
  }
  console.log("\nworked: 28 x 40 at 6:12");
  for (const kind of /** @type {const} */ (["laminated", "threeTab"])) for (const n of NAILS) for (const shape of /** @type {const} */ (["gable", "hip"])) {
    const r = nail(28, 40, 6, shape, kind, n);
    console.log(`${kind} x ${n} ${shape}: ${r.squares.toFixed(2)} sq, ${r.whole} whole + ${r.ends} ends, ${r.nails} nails (${(r.nails / ENGINE.nailsPerLb).toFixed(1)} lb at 150/lb), area rule ${r.areaRule}, engine ${r.engine}`);
  }
}
