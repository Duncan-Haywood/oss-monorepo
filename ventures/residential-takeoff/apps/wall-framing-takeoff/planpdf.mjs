// @ts-check
// A plan PDF as the sketch's underlay: the sheet's vector line work drawn at
// its printed scale, so walls traced over it come out at their real lengths,
// with every line end a point the cursor can snap to.
//
// The reading is the free PDF Plan Takeoff's (`geometry.mjs`, `scale.mjs`,
// `pdf-parser.mjs`, `pdf-text.mjs`, vendored byte for byte; `pdfsync.test.mjs`
// checks the copies). This module only turns one read page into what the
// sketch needs: an SVG picture of the page, a size in inches from the scale
// note (checked against the sheet's own dimension strings where it can be),
// and the line ends as points on that picture (0..1 across and down), which
// follow the picture when it is moved, rescaled or straightened.
//
// Nothing renders here and nothing leaves the device: the page reads the
// chosen file into bytes and hands them in.

import { readSheets } from "./geometry.mjs";
import { scaleNotes, sheetVerdict } from "./scale.mjs";
import { traceCorners } from "./sketch.mjs";
import { pairDoubleLines } from "./dxf.mjs";

/** @typedef {{ x: number, y: number }} Pt */
/** @typedef {{ u: number, v: number }} UV */

const MAX_SNAPS = 120000; // line ends kept for snapping on one page
const MAX_SVG_SEGS = 400000; // segments drawn in the picture

/**
 * Read a PDF's pages for the underlay.
 * @param {Uint8Array} bytes
 * @param {(b: Uint8Array) => Promise<Uint8Array|null>} inflate
 * @param {{ pages?: number[] }} [opts]
 * @returns {Promise<{ pages: any[], pageCount: number, error: string | null }>}
 */
export async function readPlanPdf(bytes, inflate, opts = {}) {
  let r;
  try { r = await readSheets(bytes, inflate, opts); } catch (e) { return { pages: [], pageCount: 0, error: "That PDF could not be read." }; }
  if (r.flags.notPdf) return { pages: [], pageCount: 0, error: "That file is not a PDF." };
  if (r.flags.encrypted) return { pages: [], pageCount: r.flags.pageCount, error: "That PDF is password-protected or encrypted; save an unprotected copy and try again." };
  return { pages: r.pages, pageCount: r.flags.pageCount, error: null };
}

/** The page's display size in points, after its /Rotate. */
export function displaySize(page) {
  const w = page.box[2] - page.box[0], h = page.box[3] - page.box[1];
  return page.rotate % 180 ? [h, w] : [w, h];
}

/** Sheet space (PDF points, y up) to display (points from the top left, y down), with /Rotate. */
export function toDisplay(page, x, y) {
  const [x0, y0, x1, y1] = page.box;
  switch (page.rotate) {
    case 90: return [y - y0, x - x0];
    case 180: return [x1 - x, y - y0];
    case 270: return [y1 - y, x1 - x];
    default: return [x - x0, y1 - y];
  }
}

/**
 * The scale the underlay is sized by. The dimension check wins when it agrees
 * with a note (or finds the set printed at half size); a sheet with one scale
 * note uses it; a sheet with several uses the one the dimensions support, else
 * the note printed most often (the main plan's views usually share it). Ratio
 * is real length over paper length (1/4" = 1'-0" is 48), the same for metric.
 * @returns {{ ratio: number, label: string, how: string } | null}
 */
export function underlayScale(page) {
  const notes = scaleNotes(page.runs || []);
  const usable = notes.filter((n) => n.ratio > 0);
  let v = null;
  try { v = sheetVerdict(page, notes); } catch (e) { v = null; }
  if (v && v.verdict === "confirmed") return { ratio: v.ratio, label: labelOf(usable, v.ratio), how: `the printed scale ${labelOf(usable, v.ratio)}, which ${v.support} of the sheet's ${v.of} dimension strings agree with` };
  if (v && v.verdict === "half size") return { ratio: v.ratio, label: labelOf(usable, v.noteRatio), how: `the dimension strings, which say this sheet was printed at half size (notes say ${labelOf(usable, v.noteRatio)}; the lengths are twice that)` };
  if (v && v.verdict === "inferred") return { ratio: v.ratio, label: v.label, how: `the dimension strings (${v.support} agree with ${v.label}; the sheet prints no scale)` };
  if (!usable.length) return null;
  const count = new Map();
  for (const n of usable) count.set(n.ratio, (count.get(n.ratio) || 0) + 1);
  let best = usable[0].ratio;
  for (const [r, c] of count) if (c > (count.get(best) || 0)) best = r;
  const many = count.size > 1;
  const warn = v && v.verdict === "mismatch" ? "; the dimension strings disagree with it, so check a known length" : "";
  return { ratio: best, label: labelOf(usable, best), how: `the printed scale ${labelOf(usable, best)}${many ? " (the sheet has views at other scales too)" : ""}${warn}` };
}

function labelOf(notes, ratio) {
  const n = notes.find((x) => x.ratio === ratio);
  return n ? n.label : `1:${ratio}`;
}

const xml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" })[c] || c);
const r1 = (n) => Math.round(n * 10) / 10;

/**
 * The page as SVG, in display points: strokes darker than fill edges, and the
 * text runs (room names, dimensions) so the picture reads like the sheet.
 * @returns {{ svg: string, segs: number, clipped: boolean }}
 */
export function pageSvg(page) {
  const [W, H] = displaySize(page);
  const segs = page.segs || [], paint = page.paint || [];
  const strokes = [], fills = [];
  let n = 0;
  for (let k = 0, i = 0; k + 3 < segs.length && n < MAX_SVG_SEGS; k += 4, i++, n++) {
    const [ax, ay] = toDisplay(page, segs[k], segs[k + 1]), [bx, by] = toDisplay(page, segs[k + 2], segs[k + 3]);
    if (![ax, ay, bx, by].every(Number.isFinite)) continue;
    (paint[i] === 2 ? fills : strokes).push(`M${r1(ax)} ${r1(ay)}L${r1(bx)} ${r1(by)}`);
  }
  const text = [];
  for (const t of page.runs || []) {
    if (!t || !Number.isFinite(t.x) || !Number.isFinite(t.y) || !(t.size > 0)) continue;
    const [x, y] = toDisplay(page, t.x, t.y);
    const ang = -((t.angle || 0) + (page.rotate === 90 ? -90 : page.rotate === 270 ? 90 : page.rotate === 180 ? 180 : 0));
    const rot = Math.abs(ang % 360) > 0.01 ? ` transform="rotate(${r1(ang)} ${r1(x)} ${r1(y)})"` : "";
    text.push(`<text x="${r1(x)}" y="${r1(y)}" font-size="${r1(t.size)}"${rot}>${xml(t.text)}</text>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${r1(W)} ${r1(H)}" width="${r1(W)}" height="${r1(H)}">`
    + `<rect width="100%" height="100%" fill="#fff"/>`
    + (fills.length ? `<path d="${fills.join("")}" stroke="#9a9a9a" stroke-width="0.4" fill="none"/>` : "")
    + (strokes.length ? `<path d="${strokes.join("")}" stroke="#000" stroke-width="0.6" fill="none" stroke-linecap="round"/>` : "")
    + (text.length ? `<g font-family="Helvetica,Arial,sans-serif" fill="#333">${text.join("")}</g>` : "")
    + `</svg>`;
  return { svg, segs: strokes.length + fills.length, clipped: segs.length / 4 > MAX_SVG_SEGS };
}

/**
 * The stroked line ends of a page as points on the picture (u across, v down,
 * 0..1), each once. Fill edges are left out: Revit paints a mask behind every
 * dimension's text, and its corners are not wall corners. Curve chords are left
 * out too (a door swing's dozens of chord ends would crowd the real corners).
 * @returns {UV[]}
 */
export function snapPoints(page) {
  const [W, H] = displaySize(page);
  if (!(W > 0) || !(H > 0)) return [];
  const segs = page.segs || [], paint = page.paint || [], curve = page.curve || [];
  const seen = new Set(), out = [];
  for (let k = 0, i = 0; k + 3 < segs.length && out.length < MAX_SNAPS; k += 4, i++) {
    if (paint[i] === 2 || curve[i]) continue;
    for (const [x, y] of [[segs[k], segs[k + 1]], [segs[k + 2], segs[k + 3]]]) {
      const [dx, dy] = toDisplay(page, x, y);
      if (!Number.isFinite(dx) || !Number.isFinite(dy) || dx < 0 || dy < 0 || dx > W || dy > H) continue;
      const key = `${Math.round(dx * 8)},${Math.round(dy * 8)}`; // 1/8 pt
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ u: dx / W, v: dy / H });
    }
  }
  return out;
}

