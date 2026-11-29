// Drawing zones: the border's zone letters and numbers located on a drawing sheet, so a point on the
// sheet can be named by its zone ("C4"), the value AS9102 Form 3 asks for in "Reference Location".
//
// How it works: a zoned border prints single letters down its left and right edges and single
// numbers along its top and bottom edges (ASME Y14.1 and ISO 5457 both do; ASME letters from the
// bottom up and numbers from the right, ISO letters from the top down and numbers from the left).
// The reader takes the text runs that are one letter or one number within an edge band of the page,
// and keeps, per axis, the longest run of consecutive labels that sit on one line, in order, evenly
// spaced. The direction is read from the labels themselves, never assumed. A zone's edges are the
// midpoints between neighbouring labels, so a point is in the zone of the label nearest it along
// each axis.
//
// What it does not do: a border drawn as lines with no text labels, fewer than three labels on an
// axis, or labels that are not evenly spaced give no grid, and every characteristic on that sheet
// keeps a blank zone for the inspector. Nothing is guessed. A scan has no text runs: its border
// labels are found as glyph-sized marks and read by OCR one at a time (shared/zone-labels.ts) and
// handed to `zoneGridFromLabels`. Labels drawn as lines on a PDF that does have a text layer (a CAD
// export that outlines its border's font) are read the same way in the browser when the inspector
// asks, and the grid is saved with the sheet (`SavedGrids`), used wherever the text gives none.
import type { PdfLayout, TextRun } from "./pdf-text";

export interface ZoneAxis {
  /** Labels in the order they lie along the axis (increasing x or y in page space). */
  labels: string[];
  /** Each label's centre along the axis, same order. */
  centres: number[];
}

export interface ZoneGrid {
  /** Letters, positioned along the page's y axis. */
  rows: ZoneAxis;
  /** Numbers, positioned along the page's x axis. */
  cols: ZoneAxis;
}

/** How deep the edge bands are, as a share of the page's width or height. */
const BAND = 0.1;
/** At least this many labels on an axis before it counts as a zone border. */
const MIN_LABELS = 3;
/** Letters a zone border uses: I and O are often skipped (they read as 1 and 0). */
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

interface Label {
  text: string;
  /** The label's centre on the page. */
  x: number;
  y: number;
}

function centreOf(run: TextRun): { x: number; y: number } {
  // The run's baseline middle, raised half the glyph height along its "up" direction.
  return {
    x: (run.x0 + run.x1) / 2 + (run.upX * run.size) / 2,
    y: (run.y0 + run.y1) / 2 + (run.upY * run.size) / 2,
  };
}

/** A letter's position in the zone alphabet, counting I and O only when the border uses them. */
function letterIndex(ch: string, skipIO: boolean): number {
  if (skipIO && (ch === "I" || ch === "O")) return -1;
  const all = skipIO ? LETTERS.replace(/[IO]/g, "") : LETTERS;
  return all.indexOf(ch);
}

/**
 * The longest chain of labels that lie on one line (`across` within `tol`), whose values step by
 * one in a single direction as `along` increases, evenly spaced. Returns them sorted by `along`.
 */
function bestChain(
  labels: Label[],
  value: (l: Label) => number,
  along: (l: Label) => number,
  across: (l: Label) => number,
  tol: number,
): Label[] {
  let best: Label[] = [];
  // Group the labels into lines across the axis.
  const sorted = [...labels].sort((a, b) => across(a) - across(b));
  const lines: Label[][] = [];
  for (const l of sorted) {
    const line = lines.find((g) => Math.abs(across(g[0] as Label) - across(l)) <= tol);
    if (line) line.push(l);
    else lines.push([l]);
  }
  for (const line of lines) {
    // One label per value on a line (a repeat, say a title block's "1", is not a border label).
    const byValue = new Map<number, Label[]>();
    for (const l of line) byValue.set(value(l), [...(byValue.get(value(l)) ?? []), l]);
    const unique = [...byValue.values()].filter((g) => g.length === 1).map((g) => g[0] as Label);
    const ordered = unique.sort((a, b) => along(a) - along(b));
    for (const dir of [1, -1]) {
      let chain: Label[] = [];
      for (const l of ordered) {
        const prev = chain.at(-1);
        if (prev && value(l) - value(prev) === dir) chain.push(l);
        else {
          if (chain.length > best.length && evenlySpaced(chain, along)) best = chain;
          chain = [l];
        }
      }
      if (chain.length > best.length && evenlySpaced(chain, along)) best = chain;
    }
  }
  return best.length >= MIN_LABELS ? best : [];
}

