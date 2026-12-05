// A scanned drawing's zone border, read: the letters and numbers round the border found as marks in
// the picture and read one at a time, for the first article screen's Zone column on a scan.
//
// Why not the page read: Tesseract's sparse read of a whole sheet (shared/fai-ocr.ts) skips a
// border's labels. Each is one glyph alone between two frame lines, which its layout analysis takes
// for noise; on the zoned test scan it read none of 24. Read alone, cut out clean, it reads them all.
//
// How: the picture is made black and white, and the dark marks (8-connected) in the edge bands
// (the outer 10% of each side, as shared/drawing-zones.ts looks) are kept when they are glyph-sized:
// 4 to 30 points tall and not much wider than tall. Frame lines, title-block rules and arrows are
// longer and are dropped; two marks side by side at one height ("1" "0") are joined into one label.
// Each label's own pixels, and nothing near it, are copied onto a white tile (`labelTile`, a PGM
// that Tesseract's image library reads in the browser and in Node alike) for the engine to read as
// one line of capital letters and digits. What it read goes to `zoneGridFromLabels`, which keeps
// only a run of consecutive, evenly spaced labels on one line per axis, so a mark read as the wrong
// glyph, or a stray mark, breaks no grid: it is left out, and a point beyond the labels read gets
// no zone (`zoneWithin`).
// Pure: the engine is the caller's (client/lib/ocr.ts); tests run the real one in Node.

import { type ZoneGrid, type ZoneLabel, zoneGridFromLabels } from "./drawing-zones";

/** A greyscale picture, one byte a pixel (0 black, 255 white), rows top to bottom. */
export interface GreyImage {
  data: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
}

/** A glyph-sized mark in an edge band: its box in pixels (inclusive) and its own pixels. */
export interface LabelMark {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Indices (y * width + x) of the mark's dark pixels. */
  pixels: number[];
  /** 2 for two marks joined into one label ("10"), else 1. */
  parts: number;
}

/** What the engine read on one mark's tile. */
export interface LabelRead {
  text: string;
  /** 0 to 100. */
  confidence: number;
  mark: LabelMark;
}

/** Darker than this (0 to 255) counts as ink. */
export const INK_BELOW = 128;
/** The edge bands' depth as a share of the picture's width or height (as drawing-zones.ts). */
const BAND = 0.1;
/** A label is at least this tall, and at most, in points. */
const MIN_PT = 4;
const MAX_PT = 30;
/** A mark wider than this many times its height is a line or a word, not a label. */
const MAX_ASPECT = 1.6;
/** At most this many marks per sheet are read (a band crowded with text is not a border). */
export const MAX_MARKS = 200;
/** A read below this confidence is not used at all. */
export const MIN_LABEL_CONFIDENCE = 30;
/** Characters the engine may answer with when reading a label. */
export const LABEL_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/** Greyscale from a canvas's RGBA pixels (ImageData's layout). */
export function greyFromRgba(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
): GreyImage {
  const data = new Uint8Array(width * height);
  for (let i = 0; i < data.length; i++) {
    const o = i * 4;
    // Rec. 601 luma, as most greyscale conversions; transparent pixels are paper.
    const a = (rgba[o + 3] ?? 255) / 255;
    const y =
      0.299 * (rgba[o] ?? 255) + 0.587 * (rgba[o + 1] ?? 255) + 0.114 * (rgba[o + 2] ?? 255);
    data[i] = Math.round(255 - a * (255 - y));
  }
  return { data, width, height };
}

/**
 * The glyph-sized marks in the picture's edge bands, `pxPerPt` pixels to a point (the scale the
 * sheet was rendered at). Joined pairs ("10", "12") count as one mark. Nearest the edge first, at
 * most MAX_MARKS.
 */
