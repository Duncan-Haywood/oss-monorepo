// @ts-check
// Roof framing for a gable roof: common rafters, ridge board, optional ceiling
// joists and collar ties, or a truss count as a purchased line; roof sheathing
// by course, underlayment, drip edge and shingles.
//
// The building is `width` (eave to eave, outside of the walls) by `length`
// (along the ridge). The pitch is rise in 12 of run. A rafter runs from the
// ridge board's face to the eave plus the `overhang` (horizontal), so its board
// length is (width / 2 - ridge thickness / 2 + overhang) x sqrt(1 + (pitch/12)^2);
// the birdsmouth and tail cuts are made in that length and are not drawn.
// Rafters (or trusses) stand on the spacing with one at each end, and each roof
// plane is sheathed in 4 ft courses from the eave up with long edges across the
// rafters and end joints on rafter centres, alternate courses staggered.
// Lumber goes out as cut rows that `takeoff(plan, roofCuts(...))` pools with the
// walls and floor; sheets, felt, drip edge and shingles are their own order.
import { sheetSettingErrors } from "./numfields.mjs";
import { THICK, EPS, DEPTH, optimizeStock, formatLength, formatInches } from "./engine.mjs";

export const SHEET = { width: 48, length: 96 };

/** Ice and water shield along the eaves, opt-in with `roofing.iceShield` = inches the membrane runs inside the exterior wall, measured level (code is commonly 24 in; cold climates only). Depth up the slope is (overhang + that) x slope factor. The membrane goes on in whole courses of `iceShieldWidth` (default 36 in) lapped `iceShieldLap` (default 3 in), so a depth one inch past a roll's width takes a second full course: `iceShieldCourses` courses along every eave, each course on a hip shortened at its `hipEnds` diagonal ends by the run it climbs and lapped 6 in over each hip. `iceShieldLaid` is the sq ft of membrane those courses use; rolls are that x `iceShieldWaste` (default 1.05, for end laps and roll remnants) / `iceShieldRoll` sq ft (default 200, a 36 in x 66-2/3 ft roll). Before 2026-11-29 rolls came from `iceShieldArea` (eave x depth) x 1.1, which ran 1 or 2 rolls short on all 32 test roofs of underlayment-bench.mjs. Rakes, valleys and penetrations are not counted. */
function iceShield(g, eaveFeet, overhang, k, hipEnds = 0) {
  if (!(g.iceShield > 0)) return {};
  const depth = (overhang + g.iceShield) * k, iceShieldArea = eaveFeet * depth / 12;
  const width = g.iceShieldWidth ?? 36, lap = Math.min(g.iceShieldLap ?? 3, width / 2);
  const iceShieldCourses = depth <= width + 1e-9 ? 1 : 1 + Math.ceil((depth - width) / (width - lap) - 1e-9);
  let inches = 0;
  for (let i = 0; i < iceShieldCourses; i++) inches += Math.max(0, eaveFeet * 12 - hipEnds * (i * (width - lap)) / k) + hipEnds * 6;
  const iceShieldLaid = inches * width / 144;
  return { iceShieldArea, iceShieldCourses, iceShieldLaid, iceShieldRolls: Math.ceil(iceShieldLaid * (g.iceShieldWaste ?? 1.05) / (g.iceShieldRoll ?? 200) - 1e-9) };
}

/** @typedef {{ width: number, projection: number, pitch?: number, at?: number, side?: "left" | "right", valley?: string }} Wing */
/** Roofing nails for the shingle field: nails per square x squares x waste, in pounds and boxes. Opt-in `roofing.capNailsPerFoot` (nails per foot of ridge and hip cap) and `roofing.starterNailsPerFoot` (nails per foot of eave) add those, with the same waste; typed rules, not a manufacturer's schedule. Underlayment fasteners are not counted. */
function roofingNails(squares, g, ridgeFeet = 0, eaveFeet = 0) {
  const field = Math.ceil(squares * g.waste * g.nailsPerSquare - 1e-9);
  const capNails = g.capNailsPerFoot > 0 ? Math.ceil(ridgeFeet * g.capNailsPerFoot * g.waste - 1e-9) : 0;
  const starterNails = g.starterNailsPerFoot > 0 ? Math.ceil(eaveFeet * g.starterNailsPerFoot * g.waste - 1e-9) : 0;
  const nails = field + capNails + starterNails, nailLb = nails / g.nailsPerLb;
  return { nails, nailLb, nailBoxes: Math.ceil(nailLb / g.nailBoxLb - 1e-9), ...(capNails || starterNails ? { capNails, starterNails } : {}) };
}

/** @typedef {{ id?: string, shape?: "gable" | "hip", hip?: string, hipStarts?: boolean, crossBands?: boolean, wing?: Wing, wing2?: Wing, plateWidth?: number, maxNotchFraction?: number, width: number, length: number, pitch: number, overhang?: number, gableOverhang?: number, rafter?: string, spacing?: number, ridge?: string | null, ceilingJoist?: string, ceilingBearing?: number, collarTies?: boolean, valleyBacking?: boolean, collarDrop?: number, rakeFraming?: { method?: "auto" | "ladder" | "lookouts" | "none", spacing?: number, size?: string, backSpan?: number }, trusses?: { spacing?: number, price?: number }, sheet?: { length?: number, width?: number, price?: number, kerf?: number, edgeNailSpacing?: number, fieldNailSpacing?: number, clips?: boolean, clipPrice?: number, nailBox?: number }, roofing?: { capNailsPerFoot?: number, starterNailsPerFoot?: number, waste?: number, bundlesPerSquare?: number, underlaymentRoll?: number, ridgeBundleFeet?: number, starterBundleFeet?: number, dripEdgePiece?: number, dripEdgeLap?: number, nailsPerSquare?: number, nailsPerLb?: number, nailBoxLb?: number, iceShield?: number, iceShieldRoll?: number, iceShieldWaste?: number, iceShieldWidth?: number, iceShieldLap?: number, valleyFeet?: number, valleyRollFeet?: number, valleyWaste?: number, underlaymentNailsPerSquare?: number, underlaymentNailBox?: number, dripEdgeNailSpacing?: number, dripEdgeNailBox?: number } }} Roof */

export function sampleRoof() {
  return { id: "Main roof", width: 336, length: 480, pitch: 4, overhang: 12, gableOverhang: 12, rafter: "2x8", spacing: 16, ridge: "2x10", ceilingJoist: "2x6", collarTies: true };
}

/** The rafter or truss spacing a roof is laid at: `trusses.spacing` (default 24 in) when it has trusses, else `spacing` (default 16 in). Every reader of a roof's spacing uses this, so the nail, clip and baffle counts match the framing (red team 2026-12-01: three readers had three different defaults). @param {{ spacing?: number, trusses?: { spacing?: number } }} r */
export const roofSpacing = (r) => (r.trusses ? r.trusses.spacing ?? 24 : r.spacing ?? 16);

/** Slope length per inch of run: sqrt(1 + (pitch/12)^2). */
export const slopeFactor = (/** @type {number} */ pitch) => Math.sqrt(1 + (pitch / 12) ** 2);

/**
 * Birdsmouth (seat and plumb cut) where a rafter bears on the wall plate. The seat is the plate width
 * (`bearing`); the plumb cut is bearing x pitch/12 tall, which measured square to the rafter edge is that
 * over the slope factor. `maxFraction` is the deepest notch you allow as a share of the rafter's depth
 * (default 1/4, the end-notch figure many codes use; check yours). Also gives the bearing that would just
 * reach the limit, so a steep pitch shows how much plate the notch can sit on.
 * @param {string} size @param {number} pitch @param {number} [bearing] @param {number} [maxFraction]
 */
export function birdsmouth(size, pitch, bearing = 3.5, maxFraction = 0.25) {
  const d = DEPTH[size], k = slopeFactor(pitch);
  const plumb = bearing * pitch / 12; // vertical height of the plumb cut
  const notch = plumb / k; // depth square to the rafter edge
  const maxBearing = maxFraction * d * k * 12 / pitch;
  return { size, pitch, bearing, plumb, notch, fraction: notch / d, maxFraction, maxBearing, remaining: d - notch, ok: notch <= maxFraction * d + EPS };
}

/**
 * The typed `roofing` and `sheet` settings. Before 2026-11-08 nothing checked them: a waste of -1 ordered -39 bundles,
 * and a roll length, nail rate or box weight of 0 or text gave null counts with ok: true. The opt-in nail-box settings are left alone: a bad value there switches the line off.
 * Ranges are wide sanity bounds, not a code or manufacturer schedule.
 */
function roofingSettingErrors(r) {
  const e = [];
  const num = (o, k, lo, hi, what, whole) => {
    const v = o[k];
    if (v == null) return;
    if (!(typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi) || (whole && !Number.isInteger(v))) e.push(`${what} (${k}) must be ${whole ? "a whole number" : "a number"} from ${lo} to ${hi}.`);
  };
  for (const [name, o] of [["roofing", r.roofing]]) {
    if (o != null && (typeof o !== "object" || Array.isArray(o))) e.push(`Roof ${name} settings are an object.`);
  }
  const g = r.roofing && typeof r.roofing === "object" && !Array.isArray(r.roofing) ? r.roofing : {};
  num(g, "waste", 1, 2, "Roofing waste factor");
  num(g, "bundlesPerSquare", 1, 10, "Bundles per square");
  for (const k of ["underlaymentRoll", "ridgeBundleFeet", "starterBundleFeet", "dripEdgePiece", "iceShieldRoll", "valleyRollFeet"]) num(g, k, 1, 5000, "Roofing roll or piece length");
  for (const k of ["nailsPerSquare", "nailsPerLb"]) num(g, k, 1, 2000, "Roofing nail rate");
  num(g, "nailBoxLb", 1, 100, "Roofing nail box weight");
  num(g, "dripEdgeLap", 0, 24, "Drip edge lap");
  if (Number.isFinite(g.dripEdgeLap) && (Number.isFinite(g.dripEdgePiece) ? g.dripEdgePiece : 120) <= g.dripEdgeLap) e.push("Drip edge lap must be shorter than a drip edge piece.");
  num(g, "iceShieldWaste", 1, 2, "Ice shield waste factor");
  num(g, "valleyWaste", 1, 2, "Valley flashing waste factor");
  num(g, "iceShield", 0, 240, "Ice shield width");
  num(g, "iceShieldWidth", 6, 120, "Ice shield roll width");
  num(g, "iceShieldLap", 0, 24, "Ice shield head lap");
  num(g, "valleyFeet", 0, 5000, "Valley feet");
  return e;
}

