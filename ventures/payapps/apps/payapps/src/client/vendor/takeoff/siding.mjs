// @ts-check
// Exterior lap siding, house wrap and corner boards, counted course by course
// from the wall and the openings, not from a square-foot-over-coverage guess.
//
// Each sheathed wall is a stack of courses, one `exposure` tall (the reveal
// you type from the siding you buy; default 7 in, a 8 in board over a 1 in
// lap). A door or window that cuts through a course splits that course's run;
// the runs of every course are packed into stock boards by first fit
// decreasing, so the offcut of one course starts the next, which is how a
// crew works. House wrap is the wall area less openings, plus the lap
// allowance, in rolls whose coverage you type; since 2026-11-30 the order is
// the larger of that and the wrap rolled out course by course (`layWrap`,
// roll width `wrapRollWidth`, default 108 in, starting `wrapBelow` in under the
// plate, default 0), which the area rule ran a roll under on 7 of 20 bench houses. Corner boards are two per
// outside corner (default four corners, a plain rectangle), full wall height.
// A wall with `gable: {pitch, peak?}` also gets its triangle (2026-10-29): the
// courses above the eave line are as long as the triangle is wide at the
// course's lower edge (boards are cut to the slope), the wrap is the exact
// triangle area, and openings that rise into it cut its courses (2026-11-01; before that they were clipped at the eave line).
// Window and door trim boards (2026-10-30, `openingTrim: true`): per exterior opening a head and two jambs,
// plus a sill board on windows, cut from `trimWidth` stock (default 3.5 in, a 1x4) and packed with the corner
// boards' first-fit rule; off by default so earlier totals do not move. Siding runs are not shortened by the trim.
// Vertical siding (2026-10-30, `style: "vertical"`, `boardWidth` coverage per board, default 11.25 in): columns of full-height boards; an opening leaves a piece above and below it; with `battens: true` one batten covers each seam between columns (see below); nailers and splices are not counted (a piece longer than the board length is refused).
// Starter strip (2026-10-31, `starter: true`, lap style only, `starterPrice`): one strip along the base of every sheathed wall, its length, packed into `stock` boards with the same waste; the rip to width and splices over studs are not modelled; off by default so earlier totals do not move.
// Head flashing (2026-10-31, `headFlashing: true`, `flashingExtend` inches past each jamb, default 2, `flashingStock` piece length, default 120 in, `flashingPrice`): one Z-flashing piece over every exterior opening, the opening width plus the extension at both ends, packed into stock with the same waste; off by default so earlier totals do not move.
// Sill and jamb flashing tape (2026-10-31, `openingTape: true`, `tapeRollFeet` per roll, default 75, `tapePrice`): per exterior opening one sill run (width + 2 x `flashingExtend`) and two jamb runs (height + `flashingExtend`), summed in feet and bought in whole rolls with the same waste; off by default; the tape width and the order of laps are the installer's.
// Siding nails (2026-11-05, `nails: true`, `nailSpacing` inches along each run, default 16 (stud spacing), `nailRows` default 1 lap / 2 vertical, `nailsPerLb` default 200, `nailBoxLb` default 5, `nailBoxPrice`): the siding run feet over the spacing, times rows, plus 1 per run end, with the same waste; off by default so earlier totals do not move.
// Caulk (2026-11-05, `caulk: true`, `caulkTubeOz` fluid oz per tube, default 10.1, `caulkBead` fillet leg in inches, default 0.25, `caulkPrice`): the perimeter of every exterior opening (2 x width + 2 x height) plus both edges of every corner board (2 x wall height per corner), in feet; a fillet bead of leg b has cross-section b x b / 2, a tube holds oz x 1.8047 cubic inches, whole tubes with the same waste; off by default; butt joints and the installer's real bead size are not counted.
// Gable ends from the framed roof (2026-11-26, `gables: "roof"`): instead of typing `gable` on each wall, the
// two walls under the main roof's gable ends get the triangle at the roof's own pitch, peak in the middle (a
// symmetric gable). They are the walls `roof.gableWalls` names, or else the two sheathed walls as long as the
// roof is wide (within 1 in); a cross wing's gable wall is the one `wing.gableWall` names, at the wing's pitch.
// A hip roof or a roof from an outline has no gable end, so nothing is added. A wall's own typed `gable` wins.
// The triangle starts at the wall's top (the eave line), as a typed gable does; the rake overhang's own soffit is
// not counted.
// The band under the rake (2026-11-26, `rakeHeel` inches, 0 to 36, default 0 so earlier totals do not move): on a
// gable wall the siding runs up to the underside of the rake, which at the wall's ends sits `rakeHeel` above the
// top plate (a raised-heel truss's heel, or the gable rafter's underside where it crosses the wall face, read from
// your section or truss drawing; it is never derived). Every gable wall (typed or from the roof) then gets a band
// `rakeHeel` tall the whole wall long under its triangle: the courses, columns, battens and wrap reach the band's
// top, the triangle starts there, and an opening may rise into it. Level walls, corner boards and caulk keep the
// wall height, and the wall sheathing and framing are not changed.
// Vinyl accessories (2026-11-30, all off by default so earlier totals do not move):
// - J-channel (`jChannel: true`, `jChannelStock` default 150 in, a 12 ft 6 in piece, `jChannelExtend` inches past
//   each jamb at the head and sill, default 1, `jChannelPrice`): round every exterior window a head and a sill
//   (width + 2 x extend) and two jambs (height); round a door a head and two jambs; and on every gable wall the two
//   sloped edges of its triangle, where the siding ends under the rake. Packed into stock by first fit decreasing
//   with the same waste; a rake edge longer than a piece is spliced. The soffit's own J-channel along the wall top
//   is counted by eaves.mjs, not here.
// - Undersill trim (`undersillTrim: true`, lap only, `undersillStock` default 150, `undersillPrice`): one run under
//   each exterior window, width + 2 x `jChannelExtend`, to lock the cut course below the sill.
// - Inside corner posts (`insideCorners` whole number, default 0, `insideCornerStock` default 120, `insideCornerPrice`):
//   one post per inside corner, full wall height, packed into stock; when `caulk` is on, both edges are caulked.
// Gable vents and windows (2026-12-01, gable-vent-trim): an opening framed in a platform gable triangle
// (`gable.openings`) is trimmed like a window: a head, a sill and two jambs of J-channel and opening trim, an
// undersill run, a head flashing, sill and jamb tape and a caulked perimeter, each only when its own switch is on.
// `gableVents: "flanged"` is for a louvered vent that brings its own flange or mounting block: it still gets the
// tape, the head flashing and the caulk, but no J-channel, trim or undersill. Default "trimmed".
// Butt joints on studs (2026-11-30, `joints: "studs"`, lap style only, `studSpacing` inches, default the plan's own,
// else 16): a run longer than a board is cut so every butt joint falls on a stud centre (a multiple of the spacing
// from the wall's start), each board as long as the next stud before its end allows, and no joint on the same stud as
// a joint in the course directly below (staggered at least one stud space). The pieces are then packed as before, so
// offcuts still start other runs. Ends at wall corners and openings are cut to fit anywhere. Off by default
// ("anywhere", a joint wherever the board ends, as before) so earlier totals do not move; fibre-cement, wood and
// engineered-wood makers' instructions often ask for joints on studs, vinyl laps its joints anywhere.
// Not counted: soffit and fascia, paint, and the starter strip's rip. Nails only when `nails` is true.
// Wall height defaults to the plan's stud length plus the plates, as the
// drywall hang height does.
import { THICK } from "./engine.mjs";
import { packPieces } from "./trim.mjs";