/** True when neighbouring labels are about equally far apart (within 25% of the median gap). */
function evenlySpaced(chain: Label[], along: (l: Label) => number): boolean {
  if (chain.length < MIN_LABELS) return false;
  const gaps: number[] = [];
  for (let i = 1; i < chain.length; i++)
    gaps.push(along(chain[i] as Label) - along(chain[i - 1] as Label));
  const sorted = [...gaps].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] as number;
  if (median <= 0) return false;
  return gaps.every((g) => Math.abs(g - median) <= median * 0.25);
}

/**
 * The chains of one axis (both edges of the border) merged into one: each label's mean position.
 * When the edges' chains together make one longer chain (a scan's OCR misreads a different label on
 * each edge, so the top reads 6 to 1 and the bottom 8 to 2), their union is used, provided it is
 * still consecutive in one direction and evenly spaced; otherwise the longest chains alone.
 */
function axisOf(
  chains: Label[][],
  along: (l: Label) => number,
  values: ((l: Label) => number)[],
): ZoneAxis | null {
  const usable = chains.filter((c) => c.length >= MIN_LABELS);
  if (!usable.length) return null;
  const merge = (cs: Label[][]) => {
    const pos = new Map<string, number[]>();
    for (const c of cs) for (const l of c) pos.set(l.text, [...(pos.get(l.text) ?? []), along(l)]);
    return [...pos.entries()]
      .map(([text, ps]) => ({
        text,
        x: 0,
        y: 0,
        centre: ps.reduce((a, b) => a + b, 0) / ps.length,
      }))
      .sort((a, b) => a.centre - b.centre);
  };
  const longest = Math.max(...usable.map((c) => c.length));
  let entries = merge(usable.filter((c) => c.length === longest));
  if (usable.length > 1) {
    const union = merge(usable);
    const centre = (l: Label) => (l as Label & { centre: number }).centre;
    const consecutive = values.some((value) => {
      const vs = union.map(value);
      const step = (vs[1] as number) - (vs[0] as number);
      return (
        (step === 1 || step === -1) &&
        vs.every((v, i) => i === 0 || v - (vs[i - 1] as number) === step)
      );
    });
    if (union.length > entries.length && consecutive && evenlySpaced(union, centre))
      entries = union;
  }
  return { labels: entries.map((e) => e.text), centres: entries.map((e) => e.centre) };
}

/**
 * The zone grid of one page, or null when the page has no readable zoned border. Only upright
 * single-character letter labels and one- or two-digit number labels in the edge bands count.
 */
export function zoneGrid(layout: PdfLayout, pageIndex: number): ZoneGrid | null {
  const page = layout.pages[pageIndex];
  if (!page) return null;
  const labels: ZoneLabel[] = [];
  for (const run of layout.runs) {
    if (run.page !== pageIndex) continue;
    labels.push({ text: run.text, ...centreOf(run) });
  }
  return zoneGridFromLabels(labels, page.mediaBox);
}

/** A candidate border label: its text and its centre in page space (points, y up). */
export interface ZoneLabel {
  text: string;
  x: number;
  y: number;
}

