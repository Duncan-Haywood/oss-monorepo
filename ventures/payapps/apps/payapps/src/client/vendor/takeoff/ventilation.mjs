// @ts-check
// Attic ventilation: the net free vent area the code asks for, and the ridge
// vent and soffit vents that supply it, from the roof the plan already has.
//
// The rule is IRC R806.2 (and the IBC's matching text): net free ventilating
// area of at least 1/150 of the attic floor area, or 1/300 where a Class I or II
// vapor retarder is on the warm side of the ceiling or where at least 40% and
// no more than 50% of the area is in the upper part of the attic (a ridge vent),
// the rest low in the eaves. The ratio is set by `ratio` (150 or 300); which
// one applies to a house is the builder's and the inspector's call, not this
// file's, but a short ridge that leaves less than 40% high at 1/300 gets a note.
// Net free area (NFA) per foot of ridge vent and per soffit vent unit
// is read off the product's label, so both are typed; the defaults below are
// placeholders in the usual range, not any maker's figure.
//
// Attic floor area = roof width x length (the building footprint) unless
// `atticSqFt` is typed. Ridge vent runs the ridge less `ridgeEndGap` at each
// end (default 12 in; hip roofs vent along the short ridge only). Soffit units
// are `soffitUnitWidth` wide (default 16 in) and must fit along the eave.
// An outline-only roof (roofoutline.mjs `outlineRoof`, passed in place of the framed roof, 2026-11-26) is
// all-hip: the attic floor is the outline's footprint inside the walls, the ridge vent runs each of its
// ridges less the end gap at both ends, and the soffit runs its whole eave line. A rectangle gives the
// same figures as the framed hip roof on it. Baffles need a rafter spacing, so they are counted only when
// the roof object carries one (`spacing`).
// Box (static) vents, opt-in (`boxVents: true`, 2026-12-03): the high share goes to box vents near the
// ridge in place of a ridge vent, `boxVentNfa` sq in each off the label (default 50, a placeholder),
// rounded up to whole vents; they do not depend on the ridge's length, so a hip roof takes as many
// as a gable roof on the same footprint. A ridge vent and box vents are not mixed here.
// Not counted: gable-end vents, power vents, baffles (one per rafter or truss bay along the eaves is listed as a count only), screens' loss (the label NFA already has it),
// and any cathedral or unvented (spray foam) assembly, which this does not model.

import { textNumberErrors } from "./numfields.mjs";
/** @typedef {{ ratio?: 150 | 300, atticSqFt?: number, ridgeVent?: boolean, upperShare?: number, ridgeNfaPerFt?: number, ridgeEndGap?: number, soffitUnitNfa?: number, soffitUnitWidth?: number, soffitFill?: number, ridgePiece?: number, ridgeNailSpacing?: number, ridgeNailBox?: number, ridgePrice?: number, soffitPrice?: number, boxVents?: boolean, boxVentNfa?: number, boxPrice?: number }} Ventilation */

