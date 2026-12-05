// @ts-check
// Insulation by cavity: the area between the framing, measured from the
// members the takeoff placed, not from a framing-factor guess.
//
// Per wall: panel area (length x member extent) less the area of every framed
// member (studs, kings, jacks, headers, sills, cripples, plates, backing) less
// each opening's rough area. What is left is open cavity. Batts are sold by
// the bag, with a coverage you type from the label; the bag count adds waste.
// A 2x4 cavity is 3.5 in deep and a 2x6 5.5 in; the R-value is a label figure
// you type (defaults: R-15 in 2x4, R-21 in 2x6), not computed.
import { roofSpacing } from "./roof.mjs";
import { formatLength, DEPTH, THICK } from "./engine.mjs";
import { joistCentres } from "./floor.mjs";

const DEFAULT_R = { "2x4": 15, "2x6": 21 };

import { textNumberErrors } from "./numfields.mjs";
/** @typedef {{ rValue?: number, rPerInch?: number, bagCuFt?: number, price?: number, heel?: number, baffles?: boolean, baffleLength?: number, baffleWidth?: number, ceiling?: { width: number, depth: number }[] }} Attic */
/** @typedef {{ continuousR?: number, sheathingR?: number, drywallR?: number, insideFilmR?: number, outsideFilmR?: number, framingRPerInch?: number, assumedFramingFraction?: number, ceilingR?: number, ceilingFromAttic?: boolean, windowU?: number, doorU?: number, designDeltaF?: number, heatingDegreeDays?: number, heatingSystems?: {name?: string, efficiency: number, unitBtu: number, pricePerUnit: number}[], slabEdgeF?: number, ach50?: number, nFactor?: number, volumeCuFt?: number, ventFloorSqFt?: number, ventBedrooms?: number, ventRecoveryEff?: number }} Assembly */
/** @typedef {{ bagSqFt?: number, waste?: number, rValue?: number, price?: number, attic?: Attic, rim?: boolean, assembly?: Assembly | boolean, partitions?: boolean }} Insulation */

// Typical handbook layer values (ASHRAE Fundamentals), typed defaults: replace with your product's
// label figures. Wood framing is R-1.25 per inch; 25% is the usual guessed framing fraction of a 16 in wall.
const ASSEMBLY = { continuousR: 0, sheathingR: 0.62, drywallR: 0.45, insideFilmR: 0.68, outsideFilmR: 0.17, framingRPerInch: 1.25, assumedFramingFraction: 0.25 };
const SIZE_DEPTH = { "2x4": 3.5, "2x6": 5.5 };

