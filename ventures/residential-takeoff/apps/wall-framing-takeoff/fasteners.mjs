// @ts-check
import { textNumberErrors } from "./numfields.mjs";
// Nail counts by connection, measured from the members the takeoff placed.
//
// Every number of nails per connection is a typed input with a default that is
// common framing practice (two end nails per stud end, plates face-nailed at
// 16 in, sheathing at 6 in on edges and 12 in in the field). The defaults are
// not read from a code table: check them against your code edition and
// engineer's nailing schedule. The tool counts connections; it does not size
// nails, pick a nail type or check shear capacity.

const DEFAULTS = {
  studEndNails: 2, // per stud, king, jack, cripple, backing end
  plateSpacing: 16, // in: bottom plate to floor, cap plate to top plate (face nails)
  jackSpacing: 12, // in: jack to king, face nails in one row
  backingSpacing: 24, // in: corner and tee backing studs to the stud beside
  headerEndNails: 2, // per header ply end, through the king
  headerRows: 2, // rows of face nails joining header plies
  headerSpacing: 16, // in
  sillEndNails: 2, // per rough sill end
  blockingEndNails: 2, // per blocking piece end (blocking and fire blocking between studs, ladder blocking at tees)
  edgeSpacing: 6, // in: sheathing nails on panel edges
  fieldSpacing: 12, // in: sheathing nails on intermediate studs
  waste: 0.1,
};

/**
 * holdDowns counts hardware pieces only: `wallEnds` puts one at each end of every wall, `openingMinWidth` (in) puts one on each side of
 * every opening at least that wide. Which walls and openings need them is the engineer's call; this multiplies the typed rule.
 * @typedef {{ wallEnds?: boolean, openingMinWidth?: number | null, price?: number }} HoldDowns
 * rafterTies counts one tie per rafter or jack rafter at its eave bearing (two per truss, one at each wall) when the roof is in the takeoff;
 * `perBearing` (1 to 2) is how many ties the engineer's schedule puts on each bearing.
 * @typedef {{ perBearing?: number, price?: number }} RafterTies
 * plateStraps counts steel straps across wall plate joints: `topJoints` one per top-plate joint and `capJoints` one per cap-plate joint (both default on),
 * `plateTies` adds the single-top-plate ties the walls already note (default on); `perJoint` is how many straps the engineer's schedule puts on each.
 * @typedef {{ topJoints?: boolean, capJoints?: boolean, plateTies?: boolean, perJoint?: number, price?: number }} PlateStraps
 * wallBracing counts diagonal wall braces (let-in 1x4 or metal T-braces) as a typed rule: every wall at least `minWallLength` in long (default 48)
 * gets ceil(length / `spacing`) braces (default 300 in, so a 40 ft wall gets 2), each running from plate to plate at `angle` degrees from
 * horizontal (default 45), so a brace is wall height / sin(angle) long. Which walls are braced wall lines and the bracing method are the engineer's call.
 * `nailsPerBrace` (default 0, off) adds the nails driven through each brace into the framing nail total, as a typed count per brace.
 * `pricePerFoot` prices let-in lumber braces by the linear foot instead of `price` each (`price` wins if both are typed).
 * @typedef {{ spacing?: number, minWallLength?: number, angle?: number, price?: number, pricePerFoot?: number, nailsPerBrace?: number }} WallBracing
 * roofNails (opt-in, `true` or an object) adds the roof framing nails to the nail total from typed counts: `rafterToPlate` toenails where each rafter or jack
 * rafter (main roof and wings) bears on the wall plate (default 3), `rafterToRidge` nails where each common rafter meets the ridge (default 3) and
 * `collarTieEnd` nails at each end of a collar tie (default 4). Trusses are a purchased line and carry their own internal connections; their bearing toenails are counted only when you type `trussToPlate` (default 0, off): that many nails at each of a truss's two bearings (hand arithmetic, 2026-11-06).
 * With a framed rake overhang in the roof (`roof.rakeFraming`: barge rafters and a ladder or lookouts), roofNails also counts the rake:
 * `rakeBlockEnd` nails at each end of every ladder block or lookout (through the barge at one end, through the end rafter or into the
 * rafter it reaches back to at the other; default 3), `lookoutToPlate` toenails where each lookout crosses the gable wall's top plate
 * (default 2) and `rafterToRidge` at each barge's ridge end. A barge's eave end rides on the fascia or sub-fascia: `bargeToFascia` nails
 * there per barge (through the fascia into the barge's end, or the barge into the sub-fascia) are counted only when typed (default 0, off).
 * The engineer's nailing schedule decides the real counts.
 * @typedef {{ rafterToPlate?: number, rafterToRidge?: number, collarTieEnd?: number, trussToPlate?: number, rakeBlockEnd?: number, lookoutToPlate?: number, bargeToFascia?: number }} RoofNails
 * rakeHangers (opt-in, `true` or an object) counts hangers for the rake's ladder blocks or lookouts: `perPiece` 1 (default) hangs each one
 * where it meets the inside rafter (the end rafter for a block, the rafter a lookout reaches back to), 2 at both ends (the barge end too).
 * Whether the rake is hung or only nailed is the framer's and engineer's call; this multiplies the typed rule.
 * @typedef {{ perPiece?: number, price?: number }} RakeHangers
 * @typedef {Partial<typeof DEFAULTS> & { nailsPerBox?: number, roofNails?: RoofNails | boolean, rakeHangers?: RakeHangers | boolean, price?: number, sheathing?: boolean, wallBracing?: WallBracing | boolean, holdDowns?: HoldDowns, rafterTies?: RafterTies | boolean, plateStraps?: PlateStraps | boolean }} Fasteners
 */