import { textNumberErrors } from "./numfields.mjs";
/** @typedef {{ exposure?: number, stock?: number, waste?: number, wrapRollSqFt?: number, wrapRollWidth?: number, wrapBelow?: number, wrapLap?: number, corners?: number, cornerStock?: number, height?: number, boardPrice?: number, wrapPrice?: number, cornerPrice?: number, style?: "lap" | "vertical", joints?: "anywhere" | "studs", studSpacing?: number, boardWidth?: number, battens?: boolean, battenStock?: number, battenPrice?: number, openingTrim?: boolean, trimWidth?: number, trimStock?: number, trimPrice?: number, nails?: boolean, nailSpacing?: number, nailRows?: number, nailsPerLb?: number, nailBoxLb?: number, nailBoxPrice?: number, starter?: boolean, starterPrice?: number, headFlashing?: boolean, flashingStock?: number, flashingExtend?: number, flashingPrice?: number, openingTape?: boolean, tapeRollFeet?: number, tapePrice?: number, caulk?: boolean, caulkTubeOz?: number, caulkBead?: number, caulkPrice?: number, gables?: "roof", rakeHeel?: number, jChannel?: boolean, jChannelStock?: number, jChannelExtend?: number, jChannelPrice?: number, undersillTrim?: boolean, undersillStock?: number, undersillPrice?: number, insideCorners?: number, insideCornerStock?: number, insideCornerPrice?: number, gableVents?: "trimmed" | "flanged" }} Siding */

/** @param {Siding} d */
export function validateSiding(d) {
  const e = [];
  if (d == null || typeof d !== "object" || Array.isArray(d)) return ["Siding settings are an object."];
  e.push(...textNumberErrors(d, ['battenPrice', 'battenStock', 'boardPrice', 'boardWidth', 'caulkBead', 'caulkPrice', 'caulkTubeOz', 'cornerPrice', 'cornerStock', 'corners', 'exposure', 'flashingExtend', 'flashingPrice', 'flashingStock', 'height', 'insideCornerPrice', 'insideCornerStock', 'insideCorners', 'jChannelExtend', 'jChannelPrice', 'jChannelStock', 'nailBoxPrice', 'rakeHeel', 'starterPrice', 'stock', 'studSpacing', 'tapePrice', 'tapeRollFeet', 'trimPrice', 'trimStock', 'trimWidth', 'undersillPrice', 'undersillStock', 'waste', 'wrapBelow', 'wrapLap', 'wrapPrice', 'wrapRollSqFt', 'wrapRollWidth']));
  if (e.length) return e;
  if (d.exposure != null && !(d.exposure >= 2 && d.exposure <= 16)) e.push("Siding exposure must be between 2 and 16 inches.");
  if (d.stock != null && !(d.stock >= 48 && d.stock <= 240)) e.push("Siding board length must be between 48 and 240 inches.");
  if (d.cornerStock != null && !(d.cornerStock >= 48 && d.cornerStock <= 240)) e.push("Corner board length must be between 48 and 240 inches.");
  if (d.waste != null && !(d.waste >= 0 && d.waste <= 0.3)) e.push("Siding waste must be between 0 and 0.3.");
  if (d.wrapLap != null && !(d.wrapLap >= 0 && d.wrapLap <= 0.3)) e.push("House wrap lap allowance must be between 0 and 0.3.");
  if (d.wrapRollSqFt != null && !(d.wrapRollSqFt >= 100 && d.wrapRollSqFt <= 3000)) e.push("House wrap roll coverage must be between 100 and 3000 sq ft.");
  if (d.wrapRollWidth != null && !(d.wrapRollWidth >= 24 && d.wrapRollWidth <= 144)) e.push("House wrap roll width must be between 24 and 144 inches.");
  if (d.wrapRollWidth != null && d.wrapRollSqFt != null && !((d.wrapRollSqFt * 144) / d.wrapRollWidth >= 120)) e.push("House wrap roll length (coverage / width) must be at least 10 ft.");
  if (d.wrapBelow != null && !(d.wrapBelow >= 0 && d.wrapBelow <= 24)) e.push("House wrap below the bottom plate must be between 0 and 24 inches.");
  if (d.corners != null && !(Number.isInteger(d.corners) && d.corners >= 0 && d.corners <= 40)) e.push("Outside corners must be a whole number from 0 to 40.");
  if (d.style != null && d.style !== "lap" && d.style !== "vertical") e.push("Siding style must be \"lap\" or \"vertical\".");
  if (d.boardWidth != null && !(d.boardWidth >= 3 && d.boardWidth <= 24)) e.push("Vertical board width must be between 3 and 24 inches.");
  if (d.battenStock != null && !(d.battenStock >= 48 && d.battenStock <= 240)) e.push("Batten length must be between 48 and 240 inches.");
  if (d.trimWidth != null && !(d.trimWidth > 0 && d.trimWidth <= 8)) e.push("Trim board width must be between 0 and 8 inches.");
  if (d.trimStock != null && !(d.trimStock >= 48 && d.trimStock <= 240)) e.push("Trim board length must be between 48 and 240 inches.");
  if (d.starter != null && typeof d.starter !== "boolean") e.push("Starter strip must be true or false.");
  if (d.headFlashing != null && typeof d.headFlashing !== "boolean") e.push("Head flashing must be true or false.");
  if (d.flashingExtend != null && !(d.flashingExtend >= 0 && d.flashingExtend <= 12)) e.push("Flashing extension must be between 0 and 12 inches.");
  if (d.flashingStock != null && !(d.flashingStock >= 24 && d.flashingStock <= 240)) e.push("Flashing length must be between 24 and 240 inches.");
  if (d.nails != null && typeof d.nails !== "boolean") e.push("Siding nails must be true or false.");
  if (d.nailSpacing != null && !(d.nailSpacing >= 4 && d.nailSpacing <= 48)) e.push("Nail spacing must be between 4 and 48 inches.");
  if (d.nailRows != null && !(Number.isInteger(d.nailRows) && d.nailRows >= 1 && d.nailRows <= 4)) e.push("Nail rows must be a whole number from 1 to 4.");
  if (d.nailsPerLb != null && !(d.nailsPerLb >= 20 && d.nailsPerLb <= 1000)) e.push("Nails per lb must be between 20 and 1000.");
  if (d.nailBoxLb != null && !(d.nailBoxLb >= 1 && d.nailBoxLb <= 50)) e.push("Nail box weight must be between 1 and 50 lb.");
  if (d.openingTape != null && typeof d.openingTape !== "boolean") e.push("Opening tape must be true or false.");
  if (d.tapeRollFeet != null && !(d.tapeRollFeet >= 10 && d.tapeRollFeet <= 500)) e.push("Tape roll length must be between 10 and 500 ft.");
  if (d.caulk != null && typeof d.caulk !== "boolean") e.push("Caulk must be true or false.");
  if (d.caulkTubeOz != null && !(d.caulkTubeOz >= 3 && d.caulkTubeOz <= 30)) e.push("Caulk tube size must be between 3 and 30 fluid oz.");
  if (d.caulkBead != null && !(d.caulkBead >= 0.0625 && d.caulkBead <= 1)) e.push("Caulk bead leg must be between 1/16 and 1 inch.");
  if (d.joints != null && d.joints !== "anywhere" && d.joints !== "studs") e.push("Siding joints must be \"anywhere\" or \"studs\".");
  if (d.joints === "studs" && d.style === "vertical") e.push("Joints on studs belong to lap siding; vertical boards here do not splice.");
  if (d.studSpacing != null && !(d.studSpacing >= 8 && d.studSpacing <= 48)) e.push("Stud spacing for siding joints must be between 8 and 48 inches.");
  if (d.starter && d.style === "vertical") e.push("A starter strip belongs to lap siding; vertical boards need none.");
  if (d.gables != null && d.gables !== "roof") e.push("Siding gables are \"roof\" (gable triangles from the framed roof) or left out.");
  if (d.height != null && !(d.height >= 72 && d.height <= 192)) e.push("Siding height must be between 6 and 16 ft.");
  if (d.rakeHeel != null && !(d.rakeHeel >= 0 && d.rakeHeel <= 36)) e.push("The band under the rake (`rakeHeel`) must be between 0 and 36 inches above the top plate.");
  if (d.jChannel != null && typeof d.jChannel !== "boolean") e.push("J-channel must be true or false.");
  if (d.jChannelStock != null && !(d.jChannelStock >= 48 && d.jChannelStock <= 240)) e.push("J-channel piece length must be between 48 and 240 inches.");
  if (d.jChannelExtend != null && !(d.jChannelExtend >= 0 && d.jChannelExtend <= 6)) e.push("J-channel past each jamb must be between 0 and 6 inches.");
  if (d.undersillTrim != null && typeof d.undersillTrim !== "boolean") e.push("Undersill trim must be true or false.");
  if (d.undersillTrim && d.style === "vertical") e.push("Undersill trim locks the cut lap course under a window; vertical boards need none.");
  if (d.undersillStock != null && !(d.undersillStock >= 48 && d.undersillStock <= 240)) e.push("Undersill trim piece length must be between 48 and 240 inches.");
  if (d.insideCorners != null && !(Number.isInteger(d.insideCorners) && d.insideCorners >= 0 && d.insideCorners <= 40)) e.push("Inside corners must be a whole number from 0 to 40.");
  if (d.insideCornerStock != null && !(d.insideCornerStock >= 48 && d.insideCornerStock <= 240)) e.push("Inside corner post length must be between 48 and 240 inches.");
  if (d.gableVents != null && d.gableVents !== "trimmed" && d.gableVents !== "flanged") e.push("Gable vents are \"trimmed\" (J-channel, trim and undersill round them, as a window) or \"flanged\" (a vent with its own flange or mounting block: tape, head flashing and caulk only).");
  for (const k of /** @type {const} */ (["jChannelPrice", "undersillPrice", "insideCornerPrice"])) if (d[k] != null && !(d[k] >= 0)) e.push(`\`${k}\` must be zero or more.`);
  return e;
}