/** @param {Insulation} d */
export function validateInsulation(d) {
  const e = [];
  if (d == null || typeof d !== "object" || Array.isArray(d)) return ["Insulation settings are an object."];
  e.push(...textNumberErrors(d, ['bagSqFt', 'waste', 'rValue', 'price']));
  if (d.attic && typeof d.attic === "object") e.push(...textNumberErrors(d.attic, ['rValue', 'rPerInch', 'bagCuFt', 'price', 'heel', 'baffleLength', 'baffleWidth']).map((x) => "Attic " + x));
  if (d.assembly && typeof d.assembly === "object") e.push(...textNumberErrors(d.assembly, ['ach50', 'assumedFramingFraction', 'ceilingR', 'continuousR', 'designDeltaF', 'doorU', 'drywallR', 'framingRPerInch', 'heatingDegreeDays', 'insideFilmR', 'nFactor', 'outsideFilmR', 'sheathingR', 'slabEdgeF', 'ventBedrooms', 'ventFloorSqFt', 'ventRecoveryEff', 'volumeCuFt', 'windowU']).map((x) => "Assembly " + x));
  if (e.length) return e;
  if (d.partitions != null && typeof d.partitions !== "boolean") e.push("Insulation partitions is true (also fill interior partitions, e.g. sound batts) or false.");
  if (d.bagSqFt != null && !(d.bagSqFt >= 10 && d.bagSqFt <= 500)) e.push("Insulation bag coverage must be between 10 and 500 sq ft.");
  if (d.waste != null && !(d.waste >= 0 && d.waste <= 0.3)) e.push("Insulation waste must be between 0 and 0.3.");
  if (d.rValue != null && !(d.rValue > 0 && d.rValue <= 60)) e.push("R-value must be between 0 and 60.");
  if (d.assembly && typeof d.assembly === "object") {
    const a = d.assembly;
    for (const k of /** @type {const} */ (["continuousR", "sheathingR", "drywallR", "insideFilmR", "outsideFilmR"])) if (a[k] != null && !(a[k] >= 0 && a[k] <= 30)) e.push(`Assembly ${k} must be between 0 and 30.`);
    if (a.framingRPerInch != null && !(a.framingRPerInch > 0 && a.framingRPerInch <= 3)) e.push("Assembly framingRPerInch must be between 0 and 3.");
    if (a.ceilingR != null && !(a.ceilingR > 0 && a.ceilingR <= 100)) e.push("Assembly ceilingR must be between 0 and 100 (whole-ceiling R, film to film).");
    for (const k of /** @type {const} */ (["windowU", "doorU"])) if (a[k] != null && !(a[k] > 0 && a[k] <= 2)) e.push(`Assembly ${k} must be between 0 and 2 (BTU/h per sq ft per F).`);
    if (a.designDeltaF != null && !(a.designDeltaF > 0 && a.designDeltaF <= 120)) e.push("Assembly designDeltaF must be between 0 and 120 F.");
    if (a.slabEdgeF != null && !(a.slabEdgeF >= 0 && a.slabEdgeF <= 2)) e.push("Assembly slabEdgeF must be between 0 and 2 (BTU/h per ft of edge per F).");
    for (const [k, lo, hi] of /** @type {const} */ ([["ach50", 0, 40], ["nFactor", 5, 40], ["volumeCuFt", 100, 200000]])) if (a[k] != null && !(a[k] >= lo && a[k] <= hi)) e.push(`Assembly ${k} must be between ${lo} and ${hi}.`);
    if ((a.ach50 != null || a.nFactor != null || a.volumeCuFt != null) && !(a.ach50 != null && a.nFactor != null && a.volumeCuFt != null)) e.push("Air leakage needs all three of ach50 (blower-door result), nFactor (climate/height divisor) and volumeCuFt.");
    for (const [k, lo, hi] of /** @type {const} */ ([["ventFloorSqFt", 100, 50000], ["ventBedrooms", 0, 20], ["ventRecoveryEff", 0, 0.95]])) if (a[k] != null && !(a[k] >= lo && a[k] <= hi)) e.push(`Assembly ${k} must be between ${lo} and ${hi}.`);
    if (a.ventBedrooms != null && a.ventBedrooms >= 0 && a.ventBedrooms <= 20 && !Number.isInteger(a.ventBedrooms)) e.push("Assembly ventBedrooms must be a whole number of bedrooms.");
    if ((a.ventFloorSqFt != null) !== (a.ventBedrooms != null)) e.push("Ventilation needs both ventFloorSqFt (conditioned floor area) and ventBedrooms; ASHRAE 62.2 rate = 0.03 x floor area + 7.5 x (bedrooms + 1) cfm.");
    if (a.ventRecoveryEff != null && a.ventFloorSqFt == null) e.push("ventRecoveryEff (heat-recovery effectiveness) needs ventFloorSqFt and ventBedrooms.");
    if (a.heatingDegreeDays != null && !(a.heatingDegreeDays > 0 && a.heatingDegreeDays <= 15000)) e.push("Assembly heatingDegreeDays must be between 0 and 15000 (F-days, base 65).");
    if (a.heatingSystems != null) {
      if (!Array.isArray(a.heatingSystems)) e.push("Assembly heatingSystems is a list of {name, efficiency, unitBtu, pricePerUnit}.");
      else for (const s of a.heatingSystems) {
        if (!s || !(s.efficiency > 0 && s.efficiency <= 8)) e.push("Each heating system needs an efficiency above 0 and at most 8 (AFUE as a fraction, e.g. 0.95, or a heat pump's seasonal COP).");
        if (!s || !(s.unitBtu > 0)) e.push("Each heating system needs unitBtu, the heat in one priced unit of fuel (BTU per kWh, therm, gallon or cubic foot).");
        if (!s || !(s.pricePerUnit >= 0)) e.push("Each heating system needs pricePerUnit, the price of one unit of fuel.");
      }
    }
    if (a.assumedFramingFraction != null && !(a.assumedFramingFraction > 0 && a.assumedFramingFraction < 0.6)) e.push("Assembly assumedFramingFraction must be between 0 and 0.6.");
  }
  const a = d.attic;
  if (a) {
    if (a.rValue != null && !(a.rValue >= 10 && a.rValue <= 80)) e.push("Attic R-value must be between 10 and 80.");
    if (a.rPerInch != null && !(a.rPerInch >= 1 && a.rPerInch <= 8)) e.push("Attic R per inch must be between 1 and 8 (read it from the bag's coverage chart).");
    if (a.bagCuFt != null && !(a.bagCuFt > 0 && a.bagCuFt <= 200)) e.push("Attic bag volume must be between 0 and 200 cubic feet.");
    if (a.heel != null && !(a.heel >= 1 && a.heel <= 30)) e.push("Attic heel height must be between 1 and 30 inches (the clear height above the top plate at the eave).");
    if (a.ceiling != null && !Array.isArray(a.ceiling)) e.push("Attic ceiling is a list of {width, depth} rectangles (inches).");
    else for (const c of a.ceiling || []) if (!(c && c.width > 0 && c.depth > 0)) e.push("Each attic ceiling rectangle needs a positive width and depth (inches).");
  }
  return e;
}

