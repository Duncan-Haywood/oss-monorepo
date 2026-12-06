// @ts-check
// Floor framing: joist layout, rim boards, blocking and the subfloor sheets.
//
// A floor is a rectangle `width` (along the rim, x) by `depth` (along the
// joists, y). Joists run the depth between two rim boards; the first and last
// joist sit at the floor's edges and the others are centred on multiples of
// the spacing, so a 4 ft sheet edge lands on a joist centre at 16 or 24 o.c.
// An optional `beam` (distance from the front edge to the beam's centre) cuts
// each joist into two pieces that butt over it, so a 28 ft floor can be built
// from 16 ft boards. Subfloor sheets run across the joists, courses stagger
// by starting alternate courses on a different joist, and every end joint
// lands on a joist centre. Lumber goes out as cut rows that `takeoff(plan,
// floorCuts(...))` pools with the walls; sheets are their own order.
import { sheetSettingErrors, textNumberErrors } from "./numfields.mjs";
import { THICK, EPS, DEPTH, optimizeStock, formatLength, formatInches } from "./engine.mjs";

const DOUBLE = 2 * THICK;
export const SHEET = { width: 48, length: 96 };

/** @typedef {{ id?: string, width: number, depth: number, joist?: string, spacing?: number, rim?: boolean, beam?: number, cantilever?: number, headerCheck?: { liveLoad: number, deadLoad: number, Fb: number, Fv: number, E: number, deflLimit?: number, hangerCapacity?: number, bearingCapacity?: number, stairReaction?: number, stairReactionLive?: number, stairSide?: "front"|"back", tieForce?: number, tieCapacity?: number, cantDeflLimit?: number }, blockingRows?: number, subfloorFasteners?: boolean, fastenerSpacing?: number, fastenerEdgeSpacing?: number, fastenerFieldSpacing?: number, fastenerBoxCount?: number, fastenerWaste?: number, fastenerPrice?: number, adhesive?: boolean, adhesiveTubeOz?: number, adhesiveBead?: number, adhesiveWaste?: number, adhesivePrice?: number, joistEndNails?: number, blockEndNails?: number, rimNailSpacing?: number, joistNailBoxCount?: number, joistNailPrice?: number, hangerNails?: { single?: number, double?: number }, doubleUnder?: number[], openings?: { x: number, y: number, width: number, depth: number }[], penetrations?: { type: "hole"|"notch", at: number, size: number, length?: number, fromEdge?: number, end?: boolean }[], limits?: { hole?: number, holeEdge?: number, notch?: number, endNotch?: number, notchLength?: number }, sheet?: { length?: number, width?: number, price?: number, kerf?: number } }} Floor */

export function sampleFloor() {
  return { id: "Main floor", width: 480, depth: 336, joist: "2x10", spacing: 16, rim: true, beam: 168, blockingRows: 0 };
}

