// A scan's zone border read by OCR one label at a time: hand-made pictures for the mark finder,
// fake reads for the grid, and the real engine (Tesseract, the model the browser runs) on a real
// scan, test/fixtures/pdf/zoned-drawing-scan.pdf (sheet 1 of zoned-drawing-chrome.pdf printed to a
// 200 dpi picture, turned 0.4°, with noise, blur and JPEG compression; no text layer).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { zoneWithin } from "./drawing-zones";
import { draftFromOcr, type OcrLine } from "./fai-ocr";
import {
  type GreyImage,
  greyFromRgba,
  type LabelRead,
  labelMarks,
  labelTile,
  MAX_MARKS,
  zoneGridFromReads,
} from "./zone-labels";

/** A white picture with black rectangles drawn on it. */
function picture(width: number, height: number, boxes: [number, number, number, number][]) {
  const data = new Uint8Array(width * height).fill(255);
  for (const [x0, y0, x1, y1] of boxes)
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) data[y * width + x] = 0;
  return { data, width, height } satisfies GreyImage;
}

describe("labelMarks", () => {
  // 1000 x 800 px at 2 px a point: labels must be 8 to 60 px tall.
  it("keeps glyph-sized marks in the edge bands and drops frame lines and the drawing's middle", () => {
    const img = picture(1000, 800, [
      [20, 20, 979, 22], // the frame's top line, through the band
      [20, 20, 22, 779], // its left line
      [200, 40, 211, 59], // a label in the top band, 20 px tall
      [40, 300, 55, 319], // a label in the left band
      [500, 400, 515, 419], // a glyph in the middle of the sheet: not in a band
      [600, 50, 602, 52], // a speck: too small
      [700, 30, 790, 60], // a block too wide to be one glyph
    ]);
    const marks = labelMarks(img, 2);
    expect(marks.map((m) => [m.x0, m.y0, m.x1, m.y1]).sort()).toEqual(
      [
        [200, 40, 211, 59],
        [40, 300, 55, 319],
      ].sort(),
    );
    expect(marks.every((m) => m.parts === 1)).toBe(true);
  });

  it("joins two marks side by side at one height into one label, as a border's 10", () => {
    const img = picture(1000, 800, [
      [300, 760, 305, 779], // "1"
      [310, 760, 322, 779], // "0", 4 px further on
      [400, 760, 412, 779], // a lone "9" well apart
    ]);
    const marks = labelMarks(img, 2);
    expect(marks).toHaveLength(2);
    const pair = marks.find((m) => m.parts === 2);
    expect(pair).toMatchObject({ x0: 300, y0: 760, x1: 322, y1: 779 });
    expect(pair?.pixels).toHaveLength(6 * 20 + 13 * 20);
  });

  it("reads at most MAX_MARKS, nearest the edge first", () => {
    const boxes: [number, number, number, number][] = [];
    for (let i = 0; i < 300; i++) {
      const x = 20 + (i % 60) * 30;
      const y = 4 + Math.floor(i / 60) * 30;
      boxes.push([x, y, x + 10, y + 19]);
    }
    const marks = labelMarks(picture(2000, 1600, boxes), 2);
    expect(marks).toHaveLength(MAX_MARKS);
    // The top row, nearest the edge, is all in; no mark left out is nearer an edge than one kept.
    expect(marks.filter((m) => m.y0 === 4)).toHaveLength(60);
    const edge = (b: [number, number, number, number]) =>
      Math.min(b[0], b[1], 2000 - 1 - b[2], 1600 - 1 - b[3]);
    const kept = new Set(marks.map((m) => `${m.x0},${m.y0}`));
    const inBand = boxes.filter((b) => b[1] < 160 || b[0] < 200 || b[2] >= 1800);
    const left = inBand.filter((b) => !kept.has(`${b[0]},${b[1]}`));
    expect(left.length).toBeGreaterThan(0);
    const farthestKept = Math.max(...marks.map((m) => edge([m.x0, m.y0, m.x1, m.y1])));
    expect(Math.min(...left.map(edge))).toBeGreaterThanOrEqual(farthestKept);
  });
});