/**
 * Loose-fill (blown) attic insulation over flat ceilings: depth = target R / R per inch,
 * volume = area x depth. Bags are counted only when the label's bag volume is typed.
 * @param {Attic} a
 * @param {number} waste
 * @param {{ ceiling?: { width: number, depth: number }[] } | undefined} drywall
 * @param {any} roof
 */
function layoutAttic(a, waste, drywall, roof) {
  const rects = a.ceiling?.length ? a.ceiling : drywall?.ceiling?.length ? drywall.ceiling : null;
  const fromRoof = !rects && roof && roof.width > 0 && roof.length > 0;
  const areaSqIn = rects ? rects.reduce((s, c) => s + c.width * c.depth, 0) : fromRoof ? roof.width * roof.length : 0;
  if (!(areaSqIn > 0)) return { ok: false, errors: ["Attic insulation needs a ceiling area: attic.ceiling, drywall.ceiling or a roof footprint."] };
  const rValue = a.rValue ?? 38, rPerInch = a.rPerInch ?? 2.5;
  const depthIn = rValue / rPerInch;
  const sqFt = areaSqIn / 144;
  let cuFt = (sqFt * depthIn) / 12 * (1 + waste);
  let eave = null;
  if (a.heel != null) {
    if (!(roof && roof.width > 0 && roof.length > 0 && roof.pitch > 0)) return { ok: false, errors: ["Eave compression needs a plan `roof` (width, length and pitch)."] };
    // clear height under the roof at x from the wall = heel + x * pitch / 12; the fill is squeezed where that is below the settled depth
    const run = depthIn > a.heel ? Math.min((depthIn - a.heel) * 12 / roof.pitch, roof.width / 2) : 0;
    const d0 = Math.max(0, depthIn - a.heel), d1 = Math.max(0, d0 - run * roof.pitch / 12);
    const lostSqIn = 2 * roof.length * run * (d0 + d1) / 2; // trapezoid of missing fill along each eave
    const lostCuFt = lostSqIn / 1728 * (1 + waste);
    eave = { heel: a.heel, pitch: roof.pitch, runIn: run, bandSqFt: 2 * run * roof.length / 144, lostCuFt, energyHeelIn: depthIn };
    cuFt -= lostCuFt;
  }
  const bags = a.bagCuFt ? Math.ceil(cuFt / a.bagCuFt - 1e-9) : null;
  let baffles = null;
  if (a.baffles) {
    if (!(roof && roof.length > 0)) return { ok: false, errors: ["Eave baffles need a plan `roof` (its length and rafter or truss spacing give the bays)."] };
    // one baffle per bay between neighbouring rafters or trusses, on both eaves of a gable (the ridge-parallel sides)
    const spacing = roofSpacing(roof); // as roof.mjs lays them: trusses default to 24 in, rafters to 16 (red team 2026-12-01)
    const bays = Math.ceil(roof.length / spacing - 1e-9);
    const baffleWidth = a.baffleWidth ?? 22.5; // vent chutes are sold to fit a 24 in o.c. bay (22.5 in clear between 1.5 in framing); a wider bay needs two
    const perEave = bays * Math.ceil((spacing - 1.5) / baffleWidth - 1e-9);
    baffles = { bays, perEave, count: 2 * perEave, spacing, baffleWidth, baffleLength: a.baffleLength ?? 48 };
  }
  return {
    ok: true, errors: [], source: rects ? "ceiling rectangles" : "roof footprint (eaves not netted off)", sqFt, rValue, rPerInch,
    rPerInchAssumed: a.rPerInch == null, depthIn, cuFt, eave, bagCuFt: a.bagCuFt ?? null, bags,
    cost: bags != null && a.price != null ? bags * a.price : null, price: a.price ?? null, baffles,
  };
}

