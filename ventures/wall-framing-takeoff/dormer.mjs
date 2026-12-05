// @ts-check
// Gable dormer framing quantities, closed-form from a few typed dimensions.
//
// Geometry (inches; x runs from the dormer's front wall back up the main roof,
// y is sideways from the dormer's centre line):
//  - the dormer eave is level at `eaveHeight` above the front wall's bottom plate;
//    the cheek walls stand on the main roof, so a cheek stud at x is
//    eaveHeight - (mainPitch/12) x long before plates, and the cheek ends where
//    that reaches zero, at xe = eaveHeight x 12 / mainPitch;
//  - the dormer ridge is level, rise = (width/2) x pitch/12 above the eave, and
//    meets the main roof at xr = (eaveHeight + rise) x 12 / mainPitch;
//  - each valley runs from the eave corner (width/2, xe) to the ridge's end
//    (0, xr): length sqrt((width/2)^2 + (xr-xe)^2 + rise^2);
//  - commons stand while the eave is clear (x <= xe); after that each station is
//    a jack to the valley, with plan run width/2 x (xr-x)/(xr-xe).
// Plates: one bottom, two top (4.5 in off every stud). Not counted: roof
// overhangs, the flashing, the hole cut in the main roof and the framing around
// it unless `roofOpening` is set (see below) and sheathing waste.
// `roofOpening` frames the hole in the main roof under the dormer: two doubled
// headers (upslope and downslope) the dormer's width long, two doubled trimmer
// rafters at the cheek lines, each trimmer the opening's slope length plus two
// header thicknesses, and a count of the main rafters it interrupts. The opening
// is `depth` in plan back from the front wall (default: the cheek run to the
// eave, xe); the sizes and the load path are the engineer's. Hand-arithmetic checks in dormer.test.mjs; no real dormer plan checked.

import { textNumberErrors } from "./numfields.mjs";
import { stepFlashing } from "./stepflash.mjs";
/** @typedef {{ width: number, eaveHeight: number, pitch: number, mainPitch: number, spacing?: number, shingleExposure?: number, studSize?: string, rafterSize?: string, valleySize?: string, ridgeSize?: string, headerSize?: string, window?: { width: number, height?: number, sill?: number }, roofOpening?: boolean | { depth?: number, mainSpacing?: number, headerSize?: string, trimmerSize?: string } }} Dormer */

const PLATES = 4.5;
const r16 = (/** @type {number} */ n) => Math.round(n * 16) / 16;
const slope = (/** @type {number} */ p) => Math.sqrt(1 + (p / 12) ** 2);
// past this the dormer reaches further up the main roof than a typed roof-opening depth may (20 ft):
// the engine does not know the main roof's run, so it says so instead of refusing
const DEEP = 240;
const deepNote = (/** @type {number} */ x, /** @type {string} */ what) => `The ${what} meets the main roof ${Math.round(x / 12 * 10) / 10} ft back from the front wall, deeper than 20 ft: check the main roof's run (eave to ridge, in plan) is at least that long, or it runs past the ridge.${what === "shed roof" ? " A shed pitch closer to the main roof's pushes it further back." : ""}`;

/** The main roof's shingle exposure, for the cheeks' step flashing. @param {any} d */
const exposureErrors = (d) => d.shingleExposure != null && !(typeof d.shingleExposure === "number" && d.shingleExposure >= 3 && d.shingleExposure <= 10) ? ["Shingle exposure must be between 3 and 10 in."] : [];

/** Step flashing up both cheek walls, each `plan` in long in plan on the main roof.
 *  @param {number} plan @param {number} mainPitch @param {number} [exposure] */
function cheekFlashing(plan, mainPitch, exposure = 5.625) {
  const one = stepFlashing({ plan, pitch: mainPitch, exposure });
  return { exposure, cheekSlopeLength: r16(one.slope), stepPieces: 2 * one.pieces };
}
const flashNote = (/** @type {{ exposure: number, stepPieces: number }} */ f) => `Step flashing: ${f.stepPieces} pieces up the two cheeks, one per main-roof course at a ${f.exposure} in exposure (shingleExposure), the larger count for wherever the courses fall; apron flashing at the front wall and counterflashing are not counted.`;