/** @param {Floor} f @param {{stock: {size: string, length: number}[]}} plan */
export function validateFloor(f, plan) {
  const errors = [];
  if (f == null || typeof f !== "object" || Array.isArray(f)) return ["Floor settings are an object."];
  if (plan == null || typeof plan !== "object" || !Array.isArray(plan.stock) || plan.stock.some((s) => s == null || typeof s !== "object")) return ["The plan needs a stock list (size and length of each board) to size the floor."];
  if (f.openings != null && (!Array.isArray(f.openings) || f.openings.some((o) => o == null || typeof o !== "object"))) return ["Floor openings are a list of objects (x, y, width, depth)."];
  for (const k of ["width", "depth", "beam"]) if (f[k] != null && typeof f[k] !== "number") errors.push(`Floor ${k} must be a number of inches.`);
  if (!(f.width >= 24 && f.width <= 1200)) errors.push("Floor width must be between 2 ft and 100 ft.");
  if (!(f.depth >= 24 && f.depth <= 1200)) errors.push("Floor depth (the joist direction) must be between 2 ft and 100 ft.");
  if (!Object.hasOwn(DEPTH, f.joist)) errors.push(f.joist == null ? "Floor joist size is missing (for example \"2x10\")." : `Unknown joist size ${f.joist}.`);
  if (!(typeof f.spacing === "number" && f.spacing >= 4 && f.spacing <= 48)) errors.push("Joist spacing must be a number between 4 and 48 inches.");
  errors.push(...sheetSettingErrors(f.sheet, "Floor"));
  errors.push(...textNumberErrors(f, ["fastenerPrice", "adhesivePrice", "joistNailPrice"]));
  if (f.blockingRows != null && !(Number.isInteger(f.blockingRows) && f.blockingRows >= 0 && f.blockingRows <= 20)) errors.push("blockingRows must be a whole number from 0 to 20.");
  if (f.subfloorFasteners != null && typeof f.subfloorFasteners !== "boolean") errors.push("Subfloor fasteners must be true or false.");
  if (f.fastenerSpacing != null && !(f.fastenerSpacing >= 4 && f.fastenerSpacing <= 16)) errors.push("Fastener spacing must be between 4 and 16 inches.");
  for (const k of ["fastenerEdgeSpacing", "fastenerFieldSpacing"]) if (f[k] != null && !(f[k] >= 3 && f[k] <= 24)) errors.push(`${k === "fastenerEdgeSpacing" ? "Edge" : "Field"} fastener spacing must be between 3 and 24 inches.`);
  if (f.fastenerBoxCount != null && !(Number.isInteger(f.fastenerBoxCount) && f.fastenerBoxCount >= 50 && f.fastenerBoxCount <= 5000)) errors.push("Fasteners per box must be a whole number from 50 to 5000.");
  if (f.fastenerWaste != null && !(f.fastenerWaste >= 1 && f.fastenerWaste <= 2)) errors.push("Fastener waste factor must be between 1 and 2.");
  if (f.adhesive != null && typeof f.adhesive !== "boolean") errors.push("Subfloor adhesive must be true or false.");
  if (f.adhesiveTubeOz != null && !(f.adhesiveTubeOz >= 10 && f.adhesiveTubeOz <= 40)) errors.push("Adhesive tube size must be between 10 and 40 fluid oz.");
  if (f.adhesiveBead != null && !(f.adhesiveBead >= 0.125 && f.adhesiveBead <= 1)) errors.push("Adhesive bead diameter must be between 1/8 and 1 inch.");
  if (f.adhesiveWaste != null && !(f.adhesiveWaste >= 1 && f.adhesiveWaste <= 2)) errors.push("Adhesive waste factor must be between 1 and 2.");
  if (f.joistEndNails != null && !(Number.isInteger(f.joistEndNails) && f.joistEndNails >= 0 && f.joistEndNails <= 20)) errors.push("joistEndNails must be a whole number of nails per joist end from 0 to 20.");
  if (f.blockEndNails != null && !(Number.isInteger(f.blockEndNails) && f.blockEndNails >= 0 && f.blockEndNails <= 20)) errors.push("blockEndNails must be a whole number of nails per blocking piece end from 0 to 20.");
  if (f.rimNailSpacing != null && !(typeof f.rimNailSpacing === "number" && f.rimNailSpacing >= 4 && f.rimNailSpacing <= 24)) errors.push("Rim nail spacing must be between 4 and 24 inches.");
  if (f.joistNailBoxCount != null && !(Number.isInteger(f.joistNailBoxCount) && f.joistNailBoxCount >= 50 && f.joistNailBoxCount <= 5000)) errors.push("Nails per box must be a whole number from 50 to 5000.");
  if (f.hangerNails != null) for (const k of ["single", "double"]) if (f.hangerNails[k] != null && !(Number.isInteger(f.hangerNails[k]) && f.hangerNails[k] >= 0 && f.hangerNails[k] <= 100)) errors.push(`hangerNails.${k} must be a whole number of nails from 0 to 100.`);
  for (const x of f.doubleUnder || []) if (!(x > 0 && x < f.width)) errors.push(`A wall at ${x} in for doubled joists must sit inside the floor's ${f.width} in width.`);
  for (const [i, o] of (f.openings || []).entries()) {
    const n = `Opening ${i + 1}`;
    if (!(o.width >= 12 && o.depth >= 12)) errors.push(`${n} must be at least 1 ft each way.`);
    else if (!(o.x > 0 && o.x + o.width < f.width && o.y >= 12 + DOUBLE && o.y + o.depth <= f.depth - 12 - DOUBLE)) errors.push(`${n} must sit inside the floor, at least 1 ft and a header from each edge.`);
    else if (!openingTrimmers(joistCentres(f.width, f.spacing), o)) errors.push(`${n} must leave at least 2-1/4 in to each side of the floor for its trimmer joists.`);
    else if (f.beam != null && f.beam > o.y - 6 && f.beam < o.y + o.depth + 6) errors.push(`${n} runs over the beam at ${f.beam} in; move one of them.`);
  }
  // Two openings must not share a trimmer, a header zone or the joist bays between: each one's footprint is its
  // bounding joists (with the doubled trimmer outside them) by its depth plus a header at each end.
  if (!errors.length && (f.openings || []).length > 1) {
    const cs = joistCentres(f.width, f.spacing);
    const box = (/** @type {{x:number,y:number,width:number,depth:number}} */ o) => {
      const t = /** @type {{left:number,right:number}} */ (openingTrimmers(cs, o));
      return { x0: t.left - DOUBLE, x1: t.right + DOUBLE, y0: o.y - DOUBLE, y1: o.y + o.depth + DOUBLE };
    };
    const boxes = (f.openings || []).map(box);
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      if (a.x0 < b.x1 - EPS && b.x0 < a.x1 - EPS && a.y0 < b.y1 - EPS && b.y0 < a.y1 - EPS) errors.push(`Opening ${i + 1} and opening ${j + 1} are too close: they would share a trimmer joist or a header. Leave a joist bay or a header's width between them.`);
    }
  }
  if (f.headerCheck) {
    const h = f.headerCheck;
    for (const [k, lo, hi] of [["liveLoad", 1, 200], ["deadLoad", 0, 200], ["Fb", 10, 5000], ["Fv", 1, 500], ["E", 200000, 3000000]]) if (!(h[k] >= lo && h[k] <= hi) || (k === "deadLoad" && h[k] == null)) errors.push(`headerCheck.${k} must be typed, from ${lo} to ${hi} (${k === "liveLoad" || k === "deadLoad" ? "psf" : "psi"}); no default is shipped.`);
    if (h.hangerCapacity != null && !(h.hangerCapacity > 0 && h.hangerCapacity <= 20000)) errors.push("headerCheck.hangerCapacity is the hanger's allowable load in lb from the maker's table, above 0 and up to 20000.");
    if (h.bearingCapacity != null && !(h.bearingCapacity > 0 && h.bearingCapacity <= 50000)) errors.push("headerCheck.bearingCapacity is the allowable end reaction of a trimmer joist in lb (bearing on the support, from your engineer or the bearing-area table), above 0 and up to 50000.");
    if (h.tieForce != null || h.tieCapacity != null) {
      if (!(h.tieForce > 0 && h.tieForce <= 50000)) errors.push("headerCheck.tieForce is the tension in lb the engineer asks each stairwell header to be tied for, above 0 and up to 50000.");
      if (!(h.tieCapacity > 0 && h.tieCapacity <= 20000)) errors.push("headerCheck.tieCapacity is one strap or tie's allowable tension in lb from the maker's table, above 0 and up to 20000.");
    }
    if (h.cantDeflLimit != null && !(h.cantDeflLimit >= 60 && h.cantDeflLimit <= 480)) errors.push("headerCheck.cantDeflLimit is the L/ ratio on twice the overhang, from 60 to 480.");
    if (h.deflLimit != null && !(h.deflLimit >= 120 && h.deflLimit <= 960)) errors.push("headerCheck.deflLimit is the L/ ratio, from 120 to 960.");
    if (h.stairReaction != null) {
      if (!(h.stairReaction > 0 && h.stairReaction <= 20000)) errors.push("headerCheck.stairReaction is the stair's total top reaction in lb (the stair's stringerCheck.totalReaction), above 0 and up to 20000.");
      if (h.stairSide !== "front" && h.stairSide !== "back") errors.push("headerCheck.stairSide must be \"front\" or \"back\": the header the stair's top hangs from.");
      if (h.stairReactionLive != null && !(h.stairReactionLive >= 0 && h.stairReactionLive <= h.stairReaction)) errors.push("headerCheck.stairReactionLive is the live share of the stair reaction, from 0 up to stairReaction.");
    }
    if (!(f.openings || []).length && !f.cantilever) errors.push("headerCheck needs at least one opening (a stairwell) or a cantilever.");
  }
  if (f.headerCheck && typeof f.headerCheck === "object") for (const k of ["liveLoad", "deadLoad", "Fb", "Fv", "E", "hangerCapacity", "bearingCapacity", "tieForce", "tieCapacity", "cantDeflLimit", "deflLimit", "stairReaction", "stairReactionLive"]) if (f.headerCheck[k] != null && typeof f.headerCheck[k] !== "number") errors.push(`headerCheck.${k} must be a number, not text.`);
  if (f.penetrations != null) {
    if (!Array.isArray(f.penetrations) || f.penetrations.length > 200) errors.push("penetrations is a list of at most 200 holes and notches.");
    else {
      const span = f.beam != null ? Math.max(f.beam, f.depth - f.beam) : f.depth, d = DEPTH[f.joist];
      for (const [i, p] of f.penetrations.entries()) {
        const n = `Penetration ${i + 1}`;
        if (p == null || typeof p !== "object" || Array.isArray(p)) { errors.push(`${n} must be an object with type, size and at.`); continue; }
        if (p.type !== "hole" && p.type !== "notch") errors.push(`${n}: type must be "hole" or "notch".`);
        const num = (k, lo, hi, req) => { if (p[k] == null) { if (req) errors.push(`${n}: ${k} is needed, in inches.`); } else if (typeof p[k] !== "number" || !(p[k] >= lo && p[k] <= hi)) errors.push(`${n}: ${k} must be a number of inches from ${lo} to ${hi}.`); };
        num("size", 0.01, d ?? 24, true); num("at", 0, span, true); num("length", 0.01, span); num("fromEdge", 0, d ?? 24);
        if (p.end != null && typeof p.end !== "boolean") errors.push(`${n}: end must be true or false.`);
      }
    }
  }
  if (f.limits != null) { if (typeof f.limits !== "object" || Array.isArray(f.limits)) errors.push("limits is an object of numbers."); else for (const [k, v] of Object.entries(f.limits)) if (typeof v !== "number" || !(v >= 0 && v <= 100)) errors.push(`limits.${k} must be a number from 0 to 100.`); }
  if (f.cantilever != null && !(f.cantilever > 0 && f.cantilever <= 96)) errors.push("The cantilever must be between 0 and 8 ft.");
  if (f.beam != null && !(f.beam > 12 && f.beam < f.depth - 12)) errors.push("The beam must sit between 1 ft and 1 ft short of the far edge.");
  const longest = Math.max(0, ...plan.stock.filter((s) => s.size === f.joist).map((s) => s.length));
  if (!longest && f.joist != null) errors.push(`No ${f.joist} boards listed in the stock.`);
  return errors;
}