/**
 * @param {Insulation} d
 * @param {{ defaultHeaderHeight: number, walls: any[] }} plan
 * @param {{ walls: any[] }} result the takeoff result (members placed per wall)
 */
export function layoutInsulation(d, plan, result) {
  if (!plan || typeof plan !== "object" || !result || typeof result !== "object" || !Array.isArray(result.walls)) {
    throw new TypeError("layoutInsulation needs a plan and a takeoff result with a walls list");
  }
  let full = layoutWalls(d, plan, result);
  if (!full.ok) return full;
  if (d.rim) {
    const rim = layoutRim(d, /** @type {any} */ (plan).floor);
    if (!rim.ok) return { ...full, ok: false, errors: rim.errors };
    full = { ...full, rim };
  }
  if (!d.attic) return full;
  const attic = layoutAttic(d.attic, d.waste ?? 0.05, /** @type {any} */ (plan).drywall, /** @type {any} */ (plan).roof);
  if (!attic.ok) return { ...full, ok: false, errors: attic.errors };
  const withAttic = { ...full, attic };
  if (withAttic.assembly?.heat) addCeilingHeat(withAttic.assembly, attic);
  return withAttic;
}

/**
 * Adds the flat ceiling under the attic to the shell's conduction. R is `assembly.ceilingR` (whole ceiling,
 * typed) or, with `ceilingFromAttic`, the attic fill's R plus the wall's film and drywall layers. Joist
 * bridging is not modelled, so the ceiling is a little better than real; the wall figures are untouched.
 * @param {any} e assembly result @param {any} attic
 */
function addCeilingHeat(e, attic) {
  const a = e.settings, h = e.heat;
  const r = a.ceilingR ?? (a.ceilingFromAttic ? attic.rValue + e.layersR : null);
  if (r == null) return;
  const ceilingUA = attic.sqFt / r;
  h.ceilingSqFt = attic.sqFt; h.ceilingR = r; h.ceilingUA = ceilingUA;
  h.wallUA = h.ua; h.ua += ceilingUA;
  if (a.designDeltaF != null) h.designBtuh = h.ua * a.designDeltaF;
  if (a.heatingDegreeDays != null) h.annualKBtu = (h.ua * 24 * a.heatingDegreeDays) / 1000;
  h.systems = heatingCosts(h.annualKBtu, a.heatingSystems);
}

/**
 * Yearly fuel and cost to deliver the seasonal heat through each typed system: units = heat / (efficiency x
 * BTU per unit), cost = units x typed price. No fuel price or efficiency is shipped.
 * @param {number | null} annualKBtu @param {any[] | undefined} systems
 */
function heatingCosts(annualKBtu, systems) {
  if (annualKBtu == null || !systems?.length) return null;
  return systems.map((s, i) => {
    const units = (annualKBtu * 1000) / (s.efficiency * s.unitBtu);
    return { name: s.name || `system ${i + 1}`, units, cost: units * s.pricePerUnit };
  });
}

/**
 * Rim joist bays: the rim board runs the floor's width at the front and back, so each side's cavity is the
 * width x joist depth less the joist ends that butt it. Counted with the wall bags' coverage and waste.
 * @param {Insulation} d
 * @param {any} floor
 */
function layoutRim(d, floor) {
  if (!floor || floor.rim === false) return { ok: false, errors: ["Rim joist insulation needs a plan floor with a rim board."] };
  const depth = /** @type {Record<string, number>} */ (DEPTH)[floor.joist];
  if (!depth) return { ok: false, errors: [`Unknown joist size ${floor.joist}.`] };
  const ends = joistCentres(floor.width, floor.spacing ?? 16).length;
  const sideSqIn = floor.width * depth - ends * THICK * depth;
  const sqFt = (2 * sideSqIn) / 144;
  const waste = d.waste ?? 0.05, bag = d.bagSqFt ?? 88;
  const bags = Math.ceil((sqFt * (1 + waste)) / bag - 1e-9);
  return { ok: true, errors: [], sqFt, joistDepthIn: depth, bags, cost: d.price != null ? bags * d.price : null, price: d.price ?? null };
}

