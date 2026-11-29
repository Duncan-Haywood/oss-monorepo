// OCR for a scanned drawing with no text layer, in the browser: each sheet is rendered by pdf.js
// (the same document the balloon picker opens) and read by Tesseract 5 compiled to WebAssembly
// (tesseract.js, Apache-2.0) with the English LSTM model (tessdata_best, integer, from
// @tesseract.js-data/eng). The engine, its worker and the model are served by this app under /ocr/
// (vite.config.ts copies them in at build time), so the drawing is never uploaded anywhere and no
// third-party CDN is fetched. Loaded only when the inspector asks for a read: about 3.9 MB of
// engine and 2.9 MB of model (gzipped), the model kept in the browser's IndexedDB afterwards.
// What the words become is pure and tested: shared/fai-ocr.ts. The upright read also reads the
// border's zone letters and numbers, one mark at a time (shared/zone-labels.ts), for the Zone column;
// `readBorders` reads only that border, for a drawing with a text layer whose labels are lines.

import type { ZoneGrid } from "@shared/drawing-zones";
import { MAX_OCR_SHEETS, type OcrLine, type OcrPage, ocrScale, turnedLines } from "@shared/fai-ocr";
import {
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

/** Called before each sheet is read, so the screen can say which one it is on. */
export type OcrProgress = (sheet: number, sheets: number) => void;

/** Reads the drawing at `url` (the app's own download route), up to MAX_OCR_SHEETS sheets. */
export async function readScan(
  url: string,
  progress?: OcrProgress,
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
    const upright = await readSheet(w, page, i, page.rotate, true);
    const up = turnedLines(upright, await readSheet(w, page, i, (page.rotate + 90) % 360));
    const down = turnedLines([upright, up], await readSheet(w, page, i, (page.rotate + 270) % 360));
    pages.push(upright);
    if (up.lines.length > 0) pages.push(up);
    if (down.lines.length > 0) pages.push(down);
  }
  return { pages, sheets: doc.numPages };
}

/**
 * Reads only the zoned border of the given sheets (0-based), for a drawing that has a text layer
 * but whose border's letters and numbers are drawn as lines, so the server's text-layer reader saw
 * no grid: each sheet is rendered upright, as for a scan's border, and its marks read one at a time.
 * A sheet the file does not have, or whose border cannot be read, maps to null.
 */
export async function readBorders(
  url: string,
  pages: readonly number[],
  progress?: OcrProgress,
): Promise<Map<number, ZoneGrid | null>> {
  const doc = await openDoc(url);
  const w = await engine();
  const want = [...new Set(pages)]
    .filter((p) => Number.isInteger(p) && p >= 0 && p < doc.numPages)
    .sort((a, b) => a - b)
    .slice(0, MAX_OCR_SHEETS);
  const grids = new Map<number, ZoneGrid | null>();
  for (const [i, index] of want.entries()) {
    progress?.(i + 1, want.length);
    const page = await doc.getPage(index + 1);
    const base = page.getViewport({ scale: 1, rotation: page.rotate });
    const viewport = page.getViewport({
      scale: ocrScale(base.width, base.height),
      rotation: page.rotate,
    });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    try {
      await page.render({ canvas, viewport }).promise;
      const toPdf = (x: number, y: number) => viewport.convertToPdfPoint(x, y) as [number, number];
      grids.set(index, await readBorder(w, canvas, viewport.scale, toPdf, page.view));
    } catch {
      grids.set(index, null);
    } finally {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
  return grids;
}

type PdfPage = Awaited<ReturnType<Awaited<ReturnType<typeof openDoc>>["getPage"]>>;

/** One sheet rendered at `rotation` degrees (clockwise, absolute) and read. */
async function readSheet(
  w: TesseractWorker,
  page: PdfPage,
  index: number,
  rotation: number,
  zones = false,
): Promise<OcrPage> {
  const base = page.getViewport({ scale: 1, rotation });
  const viewport = page.getViewport({ scale: ocrScale(base.width, base.height), rotation });
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  await page.render({ canvas, viewport }).promise;
  await w.setParameters({ user_defined_dpi: String(Math.round(viewport.scale * 72)) });
  const r = await w.recognize(canvas, {}, { blocks: true, text: false });
  const lines: OcrLine[] = [];
  for (const b of (r.data.blocks ?? []) as unknown as TesseractBlock[])
    for (const p of b.paragraphs)
      for (const l of p.lines)
        lines.push({
          words: l.words.map((wd) => ({
            text: wd.text,
            ...wd.bbox,
            ...(wd.confidence === undefined ? {} : { confidence: wd.confidence }),
          })),
        });
  // Canvas pixels are the viewport's, so pdf.js maps them back to the page's user space, the
  // space the balloons are drawn in, whatever the rotation the sheet was read at.
  const toPdf = (x: number, y: number) => viewport.convertToPdfPoint(x, y) as [number, number];
  let grid: ZoneGrid | null = null;
  if (zones) {
    try {
      grid = await readBorder(w, canvas, viewport.scale, toPdf, page.view);
    } catch {
      grid = null; // no zones is the same as no border: the rows still come
    }
  }
  canvas.width = 0;
  canvas.height = 0;
  return { page: index, lines, toPdf, grid };
}

/**
 * The sheet's zone grid: each glyph-sized mark in the border bands cut out alone and read as one
 * line of capitals and digits, then the reads handed to the zone reader. The engine's settings for
 * the sheet read are put back afterwards.
 */
async function readBorder(
  w: TesseractWorker,
  canvas: HTMLCanvasElement,
  scale: number,
  toPdf: (x: number, y: number) => [number, number],
  box: number[],
): Promise<ZoneGrid | null> {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const img = greyFromRgba(data, canvas.width, canvas.height);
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