/**
 * Bending, shear and deflection of the doubled header at each end of a stairwell, from typed figures only:
 * `liveLoad` and `deadLoad` in psf, and the lumber's allowable bending `Fb`, shear `Fv` and modulus `E` in psi
 * (copy them from your span tables or the engineer's schedule, already adjusted for duration, repetition and
 * wet service; none is shipped). Model: a simple span between the trimmers (the clear width), carrying a
 * uniform strip of half the tail joists' span at live + dead, two plies of `size`. Deflection is live load
 * only against L / `deflLimit` (360 unless typed). A stair's own stringer reactions, a wall above and the
 * trimmers' own load are not in it. `tailSpans[k]` is [front, back] tail length for opening k.
 */
export function checkFloorHeaders(size, openings, tailSpans, loads) {
  if (!loads || typeof loads !== "object") throw new TypeError("checkFloorHeaders needs a loads object");
  const d = DEPTH[size], b = 2 * THICK;
  const { liveLoad, deadLoad, Fb, Fv, E } = loads;
  const lim = loads.deflLimit ?? 360;
  const S = (b * d * d) / 6, A = b * d, I = (b * d ** 3) / 12;
  const rows = [];
  for (const [k, o] of openings.entries()) for (const [side, tail] of [["front", tailSpans[k]?.[0]], ["back", tailSpans[k]?.[1]]]) {
    if (!(tail > 0)) continue;
    const L = o.clearWidth;
    const wTot = ((liveLoad + deadLoad) * (tail / 2 / 12)) / 12; // lb per inch: psf x strip width in ft / 12
    const wLive = ((liveLoad) * (tail / 2 / 12)) / 12;
    // Stair top reaction (typed): a point load at mid-span of the header the flight hangs from, the worst place for it; its live share defaults to all of it (safe side for deflection).
    const P = loads.stairReaction != null && loads.stairSide === side ? loads.stairReaction : 0, PL = P ? (loads.stairReactionLive ?? P) : 0;
    const M = (wTot * L * L) / 8 + (P * L) / 4, V = (wTot * L) / 2 + P / 2;
    const fb = M / S, fv = (1.5 * V) / A, defl = (5 * wLive * L ** 4) / (384 * E * I) + (PL * L ** 3) / (48 * E * I);
    const breaks = [];
    if (fb > Fb) breaks.push(`bending ${fb.toFixed(0)} psi over ${Fb}`);
    if (fv > Fv) breaks.push(`shear ${fv.toFixed(0)} psi over ${Fv}`);
    if (defl > L / lim) breaks.push(`live deflection ${defl.toFixed(2)} in over L/${lim} (${(L / lim).toFixed(2)} in)`);
    const reaction = V; // lb at each end of the header, to a trimmer hanger
    if (loads.hangerCapacity != null && reaction > loads.hangerCapacity) breaks.push(`end reaction ${reaction.toFixed(0)} lb over the typed hanger capacity ${loads.hangerCapacity} lb`);
    // Rim/header ties (typed): straps needed = ceil(tieForce / tieCapacity). Neither figure is shipped; nail counts and the load path are the engineer's.
    const ties = loads.tieForce != null && loads.tieCapacity > 0 ? Math.ceil(loads.tieForce / loads.tieCapacity - 1e-9) : null;
    rows.push({ opening: k, side, ties, stair: P, y: side === "front" ? o.cut[0] : o.cut[1], reactionLive: (wLive * L) / 2 + PL / 2, span: L, tail, size: `2-${size}`, load: wTot * 12, reaction, fb, fv, defl, ok: !breaks.length, breaks });
  }
  return rows;
}

/**
 * Doubled trimmer joist beside a stairwell, from typed figures only (same `loads` as `checkFloorHeaders`).
 * Model: two plies of `size` as a simple span over `span` (the supported joist span, inches), carrying a uniform
 * strip of half the joist spacing at live + dead, plus the header's end reaction as a point load `a` inches from
 * the front support (`reactionLive` of it is live, for deflection). Bending is the larger of the moment under the
 * point load and at the zero-shear point; shear is the support reaction (1.5V/A, no reduction near the support);
 * live deflection is the largest of the closed-form point-load and uniform-load curves over 200 stations.
 * Walls above, stair stringer loads and the other header's reaction are not in it.
 */
export function checkTrimmer(size, span, a, reaction, reactionLive, spacing, loads) {
  if (!loads || typeof loads !== "object") throw new TypeError("checkTrimmer needs a loads object");
  const d = DEPTH[size], b = 2 * THICK, L = span;
  const { liveLoad, deadLoad, Fb, Fv, E } = loads;
  const lim = loads.deflLimit ?? 360;
  const S = (b * d * d) / 6, A = b * d, I = (b * d ** 3) / 12;
  const w = ((liveLoad + deadLoad) * (spacing / 2 / 12)) / 12, wL = (liveLoad * (spacing / 2 / 12)) / 12;
  const P = reaction, c = L - a;
  const R1 = (w * L) / 2 + (P * c) / L, R2 = (w * L) / 2 + (P * a) / L;
  const mAt = (x) => R1 * x - (w * x * x) / 2 - (x > a ? P * (x - a) : 0);
  const xz = R1 / w; // zero shear if left of the load, else under it
  const M = Math.max(mAt(a), xz < a ? mAt(xz) : 0);
  const V = Math.max(R1, R2);
  const pt = (Pp, x) => { const [aa, cc] = x <= a ? [a, c] : [c, a]; const xx = x <= a ? x : L - x; return (Pp * cc * xx * (L * L - cc * cc - xx * xx)) / (6 * E * I * L); };
  let defl = 0;
  for (let i = 1; i < 200; i++) { const x = (L * i) / 200; defl = Math.max(defl, pt(reactionLive, x) + (wL * x * (L ** 3 - 2 * L * x * x + x ** 3)) / (24 * E * I)); }
  const fb = M / S, fv = (1.5 * V) / A, breaks = [];
  if (fb > Fb) breaks.push(`bending ${fb.toFixed(0)} psi over ${Fb}`);
  if (fv > Fv) breaks.push(`shear ${fv.toFixed(0)} psi over ${Fv}`);
  if (defl > L / lim) breaks.push(`live deflection ${defl.toFixed(2)} in over L/${lim} (${(L / lim).toFixed(2)} in)`);
  const Rmax = Math.max(R1, R2);
  if (loads.bearingCapacity != null && Rmax > loads.bearingCapacity) breaks.push(`end reaction ${Rmax.toFixed(0)} lb over the typed bearing capacity ${loads.bearingCapacity} lb`);
  return { size: `2-${size}`, span: L, a, point: P, uniform: w * 12, moment: M, fb, fv, defl, reactions: [R1, R2], ok: !breaks.length, breaks };
}