/**
 * The picture's placement for a page at a scale: top left at the origin,
 * `ratio / 72` inches per point. With no scale, 40 ft across, as a photo is.
 * @param {any} page @param {{ ratio: number } | null} scale
 * @returns {{ x: number, y: number, w: number, h: number }}
 */
export function underlayTrace(page, scale) {
  const [W, H] = displaySize(page);
  const k = scale && scale.ratio > 0 ? scale.ratio / 72 : 480 / W;
  return { x: 0, y: 0, w: W * k, h: H * k };
}

/** A point on the picture (u, v) to the grid, through the trace's placement and turn. */
export function uvToGrid(t, u, v) {
  const [tl, tr, , bl] = traceCorners(t);
  return { x: tl.x + u * (tr.x - tl.x) + v * (bl.x - tl.x), y: tl.y + u * (tr.y - tl.y) + v * (bl.y - tl.y) };
}

/**
 * Line ends placed on the grid, bucketed so the nearest one to the cursor is
 * found without a scan of all of them.
 */
export class GridSnaps {
  /** @param {any} t the trace @param {UV[]} uv */
  constructor(t, uv, cell = 24) {
    this.cell = cell; this.grid = new Map(); this.count = 0;
    for (const p of uv) {
      const g = uvToGrid(t, p.u, p.v);
      const key = `${Math.floor(g.x / cell)},${Math.floor(g.y / cell)}`;
      let a = this.grid.get(key); if (!a) this.grid.set(key, (a = [])); a.push(g);
      this.count++;
    }
  }
  /**
   * The nearest line end within `tol` inches of `p`, else null. With `line`
   * (`{ axis: "h" | "v", at }`) only points within `tol` of that line count,
   * and the answer is put on it, so a square wall stays square.
   * @param {Pt} p @param {number} tol @param {{ axis: "h" | "v", at: number } | null} [line]
   * @returns {Pt | null}
   */
  near(p, tol, line = null) {
    if (!(tol > 0)) return null;
    const c = this.cell, r = Math.ceil(tol / c), i0 = Math.floor(p.x / c), j0 = Math.floor(p.y / c);
    let best = null, bestD = tol;
    for (let i = i0 - r; i <= i0 + r; i++) for (let j = j0 - r; j <= j0 + r; j++) {
      for (const g of this.grid.get(`${i},${j}`) || []) {
        if (line && Math.abs((line.axis === "h" ? g.y : g.x) - line.at) > tol) continue;
        const d = Math.hypot(g.x - p.x, g.y - p.y);
        if (d <= bestD) { bestD = d; best = g; }
      }
    }
    if (!best) return null;
    if (line) return line.axis === "h" ? { x: best.x, y: line.at } : { x: line.at, y: best.y };
    return { x: best.x, y: best.y };
  }
}

/**
 * Everything the sketch needs from one page of a plan PDF.
 * @returns {{ ok: true, svg: string, trace: { x: number, y: number, w: number, h: number }, uv: UV[], scale: { ratio: number, label: string, how: string } | null, scanned: boolean, clipped: boolean } | { ok: false, error: string }}
 */
export function planUnderlay(page) {
  if (!page) return { ok: false, error: "That page is not in the PDF." };
  const [W, H] = displaySize(page);
  if (!(W > 0) || !(H > 0)) return { ok: false, error: "That page has no size." };
  const lines = (page.segs || []).length / 4;
  if (!lines) {
    const pictures = (page.images || []).length;
    return { ok: false, error: pictures ? "That page is a scanned picture, not line work. Save the page as a PNG or JPEG and trace over it as a picture (then set its scale with two clicks)." : "That page has no line work to trace." };
  }
  const scale = underlayScale(page);
  const { svg, clipped } = pageSvg(page);
  return { ok: true, svg, trace: underlayTrace(page, scale), uv: snapPoints(page), scale, scanned: false, clipped };
}

const RETURN_MIN = 12; // inches: the shortest wall piece kept, and only as a return bridged across a door gap
const MAX_BOX_SEGS = 20000; // stroked lines in one box before it is refused as too dense to pair

/**
 * Wall centre lines found in a box on the plan PDF, without clicking them.
 * Architects draw a wall as its two faces, so the lines inside the
 * box (grid inches, through the picture's placement, scale and turn) are
 * paired by `pairDoubleLines`, the DXF reader's face pairing: parallel lines
 * 2.5 to 14 in apart that overlap along most of the shorter one. Only paired
 * lines are kept (a single line is a dimension, a leader or a door leaf, not a
 * wall), centre lines under 2 ft are dropped (a text mask, a jamb), and a wall
 * end within half the two walls' thicknesses of another wall's centre line is
 * carried onto it, so a partition meets the wall it butts and the sketch's
 * corners and tees close. Walls drawn only as a solid filled band (the poché
 * Revit, ArchiCAD and AutoCAD hatches print, with no stroked outline) are read
 * too: a fill's edges are its faces, so they go into the same pairing, except
 * a fill with text inside it (the white mask Revit paints behind a dimension
 * or a room name), which is a mask, not a wall. A wall drawn both ways (a fill
 * and its outline) is one wall: coincident faces merge before pairing. The
 * result is a sketch to correct, not a takeoff: curves are not read, and a
 * wall broken by a door or window comes in whole, with the opening on it, only
 * where the gap has a swing arc or a glazing line drawn in it
 * (`bridgeDoorGaps`), or, unless `opts.cased` is false, with nothing drawn in
 * it, as a cased opening (`cased: true`, framed like a door, for the user to
 * confirm), and, on a wall drawn whole through its doorway, where a door's
 * swing arc has its hinge and latch on the wall (`swingArcDoors`, marked
 * `swing: true`), or from a leaf drawn part open with a short arc back to
 * the latch (`leafDoors`, also `swing: true`), and where two or more sliding
 * leaves are drawn staggered along a whole wall (`bypassDoors`, marked
 * `bypass: true`); `openings` lists those, by index into `walls`. `lines` counts the face lines read and
 * `filled` those that came from fills. A pair 1 to 2 ft long is kept only as a
 * return: one end on a found wall, a found wall of its thickness in line a door's
 * width away, and the gap between them bridged (a closet's 2 ft return beside a
 * bypass door; docs/plan-pdf-sdc-sheet.md). A pair whose faces are drawn along
 * less than 30% of its length on either side is turned down (`faceCover`)
 * while pairing, so its lines stay free to pair with the right partner, and
 * `thin` counts those turned down that were 2 ft or longer (one line may be
 * turned down with several partners).
 * @param {any} page a page from `readPlanPdf`
 * @param {{ x: number, y: number, w: number, h: number, a?: number }} trace the picture's placement on the grid
 * @param {{ x0: number, y0: number, x1: number, y1: number }} box grid inches, any two opposite corners
 * @param {{ cased?: boolean, swings?: boolean, bypass?: boolean, capOverhang?: boolean }} [opts] `cased: false` leaves empty gaps as two walls; `swings: false` reads no door from a swing arc or a part-open leaf beside a whole wall; `bypass: false` reads no bypass pair; `capOverhang: false` lets a face run on past the other face's end (a slab edge in line with a wall), for A/B benches only
 * @returns {{ ok: true, walls: { a: Pt, b: Pt, thickness: number }[], openings: { wall: number, kind: "door" | "window", offset: number, width: number, cased?: true, swing?: true, bypass?: true }[], lines: number, filled: number, thickness: number, thin: number } | { ok: false, error: string }}
 */