/** @param {Dormer} d */
export function validateDormer(d) {
  const e = [];
  if (d == null || typeof d !== "object" || Array.isArray(d)) return ["A dormer is an object with width, eave height and pitch."];
  e.push(...textNumberErrors(d, ['eaveHeight', 'mainPitch', 'pitch', 'shingleExposure', 'spacing', 'width']));
  if (e.length) return e;
  if (!(d.width >= 36 && d.width <= 180)) e.push("Dormer width must be between 3 and 15 ft.");
  if (!(d.eaveHeight >= 24 && d.eaveHeight <= 96)) e.push("Dormer eave height (front wall, bottom plate to eave) must be between 2 and 8 ft.");
  if (!(d.pitch >= 3 && d.pitch <= 16)) e.push("Dormer pitch must be between 3 and 16 in 12.");
  if (!(d.mainPitch >= 3 && d.mainPitch <= 16)) e.push("Main roof pitch must be between 3 and 16 in 12.");
  if (d.spacing != null && ![12, 16, 19.2, 24].includes(d.spacing)) e.push("Spacing must be 12, 16, 19.2 or 24 in.");
  e.push(...exposureErrors(d));
  const ro = d.roofOpening && typeof d.roofOpening === "object" ? d.roofOpening : null;
  if (ro) {
    if (ro.depth != null && !(ro.depth >= 12 && ro.depth <= 240)) e.push("Roof opening depth must be between 1 and 20 ft.");
    if (ro.mainSpacing != null && ![12, 16, 19.2, 24].includes(ro.mainSpacing)) e.push("Main rafter spacing must be 12, 16, 19.2 or 24 in.");
  }
  if (d.window) {
    const w = d.window;
    if (!(w.width >= 12 && w.width <= d.width - 12)) e.push("Window width must be at least 1 ft and leave 1 ft of wall.");
    if (w.sill != null && !(w.sill >= 0)) e.push("Window sill height cannot be negative.");
    if (!(( w.height ?? 36) >= 12 && (w.height ?? 36) + (w.sill ?? 30) <= d.eaveHeight - PLATES - 3)) e.push("Window height plus sill must fit under the header in the front wall.");
  }
  return e;
}