/**
 * Effective whole-wall R by the parallel-path method, with the framing fraction measured from the
 * members placed (framed area / opaque area, per wall) beside the usual 25% guess. Opaque wall only:
 * windows and doors are not in it. Each path adds its layers in series; the paths combine by area.
 * @param {{ id: string, size: string, framingFraction: number, opaqueSqFt: number }[]} walls
 * @param {Insulation} d
 */
function effectiveR(walls, d) {
  const a = { ...ASSEMBLY, .../** @type {Assembly} */ (typeof d.assembly === "object" ? d.assembly : {}) };
  const layers = a.insideFilmR + a.outsideFilmR + a.drywallR + a.sheathingR + a.continuousR;
  /** @param {number} depth @param {number} cavR @param {number} f */
  const wallR = (depth, cavR, f) => 1 / ((1 - f) / (layers + cavR) + f / (layers + depth * a.framingRPerInch));
  let area = 0, uA = 0, uAssumedA = 0, nominalUA = 0;
  const bySize = new Map();
  for (const w of walls) {
    const depth = /** @type {Record<string, number>} */ (SIZE_DEPTH)[w.size];
    const cavR = d.rValue ?? /** @type {Record<string, number>} */ (DEFAULT_R)[w.size];
    if (!depth || cavR == null || !(w.opaqueSqFt > 0)) continue;
    const r = wallR(depth, cavR, w.framingFraction);
    const rAssumed = wallR(depth, cavR, a.assumedFramingFraction);
    area += w.opaqueSqFt; uA += w.opaqueSqFt / r; uAssumedA += w.opaqueSqFt / rAssumed; nominalUA += w.opaqueSqFt / (layers + cavR);
    const g = bySize.get(w.size) || { size: w.size, nominalCavityR: cavR, opaqueSqFt: 0, framedSqFt: 0 };
    g.opaqueSqFt += w.opaqueSqFt; g.framedSqFt += w.opaqueSqFt * w.framingFraction;
    bySize.set(w.size, g);
  }
  if (!(area > 0)) return null;
  const sizes = [...bySize.values()].map((g) => {
    const f = g.framedSqFt / g.opaqueSqFt, depth = /** @type {Record<string, number>} */ (SIZE_DEPTH)[g.size];
    return { size: g.size, nominalCavityR: g.nominalCavityR, framingFraction: f, effectiveR: wallR(depth, g.nominalCavityR, f), effectiveRAtAssumed: wallR(depth, g.nominalCavityR, a.assumedFramingFraction), clearWallR: layers + g.nominalCavityR };
  });
  return { layersR: layers, assumedFramingFraction: a.assumedFramingFraction, effectiveR: area / uA, effectiveRAtAssumed: area / uAssumedA, clearWallR: area / nominalUA, opaqueSqFt: area, sizes, settings: a };
}

/**
 * Conduction through the wall shell: UA = opaque area / effective R + window and door areas x typed
 * U-factors. Only the figures the user types produce a number (no climate or window is assumed);
 * design load = UA x design temperature difference, annual energy = UA x 24 x heating degree-days.
 * Walls only: roof, floor, air leakage and ventilation are not in it.
 * @param {any} e @param {Insulation} d @param {any} plan
 */