export function findWalls(page, trace, box, opts = {}) {
  if (!page || !trace) return { ok: false, error: "Open a plan PDF first." };
  const [W, H] = displaySize(page);
  if (!(W > 0) || !(H > 0)) return { ok: false, error: "That page has no size." };
  if (![box?.x0, box?.y0, box?.x1, box?.y1].every(Number.isFinite)) return { ok: false, error: "Click two corners of a box round the floor plan." };
  const bx0 = Math.min(box.x0, box.x1), bx1 = Math.max(box.x0, box.x1), by0 = Math.min(box.y0, box.y1), by1 = Math.max(box.y0, box.y1);
  if (bx1 - bx0 < 24 || by1 - by0 < 24) return { ok: false, error: "That box is too small; drag it round the whole floor plan." };
  const inBox = (p) => p.x >= bx0 - 1 && p.x <= bx1 + 1 && p.y >= by0 - 1 && p.y <= by1 + 1;
  const segs = page.segs || [], paint = page.paint || [], curve = page.curve || [];
  /** @type {{ layer: string, a: Pt, b: Pt }[]} */
  const lines = [];
  /** @type {{ a: Pt, b: Pt, curve: boolean }[]} */
  const marks = []; // every piece in the box, curve chords and short ones too: what a door gap is checked against
  const masked = maskedFills(page);
  let filled = 0;
  for (let k = 0, i = 0; k + 3 < segs.length; k += 4, i++) {
    if (masked.has(i)) continue;
    const [ax, ay] = toDisplay(page, segs[k], segs[k + 1]), [bx, by] = toDisplay(page, segs[k + 2], segs[k + 3]);
    if (![ax, ay, bx, by].every(Number.isFinite)) continue;
    const a = uvToGrid(trace, ax / W, ay / H), b = uvToGrid(trace, bx / W, by / H);
    if (!inBox(a) || !inBox(b)) continue;
    if (marks.length <= MAX_BOX_SEGS * 4) marks.push({ a, b, curve: !!curve[i] });
    if (curve[i] || Math.hypot(b.x - a.x, b.y - a.y) < 6) continue;
    lines.push({ layer: "walls", a, b });
    if (paint[i] === 2) filled++;
    if (lines.length > MAX_BOX_SEGS) return { ok: false, error: `More than ${MAX_BOX_SEGS} lines in that box; drag a tighter box round one floor plan.` };
  }
  if (!lines.length) return { ok: false, error: "No drawn lines in that box." };
  // the face check runs inside the pairing, before a pair is taken, so a pair
  // whose faces are mostly undrawn (a switch symbol beside a wall face) leaves
  // that face free to pair with the wall's real other face
  let thin = 0;
  const accept = (/** @type {{ a: Pt, b: Pt }} */ c) => {
    if (faceCover(c, lines) >= MIN_FACE_COVER) return true;
    if (Math.hypot(c.b.x - c.a.x, c.b.y - c.a.y) >= 24) thin++;
    return false;
  };
  const r = pairDoubleLines(lines, { minT: 2.5, maxT: 14, angTol: 0.5 * Math.PI / 180, capOverhang: opts.capOverhang !== false, stepFaces: true, accept });
  // pairDoubleLines puts its paired centre lines first, then the unpaired runs
  const paired = r.segs.slice(0, r.pairs).map((s) => ({ a: { ...s.a }, b: { ...s.b }, thickness: /** @type {any} */ (s).thickness ?? r.thickness }));
  const plen = (/** @type {{ a: Pt, b: Pt }} */ w) => Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
  const walls = paired.filter((w) => plen(w) >= 24);
  mergeTwins(walls);
  joinEnds(walls);
  // a return: a pair 1 to 2 ft long (a closet's 2 ft return beside a bypass
  // door) is kept only when one of its ends lands on a wall already found and
  // a door gap then joins it to a wall in line; any other short pair is a
  // jamb, a text mask or casework, and stays dropped
  // a door gap's width from a wall of the same thickness (within an inch) in
  // line with it. Walls are bridged among themselves first, so a return that
  // is not joined never stands in another opening's way.
  const cased = opts.cased !== false;
  const first = bridgeDoorGaps(walls, marks, r.thickness, { cased });
  const found = first.length;
  /** @type {any[]} */
  const all = [...first];
  for (const w of paired) if (plen(w) >= RETURN_MIN && plen(w) < 24) all.push({ ...w, ret: true, openings: [] });
  const attached = joinEnds(all, found);
  const returns = all.slice(found).filter((w, k) => attached.has(found + k) && first.some((v) => facesAcrossGap(w, v)));
  const bridged = returns.length
    ? bridgeDoorGaps([...first, ...returns], marks, r.thickness, { cased }).filter((w) => !(/** @type {any} */ (w).ret && !w.openings.length))
    : first;
  if (opts.bypass !== false) bypassDoors(bridged, marks);
  if (opts.swings !== false) { swingArcDoors(bridged, marks); leafDoors(bridged, marks); }
  const q = (v) => Math.round(v * 16) / 16;
  /** @type {{ wall: number, kind: "door" | "window", offset: number, width: number, cased?: true, swing?: true, bypass?: true }[]} */
  const openings = [];
  /** @type {{ a: Pt, b: Pt, thickness: number }[]} */
  const out = [];
  for (const w of bridged) {
    const o = { a: { x: q(w.a.x), y: q(w.a.y) }, b: { x: q(w.b.x), y: q(w.b.y) }, thickness: w.thickness };
    if (Math.hypot(o.b.x - o.a.x, o.b.y - o.a.y) < 24) continue;
    for (const op of w.openings) openings.push({ wall: out.length, kind: op.kind, offset: q(op.offset), width: q(op.width), ...(op.cased ? { cased: /** @type {true} */ (true) } : {}), ...(/** @type {any} */ (op).swing ? { swing: /** @type {true} */ (true) } : {}), ...(/** @type {any} */ (op).bypass ? { bypass: /** @type {true} */ (true) } : {}) });
    out.push(o);
  }
  return { ok: true, walls: out, openings, lines: lines.length, filled, thickness: r.thickness, thin };
}

export const GAP_MIN = 18, GAP_MAX = 144; // inches: a closet door to a 12 ft slider or garage door
// a door leaf's length against its gap: a leaf is drawn the door's width, and
// the found walls' gap can run a few inches past the door to a jamb stub (on
// the VA sheet, a 48 in leaf in a 56 in gap); a pair of doors' leaves are each
// half the gap
export const LEAF_MIN = 0.4, LEAF_MAX = 1.2;

/**
 * Walls found in line with each other with a door-sized gap between them,
 * joined into one wall with the opening on it, so the takeoff counts a header,
 * kings and jacks there instead of the end studs of two walls. A PDF has no
 * layers, so a gap is only bridged on what is drawn in it, the way a framer
 * reads the sheet: a curve reaching into the gap (a door's swing arc, which
 * ends at the far jamb on the wall line) makes it a door; otherwise a line
 * running along the wall inside its thickness for at least 80% of the gap (the
 * glass or sill of a window drawn with its faces broken) makes it a window.
 * Other marks strictly inside the gap and the wall band (a sliding or pocket
 * door's leaves at an angle, a bifold) make it a door. A gap with nothing in
 * it is most often a cased opening (a doorway with no door, a garage door
 * drawn open, a pass-through), framed exactly like a door: a header over it,
 * kings and jacks each side, the top plate running across. So with
 * `opts.cased` (the default) it is joined too, as a door marked `cased: true`
 * for the user to confirm, since two separate walls that happen to line up
 * look the same on the sheet; with `cased: false` it stays two walls. A gap
 * that another found wall ends in or crosses (a hall meeting the wall) is
 * always left as two walls. Walls are "in line" when within half a degree and
 * an inch of each other's centre line. `GAP_MIN` to `GAP_MAX` wide.
 * @param {{ a: Pt, b: Pt, thickness: number }[]} walls
 * @param {{ a: Pt, b: Pt, curve: boolean }[]} marks every piece drawn in the box
 * @param {number} thickness the found walls' mean thickness
 * @param {{ cased?: boolean }} [opts] `cased: false` leaves empty gaps as two walls
 * @returns {{ a: Pt, b: Pt, thickness: number, openings: { kind: "door" | "window", offset: number, width: number, cased?: true }[] }[]}
 */