/** Rise and the two slopes (rise per inch) of a gable wall, or null for a level wall. */
/** House wrap laps (in): a course over the one below, a join inside a course or a ring closing on itself. */
export const WRAP_HEAD_LAP = 6, WRAP_END_LAP = 6, WRAP_MIN_REMNANT = 24;

/**
 * House wrap rolled out course by course (2026-11-30, house-wrap-bench.mjs): the first course `below` in under the
 * bottom plate, each next one up by the roll's width less a 6 in lap. A course whose bottom edge is under the top of
 * the wall runs round every sheathed wall in one piece, straight over the openings (a 9 ft course cannot stop at a
 * window), and laps 6 in over its start; above that, each gable wall's courses are as wide as the band, then the
 * triangle at the course's bottom edge. Rolls go out in order, a remnant starting the next course, a join costing a
 * 6 in end lap, a remnant under 24 in thrown.
 * @param {number} ring total sheathed wall length, in @param {number} height wall height, in
 * @param {number[]} gables flat [length, band top, rise] per gable wall, in @param {number} width roll width, in
 * @param {number} length roll length, in @param {number} below
 */
export function layWrap(ring, height, gables, width, length, below) {
  const step = width - WRAP_HEAD_LAP, lengths = [];
  let k = 0;
  for (; k === 0 || -below + (k - 1) * step + width < height - 1e-9; k++) lengths.push(ring + WRAP_END_LAP); // until a course's top reaches the wall's
  for (let i = 0; i < gables.length; i += 3) {
    const [len, top, rise] = [gables[i], gables[i + 1], gables[i + 2]];
    for (let j = k; ; j++) {
      const y = -below + j * step;
      if (y >= top + rise - 1e-9) break;
      lengths.push(y < top ? len : len * (1 - (y - top) / rise));
    }
  }
  let rolls = 0, left = 0, used = 0;
  for (const l of lengths) {
    let need = l, first = true;
    while (need > 1e-9) {
      if (left < WRAP_MIN_REMNANT - 1e-9 || (!first && left <= WRAP_END_LAP + 1e-9)) { rolls++; left = length; }
      const take = Math.min(need, left);
      need -= take; left -= take; used += take;
      if (need > 1e-9) need += WRAP_END_LAP;
      first = false;
    }
  }
  return { courses: lengths.length, rolls, used };
}

export function gableOf(/** @type {any} */ w, /** @type {number} */ eave) {
  if (!w.gable || !(w.gable.pitch > 0)) return null;
  const peak = w.gable.peak ?? w.length / 2;
  if (!(peak > 0 && peak <= w.length)) return null;
  const s1 = w.gable.pitch / 12, rise = peak * s1;
  return { rise, s1, s2: w.length - peak < 1e-9 ? 0 : rise / (w.length - peak), eave };
}