function heatLoss(e, d, plan) {
  const a = e.settings;
  let win = 0, door = 0;
  // Interior doors (in sheathed:false partitions) are not in the shell.
  for (const w of plan.walls || []) if (w.sheathed !== false) for (const o of w.openings || []) {
    const sq = (o.width * o.height) / 144;
    if (o.kind === "door") door += sq; else win += sq;
  }
  const opaqueUA = e.opaqueSqFt / e.effectiveR;
  const winUA = a.windowU != null ? win * a.windowU : null, doorUA = a.doorU != null ? door * a.doorU : null;
  const complete = (win === 0 || winUA != null) && (door === 0 || doorUA != null);
  // Slab edge: typed F-factor x exterior wall length (walls not marked sheathed:false). No table is shipped.
  let edgeFt = 0;
  for (const w of plan.walls || []) if (w.sheathed !== false) edgeFt += w.length / 12;
  const slabEdgeUA = a.slabEdgeF != null ? a.slabEdgeF * edgeFt : null;
  // Air leakage: natural ACH = ACH50 / N (typed); sensible load 0.018 BTU/h per cu ft per F (air density x specific heat).
  const achNat = a.ach50 != null ? a.ach50 / /** @type {number} */ (a.nFactor) : null;
  const infiltrationUA = achNat != null ? 0.018 * /** @type {number} */ (a.volumeCuFt) * achNat : null;
  // Mechanical ventilation: ASHRAE 62.2 whole-house rate, sensible load 1.08 BTU/h per cfm per F, less typed heat-recovery effectiveness.
  const ventCfm = a.ventFloorSqFt != null ? 0.03 * a.ventFloorSqFt + 7.5 * (/** @type {number} */ (a.ventBedrooms) + 1) : null;
  const ventilationUA = ventCfm != null ? 1.08 * ventCfm * (1 - (a.ventRecoveryEff ?? 0)) : null;
  const ua = opaqueUA + (winUA ?? 0) + (doorUA ?? 0) + (slabEdgeUA ?? 0) + (infiltrationUA ?? 0) + (ventilationUA ?? 0);
  return {
    achNat, infiltrationUA, ventCfm, ventilationUA,
    slabEdgeFt: a.slabEdgeF != null ? edgeFt : null, slabEdgeUA,
    windowSqFt: win, doorSqFt: door, opaqueUA, windowUA: winUA, doorUA, ua, complete,
    designBtuh: a.designDeltaF != null ? ua * a.designDeltaF : null,
    annualKBtu: a.heatingDegreeDays != null ? (ua * 24 * a.heatingDegreeDays) / 1000 : null,
    systems: heatingCosts(a.heatingDegreeDays != null ? (ua * 24 * a.heatingDegreeDays) / 1000 : null, a.heatingSystems),
  };
}

/** @param {Insulation} d @param {any} plan @param {any} result */
function layoutWalls(d, plan, result) {
  const errors = validateInsulation(d);
  if (errors.length) return { ok: false, errors };
  const waste = d.waste ?? 0.05;
  const bag = d.bagSqFt ?? 88;
  const walls = [];
  /** @type {Map<string, number>} */
  const bySize = new Map();
  let framedSqIn = 0, panelSqIn = 0, openSqIn = 0;
  /** @type {any[]} */
  const partitions = [];
  for (const rw of result.walls) {
    const pw = plan.walls.find((/** @type {any} */ w) => w.id === rw.id) || {};
    const size = rw.stud || "2x4";
    // A sheathed:false wall is an interior partition: no inside-outside heat flow, so it is left out of the
    // shell (bags, effective R, heat loss) unless `partitions: true` asks for its cavities too (sound batts),
    // which are then counted in their own row and never in the effective R or heat loss.
    const interior = pw.sheathed === false;
    if (interior && !d.partitions) continue;
    let top = 0;
    for (const m of rw.members) top = Math.max(top, m.y + m.h);
    const panel = rw.length * top;
    const framed = rw.members.reduce((/** @type {number} */ s, /** @type {any} */ m) => s + m.w * m.h, 0);
    const ro = (pw.openings || []).reduce((/** @type {number} */ s, /** @type {any} */ o) => s + o.width * o.height, 0);
    const cavity = Math.max(0, panel - framed - ro);
    if (interior) { partitions.push({ id: rw.id, size, cavitySqFt: cavity / 144 }); continue; }
    panelSqIn += panel; framedSqIn += framed; openSqIn += ro;
    bySize.set(size, (bySize.get(size) || 0) + cavity);
    const opaque = framed + cavity; // panel less rough openings
    walls.push({ id: rw.id, size, cavitySqFt: cavity / 144, framingShare: panel > 0 ? framed / panel : 0, framingFraction: opaque > 0 ? framed / opaque : 0, opaqueSqFt: opaque / 144 });
  }
  const sizes = [...bySize.entries()].map(([size, sq]) => {
    const sqFt = sq / 144;
    const r = d.rValue ?? DEFAULT_R[/** @type {"2x4"|"2x6"} */ (size)] ?? null;
    return { size, cavitySqFt: sqFt, rValue: r, bags: Math.ceil((sqFt * (1 + waste)) / bag - 1e-9) };
  });
  const partitionSqFt = partitions.reduce((s, x) => s + x.cavitySqFt, 0);
  const partitionBags = d.partitions ? Math.ceil((partitionSqFt * (1 + waste)) / bag - 1e-9) : 0;
  const bags = sizes.reduce((s, x) => s + x.bags, 0) + partitionBags;
  const assembly = d.assembly ? effectiveR(walls, d) : null;
  if (assembly) assembly.heat = heatLoss(assembly, d, plan);
  return {
    ok: true, errors: [], walls, sizes, bags, assembly, bagSqFt: bag, waste,
    partitions: d.partitions ? { walls: partitions, cavitySqFt: partitionSqFt, bags: partitionBags } : null,
    cavitySqFt: sizes.reduce((s, x) => s + x.cavitySqFt, 0),
    framingShare: panelSqIn > 0 ? framedSqIn / panelSqIn : 0,
    openingSqFt: openSqIn / 144,
    cost: d.price != null ? bags * d.price : null, price: d.price ?? null,
  };
}