describe("labelTile", () => {
  it("puts the mark's own pixels alone on white, with a margin of its height, as a PGM", () => {
    // A 3 x 2 mark, and a neighbouring frame pixel that must not come along.
    const img = picture(10, 10, [[4, 4, 6, 5]]);
    img.data[3 * 10 + 7] = 0;
    const mark = { x0: 4, y0: 4, x1: 6, y1: 5, pixels: [44, 45, 46, 54, 55, 56], parts: 1 };
    const tile = labelTile(img, mark);
    const header = "P5\n7 6\n255\n";
    expect(new TextDecoder().decode(tile.subarray(0, header.length))).toBe(header);
    const px = tile.subarray(header.length);
    expect(px).toHaveLength(7 * 6);
    const dark = [...px.keys()].filter((i) => (px[i] as number) < 128);
    // Rows 2 and 3 (margin 2), columns 2 to 4.
    expect(dark).toEqual([16, 17, 18, 23, 24, 25]);
  });
});

describe("greyFromRgba", () => {
  it("turns RGBA into one byte a pixel, transparent as paper", () => {
    const g = greyFromRgba(
      new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255, 0, 0, 0, 0, 255, 0, 0, 255]),
      4,
      1,
    );
    expect([...g.data]).toEqual([0, 255, 255, 76]);
  });
});

describe("zoneGridFromReads", () => {
  const mark = (x: number, y: number) => ({
    x0: x - 5,
    y0: y - 10,
    x1: x + 4,
    y1: y + 9,
    pixels: [],
    parts: 1,
  });
  // A 1000 x 800 px picture of an 500 x 400 point page: 2 px a point, y down.
  const toPdf = (x: number, y: number): [number, number] => [x / 2, 400 - y / 2];
  const read = (text: string, x: number, y: number, confidence = 90): LabelRead => ({
    text,
    confidence,
    mark: mark(x, y),
  });
  const cols = (y: number, texts: string[]) => texts.map((t, i) => read(t, 125 + i * 250, y));
  const rows = (x: number, texts: string[]) => texts.map((t, i) => read(t, x, 100 + i * 200));

  it("builds the grid from both edges, the union filling what each edge misread", () => {
    const reads = [
      // ASME: numbers from the right, letters from the bottom up.
      ...cols(30, ["S", "3", "2", "1"]), // top: "4" misread as "S"
      ...cols(770, ["4", "3", "2", ""]), // bottom: "1" read as nothing
      ...rows(30, ["D", "C", "B", "A"]),
      ...rows(970, ["D", "G", "B", "A"]), // "C" misread as "G"
    ];
    const grid = zoneGridFromReads(reads, toPdf, [0, 0, 500, 400]);
    expect(grid?.cols.labels).toEqual(["4", "3", "2", "1"]);
    expect(grid?.rows.labels).toEqual(["A", "B", "C", "D"]);
    if (!grid) throw new Error("no grid");
    // A point a third of the way across and near the top: zone D3.
    expect(zoneWithin(grid, 190, 380)).toBe("D3");
  });

  it("leaves out reads below the confidence floor and gives no zone past the labels read", () => {
    const reads = [
      ...cols(30, ["4", "3", "2", "1"]).map((r, i) => (i === 3 ? { ...r, confidence: 10 } : r)),
      ...rows(30, ["D", "C", "B", "A"]),
    ];
    const grid = zoneGridFromReads(reads, toPdf, [0, 0, 500, 400]);
    expect(grid?.cols.labels).toEqual(["4", "3", "2"]);
    if (!grid) throw new Error("no grid");
    // Column 1's middle is past the last label read: no zone rather than the nearest one, "2".
    expect(zoneWithin(grid, 437, 200)).toBeNull();
    expect(zoneWithin(grid, 312, 200)).toBe("B2");
  });

  it("has no grid from reads that are not a border", () => {
    const reads = [read("PART", 800, 780), read("7", 900, 780), read("A", 20, 400)];
    expect(zoneGridFromReads(reads, toPdf, [0, 0, 500, 400])).toBeNull();
  });
});