export function bridgeDoorGaps(walls, marks, thickness, opts = {}) {
  const cased = opts.cased !== false;
  const half = thickness / 2 + 1;
  /** @type {{ dx: number, dy: number, off: number, items: { i: number, t0: number, t1: number, p0: Pt, p1: Pt }[] }[]} */
  const groups = [];
  walls.forEach((w, i) => {
    const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
    if (!(L > 0)) return;
    let dx = (w.b.x - w.a.x) / L, dy = (w.b.y - w.a.y) / L;
    if (dx < -1e-9 || (Math.abs(dx) <= 1e-9 && dy < 0)) { dx = -dx; dy = -dy; }
    const off = -w.a.x * dy + w.a.y * dx;
    let g = groups.find((q) => Math.abs(q.dx * dy - q.dy * dx) < Math.sin(0.5 * Math.PI / 180) && Math.abs(q.off - off) < 1);
    if (!g) groups.push(g = { dx, dy, off, items: [] });
    const ta = w.a.x * dx + w.a.y * dy, tb = w.b.x * dx + w.b.y * dy;
    g.items.push(ta <= tb ? { i, t0: ta, t1: tb, p0: w.a, p1: w.b } : { i, t0: tb, t1: ta, p0: w.b, p1: w.a });
  });
  const result = walls.map((w) => ({ ...w, openings: /** @type {{ kind: "door" | "window", offset: number, width: number, cased?: true }[]} */ ([...(/** @type {any} */ (w).openings || [])]) }));
  const gone = new Set();
  for (const g of groups) {
    if (g.items.length < 2) continue;
    g.items.sort((p, q) => p.t0 - q.t0);
    const along = (p) => p.x * g.dx + p.y * g.dy, across = (p) => -p.x * g.dy + p.y * g.dx - g.off;
    /** A line from inside the opening's band (2 in of slack each end) out of it, at 30° or more to the wall, `LEAF_MIN` to `LEAF_MAX` of the gap long. */
    const isLeaf = (/** @type {{ a: Pt, b: Pt }} */ m, /** @type {number} */ e, /** @type {number} */ s) => {
      const ml = Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y), gap = s - e;
      if (!(ml >= LEAF_MIN * gap && ml <= LEAF_MAX * gap)) return false;
      const aa = across(m.a), ab = across(m.b);
      if (Math.abs(aa - ab) < ml * Math.sin(30 * Math.PI / 180)) return false;
      const foot = (/** @type {Pt} */ p, /** @type {number} */ c) => { const t = along(p); return t >= e - 2 && t <= s + 2 && Math.abs(c) <= half; };
      return (foot(m.a, aa) && Math.abs(ab) > half) || (foot(m.b, ab) && Math.abs(aa) > half);
    };
    /** What is drawn in the gap from `e` to `s` along this line: "door", "window", "cased" (nothing) or null (a hall: leave it). */
    const gapKind = (e, s) => {
      const inBand = (p, lo, hi) => { const t = along(p); return t > lo && t < hi && Math.abs(across(p)) <= half; };
      // another found wall ending in or crossing the gap: a hall or a tee, not an opening
      for (const w of walls) {
        if (inBand(w.a, e + 1, s - 1) || inBand(w.b, e + 1, s - 1)) return null;
        const A = across(w.a), B = across(w.b);
        if (A * B < 0) { const t = along(w.a) + (along(w.b) - along(w.a)) * (A / (A - B)); if (t > e + 1 && t < s - 1) return null; }
      }
      let other = false;
      for (const m of marks) {
        if (m.curve && [m.a, m.b].some((p) => inBand(p, e - 1, s + 1))) return "door";
      }
      // a door leaf: a straight line standing off the wall from a point in the
      // opening, about a door's width long. Checked before the window test,
      // because a CAD export often draws its swing arc as straight chords (no
      // curve to find) and its room fills meeting on the centre line across
      // the doorway, a line the window test would take for glass.
      for (const m of marks) if (!m.curve && isLeaf(m, e, s)) return "door";
      for (const m of marks) {
        if (m.curve) continue;
        const ta = along(m.a), tb = along(m.b), aa = across(m.a), ab = across(m.b);
        const ml = Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y);
        if (ml > 0 && Math.abs(aa - ab) < ml * Math.sin(2 * Math.PI / 180) && Math.abs(aa) < half - 1.5 && Math.abs(ab) < half - 1.5 &&
          Math.min(Math.max(ta, tb), s) - Math.max(Math.min(ta, tb), e) >= 0.8 * (s - e)) return "window";
        const mid = { x: (m.a.x + m.b.x) / 2, y: (m.a.y + m.b.y) / 2 };
        if ([m.a, m.b, mid].some((p) => inBand(p, e + 1, s - 1))) other = true;
      }
      return other ? "door" : cased ? "cased" : null;
    };
    let cur = null;
    for (const it of g.items) {
      if (cur) {
        const gap = it.t0 - cur.t1;
        const kind = gap >= GAP_MIN && gap <= GAP_MAX ? gapKind(cur.t1, it.t0) : null;
        if (kind) {
          const host = result[cur.i];
          const L0 = Math.hypot(host.b.x - host.a.x, host.b.y - host.a.y);
          // the host now runs p0 -> the new piece's far end; flip its openings if it ran the other way
          if (host.a !== cur.p0) host.openings = host.openings.map((o) => ({ ...o, offset: L0 - o.offset - o.width }));
          const start = cur.t0;
          host.openings.push(kind === "cased" ? { kind: "door", offset: cur.t1 - start, width: gap, cased: true } : { kind, offset: cur.t1 - start, width: gap });
          const next = result[it.i], L1 = Math.hypot(next.b.x - next.a.x, next.b.y - next.a.y), flip = next.a !== it.p0;
          for (const o of next.openings) host.openings.push({ ...o, offset: (flip ? L1 - o.offset - o.width : o.offset) + it.t0 - start });
          host.a = cur.p0; host.b = it.p1;
          gone.add(it.i);
          cur = { i: cur.i, t0: cur.t0, t1: it.t1, p0: cur.p0, p1: it.p1 };
          continue;
        }
      }
      if (!cur || it.t1 > cur.t1) cur = it;
    }
  }
  return result.filter((_, i) => !gone.has(i));
}

/**
 * Whether wall `w` lies in line with wall `v` (within half a degree and an
 * inch of its centre line), is within an inch of its thickness, and the gap
 * between their ends along that line is a door's width (`GAP_MIN` to
 * `GAP_MAX`): the test a short return must pass before it may be bridged.
 * @param {{ a: Pt, b: Pt, thickness: number }} w @param {{ a: Pt, b: Pt, thickness: number }} v
 */
function facesAcrossGap(w, v) {
  if (Math.abs(w.thickness - v.thickness) > 1) return false;
  const L = Math.hypot(v.b.x - v.a.x, v.b.y - v.a.y), l = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
  if (!(L > 0) || !(l > 0)) return false;
  const ux = (v.b.x - v.a.x) / L, uy = (v.b.y - v.a.y) / L;
  if (Math.abs(ux * (w.b.y - w.a.y) - uy * (w.b.x - w.a.x)) / l > Math.sin(0.5 * Math.PI / 180)) return false;
  const across = (/** @type {Pt} */ p) => Math.abs((p.x - v.a.x) * -uy + (p.y - v.a.y) * ux);
  if (across(w.a) > 1 || across(w.b) > 1) return false;
  const along = (/** @type {Pt} */ p) => (p.x - v.a.x) * ux + (p.y - v.a.y) * uy;
  const lo = Math.min(along(w.a), along(w.b)), hi = Math.max(along(w.a), along(w.b));
  const gap = lo >= L ? lo - L : hi <= 0 ? -hi : -1;
  return gap >= GAP_MIN && gap <= GAP_MAX;
}

