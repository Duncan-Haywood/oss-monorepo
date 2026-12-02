// @ts-check
// Soffit panels, fascia boards and J-channel under the roof's overhangs, counted
// from the roof the plan already has (`--roof`), not from a perimeter guess.
//
// Eaves run along the plan's roof length (gable) or on all four sides (hip),
// each `overhang` deep. Rakes (gable ends) run up the slope, `gableOverhang`
// deep; a rake soffit is optional (`rakeSoffit`, default off: most houses leave
// the rake open or box it with a fascia only). With `panelRun: "along"` soffit panels lie parallel to the
// wall, `panelWidth` wide (default 12 in), so an overhang takes
// ceil(overhang / panelWidth) courses; each course's run is packed into stock
// panels by first fit decreasing. Fascia boards follow the eave and rake runs
// and are packed the same way. J-channel is the length of wall the soffit meets.
// Frieze board (2026-11-07, `frieze: true`, `friezeStock` length, default 192 in, `friezePrice`): one board along every wall the soffit meets, the same runs as the J-channel, packed into stock with the same waste; off by default so earlier totals do not move.
// Panels hung across the overhang (2026-12-01, `panelRun: "across"`): the way vinyl and aluminium soffit is
// usually hung, each piece cut to the overhang depth and running wall to fascia, one piece per panel width
// of eave (ceil(run / panelWidth)), the pieces packed into stock panels. The default since 2026-12-01
// (soffit-across-default): "along" took a second full course for any overhang over one panel width, up to
// 50% more panels on soffit-bench.mjs's 36 houses; `panelRun: "along"` keeps the courses above.
// Not counted: corner mitres, drip edge (the
// roof's own count), nails, caulk and paint; a cross wing of a different pitch than the main roof (noted).
// Outline roofs (2026-11-26): an all-hip roof read from a plan outline the framing model cannot split
// (roofoutline.mjs `outlineRoof`, passed in place of the framed roof) has an eave on every side of its
// eave line and no rakes; each side of that line is one eave run, so a rectangle's outline gives the same
// runs as roof.mjs's hip roof on it (L + 2 x overhang twice, W + 2 x overhang twice).
import { packPieces } from "./trim.mjs";

import { textNumberErrors } from "./numfields.mjs";
/** @typedef {{ panelWidth?: number, panelStock?: number, fasciaStock?: number, channelStock?: number, waste?: number, rakeSoffit?: boolean, ventedPanelNfa?: number, panelPrice?: number, fasciaPrice?: number, channelPrice?: number, frieze?: boolean, friezeStock?: number, friezePrice?: number, panelRun?: "along" | "across" }} Eaves */

/** @param {Eaves} d */
export function validateEaves(d) {
  const e = [];
  if (d == null || typeof d !== "object" || Array.isArray(d)) return ["Eave settings are an object."];
  e.push(...textNumberErrors(d, ['channelPrice', 'channelStock', 'friezePrice', 'friezeStock', 'fasciaPrice', 'fasciaStock', 'panelPrice', 'panelStock', 'panelWidth', 'ventedPanelNfa', 'waste']));
  if (e.length) return e;
  if (d.panelWidth != null && !(d.panelWidth >= 6 && d.panelWidth <= 24)) e.push("Soffit panel width must be between 6 and 24 inches.");
  for (const [k, n] of /** @type {const} */ ([["panelStock", "Soffit panel"], ["fasciaStock", "Fascia board"], ["channelStock", "J-channel"]])) {
    const v = d[k];
    if (v != null && !(v >= 48 && v <= 288)) e.push(`${n} length must be between 48 and 288 inches.`);
  }
  if (d.panelRun != null && d.panelRun !== "along" && d.panelRun !== "across") e.push('Soffit panel run is "along" (parallel to the wall) or "across" (wall to fascia).');
  if (d.frieze != null && typeof d.frieze !== "boolean") e.push("Frieze board is true or false.");
  if (d.friezeStock != null && !(d.friezeStock >= 48 && d.friezeStock <= 288)) e.push("Frieze board length must be between 48 and 288 inches.");
  if (d.friezePrice != null && !(d.friezePrice >= 0)) e.push("Frieze board price cannot be negative.");
  if (d.ventedPanelNfa != null && !(d.ventedPanelNfa > 0 && d.ventedPanelNfa <= 400)) e.push("Vented soffit panel net free area must be between 0 and 400 sq in per panel.");
  if (d.waste != null && !(d.waste >= 0 && d.waste <= 0.3)) e.push("Eave waste must be between 0 and 0.3.");
  return e;
}

/**
 * @param {Eaves} d
 * @param {any} roof the layoutRoof result, or an `outlineRoof` result (roofoutline.mjs: all-hip, eaves on every side of `eaveLine`)
 * @param {any} [vent] the layoutVentilation result; with `d.ventedPanelNfa` (label net free area of one
 *   vented stock panel, sq in) the low-vent area it asks of the soffit is turned into vented panels
 */