/** @param {Dormer} d */
export function layoutDormer(d) {
  const errors = validateDormer(d);
  if (errors.length) return { ok: false, errors };
  const s = d.spacing ?? 16, hw = d.width / 2, H = d.eaveHeight, k = slope(d.pitch);
  const rise = hw * d.pitch / 12;
  const xe = H * 12 / d.mainPitch, xr = (H + rise) * 12 / d.mainPitch;
  const stud = d.studSize ?? "2x4", raf = d.rafterSize ?? "2x6", val = d.valleySize ?? "2x8", ridge = d.ridgeSize ?? "2x8", hdr = d.headerSize ?? "2x6";
  /** @type {{ part: string, size: string, length: number, count: number }[]} */
  const parts = [];
  const add = (/** @type {string} */ part, /** @type {string} */ size, /** @type {number} */ length, count = 1) => { if (count > 0 && r16(length) > 0) parts.push({ part, size, length: r16(length), count }); };
  const notes = [];

  // front wall: studs on spacing from one corner, plus the far corner stud
  const frontLen = H - PLATES;
  let frontX = []; for (let x = 0; x < d.width - 1e-9; x += s) frontX.push(x); frontX.push(d.width);
  if (d.window) {
    const w = d.window, left = (d.width - w.width) / 2, right = left + w.width, sill = w.sill ?? 30, wh = w.height ?? 36;
    const inside = frontX.filter((x) => x > left - 1.5 && x < right + 1.5 && x !== 0 && x !== d.width);
    frontX = frontX.filter((x) => !inside.includes(x));
    add("front stud", stud, frontLen, frontX.length);
    add("king stud", stud, frontLen, 2);
    const top = sill + wh;
    add("jack stud", stud, top, 2);
    add("window header (2 plies)", hdr, w.width + 3, 2);
    add("window sill", stud, w.width, 1);
    const cripples = Math.max(1, Math.floor(w.width / s));
    add("cripple under sill", stud, sill - 1.5, cripples);
    add("cripple over header", stud, frontLen - top - 3, cripples);
    notes.push(`Window ${w.width} x ${wh} in on a ${sill} in sill: ${inside.length} layout stud(s) replaced by 2 kings, 2 jacks, a 2-ply ${hdr} header, a sill and ${cripples} cripples each above and below.`);
  } else add("front stud", stud, frontLen, frontX.length);
  add("front bottom plate", stud, d.width, 1);
  add("front top plate", stud, d.width, 2);

  // front gable triangle studs
  let gableStuds = 0;
  for (let u = s; u < d.width - 1e-9; u += s) {
    const h = Math.min(u, d.width - u) * d.pitch / 12 - 1.5;
    if (h >= 3) { add("gable stud", stud, h); gableStuds++; }
  }

  // cheek walls (two): level top, bottom on the main roof, so stud length falls with x
  let cheekStuds = 0;
  for (let x = s; x < xe - 1e-9; x += s) {
    const len = H - (d.mainPitch / 12) * x - PLATES;
    if (len >= 3) { add("cheek stud", stud, len, 2); cheekStuds += 2; }
  }
  add("cheek top plate", stud, xe, 4);
  add("cheek bottom plate (cut to the main slope)", stud, xe * slope(d.mainPitch), 2);

  // roof
  const valleyLen = Math.sqrt(hw * hw + (xr - xe) ** 2 + rise * rise);
  add("ridge", ridge, xr);
  add("valley rafter", val, valleyLen, 2);
  let commons = 0, jacks = 0;
  const common = hw * k;
  for (let x = 0; x <= xr + 1e-9; x += s) {
    if (x <= xe + 1e-9) { add("common rafter", raf, common, 2); commons += 2; }
    else { const run = hw * (xr - x) / (xr - xe); if (run * k >= 3) { add("valley jack", raf, run * k, 2); jacks += 2; } }
  }
  const roofSqFt = 2 * (hw * xe + hw * (xr - xe) / 2) / 144 * k;
  const wallSqFt = (d.width * H + hw * rise + xe * H) / 144; // front wall + gable triangle + two cheeks (each H x xe / 2)
  let opening = null;
  if (d.roofOpening) {
    const o = typeof d.roofOpening === "object" ? d.roofOpening : {};
    const depth = o.depth ?? xe, m = o.mainSpacing ?? 16;
    const oh = o.headerSize ?? "2x8", ot = o.trimmerSize ?? oh;
    const slopeLen = depth * slope(d.mainPitch);
    const cut = Math.max(0, Math.ceil(d.width / m - 1e-9) - 1);
    add("roof opening header (2 plies, up- and downslope)", oh, d.width, 4);
    add("roof opening trimmer (doubled)", ot, slopeLen + 3, 4);
    opening = { depth: r16(depth), slopeLength: r16(slopeLen), cutMainRafters: cut, area: Math.round(d.width * depth / 144 * 10) / 10 };
    notes.push(`Roof opening ${r16(d.width)} x ${r16(depth)} in in plan: ${cut} main rafter(s) at ${m} in are cut and framed to the two headers (their stubs below the lower header are not listed); sizes are typed, the header and trimmer load check is the engineer's.`);
  } else notes.push("Roof overhangs, apron flashing, the opening in the main roof (headers and trimmers) and sheathing waste are not counted.");
  if (xr > DEEP) notes.push(deepNote(xr, "dormer ridge"));
  if (opening) notes.push("Roof overhangs, apron flashing and sheathing waste are not counted.");
  const flashing = cheekFlashing(xe, d.mainPitch, d.shingleExposure);
  notes.push(flashNote(flashing));
  const pooled = /** @type {typeof parts} */ ([]);
  for (const p of parts) { const f = pooled.find((q) => q.part === p.part && q.size === p.size && q.length === p.length); if (f) f.count += p.count; else pooled.push({ ...p }); }
  return {
    ok: true, errors: [], parts: pooled, spacing: s,
    geometry: { rise: r16(rise), cheekRunToEave: r16(xe), ridgeLength: r16(xr), valleyLength: r16(valleyLen), commonLength: r16(common) },
    ...(opening ? { opening } : {}),
    counts: { commons, jacks, cheekStuds, gableStuds },
    areas: { roofSqFt: Math.round(roofSqFt * 10) / 10, wallSqFt: Math.round(wallSqFt * 10) / 10 },
    flashing,
    notes,
  };
}