export const SWING_MIN = 18, SWING_MAX = 48; // inches: one door leaf, a closet door to a 4 ft door
const ARC_PIECE_MAX = 16; // inches: longest chord read as part of a swing arc
const ARC_JOIN = 0.3; // inches: piece ends this close are one point
const ARC_TURN_MAX = 30 * Math.PI / 180; // bend between neighbouring chords of one arc

/**
 * The swing arcs drawn on the sheet as chains of short pieces: curve chords
 * and straight ones alike, since a CAD export often flattens a door's swing
 * into a dozen straight chords with no curve flag (the Escondido ADU sheet's
 * doors 5 and 6, twelve 4.7 in chords each). A chain grows from a piece at
 * both ends through pieces that meet it end to end and bend the same way by
 * under 30 degrees, so a leaf or a jamb line meeting the arc at a right angle
 * stops it. A chain is kept as an arc when its points sit on one circle
 * (within an inch or 4% of the radius) that it sweeps 40 to 110 degrees of:
 * a door's quarter turn, or a door drawn part open (door 2 on the ADU sheet,
 * swung out 45 degrees). Circles (a sink, a toilet bowl, a range's burners)
 * sweep far more and tub corners are too small, so the caller's radius check
 * and this sweep check leave them out.
 * @param {{ a: Pt, b: Pt }[]} marks
 * @returns {{ c: Pt, r: number, p: Pt, q: Pt }[]} centre, radius and the two ends
 */
export function swingArcs(marks) {
  const pieces = marks.filter((m) => { const l = Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y); return l >= ARC_JOIN && l <= ARC_PIECE_MAX; });
  // end points bucketed on a 1 in grid, so a chain finds its neighbours without a scan
  const key = (/** @type {Pt} */ p) => `${Math.round(p.x)},${Math.round(p.y)}`;
  /** @type {Map<string, number[]>} */
  const at = new Map();
  pieces.forEach((m, i) => {
    for (const p of [m.a, m.b]) for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) {
      const k = `${Math.round(p.x) + dx},${Math.round(p.y) + dy}`;
      const l = at.get(k);
      if (l) { if (l.at(-1) !== i) l.push(i); } else at.set(k, [i]);
    }
  });
  const used = new Uint8Array(pieces.length);
  const dir = (/** @type {Pt} */ p, /** @type {Pt} */ q) => Math.atan2(q.y - p.y, q.x - p.x);
  const wrap = (/** @type {number} */ t) => Math.atan2(Math.sin(t), Math.cos(t));
  /** @type {{ c: Pt, r: number, p: Pt, q: Pt }[]} */
  const arcs = [];
  for (let s = 0; s < pieces.length; s++) {
    if (used[s]) continue;
    used[s] = 1;
    /** @type {Pt[]} */
    const pts = [pieces[s].a, pieces[s].b];
    let turnSign = 0;
    // grow forward from the last point, then backward from the first
    for (const forward of [true, false]) {
      for (;;) {
        const end = forward ? pts.at(-1) : pts[0], prev = forward ? pts.at(-2) : pts[1];
        if (!end || !prev) break;
        const heading = forward ? dir(prev, end) : dir(end, prev);
        let best = -1, bestNext = /** @type {Pt | null} */ (null), bestTurn = Infinity;
        for (const j of at.get(key(end)) || []) {
          if (used[j]) continue;
          const m = pieces[j];
          const [near, far] = Math.hypot(m.a.x - end.x, m.a.y - end.y) <= ARC_JOIN ? [m.a, m.b] : Math.hypot(m.b.x - end.x, m.b.y - end.y) <= ARC_JOIN ? [m.b, m.a] : [null, null];
          if (!near || !far) continue;
          const t = wrap((forward ? dir(near, far) : dir(far, near)) - heading);
          if (Math.abs(t) > ARC_TURN_MAX || Math.abs(t) < 1e-3) continue; // a straight run is a line, not an arc
          if (turnSign && Math.sign(t) !== turnSign) continue;
          if (Math.abs(t) < bestTurn) { best = j; bestNext = far; bestTurn = Math.abs(t); }
        }
        if (best < 0 || !bestNext) break;
        const t = wrap((forward ? dir(end, bestNext) : dir(bestNext, end)) - heading);
        turnSign = turnSign || Math.sign(t);
        used[best] = 1;
        if (forward) pts.push(bestNext); else pts.unshift(bestNext);
        if (pts.length > 400) break;
      }
    }
    if (pts.length < 4) continue;
    const p = pts[0], q = pts.at(-1), m = pts[Math.floor(pts.length / 2)];
    if (!p || !q || !m) continue;
    // the circle through the two ends and the middle point
    const d = 2 * (p.x * (m.y - q.y) + m.x * (q.y - p.y) + q.x * (p.y - m.y));
    if (Math.abs(d) < 1e-9) continue;
    const p2 = p.x * p.x + p.y * p.y, m2 = m.x * m.x + m.y * m.y, q2 = q.x * q.x + q.y * q.y;
    const c = { x: (p2 * (m.y - q.y) + m2 * (q.y - p.y) + q2 * (p.y - m.y)) / d, y: (p2 * (q.x - m.x) + m2 * (p.x - q.x) + q2 * (m.x - p.x)) / d };
    const r = Math.hypot(p.x - c.x, p.y - c.y);
    if (!(r > 0) || pts.some((v) => Math.abs(Math.hypot(v.x - c.x, v.y - c.y) - r) > Math.max(1, 0.04 * r))) continue;
    let sweep = 0;
    for (let k = 1; k < pts.length; k++) sweep += wrap(dir(c, pts[k]) - dir(c, pts[k - 1]));
    sweep = Math.abs(sweep) * 180 / Math.PI;
    if (sweep < 40 || sweep > 110) continue;
    arcs.push({ c, r, p, q });
  }
  return arcs;
}

/**
 * Doors read from a swing arc beside a whole wall. Where a wall's faces are
 * drawn straight through the doorway (a permit set drawn in Revit often draws
 * the wall whole and the door as a family on top of it), there is no gap for
 * `bridgeDoorGaps` to find: on the Escondido ADU sheet, doors 1, 5 and 6 came
 * in as plain wall, so the takeoff counted no header, kings or jacks there.
 * A framer reads such a door off its swing: the arc's centre is the hinge, on
 * the wall's face, one end of the arc is the latch side, on the wall too, and
 * the other is the open leaf, standing a door's width off the wall. So an arc
 * (`swingArcs`) whose radius is `SWING_MIN` to `SWING_MAX`, whose centre and
 * one end both lie within the wall's band (half its thickness plus 3 in, for
 * a hinge drawn on a finish line) and inside its length, and whose other end
 * stands off the wall by at least 60% of the radius (a leaf swung 40 degrees
 * or more), puts a door on that wall
 * from the hinge to the latch, the radius wide. A door already on the wall
 * there (bridged from a gap) is kept and the arc ignored; two leaves of a
 * pair that meet (within 2 in) are one opening.
 * @template {{ a: Pt, b: Pt, thickness: number, openings: { kind: "door" | "window", offset: number, width: number, cased?: true, swing?: true }[] }} T
 * @param {T[]} walls
 * @param {{ a: Pt, b: Pt }[]} marks every piece drawn in the box
 * @returns {number} doors added
 */
export function swingArcDoors(walls, marks) {
  let added = 0;
  for (const arc of swingArcs(marks)) {
    if (arc.r < SWING_MIN || arc.r > SWING_MAX) continue;
    let best = null;
    for (const w of walls) {
      const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
      if (!(L > 0)) continue;
      const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L;
      const along = (/** @type {Pt} */ v) => (v.x - w.a.x) * ux + (v.y - w.a.y) * uy;
      const across = (/** @type {Pt} */ v) => Math.abs(-(v.x - w.a.x) * uy + (v.y - w.a.y) * ux);
      const band = w.thickness / 2 + 3;
      const on = (/** @type {Pt} */ v) => across(v) <= band && along(v) >= -1 && along(v) <= L + 1;
      if (!on(arc.c)) continue;
      const [latch, leaf] = on(arc.p) && across(arc.q) >= 0.6 * arc.r ? [arc.p, arc.q] : on(arc.q) && across(arc.p) >= 0.6 * arc.r ? [arc.q, arc.p] : [null, null];
      if (!latch || !leaf) continue;
      const fit = across(arc.c) + across(latch);
      if (!best || fit < best.fit) best = { w, L, fit, t0: Math.min(along(arc.c), along(latch)), t1: Math.max(along(arc.c), along(latch)) };
    }
    if (!best) continue;
    const t0 = Math.max(0, best.t0), t1 = Math.min(best.L, best.t1);
    if (t1 - t0 < SWING_MIN - 2) continue;
    added += hangSwing(best.w.openings, t0, t1);
  }
  return added;
}