export function layoutEaves(d, roof, vent) {
  const errors = validateEaves(d);
  if (errors.length) return { ok: false, errors };
  if (!roof || !roof.ok) return { ok: false, errors: ["Soffit and fascia need a roof in the plan (`roof`, or --roof)."] };
  const outline = Array.isArray(roof.eaveLine);
  const pw = d.panelWidth ?? 12, panelStock = d.panelStock ?? 144, fasciaStock = d.fasciaStock ?? 192, channelStock = d.channelStock ?? 144;
  const waste = d.waste ?? 0.1, rakeSoffit = d.rakeSoffit === true;
  const oh = roof.overhang, rake = outline ? 0 : roof.gableOverhang;
  const hip = outline || roof.shape === "hip";
  const L = roof.length, W = roof.width;
  /** @type {number[]} */ let eaveRuns, rakeRuns;
  let wingCount = 0;
  if (outline) {
    /** @type {{ x: number, y: number }[]} */ const e = roof.eaveLine;
    eaveRuns = e.map((a, i) => { const b = e[(i + 1) % e.length]; return Math.hypot(b.x - a.x, b.y - a.y); });
    rakeRuns = [];
  } else if (hip) { eaveRuns = [L + 2 * oh, L + 2 * oh, W + 2 * oh, W + 2 * oh]; rakeRuns = []; }
  else { eaveRuns = [L + 2 * rake, L + 2 * rake]; rakeRuns = [roof.slope, roof.slope, roof.slope, roof.slope]; }
  // A cross wing (equal pitch only) replaces the stretch of main eave it sits on, `width + 2 x overhang`
  // (the valley meets the main eave line a wing half-width plus overhang either side), with its own two eaves,
  // each from the wing's gable end to that corner, and two rakes up the wing's gable end.
  /** @type {string[]} */ const wingNotes = [];
  for (const wg of (hip ? [] : roof.wings || [])) {
    if (Math.abs(wg.pitch - roof.pitch) > 1e-9) { wingNotes.push(`A cross wing ${wg.width / 12} ft wide has its own pitch, so its overhangs are not counted (equal pitch only).`); continue; }
    const cut = wg.width + 2 * oh, i = eaveRuns.findIndex((r) => r >= cut);
    if (i < 0) { wingNotes.push("A cross wing is wider than the main eave it sits on; its overhangs are not counted."); continue; }
    eaveRuns[i] -= cut;
    eaveRuns.push(wg.eaveLineRun, wg.eaveLineRun);
    rakeRuns.push(wg.rakeRun, wg.rakeRun);
    wingCount++;
  }
  const eaveCourses = oh > 0 ? Math.ceil(oh / pw - 1e-9) : 0;
  const rakeCourses = rakeSoffit && rake > 0 ? Math.ceil(rake / pw - 1e-9) : 0;
  /** @type {number[]} */ const soffitRuns = [];
  for (const r of eaveRuns) for (let c = 0; c < eaveCourses; c++) soffitRuns.push(r);
  for (const r of rakeRuns) for (let c = 0; c < rakeCourses; c++) soffitRuns.push(r);
  // across: one piece the overhang deep per panel width of each run, instead of courses along it
  const across = d.panelRun !== "along";
  /** @type {number[]} */ const acrossPieces = [];
  if (across) {
    if (oh > 0) for (const r of eaveRuns) for (let i = Math.ceil(r / pw - 1e-9); i > 0; i--) acrossPieces.push(oh);
    if (rakeSoffit && rake > 0) for (const r of rakeRuns) for (let i = Math.ceil(r / pw - 1e-9); i > 0; i--) acrossPieces.push(rake);
  }
  const soffitSqFt = (eaveRuns.reduce((a, b) => a + b, 0) * oh + (rakeSoffit ? rakeRuns.reduce((a, b) => a + b, 0) * rake : 0)) / 144;
  const up = (/** @type {number} */ n) => Math.ceil(n * (1 + waste) - 1e-9);
  const sPieces = across ? acrossPieces : soffitRuns;
  const sp = sPieces.length ? packPieces(sPieces, panelStock) : { boards: 0, usedIn: 0 };
  const fasciaRuns = [...eaveRuns, ...rakeRuns];
  const fp = packPieces(fasciaRuns, fasciaStock);
  const channelRuns = [...(oh > 0 ? eaveRuns : []), ...(rakeSoffit ? rakeRuns : [])];
  const cp = channelRuns.length ? packPieces(channelRuns, channelStock) : { boards: 0, usedIn: 0 };
  const friezeStock = d.friezeStock ?? 192;
  const zp = d.frieze === true && channelRuns.length ? packPieces(channelRuns, friezeStock) : null;
  const frieze = zp ? up(zp.boards) : 0;
  const panels = up(sp.boards), fascia = up(fp.boards), channel = up(cp.boards);
  const money = (/** @type {number | undefined} */ p, /** @type {number} */ q) => (p != null ? q * p : 0);
  // Vented panels stand in for solid ones, so they never exceed the panels counted; the area is the
  // ventilation result's low (intake) requirement, less nothing already given by separate soffit vents.
  /** @type {{ needed: number, fits: boolean, solid: number } | null} */ let vented = null;
  if (d.ventedPanelNfa != null && vent && vent.ok && vent.lowerSqIn > 1e-9) {
    const needed = Math.ceil(vent.lowerSqIn / d.ventedPanelNfa - 1e-9);
    vented = { needed, fits: needed <= panels, solid: Math.max(0, panels - needed) };
  }
  const priced = d.panelPrice != null || d.fasciaPrice != null || d.channelPrice != null || (d.frieze === true && d.friezePrice != null);
  return {
    ok: true, errors: [], shape: outline ? "outline" : hip ? "hip" : "gable", waste, panelRun: across ? "across" : "along", soffitPieces: across ? acrossPieces.length : null, panelWidth: pw, panelStock, fasciaStock, channelStock, rakeSoffit,
    eaveRuns: eaveRuns.length, eaveFeet: eaveRuns.reduce((a, b) => a + b, 0) / 12, rakeFeet: rakeRuns.reduce((a, b) => a + b, 0) / 12,
    wings: wingCount, wingNotes, ventedPanels: vented ? Math.min(vented.needed, panels) : null, solidPanels: vented ? vented.solid : null, ventedFits: vented ? vented.fits : null, ventedPanelNfa: d.ventedPanelNfa ?? null, soffitSqFt, eaveCourses, rakeCourses, panels, fascia, channel,
    cost: priced ? money(d.panelPrice, panels) + money(d.fasciaPrice, fascia) + money(d.channelPrice, channel) + money(d.friezePrice, frieze) : null,
    frieze: d.frieze === true ? { boards: frieze, stock: friezeStock, feet: zp ? zp.usedIn / 12 : 0, price: d.friezePrice ?? null } : null,
    panelPrice: d.panelPrice ?? null, fasciaPrice: d.fasciaPrice ?? null, channelPrice: d.channelPrice ?? null,
  };
}