/** @param {any} r */
export function dormerText(r) {
  const g = r.geometry, l = [];
  if (r.shape === "shed") l.push(`  shed dormer: rafters ${g.rafterLength} in, roof meets the main roof ${g.cheekRunToRoof} in back from the front wall, rise ${g.rise} in`);
  else l.push(`  ridge ${g.ridgeLength} in long, rise ${g.rise} in, valleys ${g.valleyLength} in, commons ${g.commonLength} in; cheeks meet the main roof ${g.cheekRunToEave} in back from the front wall`);
  if (r.opening) l.push(`  main-roof opening ${r.opening.depth} in deep in plan (${r.opening.slopeLength} in along the slope), ${r.opening.area} sq ft, cuts ${r.opening.cutMainRafters} main rafter(s)`);
  l.push(`  roof ${r.areas.roofSqFt} sq ft, walls to sheathe ${r.areas.wallSqFt} sq ft`);
  if (r.flashing) l.push(`  step flashing ${r.flashing.stepPieces} pieces (two cheeks, each ${r.flashing.cheekSlopeLength} in along the main roof)`);
  for (const p of r.parts) l.push(`  ${String(p.count).padStart(3)} x ${p.size.padEnd(5)} ${String(p.length).padStart(8)} in  ${p.part}`);
  for (const n of r.notes) l.push(`  ${n}`);
  return l;
}

/** Shed dormer: one plane at `pitch` that must be flatter than `mainPitch`.
 *  The front wall is `eaveHeight` tall; the shed roof rises pitch/12 per inch back
 *  while the main roof rises mainPitch/12, so the two planes meet at
 *  xr = eaveHeight x 12 / (mainPitch - pitch). Cheek studs fall by (mainPitch-pitch)/12
 *  per inch and run out at xr. Rafters run the full xr at the shed slope; a ledger
 *  at their top bears on the main roof framing (opening, headers and loads are the
 *  engineer's). Not counted: overhangs and flashing; the opening in the main roof only when `roofOpening` is set; a front window when `window` is set.
 *  @param {{ width: number, eaveHeight: number, pitch: number, mainPitch: number, spacing?: number, shingleExposure?: number, studSize?: string, rafterSize?: string, ledgerSize?: string, headerSize?: string, roofOpening?: boolean | { depth?: number, mainSpacing?: number, headerSize?: string, trimmerSize?: string }, window?: { width: number, height?: number, sill?: number } }} d */
