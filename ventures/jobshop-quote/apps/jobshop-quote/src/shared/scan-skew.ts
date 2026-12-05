// A scan fed into the scanner crooked: the sheet's skew measured from its picture, the picture
// straightened before it is read, and the reader's pixels mapped back to the picture as scanned.
// Measured on the bracket scan turned 1.5° to 6° either way (docs/history/fai-ocr-deskew-2026-11-29.md):
// read as scanned, all 12 rows came back at 6 of 13 angles (4 of 12 at -6°: the notes, the material
// and the hole callouts lost); straightened first, at 12 of 13. So a sheet SKEW_MIN_DEG or more off
// is straightened before it is read. Pure: client/lib/ocr.ts renders the sheet with
// pdf.js and hands the grey picture here; the tests hand it a JPEG's pixels.

import { type GreyImage, INK_BELOW } from "./zone-labels";

/** Sheets turned less than this (degrees) are read as they are: a turn this small costs the engine
 * nothing, and 0.4° is a good copier's own error (the fixtures' scans are turned that much). */
export const SKEW_MIN_DEG = 1;

/** The widest skew searched for, either way (degrees). A sheet turned further is a sheet laid on
 * the glass sideways, which the quarter-turn reads handle. */
export const SKEW_MAX_DEG = 8;

/** The picture is measured at most this many cells across: about 0.05° of resolution. */
const MEASURE_CELLS = 1200;

/** Fewer ink cells than this is a blank or nearly blank sheet: no skew is claimed. */
const MIN_INK_CELLS = 200;

/**
 * The sheet's skew in degrees: positive when its horizontal lines run down to the right (the
 * picture turned clockwise), 0 when it cannot tell. A drawing is mostly horizontal strokes (its
 * border, its dimension lines, its rows of text), so the angle at which the ink's rows stack most
 * sharply (the largest sum of squared row counts, the projection-profile method) is the sheet's.
 */
export function skewAngle(img: GreyImage): number {
  const { data, width: W, height: H } = img;
  const f = Math.max(1, Math.ceil(Math.max(W, H) / MEASURE_CELLS));
  const cw = Math.ceil(W / f);
  const ch = Math.ceil(H / f);
  const ink = new Uint8Array(cw * ch);
  for (let y = 0; y < H; y++) {
    const row = y * W;
    const cy = ((y / f) | 0) * cw;
    for (let x = 0; x < W; x++)
      if ((data[row + x] as number) < INK_BELOW) ink[cy + ((x / f) | 0)] = 1;
  }
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < ink.length; i++)
    if (ink[i]) {
      xs.push(i % cw);
      ys.push((i / cw) | 0);
    }
  if (xs.length < MIN_INK_CELLS) return 0;
  const span = Math.ceil(cw * Math.tan((SKEW_MAX_DEG * Math.PI) / 180)) + 1;
  const bins = new Float64Array(ch + 2 * span + 2);
  const score = (deg: number) => {
    const t = Math.tan((deg * Math.PI) / 180);
    bins.fill(0);
    for (let i = 0; i < xs.length; i++) {
      const b = Math.round((ys[i] as number) - (xs[i] as number) * t) + span;
      bins[b] = (bins[b] as number) + 1;
    }
    let s = 0;
    for (const n of bins) s += n * n;
    return s;
  };
  let best = 0;
  let bestScore = score(0);
  const search = (from: number, to: number, step: number) => {
    for (let deg = from; deg <= to + 1e-9; deg += step) {
      const s = score(deg);
      if (s > bestScore) {
        bestScore = s;
        best = deg;
      }
    }
  };
  search(-SKEW_MAX_DEG, SKEW_MAX_DEG, 0.25);
  const coarse = best;
  search(coarse - 0.25, coarse + 0.25, 0.025);
  return Math.round(best * 1000) / 1000;
}

/** A picture straightened by `straighten`: its pixels, and where each came from in the scan. */
export interface Straightened {
  img: GreyImage;
  /** A pixel of the straightened picture to the pixel of the scan it was taken from. */
  back: (x: number, y: number) => [number, number];
}

/** Where a pixel of the picture straightened by `deg` came from in a `width` x `height` scan,
 * and the straightened picture's size (big enough that no corner of the scan is cut off). */
export function straightenMap(
  deg: number,
  width: number,
  height: number,
): { width: number; height: number; back: (x: number, y: number) => [number, number] } {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const w = Math.ceil(width * c + height * Math.abs(s));
  const h = Math.ceil(width * Math.abs(s) + height * c);
  const cx = width / 2;
  const cy = height / 2;
  const ox = w / 2;
  const oy = h / 2;
  // The scan is the straight sheet turned clockwise by `deg` (y runs down).
  const back = (x: number, y: number): [number, number] => {
    const u = x - ox;
    const v = y - oy;
    return [cx + u * c - v * s, cy + u * s + v * c];
  };
  return { width: w, height: h, back };
}

/** The scan turned back by `deg` (as `skewAngle` measured it) onto paper: bilinear, white where
 * the scan has no pixel. */
export function straighten(img: GreyImage, deg: number): Straightened {
  const { data, width: W, height: H } = img;
  const m = straightenMap(deg, W, H);
  const out = new Uint8Array(m.width * m.height);
  const px = (x: number, y: number) =>
    x < 0 || y < 0 || x >= W || y >= H ? 255 : (data[y * W + x] as number);
  for (let y = 0; y < m.height; y++) {
    for (let x = 0; x < m.width; x++) {
      const [sx, sy] = m.back(x + 0.5, y + 0.5);
      const fx = sx - 0.5;
      const fy = sy - 0.5;
      const x0 = Math.floor(fx);
      const y0 = Math.floor(fy);
      if (x0 < -1 || y0 < -1 || x0 >= W || y0 >= H) {
        out[y * m.width + x] = 255;
        continue;
      }
      const tx = fx - x0;
      const ty = fy - y0;
      const top = px(x0, y0) * (1 - tx) + px(x0 + 1, y0) * tx;
      const bottom = px(x0, y0 + 1) * (1 - tx) + px(x0 + 1, y0 + 1) * tx;
      out[y * m.width + x] = Math.round(top * (1 - ty) + bottom * ty);
    }
  }
  return { img: { data: out, width: m.width, height: m.height }, back: m.back };
}

/** A grey picture as a binary PGM file, which the engine reads like any other picture. */
export function pgm(img: GreyImage): Uint8Array<ArrayBuffer> {
  const header = new TextEncoder().encode(`P5\n${img.width} ${img.height}\n255\n`);
  const out = new Uint8Array(header.length + img.data.length);
  out.set(header);
  out.set(img.data, header.length);
  return out;
}
