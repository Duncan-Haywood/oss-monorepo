// @ts-check
// How much drip edge, starter strip and hip and ridge cap does a roof really take?
// Every piece laid run by run on the 16 rectangular roofs of shingle-bench.mjs (four
// house sizes at four pitches, each as a gable and as a hip, 12 in overhang), counted
// against the usual rule: the run's total feet divided by what a piece or a bundle
// covers, rounded up (what roof.mjs orders).
//
// The products, all inputs (common sizes, not any one maker's product or instructions):
//   drip edge     10 ft pieces, 2 in lap where two pieces join along a run
//   starter strip pieces 40 in long butted end to end, 30 to a bundle (100 lineal ft, roof.mjs's default)
//   hip and ridge cap  pieces laid at a 6 in exposure, 66 to a bundle (33 lineal ft, roof.mjs's default)
//
// The runs (12 in overhang included):
//   eaves       a gable has two, each the house length plus both rake overhangs. A hip has
//               four, the whole perimeter at the eave edge
//   rakes       a gable's four, each the slope length from the eave edge to the ridge. A hip
//               has none
//   ridge       a gable's runs rake edge to rake edge; a hip's runs the house length less its
//               width (the overhang does not reach it)
//   hips        four, each from the eave corner to the ridge end, the slope included:
//               (width / 2 + overhang) x sqrt(2 + (pitch / 12)^2), as roof.mjs measures them
//
// The layout:
//   drip edge   each run laid from whole pieces in order; a join costs the lap. The piece cut at
//               a run's end leaves an offcut that starts the next run when it is 24 in or longer,
//               otherwise it is thrown
//   starter     the same, butted (no lap), keeping offcuts of 6 in or more; on the eaves only
//               (roof.mjs's count) and, as many shingle makers ask, up the rakes too
//   cap         each hip and ridge run separately: ceil(run / exposure) pieces, the last one
//               cut to fit. No extra pieces where hips meet the ridge, no ridge vent
//
// Corner laps and bends, valleys, dormers, chimneys, crew habits and bent or damaged pieces
// are not here.
//
//   node roof-edge-bench.mjs     # prints the tables quoted on how-much-drip-edge-starter-and-ridge-cap.html
import { pathToFileURL } from "node:url";
import { HOUSES, OVERHANG, PITCHES, slopeFactor } from "./shingle-bench.mjs";

export { HOUSES, PITCHES };

/** Pieces in inches; `rated` is the lineal feet a piece (drip edge) or a bundle covers in the rule. */
export const DRIP = /** @type {const} */ ({ label: "Drip edge, 10 ft pieces, 2 in lap", length: 120, lap: 2, minOffcut: 24, rated: 10 });
export const STARTER = /** @type {const} */ ({ label: "Starter strip, 40 in pieces, 30 a bundle", length: 40, lap: 0, minOffcut: 6, perBundle: 30, rated: 100 });
export const CAP = /** @type {const} */ ({ label: "Hip and ridge cap, 6 in exposure, 66 a bundle", exposure: 6, perBundle: 66, rated: 33 });

const EPS = 1e-9;

/**
 * The runs of a rectangular roof, in inches.
 * @param {number} wFt @param {number} lenFt @param {number} pitch @param {"gable"|"hip"} shape
 * @param {number} [overhang]
 */
export function runs(wFt, lenFt, pitch, shape, overhang = OVERHANG) {
  const w = wFt * 12, len = lenFt * 12, k = slopeFactor(pitch);
  if (shape === "gable") {
    const eave = len + 2 * overhang, rake = (w / 2 + overhang) * k;
    return { eaves: [eave, eave], rakes: [rake, rake, rake, rake], ridge: [eave], hips: [] };
  }
  const hip = Math.round((w / 2 + overhang) * Math.sqrt(2 + (pitch / 12) ** 2) * 16) / 16;
  return { eaves: [len + 2 * overhang, w + 2 * overhang, len + 2 * overhang, w + 2 * overhang], rakes: [], ridge: [len - w], hips: [hip, hip, hip, hip] };
}

/**
 * Pieces of `piece.length` to lay `lengths` in order: a join inside a run costs `piece.lap`, an
 * offcut of `piece.minOffcut` or more starts the next run, a shorter one is thrown.
 * @param {number[]} lengths @param {{ length: number, lap: number, minOffcut: number }} piece
 */
export function piecesFor(lengths, piece) {
  let pieces = 0, left = 0, laid = 0;
  for (const len of lengths) {
    let need = len, first = true;
    if (left < piece.minOffcut - EPS) left = 0;
    while (need > EPS) {
      if (left <= EPS || (!first && left <= piece.lap + EPS)) { pieces++; left = piece.length; }
      const take = Math.min(need, left);
      need -= take; left -= take; laid += take;
      if (need > EPS) need += piece.lap;
      first = false;
    }
  }
  return { pieces, laid };
}

/** Cap pieces for each run, the last one cut. @param {number[]} lengths @param {{ exposure: number }} [cap] */
export const capPieces = (lengths, cap = CAP) => lengths.reduce((t, l) => t + Math.ceil(l / cap.exposure - EPS), 0);