/**
 * Puts a door read from a swing (an arc, or a leaf drawn part open) on a
 * wall's openings from `t0` to `t1` along it: a door already there from a gap
 * (or a bypass pair) wins, the same leaf found twice is one door, and a leaf
 * meeting another swing door within 2 in (a pair of doors) widens that one.
 * @param {{ offset: number, width: number, kind: string, swing?: true, bypass?: true }[]} ops
 * @param {number} t0
 * @param {number} t1
 * @returns {number} 1 when a new opening went in
 */
function hangSwing(ops, t0, t1) {
  if (ops.some((o) => o.offset < t1 - 1 && o.offset + o.width > t0 + 1 && !o.swing)) return 0; // already read from a gap
  const mate = ops.find((o) => o.swing && o.offset <= t1 + 2 && o.offset + o.width >= t0 - 2);
  if (mate) {
    if (mate.offset < t1 - 1 && mate.offset + mate.width > t0 + 1) return 0; // the same leaf drawn twice (or read from its arc and its leaf)
    const lo = Math.min(mate.offset, t0), hi = Math.max(mate.offset + mate.width, t1);
    mate.offset = lo; mate.width = hi - lo;
    return 0;
  }
  ops.push({ kind: "door", offset: t0, width: t1 - t0, swing: true });
  return 1;
}

export const LEAF_OPEN_MIN = 8; // degrees: a leaf drawn closer to its wall than this is not read
const LEAF_ARC_REACH = 1.5; // inches: an arc piece this close to the leaf's end or the latch point meets it

/**
 * Doors drawn part open: a leaf standing off a whole wall at a shallow angle
 * with a short arc from its end back to the latch. The Escondido ADU sheet
 * draws its coat closet's door (3) and the laundry's pair (4) that way, 20
 * degrees open, with three chords of arc each, too little sweep for
 * `swingArcs` (40 degrees, its floor against tub corners and fixture curves),
 * so they came in as plain wall. Here the leaf is the evidence and the arc
 * confirms it: a straight line `SWING_MIN` to `SWING_MAX` long with one end
 * (the hinge) inside a wall's band (half its thickness plus 3 in) and length,
 * the other end off the band and at least `LEAF_OPEN_MIN` degrees off the
 * wall, and the latch point (the hinge moved one leaf length along the wall,
 * toward the leaf) inside the wall's length. It is a door only when arc
 * pieces meet it at both ends: a short piece (up to 16 in) ending at the
 * latch point whose other end is on the leaf's circle round the hinge and on
 * the leaf's side of the wall (so a jamb's end line, which runs across the
 * wall there, does not count), and one ending at the leaf's free end whose
 * other end is on the circle between the leaf and the latch. The door runs
 * from the hinge to the latch, the leaf's length wide, and goes in as a swing
 * door (`hangSwing`): found already from its arc, it is not doubled, and two
 * leaves meeting are one opening, as on the laundry's pair.
 * @template {{ a: Pt, b: Pt, thickness: number, openings: { kind: "door" | "window", offset: number, width: number, cased?: true, swing?: true, bypass?: true }[] }} T
 * @param {T[]} walls
 * @param {{ a: Pt, b: Pt, curve?: boolean }[]} marks every piece drawn in the box
 * @returns {number} doors added
 */
export function leafDoors(walls, marks) {
  const len = (/** @type {{ a: Pt, b: Pt }} */ m) => Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y);
  const pieces = marks.filter((m) => { const l = len(m); return l >= ARC_JOIN && l <= ARC_PIECE_MAX; });
  const near = (/** @type {Pt} */ p, /** @type {Pt} */ q) => Math.hypot(p.x - q.x, p.y - q.y) <= LEAF_ARC_REACH;
  let added = 0;
  for (const m of marks) {
    if (m.curve) continue;
    const ml = len(m);
    if (ml < SWING_MIN || ml > SWING_MAX) continue;
    for (const [H, E] of [[m.a, m.b], [m.b, m.a]]) {
      let best = null;
      for (const w of walls) {
        const L = len(w);
        if (!(L > 0)) continue;
        const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L;
        const along = (/** @type {Pt} */ v) => (v.x - w.a.x) * ux + (v.y - w.a.y) * uy;
        const across = (/** @type {Pt} */ v) => -(v.x - w.a.x) * uy + (v.y - w.a.y) * ux;
        const band = w.thickness / 2 + 3;
        const hA = along(H), hC = across(H), eA = along(E), eC = across(E);
        if (Math.abs(hC) > band || hA < -1 || hA > L + 1) continue;
        if (Math.abs(eC) <= band || Math.abs(eC - hC) < ml * Math.sin(LEAF_OPEN_MIN * Math.PI / 180)) continue;
        const dir = Math.sign(eA - hA);
        if (!dir) continue;
        const tL = hA + dir * ml;
        if (tL < -1 || tL > L + 1) continue;
        const latch = { x: w.a.x + ux * tL - uy * hC, y: w.a.y + uy * tL + ux * hC };
        const side = Math.sign(eC - hC);
        const tol = Math.max(1, 0.06 * ml);
        const onCircle = (/** @type {Pt} */ p) => Math.abs(Math.hypot(p.x - H.x, p.y - H.y) - ml) <= tol;
        const ang = (/** @type {Pt} */ p) => Math.atan2(p.y - H.y, p.x - H.x);
        const span = Math.abs(Math.atan2(Math.sin(ang(E) - ang(latch)), Math.cos(ang(E) - ang(latch))));
        const between = (/** @type {Pt} */ p) => {
          const a = Math.abs(Math.atan2(Math.sin(ang(p) - ang(latch)), Math.cos(ang(p) - ang(latch))));
          const b = Math.abs(Math.atan2(Math.sin(ang(p) - ang(E)), Math.cos(ang(p) - ang(E))));
          return a + b <= span + 1e-6 && a > 0.2 * Math.PI / 180 && b > 0.2 * Math.PI / 180;
        };
        const meets = (/** @type {Pt} */ at, /** @type {(p: Pt) => boolean} */ ok) =>
          pieces.some((p) => (near(p.a, at) && onCircle(p.b) && ok(p.b)) || (near(p.b, at) && onCircle(p.a) && ok(p.a)));
        if (!meets(latch, (p) => (across(p) - hC) * side > 0.25 && between(p))) continue;
        if (!meets(E, between)) continue;
        if (!best || Math.abs(hC) < best.fit) best = { w, L, fit: Math.abs(hC), t0: Math.min(hA, tL), t1: Math.max(hA, tL) };
      }
      if (!best) continue;
      const t0 = Math.max(0, best.t0), t1 = Math.min(best.L, best.t1);
      if (t1 - t0 < SWING_MIN - 2) continue;
      added += hangSwing(best.w.openings, t0, t1);
    }
  }
  return added;
}

const BYPASS_LEAF_MIN = 15, BYPASS_LEAF_MAX = 60; // inches: one sliding leaf, a 30 in closet's half to an 8 ft closet's
const BYPASS_THICK_MIN = 1, BYPASS_THICK_MAX = 2.5; // inches: a leaf's thickness as drawn (a 1-3/8 in door, a little more at 1/4 in scale)
const BYPASS_OVERLAP_MIN = 0.5; // inches: bypass leaves overlap where they meet, so the closet closes; a wall's finish lines broken at its windows only butt