/**
 * One cantilevered joist, from typed figures only (same `loads` as `checkFloorHeaders`; `cantDeflLimit` is the
 * L/ ratio on twice the overhang, 180 unless typed). Model: a single `size` joist, simple span `backspan` between
 * its two supports with `a` inches hanging past the far one, a half-spacing strip of load on each side.
 * Bending is the larger of the negative moment at the support (w a^2 / 2) and the backspan's positive moment, both
 * with live + dead everywhere; shear is the larger of the two sides of the support; tip deflection is live load on
 * the overhang alone (a loaded backspan would lift the tip, so this is the safe side) as w a^4/8EI plus the
 * support's rotation times a. `uplift` is the pull on the near support with dead load alone on the backspan and
 * everything on the overhang (the worst case for it); a positive figure means that support needs a tie-down.
 * Doubled joists under walls, point loads on the tip (a wall or a balcony rail post) and bearing are not in it.
 */
export function checkCantilever(size, backspan, a, spacing, loads) {
  if (!loads || typeof loads !== "object") throw new TypeError("checkCantilever needs a loads object");
  const d = DEPTH[size], b = THICK, Lb = backspan;
  const { liveLoad, deadLoad, Fb, Fv, E } = loads;
  const lim = loads.cantDeflLimit ?? 180;
  const S = (b * d * d) / 6, A = b * d, I = (b * d ** 3) / 12;
  const strip = spacing / 144; // psf to lb per inch on one joist
  const w = (liveLoad + deadLoad) * strip, wL = liveLoad * strip, wD = deadLoad * strip;
  const Ra = (w * (Lb * Lb - a * a)) / (2 * Lb), Rb = (w * (Lb + a) ** 2) / (2 * Lb);
  const mNeg = (w * a * a) / 2, mPos = Ra > 0 ? (Ra * Ra) / (2 * w) : 0;
  const M = Math.max(mNeg, mPos);
  const V = Math.max(w * a, Math.abs(Ra - w * Lb), Ra);
  const defl = (wL * a ** 4) / (8 * E * I) + (wL * a * a * Lb * a) / (6 * E * I);
  const uplift = -(wD * Lb / 2 - (w * a * a) / (2 * Lb));
  const fb = M / S, fv = (1.5 * V) / A, breaks = [];
  if (fb > Fb) breaks.push(`bending ${fb.toFixed(0)} psi over ${Fb}`);
  if (fv > Fv) breaks.push(`shear ${fv.toFixed(0)} psi over ${Fv}`);
  const allow = (2 * a) / lim;
  if (defl > allow) breaks.push(`tip deflection ${defl.toFixed(2)} in over 2a/${lim} (${allow.toFixed(2)} in)`);
  if (loads.bearingCapacity != null && Rb > loads.bearingCapacity) breaks.push(`support reaction ${Rb.toFixed(0)} lb over the typed bearing capacity ${loads.bearingCapacity} lb`);
  return { size, backspan: Lb, overhang: a, moment: M, fb, fv, defl, deflAllowed: allow, reactions: [Ra, Rb], uplift: Math.max(0, uplift), ok: !breaks.length, breaks };
}

/**
 * Holes and notches in a joist of `size` over a clear `span`, against limits you can override (defaults are
 * the commonly printed residential figures: a hole no wider than 1/3 of the depth and 2 in from the edges, a
 * notch no deeper than 1/6 of the depth and 1/3 of it long, kept out of the middle third of the span, an end
 * notch no deeper than 1/4; the code in force for your site decides). `at` is the distance from the nearer
 * support to the centre of a hole or the nearer end of a notch. Returns one row per item with what it breaks.
 */
export function checkPenetrations(size, span, items = [], limits = {}) {
  const d = DEPTH[size];
  const L = { hole: 1 / 3, holeEdge: 2, notch: 1 / 6, endNotch: 1 / 4, notchLength: 1 / 3, ...limits };
  return items.map((p, i) => {
    const why = [];
    if (p.type === "hole") {
      if (p.size > L.hole * d + EPS) why.push(`hole ${formatInches(p.size)} is over ${formatInches(L.hole * d)} (${(100 * L.hole).toFixed(0)}% of the ${formatInches(d)} depth)`);
      const edge = p.fromEdge ?? (d - p.size) / 2;
      if (edge < L.holeEdge - EPS || d - edge - p.size < L.holeEdge - EPS) why.push(`hole edge is under ${formatInches(L.holeEdge)} from the top or bottom`);
      if (p.at < d - EPS) why.push(`hole centre is closer to the support than one joist depth (${formatInches(d)}); a rule of thumb, check your code`);
    } else if (p.type === "notch") {
      const end = p.end === true;
      const max = (end ? L.endNotch : L.notch) * d;
      if (p.size > max + EPS) why.push(`${end ? "end " : ""}notch ${formatInches(p.size)} deep is over ${formatInches(max)}`);
      if (!end) {
        if (p.length != null && p.length > L.notchLength * d + EPS) why.push(`notch ${formatInches(p.length)} long is over ${formatInches(L.notchLength * d)}`);
        if (p.at > span / 3 - EPS && p.at + (p.length ?? 0) < 2 * span / 3 + EPS) why.push("notch sits in the middle third of the span");
        else if (p.at + (p.length ?? 0) > span / 3 + EPS && p.at < 2 * span / 3 - EPS) why.push("notch reaches into the middle third of the span");
      } else if (p.length != null && p.length > d + EPS) why.push(`end notch is longer than the joist is deep`);
    } else why.push(`unknown type ${p.type}`);
    return { n: i + 1, ...p, ok: why.length === 0, why };
  });
}

/**
 * Joist centres from the floor's left edge: the left edge joist, a joist at
 * every multiple of the spacing, and the right edge joist. A centre closer
 * than a joist width plus a hand to an edge joist is dropped.
 */
/**
 * The two joists that frame an opening's sides (its trimmers, each doubled outward, or inward at an edge joist) and
 * the faces of the clear opening between them. Each trimmer is the layout joist at or just outside the typed edge,
 * so its face can stand up to 3/4 in inside the typed opening; when that leaves the clear width under the typed
 * width (both edges on or near layout marks), the side that stands further in moves out to the next joist. Found
 * 2026-12-02: 48 in at x = 96 on 16 in centres framed 46-1/2 in clear; it now frames 62-1/2 in. Returns null when
 * the opening is too close to the floor's side for a trimmer (its doubled ply would stand over 3/4 in into it).
 * @param {number[]} centres @param {{ x: number, width: number }} o
 */
export function openingTrimmers(centres, o) {
  const last = centres.length - 1;
  const inL = (/** @type {number} */ i) => centres[i] + THICK / 2 + (i === 0 ? THICK : 0);
  const inR = (/** @type {number} */ i) => centres[i] - THICK / 2 - (i === last ? THICK : 0);
  let li = -1, ri = -1;
  for (let i = 0; i <= last; i++) if (centres[i] <= o.x + EPS) li = i;
  for (let i = last; i >= 0; i--) if (centres[i] >= o.x + o.width - EPS) ri = i;
  if (li < 0 || ri < 0 || li >= ri) return null;
  if (inR(ri) - inL(li) < o.width - EPS) {
    const intoL = inL(li) - o.x, intoR = o.x + o.width - inR(ri);
    if (intoL >= intoR && li > 0) li--;
    else if (ri < last) ri++;
    else if (li > 0) li--;
    else return null;
  }
  if (inL(li) > o.x + THICK / 2 + EPS || inR(ri) < o.x + o.width - THICK / 2 - EPS) return null;
  return { left: centres[li], right: centres[ri], inL: inL(li), inR: inR(ri) };
}