/** @param {Roof} r @param {{stock: {size: string, length: number}[]}} plan */
export function validateRoof(r, plan) {
  const errors = [];
  if (r == null || typeof r !== "object" || Array.isArray(r)) return ["Roof settings are an object."];
  for (const k of ["width", "length", "pitch", "overhang", "gableOverhang", "spacing"]) if (r[k] != null && !(typeof r[k] === "number" && Number.isFinite(r[k]))) errors.push(`Roof ${k} must be a number.`);
  if (errors.length) return errors;
  if (!(r.width >= 96 && r.width <= 1200)) errors.push("Roof width (eave to eave) must be between 8 ft and 100 ft.");
  if (!(r.length >= 48 && r.length <= 2400)) errors.push("Roof length (along the ridge) must be between 4 ft and 200 ft.");
  if (!(r.pitch >= 1 && r.pitch <= 24)) errors.push("Pitch is rise in 12 of run, between 1 and 24.");
  if (!(((r.overhang ?? 12) >= 0) && ((r.overhang ?? 12) <= 48))) errors.push("Eave overhang must be between 0 and 48 inches.");
  if (!(((r.gableOverhang ?? 12) >= 0) && ((r.gableOverhang ?? 12) <= 48))) errors.push("Gable (rake) overhang must be between 0 and 48 inches.");
  if (!(((r.spacing ?? 16) >= 4) && ((r.spacing ?? 16) <= 48))) errors.push("Rafter spacing must be between 4 and 48 inches.");
  errors.push(...roofingSettingErrors(r));
  errors.push(...sheetSettingErrors(r.sheet, "Roof"));
  if (r.trusses != null && (typeof r.trusses !== "object" || Array.isArray(r.trusses))) errors.push("Roof trusses settings are an object.");
  else if (r.trusses) {
    if (r.trusses.spacing != null && !(typeof r.trusses.spacing === "number" && r.trusses.spacing >= 4 && r.trusses.spacing <= 48)) errors.push("Truss spacing (trusses.spacing) must be a number from 4 to 48 inches.");
    if (r.trusses.price != null && !(typeof r.trusses.price === "number" && Number.isFinite(r.trusses.price) && r.trusses.price >= 0 && r.trusses.price <= 1e9)) errors.push("Truss price (trusses.price) must be a number from 0 to 1,000,000,000.");
  }
  errors.push(...upliftSettingErrors(r));
  const rf = r.rakeFraming;
  if (rf != null && (typeof rf !== "object" || Array.isArray(rf))) errors.push("Rake framing settings (rakeFraming) are an object.");
  else if (rf) {
    if (rf.method != null && !["auto", "ladder", "lookouts", "none"].includes(rf.method)) errors.push('Rake framing method (rakeFraming.method) is "auto", "ladder", "lookouts" or "none".');
    if (rf.spacing != null && !(typeof rf.spacing === "number" && rf.spacing >= 12 && rf.spacing <= 48)) errors.push("Rake framing spacing (rakeFraming.spacing) must be a number from 12 to 48 inches.");
    if (rf.size != null && !(typeof rf.size === "string" && Object.hasOwn(DEPTH, rf.size))) errors.push(`Unknown rake lookout size ${String(rf.size)}.`);
    else if (rf.size != null && !(Array.isArray(plan?.stock) && plan.stock.some((s) => s?.size === rf.size))) errors.push(`No ${rf.size} boards listed in the stock for the rake lookouts.`);
    if (rf.backSpan != null && !(typeof rf.backSpan === "number" && rf.backSpan >= 1 && rf.backSpan <= 4)) errors.push("Rake lookout back span (rakeFraming.backSpan, inside length per inch of cantilever) must be a number from 1 to 4.");
  }
  if (r.wing2 && !r.wing) errors.push("`wing2` is the second cross wing; set `wing` first.");
  // A wing typed as text slipped through the range checks below (`"144" >= 96` is true) and then
  // concatenated: a text width and projection listed 2980 valley jacks instead of 10 (red team 2026-12-04).
  const before = errors.length;
  for (const which of ["wing", "wing2"]) {
    const w = r[which];
    if (w == null || w === false) continue;
    if (typeof w !== "object" || Array.isArray(w)) { errors.push(`Cross wing settings (${which}) are an object.`); continue; }
    for (const k of ["width", "projection", "pitch", "at"]) if (w[k] != null && !(typeof w[k] === "number" && Number.isFinite(w[k]))) errors.push(`Cross wing ${which}.${k} must be a number.`);
  }
  if (errors.length > before) return errors;
  for (const w of [r.wing, r.wing2]) if (w) {
    if (r.shape === "hip") errors.push("A cross wing is framed on a gable main roof; set shape to gable.");
    if (r.trusses) errors.push("A cross wing is framed with rafters; the truss maker draws the girder and valley set, so leave `trusses` off.");
    const wp = w.pitch ?? r.pitch;
    if (!(wp >= 1 && wp <= 24)) errors.push("Wing pitch is rise in 12 of run, between 1 and 24.");
    if (!(w.width >= 96 && w.width <= r.width - 24)) errors.push("Wing width must be at least 8 ft and at least 2 ft less than the main roof's width, so its ridge sits below the main ridge.");
    else if (wp >= 1 && wp <= 24 && w.width / 2 * wp / r.pitch > r.width / 2 - 12) errors.push("At this pitch the wing ridge would reach the main ridge (its rise at the main wall must stay a foot of run below it): narrow the wing or lower its pitch.");
    if (!(w.projection >= 24 && w.projection <= 1200)) errors.push("Wing projection (main wall to the wing's gable wall) must be between 2 ft and 100 ft.");
    const at = w.at ?? r.length / 2;
    if (!(at - w.width / 2 >= 0 && at + w.width / 2 <= r.length)) errors.push("The wing must sit inside the main roof's length: `at` (its centre, from the first gable wall) +- half its width.");
    if (w.valley && !Object.hasOwn(DEPTH, w.valley)) errors.push(`Unknown valley size ${w.valley}.`);
    else if (w.valley && !(Array.isArray(plan?.stock) && plan.stock.some((s) => s?.size === w.valley))) errors.push(`No ${w.valley} boards listed in the stock.`);
  }
  if (r.wing && r.wing2) {
    const a = r.wing, b = r.wing2;
    if ((a.side ?? "right") === (b.side ?? "right") && Math.abs((a.at ?? r.length / 2) - (b.at ?? r.length / 2)) < (a.width + b.width) / 2 + 24) errors.push("Two wings on the same side need at least 2 ft between them along the ridge (centres at least half the two widths plus 2 ft apart); put one on the other side or move it.");
  }
  if (!r.trusses) {
    const sizes = [["rafter", r.rafter ?? "2x8"], ...(r.ridge ? [["ridge", r.ridge]] : []), ...(r.ceilingJoist ? [["ceiling joist", r.ceilingJoist]] : [])];
    for (const [what, size] of sizes) {
      if (!Object.hasOwn(DEPTH, size)) errors.push(`Unknown ${what} size ${size}.`);
      else if (!(Array.isArray(plan?.stock) && plan.stock.some((s) => s?.size === size))) errors.push(`No ${size} boards listed in the stock.`);
    }
  }
  return errors;
}

/** Split `total` into pieces no longer than `max`, each end on one of `centres` (a splice sits over a rafter). */
function splitOnCentres(total, max, centres) {
  if (total <= max + EPS) return [total];
  const out = [];
  let at = 0;
  while (total - at > max + EPS) {
    const next = centres.filter((c) => c > at + 12 && c <= at + max - THICK / 2).pop();
    if (next == null) { out.push(max); at += max; continue; }
    out.push(next - at);
    at = next;
  }
  out.push(total - at);
  return out;
}

/** Ceiling joists on `centres`: one board when it spans, else two lapped over a bearing wall. */
function ceilingJoistRows(r, plan, centres, notes, width = r.width, label = "") {
  const rows = [];
  const cl = Math.max(...plan.stock.filter((s) => s.size === r.ceilingJoist).map((s) => s.length));
  if (width <= cl + EPS) for (const c of centres) rows.push({ x: c - THICK / 2, length: width, size: r.ceilingJoist });
  else {
    // too long for one board: two pieces lapped 6 in over an interior bearing wall `ceilingBearing` from the left eave (default mid-span)
    const mid = label ? width / 2 : r.ceilingBearing ?? width / 2;
    const pieces = [mid + 3, width - mid + 3];
    if (pieces.some((p) => p > cl + EPS)) return { error: `A ${formatLength(Math.max(...pieces))} ceiling joist piece is longer than the longest ${r.ceilingJoist} listed (${formatLength(cl)}); list longer boards or move the bearing wall.` };
    for (const c of centres) for (const p of pieces) rows.push({ x: c - THICK / 2, length: p, size: r.ceilingJoist });
    notes.push(`${label || "Ceiling joists are "}two pieces lapped 6 in over an interior bearing wall ${formatLength(mid)} from the left eave; the wall, the lap nailing and the load path are yours and the engineer's.`);
  }
  return { rows };
}

/**
 * Lay out one hip roof on a rectangle (`shape: "hip"`): four planes at one pitch, hips at 45 degrees in plan.
 * Common rafters stand between the hip ends on the spacing; jack rafters fill each corner, their run
 * to the hip (d + overhang, less the hip's half thickness measured square to the jack) growing by the
 * spacing from the corner; a common at the middle of each end plane runs to the ridge end.
 * @param {Roof & { hip?: string }} r
 */