/**
 * Bypass (sliding) closet doors on a wall drawn whole through the opening:
 * two or more leaves, each drawn as a thin rectangle along the wall, staggered
 * across it so they can pass, and overlapping a little where they meet. The
 * Escondido ADU sheet's bedroom closet (door 7) is two 37.5 x 1.7 in leaves
 * from jamb to jamb, 1.7 in apart across and overlapping 3 in; their edges
 * also pair into the closet front's wall, so it comes in whole with no gap to
 * bridge. A leaf is two lines parallel to the wall (within a degree), inside
 * its band (half its thickness plus 1 in), `BYPASS_LEAF_MIN` to
 * `BYPASS_LEAF_MAX` long, whose ends line up within half an inch and which are
 * `BYPASS_THICK_MIN` to `BYPASS_THICK_MAX` apart. A sliding window's sashes
 * are drawn the same way but as single lines about 3/4 in apart with ends an
 * inch off each other (the same sheet's windows), so they are not leaves;
 * and an exterior wall's finish lines, broken at each window into pieces
 * that butt end to end, pair into leaf-like strips too, but they never
 * overlap, which real bypass leaves always do (a 125 in false door on the
 * ADU sheet's front wall before the overlap floor).
 * Leaves that follow one another along the wall, each set off across from the
 * last by at least 3/4 of a leaf's thickness and overlapping it by half an
 * inch up to half the shorter leaf, make one door over their whole
 * run, `GAP_MIN` to `GAP_MAX` wide, marked `bypass: true`. A wall that
 * already has an opening there keeps it.
 * @template {{ a: Pt, b: Pt, thickness: number, openings: { kind: "door" | "window", offset: number, width: number, cased?: true, swing?: true, bypass?: true }[] }} T
 * @param {T[]} walls
 * @param {{ a: Pt, b: Pt, curve?: boolean }[]} marks every piece drawn in the box
 * @returns {number} doors added
 */
export function bypassDoors(walls, marks) {
  let added = 0;
  for (const w of walls) {
    const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
    if (!(L > 0)) continue;
    const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L;
    const along = (/** @type {Pt} */ v) => (v.x - w.a.x) * ux + (v.y - w.a.y) * uy;
    const across = (/** @type {Pt} */ v) => -(v.x - w.a.x) * uy + (v.y - w.a.y) * ux;
    const band = w.thickness / 2 + 1;
    /** @type {{ t0: number, t1: number, c: number }[]} */
    const lines = [];
    for (const m of marks) {
      if (m.curve) continue;
      const ml = Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y);
      if (ml < BYPASS_LEAF_MIN || ml > BYPASS_LEAF_MAX) continue;
      const ca = across(m.a), cb = across(m.b);
      if (Math.abs(ca - cb) > ml * Math.sin(Math.PI / 180) || Math.abs(ca) > band || Math.abs(cb) > band) continue;
      const ta = along(m.a), tb = along(m.b);
      if (Math.min(ta, tb) < -1 || Math.max(ta, tb) > L + 1) continue;
      lines.push({ t0: Math.min(ta, tb), t1: Math.max(ta, tb), c: (ca + cb) / 2 });
      if (lines.length > 400) break;
    }
    /** @type {{ t0: number, t1: number, c: number, th: number }[]} */
    const leaves = [];
    for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
      const p = lines[i], q = lines[j], th = Math.abs(p.c - q.c);
      if (th < BYPASS_THICK_MIN || th > BYPASS_THICK_MAX || Math.abs(p.t0 - q.t0) > 0.5 || Math.abs(p.t1 - q.t1) > 0.5) continue;
      const leaf = { t0: (p.t0 + q.t0) / 2, t1: (p.t1 + q.t1) / 2, c: (p.c + q.c) / 2, th };
      // a leaf drawn twice (a fill and its outline) is one leaf
      if (!leaves.some((l) => Math.abs(l.t0 - leaf.t0) < 0.5 && Math.abs(l.t1 - leaf.t1) < 0.5 && Math.abs(l.c - leaf.c) < 0.5)) leaves.push(leaf);
    }
    if (leaves.length < 2) continue;
    leaves.sort((p, q) => p.t0 - q.t0 || p.t1 - q.t1);
    /** @type {{ t0: number, t1: number, n: number, last: { t0: number, t1: number, c: number, th: number } }[]} */
    const runs = [];
    for (const l of leaves) {
      const run = runs.find((r) => {
        const o = r.last, overlap = o.t1 - l.t0;
        return Math.abs(o.c - l.c) >= 0.75 * Math.min(o.th, l.th) && overlap >= BYPASS_OVERLAP_MIN && overlap <= 0.5 * Math.min(o.t1 - o.t0, l.t1 - l.t0) && l.t1 > o.t1;
      });
      if (run) { run.t1 = Math.max(run.t1, l.t1); run.n++; run.last = l; } else runs.push({ t0: l.t0, t1: l.t1, n: 1, last: l });
    }
    for (const r of runs) {
      if (r.n < 2) continue;
      const t0 = Math.max(0, r.t0), t1 = Math.min(L, r.t1);
      if (t1 - t0 < GAP_MIN || t1 - t0 > GAP_MAX) continue;
      if (w.openings.some((o) => o.offset < t1 - 1 && o.offset + o.width > t0 + 1)) continue;
      w.openings.push({ kind: "door", offset: t0, width: t1 - t0, bypass: true });
      added++;
    }
  }
  return added;
}

const MIN_FACE_COVER = 0.3; // share of a wall's length each face must be drawn along

/**
 * How much of a found wall's length its faces are actually drawn along: the
 * smaller of the two sides' shares, each the union of the box's lines that
 * run parallel to the centre line (within a degree) and sit 1 to 7.75 in to
 * that side of it, the pairing's 2.5 to 14 in thickness halved with some
 * slack. A real wall's faces run nearly its whole length (a tee or a window
 * jamb breaks them for a few inches); a pair made of a lone line and the run
 * the face merge built across gaps up to 15 in does not. On the VA Small House
 * prototype's plan (docs/plan-pdf-real-sheet.md) every found wall with a side
 * under 30% was not a wall but one, which sat right at the line: door leaves
 * paired with a swing arc that the PDF draws as straight pieces, lines
 * across door openings, shelving, a leader, a room fill's edge.
 * @param {{ a: Pt, b: Pt }} w
 * @param {{ a: Pt, b: Pt }[]} lines
 */
export function faceCover(w, lines) {
  const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
  if (!(L > 0)) return 0;
  const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L;
  /** @type {[number, number][][]} */
  const side = [[], []];
  const tol = Math.sin(Math.PI / 180);
  for (const l of lines) {
    const lx = l.b.x - l.a.x, ly = l.b.y - l.a.y, ll = Math.hypot(lx, ly);
    if (!(ll > 0) || Math.abs(lx * uy - ly * ux) / ll > tol) continue;
    const oa = -(l.a.x - w.a.x) * uy + (l.a.y - w.a.y) * ux, ob = -(l.b.x - w.a.x) * uy + (l.b.y - w.a.y) * ux;
    const o = (oa + ob) / 2;
    if (Math.abs(o) < 1 || Math.abs(o) > 7.75) continue;
    let p0 = (l.a.x - w.a.x) * ux + (l.a.y - w.a.y) * uy, p1 = (l.b.x - w.a.x) * ux + (l.b.y - w.a.y) * uy;
    if (p0 > p1) [p0, p1] = [p1, p0];
    p0 = Math.max(0, p0); p1 = Math.min(L, p1);
    if (p1 > p0) side[o > 0 ? 1 : 0].push([p0, p1]);
  }
  const share = (iv) => {
    iv.sort((p, q) => p[0] - q[0]);
    let tot = 0, c0 = 0, c1 = -1;
    for (const [p0, p1] of iv) { if (p0 > c1) { if (c1 > c0) tot += c1 - c0; c0 = p0; c1 = p1; } else c1 = Math.max(c1, p1); }
    if (c1 > c0) tot += c1 - c0;
    return tot / L;
  };
  return Math.min(share(side[0]), share(side[1]));
}