/**
 * The zone grid from candidate labels on a page whose box is `box` ([x0, y0, x1, y1] in points),
 * however they were read: a text layer's runs (`zoneGrid`) or a scan's OCR (`shared/zone-labels.ts`).
 * Candidates that are not a single letter or a one- or two-digit number, or that lie outside the
 * edge bands, are ignored, so callers may pass everything they read.
 */
export function zoneGridFromLabels(
  candidates: readonly ZoneLabel[],
  box: readonly [number, number, number, number] | readonly number[],
): ZoneGrid | null {
  const [bx0 = 0, by0 = 0, bx1 = 0, by1 = 0] = box;
  const left = Math.min(bx0, bx1);
  const right = Math.max(bx0, bx1);
  const bottom = Math.min(by0, by1);
  const top = Math.max(by0, by1);
  const w = right - left;
  const h = top - bottom;
  if (w <= 0 || h <= 0) return null;
  const bandX = w * BAND;
  const bandY = h * BAND;

  const letters: { left: Label[]; right: Label[] } = { left: [], right: [] };
  const numbers: { top: Label[]; bottom: Label[] } = { top: [], bottom: [] };
  for (const cand of candidates) {
    const text = cand.text.trim();
    if (!/^(?:[A-Z]|[1-9]\d?)$/.test(text)) continue;
    const label = { text, x: cand.x, y: cand.y };
    if (/^[A-Z]$/.test(text)) {
      if (label.x - left <= bandX) letters.left.push(label);
      else if (right - label.x <= bandX) letters.right.push(label);
    } else {
      if (label.y - bottom <= bandY) numbers.bottom.push(label);
      else if (top - label.y <= bandY) numbers.top.push(label);
    }
  }

  const tolX = w * 0.02;
  const tolY = h * 0.02;
  const byY = (l: Label) => l.y;
  const byX = (l: Label) => l.x;
  // Try the alphabet both with and without I and O; keep the longer reading.
  const withIO = (l: Label) => letterIndex(l.text, false);
  const noIO = (l: Label) => letterIndex(l.text, true);
  const letterChains = (side: Label[]) => {
    const all = bestChain(side, withIO, byY, byX, tolX);
    const skipped = bestChain(
      side.filter((l) => noIO(l) >= 0),
      noIO,
      byY,
      byX,
      tolX,
    );
    return skipped.length > all.length ? skipped : all;
  };
  const rows = axisOf([letterChains(letters.left), letterChains(letters.right)], byY, [
    withIO,
    noIO,
  ]);
  const num = (l: Label) => Number(l.text);
  const numberChain = (side: Label[]) => bestChain(side, num, byX, byY, tolY);
  const cols = axisOf([numberChain(numbers.bottom), numberChain(numbers.top)], byX, [num]);
  if (!rows || !cols) return null;
  return { rows, cols };
}

/** The label of the zone a coordinate falls in along one axis: the nearest label's. */
function nearest(axis: ZoneAxis, v: number): string {
  let best = 0;
  for (let i = 1; i < axis.centres.length; i++) {
    if (Math.abs((axis.centres[i] as number) - v) < Math.abs((axis.centres[best] as number) - v))
      best = i;
  }
  return axis.labels[best] as string;
}

/** The zone a point on the page lies in, letter first ("C4"), the way Form 3 is usually filled. */
export function zoneAt(grid: ZoneGrid, x: number, y: number): string {
  return `${nearest(grid.rows, y)}${nearest(grid.cols, x)}`;
}

/**
 * The zone a point lies in, or null when it lies beyond the labels that were read (more than half a
 * label spacing past the first or last one on either axis). A scan's OCR can miss a border's end
 * label, and the nearest label read is then not the zone; the point is left for the inspector.
 */
export function zoneWithin(grid: ZoneGrid, x: number, y: number): string | null {
  const inside = (axis: ZoneAxis, v: number) => {
    const first = span(axis, axis.labels[0] as string);
    const last = span(axis, axis.labels.at(-1) as string);
    if (!first || !last) return false;
    return v >= Math.min(first[0], last[0]) && v <= Math.max(first[1], last[1]);
  };
  return inside(grid.rows, y) && inside(grid.cols, x) ? zoneAt(grid, x, y) : null;
}