/** The rule: feet / rated feet, rounded up. @param {number} inches @param {number} rated */
export const rule = (inches, rated) => Math.ceil(inches / 12 / rated - EPS);

const sum = (/** @type {number[]} */ xs) => xs.reduce((t, x) => t + x, 0);

/** One roof: feet of each edge, and the rule and laid counts for each product. */
export function roof(wFt, lenFt, pitch, shape, overhang = OVERHANG) {
  const r = runs(wFt, lenFt, pitch, shape, overhang);
  const eave = sum(r.eaves), rake = sum(r.rakes), ridge = sum(r.ridge), hip = sum(r.hips);
  const drip = piecesFor([...r.eaves, ...r.rakes], DRIP);
  const st = piecesFor(r.eaves, STARTER), stRakes = piecesFor([...r.eaves, ...r.rakes], STARTER);
  const cap = capPieces([...r.ridge, ...r.hips]);
  return {
    feet: { eave: eave / 12, rake: rake / 12, ridge: ridge / 12, hip: hip / 12 },
    drip: { rule: rule(eave + rake, DRIP.rated), laid: drip.pieces },
    starter: { rule: rule(eave, STARTER.rated), laid: Math.ceil(st.pieces / STARTER.perBundle - EPS), withRakes: Math.ceil(stRakes.pieces / STARTER.perBundle - EPS), ruleWithRakes: rule(eave + rake, STARTER.rated) },
    cap: { rule: rule(ridge + hip, CAP.rated), pieces: cap, laid: Math.ceil(cap / CAP.perBundle - EPS) },
  };
}

/** Every roof: { w, len, pitch, gable, hip }. */
export function table() {
  const rows = [];
  for (const pitch of PITCHES) for (const [w, len] of HOUSES) rows.push({ w, len, pitch, gable: roof(w, len, pitch, "gable"), hip: roof(w, len, pitch, "hip") });
  return rows;
}

/** min, max and how many rows a difference is below 0 for. @param {number[]} d */
export const spread = (d) => ({ min: Math.min(...d), max: Math.max(...d), short: d.filter((x) => x < 0).length, over: d.filter((x) => x > 0).length });

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = table();
  console.log("house | pitch | gable: eave / rake / ridge ft | drip rule / laid | starter rule / laid / with rakes | cap rule / laid (pieces) || hip: eave / ridge / hips ft | drip rule / laid | starter rule / laid | cap rule / laid (pieces)");
  for (const r of rows) {
    const g = r.gable, h = r.hip;
    console.log(`${r.w} x ${r.len} | ${r.pitch}:12 | ${g.feet.eave.toFixed(0)} / ${g.feet.rake.toFixed(1)} / ${g.feet.ridge.toFixed(0)} | ${g.drip.rule} / ${g.drip.laid} | ${g.starter.rule} / ${g.starter.laid} / ${g.starter.withRakes} | ${g.cap.rule} / ${g.cap.laid} (${g.cap.pieces}) || ${h.feet.eave.toFixed(0)} / ${h.feet.ridge.toFixed(0)} / ${h.feet.hip.toFixed(1)} | ${h.drip.rule} / ${h.drip.laid} | ${h.starter.rule} / ${h.starter.laid} | ${h.cap.rule} / ${h.cap.laid} (${h.cap.pieces})`);
  }
  for (const shape of /** @type {const} */ (["gable", "hip"])) {
    for (const key of /** @type {const} */ (["drip", "starter", "cap"])) {
      const s = spread(rows.map((r) => r[shape][key].rule - r[shape][key].laid));
      console.log(`${shape} ${key}: rule minus laid ${s.min} to ${s.max}; rule short on ${s.short}/${rows.length}, over on ${s.over}`);
    }
  }
  const s = spread(rows.map((r) => r.gable.starter.rule - r.gable.starter.withRakes));
  const extra = rows.map((r) => r.gable.starter.withRakes - r.gable.starter.laid);
  console.log(`gable starter up the rakes too: eave-only rule minus laid ${s.min} to ${s.max} (short on ${s.short}/${rows.length}); rakes add ${Math.min(...extra)} to ${Math.max(...extra)} bundles`);
  const sr = spread(rows.map((r) => r.gable.starter.ruleWithRakes - r.gable.starter.withRakes));
  console.log(`gable starter, rule on eave + rake feet: minus laid ${sr.min} to ${sr.max} (short on ${sr.short})`);
  const capHG = rows.map((r) => r.hip.feet.ridge + r.hip.feet.hip - r.gable.feet.ridge), capB = rows.map((r) => r.hip.cap.laid - r.gable.cap.laid);
  console.log(`hip minus gable cap: ${Math.min(...capHG).toFixed(0)} to ${Math.max(...capHG).toFixed(0)} ft more, ${Math.min(...capB)} to ${Math.max(...capB)} bundles more`);
  const dr = rows.map((r) => r.gable.drip.laid - r.hip.drip.laid);
  console.log(`gable minus hip drip edge pieces: ${Math.min(...dr)} to ${Math.max(...dr)}`);
}