export function joistCentres(width, spacing) {
  const out = [THICK / 2];
  for (let c = spacing; c < width - THICK / 2 - THICK - 3; c += spacing) out.push(Math.round(c * 16) / 16);
  out.push(width - THICK / 2);
  return out;
}

/** Split `total` into pieces no longer than `max`, each end landing on one of `centres` (a splice sits over a joist). */
function splitOnCentres(total, max, centres) {
  if (total <= max + EPS) return [total];
  const out = [];
  let at = 0;
  while (total - at > max + EPS) {
    const reach = at + max - THICK / 2;
    const next = centres.filter((c) => c > at + 12 && c <= reach).pop();
    if (next == null) { out.push(max); at += max; continue; }
    out.push(next - at);
    at = next;
  }
  out.push(total - at);
  return out;
}

/**
 * Lay out one floor.
 * @param {Floor} f
 * @param {{ stock: { size: string, length: number, price: number }[], kerf?: number }} plan
 */
export function layoutFloor(f, plan) {
  const errors = validateFloor(f, plan);
  if (errors.length) return { ok: false, errors };
  const id = f.id || "Floor";
  const rim = f.rim !== false;
  const rimT = rim ? THICK : 0;
  // `cantilever`: the joists, rim and subfloor run this far past the back support (the far end of `depth`).
  const cant = f.cantilever || 0;
  const total = f.depth + cant;
  const longest = Math.max(...plan.stock.filter((s) => s.size === f.joist).map((s) => s.length));
  const centres = joistCentres(f.width, f.spacing);
  const notes = [];
  const joists = [];
  const spans = f.beam != null ? [[rimT, f.beam], [f.beam, total - rimT]] : [[rimT, total - rimT]];
  // An opening (a stairwell: x and y from the left and front edges, width across the joists, depth along them)
  // is bounded by the joist at or beside each side (the trimmers, doubled on the outer side) and a doubled header
  // at each end; joists between the trimmers become tail joists that stop at the headers.
  const openings = (f.openings || []).map((o) => {
    const t = /** @type {{left:number,right:number,inL:number,inR:number}} */ (openingTrimmers(centres, o));
    return { ...o, left: t.left, right: t.right, clearX: [t.inL, t.inR], clearWidth: t.inR - t.inL, cut: [o.y - DOUBLE, o.y + o.depth + DOUBLE] };
  });
  const headers = [];
  for (const o of openings) for (const y of [o.y - DOUBLE, o.y + o.depth]) for (let k = 0; k < 2; k++) headers.push({ x: o.clearX[0], y, length: o.clearWidth, size: f.joist, opening: openings.indexOf(o) });
  const cutAt = (c) => openings.filter((o) => c > o.left + EPS && c < o.right - EPS);
  /** y-intervals of a span with the openings' header zones removed */
  const runs = (y0, y1, os) => {
    let out = [[y0, y1]];
    for (const o of os) out = out.flatMap(([a, b]) => [[a, Math.min(b, o.cut[0])], [Math.max(a, o.cut[1]), b]]).filter(([a, b]) => b - a > EPS);
    return out;
  };
  for (const [i, c] of centres.entries()) {
    const os = cutAt(c);
    // A tail joist is a run that stops at an opening's header; the same joist line's run in the other span is a full joist.
    for (const [y0, y1] of spans) for (const [a, b] of runs(y0, y1, os)) joists.push({ x: c - THICK / 2, y: a, length: b - a, size: f.joist, edge: i === 0 || i === centres.length - 1, tail: os.some((o) => Math.abs(b - o.cut[0]) < EPS || Math.abs(a - o.cut[1]) < EPS) });
  }
  const trimmers = [];
  for (const [k, o] of openings.entries()) for (const [c, i] of [[o.left, centres.indexOf(o.left)], [o.right, centres.indexOf(o.right)]]) {
    const side = i === 0 ? 1 : i === centres.length - 1 ? -1 : c === o.left ? -1 : 1;
    const cx = c + side * THICK;
    for (const [y0, y1] of spans) for (const [a, b] of runs(y0, y1, [])) joists.push({ x: cx - THICK / 2, y: a, length: b - a, size: f.joist, edge: false, doubled: true, trimmer: true });
    trimmers.push({ opening: k, joist: i, x: cx });
  }
  // A wall running along the joists (`doubleUnder`: its x from the left edge) sits on a doubled joist:
  // a companion joist is nailed beside the one nearest the wall, on the wall's side, or inward at an edge.
  const doubled = [];
  for (const x of f.doubleUnder || []) {
    const i = centres.reduce((b, c, k) => (Math.abs(c - x) < Math.abs(centres[b] - x) ? k : b), 0);
    const side = i === centres.length - 1 ? -1 : i === 0 ? 1 : x >= centres[i] ? 1 : -1;
    const cx = centres[i] + side * THICK;
    for (const [y0, y1] of spans) joists.push({ x: cx - THICK / 2, y: y0, length: y1 - y0, size: f.joist, edge: false, doubled: true });
    doubled.push({ wall: x, joist: i, x: cx });
  }
  for (const h of headers) joists.push({ ...h, header: true, edge: false });
  for (const j of joists) if (j.length > longest + EPS) {
    return { ok: false, errors: [`A ${formatLength(j.length)} joist run is longer than the longest ${f.joist} listed (${formatLength(longest)}). Add a beam (floor.beam) or list longer boards.`] };
  }
  // Rim boards along the front and back edges; a splice sits over a joist.
  const rims = [];
  if (rim) for (const side of ["front", "back"]) for (const len of splitOnCentres(f.width, longest, centres)) rims.push({ side, length: len, size: f.joist });
  // Blocking: n rows across the joist span, a piece in every bay between joists.
  const bays = centres.slice(1).map((c, i) => c - centres[i] - THICK);
  const blocks = [];
  const rows = Math.max(0, Math.floor(f.blockingRows || 0));
  for (let r = 0; r < rows; r++) for (const b of bays) blocks.push({ row: r, length: Math.round(b * 16) / 16, size: f.joist });
  // Subfloor: courses of 4 ft across the joists; joints on joist centres.
  // No saw kerf between subfloor pieces unless `sheet.kerf` is typed (2026-11-30, subfloor-sheets): the
  // lumber kerf (plan.kerf, 1/8 in) made the two 48 in half sheets that start and end every staggered course
  // 96-1/8 in together, so each took its own sheet, and a 24 in rip strip took a whole sheet too. A 40 x 24 ft
  // floor, 30 sheets of area with a zero-waste stagger, counted 33. Sheets are laid with a gap of about 1/8 in
  // at ends and edges anyway, so a half sheet 1/16 in short is the gap, not a missing piece.
  const sheet = { ...SHEET, price: 1, ...(f.sheet || {}), kerf: f.sheet?.kerf ?? 0 };
  /** @type {{y: number, width: number, pieces?: any[]}[]} */
  const courses = [];
  const nFull = Math.floor((total + EPS) / sheet.width);
  const rest = total - nFull * sheet.width;
  for (let k = 0; k < nFull + (rest > EPS ? 1 : 0); k++) courses.push({ y: k * sheet.width, width: k < nFull ? sheet.width : rest });
  const sheetPieces = [];
  const holes = openings.map((o) => ({ x0: o.clearX[0], x1: o.clearX[1], y0: o.y, y1: o.y + o.depth }));
  courses.forEach((c, k) => {
    // alternate courses start on the joist centre nearest half a sheet in, so joints stagger
    const lead = k % 2 ? centres.filter((x) => x <= sheet.length / 2 + EPS).pop() : 0;
    c.pieces = [];
    let at = 0;
    const cuts = [];
    if (lead) cuts.push(lead);
    at = lead || 0;
    while (f.width - at > sheet.length + EPS) {
      const next = centres.filter((x) => x > at + 12 && x <= at + sheet.length + EPS).pop();
      cuts.push(next ?? at + sheet.length);
      at = cuts[cuts.length - 1];
    }
    let prev = 0;
    for (const x of [...cuts, f.width]) { c.pieces.push({ x: prev, length: x - prev }); prev = x; }
    // The stairwell is open between the trimmers and the headers: a piece wholly inside it is dropped, one that the
    // opening crosses over the course's full width is shortened (ending on a trimmer), and one it only bites into
    // keeps its full rectangle with a notch to cut out.
    for (const h of holes) {
      if (h.y1 <= c.y + EPS || h.y0 >= c.y + c.width - EPS) continue;
      const through = h.y0 <= c.y + EPS && h.y1 >= c.y + c.width - EPS;
      c.pieces = c.pieces.flatMap((p) => {
        if (h.x1 <= p.x + EPS || h.x0 >= p.x + p.length - EPS) return [p];
        if (!through) return [{ ...p, notches: [...(p.notches || []), { x: Math.max(h.x0, p.x), y: Math.max(h.y0, c.y), width: Math.min(h.x1, p.x + p.length) - Math.max(h.x0, p.x), depth: Math.min(h.y1, c.y + c.width) - Math.max(h.y0, c.y) }] }];
        return [[p.x, Math.min(h.x0, p.x + p.length)], [Math.max(h.x1, p.x), p.x + p.length]].filter(([a, b]) => b - a > 3).map(([a, b]) => ({ ...p, x: a, length: b - a })); // a sliver under 3 in is the offcut, not a piece
      });
    }
    for (const p of c.pieces) sheetPieces.push({ length: p.length, width: c.width, course: k });
  });
  const stripWidths = [...new Set(courses.map((c) => c.width))];
  let sheets = 0, rip = 0;
  /** @type {{width:number,count:number,pieces:number}[]} */
  const sheetRows = [];
  for (const w of stripWidths) {
    const ps = sheetPieces.filter((p) => Math.abs(p.width - w) < EPS);
    const perSheet = Math.max(1, Math.floor((sheet.width + sheet.kerf) / (w + sheet.kerf)));
    const res = optimizeStock(ps.map((p) => ({ length: p.length, qty: 1 })), [{ length: sheet.length, price: 1 }], sheet.kerf);
    const need = Math.ceil(res.bars.length / perSheet);
    sheets += need;
    if (w < sheet.width - EPS) rip += need;
    sheetRows.push({ width: w, count: need, pieces: ps.length });
  }
  const area = (f.width * total - holes.reduce((a, h) => a + (h.x1 - h.x0) * (h.y1 - h.y0), 0)) / 144;
  const notched = courses.reduce((n, c) => n + (c.pieces || []).filter((p) => p.notches).length, 0);
  const sheetArea = (sheet.width * sheet.length) / 144;
  if (rest > EPS) notes.push(`The last subfloor course is ${formatInches(rest)} wide, ripped from ${rip} sheet${rip === 1 ? "" : "s"}; its long edge runs across the joists, so block or use tongue-and-groove sheets.`);
  if (f.beam != null) notes.push(`Joists butt over the beam at ${formatLength(f.beam)}; whether they butt, lap or hang from it is the framer's and engineer's call.`);
  if (openings.length) notes.push(`${openings.length} opening${openings.length === 1 ? "" : "s"}: doubled headers at both ends and doubled trimmer joists; the subfloor is cut around the clear opening${notched ? ` (${notched} sheet${notched === 1 ? "" : "s"} notched, the rest shortened or left out)` : ""}. Header size, hangers and the trimmers' load are the engineer's call.`);
  if (doubled.length) notes.push(`${doubled.length} doubled joist line${doubled.length === 1 ? "" : "s"} under walls that run along the joists; a wall across the joists, or over a bay, needs blocking or a beam, which this does not size.`);
  // Joist hangers: each tail joist hangs from a header at the end that meets an opening's header zone (one hanger),
  // and each doubled header hangs from its trimmers at both ends (a double hanger per end, so four per opening).
  // Counted from the placed members; the model, its load rating and nailing are the engineer's call.
  const tailEnds = joists.filter((j) => j.tail).reduce((n, j) => n + openings.filter((o) => cutAt(j.x + THICK / 2).includes(o)).reduce((m, o) => m + Number(Math.abs(j.y + j.length - o.cut[0]) < EPS) + Number(Math.abs(j.y - o.cut[1]) < EPS), 0), 0);
  const headerEnds = openings.length * 4;
  const hn = f.hangerNails || null; // nails per hanger, typed from the hanger maker's table (none shipped)
  const hangers = { tail: tailEnds, singles: tailEnds, doubles: headerEnds, count: tailEnds + headerEnds, size: f.joist, ...(hn ? { nails: tailEnds * (hn.single || 0) + headerEnds * (hn.double || 0), nailsPerSingle: hn.single || 0, nailsPerDouble: hn.double || 0 } : {}) };
  if (hn && hangers.count) notes.push(`${hangers.nails} hanger nails counted (${hn.single || 0} per single x ${tailEnds}, ${hn.double || 0} per double x ${headerEnds}), from the nail counts you typed; check them against the hanger maker's table for the model and load.`);
  let headerChecks = null;
  if (f.headerCheck && openings.length) {
    const tails = openings.map((o) => [0, 1].map((side) => Math.max(0, ...joists.filter((j) => j.tail && (side === 0 ? Math.abs(j.y + j.length - o.cut[0]) < EPS : Math.abs(j.y - o.cut[1]) < EPS) && j.x + THICK / 2 > o.left - EPS && j.x + THICK / 2 < o.right + EPS).map((j) => j.length))));
    headerChecks = checkFloorHeaders(f.joist, openings, tails, f.headerCheck);
    for (const r of headerChecks) notes.push(`Opening ${r.opening + 1} ${r.side} header, ${r.size} over ${formatInches(r.span)} clear carrying ${formatLength(r.tail)} tail joists: ${r.ok ? "passes" : "FAILS"} on your figures (bending ${r.fb.toFixed(0)} psi, shear ${r.fv.toFixed(0)} psi, live deflection ${r.defl.toFixed(2)} in, end reaction ${r.reaction.toFixed(0)} lb each end for the hanger)${r.ok ? "" : `: ${r.breaks.join("; ")}`}${r.ties != null ? `. Ties: ${r.ties} strap${r.ties === 1 ? "" : "s"} at the typed ${f.headerCheck.tieCapacity} lb each for the typed ${f.headerCheck.tieForce} lb` : ""}. Closed-form simple span, uniform half-span strip${r.stair ? `, plus the stair's ${r.stair.toFixed(0)} lb top reaction as a mid-span point load` : "; stair reactions"} and walls above are not in it.`);
  }
  let trimmerChecks = null;
  if (headerChecks) {
    const span = f.beam != null ? Math.max(f.beam, f.depth - f.beam) : f.depth;
    trimmerChecks = headerChecks.map((r) => ({ opening: r.opening, side: r.side, ...checkTrimmer(f.joist, span, r.y - rimT, r.reaction, r.reactionLive, f.spacing, f.headerCheck) }));
    for (const r of trimmerChecks) notes.push(`Opening ${r.opening + 1} trimmer under the ${r.side} header, ${r.size} over ${formatInches(r.span)}: ${r.ok ? "passes" : "FAILS"} on your figures (bending ${r.fb.toFixed(0)} psi, shear ${r.fv.toFixed(0)} psi, live deflection ${r.defl.toFixed(2)} in, ${r.point.toFixed(0)} lb point load from the header)${r.ok ? "" : `: ${r.breaks.join("; ")}`}. One header reaction at a time on a simple span; the other header, stair loads and walls above are not in it.`);
  }
  if (hangers.count) notes.push(`${hangers.count} joist hanger${hangers.count === 1 ? "" : "s"} counted (${tailEnds} single at tail-joist ends, ${headerEnds} double at header ends), sized for ${f.joist}; model and load rating are the engineer's call.`);
  let cantileverCheck = null;
  if (cant && f.headerCheck) {
    cantileverCheck = checkCantilever(f.joist, f.beam != null ? f.depth - f.beam : f.depth, cant, f.spacing, f.headerCheck);
    const c = cantileverCheck;
    notes.push(`Cantilever joist, ${c.size} over a ${formatInches(c.backspan)} backspan with ${formatInches(c.overhang)} out: ${c.ok ? "passes" : "FAILS"} on your figures (bending ${c.fb.toFixed(0)} psi, shear ${c.fv.toFixed(0)} psi, tip deflection ${c.defl.toFixed(2)} in against ${c.deflAllowed.toFixed(2)}, support reaction ${c.reactions[1].toFixed(0)} lb)${c.ok ? "" : `: ${c.breaks.join("; ")}`}${c.uplift > 0 ? `. The near support lifts ${c.uplift.toFixed(0)} lb a joist: it needs a tie-down` : ""}. One joist, uniform load; a wall or post on the tip, doubled joists and the engineer's detailing are not in it.`);
  }
  // The overhang is weighed against the joist piece behind the back support: past a beam that is depth - beam, not the whole floor.
  const backspan = f.beam != null ? f.depth - f.beam : f.depth;
  if (cant) notes.push(`Joists cantilever ${formatLength(cant)} past the back support, ${(cant / backspan).toFixed(2)} of the ${formatLength(backspan)} backspan behind it${cant > backspan / 3 + EPS ? "; that is more than a third of it, and a common rule of thumb asks for the backspan to be at least 3 times the overhang, so have the engineer check it" : ""}. Cantilever size, backspan nailing and any tie-down are the engineer's call.`);
  const pen = f.penetrations?.length ? checkPenetrations(f.joist, f.beam != null ? Math.max(f.beam, f.depth - f.beam) : f.depth, f.penetrations, f.limits) : [];
  for (const h of pen) if (!h.ok) notes.push(`Joist ${h.type} ${h.n}: ${h.why.join("; ")}. Move it, sleeve it or ask the engineer.`);
  notes.push("Joist size and spacing are your inputs and are not checked against a span table or code; bearing, other hangers and fasteners are not in the takeoff.");
  // Subfloor adhesive (opt-in): one round bead down every joist piece and rim board the sheets sit on. A tube holds
  // oz x 1.8047 cubic inches; a bead of diameter d is pi/4 x d^2 per inch. Doubled joists get one bead, not two; tubes round up.
  // So the companion ply of a doubled joist (a stairwell trimmer, a joist doubled under a wall) is left out, and a doubled
  // header is glued once (until 2026-12-03 both plies of each were glued, one or two tubes too many per stairwell).
  /** @type {null | { feet: number, bead: number, tubeOz: number, tubes: number, price?: number }} */
  let adhesive = null;
  if (f.adhesive) {
    const bead = f.adhesiveBead ?? 0.375, tubeOz = f.adhesiveTubeOz ?? 28, waste = f.adhesiveWaste ?? 1.1;
    const headerSeen = new Set();
    const glued = joists.filter((piece) => {
      const j = /** @type {{ x: number, y: number, doubled?: boolean, header?: boolean, opening?: number }} */ (piece);
      if (j.doubled) return false;
      if (!j.header) return true;
      const k = `${j.x},${j.y},${j.opening}`;
      return headerSeen.has(k) ? false : (headerSeen.add(k), true);
    });
    const inches = glued.reduce((t, j) => t + j.length, 0) + rims.reduce((t, r) => t + r.length, 0);
    const tubes = inches ? Math.ceil((inches * Math.PI / 4 * bead * bead * waste) / (tubeOz * 1.8047) - 1e-9) : 0;
    adhesive = { feet: inches / 12, bead, tubeOz, tubes, ...(f.adhesivePrice != null ? { price: f.adhesivePrice } : {}) };
    notes.push(`Subfloor adhesive: ${(inches / 12).toFixed(0)} ft of ${bead} in bead, ${tubes} tube${tubes === 1 ? "" : "s"} of ${tubeOz} oz with ${Math.round((waste - 1) * 100)}% waste; the product's own coverage, tongue-and-groove seams and squeeze-out are the installer's.`);
  }
  // Subfloor screws or nails (opt-in): one fastener every `fastenerSpacing` inches (default 8, between a 6 in edge and
  // 12 in field schedule) along every joist piece and rim board under the sheets; boxes round up.
  /** @type {null | { count: number, spacing: number, schedule?: { edgeSpacing: number, fieldSpacing: number, edgeFeet: number, fieldFeet: number }, boxCount: number, boxes: number, price?: number }} */
  let fasteners = null;
  if (f.subfloorFasteners) {
    const spacing = f.fastenerSpacing ?? 8, boxCount = f.fastenerBoxCount ?? 1000, waste = f.fastenerWaste ?? 1.05;
    let inches = joists.reduce((t, j) => t + j.length, 0) + rims.reduce((t, r) => t + r.length, 0);
    let count = Math.ceil((inches / spacing) * waste - 1e-9);
    // Edge and field schedule (opt-in with either spacing): each sheet piece is nailed on its supported edges at the
    // edge spacing (both ends, which sit on joists, plus the long edge on a rim board at the front and back of the
    // floor) and on every joist line strictly inside it at the field spacing. Long edges between courses run across
    // the joists and are blocked or tongue-and-groove, so they are not counted here.
    let schedule;
    if (f.fastenerEdgeSpacing != null || f.fastenerFieldSpacing != null) {
      const edgeSp = f.fastenerEdgeSpacing ?? 6, fieldSp = f.fastenerFieldSpacing ?? 12;
      let edgeIn = 0, fieldIn = 0;
      courses.forEach((c, k) => {
        for (const p of c.pieces) {
          edgeIn += 2 * c.width;
          if (f.rim && k === 0) edgeIn += p.length;
          if (f.rim && k === courses.length - 1) edgeIn += p.length;
          fieldIn += c.width * centres.filter((x) => x > p.x + EPS && x < p.x + p.length - EPS).length;
        }
      });
      count = Math.ceil((edgeIn / edgeSp + fieldIn / fieldSp) * waste - 1e-9);
      inches = edgeIn + fieldIn;
      schedule = { edgeSpacing: edgeSp, fieldSpacing: fieldSp, edgeFeet: edgeIn / 12, fieldFeet: fieldIn / 12 };
    }
    fasteners = { count, spacing, ...(schedule ? { schedule } : {}), boxCount, boxes: Math.ceil(count / boxCount - 1e-9), ...(f.fastenerPrice != null ? { price: f.fastenerPrice } : {}) };
    notes.push(schedule ? `Subfloor fasteners: ${count} at ${schedule.edgeSpacing} in on ${schedule.edgeFeet.toFixed(0)} ft of sheet ends and rim edges and ${schedule.fieldSpacing} in on ${schedule.fieldFeet.toFixed(0)} ft of field joists, ${fasteners.boxes} box${fasteners.boxes === 1 ? "" : "es"} of ${boxCount}; long edges between courses (blocked or tongue-and-groove), the engineer's schedule and the fastener type are not checked.` : `Subfloor fasteners: ${count} at ${spacing} in along ${(inches / 12).toFixed(0)} ft of joists and rims, ${fasteners.boxes} box${fasteners.boxes === 1 ? "" : "es"} of ${boxCount}; the engineer's edge and field schedule and the fastener type are not checked.`);
  }
  // Framing nails (opt-in, both figures typed from the nailing schedule you build to; none shipped): `joistEndNails` per
  // joist end that bears on a rim, beam or wall (two per joist piece, none for a header and none for an end that hangs
  // in a hanger), and one rim nail every `rimNailSpacing` inches along every rim board. Boxes round up.
  /** @type {null | { endNails: number, rimNails: number, blockNails: number, count: number, bearingEnds: number, boxCount: number, boxes: number, price?: number }} */
  let framingNails = null;
  if (f.joistEndNails != null || f.rimNailSpacing != null || f.blockEndNails != null) {
    const bearingEnds = Math.max(0, 2 * joists.filter((/** @type {any} */ j) => !j.header).length - tailEnds);
    const endNails = bearingEnds * (f.joistEndNails || 0);
    const rimNails = f.rimNailSpacing ? rims.reduce((t, r) => t + Math.ceil(r.length / f.rimNailSpacing - 1e-9), 0) : 0;
    const blockNails = 2 * blocks.length * (f.blockEndNails || 0);
    const boxCount = f.joistNailBoxCount ?? 1000, count = endNails + rimNails + blockNails;
    framingNails = { endNails, rimNails, blockNails, count, bearingEnds, boxCount, boxes: Math.ceil(count / boxCount - 1e-9), ...(f.joistNailPrice != null ? { price: f.joistNailPrice } : {}) };
    notes.push(`Framing nails: ${count} counted (${endNails} at ${f.joistEndNails || 0} per bearing joist end x ${bearingEnds}, ${rimNails} along the rims${f.rimNailSpacing ? ` at ${f.rimNailSpacing} in` : ""}${f.blockEndNails != null ? `, ${blockNails} at ${f.blockEndNails} per end of ${blocks.length} blocking pieces` : ""}), ${framingNails.boxes} box${framingNails.boxes === 1 ? "" : "es"} of ${boxCount}; the counts are yours, not a code table, and nail size and type are not checked.`);
  }
  return {
    ok: true, adhesive, fasteners, framingNails, penetrations: pen, hangers, headerChecks, trimmerChecks, cantileverCheck, openings, trimmers, id, width: f.width, depth: total, supportedDepth: f.depth, cantilever: cant, joistSize: f.joist, spacing: f.spacing, centres, joists, doubled, rims, blocks, courses,
    sheets: { count: sheets, rows: sheetRows, area, waste: sheets ? 1 - area / (sheets * sheetArea) : 0, sheet: { width: sheet.width, length: sheet.length } },
    notes,
  };
}

/** Cut rows in the engine's shape, so `takeoff(plan, floorCuts(layout))` buys floor lumber with the walls'. */
export function floorCuts(l) {
  if (l == null || typeof l !== "object" || !l.ok) return [];
  const map = new Map();
  const add = (size, length, kind) => {
    const len = Math.round(length * 16) / 16;
    const key = `${size}|${len}|${kind}`;
    const row = map.get(key) || { size, length: len, kind, qty: 0, walls: [l.id] };
    row.qty++;
    map.set(key, row);
  };
  for (const j of l.joists) add(j.size, j.length, j.header ? "floor header" : j.trimmer ? "trimmer joist" : j.doubled ? "doubled floor joist" : j.tail ? "tail joist" : "floor joist");
  for (const r of l.rims) add(r.size, r.length, "rim board");
  for (const b of l.blocks) add(b.size, b.length, "floor blocking");
  return [...map.values()];
}

export function floorText(l) {
  if (!l.ok) return l.errors.map((e) => `  - ${e}`);
  const out = [`${l.id}: ${formatLength(l.width)} x ${formatLength(l.depth)}, ${l.joistSize} joists at ${l.spacing} o.c.`];
  out.push(`  ${l.centres.length} joist lines (${l.joists.length} pieces), ${l.rims.length} rim board${l.rims.length === 1 ? "" : "s"}, ${l.blocks.length} blocks${l.doubled.length ? `, ${l.doubled.length} doubled under walls` : ""}${l.hangers.count ? `, ${l.hangers.count} hangers` : ""}${l.openings.length ? `, ${l.openings.length} opening${l.openings.length === 1 ? "" : "s"} (${l.openings.map((o) => formatInches(o.clearWidth) + " clear").join(", ")})` : ""}`);
  out.push(`  Joist centres: ${l.centres.map((c) => formatInches(c)).join(", ")}`);
  out.push(`  Subfloor: ${l.sheets.count} sheets of ${(l.sheets.sheet ?? SHEET).width} x ${(l.sheets.sheet ?? SHEET).length} in for ${l.sheets.area.toFixed(0)} sq ft (${(100 * l.sheets.waste).toFixed(1)}% offcut)`);
  if (l.adhesive) out.push(`  Adhesive: ${l.adhesive.tubes} tubes (${l.adhesive.feet.toFixed(0)} ft of ${l.adhesive.bead} in bead)`);
  if (l.fasteners) out.push(`  Fasteners: ${l.fasteners.count} (${l.fasteners.boxes} boxes of ${l.fasteners.boxCount}) at ${l.fasteners.spacing} in`);
  for (const c of l.courses) out.push(`    course at ${formatLength(c.y)} (${formatInches(c.width)} wide): ${c.pieces.map((p) => formatInches(p.length) + (p.notches ? ` (notch ${p.notches.map((n) => `${formatInches(n.width)} x ${formatInches(n.depth)}`).join(", ")})` : "")).join(" + ")}`);
  for (const n of l.notes) out.push(`  - ${n}`);
  return out;
}