/** @param {any} d */
export function insulationText(d) {
  const l = [];
  l.push(`  ${d.bags} bags at ${d.bagSqFt} sq ft (${d.cavitySqFt.toFixed(0)} sq ft of open cavity plus ${(100 * d.waste).toFixed(0)}% waste; framing takes ${(100 * d.framingShare).toFixed(1)}% of the wall panels)`);
  for (const s of d.sizes) l.push(`    ${s.size} cavities: ${s.cavitySqFt.toFixed(0)} sq ft, R-${s.rValue ?? "?"} -> ${s.bags} bags`);
  if (d.partitions) l.push(`    interior partitions (sound batts): ${d.partitions.cavitySqFt.toFixed(0)} sq ft -> ${d.partitions.bags} bags; not in the effective R or heat loss`);
  else l.push("    exterior walls only: walls marked as partitions (no sheathing) are left out; set partitions to fill them too");
  if (d.cost != null) l.push(`  bags at ${d.price} each: ${d.cost.toFixed(2)}`);
  const e = d.assembly;
  if (e) {
    l.push(`  Effective wall R (parallel path, opaque wall only, ${e.opaqueSqFt.toFixed(0)} sq ft): R-${e.effectiveR.toFixed(1)} from the framing as placed; R-${e.effectiveRAtAssumed.toFixed(1)} if ${(100 * e.assumedFramingFraction).toFixed(0)}% framing were assumed; R-${e.clearWallR.toFixed(1)} through the cavity alone (no framing)`);
    for (const s of e.sizes) l.push(`    ${s.size}: framing is ${(100 * s.framingFraction).toFixed(1)}% of the opaque wall; R-${s.nominalCavityR} cavity gives R-${s.effectiveR.toFixed(1)} (clear-wall R-${s.clearWallR.toFixed(1)}); layers outside the cavity add R-${e.layersR.toFixed(2)}`);
    const h = e.heat;
    if (h) {
      l.push(`  Wall heat loss (conduction): UA ${h.ua.toFixed(1)} BTU/h per F = opaque ${h.opaqueUA.toFixed(1)}${h.windowUA != null ? ` + windows ${h.windowUA.toFixed(1)} (${h.windowSqFt.toFixed(0)} sq ft)` : ""}${h.doorUA != null ? ` + doors ${h.doorUA.toFixed(1)} (${h.doorSqFt.toFixed(0)} sq ft)` : ""}${h.complete ? "" : ` (INCOMPLETE: type windowU/doorU for the ${h.windowUA == null && h.windowSqFt > 0 ? `${h.windowSqFt.toFixed(0)} sq ft of windows` : ""}${h.windowUA == null && h.windowSqFt > 0 && h.doorUA == null && h.doorSqFt > 0 ? " and " : ""}${h.doorUA == null && h.doorSqFt > 0 ? `${h.doorSqFt.toFixed(0)} sq ft of doors` : ""}; they are left out)`}`);
      if (h.slabEdgeUA != null) l.push(`    Slab edge: ${h.slabEdgeFt.toFixed(1)} ft of exterior wall x F-factor ${e.settings.slabEdgeF} adds ${h.slabEdgeUA.toFixed(1)} (the F-factor is the one you typed from your code table)`);
      if (h.infiltrationUA != null) l.push(`    Air leakage: ${e.settings.ach50} ACH50 / N ${e.settings.nFactor} = ${h.achNat.toFixed(2)} natural air changes per hour x ${e.settings.volumeCuFt} cu ft x 0.018 adds ${h.infiltrationUA.toFixed(1)}${h.ventilationUA != null ? "" : "; mechanical ventilation is not in it"}`);
      if (h.ventilationUA != null) l.push(`    Ventilation: ASHRAE 62.2 rate ${h.ventCfm.toFixed(1)} cfm (0.03 x ${e.settings.ventFloorSqFt} sq ft + 7.5 x (${e.settings.ventBedrooms} + 1)) x 1.08${e.settings.ventRecoveryEff ? ` x (1 - ${e.settings.ventRecoveryEff} recovery)` : ""} adds ${h.ventilationUA.toFixed(1)}; a typed rate other than 62.2 is not read`);
      if (h.ceilingUA != null) l.push(`    Ceiling under the attic: ${h.ceilingSqFt.toFixed(0)} sq ft at R-${h.ceilingR.toFixed(1)} adds ${h.ceilingUA.toFixed(1)} (walls ${h.wallUA.toFixed(1)}); the totals below include it`);
      if (h.designBtuh != null) l.push(`    Design load through the ${h.ceilingUA != null ? "shell" : "walls"}: ${Math.round(h.designBtuh).toLocaleString("en-US")} BTU/h at ${e.settings.designDeltaF} F inside-outside`);
      if (h.annualKBtu != null) l.push(`    Seasonal conduction: ${Math.round(h.annualKBtu).toLocaleString("en-US")} kBTU at ${e.settings.heatingDegreeDays} heating degree-days (base 65 F)`);
      for (const y of h.systems || []) l.push(`    Heating cost, ${y.name}: ${y.units.toFixed(1)} units of fuel a year, ${y.cost.toFixed(2)} (efficiency and prices are the ones you typed)`);
      { const out = [h.ceilingUA != null ? null : "roof", "floor", h.infiltrationUA != null ? null : "air leakage", h.ventilationUA != null ? null : "ventilation"].filter(Boolean); l.push(`    Not in it: ${out.join(", ")}; so it is not a Manual J load. Window and door U-factors and the climate figures are the ones you typed.`); }
    }
    l.push("    Layer values are typical handbook figures you can replace (insulation.assembly); windows, doors, air leakage and compressed batts are not in it. Not an energy-code compliance check.");
  }
  if (d.rim) l.push(`  Rim joist bays: ${d.rim.sqFt.toFixed(0)} sq ft (front and back, ${d.rim.joistDepthIn} in deep, less joist ends) -> ${d.rim.bags} bags at the same coverage${d.rim.cost != null ? `, ${d.rim.cost.toFixed(2)}` : ""}`);
  const a = d.attic;
  if (a) {
    l.push(`  Attic (loose fill) over ${a.sqFt.toFixed(0)} sq ft, from ${a.source}: R-${a.rValue} at R-${a.rPerInch}/in${a.rPerInchAssumed ? " (assumed: read yours from the bag's coverage chart)" : ""} = ${a.depthIn.toFixed(1)} in settled depth, ${a.cuFt.toFixed(0)} cu ft with waste`);
    if (a.eave) l.push(`    Eave compression: with a ${a.eave.heel} in heel at ${a.eave.pitch}/12 the fill is squeezed under ${a.eave.energyHeelIn.toFixed(1)} in for the first ${a.eave.runIn.toFixed(1)} in from each wall (${a.eave.bandSqFt.toFixed(0)} sq ft in all), so that band stays below R-${a.rValue}; ${a.eave.lostCuFt.toFixed(0)} cu ft left out of the count. A raised (energy) heel of ${a.eave.energyHeelIn.toFixed(1)} in or more holds full depth to the wall.`);
    if (a.baffles) l.push(`    Eave baffles: ${a.baffles.count} (${a.baffles.bays} bays at ${a.baffles.spacing} in, both eaves, ${a.baffles.baffleLength} in chutes); keep them clear of the blown fill`);
    l.push(a.bags != null ? `    ${a.bags} bags at ${a.bagCuFt} cu ft${a.cost != null ? `, ${a.cost.toFixed(2)} at ${a.price} each` : ""}` : "    Bag count needs the label's cubic feet per bag (attic.bagCuFt); coverage charts list bags per 1,000 sq ft by R-value.");
  }
  l.push(`  Wall cavities${a ? " and the attic floor" : " only: attic"}, ${d.rim ? "" : "rim joists, "}${a ? "" : "ceiling joists "}and air sealing are not all counted; bag coverage and R-value are figures you type from the label.`);
  return l;
}