/**
 * Gable triangles the framed roof puts on the plan's walls (`gables: "roof"`): a Map of wall id to
 * `{ pitch, peak }`, plus notes, or errors when the gable walls cannot be told apart.
 * @param {any} plan
 * @returns {{ ok: true, gables: Map<string, { pitch: number, peak: number }>, notes: string[] } | { ok: false, errors: string[] }}
 */
export function roofGables(plan) {
  const r = plan?.roof;
  if (r == null || typeof r !== "object") return { ok: false, errors: ["Siding gables from the roof need the plan's `roof` (width, length, pitch)."] };
  /** @type {Map<string, { pitch: number, peak: number }>} */ const gables = new Map();
  /** @type {string[]} */ const notes = [];
  if (r.outline !== undefined || r.shape === "hip") {
    notes.push("The roof is all hip, so no wall has a gable triangle to side.");
    return { ok: true, gables, notes };
  }
  if (!(typeof r.pitch === "number" && r.pitch >= 1 && r.pitch <= 24)) return { ok: false, errors: ["Siding gables from the roof need the roof's pitch (rise in 12, from 1 to 24)."] };
  if (!(typeof r.width === "number" && r.width > 0)) return { ok: false, errors: ["Siding gables from the roof need the roof's width (eave wall to eave wall) as a number of inches."] };
  const walls = (plan.walls || []).filter((/** @type {any} */ w) => w.sheathed !== false);
  const byId = new Map(walls.map((/** @type {any} */ w) => [w.id, w]));
  /** @type {string[]} */ const errors = [];
  /** @param {string} id @param {number} width @param {number} pitch @param {string} what */
  const put = (id, width, pitch, what) => {
    const w = byId.get(id);
    if (!w) { errors.push(`${what} names wall "${id}", which is not a sheathed wall on the plan.`); return; }
    if (Math.abs(w.length - width) > 1) { errors.push(`Wall "${id}" is ${w.length} in long but ${what.includes("wing") ? "the wing" : "the roof"} is ${width} in wide; a gable end spans the roof's width.`); return; }
    if (w.gable) { notes.push(`Wall "${id}" keeps the gable typed on it; the roof's ${pitch}:12 was not applied there.`); return; }
    if (gables.has(id)) { errors.push(`Wall "${id}" is named as a gable end twice.`); return; }
    gables.set(id, { pitch, peak: w.length / 2 });
  };
  if (r.gableWalls != null) {
    if (!(Array.isArray(r.gableWalls) && r.gableWalls.length >= 1 && r.gableWalls.length <= 2 && r.gableWalls.every((/** @type {unknown} */ x) => typeof x === "string"))) return { ok: false, errors: ["`roof.gableWalls` lists the ids of the one or two walls under the main roof's gable ends."] };
    for (const id of r.gableWalls) put(id, r.width, r.pitch, "`roof.gableWalls`");
  } else {
    const match = walls.filter((/** @type {any} */ w) => Math.abs(w.length - r.width) <= 1);
    if (match.length !== 2) return { ok: false, errors: [`Siding gables from the roof: ${match.length} sheathed wall(s) are as long as the roof is wide (${r.width} in), so the two gable ends cannot be told apart. Name them in \`roof.gableWalls\`.`] };
    for (const w of match) put(w.id, r.width, r.pitch, "The roof");
  }
  for (const [k, wg] of [["wing", r.wing], ["wing2", r.wing2]]) {
    if (!wg) continue;
    if (wg.gableWall == null) { notes.push(`The ${k === "wing" ? "cross wing" : "second cross wing"}'s gable end is not sided: name its wall in \`roof.${k}.gableWall\`.`); continue; }
    if (typeof wg.gableWall !== "string") { errors.push(`\`roof.${k}.gableWall\` is the id of the wall under the wing's gable end.`); continue; }
    put(wg.gableWall, wg.width, wg.pitch ?? r.pitch, `\`roof.${k}.gableWall\``);
  }
  if (errors.length) return { ok: false, errors };
  return { ok: true, gables, notes };
}

/**
 * The pieces one lap run from `a` to `b` (inches from the wall's start) is cut into when every butt joint must land
 * on a stud centre (a multiple of `spacing`) and on no stud in `below` (the stud numbers of the joints in the course
 * underneath). Each piece is as long as the board allows: the joint goes on the last stud a board from the run's
 * current end reaches, or one stud back when the course below has a joint there. Null when no stud is reachable
 * (a board shorter than two stud spaces).
 * @param {number} a @param {number} b @param {number} stock @param {number} spacing @param {Set<number>} [below]
 * @returns {{ pieces: number[], joints: number[] } | null} joints as stud numbers (position / spacing)
 */
export function studJointPieces(a, b, stock, spacing, below = new Set()) {
  /** @type {number[]} */ const pieces = [], joints = [];
  let x = a;
  while (b - x > stock + 1e-9) {
    let k = Math.floor((x + stock) / spacing + 1e-9);
    while (k * spacing > x + 1e-9 && below.has(k)) k--;
    if (!(k * spacing > x + 1e-9)) return null;
    pieces.push(k * spacing - x); joints.push(k); x = k * spacing;
  }
  pieces.push(b - x);
  return { pieces, joints };
}

/**
 * @param {Siding} d
 * @param {{ studLength: number, defaultHeaderHeight: number, walls: { id: string, length: number, sheathed?: boolean, gable?: { pitch: number, peak?: number }, openings?: { kind: string, offset: number, width: number, height: number, headerHeight?: number }[] }[] }} plan
 */
