// OCR for a scanned drawing with no text layer, in the browser: each sheet is rendered by pdf.js
// (the same document the balloon picker opens) and read by Tesseract 5 compiled to WebAssembly
// (tesseract.js, Apache-2.0) with the English LSTM model (tessdata_best, integer, from
// @tesseract.js-data/eng). The engine, its worker and the model are served by this app under /ocr/
// (vite.config.ts copies them in at build time), so the drawing is never uploaded anywhere and no
// third-party CDN is fetched. Loaded only when the inspector asks for a read: about 3.9 MB of
// engine and 2.9 MB of model (gzipped), the model kept in the browser's IndexedDB afterwards.
// What the words become is pure and tested: shared/fai-ocr.ts. Text at other angles than the
// quarter turns is read only when asked (`ReadScanOptions.angled`). The upright read also reads the
// border's zone letters and numbers, one mark at a time (shared/zone-labels.ts), for the Zone column;
// `readBorders` reads only the border, for a PDF with a text layer whose zone labels are drawn as lines.
// A sheet scanned crooked (SKEW_MIN_DEG or more) is straightened before each read
// (shared/scan-skew.ts), and what is read on it mapped back to the sheet as scanned.

import type { ZoneGrid } from "@shared/drawing-zones";
import {
  ANGLED_MIN_DIGITS,
  ANGLED_TURNS,
  angledFrame,
  MAX_OCR_SHEETS,
  type OcrLine,
  type OcrPage,
  ocrScale,
  turnedLines,
} from "@shared/fai-ocr";
import { pgm, SKEW_MIN_DEG, skewAngle, straighten } from "@shared/scan-skew";
import {
  type GreyImage,
  greyFromRgba,
  LABEL_CHARS,
  type LabelRead,
  labelMarks,
  labelTile,
  zoneGridFromReads,
} from "@shared/zone-labels";
import { openDoc } from "../components/drawing-picker";

/** Where vite.config.ts puts the engine's files in the built app. */
export const OCR_BASE = "/ocr";

/** The shape of Tesseract's block output this reads (tesseract.js `Block`, trimmed). */
interface TesseractBlock {
  paragraphs: {
    lines: {
      words: {
        text: string;
        confidence?: number;
        bbox: { x0: number; y0: number; x1: number; y1: number };
      }[];
    }[];
  }[];
}

type TesseractWorker = Awaited<ReturnType<typeof import("tesseract.js")["createWorker"]>>;
let worker: Promise<TesseractWorker> | null = null;

function engine(): Promise<TesseractWorker> {
  worker ??= (async () => {
    const { createWorker, OEM, PSM } = await import("tesseract.js");
    const base = new URL(OCR_BASE, window.location.origin).href;
    const w = await createWorker("eng", OEM.LSTM_ONLY, {
      workerPath: `${base}/worker.min.js`,
      corePath: `${base}/core`,
      langPath: `${base}/lang`,
      workerBlobURL: false,
      gzip: true,
    });
    // Sparse text (11): a drawing is callouts scattered over the sheet, not paragraphs, and the
    // automatic layout runs callouts far apart on one row into one line.
    await w.setParameters({
      tessedit_pageseg_mode: PSM.SPARSE_TEXT,
      preserve_interword_spaces: "1",
    });
    return w;
  })().catch((e) => {
    worker = null; // a failed load (offline) is tried again on the next read
    throw e;
  });
  return worker;
}

/**
 * Called before each sheet is read, so the screen can say which one it is on; `angle` is set
 * (degrees clockwise) while the optional angled reads run.
 */
export type OcrProgress = (sheet: number, sheets: number, angle?: number) => void;

export interface ReadScanOptions {
  /**
   * Also read text at angles between the quarter turns (an aligned dimension along a sloped edge):
   * ten more reads a sheet (`ANGLED_TURNS`), so off unless the inspector asks.
   */
  angled?: boolean;
}

/** Reads the drawing at `url` (the app's own download route), up to MAX_OCR_SHEETS sheets. */
export async function readScan(
  url: string,
  progress?: OcrProgress,
  options: ReadScanOptions = {},
): Promise<{ pages: OcrPage[]; sheets: number }> {
  const doc = await openDoc(url);
  const w = await engine();
  const n = Math.min(doc.numPages, MAX_OCR_SHEETS);
  const pages: OcrPage[] = [];
  for (let i = 0; i < n; i++) {
    progress?.(i + 1, n);
    const page = await doc.getPage(i + 1);
    // Upright, then turned a quarter clockwise so text running up the sheet (a vertical
    // dimension) runs across and is read too, then a quarter anticlockwise for text running down
    // it; shared/fai-ocr.ts `turnedLines` keeps only what no earlier read had.
    // The skew is measured on the upright read; a turn of the sheet turns its skew with it, so
    // the quarter-turn reads are straightened by the same angle.
    const { page: upright, skew } = await readSheet(w, page, i, page.rotate, "measure", true);
    const turned = async (by: number) =>
      (await readSheet(w, page, i, (page.rotate + by) % 360, skew)).page;
    const up = turnedLines(upright, await turned(90));
    const down = turnedLines([upright, up], await turned(270));
    pages.push(upright);
    if (up.lines.length > 0) pages.push(up);
    if (down.lines.length > 0) pages.push(down);
    if (options.angled) {
      const kept = [upright, up, down];
      await readAngled(
        w,
        page,
        i,
        (a) => progress?.(i + 1, n, a),
        (read) => {
          const more = turnedLines(kept, read, ANGLED_MIN_DIGITS);
          if (more.lines.length === 0) return;
          kept.push(more);
          pages.push(more);
        },
      );
    }
  }
  return { pages, sheets: doc.numPages };
}