/**
 * The fill edges to leave out of the wall search: every edge of a fill outline
 * that hugs a line of text, a text run's start inside its bounding box and its
 * shorter side no more than three times the text's size (a mask painted behind
 * a dimension, a tag or a room name, whose long sides would otherwise pair like
 * a wall's faces). The size test keeps a building's whole poché, one outline
 * round the outside with room names inside it, from counting as a mask. A fill
 * outline is a run of fill edges each starting where the last one ended; a new
 * run starts at a gap. Sheet space throughout.
 * @param {any} page
 * @returns {Set<number>} segment indexes
 */
function maskedFills(page) {
  const segs = page.segs || [], paint = page.paint || [], runs = page.runs || [];
  const out = new Set();
  if (!runs.length) return out;
  const pts = runs.filter((t) => Number.isFinite(t.x) && Number.isFinite(t.y)).map((t) => [t.x, t.y, Math.abs(t.size) > 0 ? Math.abs(t.size) : 10]);
  const close = (p, q) => Math.abs(p - q) < 0.01;
  let group = [], x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const flush = () => {
    const short = Math.min(x1 - x0, y1 - y0);
    if (group.length && pts.some(([x, y, h]) => short <= 3 * h && x >= x0 - 0.5 && x <= x1 + 0.5 && y >= y0 - 0.5 && y <= y1 + 0.5)) for (const i of group) out.add(i);
    group = []; x0 = y0 = Infinity; x1 = y1 = -Infinity;
  };
  for (let k = 0, i = 0; k + 3 < segs.length; k += 4, i++) {
    if (paint[i] !== 2) { flush(); continue; }
    const last = group.length ? (group[group.length - 1]) * 4 : -1;
    if (last >= 0 && !(close(segs[last + 2], segs[k]) && close(segs[last + 3], segs[k + 1]))) flush();
    group.push(i);
    x0 = Math.min(x0, segs[k], segs[k + 2]); x1 = Math.max(x1, segs[k], segs[k + 2]);
    y0 = Math.min(y0, segs[k + 1], segs[k + 3]); y1 = Math.max(y1, segs[k + 1], segs[k + 3]);
  }
  flush();
  return out;
}

/**
 * Carry each wall end onto the centre line of a crossing wall when it stops
 * within reach of it (a partition drawn to the face of the wall it meets, or
 * two walls whose centre lines miss each other at a corner), and cut back an
 * end that runs up to 2 ft past one (a face drawn on into a dimension's
 * witness line, which the face merge cannot tell apart). Reach is half the two
 * walls' thicknesses plus an inch, and the meeting point must lie on the other
 * wall (or that far past its end). A wall that really runs on past a corner by
 * less than 2 ft is cut back too: the sketch is there to correct.
 * @param {{ a: Pt, b: Pt, thickness: number }[]} walls changed in place
 */
/**
 * One wall per wall. A real exterior wall is drawn with more than two parallel
 * lines (finish, sheathing, the stud's faces, a hatched band's edges), and
 * each pair of them comes out of the pairing as its own centre line, under an
 * inch from the others: on the Escondido ADU sheet (`planpdf-adu-bench.mjs`)
 * every exterior wall came in three times. Two centre lines under 3 in apart
 * (`TWIN_MAX`, and under the walls' thickness) are one wall, since no two real
 * walls stand that close. The limit is not the whole thickness: a plumbing
 * chase (two thin walls with a gap) pairs once across both and once as one
 * thin wall about 4 in off, and those are two walls to frame (the VA sheet,
 * `planpdf-real-bench.mjs`). So a shorter wall within 2 degrees of parallel to
 * a longer one, both its ends that near the longer's line, and at least half
 * its length alongside it, is folded into the longer: the longer keeps its
 * line and is stretched to cover the shorter's ends.
 * @param {{ a: Pt, b: Pt, thickness: number }[]} walls changed in place
 */
export const TWIN_MAX = 3; // inches: no two real walls' centre lines are this close (a 2x3 and its finish is about 3-1/2 in)
export function mergeTwins(walls) {
  const L = (w) => Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y);
  const order = walls.map((w, i) => ({ w, i, l: L(w) })).sort((p, q) => q.l - p.l || p.i - q.i);
  /** @type {{ w: { a: Pt, b: Pt, thickness: number }, i: number }[]} */
  const kept = [];
  for (const { w, i, l } of order) {
    let into = null;
    for (const k of kept) {
      const K = k.w, KL = L(K);
      if (!(KL > 0) || !(l > 0)) continue;
      const ux = (K.b.x - K.a.x) / KL, uy = (K.b.y - K.a.y) / KL;
      if (Math.abs(ux * (w.b.y - w.a.y) - uy * (w.b.x - w.a.x)) / l > Math.sin(2 * Math.PI / 180)) continue;
      const reach = Math.min(TWIN_MAX, Math.max(K.thickness, w.thickness));
      const perp = (p) => Math.abs((p.x - K.a.x) * -uy + (p.y - K.a.y) * ux);
      if (perp(w.a) >= reach || perp(w.b) >= reach) continue;
      const s = (p) => (p.x - K.a.x) * ux + (p.y - K.a.y) * uy;
      const lo = Math.min(s(w.a), s(w.b)), hi = Math.max(s(w.a), s(w.b));
      if (Math.min(hi, KL) - Math.max(lo, 0) < 0.5 * l) continue;
      const a0 = Math.min(lo, 0), a1 = Math.max(hi, KL);
      const A = { ...K.a };
      K.a = { x: A.x + ux * a0, y: A.y + uy * a0 };
      K.b = { x: A.x + ux * a1, y: A.y + uy * a1 };
      into = k;
      break;
    }
    if (!into) kept.push({ w, i });
  }
  kept.sort((p, q) => p.i - q.i);
  walls.splice(0, walls.length, ...kept.map((k) => k.w));
}

const STUB = 24; // inches an end may run past a crossing wall and still be cut back to it
/**
 * Carries each wall end that stops short of (or runs a little past) a crossing
 * wall onto that wall's centre line. With `first` above 0 only the ends of
 * walls from `first` on move, and only onto walls before it (a short return
 * onto the walls already found, never the other way round). Returns the
 * indices of the walls with an end carried.
 * @param {{ a: Pt, b: Pt, thickness: number }[]} walls
 * @param {number} [first]
 */
function joinEnds(walls, first = 0) {
  const orig = walls.map((w) => ({ a: { ...w.a }, b: { ...w.b } }));
  const moved = new Set();
  for (let i = first; i < walls.length; i++) for (const end of /** @type {const} */ (["a", "b"])) {
    const A = orig[i], E = A[end];
    let best = null, bestD = Infinity;
    for (let j = 0; j < (first > 0 ? first : orig.length); j++) {
      if (j === i) continue;
      const B = orig[j];
      const d1 = { x: A.b.x - A.a.x, y: A.b.y - A.a.y }, d2 = { x: B.b.x - B.a.x, y: B.b.y - B.a.y };
      const l1 = Math.hypot(d1.x, d1.y), l2 = Math.hypot(d2.x, d2.y);
      const den = d1.x * d2.y - d1.y * d2.x;
      if (Math.abs(den) < Math.sin(Math.PI / 36) * l1 * l2) continue; // within 5 degrees of parallel
      const t = ((B.a.x - A.a.x) * d2.y - (B.a.y - A.a.y) * d2.x) / den;
      const P = { x: A.a.x + t * d1.x, y: A.a.y + t * d1.y };
      const reach = (walls[i].thickness + walls[j].thickness) / 2 + 1;
      const dE = Math.hypot(P.x - E.x, P.y - E.y);
      // short of the other wall by up to `reach`, or past it by up to STUB (a
      // face merged with a dimension's witness line drawn in line with it)
      const inside = t > 0 && t < 1;
      if (dE > (inside ? Math.max(reach, STUB) : reach)) continue;
      const s = ((P.x - B.a.x) * d2.x + (P.y - B.a.y) * d2.y) / l2;
      if (s < -reach || s > l2 + reach) continue;
      if (dE < bestD) { bestD = dE; best = P; }
    }
    if (best) { walls[i][end] = best; moved.add(i); }
  }
  return moved;
}