export function layoutSiding(d, plan) {
  const errors = validateSiding(d);
  if (errors.length) return { ok: false, errors };
  if (plan == null || typeof plan !== "object") return { ok: false, errors: ["Siding needs the takeoff plan (its stud length and walls)."] };
  /** @type {{ wall: string, pitch: number, rise: number, from: "roof" | "typed", heel: number }[]} */ const gableWalls = [];
  /** @type {string[]} */ const gableNotes = [];
  let walls = plan.walls;
  if (d.gables === "roof") {
    const rg = roofGables(plan);
    if (!rg.ok) return { ok: false, errors: /** @type {any} */ (rg).errors };
    gableNotes.push(...rg.notes);
    walls = plan.walls.map((w) => (rg.gables.has(w.id) ? { ...w, gable: rg.gables.get(w.id) } : w));
  }
  const waste = d.waste ?? 0.1, exposure = d.exposure ?? 7, stock = d.stock ?? 144;
  const wrapRoll = d.wrapRollSqFt ?? 1350, wrapLap = d.wrapLap ?? 0.1;
  const wrapWidth = d.wrapRollWidth ?? 108, wrapBelow = d.wrapBelow ?? 0;
  /** @type {number[]} */ const wrapGables = [];
  let ringIn = 0;
  const vertical = d.style === "vertical", bw = d.boardWidth ?? 11.25;
  const corners = d.corners ?? 4, cornerStock = d.cornerStock ?? 120;
  const height = d.height ?? Math.round((plan.studLength + 3 * THICK) / 12) * 12;
  const heel = d.rakeHeel ?? 0;
  let bandIn = 0;
  /** @type {number[]} */ const runs = [];
  const tw = d.trimWidth ?? 3.5, trimStock = d.trimStock ?? 96;
  /** @type {number[]} */ const trimPieces = [];
  /** @type {number[]} */ const battenPieces = [];
  const battenStock = d.battenStock ?? stock;
  /** @type {number[]} */ const starterPieces = [];
  /** @type {number[]} */ const flashPieces = [];
  const flashStock = d.flashingStock ?? 120, flashExt = d.flashingExtend ?? 2;
  let tapeIn = 0, tapeOpenings = 0, caulkIn = 0;
  let trimDoors = 0, trimWindows = 0;
  const jStock = d.jChannelStock ?? 150, jExt = d.jChannelExtend ?? 1;
  /** @type {number[]} */ const jPieces = [];
  let jOpenings = 0, jRakeIn = 0, gableOpenings = 0;
  const flangedVents = d.gableVents === "flanged";
  const usStock = d.undersillStock ?? 150;
  /** @type {number[]} */ const usPieces = [];
  let areaIn = 0, openIn = 0, wallsDone = 0, courses = 0;
  const onStuds = d.joints === "studs" && !vertical;
  const jointSpacing = d.studSpacing ?? (/** @type {any} */ (plan).studSpacing >= 8 ? /** @type {any} */ (plan).studSpacing : 16);
  let jointCount = 0, jointFail = false;
  /** @type {Set<number>} */ let below = new Set(), here = new Set();
  /** A lap run from a to b on the current course: one length, or its pieces with joints on studs. @param {number} a @param {number} b */
  const lay = (a, b) => {
    if (!onStuds) { runs.push(b - a); return; }
    const r = studJointPieces(a, b, stock, jointSpacing, below);
    if (!r) { jointFail = true; runs.push(b - a); return; }
    runs.push(...r.pieces); jointCount += r.joints.length;
    for (const k of r.joints) here.add(k);
  };
  for (const w of walls) {
    if (w.sheathed === false) continue;
    wallsDone++;
    { const g0 = gableOf(w, 0); if (g0) gableWalls.push({ wall: w.id, pitch: /** @type {any} */ (w.gable).pitch, rise: g0.rise, from: plan.walls.includes(w) ? "typed" : "roof", heel }); }
    // a gable wall's siding reaches the underside of the rake: the band `rakeHeel` tall, then the triangle
    const wh = height + (gableOf(w, 0) ? heel : 0);
    if (wh > height) bandIn += w.length * (wh - height);
    ringIn += w.length;
    { const gw = gableOf(w, wh); if (gw) wrapGables.push(w.length, wh, gw.rise); }
    if (d.starter) starterPieces.push(w.length);
    const gRise = gableOf(w, wh)?.rise ?? 0; // openings may rise into the triangle (clipped at the slope below)
    const ops = (w.openings || []).map((o) => {
      const top = o.headerHeight ?? plan.defaultHeaderHeight;
      return { x0: Math.max(0, o.offset), x1: Math.min(w.length, o.offset + o.width), y0: Math.max(0, top - o.height), y1: Math.min(wh + gRise, top) };
    });
    // A vent or window framed in a platform gable triangle (`gable.openings`, its sill `bottom` above the gable
    // bottom plate, which sits on the wall's cap plate at the eave line `height`) cuts the courses and the wrap
    // like a wall opening (2026-12-01, gable-vent-area-sheathing-siding), and is trimmed as a window (gable-vent-trim).
    const gv = /** @type {any} */ (w.gable);
    /** @type {{ kind: string, width: number, height: number }[]} */ const gableOps = [];
    if (gv?.framing === "platform" && Array.isArray(gv.openings)) for (const o of gv.openings) {
      const y0 = height + THICK + (o.bottom ?? THICK);
      ops.push({ x0: Math.max(0, o.offset), x1: Math.min(w.length, o.offset + o.width), y0, y1: Math.min(wh + gRise, y0 + o.height) });
      gableOps.push({ kind: "window", width: o.width, height: o.height });
    }
    gableOpenings += gableOps.length;
    const sealed = [...(w.openings || []), ...gableOps]; // taped, flashed and caulked
    const trimmed = flangedVents ? (w.openings || []) : sealed; // J-channel, trim and undersill
    if (d.openingTape) for (const o of sealed) { tapeOpenings++; tapeIn += o.width + 2 * flashExt + 2 * (o.height + flashExt); }
    if (d.caulk) for (const o of sealed) caulkIn += 2 * o.width + 2 * o.height;
    if (d.headFlashing) for (const o of sealed) flashPieces.push(o.width + 2 * flashExt);
    if (d.openingTrim) for (const o of trimmed) {
      if (o.kind === "door") { trimDoors++; trimPieces.push(o.width + 2 * tw, o.height, o.height); }
      else { trimWindows++; trimPieces.push(o.width + 2 * tw, o.width + 2 * tw, o.height, o.height); }
    }
    const g = gableOf(w, wh);
    if (d.jChannel) {
      for (const o of trimmed) {
        jOpenings++;
        jPieces.push(o.width + 2 * jExt, o.height, o.height);
        if (o.kind !== "door") jPieces.push(o.width + 2 * jExt);
      }
      if (g) { // the two sloped edges of the triangle, under the rake
        const px = /** @type {any} */ (w.gable).peak ?? w.length / 2;
        for (const run of [px, w.length - px]) if (run > 1e-9) { const e = Math.hypot(run, g.rise); jPieces.push(e); jRakeIn += e; }
      }
    }
    if (d.undersillTrim) for (const o of trimmed) if (o.kind !== "door") usPieces.push(o.width + 2 * jExt);
    areaIn += w.length * wh + (g ? 0.5 * w.length * g.rise : 0);
    for (const o of ops) openIn += Math.max(0, o.x1 - o.x0) * Math.max(0, o.y1 - o.y0);
    if (vertical) {
      // boards stand side by side from the wall's start; an opening leaves a piece above and below it in each column it touches
      const nCols = Math.ceil(w.length / bw - 1e-9);
      courses += nCols;
      for (let k = 0; k < nCols; k++) {
        const x0 = k * bw, x1 = Math.min(w.length, x0 + bw);
        let top = wh;
        if (g) { const px = w.gable.peak ?? w.length / 2; top += px < x0 ? g.s2 * (w.length - x0) : px > x1 ? g.s1 * x1 : g.rise; } // the taller edge of the column
        const holes = ops.filter((o) => o.x0 <= x0 + 1e-9 && o.x1 >= x1 - 1e-9 && o.y1 > o.y0).sort((a, b) => a.y0 - b.y0); // a column the opening only partly covers is a notched board, full length
        let y = 0;
        for (const o of holes) { if (o.y0 > y + 1e-9) runs.push(o.y0 - y); y = Math.max(y, o.y1); }
        if (top > y + 1e-9) runs.push(top - y);
      }
      if (d.battens) for (let k = 1; k < nCols; k++) { // one batten over each seam, cut at openings, topped by the gable line
        const x = k * bw;
        let top = wh;
        if (g) { const px = w.gable.peak ?? w.length / 2; top += x <= px ? g.s1 * x : g.s2 * (w.length - x); }
        const holes = ops.filter((o) => o.x0 < x - 1e-9 && o.x1 > x + 1e-9 && o.y1 > o.y0).sort((a, b) => a.y0 - b.y0);
        let y = 0;
        for (const o of holes) { if (o.y0 > y + 1e-9) battenPieces.push(o.y0 - y); y = Math.max(y, o.y1); }
        if (top > y + 1e-9) battenPieces.push(top - y);
      }
      continue;
    }
    const nCourses = Math.ceil((wh + (g ? g.rise : 0)) / exposure - 1e-9);
    courses += nCourses;
    here = new Set();
    for (let k = 0; k < nCourses; k++) {
      below = here; here = new Set();
      const y0 = k * exposure, y1 = Math.min(wh + (g ? g.rise : 0), y0 + exposure);
      if (y0 >= wh - 1e-9) { // wholly in the triangle: the width at the lower edge, less any opening that rises into it
        const up = y0 - wh, left = up / g.s1, right = w.length - up / g.s2;
        if (right - left <= 1e-9) continue;
        const tcuts = ops.filter((o) => o.y0 <= y0 + 1e-9 && o.y1 >= y1 - 1e-9 && o.x1 > left + 1e-9 && o.x0 < right - 1e-9).sort((a, b) => a.x0 - b.x0);
        let tx = left;
        for (const o of tcuts) { if (o.x0 > tx + 1e-9) lay(tx, o.x0); tx = Math.max(tx, o.x1); }
        if (right > tx + 1e-9) lay(tx, right);
        continue;
      }
      // openings that cut this course, left to right; overlapping ones merge into one gap. Only an opening the
      // course's whole height clears splits the run: the courses at a window's head and sill are notched around it
      // and run on across it (2026-11-28; before, any overlap split the course and the boards fell below the net area).
      const cuts = ops.filter((o) => o.y0 <= y0 + 1e-9 && o.y1 >= y1 - 1e-9 && o.x1 > o.x0).sort((a, b) => a.x0 - b.x0);
      let x = 0;
      for (const o of cuts) { if (o.x0 > x + 1e-9) lay(x, o.x0); x = Math.max(x, o.x1); }
      if (w.length > x + 1e-9) lay(x, w.length);
    }
  }
  if (!wallsDone) return { ok: false, errors: ["Siding needs at least one sheathed (exterior) wall."] };
  if (jointFail) return { ok: false, errors: [`Joints on studs need a board at least two stud spaces long: the board is ${stock} in and the studs are ${jointSpacing} in apart. Type a longer \`stock\` or set \`joints\` to "anywhere".`] };
  if (vertical && runs.some((r) => r > stock + 1e-9)) return { ok: false, errors: [`Vertical boards do not splice: the longest piece is ${Math.max(...runs).toFixed(1)} in and the board length is ${stock} in. Type a longer \`stock\`.`] };
  if (battenPieces.some((r) => r > battenStock + 1e-9)) return { ok: false, errors: [`Battens do not splice: the longest is ${Math.max(...battenPieces).toFixed(1)} in and the batten length is ${battenStock} in. Type a longer \`battenStock\`.`] };
  const b = packPieces(runs, stock);
  const bp = vertical && d.battens ? packPieces(battenPieces, battenStock) : null;
  const battenBoards = bp ? Math.ceil(bp.boards * (1 + waste) - 1e-9) : 0;
  const boards = Math.ceil(b.boards * (1 + waste) - 1e-9);
  const netSqFt = (areaIn - openIn) / 144;
  const wrapSqFt = netSqFt * (1 + wrapLap);
  const wrapAreaRolls = Math.ceil(wrapSqFt / wrapRoll - 1e-9);
  const wl = layWrap(ringIn, height, wrapGables, wrapWidth, (wrapRoll * 144) / wrapWidth, wrapBelow);
  const wrapRolls = Math.max(wrapAreaRolls, wl.rolls);
  const cp = packPieces(Array.from({ length: 2 * corners }, () => height), cornerStock);
  const cornerBoards = corners > 0 ? Math.ceil(cp.boards * (1 + waste) - 1e-9) : 0;
  const tp = d.openingTrim ? packPieces(trimPieces, trimStock) : null;
  const trimBoards = tp ? Math.ceil(tp.boards * (1 + waste) - 1e-9) : 0;
  const sp = d.starter ? packPieces(starterPieces, stock) : null;
  const starterBoards = sp ? Math.ceil(sp.boards * (1 + waste) - 1e-9) : 0;
  const fp = d.headFlashing ? packPieces(flashPieces, flashStock) : null;
  const flashBoards = fp ? Math.ceil(fp.boards * (1 + waste) - 1e-9) : 0;
  const tapeRolls = d.openingTape ? Math.ceil(tapeIn / 12 / (d.tapeRollFeet ?? 75) * (1 + waste) - 1e-9) : 0;
  const caulkLegIn = d.caulkBead ?? 0.25, caulkOz = d.caulkTubeOz ?? 10.1;
  const insideCorners = d.insideCorners ?? 0, icStock = d.insideCornerStock ?? 120;
  const icp = insideCorners > 0 ? packPieces(Array.from({ length: insideCorners }, () => height), icStock) : null;
  const insideCornerPosts = icp ? Math.ceil(icp.boards * (1 + waste) - 1e-9) : 0;
  const jp = d.jChannel ? packPieces(jPieces, jStock) : null;
  const jChannelPieces = jp ? Math.ceil(jp.boards * (1 + waste) - 1e-9) : 0;
  const usp = d.undersillTrim ? packPieces(usPieces, usStock) : null;
  const undersillPieces = usp ? Math.ceil(usp.boards * (1 + waste) - 1e-9) : 0;
  const caulkTotalIn = caulkIn + 2 * height * corners + 2 * height * insideCorners;
  const caulkFtPerTube = caulkOz * 1.8047 / (caulkLegIn * caulkLegIn / 2) / 12;
  const caulkTubes = d.caulk ? Math.ceil(caulkTotalIn / 12 / caulkFtPerTube * (1 + waste) - 1e-9) : 0;
  const nailSpacing = d.nailSpacing ?? 16, nailRows = d.nailRows ?? (vertical ? 2 : 1), nailsPerLb = d.nailsPerLb ?? 200, nailBoxLb = d.nailBoxLb ?? 5;
  const nailCount = d.nails ? Math.ceil((b.usedIn / nailSpacing * nailRows + b.boards * nailRows) * (1 + waste) - 1e-9) : 0;
  const nailLb = nailCount / nailsPerLb, nailBoxes = d.nails ? Math.ceil(nailLb / nailBoxLb - 1e-9) : 0;
  const money = (/** @type {number | undefined} */ p, /** @type {number} */ q) => (p != null ? q * p : 0);
  return {
    gableWalls, gableNotes, rakeHeel: heel, gableOpenings, gableVents: flangedVents ? "flanged" : "trimmed", bandSqFt: bandIn / 144,
    ok: true, errors: [], style: vertical ? "vertical" : "lap", boardWidth: vertical ? bw : null, waste, exposure, stock, height, courses, walls: wallsDone,
    joints: onStuds ? { on: "studs", spacing: jointSpacing, count: jointCount } : null,
    netSqFt, openingSqFt: openIn / 144, runFeet: b.usedIn / 12, boards, wrapSqFt, wrapRollSqFt: wrapRoll, wrapRolls, wrapAreaRolls, wrapLaid: { width: wrapWidth, below: wrapBelow, courses: wl.courses, rolls: wl.rolls, feet: wl.used / 12 }, corners, cornerBoards, cornerStock,
    battens: bp ? { pieces: battenPieces.length, feet: bp.usedIn / 12, stock: battenStock, boards: battenBoards, price: d.battenPrice ?? null } : null,
    trim: tp ? { doors: trimDoors, windows: trimWindows, width: tw, stock: trimStock, feet: tp.usedIn / 12, boards: trimBoards, price: d.trimPrice ?? null } : null,
    flashing: fp ? { openings: flashPieces.length, feet: fp.usedIn / 12, stock: flashStock, pieces: flashBoards, price: d.flashingPrice ?? null } : null,
    tape: d.openingTape ? { openings: tapeOpenings, feet: tapeIn / 12, rollFeet: d.tapeRollFeet ?? 75, rolls: tapeRolls, price: d.tapePrice ?? null } : null,
    caulk: d.caulk ? { feet: caulkTotalIn / 12, bead: caulkLegIn, tubeOz: caulkOz, feetPerTube: caulkFtPerTube, tubes: caulkTubes, price: d.caulkPrice ?? null } : null,
    nails: d.nails ? { count: nailCount, lb: nailLb, spacing: nailSpacing, rows: nailRows, perLb: nailsPerLb, boxLb: nailBoxLb, boxes: nailBoxes, price: d.nailBoxPrice ?? null } : null,
    starter: sp ? { walls: starterPieces.length, feet: sp.usedIn / 12, stock, boards: starterBoards, price: d.starterPrice ?? null } : null,
    jChannel: jp ? { openings: jOpenings, rakeFeet: jRakeIn / 12, feet: jp.usedIn / 12, stock: jStock, extend: jExt, splices: jp.splices, pieces: jChannelPieces, price: d.jChannelPrice ?? null } : null,
    undersill: usp ? { windows: usPieces.length, feet: usp.usedIn / 12, stock: usStock, pieces: undersillPieces, price: d.undersillPrice ?? null } : null,
    insideCorners: icp ? { corners: insideCorners, stock: icStock, posts: insideCornerPosts, price: d.insideCornerPrice ?? null } : null,
    cost: (jp && d.jChannelPrice != null) || (usp && d.undersillPrice != null) || (icp && d.insideCornerPrice != null) || d.boardPrice != null || (sp && d.starterPrice != null) || d.wrapPrice != null || d.cornerPrice != null || (tp && d.trimPrice != null) || (fp && d.flashingPrice != null) || (bp && d.battenPrice != null) || (d.openingTape && d.tapePrice != null) || (d.caulk && d.caulkPrice != null) || (d.nails && d.nailBoxPrice != null) ? money(d.boardPrice, boards) + money(d.wrapPrice, wrapRolls) + money(d.cornerPrice, cornerBoards) + money(d.trimPrice, trimBoards) + money(d.battenPrice, battenBoards) + money(d.starterPrice, starterBoards) + money(d.flashingPrice, flashBoards) + money(d.tapePrice, tapeRolls) + money(d.caulkPrice, caulkTubes) + money(d.nails ? d.nailBoxPrice : undefined, nailBoxes) + money(jp ? d.jChannelPrice : undefined, jChannelPieces) + money(usp ? d.undersillPrice : undefined, undersillPieces) + money(icp ? d.insideCornerPrice : undefined, insideCornerPosts) : null,
    boardPrice: d.boardPrice ?? null, wrapPrice: d.wrapPrice ?? null, cornerPrice: d.cornerPrice ?? null,
  };
}