/** @param {Ventilation} v */
export function validateVentilation(v) {
  const e = [];
  if (v == null || typeof v !== "object" || Array.isArray(v)) return ["Ventilation settings are an object."];
  e.push(...textNumberErrors(v, ['atticSqFt', 'boxPrice', 'boxVentNfa', 'ridgeEndGap', 'ridgeNfaPerFt', 'ridgeNailBox', 'ridgeNailSpacing', 'ridgePiece', 'ridgePrice', 'soffitFill', 'soffitPrice', 'soffitUnitNfa', 'soffitUnitWidth', 'upperShare']));
  if (e.length) return e;
  if (v.ratio != null && v.ratio !== 150 && v.ratio !== 300) e.push("Ventilation ratio must be 150 or 300 (1 sq ft of net free area per that many sq ft of attic).");
  if (v.atticSqFt != null && !(v.atticSqFt > 0 && v.atticSqFt <= 20000)) e.push("Attic floor area must be between 0 and 20,000 sq ft.");
  if (v.upperShare != null && !(v.upperShare >= 0 && v.upperShare <= 1)) e.push("Upper share of the vent area must be between 0 and 1.");
  if (v.ridgeNfaPerFt != null && !(v.ridgeNfaPerFt > 0 && v.ridgeNfaPerFt <= 60)) e.push("Ridge vent net free area must be between 0 and 60 sq in per foot.");
  if (v.soffitUnitNfa != null && !(v.soffitUnitNfa > 0 && v.soffitUnitNfa <= 200)) e.push("Soffit vent net free area must be between 0 and 200 sq in per unit.");
  if (v.soffitUnitWidth != null && !(v.soffitUnitWidth >= 4 && v.soffitUnitWidth <= 96)) e.push("Soffit vent unit width must be between 4 and 96 inches.");
  if (v.ridgeEndGap != null && !(v.ridgeEndGap >= 0 && v.ridgeEndGap <= 120)) e.push("Ridge vent end gap must be between 0 and 120 inches.");
  if (v.soffitFill != null && !(v.soffitFill > 0 && v.soffitFill <= 1)) e.push("Soffit fill (share of the eave length that can take vents) must be above 0 and at most 1.");
  if (v.ridgePiece != null && !(v.ridgePiece >= 12 && v.ridgePiece <= 240)) e.push("Ridge vent piece length must be between 1 and 20 ft.");
  if (v.ridgeNailSpacing != null && !(v.ridgeNailSpacing >= 2 && v.ridgeNailSpacing <= 48)) e.push("Ridge vent nail spacing must be between 2 and 48 inches on centre.");
  if (v.ridgeNailBox != null && !(Number.isInteger(+v.ridgeNailBox) && v.ridgeNailBox >= 1 && v.ridgeNailBox <= 100000)) e.push("Ridge vent nail box must hold a whole number of nails, between 1 and 100,000.");
  if (v.ridgeVent != null && typeof v.ridgeVent !== "boolean") e.push("ridgeVent must be true or false.");
  if (v.boxVents != null && typeof v.boxVents !== "boolean") e.push("boxVents must be true or false.");
  if (v.boxVents === true && v.ridgeVent === true) e.push("Choose a ridge vent or box vents for the high vents, not both (set ridgeVent false or leave it out with boxVents).");
  if (v.boxVentNfa != null && !(v.boxVentNfa > 0 && v.boxVentNfa <= 400)) e.push("Box vent net free area must be between 0 and 400 sq in per vent.");
  return e;
}

/**
 * @param {Ventilation} v
 * @param {any} roof the layoutRoof result, or an `outlineRoof` result (all-hip, `eaveLine` set; `spacing` optional)
 */
