// First article zones on a drawing whose border's letters and numbers are drawn as lines, not text
// (test/fixtures/pdf/zoned-drawing-lines.pdf: sheet 1 of zoned-drawing-chrome.pdf with the border's
// labels as glyph outlines and the callouts still text). The text layer has the callouts, so rows
// are drafted and ballooned, but no labels, so the server reads no zones; it returns where each
// row's zone would be read (`zoneSpots`), and the screen reads the border by OCR in the browser
// (client/lib/ocr.ts `readBorders`) and zones those spots (`zonesAtSpots`). Here the browser's part
// runs in Node: pdf.js renders the sheet (on @napi-rs/canvas, pdf.js's own Node canvas) and the
// real engine (Tesseract, the model the browser runs) reads each mark.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { type ZoneGrid, zoneGrid, zonesAtSpots } from "./drawing-zones";
import { balloonDrawing, zoneSpots, zonesByNo } from "./fai-balloons";
import { draftCharacteristics } from "./fai-characteristics";
import { ocrScale } from "./fai-ocr";
import { extractPdfText, type PdfLayout, readPdfLayout } from "./pdf-text";
import {
  greyFromRgba,
  LABEL_CHARS,
  type LabelRead,
  labelMarks,
  labelTile,
  zoneGridFromReads,
} from "./zone-labels";

const fixture = (name: string) =>
  new Uint8Array(readFileSync(new URL(`../../test/fixtures/pdf/${name}`, import.meta.url)));

/** A grid of four letters (A at the bottom) by eight numbers (8 at the left) on a letter sheet. */
const GRID: ZoneGrid = {
  rows: { labels: ["A", "B", "C", "D"], centres: [508, 373, 238, 103].map((y) => 612 - y) },
  cols: {
    labels: ["8", "7", "6", "5", "4", "3", "2", "1"],
    centres: [81, 171, 261, 351, 441, 531, 621, 711],
  },
};

describe("zonesAtSpots", () => {
  it("zones each spot on its sheet's grid, naming the sheet on a drawing of several", () => {
    const spots = {
      "1": { page: 0, x: 145, y: 612 - 118 },
      "2": { page: 1, x: 450, y: 612 - 230 },
      "3": { page: 2, x: 450, y: 612 - 230 },
    };
    const grids = new Map<number, ZoneGrid | null>([
      [0, GRID],
      [1, GRID],
      [2, null],
    ]);
    expect(zonesAtSpots(spots, grids, 1)).toEqual({ "1": "D7", "2": "C4" });
    expect(zonesAtSpots(spots, grids, 3)).toEqual({ "1": "SH1 D7", "2": "SH2 C4" });
  });

  it("gives no zone to a spot beyond the labels read, or on a sheet not read", () => {
    const short: ZoneGrid = { ...GRID, cols: { labels: ["8", "7", "6"], centres: [81, 171, 261] } };
    const spots = { "1": { page: 0, x: 700, y: 300 }, "2": { page: 5, x: 100, y: 300 } };
    expect(zonesAtSpots(spots, new Map([[0, short]]), 1)).toEqual({});
  });
});

describe("zoneSpots: where a row's zone would be read when the text layer shows no border", () => {
  it("gives the spots on a border drawn as lines, and none where the text layer has the grid", async () => {
    const lines = fixture("zoned-drawing-lines.pdf");
    const layout = (await readPdfLayout(lines)) as PdfLayout;
    expect(zoneGrid(layout, 0)).toBeNull();
    const text = (await extractPdfText(lines)) ?? "";
    const draft = draftCharacteristics(text);
    const res = await balloonDrawing(lines, text);
    if (!res) throw new Error("no result");
    expect(zonesByNo(draft, res)).toEqual({});
    const spots = zoneSpots(draft, res);
    const spotOf = (start: string) =>
      draft.characteristics.filter((c) => c.requirement.startsWith(start)).map((c) => spots[c.no]);
    // The middle of the callout's text, in page space (y up): "4.000 ±.005" near the top left.
    const [four] = spotOf("4.000");
    expect(four?.page).toBe(0);
    expect(four?.x).toBeGreaterThan(120);
    expect(four?.x).toBeLessThan(172);
    expect(four?.y).toBeGreaterThan(612 - 124);
    expect(four?.y).toBeLessThan(612 - 112);
    // Both rows of the 2X hole share the callout's spot.
    const holes = spotOf("2X");
    expect(holes).toHaveLength(2);
    expect(holes[0]).toEqual(holes[1]);

    // The original, its labels as text: zones from the text layer, nothing left to read.
    const chrome = fixture("zoned-drawing-chrome.pdf");
    const chromeText = (await extractPdfText(chrome)) ?? "";
    const chromeRes = await balloonDrawing(chrome, chromeText);
    if (!chromeRes) throw new Error("no result");
    expect(zoneSpots(draftCharacteristics(chromeText), chromeRes)).toEqual({});
  });

  it("leaves out a row placed in its typed zone", async () => {
    const chrome = fixture("zoned-drawing-chrome.pdf");
    const text = (await extractPdfText(chrome)) ?? "";
    const draft = draftCharacteristics(text);
    const res = await balloonDrawing(chrome, text, {
      added: [{ no: "99", requirement: "BASIC 1.500" }],
      locations: { "99": "SH1 B5" },
    });
    if (!res) throw new Error("no result");
    expect(res.byZone).toContain("99");
    expect(zoneSpots(draft, res, [{ no: "99" }])).toEqual({});
  });
});