/**
 * The sheet read at each of ANGLED_TURNS: drawn upright once by pdf.js (not straightened: a few
 * degrees of skew sits well inside the ±8° each angled read covers), then turned onto a canvas
 * big enough for the whole sheet (pdf.js turns pages only by quarter turns) and read. Each read's
 * pixels map back through the turn to the upright picture and on to the page's user space, so its
 * balloons land where the text is. `onRead` filters and keeps each read before the next is made.
 */
async function readAngled(
  w: TesseractWorker,
  page: PdfPage,
  index: number,
  progress: (angle: number) => void,
  onRead: (read: OcrPage) => void,
): Promise<void> {
  const base = page.getViewport({ scale: 1, rotation: page.rotate });
  const { scale } = angledFrame(base.width, base.height, 0);
  const viewport = page.getViewport({ scale, rotation: page.rotate });
  const upright = document.createElement("canvas");
  upright.width = Math.floor(viewport.width);
  upright.height = Math.floor(viewport.height);
  const turned = document.createElement("canvas");
  try {
    await page.render({ canvas: upright, viewport }).promise;
    await w.setParameters({ user_defined_dpi: String(Math.round(scale * 72)) });
    for (const angle of ANGLED_TURNS) {
      progress(angle);
      const frame = angledFrame(base.width, base.height, angle);
      turned.width = frame.width;
      turned.height = frame.height;
      const ctx = turned.getContext("2d");
      if (!ctx) return;
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, frame.width, frame.height);
      ctx.translate(frame.width / 2, frame.height / 2);
      ctx.rotate((angle * Math.PI) / 180); // clockwise on a canvas, y down
      ctx.drawImage(upright, -frame.uprightWidth / 2, -frame.uprightHeight / 2);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const r = await w.recognize(turned, {}, { blocks: true, text: false });
      const toPdf = (x: number, y: number) =>
        viewport.convertToPdfPoint(...frame.back(x, y)) as [number, number];
      onRead({ page: index, lines: linesOf(r.data.blocks), toPdf });
    }
  } finally {
    upright.width = 0;
    upright.height = 0;
    turned.width = 0;
    turned.height = 0;
  }
}

/** Tesseract's blocks as this module's lines of words. */
function linesOf(blocks: unknown): OcrLine[] {
  const lines: OcrLine[] = [];
  for (const b of (blocks ?? []) as TesseractBlock[])
    for (const p of b.paragraphs)
      for (const l of p.lines)
        lines.push({
          words: l.words.map((wd) => ({
            text: wd.text,
            ...wd.bbox,
            ...(wd.confidence === undefined ? {} : { confidence: wd.confidence }),
          })),
        });
  return lines;
}

/** One sheet's border as read for `readBorders`: its grid, or null when no zone labels read. */
export interface BorderRead {
  /** 0-based page. */
  page: number;
  grid: ZoneGrid | null;
}

/**
 * Reads only the zoned border of the given sheets (0-based) of the drawing at `url`: for a PDF
 * whose text layer carries the callouts but whose border letters and numbers are drawn as lines
 * (a CAD export that outlines its border font), so the text gives no zones. Each sheet is
 * rendered upright and its border marks read one at a time, as a scan's are; the sheet's own text
 * is not read again.
 */