function layoutHip(r, plan) {
  const id = r.id || "Roof";
  const overhang = r.overhang ?? 12, spacing = r.spacing ?? 16;
  const W = r.width, L = r.length;
  if (r.trusses) return { ok: false, errors: ["A hip roof needs girder and jack trusses from the truss maker; leave `trusses` off and use rafters, or order the hip set from them."] };
  if (L < W - EPS) return { ok: false, errors: ["For a hip roof `length` is the long side and must be at least `width`; swap them."] };
  const k = slopeFactor(r.pitch);
  const notes = [];
  const size = r.rafter ?? "2x8", hipSize = r.hip ?? size;
  if (!Object.hasOwn(DEPTH, hipSize)) return { ok: false, errors: [`Unknown hip size ${hipSize}.`] };
  if (!plan.stock.some((s) => s.size === hipSize)) return { ok: false, errors: [`No ${hipSize} boards listed in the stock.`] };
  const longestOf = (sz) => Math.max(...plan.stock.filter((s) => s.size === sz).map((s) => s.length));
  const ridgeT = r.ridge ? THICK : 0;
  const half = W / 2;
  const commonLen = Math.round((half - ridgeT / 2 + overhang) * k * 16) / 16;
  // hip: plan run (half + overhang) x sqrt 2, rise per unit run pitch/12 -> length sqrt(2 + (pitch/12)^2) per unit of side run
  const hipLen = Math.round((half + overhang) * Math.sqrt(2 + (r.pitch / 12) ** 2) * 16) / 16;
  const slope = (half + overhang) * k, rise = half * r.pitch / 12;
  if (commonLen > longestOf(size) + EPS) return { ok: false, errors: [`A ${formatLength(commonLen)} common rafter is longer than the longest ${size} listed (${formatLength(longestOf(size))}). List longer boards, shorten the overhang, or lower the pitch.`] };
  if (hipLen > longestOf(hipSize) + EPS) return { ok: false, errors: [`A ${formatLength(hipLen)} hip rafter is longer than the longest ${hipSize} listed (${formatLength(longestOf(hipSize))}). List longer boards or shorten the overhang.`] };

  // commons: from the ridge-end rafter at `half` (from the end wall) to the other, on multiples of the spacing from the wall
  const centres = [half];
  for (let c = Math.ceil((half + 1) / spacing) * spacing; c < L - half - 9; c += spacing) if (c > half + 9) centres.push(c); // a grid point within 9 in of an end rafter is dropped
  if (L - half > half + EPS) centres.push(L - half);
  const rafters = [];
  for (const c of centres) for (const side of ["left", "right"]) rafters.push({ x: c - THICK / 2, side, length: commonLen, size });
  for (const end of ["start", "end"]) rafters.push({ end, side: "end", length: commonLen, size });
  // jacks: distance d from the corner along the eave, while the jack still has run left before the common
  const jackLen = (d) => Math.round((d + overhang - THICK / 2 * Math.SQRT2) * k * 16) / 16;
  const jackDs = [];
  for (let d = spacing; d < half - THICK; d += spacing) jackDs.push(d);
  const jacks = [];
  for (let corner = 0; corner < 4; corner++) for (const plane of ["long", "end"]) for (const d of jackDs) jacks.push({ corner, plane, d, length: jackLen(d), size });
  if (jackDs.length && jackLen(jackDs[0]) < 6) notes.push("The shortest jack is under 6 in; it is cut but may be better as a block.");
  const hips = [0, 1, 2, 3].map((corner) => ({ corner, length: hipLen, size: hipSize }));
  const ridges = [];
  const ridgeRun = L - W;
  if (r.ridge && ridgeRun > EPS) {
    const rl = longestOf(r.ridge);
    for (const len of splitOnCentres(ridgeRun, rl, centres.map((c) => c - half))) ridges.push({ length: len, size: r.ridge });
  }
  if (r.hip == null && DEPTH[size] != null) notes.push(`Hips are ${hipSize}, as the rafters; a hip is normally one size deeper than the rafters so the cuts bear (set \`hip\`).`);
  const ceilingJoists = [];
  const jc = [THICK / 2];
  for (let c = spacing; c < L - THICK / 2 - THICK - 3; c += spacing) jc.push(c);
  jc.push(L - THICK / 2);
  if (r.ceilingJoist) { const res = ceilingJoistRows(r, plan, jc, notes); if (res.error) return { ok: false, errors: [res.error] }; ceilingJoists.push(...res.rows); }
  const collarTies = [];
  if (r.collarTies) {
    const drop = r.collarDrop ?? 24;
    const len = Math.round((ridgeT + 2 * drop * 12 / r.pitch) * 16) / 16;
    if (len < W - 1) for (let i = 0; i < centres.length; i += 2) collarTies.push({ x: centres[i] - THICK / 2, length: len, size: "2x4" });
    else notes.push("The collar tie would be as long as the building is wide; lower the drop or skip them.");
  }

  // Planes: 2 long trapezoids (eave L + 2 oh, ridge L - W) and 2 end triangles/trapezoids (eave W + 2 oh, ridge 0 at a hip end).
  const planes = [
    { name: "long", count: 2, eave: L + 2 * overhang },
    { name: "end", count: 2, eave: W + 2 * overhang },
  ];
  const sheet = { ...SHEET, price: 1, kerf: plan.kerf ?? 0.125, ...(r.sheet || {}) };
  const nFull = Math.floor((slope + EPS) / sheet.width), rest = slope - nFull * sheet.width;
  /** @typedef {{ plane: string, count: number, y: number, width: number, band: number, bottom: number, fillL: boolean, fillR: boolean, srcL?: number, srcR?: number }} HipCourse */
  /** @type {HipCourse[]} */
  const drafts = [];
  for (const p of planes) {
    for (let c = 0; c < nFull + (rest > EPS ? 1 : 0); c++) {
      const y = c * sheet.width, width = c < nFull ? sheet.width : rest;
      // the diagonal hip cuts shorten both ends by the run gained; band = the course's plan depth, the hip offcut's leg along the course
      drafts.push({ plane: p.name, count: p.count, y, width, band: width / k, bottom: p.eave - 2 * (y / k), fillL: false, fillR: false });
    }
  }
  const key = (/** @type {number} */ b) => Math.round(b * 1e4);
  /** The pieces cut from sheets: the run less a band at each end started with a hip offcut, cut into sheet lengths from the left. @param {HipCourse} d */
  const cutPieces = (d) => {
    const pieces = [];
    let left = d.bottom - d.band * (Number(d.fillL) + Number(d.fillR));
    while (left > EPS) { const len = Math.min(left, sheet.length); pieces.push({ length: len }); left -= len; }
    return pieces;
  };
  /** Whether that end's piece holds the whole triangle cut off at the hip (the end is not itself started with one). @param {HipCourse} d @param {"L" | "R"} side */
  const donor = (d, side) => {
    if (side === "L" ? d.fillL : d.fillR) return false;
    const ps = cutPieces(d);
    const end = side === "L" ? ps[0] : ps[ps.length - 1];
    return !!end && end.length >= d.band - 1e-6;
  };
  /** Room for one more start: the rectangle left must have length. @param {HipCourse} d */
  const room = (d) => d.bottom - d.band * (1 + Number(d.fillL) + Number(d.fillR)) > 1e-6;
  /** The spare triangles on one side, as their bands (one entry per plane), narrowest first. @param {"L" | "R"} side */
  const supply = (side) => drafts.flatMap((d) => (donor(d, side) ? Array.from({ length: d.count }, () => d.band) : [])).sort((m, n) => m - n);
  /** Take `n` triangles for band `band` from `list`: all of that band, or with `cross` the narrowest at least that deep (cut down). Returns the first's band or null, leaving `list` as it was on a miss. @param {number[]} list @param {number} band @param {number} n @param {boolean} cross */
  const take = (list, band, n, cross) => {
    const got = [];
    for (let i = 0; i < n; i++) {
      const at = list.findIndex((b) => key(b) === key(band) || (cross && b >= band - 1e-6));
      if (at < 0) { list.push(...got); list.sort((m, q) => m - q); return null; }
      got.push(list.splice(at, 1)[0]);
    }
    return got[0];
  };
  const sheetsFor = () => {
    let count = 0, rip = 0;
    const rows = [];
    for (const w of [...new Set(drafts.map((c) => c.width))]) {
      const ps = drafts.filter((c) => Math.abs(c.width - w) < EPS).flatMap((c) => Array.from({ length: c.count }, () => cutPieces(c)).flat());
      const perSheet = Math.max(1, Math.floor((sheet.width + sheet.kerf) / (w + sheet.kerf)));
      const res = optimizeStock(ps.map((p) => ({ length: p.length, qty: 1 })), [{ length: sheet.length, price: 1 }], sheet.kerf);
      const need = Math.ceil(res.bars.length / perSheet);
      count += need;
      if (w < sheet.width - EPS) rip += need;
      rows.push({ width: w, count: need, pieces: ps.length });
    }
    return { count, rip, rows };
  };
  /**
   * Start hip ends with the triangles cut off other courses' hip ends on the same side: a right hip's offcut, turned
   * end for end in the plane of the sheet (face up, long edges along the eave), is exactly the corner another right
   * hip end of the same band needs, and the rectangle there stops at the course's top length. Every hip offcut has
   * the same shape (legs b along the course and b x k up the slope), so with `cross` a deeper one cut down by one cut
   * parallel to its long edge serves a narrower (top) course. Both planes of a pair are laid alike.
   * @param {boolean} cross
   */
  const pack = (cross) => {
    for (const d of drafts) { d.fillL = false; d.fillR = false; delete d.srcL; delete d.srcR; }
    for (const side of /** @type {("L" | "R")[]} */ (["L", "R"])) {
      const flag = side === "L" ? "fillL" : "fillR";
      const ends = drafts.map((d) => ({ d, donor: donor(d, side) }));
      // same band: first the ends too short to give a triangle, then every other one that gives one (each gives its own up)
      for (const kb of new Set(drafts.map((d) => key(d.band)))) {
        const mine = ends.filter((q) => key(q.d.band) === kb);
        let spare = mine.filter((q) => q.donor).reduce((t, q) => t + q.d.count, 0);
        for (const q of mine) if (!q.donor && spare >= q.d.count && room(q.d)) { q.d[flag] = true; spare -= q.d.count; }
        mine.filter((q) => q.donor).forEach((q, n) => { if (n % 2 === 1 && spare >= 2 * q.d.count && room(q.d)) { q.d[flag] = true; spare -= 2 * q.d.count; } });
      }
      if (!cross) continue;
      // then a deeper course's leftover triangle, cut down, at a narrower course's hip end: the spares left once the
      // same-band starts have theirs, ends that give none first
      const left = supply(side);
      for (const d of drafts) if (d[flag]) take(left, d.band, d.count, false);
      const open = ends.filter((q) => !q.d[flag]).sort((m, n) => Number(m.donor) - Number(n.donor) || n.d.band - m.d.band);
      for (const q of open) {
        if (!room(q.d) || !left.some((b) => b > q.d.band + 1e-6)) continue;
        if (q.donor) {
          let own = 0;
          for (let i = 0; i < q.d.count; i++) { const at = left.findIndex((b) => key(b) === key(q.d.band)); if (at >= 0) { left.splice(at, 1); own++; } }
          if (own < q.d.count) continue;
        }
        if (take(left, q.d.band, q.d.count, true) != null) q.d[flag] = true;
      }
    }
    // a start shortens its run, which can shorten the other end's piece below the band: lay again until every start
    // has its triangles, deepest band first, dropping the starts left without (each pass only drops, so this ends)
    for (;;) {
      const pools = { L: supply("L"), R: supply("R") };
      let over = false;
      for (const d of [...drafts].sort((m, n) => key(n.band) - key(m.band))) {
        for (const [flag, side, src] of /** @type {["fillL" | "fillR", "L" | "R", "srcL" | "srcR"][]} */ ([["fillL", "L", "srcL"], ["fillR", "R", "srcR"]])) {
          if (!d[flag]) continue;
          const got = take(pools[side], d.band, d.count, cross);
          if (got == null) { d[flag] = false; delete d[src]; over = true; } else d[src] = got;
        }
      }
      if (!over) break;
    }
    return { ...sheetsFor(), fills: drafts.map((d) => ({ fillL: d.fillL, fillR: d.fillR, srcL: d.srcL, srcR: d.srcR })) };
  };
  const noReuse = sheetsFor();
  // each way laid in full and the fewest sheets kept; a tie keeps the simpler one (no starts, then no cut-down triangles)
  let best = { ...noReuse, fills: drafts.map(() => ({ fillL: false, fillR: false, srcL: undefined, srcR: undefined })) };
  if (r.hipStarts !== false) {
    const sameRes = pack(false);
    if (sameRes.count < best.count) best = sameRes;
  }
  const sameOnly = best.count;
  if (r.hipStarts !== false && r.crossBands !== false) { const crossRes = pack(true); if (crossRes.count < best.count) best = crossRes; }
  drafts.forEach((d, i) => {
    const f = best.fills[i];
    d.fillL = f.fillL; d.fillR = f.fillR;
    if (f.srcL != null) d.srcL = f.srcL; else delete d.srcL;
    if (f.srcR != null) d.srcR = f.srcR; else delete d.srcR;
  });
  /** Match every start to a spare triangle on its side (deepest band first; with `cross` a deeper one cut down) and record where each came from; false if one has none. @param {boolean} cross */
  const assign = (cross) => {
    const pools = { L: supply("L"), R: supply("R") };
    for (const d of [...drafts].sort((m, n) => key(n.band) - key(m.band))) {
      for (const [flag, side, src] of /** @type {["fillL" | "fillR", "L" | "R", "srcL" | "srcR"][]} */ ([["fillL", "L", "srcL"], ["fillR", "R", "srcR"]])) {
        if (!d[flag]) continue;
        const got = take(pools[side], d.band, d.count, cross);
        if (got == null) return false;
        d[src] = got;
      }
    }
    return true;
  };
  const crossOk = r.crossBands !== false;
  // drop the starts that save nothing (each adds a joint): cut-down ones first, then the narrowest bands. Dropping
  // one re-cuts its run, so the rest must still find their triangles, or it stays.
  const downAt = (/** @type {HipCourse} */ d) => (d.srcL != null && key(d.srcL) !== key(d.band)) || (d.srcR != null && key(d.srcR) !== key(d.band));
  for (const d of [...drafts].sort((m, n) => Number(downAt(n)) - Number(downAt(m)) || m.band - n.band)) {
    for (const [flag, src] of /** @type {["fillL" | "fillR", "srcL" | "srcR"][]} */ ([["fillL", "srcL"], ["fillR", "srcR"]])) {
      if (!d[flag]) continue;
      const was = d[src];
      d[flag] = false; delete d[src];
      if (sheetsFor().count > best.count || !assign(crossOk)) { d[flag] = true; d[src] = was; }
    }
  }
  // pack() and the prune keep every start matched; should one ever not be, cut every course to its bottom length
  if (!assign(crossOk)) for (const d of drafts) { d.fillL = false; d.fillR = false; delete d.srcL; delete d.srcR; best = { ...noReuse, fills: [] }; }
  let starts = 0, cutDown = 0;
  const courses = drafts.map((d) => {
    /** @param {"left" | "right"} side @param {number | undefined} from */
    const offcut = (side, from) => {
      starts += d.count;
      const down = from != null && key(from) !== key(d.band);
      if (down) cutDown += d.count;
      return { length: Math.round(d.band * 16) / 16, offcut: side, hip: true, ...(down ? { cutFrom: Math.round(/** @type {number} */ (from) * 16) / 16 } : {}) };
    };
    /** @type {{ length: number, offcut?: "left" | "right", hip?: boolean, cutFrom?: number }[]} */
    const pieces = [];
    if (d.fillL) pieces.push(offcut("left", d.srcL));
    pieces.push(...cutPieces(d));
    if (d.fillR) pieces.push(offcut("right", d.srcR));
    return { plane: d.plane, count: d.count, y: d.y, width: d.width, pieces };
  });
  const spareLeft = supply("L").length + supply("R").length;
  const sheets = best.count, ripped = best.rip, sheetRows = best.rows;
  const trapezoid = (eave, ridge) => (eave + ridge) / 2 * slope;
  const area = (2 * trapezoid(L + 2 * overhang, L - W) + 2 * trapezoid(W + 2 * overhang, 0)) / 144; // sq ft; each plane's ridge edge is the span L-W (long) or a point (end)
  const sheetArea = (sheet.width * sheet.length) / 144;
  const g = { waste: 1.15, bundlesPerSquare: 3, underlaymentRoll: 400, ridgeBundleFeet: 33, starterBundleFeet: 100, dripEdgePiece: 120, dripEdgeLap: 2, nailsPerSquare: 320, nailsPerLb: 150, nailBoxLb: 30, ...(r.roofing || {}) };
  const squares = area / 100;
  const eaveFeet = (2 * L + 2 * W + 8 * overhang) / 12;
  const hipFeet = 4 * hipLen / 12;
  const ridgeFeet = ridgeRun / 12 + hipFeet;
  const roofing = {
    squares, shingleBundles: Math.ceil(squares * g.waste * g.bundlesPerSquare - 1e-9), ...roofingNails(squares, g, ridgeFeet, eaveFeet),
    underlaymentRolls: Math.ceil(area * g.waste / g.underlaymentRoll - 1e-9),
    dripEdgePieces: Math.ceil(eaveFeet * 12 / (g.dripEdgePiece - g.dripEdgeLap) - 1e-9),
    ridgeBundles: Math.ceil(ridgeFeet / g.ridgeBundleFeet - 1e-9),
    starterBundles: Math.ceil(eaveFeet / g.starterBundleFeet - 1e-9),
    ...iceShield(g, eaveFeet, overhang, k, 8),
    eaveFeet, rakeFeet: 0, ridgeFeet, hipFeet, assumptions: g,
  };
  if (rest > EPS) notes.push(`The top course of each plane is ${formatInches(rest)} wide, ripped from ${ripped} sheet${ripped === 1 ? "" : "s"}.`);
  if (starts) notes.push(`${starts} hip end${starts === 1 ? " starts" : "s start"} with the triangle cut off another course's hip end on the same side${cutDown ? ` (${cutDown} cut down from a deeper course's: every hip offcut has the same shape, so one cut parallel to its long edge, keeping the right-angle corner, fits a narrower top course; the strip trimmed off is waste)` : ""}, turned end for end (face up, long edges along the eave), so the sheet there stops at the course's top length: ${noReuse.count - sheets} sheet${noReuse.count - sheets === 1 ? "" : "s"} fewer than cutting every course to its bottom length${cutDown && sameOnly > sheets ? `, ${sameOnly - sheets} of them from the cut-down triangles` : ""}; ${spareLeft} hip offcut${spareLeft === 1 ? " is" : "s are"} left over.`);
  else if (r.hipStarts === false) notes.push("Every course is cut to its bottom length (the longest piece, cut diagonally at both ends): `hipStarts: false` keeps the hip offcuts off other courses' hip ends.");
  else notes.push("Starting hip ends with the triangles cut off other courses' hip ends would save no sheet here, so every course is cut to its bottom length (the longest piece, cut diagonally at both ends).");
  notes.push("The hip offcuts not placed and the length offcuts are not reused, so the sheet count is an upper bound; end joints are not placed over rafters.");
  if (r.pitch < 4) notes.push("Under 4:12 most shingle makers need a low-slope underlayment and special installation; check the product's rules.");
  notes.push("Common, jack and hip sizes, spacing, the ridge, collar ties and ceiling joists are your inputs and are not checked against a span table or code; the hip's backing and side bevels, birdsmouth depth and bracing are not in the takeoff; hurricane (rafter) ties are counted in the fasteners with rafterTies on (one per rafter and jack bearing, the hips left out). Jacks are measured to the hip's face (half its thickness off the run).");
  notes.push("Shingle, felt, ridge and hip-cap quantities use the coverage in `roofing` (15% waste for a hip roof) and ignore vents and flashing; roofing nails use the typed rate in `roofing` (320 a square unless you set `nailsPerSquare`), not your shingle maker's nailing schedule.");
  return {
    ok: true, shape: "hip", id, width: W, length: L, pitch: r.pitch, overhang, gableOverhang: 0, spacing, rafterSize: size, hipSize,
    rafterLength: commonLen, hipLength: hipLen, slope, rise, centres, rafters, hips, jacks, ridges, ceilingJoists, collarTies, trusses: null, courses,
    sheets: { count: sheets, rows: sheetRows, area, waste: sheets ? 1 - area / (sheets * sheetArea) : 0, hipStarts: starts, cutDown, offcutsLeft: spareLeft, withoutReuse: noReuse.count },
    roofing, notes,
  };
}

/**
 * Lay out one gable roof.
 * @param {Roof} r
 * @param {{ stock: { size: string, length: number, price: number }[], kerf?: number }} plan
 */
/**
 * Roof sheathing nails: per sheet, edge nails at `sheet.edgeNailSpacing` (default 6 in) round the perimeter plus field nails at
 * `sheet.fieldNailSpacing` (default 12 in) along each intermediate support (a rafter or truss every `spacing` in across the sheet width),
 * all rounded up, times the sheet count and 10% waste. Counts nails only: the nail size and the code's nailing schedule are yours.
 */
function sheathingNails(l, r) {
  if (!l || l.ok === false || !l.sheets?.count) return l;
  const sh = r.sheet || {}, W = sh.width ?? SHEET.width, L = sh.length ?? SHEET.length;
  const edge = sh.edgeNailSpacing ?? 6, field = sh.fieldNailSpacing ?? 12, sp = l.spacing ?? roofSpacing(r); // the spacing the roof was laid at: before 2026-12-01 an untyped rafter spacing (laid at 16) counted at 24, and trusses at 24 with a leftover `spacing: 16` counted at 16
  const lines = Math.max(0, Math.ceil(W / sp - 1e-9) - 1);
  const perSheet = Math.ceil(2 * (W + L) / edge - 1e-9) + lines * Math.ceil(L / field - 1e-9);
  const nails = Math.ceil(perSheet * l.sheets.count * 1.1 - 1e-9);
  const notes = [...l.notes, `Roof sheathing nails: ${perSheet} per sheet (edges at ${edge} in, ${lines} intermediate support line${lines === 1 ? "" : "s"} at ${field} in), 10% waste; a typed rule, not a code schedule.`];
  const out = { ...l, notes, sheets: { ...l.sheets, nailsPerSheet: perSheet, nails } };
  // Opt-in `sheet.nailBox` = nails per box, typed from the box label: whole boxes to buy (never assumed).
  if (sh.nailBox > 0) { out.sheets.nailBoxes = Math.ceil(nails / sh.nailBox - 1e-9); out.notes = [...notes, `Roof sheathing nail boxes: ${nails} nails in boxes of ${sh.nailBox} = ${out.sheets.nailBoxes}; a typed box size.`]; }
  if (sh.clips) {
    // H-clips (panel edge clips): one at mid-span in each support bay along one long edge per sheet (the neighbour's edge is the same joint),
    // times the sheet count and 10% waste. Whether clips are needed, and at what span, is the sheathing maker's and the engineer's call.
    const perClipSheet = Math.ceil(L / sp - 1e-9), clips = Math.ceil(perClipSheet * l.sheets.count * 1.1 - 1e-9);
    out.sheets.clipsPerSheet = perClipSheet;
    out.sheets.clips = clips;
    out.sheets.clipCost = sh.clipPrice != null ? clips * sh.clipPrice : null;
    out.notes = [...out.notes, `Sheathing H-clips: ${perClipSheet} per sheet (one per ${sp} in support bay along one ${L} in edge), 10% waste, ${clips} to buy; a typed rule, not a manufacturer's span table.`];
  }
  return out;
}

/** Pipe boots (plumbing vent flashings) for the roof's penetrations, opt-in with `roofing.pipeBoots` = a count you type from the plumbing plan, plus `roofing.pipeBootSpares` (default 1) for a miscut or a bad seal. The count is never guessed from the plan. Chimney, skylight and wall flashing are not counted. */
function pipeBoots(l, r) {
  const n = r.roofing?.pipeBoots;
  if (!l || l.ok === false || !l.roofing || !(n > 0) || !Number.isInteger(n)) return l;
  const spares = r.roofing.pipeBootSpares ?? 1;
  return { ...l, roofing: { ...l.roofing, pipeBoots: n + (Number.isInteger(spares) && spares >= 0 ? spares : 1) } };
}

/** Underlayment cap nails (plastic-cap fasteners), opt-in with `roofing.underlaymentNailsPerSquare` = the count per roofing square you type from the underlayment maker's schedule (never assumed). Squares x the roofing waste factor x that figure, rounded up, in boxes of `roofing.underlaymentNailBox` (default 2,000). Counts fasteners only; the schedule, the cap size and the nail length are the maker's. */
function underlaymentNails(l, r) {
  const n = r.roofing?.underlaymentNailsPerSquare;
  if (!l || l.ok === false || !l.roofing || !(n > 0)) return l;
  const box = r.roofing.underlaymentNailBox > 0 ? r.roofing.underlaymentNailBox : 2000, g = l.roofing;
  const un = Math.ceil(g.squares * g.waste * n - 1e-9);
  return { ...l, roofing: { ...g, underlaymentNails: un, underlaymentNailBoxes: Math.ceil(un / box - 1e-9) }, notes: [...l.notes, `Underlayment cap nails: ${n} per square x ${g.squares.toFixed(1)} squares x ${g.waste} waste = ${un}, ${Math.ceil(un / box - 1e-9)} box${Math.ceil(un / box - 1e-9) === 1 ? "" : "es"} of ${box}; a typed rate, not the maker's schedule.`] };
}

/** Drip edge nails, opt-in with `roofing.dripEdgeNailSpacing` = inches on centre you type from the drip edge maker's instructions (never assumed). Eave plus rake feet x 12 / spacing, rounded up, plus one per piece for the end of each run (dripEdgePieces). Counted apart from the shingle nails; the nail type and the lap rules are the maker's. */
function dripEdgeNails(l, r) {
  const sp = r.roofing?.dripEdgeNailSpacing;
  if (!l || l.ok === false || !l.roofing || !(sp > 0)) return l;
  const g = l.roofing, feet = g.eaveFeet + (g.rakeFeet || 0);
  const n = Math.ceil(feet * 12 / sp - 1e-9) + g.dripEdgePieces;
  const box = r.roofing.dripEdgeNailBox > 0 ? r.roofing.dripEdgeNailBox : 0, boxes = box ? Math.ceil(n / box - 1e-9) : 0;
  return { ...l, roofing: { ...g, dripEdgeNails: n, ...(box ? { dripEdgeNailBoxes: boxes } : {}) }, notes: [...l.notes, `Drip edge nails: ${feet.toFixed(1)} ft of eave and rake at ${sp} in on centre plus ${g.dripEdgePieces} end nails = ${n}${box ? `, ${boxes} box${boxes === 1 ? "" : "es"} of ${box}` : ""}; a typed spacing, not the maker's schedule.`] };
}

export function layoutRoof(r, plan) {
  if (r == null || typeof r !== "object" || Array.isArray(r)) return { ok: false, errors: ["Roof settings are an object."] };
  if (plan == null || typeof plan !== "object") return { ok: false, errors: ["Roof needs the plan (its stock list)."] };
  return upliftCheck(dripEdgeNails(underlaymentNails(pipeBoots(sheathingNails(layoutRoofCore(r, plan), r), r), r), r), r);
}

function upliftSettingErrors(r) {
  const u = r.uplift;
  if (u == null) return [];
  if (typeof u !== "object" || Array.isArray(u)) return ["Roof uplift settings are an object: {pressure, capacity, deadLoad?, connector?}."];
  const e = [], num = (k, lo, hi, what, req) => {
    const v = u[k];
    if (v == null) { if (req) e.push(`Roof uplift needs ${what} (${k}), typed from your engineer's design or the connector maker's table; none is assumed.`); return; }
    if (!(typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi)) e.push(`${what} (uplift.${k}) must be a number from ${lo} to ${hi}.`);
  };
  num("pressure", 0, 500, "Net uplift pressure on the roof, psf", true);
  num("capacity", 1, 20000, "Allowable uplift per connector, lb", true);
  num("deadLoad", 0, 200, "Dead load that resists uplift, psf");
  if (u.connector != null && (typeof u.connector !== "string" || u.connector.length > 60)) e.push("Uplift connector (uplift.connector) is a name of up to 60 characters, such as the maker's model.");
  return e;
}

/**
 * Roof-to-wall uplift connectors, opt-in with `roof.uplift: {pressure, capacity, deadLoad?, connector?}` (gable and truss
 * roofs). `pressure` is the net uplift on the roof in psf of plan area and `capacity` the allowable uplift of one connector
 * in lb, both typed from your engineer's design and the maker's table (none shipped); `deadLoad` psf of roof weight
 * resisting it, already factored the way your code wants. Every rafter or truss end gets
 * ceil(demand / capacity) connectors, where demand = (pressure - deadLoad) x spacing x (half the span + the eave overhang),
 * the whole plane's uplift taken at the wall (the ridge is not counted on to hold, so this errs high on a tied ridge, and
 * an end rafter, which carries half, is counted in full). Also gives the widest spacing one connector would hold.
 */
function upliftCheck(l, r) {
  const u = r.uplift;
  if (!l || l.ok === false || u == null) return l;
  if (l.shape === "hip") return { ...l, notes: [...l.notes, "Uplift connectors are not sized for hip roofs (the hip and jack loads need an engineer's tributary areas); `uplift` was ignored."] };
  const ends = l.trusses ? 2 * l.trusses.count : l.rafters.length;
  const net = Math.max(0, u.pressure - (u.deadLoad ?? 0));
  const depth = (l.width / 2 + l.overhang) / 12; // ft of plan, ridge to the eave tail
  const demand = net * (l.spacing / 12) * depth;
  const perEnd = Math.max(1, Math.ceil(demand / u.capacity - 1e-9));
  const maxSpacing = net > 0 ? Math.floor((u.capacity / (net * depth)) * 12 * 16) / 16 : Infinity;
  const name = u.connector || "connector";
  const uplift = { connector: name, net, demand, perEnd, total: perEnd * ends, ends, capacity: u.capacity, utilization: demand / (perEnd * u.capacity), maxSpacingOneConnector: maxSpacing, assumptions: { pressure: u.pressure, deadLoad: u.deadLoad ?? 0 } };
  const note = `Uplift: ${net.toFixed(1)} psf net x ${l.spacing} in x ${depth.toFixed(2)} ft = ${demand.toFixed(0)} lb per rafter or truss end against ${u.capacity} lb per ${name}: ${perEnd} per end, ${uplift.total} in all (${(100 * uplift.utilization).toFixed(0)}% used)${Number.isFinite(maxSpacing) ? `; one ${name} holds spacing up to ${formatInches(maxSpacing)}` : ""}. Pressure and capacity are the figures you typed; the plate-to-stud and wall-to-foundation load path, the ridge, rake overhang and gable-end loads are not checked.`;
  return { ...l, uplift, notes: [...l.notes, note] };
}

/**
 * Rake overhang framing at the gable ends (quality audit 2026-12-01: it was in the sheathing but not the order).
 * Each gable end takes a barge (fly) rafter on each plane, the length of the common rafter it parallels, its outer
 * face at the rake's edge. Between it and the roof, `rakeFraming.method` (typed; default "auto": a ladder up to a
 * 12 in rake, lookouts past it, a common rule of thumb, not a code check):
 * - "ladder": blocks of the rafter's size between the barge and the end rafter, rake - 1-1/2 in long;
 * - "lookouts": flat `size` boards (default 2x4) from the barge, across the gable wall, back to the face of the
 *   first rafter whose face is at least `backSpan` (default 2) times the lookout's cantilever (the rake less the
 *   barge, rake - 1-1/2 in) in from the wall: the common "two inside for one outside" rule of thumb, not a span
 *   check (quality re-audit 2026-12-01: reaching only the rake back left a 24 in rake at 22-1/2 in out on 31-1/4 in
 *   back, about 1.4 : 1);
 * - "none": nothing counted (the note says so).
 * Blocks or lookouts stand every `spacing` (default 24 in) along the slope, one at each end of the barge:
 * floor(barge / spacing) + 1 per barge.
 * @param {Roof} r @param {{stock: {size: string, length: number}[]}} plan
 * @param {{ rake: number, barge: number, size: string, centres: number[], far?: number[], ends: number, label: string }} g
 * @returns {{ barges: any[], blocks: any[], counted: any, note?: string, error?: string }}
 */
function rakeFramingRows(r, plan, g) {
  const o = r.rakeFraming ?? {};
  const asked = o.method ?? "auto";
  if (!(g.rake > EPS) || asked === "none") return { barges: [], blocks: [], counted: null };
  if (g.rake < 3 - EPS) return { barges: [], blocks: [], counted: null, note: `The ${formatInches(g.rake)} rake overhang is too narrow to frame (under 3 in, a barge and a block): it is trimmed, and nothing is counted for it${g.label}.` };
  const method = asked === "auto" ? (g.rake <= 12 + EPS ? "ladder" : "lookouts") : asked;
  const sp = o.spacing ?? 24;
  const perBarge = Math.floor(g.barge / sp + 1e-9) + 1;
  const longest = (sz) => Math.max(0, ...plan.stock.filter((s) => s.size === sz).map((s) => s.length));
  const barges = [], blocks = [];
  for (let i = 0; i < 2 * g.ends; i++) barges.push({ size: g.size, length: g.barge, kind: "barge rafter" });
  let backTo = null, backToFar = null, backSpan = null;
  if (method === "ladder") {
    const len = Math.round((g.rake - THICK) * 16) / 16;
    for (let i = 0; i < 2 * g.ends * perBarge; i++) blocks.push({ size: g.size, length: len, kind: "rake ladder block" });
  } else {
    const size = o.size ?? "2x4";
    const ratio = o.backSpan ?? 2, need = ratio * (g.rake - THICK);
    // each gable end reaches back to its own rafter: the far end's centres are measured from the far wall, and its
    // last bay is short whenever the length is not a whole number of spacings (red team 2026-12-01: the far end's
    // lookouts were cut to the near end's length, 6 in short of any rafter on a 39 ft 2 in roof at 16 in)
    const sides = g.ends === 2 ? [g.centres, g.far ?? g.centres] : [g.centres];
    const reach = [];
    for (const cs of sides) {
      const j = cs.findIndex((c, i) => i > 0 && c - THICK / 2 >= need - EPS);
      if (j < 0) return { barges: [], blocks: [], counted: null, error: `The ${formatInches(g.rake)} rake overhang needs lookouts reaching ${formatInches(need)} back (${ratio} x its ${formatInches(g.rake - THICK)} cantilever), past the last rafter${g.label}; use a ladder (rakeFraming.method), a smaller rake or a smaller rakeFraming.backSpan.` };
      const to = cs[j] - THICK / 2, len = Math.round((g.rake - THICK + to) * 16) / 16;
      if (len > longest(size) + EPS) return { barges: [], blocks: [], counted: null, error: `A ${formatInches(len)} ${size} rake lookout (reaching ${ratio} x its cantilever back) is longer than the longest ${size} listed (${formatLength(longest(size))})${g.label}; list longer ${size}s, use a ladder (rakeFraming.method) or a smaller rakeFraming.backSpan.` };
      reach.push(to);
      for (let i = 0; i < 2 * perBarge; i++) blocks.push({ size, length: len, kind: "rake lookout" });
    }
    backTo = reach[0];
    backSpan = ratio;
    if (reach.length > 1 && Math.abs(reach[1] - reach[0]) > EPS) backToFar = reach[1];
  }
  return { barges, blocks, counted: { method, typed: asked !== "auto", spacing: sp, perBarge, backTo, ...(backSpan != null ? { backSpan } : {}), ...(backToFar != null ? { backToFar } : {}) } };
}

/** The note that says how the rake was framed. @param {number} rake @param {any} rk */
function rakeNote(rake, rk) {
  const c = rk.counted, b = rk.blocks[0];
  const how = c.method === "ladder"
    ? `a ladder: ${b.size} blocks of ${formatInches(b.length)} between the barge and the end rafter`
    : `${b.size} lookouts laid flat, ${formatInches(b.length)} long, from the barge across the gable wall to the face of the rafter ${formatInches(c.backTo)} in from it${c.backToFar != null ? ` (at the far gable, whose last bay is short, ${formatInches(c.backToFar)} in, so those lookouts are ${formatInches(rk.blocks[rk.blocks.length - 1].length)})` : ""}, the first rafter at least ${c.backSpan} x the ${formatInches(rake - THICK)} cantilever in (rakeFraming.backSpan; ${c.backSpan === 2 ? "two inside for one outside is a rule of thumb, not a span check" : "the figure you typed"}) (the end rafters stay in the count; notching them or dropping the gable wall for the lookouts is the framer's call)`;
  return `Rake overhang (${formatInches(rake)}): a barge (fly) rafter on each plane at each gable end, framed with ${how}, every ${formatInches(c.spacing)} along the slope (${c.perBarge} per main-roof barge). ${c.method === "ladder" ? "A ladder" : "Lookouts"} ${c.method === "ladder" ? "is" : "are"} the ${c.typed ? "method you typed" : "default for this rake (a ladder up to 12 in, lookouts past it; set rakeFraming.method)"}; neither is checked against your code or the engineer. Their nails are counted in the fasteners with roof framing nails on (fasteners.roofNails), their hangers only with fasteners.rakeHangers.`;
}

function layoutRoofCore(r, plan) {
  const errors = validateRoof(r, plan);
  if (errors.length) return { ok: false, errors };
  if (r.shape === "hip") return layoutHip(r, plan);
  const id = r.id || "Roof";
  const overhang = r.overhang ?? 12, rake = r.gableOverhang ?? 12, spacing = r.spacing ?? 16;
  const k = slopeFactor(r.pitch);
  const notes = [];
  const truss = !!r.trusses;
  const ridgeT = !truss && r.ridge ? THICK : 0;
  const run = r.width / 2 - ridgeT / 2;
  const rafterLength = Math.round((run + overhang) * k * 16) / 16;
  const planeLength = r.length + 2 * rake; // along the ridge, rake to rake
  const slope = (r.width / 2 + overhang) * k; // eave to ridge, along the roof
  const rise = (r.width / 2) * r.pitch / 12;
  // rafter (or truss) centres from the first gable wall: one at each end, others on multiples of the spacing
  const sp = roofSpacing(r);
  const centres = [THICK / 2];
  for (let c = sp; c < r.length - THICK / 2 - THICK - 3; c += sp) centres.push(Math.round(c * 16) / 16);
  centres.push(r.length - THICK / 2);
  // centres measured on the plane (rake overhang before the first one)
  const planeCentres = centres.map((c) => c + rake);

  const rafters = [], ridges = [], ceilingJoists = [], collarTies = [];
  const trusses = truss ? { count: centres.length, spacing: sp, span: r.width, price: r.trusses?.price ?? 0 } : null;
  if (!truss) {
    const size = r.rafter ?? "2x8";
    const longest = Math.max(...plan.stock.filter((s) => s.size === size).map((s) => s.length));
    if (rafterLength > longest + EPS) return { ok: false, errors: [`A ${formatLength(rafterLength)} rafter is longer than the longest ${size} listed (${formatLength(longest)}). List longer boards, shorten the overhang, steepen the pitch less, or use trusses (roof.trusses).`] };
    for (const c of centres) for (const side of ["left", "right"]) rafters.push({ x: c - THICK / 2, side, length: rafterLength, size });
    if (r.ridge) {
      const rl = Math.max(...plan.stock.filter((s) => s.size === r.ridge).map((s) => s.length));
      for (const len of splitOnCentres(planeLength, rl, planeCentres)) ridges.push({ length: len, size: r.ridge });
      if (!(DEPTH[r.ridge] >= DEPTH[size])) notes.push(`The ${r.ridge} ridge is shallower than the ${size} rafters, so the plumb cut will not bear on it; use a ridge at least as deep.`);
    }
    if (r.ceilingJoist) { const res = ceilingJoistRows(r, plan, centres, notes); if (res.error) return { ok: false, errors: [res.error] }; ceilingJoists.push(...res.rows); }
    if (r.collarTies) {
      const drop = r.collarDrop ?? 24; // vertical, from the ridge's top down to the tie
      const len = Math.round((ridgeT + 2 * drop * 12 / r.pitch) * 16) / 16;
      if (len < r.width - 1) for (let i = 0; i < centres.length; i += 2) collarTies.push({ x: centres[i] - THICK / 2, length: len, size: "2x4" });
      else notes.push("The collar tie would be as long as the building is wide; lower the drop or skip them.");
    }
  }

  /** @type {{ barges: any[], blocks: any[], counted: any, note?: string, error?: string }} */
  let rk = { barges: [], blocks: [], counted: null };
  if (!truss) {
    rk = rakeFramingRows(r, plan, { rake, barge: rafterLength, size: r.rafter ?? "2x8", centres, far: centres.map((c) => r.length - c).reverse(), ends: 2, label: "" });
    if (rk.error) return { ok: false, errors: [rk.error] };
  }

  // Sheathing: each plane is `planeLength` along the ridge by `slope` up the roof, in 4 ft courses from the eave.
  const sheet = { ...SHEET, price: 1, kerf: plan.kerf ?? 0.125, ...(r.sheet || {}) };
  const nFull = Math.floor((slope + EPS) / sheet.width);
  const rest = slope - nFull * sheet.width;
  /** @type {{y: number, width: number, pieces: {x: number, length: number}[]}[]} */
  const courses = [];
  for (let c = 0; c < nFull + (rest > EPS ? 1 : 0); c++) {
    const width = c < nFull ? sheet.width : rest;
    const lead = c % 2 ? planeCentres.filter((x) => x <= sheet.length / 2 + EPS).pop() : 0;
    const cuts = [];
    let at = lead || 0;
    if (lead) cuts.push(lead);
    while (planeLength - at > sheet.length + EPS) {
      const next = planeCentres.filter((x) => x > at + 12 && x <= at + sheet.length + EPS).pop();
      cuts.push(next ?? at + sheet.length);
      at = cuts[cuts.length - 1];
    }
    const pieces = [];
    let prev = 0;
    for (const x of [...cuts, planeLength]) { pieces.push({ x: prev, length: x - prev }); prev = x; }
    courses.push({ y: c * sheet.width, width, pieces });
  }
  let sheets = 0, ripped = 0;
  const sheetRows = [];
  for (const w of [...new Set(courses.map((c) => c.width))]) {
    const ps = courses.filter((c) => Math.abs(c.width - w) < EPS).flatMap((c) => c.pieces);
    const perSheet = Math.max(1, Math.floor((sheet.width + sheet.kerf) / (w + sheet.kerf)));
    const res = optimizeStock([...ps, ...ps].map((p) => ({ length: p.length, qty: 1 })), [{ length: sheet.length, price: 1 }], sheet.kerf); // two planes
    const need = Math.ceil(res.bars.length / perSheet);
    sheets += need;
    if (w < sheet.width - EPS) ripped += need;
    sheetRows.push({ width: w, count: need, pieces: ps.length * 2 });
  }
  const area = 2 * planeLength * slope / 144;
  const sheetArea = (sheet.width * sheet.length) / 144;

  // Roofing: squares of 100 sq ft; the waste factor, bundles per square, felt roll and trim coverage are inputs.
  const g = { waste: 1.1, bundlesPerSquare: 3, underlaymentRoll: 400, ridgeBundleFeet: 33, starterBundleFeet: 100, dripEdgePiece: 120, dripEdgeLap: 2, nailsPerSquare: 320, nailsPerLb: 150, nailBoxLb: 30, ...(r.roofing || {}) };
  const squares = area / 100;
  const eaveFeet = 2 * planeLength / 12;
  const rakeFeet = 4 * slope / 12;
  const ridgeFeet = planeLength / 12;
  const roofing = {
    squares, shingleBundles: Math.ceil(squares * g.waste * g.bundlesPerSquare - 1e-9), ...roofingNails(squares, g, ridgeFeet, eaveFeet),
    underlaymentRolls: Math.ceil(area * g.waste / g.underlaymentRoll - 1e-9),
    dripEdgePieces: Math.ceil((eaveFeet + rakeFeet) * 12 / (g.dripEdgePiece - g.dripEdgeLap) - 1e-9),
    ridgeBundles: Math.ceil(ridgeFeet / g.ridgeBundleFeet - 1e-9),
    starterBundles: Math.ceil(eaveFeet / g.starterBundleFeet - 1e-9),
    ...iceShield(g, eaveFeet, overhang, k),
    eaveFeet, rakeFeet, ridgeFeet, assumptions: g,
  };
  if (rest > EPS) notes.push(`The top course of each plane is ${formatInches(rest)} wide, ripped from ${ripped} sheet${ripped === 1 ? "" : "s"}; its offcut is not carried to the other plane.`);
  if (r.pitch < 4) notes.push("Under 4:12 most shingle makers need a low-slope underlayment and special installation; check the product's rules.");
  if (truss) notes.push(`${trusses.count} trusses of ${formatLength(r.width)} span at ${sp} o.c. are a purchased line from the truss maker's drawings; the rake overhang, the truss design and the bracing are theirs and the engineer's.`);
  else notes.push("Rafter size, spacing, the ridge, collar ties and ceiling joists are your inputs and are not checked against a span table or code; bracing is left out of the takeoff, and hurricane (rafter) ties are counted in the fasteners with rafterTies on.");
  if (!truss && rk.note) notes.push(rk.note);
  else if (!truss && rk.counted) notes.push(rakeNote(rake, rk));
  else if (!truss && rake > EPS) notes.push(`The ${formatInches(rake)} rake overhang is in the sheathing, shingles and ridge, but its framing (barge or fly rafters, lookouts or a ladder) is not in the takeoff (rakeFraming.method is "none"); add it to the order.`);
  notes.push("Shingle, felt, drip edge and ridge quantities use the coverage in `roofing` and ignore valleys, hips, vents and flashing; roofing nails use the typed rate in `roofing` (320 a square unless you set `nailsPerSquare`), not your shingle maker's nailing schedule.");
  const bm = truss ? null : birdsmouth(r.rafter ?? "2x8", r.pitch, r.plateWidth, r.maxNotchFraction);
  if (bm && !bm.ok) notes.push(`The birdsmouth on a ${bm.size} at ${r.pitch}:12 over a ${formatInches(bm.bearing)} plate is ${formatInches(bm.notch)} deep, ${(100 * bm.fraction).toFixed(0)}% of the rafter against your ${(100 * bm.maxFraction).toFixed(0)}% limit; the seat can bear at most ${formatInches(bm.maxBearing)}. Use a deeper rafter, a narrower seat with a raised heel, or trusses.`);
  const out = {
    ok: true, id, birdsmouth: bm, width: r.width, length: r.length, pitch: r.pitch, overhang, gableOverhang: rake, spacing: sp, rafterSize: truss ? null : r.rafter ?? "2x8",
    rafterLength: truss ? null : rafterLength, slope, rise, centres, rafters, ridges, ceilingJoists, collarTies, trusses, courses,
    barges: rk.barges, rakeBlocks: rk.blocks, rakeFraming: rk.counted,
    sheets: { count: sheets, rows: sheetRows, area, waste: sheets ? 1 - area / (sheets * sheetArea) : 0 },
    roofing, notes,
  };
  let laid = out;
  for (const w of [r.wing, r.wing2]) if (w && laid.ok !== false) laid = addWing(laid, r, plan, w);
  return laid;
}

/**
 * Add a cross wing (an L- or T-shaped plan) to a laid-out gable roof: same pitch, narrower than the main roof.
 * Plan coordinates: u runs along the wing's axis from its gable end (u = 0) to the main wall (u = projection);
 * the wing's ridge meets the main roof where its rise equals the main roof's, half a wing-width inside the main
 * wall. Each valley runs from where the two eave lines cross to that point, 45 degrees in plan, so its length is
 * (wing half-width + overhang) x sqrt(2 + (pitch/12)^2). Wing commons stand on the spacing from the gable end
 * while the wing's eave is clear of the main eave line; past it each station is a valley jack to the valley on
 * both sides; main-roof rafters that meet the wing run from the main ridge to the valley instead of the eave.
 */
function addWing(base, r, plan, w) {
  const overhang = base.overhang, rake = base.gableOverhang, sp = base.spacing, k = slopeFactor(r.pitch);
  const wp = w.pitch ?? r.pitch, kw = slopeFactor(wp), s = wp / r.pitch; // s: wing pitch over main pitch
  const size = base.rafterSize;
  const side = w.side ?? "right", at = w.at ?? r.length / 2;
  const hw = w.width / 2, P = w.projection;
  const ridgeT = r.ridge ? THICK : 0;
  const valleySize = w.valley ?? size;
  const longestOf = (sz) => Math.max(...plan.stock.filter((s) => s.size === sz).map((s) => s.length));
  const reach = hw + overhang; // run from wing ridge to wing eave
  // The valley is where the two planes meet. The wing ridge ends on the main plane e inside the main wall (e = hw x s);
  // the valley runs out to whichever eave line it reaches first, at lateral distance yEnd from the wing's axis:
  // plan legs yEnd (across) and yEnd x s (along), drop yEnd x wp/12. With equal pitches yEnd = reach and it is 45 degrees.
  const e = hw * s, yEnd = Math.min(reach, hw + overhang / s);
  const commonLen = Math.round((hw - ridgeT / 2 + overhang) * kw * 16) / 16;
  const valleyLen = Math.round(yEnd * Math.sqrt(1 + s * s + (wp / 12) ** 2) * 16) / 16;
  if (commonLen > longestOf(size) + EPS) return { ok: false, errors: [`A ${formatLength(commonLen)} wing rafter is longer than the longest ${size} listed (${formatLength(longestOf(size))}).`] };
  if (valleyLen > longestOf(valleySize) + EPS) return { ok: false, errors: [`A ${formatLength(valleyLen)} valley rafter is longer than the longest ${valleySize} listed (${formatLength(longestOf(valleySize))}). List longer boards or narrow the wing.`] };
  // a jack's run is cut back by the valley's half thickness measured square to the jack; the valley is 45 degrees only at equal pitch
  const wingJackLen = (run) => Math.round((run - THICK / 2 * Math.sqrt(1 + 1 / (s * s))) * kw * 16) / 16;
  const mainJackLen = (run) => Math.round((run - THICK / 2 * Math.sqrt(1 + s * s)) * k * 16) / 16;
  // wing stations from the gable end: commons while clear of the valleys, valley jacks after
  const eaveU = P - overhang * Math.min(1, s), ridgeEnd = P + e;
  const uCentres = [THICK / 2];
  for (let u = sp; u < ridgeEnd - THICK - 3; u += sp) uCentres.push(Math.round(u * 16) / 16);
  const wingRafters = [], wingJacks = [], wingNotes = [];
  for (const u of uCentres) {
    if (u <= eaveU + EPS) { for (const sd of ["left", "right"]) wingRafters.push({ u, side: sd, length: commonLen, size, kind: "wing rafter" }); continue; }
    const run = (ridgeEnd - u) / s - ridgeT / 2;
    for (const sd of ["left", "right"]) wingJacks.push({ u, side: sd, length: wingJackLen(run), size, kind: "valley jack rafter" });
  }
  // wing ceiling joists span the wing's width on the wing stations that fall on its walls (u short of the main wall)
  const wingCeilingJoists = [];
  if (r.ceilingJoist) {
    const res = ceilingJoistRows(r, plan, uCentres.filter((u) => u < P - THICK), wingNotes, w.width, "Wing ceiling joists are ");
    if (res.error) return { ok: false, errors: [res.error] };
    wingCeilingJoists.push(...res.rows);
  }
  // wing collar ties: every other pair of wing commons, the same height rule as the main roof's (jack pairs end at a valley, so none)
  const wingCollarTies = [];
  if (r.collarTies) {
    const drop = r.collarDrop ?? 24;
    const len = Math.round((ridgeT + 2 * drop * 12 / wp) * 16) / 16;
    if (len < w.width - 1) { const commons = uCentres.filter((u) => u <= eaveU + EPS); for (let i = 0; i < commons.length; i += 2) wingCollarTies.push({ u: commons[i], length: len, size: "2x4" }); }
    else wingNotes.push("The wing collar tie would be as long as the wing is wide; lower the drop or skip them.");
  }  // the wing's own gable end has the same rake overhang: a barge on each plane and its ladder or lookouts
  const wrk = rakeFramingRows(r, plan, { rake, barge: commonLen, size, centres: uCentres, ends: 1, label: " at the wing's gable end" });
  if (wrk.error) return { ok: false, errors: [wrk.error] };

  const valleys = [0, 1].map((i) => ({ side: i ? "right" : "left", length: valleyLen, size: valleySize, kind: "valley rafter" }));
  // valley backing: a board the valley's length and size laid on each valley so the jacks have a face to nail to
  const valleyBacking = r.valleyBacking ? valleys.map((v) => ({ ...v, kind: "valley backing" })) : [];
  const wingRidges = [];
  if (r.ridge) {
    const rl = longestOf(r.ridge);
    for (const len of splitOnCentres(P + e + rake, rl, uCentres.map((c) => c + rake))) wingRidges.push({ length: len, size: r.ridge });
  }
  // main rafters that meet the wing end at the valley instead of the eave
  let interrupted = 0;
  const rafters = base.rafters.map((x) => {
    if (x.kind) return x;
    const dv = Math.abs(x.x + THICK / 2 - at);
    if (x.side !== side || dv >= yEnd - EPS) return x;
    interrupted++;
    const run = r.width / 2 - ridgeT / 2 - (hw - dv) * s;
    return { ...x, length: mainJackLen(run), kind: "valley jack rafter" };
  });
  // sheathing: the wing's two planes by course, each piece counted at its longer (top) edge: an upper bound
  const sheet = { ...SHEET, price: 1, kerf: plan.kerf ?? 0.125, ...(r.sheet || {}) };
  const wslope = reach * kw;
  const nFull = Math.floor((wslope + EPS) / sheet.width), rest = wslope - nFull * sheet.width;
  const wingCourses = [];
  for (let c = 0; c < nFull + (rest > EPS ? 1 : 0); c++) {
    const y = c * sheet.width, width = c < nFull ? sheet.width : rest;
    const len = rake + P + Math.max(-overhang, ((y + width) / kw - overhang) * s); // the course's top edge meets the valley ((y + width) / kw up the plane) or the main eave line
    const pieces = [];
    for (let left = len; left > EPS; left -= sheet.length) pieces.push({ length: Math.min(left, sheet.length) });
    wingCourses.push({ plane: "wing", count: 2, y, width, pieces });
  }
  // The wing's plane replaces the main plane's sheathing between the valleys. In the main plane the covered half-width at a
  // plan run x from the eave edge is min(yEnd, (xEnd - x) / s), with xEnd = e + overhang where the wing ridge meets the plane.
  // A main course loses the width covered at its top (narrowest) edge, centred on the wing; what is left is re-pieced.
  // The ragged triangle beside each valley stays in the main course (it is cut from a whole piece), so this stays a mild upper bound.
  const planeCourses = base.planeCourses ?? { left: base.courses.map((c) => ({ ...c })), right: base.courses.map((c) => ({ ...c })) };
  const xEnd = e + overhang, centre = at + rake;
  planeCourses[side] = planeCourses[side].map((c) => {
    const xt = (c.y + c.width) / k;
    const cw = Math.max(0, Math.min(yEnd, (xEnd - xt) / s));
    if (cw <= EPS) return c;
    const lo = centre - cw, hi = centre + cw, pieces = [];
    for (const p of c.pieces) {
      const p0 = p.x, p1 = p.x + p.length;
      if (p0 < lo - EPS) pieces.push({ x: p0, length: Math.min(p1, lo) - p0 });
      if (p1 > hi + EPS) pieces.push({ x: Math.max(p0, hi), length: p1 - Math.max(p0, hi) });
    }
    return { ...c, pieces };
  });
  let sheets = 0;
  const sheetRows = [];
  const poolWidths = [...new Set([...planeCourses.left, ...planeCourses.right, ...wingCourses].map((c) => c.width))];
  for (const wd of poolWidths) {
    const ps = [...planeCourses.left, ...planeCourses.right].filter((c) => Math.abs(c.width - wd) < EPS).flatMap((c) => c.pieces)
      .concat(wingCourses.filter((c) => Math.abs(c.width - wd) < EPS).flatMap((c) => Array.from({ length: c.count }, () => c.pieces).flat()));
    const perSheet = Math.max(1, Math.floor((sheet.width + sheet.kerf) / (wd + sheet.kerf)));
    const res = optimizeStock(ps.map((p) => ({ length: p.length, qty: 1 })), [{ length: sheet.length, price: 1 }], sheet.kerf);
    const need = Math.ceil(res.bars.length / perSheet);
    sheets += need;
    sheetRows.push({ width: wd, count: need, pieces: ps.length, wing: wingCourses.some((c) => Math.abs(c.width - wd) < EPS) });
  }
  // area: the two wing planes (plan length rake + P + valley position, integrated across the reach) less the main-plane strip they cover
  const yKink = hw + overhang / s, m = Math.min(reach, yKink);
  const wingPlan = 2 * ((rake + P) * reach + s * (hw * m - m * m / 2) - overhang * (reach - m));
  const mainCovered = 2 * (s * (hw * yEnd - yEnd * yEnd / 2) + overhang * yEnd);
  const area = base.sheets.area + (wingPlan * kw - mainCovered * k) / 144;
  const sheetArea = (sheet.width * sheet.length) / 144;
  const g = base.roofing.assumptions;
  const squares = area / 100;
  const eaveFeet = base.roofing.eaveFeet + (2 * (eaveU + rake) - (w.width + 2 * overhang)) / 12;
  const rakeFeet = base.roofing.rakeFeet + 2 * wslope / 12;
  const valleyFeet = (base.roofing.valleyFeet ?? 0) + 2 * valleyLen / 12;
  const ridgeFeet = base.roofing.ridgeFeet + (P + e + rake) / 12;
  const roofing = {
    squares, shingleBundles: Math.ceil(squares * g.waste * g.bundlesPerSquare - 1e-9), ...roofingNails(squares, g, ridgeFeet, eaveFeet),
    underlaymentRolls: Math.ceil(area * g.waste / g.underlaymentRoll - 1e-9),
    dripEdgePieces: Math.ceil((eaveFeet + rakeFeet) * 12 / (g.dripEdgePiece - g.dripEdgeLap) - 1e-9),
    ridgeBundles: Math.ceil(ridgeFeet / g.ridgeBundleFeet - 1e-9),
    starterBundles: Math.ceil(eaveFeet / g.starterBundleFeet - 1e-9),
    ...iceShield(g, eaveFeet, overhang, k),
    // Valley flashing: metal roll (default 50 ft, a 20 in x 50 ft roll), 10% waste for laps and end cuts.
    valleyFlashingRolls: Math.ceil(valleyFeet * (g.valleyWaste ?? 1.1) / (g.valleyRollFeet ?? 50) - 1e-9),
    eaveFeet, rakeFeet, ridgeFeet, valleyFeet, assumptions: g,
  };
  const notes = base.notes.filter((n) => !/ignore valleys, hips/.test(n) && !/^Shingle, felt, drip edge, ridge and valley/.test(n) && !/^Wing sheathing counts/.test(n));
  notes.push(...wingNotes);
  notes.push("Shingle, felt, drip edge, ridge and valley flashing quantities use the coverage in `roofing` with the wing planes added, and ignore vents and other flashing; roofing nails use the typed rate in `roofing` (320 a square unless you set `nailsPerSquare`), not your shingle maker's nailing schedule.");
  notes.push(`${base.wing ? "Second cross wing" : "Cross wing"} ${formatLength(w.width)} wide, ${formatLength(P)} out from the main wall, centred ${formatLength(at)} along the ridge on the ${side} side: ${wingRafters.length} wing rafters, ${wingJacks.length + interrupted} valley jacks (${interrupted} of them main-roof rafters cut short at the valley), 2 ${valleySize} valleys of ${formatInches(valleyLen)}, a ${formatLength(P + e + rake)} wing ridge. The wing is ${wp}:12 against the main roof's ${r.pitch}:12, so its ridge meets the main roof ${formatLength(e)} inside the main wall.`);
  if (!w.valley) notes.push(`Valleys are ${valleySize}, as the rafters; a valley is normally one size deeper so the jacks bear on its face (set \`wing.valley\`).`);
  notes.push("Wing sheathing counts each course at its longer edge, and each main course is shortened by the width the wing covers at the course's top edge (the triangles beside the valleys stay whole), so the sheet count is a mild upper bound. Wing collar ties follow the main roof's rule (every other pair of wing commons); valley backing is framed only when `valleyBacking` is set (one board per valley, valley length and size, no bevel rip or lap), nor saddles, the main wall's extra header or the wing's own plates; valley flashing length is `roofing.valleyFeet`.");
  const ridgeRise = hw * wp / 12, mainRise = r.width / 2 * r.pitch / 12;
  const info = { width: w.width, ridgeRise, ridgeBelowMain: mainRise - ridgeRise, projection: P, at, side, pitch: wp, eaveLineRun: Math.round((rake + P + e - yEnd * s) * 16) / 16, yEnd, rakeRun: Math.round(reach * kw * 16) / 16, valleySize, valleyLength: valleyLen, rafters: wingRafters.length, jacks: wingJacks.length, valleys: valleys.length, ridges: wingRidges.length, collarTies: wingCollarTies.length };
  const cat = (a, b) => [...(a || []), ...b];
  return { ...base, rafters, wing: base.wing ?? info, wings: [...(base.wings || []), info], wingRafters: cat(base.wingRafters, wingRafters), wingJacks: cat(base.wingJacks, wingJacks), wingCeilingJoists: cat(base.wingCeilingJoists, wingCeilingJoists), wingCollarTies: cat(base.wingCollarTies, wingCollarTies), barges: cat(base.barges, wrk.barges), rakeBlocks: cat(base.rakeBlocks, wrk.blocks), valleys: cat(base.valleys, valleys), valleyBacking: cat(base.valleyBacking, valleyBacking), wingRidges: cat(base.wingRidges, wingRidges), wingCentres: base.wingCentres ?? uCentres, valleyLength: base.valleyLength ?? valleyLen, courses: [...base.courses, ...wingCourses], planeCourses, sheets: { count: sheets, rows: sheetRows, area, waste: sheets ? 1 - area / (sheets * sheetArea) : 0 }, roofing, notes };
}

/** Cut rows in the engine's shape, so `takeoff(plan, roofCuts(layout))` buys roof lumber with the walls'. */
export function roofCuts(l) {
  if (!l.ok) return [];
  const map = new Map();
  const add = (size, length, kind) => {
    const len = Math.round(length * 16) / 16;
    const key = `${size}|${len}|${kind}`;
    const row = map.get(key) || { size, length: len, kind, qty: 0, walls: [l.id] };
    row.qty++;
    map.set(key, row);
  };
  for (const x of l.rafters) add(x.size, x.length, x.kind || "rafter");
  for (const x of [...(l.wingRafters || []), ...(l.wingJacks || []), ...(l.valleys || []), ...(l.valleyBacking || [])]) add(x.size, x.length, x.kind);
  for (const x of l.wingRidges || []) add(x.size, x.length, "ridge board");
  for (const x of l.hips || []) add(x.size, x.length, "hip rafter");
  for (const x of l.jacks || []) add(x.size, x.length, "jack rafter");
  for (const x of l.ridges) add(x.size, x.length, "ridge board");
  for (const x of [...l.ceilingJoists, ...(l.wingCeilingJoists || [])]) add(x.size, x.length, "ceiling joist");
  for (const x of [...l.collarTies, ...(l.wingCollarTies || [])]) add(x.size, x.length, "collar tie");
  for (const x of [...(l.barges || []), ...(l.rakeBlocks || [])]) add(x.size, x.length, x.kind);
  return [...map.values()];
}

export function roofText(l) {
  if (!l.ok) return l.errors.map((e) => `  - ${e}`);
  const out = [`${l.id}: ${formatLength(l.width)} x ${formatLength(l.length)}, ${l.pitch}:12 pitch, ${formatInches(l.overhang)} eave${l.shape === "hip" ? "" : ` and ${formatInches(l.gableOverhang)} rake`} overhang${l.shape === "hip" ? " (hip)" : ""}`];
  out.push(`  Roof rises ${formatInches(l.rise)} over the plates; each plane is ${formatInches(l.slope)} up the slope.`);
  if (l.shape === "hip") out.push(`  Hip roof: ${l.rafters.length} common rafters of ${formatInches(l.rafterLength)}, ${l.hips.length} ${l.hipSize} hips of ${formatInches(l.hipLength)}, ${l.jacks.length} jack rafters (${l.jacks.length ? `${formatInches(Math.min(...l.jacks.map((j) => j.length)))} to ${formatInches(Math.max(...l.jacks.map((j) => j.length)))}` : "none"}), ${l.ridges.length} ridge board${l.ridges.length === 1 ? "" : "s"}${l.ceilingJoists.length ? `, ${l.ceilingJoists.length} ceiling joists` : ""}${l.collarTies.length ? `, ${l.collarTies.length} collar ties` : ""}`);
  else if (l.trusses) out.push(`  ${l.trusses.count} trusses, ${formatLength(l.trusses.span)} span, at ${l.spacing} o.c. (purchased)`);
  else if (l.birdsmouth) out.push(`  Birdsmouth: ${formatInches(l.birdsmouth.bearing)} seat, ${formatInches(l.birdsmouth.plumb)} plumb cut (${formatInches(l.birdsmouth.notch)} square to the edge, ${(100 * l.birdsmouth.fraction).toFixed(0)}% of the ${l.birdsmouth.size}; limit ${(100 * l.birdsmouth.maxFraction).toFixed(0)}% = ${formatInches(l.birdsmouth.maxBearing)} of bearing)`);
  if (l.shape !== "hip" && !l.trusses) out.push(`  ${l.rafters.length} ${l.rafterSize} rafters of ${formatInches(l.rafterLength)} at ${l.spacing} o.c., ${l.ridges.length} ridge board${l.ridges.length === 1 ? "" : "s"}${l.ceilingJoists.length ? `, ${l.ceilingJoists.length} ceiling joists` : ""}${l.collarTies.length ? `, ${l.collarTies.length} collar ties` : ""}`);
  if (l.barges?.length) {
    const kinds = new Map();
    for (const b of l.rakeBlocks || []) { const k = `${b.size} ${b.kind}s of ${formatInches(b.length)}`; kinds.set(k, (kinds.get(k) ?? 0) + 1); }
    out.push(`  Rake overhang framing: ${l.barges.length} barge rafters${[...kinds].map(([k, n]) => `, ${n} ${k}`).join("")}`);
  }
  for (const wg of l.wings || []) out.push(`  Cross wing ${formatLength(wg.width)} x ${formatLength(wg.projection)}: ${wg.rafters} wing rafters, ${wg.jacks} valley jacks, ${wg.valleys} ${wg.valleySize} valleys of ${formatInches(wg.valleyLength)}, ridge ${formatInches(wg.ridgeRise)} over its plates and ${formatInches(wg.ridgeBelowMain)} below the main ridge, ${wg.ridges} wing ridge board${wg.ridges === 1 ? "" : "s"}${wg.collarTies ? `, ${wg.collarTies} wing collar ties` : ""}`);
  if (l.wing) out.push(`  ${l.rafters.filter((x) => x.kind).length} main rafters end at a valley`);
  out.push(`  Roof sheathing: ${l.sheets.count} sheets of ${SHEET.width} x ${SHEET.length} in for ${l.sheets.area.toFixed(0)} sq ft (${(100 * l.sheets.waste).toFixed(1)}% offcut)${l.sheets.nails ? `, ${l.sheets.nails} nails` : ""}${l.sheets.clips ? `, ${l.sheets.clips} H-clips${l.sheets.clipCost != null ? ` (${l.sheets.clipCost.toFixed(2)})` : ""}` : ""}`);
  for (const c of l.courses) out.push(`    ${c.plane ? `${c.plane} planes, ` : ""}course at ${formatLength(c.y)} up the slope (${formatInches(c.width)} wide): ${c.pieces.map((p) => (p.offcut ? `[hip offcut ${formatInches(p.length)}${p.cutFrom ? `, cut down from ${formatInches(p.cutFrom)}` : ""}]` : formatInches(p.length))).join(" + ")}`);
  const g = l.roofing;
  out.push(`  Roofing: ${g.squares.toFixed(1)} squares -> ${g.shingleBundles} bundles of shingles, ${g.underlaymentRolls} rolls of underlayment, ${g.dripEdgePieces} drip edge pieces, ${g.ridgeBundles} ridge cap and ${g.starterBundles} starter bundles, ${g.nailLb.toFixed(0)} lb of roofing nails (${g.nailBoxes} box${g.nailBoxes === 1 ? "" : "es"})${g.valleyFlashingRolls ? `, ${g.valleyFlashingRolls} valley flashing roll${g.valleyFlashingRolls === 1 ? "" : "s"} (${g.valleyFeet.toFixed(0)} ft)` : ""}${g.iceShieldRolls ? `, ${g.iceShieldRolls} roll${g.iceShieldRolls === 1 ? "" : "s"} of ice and water shield at the eaves (${g.iceShieldCourses} course${g.iceShieldCourses === 1 ? "" : "s"}, ${g.iceShieldLaid.toFixed(0)} sq ft laid)` : ""}`);
  for (const n of l.notes) out.push(`  - ${n}`);
  return out;
}