export function labelMarks(img: GreyImage, pxPerPt: number): LabelMark[] {
  const { data, width: W, height: H } = img;
  const bx = Math.round(W * BAND);
  const by = Math.round(H * BAND);
  const inBand = (x: number, y: number) => x < bx || x >= W - bx || y < by || y >= H - by;
  const minH = MIN_PT * pxPerPt;
  const maxH = MAX_PT * pxPerPt;
  const seen = new Uint8Array(W * H);
  const marks: LabelMark[] = [];
  const stack: number[] = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const start = y * W + x;
      if (seen[start] || (data[start] as number) >= INK_BELOW || !inBand(x, y)) continue;
      let x0 = x;
      let x1 = x;
      let y0 = y;
      let y1 = y;
      const pixels: number[] = [];
      let tooBig = false;
      seen[start] = 1;
      stack.push(start);
      while (stack.length > 0) {
        const p = stack.pop() as number;
        const px = p % W;
        const py = (p - px) / W;
        if (!tooBig) pixels.push(p);
        if (px < x0) x0 = px;
        if (px > x1) x1 = px;
        if (py < y0) y0 = py;
        if (py > y1) y1 = py;
        // A frame line is followed to its end (so it is not cut into glyph-sized pieces), but its
        // pixels are not kept.
        if (x1 - x0 > maxH * 3 || y1 - y0 > maxH) tooBig = true;
        for (let dy = -1; dy <= 1; dy++) {
          const qy = py + dy;
          if (qy < 0 || qy >= H) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const qx = px + dx;
            if (qx < 0 || qx >= W) continue;
            const q = qy * W + qx;
            if (seen[q] || (data[q] as number) >= INK_BELOW || !inBand(qx, qy)) continue;
            seen[q] = 1;
            stack.push(q);
          }
        }
      }
      if (tooBig) continue;
      const h = y1 - y0 + 1;
      // Parts of a glyph pair are checked once joined; here only what no label could be is dropped.
      if (h > maxH || x1 - x0 + 1 > maxH * MAX_ASPECT) continue;
      marks.push({ x0, y0, x1, y1, pixels, parts: 1 });
    }
  }
  const joined = joinPairs(marks).filter((m) => {
    const h = m.y1 - m.y0 + 1;
    const w = m.x1 - m.x0 + 1;
    return h >= minH && h <= maxH && w <= h * MAX_ASPECT * m.parts;
  });
  const edge = (m: LabelMark) => Math.min(m.x0, m.y0, W - 1 - m.x1, H - 1 - m.y1) / Math.min(W, H);
  return joined.sort((a, b) => edge(a) - edge(b)).slice(0, MAX_MARKS);
}

/**
 * Marks side by side at one height (each overlapping the other's height by 70% or more, about the
 * same height, the gap under half that height) joined into one: a two-digit border number.
 */
function joinPairs(marks: LabelMark[]): LabelMark[] {
  const sorted = [...marks].sort((a, b) => a.x0 - b.x0 || a.y0 - b.y0);
  const used = new Set<LabelMark>();
  const out: LabelMark[] = [];
  for (const a of sorted) {
    if (used.has(a) || a.parts > 1) continue;
    const ha = a.y1 - a.y0 + 1;
    const b = sorted.find((c) => {
      if (c === a || used.has(c) || c.x0 <= a.x1) return false;
      const hc = c.y1 - c.y0 + 1;
      const overlap = Math.min(a.y1, c.y1) - Math.max(a.y0, c.y0) + 1;
      return (
        overlap >= 0.7 * Math.max(ha, hc) &&
        hc >= 0.75 * ha &&
        hc <= ha / 0.75 &&
        c.x0 - a.x1 - 1 <= 0.5 * ha
      );
    });
    if (!b) {
      out.push(a);
      continue;
    }
    used.add(a);
    used.add(b);
    const m: LabelMark = {
      x0: Math.min(a.x0, b.x0),
      y0: Math.min(a.y0, b.y0),
      x1: Math.max(a.x1, b.x1),
      y1: Math.max(a.y1, b.y1),
      pixels: [...a.pixels, ...b.pixels],
      parts: 2,
    };
    out.push(m);
  }
  return out;
}

/**
 * One mark alone on a white tile with a margin of its own height all round, as a binary PGM (P5)
 * file's bytes: the mark's own pixels at their grey, nothing else from the picture.
 */
export function labelTile(img: GreyImage, mark: LabelMark): Uint8Array<ArrayBuffer> {
  const w = mark.x1 - mark.x0 + 1;
  const h = mark.y1 - mark.y0 + 1;
  const m = h;
  const tw = w + 2 * m;
  const th = h + 2 * m;
  const header = new TextEncoder().encode(`P5\n${tw} ${th}\n255\n`);
  const out = new Uint8Array(header.length + tw * th);
  out.set(header);
  out.fill(255, header.length);
  for (const p of mark.pixels) {
    const x = (p % img.width) - mark.x0 + m;
    const y = Math.floor(p / img.width) - mark.y0 + m;
    out[header.length + y * tw + x] = img.data[p] as number;
  }
  return out;
}

/**
 * The sheet's zone grid from the engine's reads of its marks. `toPdf` maps the picture's pixels to
 * the page's PDF points and `box` is the page's box in points, as for the sheet's OCR.
 */
export function zoneGridFromReads(
  reads: readonly LabelRead[],
  toPdf: (x: number, y: number) => [number, number],
  box: readonly number[],
): ZoneGrid | null {
  const labels: ZoneLabel[] = [];
  for (const r of reads) {
    const text = r.text.replace(/\s+/g, "").toUpperCase();
    if (!text || r.confidence < MIN_LABEL_CONFIDENCE) continue;
    const [x, y] = toPdf((r.mark.x0 + r.mark.x1 + 1) / 2, (r.mark.y0 + r.mark.y1 + 1) / 2);
    labels.push({ text, x, y });
  }
  return zoneGridFromLabels(labels, box);
}