export function layoutVentilation(v, roof) {
  const errors = validateVentilation(v);
  if (errors.length) return { ok: false, errors };
  if (!roof || !roof.ok) return { ok: false, errors: ["Ventilation needs a roof in the plan (`roof`, or --roof)."] };
  const ratio = v.ratio ?? 150;
  const outline = Array.isArray(roof.eaveLine);
  const hip = outline || roof.shape === "hip";
  const atticSqFt = v.atticSqFt ?? (outline ? roof.footprintSqFt : (roof.width * roof.length) / 144);
  const requiredSqIn = (atticSqFt / ratio) * 144;
  const rn = outline ? { eaveFeet: roof.eaveFeet } : roof.roofing || {};
  const gap = v.ridgeEndGap ?? 12;
  /** @type {string[]} */ const notes = [];
  let ridgeVentFeet;
  if (outline) {
    // every ridge of the all-hip roof, less the end gap at both of its ends (a ridge that ends on another loses it too: conservative)
    const ridges = (roof.lines || []).filter((/** @type {any} */ l) => l.kind === "ridge").map((/** @type {any} */ l) => Math.hypot(l.x1 - l.x0, l.y1 - l.y0));
    ridgeVentFeet = ridges.reduce((t, len) => t + Math.max(0, len - 2 * gap), 0) / 12;
    if (ridges.length > 1) notes.push(`Ridge vent on the outline's all-hip roof: ${ridges.length} ridges of ${ridges.map((x) => (x / 12).toFixed(2)).join(", ")} ft, each less ${gap} in at both ends = ${ridgeVentFeet.toFixed(1)} ft that can take vent.`);
  } else {
    const ridgeRunIn = hip ? Math.max(0, roof.length - roof.width) : (rn.ridgeFeet ?? roof.length / 12) * 12;
    ridgeVentFeet = Math.max(0, ridgeRunIn - 2 * gap) / 12;
  }
  const useBox = v.boxVents === true;
  const useRidge = !useBox && v.ridgeVent !== false && ridgeVentFeet > 0;
  if (outline) notes.push(`Attic floor ${v.atticSqFt != null ? "typed" : `= the outline's footprint inside the walls, ${atticSqFt.toFixed(2)} sq ft`}; soffit vents along the whole ${roof.eaveFeet.toFixed(2)} ft eave line (an all-hip roof has no rakes).`);
  // Upper share: half by default with a ridge vent (the code's top end for the balanced 1/300 option).
  let upperShare = useRidge || useBox ? (v.upperShare ?? 0.5) : 0;
  if (ratio === 300 && (useRidge || useBox) && (upperShare < 0.4 - 1e-9 || upperShare > 0.5 + 1e-9)) notes.push(`The 1/300 balanced option puts 40% to 50% of the area high and the rest low; your upper share is ${(100 * upperShare).toFixed(0)}%.`);
  const ridgeNfa = v.ridgeNfaPerFt ?? 18;
  const upperWantedSqIn = requiredSqIn * upperShare;
  let ridgeFeetNeeded = useRidge ? upperWantedSqIn / ridgeNfa : 0;
  // A short ridge cannot supply the share asked of it: take what fits and move the rest to the eaves.
  if (useRidge && ridgeFeetNeeded > ridgeVentFeet + 1e-9) {
    notes.push(`The ridge is ${ridgeVentFeet.toFixed(1)} ft of vent at ${ridgeNfa} sq in/ft = ${(ridgeVentFeet * ridgeNfa).toFixed(0)} sq in, short of the ${upperWantedSqIn.toFixed(0)} sq in asked of it; the rest moves to the soffit.`);
    ridgeFeetNeeded = ridgeVentFeet;
  }
  const ridgeSqIn = ridgeFeetNeeded * ridgeNfa;
  // The share the ridge really supplies, which a short ridge leaves below the share asked of it.
  const upperShareAsked = upperShare;
  upperShare = useBox ? upperShare : requiredSqIn > 0 ? ridgeSqIn / requiredSqIn : 0;
  // Box vents: the high share in whole vents of the typed label area (rounded up, so they supply at least that share).
  const boxVentNfa = v.boxVentNfa ?? 50;
  const boxVents = useBox && upperWantedSqIn > 1e-9 ? Math.ceil(upperWantedSqIn / boxVentNfa - 1e-9) : 0;
  const boxSqIn = boxVents * boxVentNfa;
  if (useBox) notes.push(`Box vents: ${upperWantedSqIn.toFixed(0)} sq in high / ${boxVentNfa} sq in per vent = ${boxVents} vent${boxVents === 1 ? "" : "s"} (${boxSqIn.toFixed(0)} sq in), set high on the roof near the ridge${hip ? "; on a hip roof they do not depend on the short ridge" : ""}. Spacing and how close to the ridge are the vent maker's.`);
  if (ratio === 300 && useRidge && upperShare < 0.4 - 1e-9) notes.push(`At 1/300 the ridge supplies only ${(100 * upperShare).toFixed(0)}% of the area, below the 40% the balanced option needs: 1/300 then holds only with a Class I or II vapor retarder on the warm side of the ceiling; otherwise size at 1/150.`);
  const ridgePiece = v.ridgePiece ?? 48;
  const ridgePieces = useRidge ? Math.ceil((ridgeFeetNeeded * 12) / ridgePiece - 1e-9) : 0;
  // Ridge vent nails, opt-in: a spacing in inches on centre you type from the vent maker's instructions (never assumed), down both flanges, rounded up per flange; boxes only when a box size is typed.
  const nSp = v.ridgeNailSpacing;
  const ridgeNails = useRidge && nSp ? 2 * Math.ceil((ridgeFeetNeeded * 12) / nSp - 1e-9) : 0;
  const ridgeNailBoxes = ridgeNails && v.ridgeNailBox ? Math.ceil(ridgeNails / v.ridgeNailBox - 1e-9) : 0;
  if (ridgeNails) notes.push(`Ridge vent nails: ${ridgeFeetNeeded.toFixed(1)} ft x 2 flanges at ${nSp} in on centre = ${ridgeNails}${ridgeNailBoxes ? `, ${ridgeNailBoxes} box${ridgeNailBoxes === 1 ? "" : "es"} of ${v.ridgeNailBox}` : ""}; a typed spacing, not the maker's schedule, and the nail length is the maker's.`);
  const lowerSqIn = requiredSqIn - (useBox ? upperWantedSqIn : ridgeSqIn);
  const unitNfa = v.soffitUnitNfa ?? 56;
  const unitWidth = v.soffitUnitWidth ?? 16;
  const soffitUnits = lowerSqIn > 1e-9 ? Math.ceil(lowerSqIn / unitNfa - 1e-9) : 0;
  const eaveFeet = rn.eaveFeet ?? (2 * roof.length) / 12;
  const maxUnits = Math.floor((eaveFeet * 12 * (v.soffitFill ?? 0.5)) / unitWidth + 1e-9);
  const fits = soffitUnits <= maxUnits;
  if (!fits) notes.push(`${soffitUnits} soffit vents of ${unitWidth} in need ${(soffitUnits * unitWidth / 12).toFixed(0)} ft of eave but only ${(maxUnits * unitWidth / 12).toFixed(0)} ft (${(100 * (v.soffitFill ?? 0.5)).toFixed(0)}% of ${eaveFeet.toFixed(0)} ft) can take vents: use a higher-NFA unit, a continuous soffit strip, or add gable vents.`);
  if (useBox && boxSqIn > soffitUnits * unitNfa + 1e-9) notes.push(`The box vents give ${boxSqIn.toFixed(0)} sq in high against ${(soffitUnits * unitNfa).toFixed(0)} sq in of soffit vents low: more exhaust than intake; check the balance the vent maker asks for.`);
  if (!useRidge && !useBox) notes.push("No ridge vent: all the area is low, which moves air only where wind drives it; the code's balanced option (1/300) needs high vents too.");
  // One baffle per rafter bay at the eaves keeps insulation off the vents.
  const baffles = roof.spacing ? Math.ceil((eaveFeet * 12) / roof.spacing - 1e-9) : 0;
  if (outline && !roof.spacing) notes.push("Baffles not counted: the outline roof has no rafter spacing (type the roof's `spacing`).");
  const money = (/** @type {number | undefined} */ p, /** @type {number} */ n) => (p != null ? p * n : 0);
  const priced = v.ridgePrice != null || v.soffitPrice != null || v.boxPrice != null;
  notes.push("Ratio, upper share, label NFA and unit sizes are your inputs; the 1/150 or 1/300 choice is for you and the inspector. Gable vents, power vents and cathedral or spray-foam assemblies are not counted.");
  return {
    ok: true, shape: hip ? "hip" : "gable", ratio, atticSqFt, requiredSqIn, upperShare, upperShareAsked,
    highVent: useBox ? "box" : useRidge ? "ridge" : "none", boxVents, boxVentNfa, boxSqIn, boxPrice: v.boxPrice ?? null,
    ridgeVentFeet, ridgeFeetUsed: ridgeFeetNeeded, ridgeNfaPerFt: ridgeNfa, ridgeSqIn, ridgePieces, ridgePiece, ridgeNails, ridgeNailBoxes,
    lowerSqIn, soffitUnits, soffitUnitNfa: unitNfa, soffitUnitWidth: unitWidth, maxSoffitUnits: maxUnits, soffitFits: fits,
    providedSqIn: ridgeSqIn + boxSqIn + soffitUnits * unitNfa, baffles,
    cost: priced ? money(v.ridgePrice, ridgePieces) + money(v.soffitPrice, soffitUnits) + money(v.boxPrice, boxVents) : null,
    ridgePrice: v.ridgePrice ?? null, soffitPrice: v.soffitPrice ?? null, notes,
  };
}

/** @param {any} s */
export function ventilationText(s) {
  const l = [];
  const m = (/** @type {number} */ q, /** @type {number | null} */ p) => (p != null ? `, ${(q * p).toFixed(2)} at ${p} each` : "");
  l.push(`  Required: ${s.atticSqFt.toFixed(0)} sq ft of attic / ${s.ratio} = ${s.requiredSqIn.toFixed(0)} sq in net free area (${(s.requiredSqIn / 144).toFixed(2)} sq ft), ${(100 * s.upperShare).toFixed(0)}% high.`);
  if (s.highVent === "box") l.push(`  Box vents: ${s.boxVents} at ${s.boxVentNfa} sq in = ${s.boxSqIn.toFixed(0)} sq in high${m(s.boxVents, s.boxPrice)}`);
  else l.push(`  Ridge vent: ${s.ridgeFeetUsed.toFixed(1)} ft of the ${s.ridgeVentFeet.toFixed(1)} ft available at ${s.ridgeNfaPerFt} sq in/ft = ${s.ridgeSqIn.toFixed(0)} sq in -> ${s.ridgePieces} piece(s) of ${s.ridgePiece / 12} ft${m(s.ridgePieces, s.ridgePrice)}`);
  l.push(`  Soffit vents: ${s.lowerSqIn.toFixed(0)} sq in low / ${s.soffitUnitNfa} sq in per ${s.soffitUnitWidth} in unit -> ${s.soffitUnits} unit(s) (room for ${s.maxSoffitUnits})${m(s.soffitUnits, s.soffitPrice)}`);
  l.push(`  Provided: ${s.providedSqIn.toFixed(0)} sq in against ${s.requiredSqIn.toFixed(0)} required.`);
  for (const n of s.notes) l.push("  " + n);
  return l;
}