/** @param {Fasteners} d */
export function validateFasteners(d) {
  if (d == null || typeof d !== "object" || Array.isArray(d)) return ["Fastener settings are an object."];
  const e = textNumberErrors(d, ["studEndNails", "headerEndNails", "sillEndNails", "blockingEndNails", "headerRows", "plateSpacing", "jackSpacing", "backingSpacing", "headerSpacing", "fieldSpacing", "edgeSpacing", "waste", "nailsPerBox", "price"]);
  /** @param {string} k @param {number} lo @param {number} hi @param {string} what */
  const rng = (k, lo, hi, what) => { const v = /** @type {any} */ (d)[k]; if (v != null && !(v >= lo && v <= hi)) e.push(`${what} must be between ${lo} and ${hi}.`); };
  rng("studEndNails", 1, 6, "Nails per stud end");
  rng("headerEndNails", 1, 6, "Nails per header ply end");
  rng("sillEndNails", 1, 6, "Nails per sill end");
  rng("blockingEndNails", 1, 6, "Nails per blocking end");
  rng("headerRows", 1, 4, "Header nail rows");
  for (const k of ["plateSpacing", "jackSpacing", "backingSpacing", "headerSpacing", "fieldSpacing"]) rng(k, 3, 48, `Spacing ${k}`);
  rng("edgeSpacing", 2, 12, "Sheathing edge spacing");
  rng("waste", 0, 0.5, "Fastener waste");
  rng("nailsPerBox", 50, 20000, "Nails per box");
  rng("price", 0, 1e6, "Box price");
  for (const k of ["studEndNails", "headerEndNails", "sillEndNails", "blockingEndNails", "headerRows", "nailsPerBox"]) if (d[k] != null && !Number.isInteger(Number(d[k]))) e.push(`${k} is a whole number.`);
  const h = d.holdDowns;
  if (h != null) {
    if (typeof h !== "object") e.push("holdDowns must be an object with wallEnds, openingMinWidth and price.");
    else {
      const hv = /** @type {any} */ (h);
      if (hv.openingMinWidth != null && !(hv.openingMinWidth >= 6 && hv.openingMinWidth <= 600)) e.push("Hold-down opening width must be between 6 and 600.");
      if (hv.price != null && !(hv.price >= 0 && hv.price <= 1e6)) e.push("Hold-down price must be between 0 and 1000000.");
    }
  }
  const wb = d.wallBracing;
  if (wb != null && typeof wb === "object") {
    if (wb.spacing != null && !(wb.spacing >= 24 && wb.spacing <= 1200)) e.push("Brace spacing must be between 24 and 1200 inches.");
    if (wb.minWallLength != null && !(wb.minWallLength >= 12 && wb.minWallLength <= 1200)) e.push("Shortest braced wall must be between 12 and 1200 inches.");
    if (wb.angle != null && !(wb.angle >= 30 && wb.angle <= 60)) e.push("Brace angle must be between 30 and 60 degrees.");
    if (wb.nailsPerBrace != null && !(Number.isInteger(wb.nailsPerBrace) && wb.nailsPerBrace >= 0 && wb.nailsPerBrace <= 200)) e.push("Nails per brace must be a whole number from 0 to 200.");
    if (wb.price != null && !(wb.price >= 0 && wb.price <= 1e6)) e.push("Brace price must be between 0 and 1000000.");
    if (wb.pricePerFoot != null && !(wb.pricePerFoot >= 0 && wb.pricePerFoot <= 1e4)) e.push("Brace price per foot must be between 0 and 10000.");
  } else if (wb != null && typeof wb !== "boolean") e.push("wallBracing must be true or an object with spacing, minWallLength, angle and price.");
  const rn = d.roofNails;
  if (rn != null && typeof rn === "object") {
    for (const [k, w] of [["rafterToPlate", "Nails per rafter at the plate"], ["rafterToRidge", "Nails per rafter at the ridge"], ["collarTieEnd", "Nails per collar tie end"], ["trussToPlate", "Nails per truss bearing"], ["rakeBlockEnd", "Nails per rake block or lookout end"], ["lookoutToPlate", "Nails per lookout at the gable plate"], ["bargeToFascia", "Nails per barge at the fascia"]]) {
      const v = /** @type {any} */ (rn)[k];
      if (v != null && !(Number.isInteger(v) && v >= 0 && v <= 20)) e.push(`${w} must be a whole number from 0 to 20.`);
    }
  } else if (rn != null && typeof rn !== "boolean") e.push("roofNails must be true or an object with rafterToPlate, rafterToRidge, collarTieEnd, trussToPlate, rakeBlockEnd, lookoutToPlate and bargeToFascia.");
  const rh = d.rakeHangers;
  if (rh != null && typeof rh === "object" && !Array.isArray(rh)) {
    if (rh.perPiece != null && ![1, 2].includes(rh.perPiece)) e.push("Rake hangers per block or lookout must be 1 or 2.");
    if (rh.price != null && !(typeof rh.price === "number" && rh.price >= 0 && rh.price <= 1e6)) e.push("Rake hanger price must be between 0 and 1000000.");
  } else if (rh != null && typeof rh !== "boolean") e.push("rakeHangers must be true or an object with perPiece and price.");
  const rt = d.rafterTies;
  if (rt != null && typeof rt === "object") {
    if (rt.perBearing != null && ![1, 2].includes(rt.perBearing)) e.push("Ties per bearing must be 1 or 2.");
    if (rt.price != null && !(rt.price >= 0 && rt.price <= 1e6)) e.push("Rafter tie price must be between 0 and 1000000.");
  } else if (rt != null && typeof rt !== "boolean") e.push("rafterTies must be true or an object with perBearing and price.");
  const ps = d.plateStraps;
  if (ps != null && typeof ps === "object") {
    if (ps.perJoint != null && ![1, 2].includes(ps.perJoint)) e.push("Straps per joint must be 1 or 2.");
    if (ps.price != null && !(ps.price >= 0 && ps.price <= 1e6)) e.push("Plate strap price must be between 0 and 1000000.");
  } else if (ps != null && typeof ps !== "boolean") e.push("plateStraps must be true or an object with topJoints, capJoints, plateTies, perJoint and price.");
  return e;
}