export async function readBorders(
  url: string,
  pages: readonly number[],
  progress?: OcrProgress,
): Promise<BorderRead[]> {
  const doc = await openDoc(url);
  const w = await engine();
  const want = pages.filter((p) => p >= 0 && p < Math.min(doc.numPages, MAX_OCR_SHEETS));
  const out: BorderRead[] = [];
  for (const [i, p] of want.entries()) {
    progress?.(i + 1, want.length);
    const page = await doc.getPage(p + 1);
    const { canvas, viewport } = await render(page, page.rotate);
    const toPdf = (x: number, y: number) => viewport.convertToPdfPoint(x, y) as [number, number];
    await w.setParameters({ user_defined_dpi: String(Math.round(viewport.scale * 72)) });
    let grid: ZoneGrid | null = null;
    try {
      const ctx = canvas.getContext("2d");
      const img = ctx
        ? greyFromRgba(
            ctx.getImageData(0, 0, canvas.width, canvas.height).data,
            canvas.width,
            canvas.height,
          )
        : null;
      grid = img ? await readBorder(w, img, viewport.scale, toPdf, page.view) : null;
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
    out.push({ page: p, grid });
  }
  return out;
}

type PdfPage = Awaited<ReturnType<Awaited<ReturnType<typeof openDoc>>["getPage"]>>;

/**
 * One sheet rendered at `rotation` degrees (clockwise, absolute) and read, straightened first by
 * `skew` degrees (as `skewAngle` measures it), or by what it measures when asked to "measure".
 * Returns the read and the skew it was straightened by (0 when it was read as rendered).
 */
async function readSheet(
  w: TesseractWorker,
  page: PdfPage,
  index: number,
  rotation: number,
  skew: number | "measure",
  zones = false,
): Promise<{ page: OcrPage; skew: number }> {
  const { canvas, viewport } = await render(page, rotation);
  await w.setParameters({ user_defined_dpi: String(Math.round(viewport.scale * 72)) });
  // Canvas pixels are the viewport's, so pdf.js maps them back to the page's user space, the
  // space the balloons are drawn in, whatever the rotation the sheet was read at.
  const fromCanvas = (x: number, y: number) => viewport.convertToPdfPoint(x, y) as [number, number];
  let grey: GreyImage | null = null;
  let deg = 0;
  // The grey picture is needed to measure, to straighten or to read the border; a quarter-turn
  // read of a straight sheet reads the canvas as it is.
  const needGrey = zones || skew === "measure" || Math.abs(skew) >= SKEW_MIN_DEG;
  const ctx = needGrey ? canvas.getContext("2d") : null;
  if (ctx) {
    grey = greyFromRgba(
      ctx.getImageData(0, 0, canvas.width, canvas.height).data,
      canvas.width,
      canvas.height,
    );
    deg = skew === "measure" ? skewAngle(grey) : skew;
    if (Math.abs(deg) < SKEW_MIN_DEG) deg = 0;
  }
  let source: HTMLCanvasElement | Blob = canvas;
  let toPdf = fromCanvas;
  if (grey && deg !== 0) {
    const s = straighten(grey, deg);
    grey = s.img;
    source = new Blob([pgm(s.img)], { type: "image/x-portable-graymap" });
    canvas.width = 0; // the straightened picture is read instead: let the canvas go now
    canvas.height = 0;
    toPdf = (x, y) => {
      const [cx, cy] = s.back(x, y);
      return fromCanvas(cx, cy);
    };
  }
  const r = await w.recognize(source, {}, { blocks: true, text: false });
  const lines = linesOf(r.data.blocks);
  let grid: ZoneGrid | null = null;
  if (zones && grey) {
    try {
      grid = await readBorder(w, grey, viewport.scale, toPdf, page.view);
    } catch {
      grid = null; // no zones is the same as no border: the rows still come
    }
  }
  canvas.width = 0;
  canvas.height = 0;
  return { page: { page: index, lines, toPdf, grid }, skew: deg };
}

/** A sheet drawn onto a canvas at the OCR scale and `rotation` degrees (clockwise, absolute). */
async function render(page: PdfPage, rotation: number) {
  const base = page.getViewport({ scale: 1, rotation });
  const viewport = page.getViewport({ scale: ocrScale(base.width, base.height), rotation });
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  await page.render({ canvas, viewport }).promise;
  return { canvas, viewport };
}

/**
 * The sheet's zone grid: each glyph-sized mark in the border bands cut out alone and read as one
 * line of capitals and digits, then the reads handed to the zone reader. The engine's settings for
 * the sheet read are put back afterwards.
 */
async function readBorder(
  w: TesseractWorker,
  img: GreyImage,
  scale: number,
  toPdf: (x: number, y: number) => [number, number],
  box: number[],
): Promise<ZoneGrid | null> {
  const marks = labelMarks(img, scale);
  if (marks.length < 6) return null; // two axes of three labels at the least
  const { PSM } = await import("tesseract.js");
  await w.setParameters({
    tessedit_pageseg_mode: PSM.SINGLE_LINE,
    tessedit_char_whitelist: LABEL_CHARS,
  });
  try {
    const reads: LabelRead[] = [];
    for (const mark of marks) {
      const tile = new Blob([labelTile(img, mark)], { type: "image/x-portable-graymap" });
      const r = await w.recognize(tile, {}, { text: true });
      reads.push({ text: r.data.text, confidence: r.data.confidence, mark });
    }
    return zoneGridFromReads(reads, toPdf, box);
  } finally {
    await w.setParameters({
      tessedit_pageseg_mode: PSM.SPARSE_TEXT,
      tessedit_char_whitelist: "",
    });
  }
}