export function layoutShedDormer(d) {
  if (d == null || typeof d !== "object" || Array.isArray(d)) return { ok: false, errors: ["Dormer settings are an object."] };
  const e = [];
  if (!(d.width >= 36 && d.width <= 240)) e.push("Dormer width must be between 3 and 20 ft.");
  if (!(d.eaveHeight >= 24 && d.eaveHeight <= 96)) e.push("Dormer eave height must be between 2 and 8 ft.");
  if (!(d.pitch >= 1 && d.pitch <= 12)) e.push("Shed pitch must be between 1 and 12 in 12.");
  if (!(d.mainPitch >= 3 && d.mainPitch <= 16)) e.push("Main roof pitch must be between 3 and 16 in 12.");
  if (d.window) {
    const w = d.window;
    if (!(w.width >= 12 && w.width <= d.width - 12)) e.push("Window width must be at least 1 ft and leave 1 ft of wall.");
    if (w.sill != null && !(w.sill >= 0)) e.push("Window sill height cannot be negative.");
    if (!((w.height ?? 36) >= 12 && (w.height ?? 36) + (w.sill ?? 30) <= d.eaveHeight - PLATES - 3)) e.push("Window height plus sill must fit under the header in the front wall.");
  }
  if (d.roofOpening && typeof d.roofOpening === "object") {
    const ro = d.roofOpening;
    if (ro.depth != null && !(ro.depth >= 12 && ro.depth <= 240)) e.push("Roof opening depth must be between 1 and 20 ft.");
    if (ro.mainSpacing != null && ![12, 16, 19.2, 24].includes(ro.mainSpacing)) e.push("Main rafter spacing must be 12, 16, 19.2 or 24 in.");
  }
  if (d.pitch >= d.mainPitch) e.push("A shed dormer's pitch must be flatter than the main roof's, or its roof never meets the main roof.");
  if (d.spacing != null && ![12, 16, 19.2, 24].includes(d.spacing)) e.push("Spacing must be 12, 16, 19.2 or 24 in.");
  e.push(...exposureErrors(d));
  if (e.length) return { ok: false, errors: e };
  const s = d.spacing ?? 16, H = d.eaveHeight, W = d.width, dp = d.mainPitch - d.pitch;
  const stud = d.studSize ?? "2x4", raf = d.rafterSize ?? "2x8", led = d.ledgerSize ?? "2x8";
  const xr = H * 12 / dp, rafLen = xr * slope(d.pitch);
  /** @type {{ part: string, size: string, length: number, count: number }[]} */
  const parts = [];
  const add = (/** @type {string} */ part, /** @type {string} */ size, /** @type {number} */ length, count = 1) => { if (count > 0 && r16(length) > 0) parts.push({ part, size, length: r16(length), count }); };
  let frontXs = []; for (let x = 0; x < W - 1e-9; x += s) frontXs.push(x); frontXs.push(W);
  const frontX = frontXs.length;
  // the opening's exclusion is said only when no opening is framed (below); the note used to say so either way
  const notes = [d.roofOpening ? "Shed dormer: overhangs and apron flashing are not counted; sizes are typed and the load path is the engineer's." : "Shed dormer: overhangs, apron flashing, the opening in the main roof and its headers are not counted; sizes are typed and the load path is the engineer's."];
  const flashing = cheekFlashing(xr, d.mainPitch, d.shingleExposure);
  notes.push(flashNote(flashing));
  if (xr > DEEP) notes.push(deepNote(xr, "shed roof"));
  const frontLen = H - PLATES;
  if (d.window) {
    const w = d.window, hdr = d.headerSize ?? "2x6", left = (W - w.width) / 2, right = left + w.width, sill = w.sill ?? 30, wh = w.height ?? 36;
    const inside = frontXs.filter((x) => x > left - 1.5 && x < right + 1.5 && x !== 0 && x !== W);
    add("front stud", stud, frontLen, frontXs.length - inside.length);
    add("king stud", stud, frontLen, 2);
    const top = sill + wh;
    add("jack stud", stud, top, 2);
    add("window header (2 plies)", hdr, w.width + 3, 2);
    add("window sill", stud, w.width, 1);
    const cripples = Math.max(1, Math.floor(w.width / s));
    add("cripple under sill", stud, sill - 1.5, cripples);
    add("cripple over header", stud, frontLen - top - 3, cripples);
    notes.push(`Window ${w.width} x ${wh} in on a ${sill} in sill: ${inside.length} layout stud(s) replaced by 2 kings, 2 jacks, a 2-ply ${hdr} header, a sill and ${cripples} cripples each above and below.`);
  } else add("front stud", stud, frontLen, frontX);
  add("front bottom plate", stud, W, 1);
  add("front top plate", stud, W, 2);
  let cheekStuds = 0;
  for (let x = s; x < xr - 1e-9; x += s) {
    const len = H - (dp / 12) * x - PLATES;
    if (len >= 3) { add("cheek stud", stud, len, 2); cheekStuds += 2; }
  }
  add("cheek top plate (cut to the shed slope)", stud, xr * slope(d.pitch), 4);
  add("cheek bottom plate (cut to the main slope)", stud, xr * slope(d.mainPitch), 2);
  const rafters = frontX;
  add("shed rafter", raf, rafLen, rafters);
  add("rafter ledger", led, W, 1);
  let opening = null;
  if (d.roofOpening) {
    const o = typeof d.roofOpening === "object" ? d.roofOpening : {};
    const depth = o.depth ?? xr, m = o.mainSpacing ?? 16, oh = o.headerSize ?? "2x8", ot = o.trimmerSize ?? oh;
    const slopeLen = depth * slope(d.mainPitch), cut = Math.max(0, Math.ceil(W / m - 1e-9) - 1);
    add("roof opening header (2 plies, up- and downslope)", oh, W, 4);
    add("roof opening trimmer (doubled)", ot, slopeLen + 3, 4);
    opening = { depth: r16(depth), slopeLength: r16(slopeLen), cutMainRafters: cut, area: Math.round(W * depth / 144 * 10) / 10 };
    notes.push(`Roof opening ${r16(W)} x ${r16(depth)} in in plan: ${cut} main rafter(s) at ${m} in are cut and framed to the two headers (stubs below the lower header not listed); sizes are typed, the load check is the engineer's.`);
  }
  const pooled = /** @type {typeof parts} */ ([]);
  for (const p of parts) { const f = pooled.find((q) => q.part === p.part && q.size === p.size && q.length === p.length); if (f) f.count += p.count; else pooled.push({ ...p }); }
  return {
    ok: true, errors: [], parts: pooled, spacing: s, shape: "shed",
    geometry: { cheekRunToRoof: r16(xr), rafterLength: r16(rafLen), rise: r16(xr * d.pitch / 12) },
    counts: { rafters, cheekStuds },
    ...(opening ? { opening } : {}),
    areas: { roofSqFt: Math.round(W * xr / 144 * slope(d.pitch) * 10) / 10, wallSqFt: Math.round((W * H + H * xr) / 144 * 10) / 10 },
    flashing,
    notes,
  };
}