/** nails along a run of `len` inches at `sp` spacing, one at each end: ceil(len/sp) + 1 */
const along = (/** @type {number} */ len, /** @type {number} */ sp) => Math.ceil(len / sp - 1e-9) + 1;

/**
 * @param {Fasteners} d
 * @param {{ studSpacing?: number, walls?: any[] }} plan
 * @param {{ walls: any[], sheathing?: any }} result the takeoff result (members placed per wall)
 */
export function layoutFasteners(d, plan, result) {
  if (!plan || typeof plan !== "object" || !result || typeof result !== "object" || !Array.isArray(result.walls)) {
    throw new TypeError("layoutFasteners needs a plan and a takeoff result with a walls list");
  }
  const errors = validateFasteners(d);
  if (errors.length) return { ok: false, errors };
  const c = { ...DEFAULTS, ...Object.fromEntries(Object.entries(d).filter(([, v]) => v != null)) };
  /** @type {Map<string, { nails: number, rule: string }>} */
  const conn = new Map();
  /** @type {{ id: string, nails: number }[]} */
  const walls = [];
  /** @param {string} name @param {number} n @param {string} rule */
  const add = (name, n, rule) => { const o = conn.get(name) || { nails: 0, rule }; o.nails += n; conn.set(name, o); return n; };
  for (const w of result.walls) {
    let total = 0;
    /** @type {Map<string, number>} */
    const plies = new Map();
    for (const m of w.members) {
      const len = m.orient === "v" ? m.h : m.w;
      if (m.kind === "stud" || m.kind === "cripple" || m.kind === "king") total += add("Stud, king and cripple ends", 2 * c.studEndNails, `${c.studEndNails} end nails at each end`);
      else if (m.kind === "jack") {
        total += add("Stud, king and cripple ends", 2 * c.studEndNails, `${c.studEndNails} end nails at each end`);
        total += add("Jack to king", along(len, c.jackSpacing), `face nails at ${c.jackSpacing} in, one row`);
      } else if (m.kind === "corner" || m.kind === "tee") total += add("Corner and tee backing", along(len, c.backingSpacing), `face nails at ${c.backingSpacing} in`);
      else if (m.kind === "blocking") total += add("Blocking ends", 2 * c.blockingEndNails, `${c.blockingEndNails} nails at each end, between studs`);
      else if (m.kind === "sill") total += add("Rough sills", 2 * c.sillEndNails, `${c.sillEndNails} end nails at each end`);
      else if (m.kind === "header") {
        total += add("Header ends", 2 * c.headerEndNails, `${c.headerEndNails} nails per ply end, through the king`);
        plies.set(m.label, (plies.get(m.label) || 0) + 1);
        if ((plies.get(m.label) || 0) > 1) total += add("Header plies together", c.headerRows * along(len, c.headerSpacing), `${c.headerRows} rows at ${c.headerSpacing} in`);
      } else if (m.kind === "plate") {
        if (m.label === "bottom plate") total += add("Bottom plate to floor", along(len, c.plateSpacing), `face nails at ${c.plateSpacing} in`);
        else if (m.label === "cap plate") total += add("Cap plate to top plate", along(len, c.plateSpacing), `face nails at ${c.plateSpacing} in`);
      }
    }
    walls.push({ id: w.id, nails: total });
  }
  const sh = d.sheathing === false ? null : result.sheathing;
  if (sh?.walls) {
    const sp = plan.studSpacing ?? 16, eps = 1e-6;
    for (const sw of sh.walls) {
      let n = 0;
      for (const p of sw.panels) {
        const edge = Math.ceil((2 * (p.width + p.height)) / c.edgeSpacing - 1e-9);
        let lines = 0;
        for (let k = Math.floor(p.x0 / sp) + 1; k * sp < p.x1 - eps; k++) if (k * sp > p.x0 + eps) lines++;
        n += edge + lines * Math.ceil(p.height / c.fieldSpacing - 1e-9);
      }
      add("Sheathing nails", n, `edges at ${c.edgeSpacing} in, intermediate studs at ${c.fieldSpacing} in`);
      const row = walls.find((x) => x.id === sw.id);
      if (row) row.nails += n; else walls.push({ id: sw.id, nails: n });
    }
  }
  /** @type {any} */
  let holdDowns = null;
  const hd = d.holdDowns;
  if (hd && (hd.wallEnds || hd.openingMinWidth != null)) {
    const planWalls = /** @type {any[]} */ ((/** @type {any} */ (plan)).walls || []);
    let ends = 0, openings = 0;
    for (const w of result.walls) {
      if (hd.wallEnds) ends += 2;
      if (hd.openingMinWidth != null) openings += 2 * (planWalls.find((x) => x.id === w.id)?.openings || []).filter((o) => o.width >= /** @type {number} */ (hd.openingMinWidth)).length;
    }
    const count = ends + openings;
    holdDowns = { wallEnds: ends, openingSides: openings, count, price: hd.price ?? null, cost: hd.price != null ? count * hd.price : null };
  }
  /** @type {any} */
  let wallBracing = null;
  if (d.wallBracing) {
    const wb = typeof d.wallBracing === "object" ? d.wallBracing : {};
    const nb = wb.nailsPerBrace ?? 0, spacing = wb.spacing ?? 300, minLen = wb.minWallLength ?? 48, angle = wb.angle ?? 45;
    let count = 0, inches = 0, braced = 0;
    for (const w of result.walls) {
      if (!(w.length >= minLen - 1e-9)) continue;
      const n = Math.ceil(w.length / spacing - 1e-9), len = w.height / Math.sin((angle * Math.PI) / 180);
      count += n; inches += n * len; braced++;
      if (nb > 0) { add("Wall braces", n * nb, `${nb} nails per brace`); const row = walls.find((x) => x.id === w.id); if (row) row.nails += n * nb; }
    }
    wallBracing = { walls: braced, spacing, minWallLength: minLen, angle, count, feet: inches / 12, price: wb.price ?? null, pricePerFoot: wb.pricePerFoot ?? null, cost: wb.price != null ? count * wb.price : wb.pricePerFoot != null ? (inches / 12) * wb.pricePerFoot : null };
  }
  /** @type {any} */
  let roofNails = null;
  /** @type {any} */
  let rakeNails = null;
  const rfr = /** @type {any} */ (result).roof;
  if (d.roofNails && rfr && rfr.ok !== false && rfr.trusses) {
    const tp = typeof d.roofNails === "object" ? d.roofNails.trussToPlate ?? 0 : 0, trusses = rfr.trusses.count ?? 0;
    if (tp && trusses) {
      add("Trusses to plate", trusses * 2 * tp, `${tp} toenails at each of ${trusses * 2} truss bearings`);
      roofNails = { trusses, trussBearings: trusses * 2, trussToPlate: tp, count: trusses * 2 * tp };
    }
  } else if (d.roofNails && rfr && rfr.ok !== false) {
    const rn = typeof d.roofNails === "object" ? d.roofNails : {};
    const plate = rn.rafterToPlate ?? 3, ridge = rn.rafterToRidge ?? 3, collar = rn.collarTieEnd ?? 4;
    const n = (a) => (Array.isArray(a) ? a.length : 0);
    const commons = n(rfr.rafters) + n(rfr.wingRafters), jacks = n(rfr.jacks) + n(rfr.wingJacks), ties = n(rfr.collarTies) + n(rfr.wingCollarTies);
    const bearings = commons + jacks;
    if (plate) add("Rafters to plate", bearings * plate, `${plate} toenails at each of ${bearings} rafter and jack bearings`);
    if (ridge) add("Rafters to ridge", commons * ridge, `${ridge} nails at each of ${commons} common rafter ends`);
    if (collar && ties) add("Collar tie ends", ties * 2 * collar, `${collar} nails at each end of ${ties} collar tie(s)`);
    roofNails = { commons, jacks, collarTies: ties, rafterToPlate: plate, rafterToRidge: ridge, collarTieEnd: collar, count: bearings * plate + commons * ridge + ties * 2 * collar };
    const barges = n(rfr.barges), pieces = Array.isArray(rfr.rakeBlocks) ? rfr.rakeBlocks : [];
    if (barges) {
      const blockEnd = rn.rakeBlockEnd ?? 3, toPlate = rn.lookoutToPlate ?? 2, toFascia = rn.bargeToFascia ?? 0;
      const blocks = pieces.filter((x) => x.kind === "rake ladder block").length, lookouts = pieces.filter((x) => x.kind === "rake lookout").length;
      const ends = (blocks + lookouts) * 2 * blockEnd, plates = lookouts * toPlate, tops = barges * ridge, feet = barges * toFascia;
      if (ends) add("Rake blocks and lookouts", ends, `${blockEnd} nails at each end of ${blocks + lookouts} ${lookouts ? (blocks ? "blocks and lookouts" : "lookouts") : "ladder blocks"}`);
      if (plates) add("Lookouts to gable plate", plates, `${toPlate} toenails where each of ${lookouts} lookouts crosses the gable wall`);
      if (tops) add("Barge rafters at the ridge", tops, `${ridge} nails at the ridge end of each of ${barges} barge rafters`);
      if (feet) add("Barge rafters at the fascia", feet, `${toFascia} nails at the eave end of each of ${barges} barge rafters`);
      rakeNails = { barges, blocks, lookouts, rakeBlockEnd: blockEnd, lookoutToPlate: toPlate, rafterToRidge: ridge, bargeToFascia: toFascia, count: ends + plates + tops + feet };
    }
  }
  /** @type {any} */
  let rakeHangers = null;
  const rakePieces = rfr && rfr.ok !== false && !rfr.trusses && Array.isArray(rfr.rakeBlocks) ? rfr.rakeBlocks.length : 0;
  if (d.rakeHangers && rakePieces) {
    const rh = typeof d.rakeHangers === "object" ? d.rakeHangers : {}, per = rh.perPiece ?? 1, count = rakePieces * per;
    rakeHangers = { pieces: rakePieces, perPiece: per, count, price: rh.price ?? null, cost: rh.price != null ? count * rh.price : null };
  }
  /** @type {any} */
  let rafterTies = null;
  if (d.rafterTies && /** @type {any} */ (result).roof?.ok !== false && /** @type {any} */ (result).roof) {
    const rt = typeof d.rafterTies === "object" ? d.rafterTies : {};
    const roof = /** @type {any} */ (result).roof, per = rt.perBearing ?? 1;
    const trusses = roof.trusses?.count ?? 0;
    const rafters = trusses ? 0 : (roof.rafters?.length || 0) + (roof.jacks?.length || 0) + (roof.wingRafters?.length || 0) + (roof.wingJacks?.length || 0);
    const bearings = trusses * 2 + rafters;
    const count = bearings * per;
    rafterTies = { trusses, rafters, bearings, perBearing: per, count, price: rt.price ?? null, cost: rt.price != null ? count * rt.price : null };
  }
  /** @type {any} */
  let plateStraps = null;
  if (d.plateStraps) {
    const ps = typeof d.plateStraps === "object" ? d.plateStraps : {}, per = ps.perJoint ?? 1;
    let top = 0, cap = 0, ties = 0;
    for (const w of result.walls) {
      if (ps.topJoints !== false) top += w.joints?.top?.length || 0;
      if (ps.capJoints !== false) cap += w.joints?.cap?.length || 0;
      if (ps.plateTies !== false) ties += w.plateTies || 0;
    }
    const count = (top + cap) * per + ties;
    plateStraps = { topJoints: top, capJoints: cap, plateTies: ties, perJoint: per, count, price: ps.price ?? null, cost: ps.price != null ? count * ps.price : null };
  }
  const connections = [...conn.entries()].map(([name, v]) => ({ name, ...v }));
  const total = connections.reduce((s, x) => s + x.nails, 0);
  const order = Math.ceil(total * (1 + c.waste) - 1e-9);
  const boxes = d.nailsPerBox ? Math.ceil(order / d.nailsPerBox - 1e-9) : null;
  const assumed = Object.keys(DEFAULTS).filter((k) => /** @type {any} */ (d)[k] == null);
  return {
    ok: true, errors: [], connections, walls, total, waste: c.waste, order,
    nailsPerBox: d.nailsPerBox ?? null, boxes, price: d.price ?? null,
    cost: boxes != null && d.price != null ? boxes * d.price : null,
    sheathingCounted: !!sh?.walls, assumed, holdDowns, wallBracing, roofNails, rakeNails, rakeHangers, rafterTies, plateStraps,
  };
}