/**
 * Grids read some other way, by 0-based page: a border whose labels are drawn as lines on a PDF
 * that has a text layer, read by OCR in the inspector's browser and saved with the first article
 * sheet (src/client/lib/ocr.ts `readBorders`).
 */
export type SavedGrids = Readonly<Record<string, ZoneGrid>>;

/**
 * A page's zone grid: the text layer's labels when they make one, else a grid saved for the page.
 * The text wins, so a saved read never overrides labels the PDF itself carries.
 */
export function sheetGrid(
  layout: PdfLayout,
  pageIndex: number,
  saved: SavedGrids = {},
): ZoneGrid | null {
  return (
    zoneGrid(layout, pageIndex) ?? (layout.pages[pageIndex] ? (saved[pageIndex] ?? null) : null)
  );
}

/** Grids per page, read once per page on first use; `saved` fills pages the text gives none. */
export function zoneReader(
  layout: PdfLayout,
  saved: SavedGrids = {},
): (page: number, x: number, y: number) => string | null {
  const grids = new Map<number, ZoneGrid | null>();
  const multi = layout.pages.length > 1;
  return (page, x, y) => {
    if (!grids.has(page)) grids.set(page, sheetGrid(layout, page, saved));
    const grid = grids.get(page);
    if (!grid) return null;
    const zone = zoneAt(grid, x, y);
    return multi ? `SH${page + 1} ${zone}` : zone;
  };
}

/** A zone as an inspector types it: the sheet (1-based) when given, the letter and the number. */
export interface TypedZone {
  sheet: number | null;
  letter: string;
  number: string;
}

/**
 * Reads a Reference Location as typed: "C4", "c-4", "4C", "SH2 C4", "Sheet 2, C4", "SH 2/C-4".
 * Null for anything else ("view A", "title block", "B3-B4"), which stays the inspector's text.
 */
export function parseZone(typed: string): TypedZone | null {
  const s = typed.trim().toUpperCase();
  const m =
    /^(?:(?:SH(?:EET)?|SHT)\s*\.?\s*(\d{1,3})\s*[,/;:\s-]?\s*)?(?:([A-Z])\s*-?\s*(\d{1,2})|(\d{1,2})\s*-?\s*([A-Z]))$/.exec(
      s,
    );
  if (!m) return null;
  const letter = (m[2] ?? m[5]) as string;
  const number = String(Number(m[3] ?? m[4]));
  if (number === "0") return null;
  return { sheet: m[1] ? Number(m[1]) : null, letter, number };
}

/** One axis's extent for a label: halfway to each neighbour, half a spacing past the end ones. */
function span(axis: ZoneAxis, label: string): [number, number] | null {
  const i = axis.labels.indexOf(label);
  const c = axis.centres;
  if (i < 0 || c.length < 2) return null;
  const at = c[i] as number;
  const lo =
    i > 0 ? (at + (c[i - 1] as number)) / 2 : at - ((c[1] as number) - (c[0] as number)) / 2;
  const n = c.length - 1;
  const hi =
    i < n ? (at + (c[i + 1] as number)) / 2 : at + ((c[n] as number) - (c[n - 1] as number)) / 2;
  return [Math.min(lo, hi), Math.max(lo, hi)];
}

/** The rectangle of a zone on a page, [x0, y0, x1, y1] in page space, or null if not on the grid. */
export function zoneCell(
  grid: ZoneGrid,
  letter: string,
  number: string,
): [number, number, number, number] | null {
  const ys = span(grid.rows, letter);
  const xs = span(grid.cols, number);
  if (!ys || !xs) return null;
  return [xs[0], ys[0], xs[1], ys[1]];
}