describe("a real scan's border, read by the real engine", () => {
  async function scan(): Promise<{ jpeg: Buffer; img: GreyImage }> {
    const pdf = readFileSync(
      fileURLToPath(new URL("../../test/fixtures/pdf/zoned-drawing-scan.pdf", import.meta.url)),
    );
    const text = pdf.toString("latin1");
    const dict = text.indexOf("/DCTDecode");
    const start = text.indexOf("stream\n", dict) + "stream\n".length;
    const jpeg = pdf.subarray(start, text.indexOf("endstream", start));
    return { jpeg, img: await decodeGrey(jpeg) };
  }

  it("reads every label, and the rows drafted from the scan get the zones the text layer gives", async () => {
    const { createWorker, OEM, PSM } = await import("tesseract.js");
    const lang = fileURLToPath(
      new URL("../../node_modules/@tesseract.js-data/eng/4.0.0_best_int", import.meta.url),
    );
    const w = await createWorker("eng", OEM.LSTM_ONLY, {
      langPath: lang,
      gzip: true,
      cacheMethod: "none",
    });
    try {
      const { jpeg, img } = await scan();
      // The picture is 2214 x 1718 pixels at 200 dpi on a 797.04 x 618.48 point page.
      const px = 72 / 200;
      const toPdf = (x: number, y: number): [number, number] => [x * px, 618.48 - y * px];
      const box = [0, 0, 797.04, 618.48];

      // The sheet read the browser makes first: it reads none of the border's labels.
      await w.setParameters({
        tessedit_pageseg_mode: PSM.SPARSE_TEXT,
        preserve_interword_spaces: "1",
        user_defined_dpi: "200",
      });
      const r = await w.recognize(jpeg, {}, { blocks: true, text: false });
      const lines: OcrLine[] = [];
      for (const b of r.data.blocks ?? [])
        for (const p of b.paragraphs)
          for (const l of p.lines)
            lines.push({
              words: l.words.map((x) => ({ text: x.text, ...x.bbox, confidence: x.confidence })),
            });
      const pageReads = lines.flatMap((l) =>
        l.words.map((x) => ({
          text: x.text,
          confidence: x.confidence ?? 0,
          mark: { x0: x.x0, y0: x.y0, x1: x.x1, y1: x.y1, pixels: [], parts: 1 },
        })),
      );
      expect(zoneGridFromReads(pageReads, toPdf, box)).toBeNull();

      // The border read: each mark alone.
      const marks = labelMarks(img, 200 / 72);
      // 8 numbers top and bottom, 4 letters each side; nothing else in the bands is glyph-sized
      // except the title block's text that reaches into the bottom band, if any.
      expect(marks.length).toBeGreaterThanOrEqual(24);
      await w.setParameters({
        tessedit_pageseg_mode: PSM.SINGLE_LINE,
        tessedit_char_whitelist: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
      });
      const reads: LabelRead[] = [];
      for (const mark of marks) {
        const t = await w.recognize(Buffer.from(labelTile(img, mark)), {}, { text: true });
        reads.push({ text: t.data.text, confidence: t.data.confidence, mark });
      }
      const grid = zoneGridFromReads(reads, toPdf, box);
      expect(grid?.rows.labels).toEqual(["A", "B", "C", "D"]);
      expect(grid?.cols.labels).toEqual(["8", "7", "6", "5", "4", "3", "2", "1"]);

      // The rows drafted from the sheet read, zoned from the border read: the same zones as the
      // Chromium original's text layer gives (drawing-zones.test.ts), without the sheet prefix
      // since this scan is one sheet.
      const d = draftFromOcr([{ page: 0, lines, toPdf, grid }]);
      const zoneOf = (start: string) =>
        d.rows.filter((x) => x.row.requirement.startsWith(start)).map((x) => x.zone);
      expect(zoneOf("4.000")).toEqual(["D7"]);
      expect(zoneOf("1/4-20")).toEqual(["C4"]);
      expect(zoneOf("2X")).toEqual(["B3", "B3"]);
      // Two sheets in the drawing: the zone names its sheet.
      const two = draftFromOcr([{ page: 0, lines, toPdf, grid }], [], undefined, 2);
      expect(two.rows.find((x) => x.row.requirement.startsWith("1/4-20"))?.zone).toBe("SH1 C4");
      // No grid, no zones.
      const none = draftFromOcr([{ page: 0, lines, toPdf }]);
      expect(none.rows.every((x) => x.zone === null)).toBe(true);
    } finally {
      await w.terminate();
    }
  }, 90_000);
});

/** The scan's greyscale JPEG decoded with pdf.js's own decoder (a dependency the app already has). */
async function decodeGrey(jpeg: Uint8Array): Promise<GreyImage> {
  // The decoders ship no types: the little of JpegImage used here, typed by hand.
  const decoders = "pdfjs-dist/image_decoders/pdf.image_decoders.mjs";
  const { JpegImage } = (await import(decoders)) as {
    JpegImage: new () => {
      parse(data: Uint8Array): void;
      getData(o: { width: number; height: number; forceRGB: boolean }): Uint8Array;
      width: number;
      height: number;
      numComponents: number;
    };
  };
  const j = new JpegImage();
  j.parse(jpeg);
  const data: Uint8Array = j.getData({ width: j.width, height: j.height, forceRGB: false });
  if (j.numComponents !== 1) throw new Error("expected a greyscale scan");
  return { data, width: j.width, height: j.height };
}