/** @param {any} d */
export function fastenerText(d) {
  const l = [];
  l.push(`  ${d.total} nails counted; ${d.order} to buy with ${(100 * d.waste).toFixed(0)}% waste${d.boxes != null ? `, ${d.boxes} box(es) of ${d.nailsPerBox}${d.cost != null ? `, ${d.cost.toFixed(2)} at ${d.price} each` : ""}` : " (add nailsPerBox from the label for a box count)"}`);
  for (const x of d.connections) l.push(`    ${String(x.nails).padStart(6)}  ${x.name} (${x.rule})`);
  if (d.holdDowns) l.push(`  ${d.holdDowns.count} hold-down(s): ${d.holdDowns.wallEnds} at wall ends, ${d.holdDowns.openingSides} beside wide openings${d.holdDowns.cost != null ? `, ${d.holdDowns.cost.toFixed(2)} at ${d.holdDowns.price} each` : ""}`);
  if (d.wallBracing) l.push(`  ${d.wallBracing.count} wall brace(s) at ${d.wallBracing.angle} degrees (${d.wallBracing.feet.toFixed(0)} ft of brace) on ${d.wallBracing.walls} wall(s) at least ${d.wallBracing.minWallLength} in long, one per ${d.wallBracing.spacing} in${d.wallBracing.cost != null ? `, ${d.wallBracing.cost.toFixed(2)} at ${d.wallBracing.price != null ? `${d.wallBracing.price} each` : `${d.wallBracing.pricePerFoot} per ft`}` : ""}`);
  if (d.roofNails?.trusses) l.push(`  Truss bearing nails: ${d.roofNails.count} (${d.roofNails.trussToPlate} toenails at each of ${d.roofNails.trussBearings} bearings of ${d.roofNails.trusses} trusses); in the nail total.`);
  else if (d.roofNails) l.push(`  Roof framing nails: ${d.roofNails.count} (${d.roofNails.rafterToPlate} toenails at ${d.roofNails.commons + d.roofNails.jacks} rafter bearings, ${d.roofNails.rafterToRidge} at ${d.roofNails.commons} ridge ends, ${d.roofNails.collarTieEnd} at each end of ${d.roofNails.collarTies} collar tie(s)); in the nail total.`);
  if (d.rakeNails) l.push(`  Rake overhang nails: ${d.rakeNails.count} (${d.rakeNails.rakeBlockEnd} at each end of ${d.rakeNails.blocks + d.rakeNails.lookouts} ${d.rakeNails.lookouts ? "lookouts" : "ladder blocks"}${d.rakeNails.lookouts ? `, ${d.rakeNails.lookoutToPlate} toenails where each crosses the gable wall` : ""}, ${d.rakeNails.rafterToRidge} at the ridge end of ${d.rakeNails.barges} barge rafters${d.rakeNails.bargeToFascia ? `, ${d.rakeNails.bargeToFascia} at each one's eave end at the fascia` : ""}); in the nail total.`);
  if (d.rakeHangers) l.push(`  ${d.rakeHangers.count} rake hanger(s): ${d.rakeHangers.perPiece === 2 ? "both ends" : "the inside end"} of ${d.rakeHangers.pieces} rake block(s) or lookout(s)${d.rakeHangers.cost != null ? `, ${d.rakeHangers.cost.toFixed(2)} at ${d.rakeHangers.price} each` : ""}`);
  if (d.rafterTies) l.push(`  ${d.rafterTies.count} rafter tie(s): ${d.rafterTies.perBearing} on each of ${d.rafterTies.bearings} bearing(s) (${d.rafterTies.trusses ? `${d.rafterTies.trusses} trusses, 2 bearings each` : `${d.rafterTies.rafters} rafters, 1 eave bearing each`})${d.rafterTies.cost != null ? `, ${d.rafterTies.cost.toFixed(2)} at ${d.rafterTies.price} each` : ""}`);
  if (d.plateStraps) l.push(`  ${d.plateStraps.count} plate strap(s): ${d.plateStraps.perJoint} on each of ${d.plateStraps.topJoints} top-plate and ${d.plateStraps.capJoints} cap-plate joint(s)${d.plateStraps.plateTies ? `, plus ${d.plateStraps.plateTies} single-top-plate tie(s)` : ""}${d.plateStraps.cost != null ? `, ${d.plateStraps.cost.toFixed(2)} at ${d.plateStraps.price} each` : ""}`);
  if (!d.sheathingCounted) l.push("  Sheathing nails are left out: add --sheathing to count them.");
  l.push("  Nail counts follow typed schedule defaults (common practice, not a code table); nail size and type, hardware other than the hold-downs, rafter ties, rake hangers and plate straps you typed, and anchors are not counted here.");
  return l;
}