describe("a border drawn as lines, read by the real engine", () => {
  it("reads the labels from the rendered sheet and zones the rows as the text layer would", async () => {
    const bytes = fixture("zoned-drawing-lines.pdf");
    const text = (await extractPdfText(bytes)) ?? "";
    const draft = draftCharacteristics(text);
    const res = await balloonDrawing(bytes, text);
    if (!res) throw new Error("no result");
    const spots = zoneSpots(draft, res);

    // The sheet rendered as the browser renders it for the read.
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const task = pdfjs.getDocument({ data: bytes.slice() });
    const doc = await task.promise;
    const page = await doc.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: ocrScale(base.width, base.height) });
    const w = Math.floor(viewport.width);
    const h = Math.floor(viewport.height);
    const factory = (
      doc as unknown as {
        canvasFactory: {
          create(
            w: number,
            h: number,
          ): {
            canvas: { width: number; height: number };
            context: {
              getImageData(x: number, y: number, w: number, h: number): { data: Uint8ClampedArray };
            };
          };
        };
      }
    ).canvasFactory;
    const { canvas, context } = factory.create(w, h);
    await page.render({
      canvas: canvas as unknown as HTMLCanvasElement,
      canvasContext: context as unknown as CanvasRenderingContext2D,
      viewport,
    }).promise;
    const img = greyFromRgba(context.getImageData(0, 0, w, h).data, w, h);
    const toPdf = (x: number, y: number) => viewport.convertToPdfPoint(x, y) as [number, number];

    const { createWorker, OEM, PSM } = await import("tesseract.js");
    const lang = fileURLToPath(
      new URL("../../node_modules/@tesseract.js-data/eng/4.0.0_best_int", import.meta.url),
    );
    const worker = await createWorker("eng", OEM.LSTM_ONLY, {
      langPath: lang,
      gzip: true,
      cacheMethod: "none",
    });
    try {
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_LINE,
        tessedit_char_whitelist: LABEL_CHARS,
      });
      const reads: LabelRead[] = [];
      for (const mark of labelMarks(img, viewport.scale)) {
        const t = await worker.recognize(Buffer.from(labelTile(img, mark)), {}, { text: true });
        reads.push({ text: t.data.text, confidence: t.data.confidence, mark });
      }
      const grid = zoneGridFromReads(reads, toPdf, page.view);
      expect(grid?.rows.labels).toEqual(["A", "B", "C", "D"]);
      expect(grid?.cols.labels).toEqual(["8", "7", "6", "5", "4", "3", "2", "1"]);

      // The zones the original's text layer gives (drawing-zones.test.ts), on one sheet.
      const zones = zonesAtSpots(spots, new Map([[0, grid]]), 1);
      const zoneOf = (start: string) =>
        draft.characteristics
          .filter((c) => c.requirement.startsWith(start))
          .map((c) => zones[c.no]);
      expect(zoneOf("4.000")).toEqual(["D7"]);
      expect(zoneOf("1/4-20")).toEqual(["C4"]);
      expect(zoneOf("2X")).toEqual(["B3", "B3"]);
    } finally {
      await worker.terminate();
      await task.destroy();
    }
  }, 120_000);
});