/** @param {any} s */
export function sidingText(s) {
  const l = [];
  if (s.style === "vertical") l.push(`  Siding (vertical): ${s.walls} exterior wall(s), ${s.height / 12} ft high, ${s.courses} board columns at ${s.boardWidth} in coverage; ${s.runFeet.toFixed(0)} ft of boards (a column an opening cuts leaves a piece above and below, counted at full width) packed into ${s.stock / 12} ft boards -> ${s.boards} boards (${(100 * s.waste).toFixed(0)}% waste added)${s.boardPrice != null ? `, ${(s.boards * s.boardPrice).toFixed(2)} at ${s.boardPrice} each` : ""}`);
  else l.push(`  Siding: ${s.walls} exterior wall(s), ${s.height / 12} ft high, ${s.courses} courses at ${s.exposure} in exposure; ${s.runFeet.toFixed(0)} ft of runs cut round openings and packed into ${s.stock / 12} ft boards -> ${s.boards} boards (${(100 * s.waste).toFixed(0)}% waste added)${s.boardPrice != null ? `, ${(s.boards * s.boardPrice).toFixed(2)} at ${s.boardPrice} each` : ""}`);
  if (s.joints) l.push(`  Butt joints: ${s.joints.count} joint(s), each on a stud (${s.joints.spacing} in centres from the wall's start) and none on the same stud as a joint in the course below; board ends at corners and openings are cut to fit.`);
  if (s.battens) l.push(`  Battens: one over each seam between columns, ${s.battens.pieces} piece(s), ${s.battens.feet.toFixed(0)} ft packed into ${s.battens.stock / 12} ft boards -> ${s.battens.boards} boards (waste added)${s.battens.price != null ? `, ${(s.battens.boards * s.battens.price).toFixed(2)} at ${s.battens.price} each` : ""}; boards sit edge to edge, so the batten is a cover strip, not a gap spacer.`);
  for (const g of s.gableWalls || []) l.push(`  Gable end ${g.wall}: ${g.pitch}:12, ${(g.rise / 12).toFixed(2)} ft rise above ${g.heel > 0 ? `a band ${g.heel} in tall under the rake` : "the eave line"} (${g.from === "roof" ? "from the framed roof" : "typed on the wall"})`);
  if ((s.gableWalls || []).length) l.push(s.rakeHeel > 0 ? `  Band under the rake: ${s.rakeHeel} in above the top plate on ${s.gableWalls.length} gable wall(s), ${s.bandSqFt.toFixed(1)} sq ft (in the siding and wrap above)` : "  Band under the rake: not counted (the triangle starts at the top plate); type `rakeHeel`, the rake's underside above the plate at the wall's end, to count it.");
  for (const n of s.gableNotes || []) l.push(`  ${n}`);
  if (s.gableOpenings > 0 && (s.jChannel || s.trim || s.undersill || s.flashing || s.tape || s.caulk)) l.push(`  Gable vents: ${s.gableOpenings} vent(s) or window(s) in the gable triangles, ${s.gableVents === "flanged" ? "flanged (their own flange or mounting block: taped, flashed and caulked; no J-channel, trim or undersill)" : "trimmed as windows (head, sill and 2 jambs)"} in the lines below.`);
  l.push(`  House wrap: ${s.netSqFt.toFixed(0)} sq ft of wall net of ${s.openingSqFt.toFixed(0)} sq ft of openings, ${s.wrapSqFt.toFixed(0)} with laps -> ${s.wrapRolls} roll(s) of ${s.wrapRollSqFt} sq ft${s.wrapLaid && s.wrapLaid.rolls > s.wrapAreaRolls ? ` (rolled out: ${s.wrapLaid.courses} course(s) of ${s.wrapLaid.width} in wrap, ${s.wrapLaid.feet.toFixed(0)} ft, over the ${s.wrapAreaRolls} the area gives)` : ""}${s.wrapPrice != null ? `, ${(s.wrapRolls * s.wrapPrice).toFixed(2)} at ${s.wrapPrice} each` : ""}`);
  l.push(`  Corner boards: ${s.corners} outside corners x 2 = ${s.cornerBoards} boards of ${s.cornerStock / 12} ft${s.cornerPrice != null ? `, ${(s.cornerBoards * s.cornerPrice).toFixed(2)} at ${s.cornerPrice} each` : ""}`);
  if (s.insideCorners) l.push(`  Inside corner posts: ${s.insideCorners.corners} inside corner(s), one post each, ${s.height / 12} ft high in ${s.insideCorners.stock / 12} ft pieces -> ${s.insideCorners.posts} post(s) (waste added)${s.insideCorners.price != null ? `, ${(s.insideCorners.posts * s.insideCorners.price).toFixed(2)} at ${s.insideCorners.price} each` : ""}`);
  if (s.jChannel) l.push(`  J-channel: round ${s.jChannel.openings} opening(s) (windows head, sill and 2 jambs; doors head and 2 jambs; heads and sills ${s.jChannel.extend} in past each jamb)${s.jChannel.rakeFeet > 0 ? ` and ${s.jChannel.rakeFeet.toFixed(1)} ft up the gable rakes` : ""}, ${s.jChannel.feet.toFixed(0)} ft packed into ${(s.jChannel.stock / 12).toFixed(2).replace(/\.?0+$/, "")} ft pieces -> ${s.jChannel.pieces} pieces (waste added)${s.jChannel.price != null ? `, ${(s.jChannel.pieces * s.jChannel.price).toFixed(2)} at ${s.jChannel.price} each` : ""}; the soffit's J-channel is with the soffit and fascia`);
  if (s.undersill) l.push(`  Undersill trim: under ${s.undersill.windows} window(s), ${s.undersill.feet.toFixed(0)} ft packed into ${(s.undersill.stock / 12).toFixed(2).replace(/\.?0+$/, "")} ft pieces -> ${s.undersill.pieces} pieces (waste added)${s.undersill.price != null ? `, ${(s.undersill.pieces * s.undersill.price).toFixed(2)} at ${s.undersill.price} each` : ""}`);
  if (s.flashing) l.push(`  Head flashing: ${s.flashing.openings} opening(s), ${s.flashing.feet.toFixed(0)} ft packed into ${s.flashing.stock / 12} ft pieces -> ${s.flashing.pieces} pieces (waste added)${s.flashing.price != null ? `, ${(s.flashing.pieces * s.flashing.price).toFixed(2)} at ${s.flashing.price} each` : ""}`);
  if (s.starter) l.push(`  Starter strip: ${s.starter.feet.toFixed(0)} ft along the base of ${s.starter.walls} wall(s) packed into ${s.starter.stock / 12} ft boards -> ${s.starter.boards} boards (waste added)${s.starter.price != null ? `, ${(s.starter.boards * s.starter.price).toFixed(2)} at ${s.starter.price} each` : ""}`);
  if (s.trim) l.push(`  Opening trim: ${s.trim.doors} door(s) x (head + 2 jambs), ${s.trim.windows} window(s) x (head + sill + 2 jambs), ${s.trim.width} in boards, ${s.trim.feet.toFixed(0)} ft packed into ${s.trim.stock / 12} ft boards -> ${s.trim.boards} boards (waste added)${s.trim.price != null ? `, ${(s.trim.boards * s.trim.price).toFixed(2)} at ${s.trim.price} each` : ""}`);
  if (s.tape) l.push(`  Opening tape: ${s.tape.openings} opening(s), ${s.tape.feet.toFixed(0)} ft of sill and jamb runs in ${s.tape.rollFeet} ft rolls -> ${s.tape.rolls} roll(s) (waste added)${s.tape.price != null ? `, ${(s.tape.rolls * s.tape.price).toFixed(2)} at ${s.tape.price} each` : ""}`);
  if (s.caulk) l.push(`  Caulk: ${s.caulk.feet.toFixed(0)} ft round openings and corner boards, ${s.caulk.bead} in fillet bead, ${s.caulk.feetPerTube.toFixed(0)} ft per ${s.caulk.tubeOz} oz tube -> ${s.caulk.tubes} tube(s) (waste added)${s.caulk.price != null ? `, ${(s.caulk.tubes * s.caulk.price).toFixed(2)} at ${s.caulk.price} each` : ""}`);
  if (s.nails) l.push(`  Siding nails: ${s.nails.count} at ${s.nails.spacing} in along ${s.nails.rows} row(s) of runs, ${s.nails.lb.toFixed(1)} lb -> ${s.nails.boxes} box(es) of ${s.nails.boxLb} lb${s.nails.price != null ? `, ${(s.nails.boxes * s.nails.price).toFixed(2)} at ${s.nails.price} each` : ""}`);
  l.push(`  Soffit and fascia, ${s.trim ? "" : "window and door trim, "}${s.flashing && s.tape ? "" : s.flashing ? "sill and jamb flashing, " : s.tape ? "head flashing, " : "flashing, "}${s.nails ? "" : "nails, "}${s.caulk ? "" : "caulk, "}and paint are not counted; exposure, stock lengths, coverage and prices are figures you type.`);
  return l;
}