/** @param {any} s */
export function eavesText(s) {
  const l = [];
  const m = (/** @type {number} */ q, /** @type {number | null} */ p) => (p != null ? `, ${(q * p).toFixed(2)} at ${p} each` : "");
  l.push(`  Soffit: ${s.soffitSqFt.toFixed(0)} sq ft under ${s.eaveFeet.toFixed(0)} ft of eave${s.rakeSoffit ? ` and ${s.rakeFeet.toFixed(0)} ft of rake` : ""}, ${s.panelRun === "across" ? `${s.soffitPieces} pieces of ${s.panelWidth} in panel cut across the overhang` : `${s.eaveCourses} course(s) of ${s.panelWidth} in panels`} -> ${s.panels} panels of ${s.panelStock / 12} ft (${(100 * s.waste).toFixed(0)}% waste added)${m(s.panels, s.panelPrice)}`);
  if (s.ventedPanels != null) l.push(`  Vented soffit: ${s.ventedPanels} of the ${s.panels} panels vented (${s.ventedPanelNfa} sq in each) to give the intake area the ventilation sizing asks for, ${s.solidPanels} solid${s.ventedFits ? "" : "; the soffit has too few panels to carry it, so use a higher-NFA panel or continuous vent"}`);
  l.push(`  Fascia: ${(s.eaveFeet + s.rakeFeet).toFixed(0)} ft (eave${s.rakeFeet ? " and rake" : ""}) -> ${s.fascia} boards of ${s.fasciaStock / 12} ft${m(s.fascia, s.fasciaPrice)}`);
  l.push(`  J-channel: ${s.channel} pieces of ${s.channelStock / 12} ft along the wall${m(s.channel, s.channelPrice)}`);
  if (s.frieze) l.push(`  Frieze board: ${s.frieze.feet.toFixed(0)} ft along the wall -> ${s.frieze.boards} boards of ${s.frieze.stock / 12} ft${m(s.frieze.boards, s.frieze.price)}`);
  if (s.shape === "outline") l.push(`  Under the all-hip roof read from the outline: an eave on each of its ${s.eaveRuns} sides, no rakes.`);
  if (s.wings) l.push(`  ${s.wings} cross wing(s): each replaces ${"`width + 2 x overhang`"} of main eave with its own two eaves and two gable-end rakes.`);
  for (const n of s.wingNotes || []) l.push("  " + n);
  l.push("  Corner mitres, drip edge, nails, caulk and paint are not counted; widths, stock lengths and prices are figures you type.");
  return l;
}
