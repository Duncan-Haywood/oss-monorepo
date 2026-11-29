import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { draftCharacteristics } from "./fai-characteristics";
import {
  draftFromOcr,
  fixMisreads,
  type OcrLine,
  type OcrPage,
  ocrScale,
  turnedLines,
} from "./fai-ocr";
import { faiAddedRowSchema } from "./fai-results";

// A fake engine read of an invented bracket scan, rendered at 4 px a point: each line is words with
// boxes, 10 px tall, placed where a drawing would have them (out of reading order, as Tesseract's
// blocks come back).
const PX = 4;
function line(x: number, y: number, text: string, unsureWord?: string): OcrLine {
  let cx = x;
  return {
    words: text.split(" ").map((t) => {
      const w = { text: t, x0: cx, y0: y, x1: cx + t.length * 8, y1: y + 10, confidence: 92 };
      cx = w.x1 + 6;
      return t === unsureWord ? { ...w, confidence: 41 } : w;
    }),
  };
}
// PDF user space for a 792-point-tall page rendered unrotated at 4 px a point: y up from the bottom.
const toPdf = (x: number, y: number): [number, number] => [x / PX, 792 - y / PX];

const SHEET: OcrPage = {
  page: 0,
  toPdf,
  lines: [
    line(400, 900, "4X Ø.201 +.003/-.000 THRU"),
    line(100, 100, "MATERIAL: 6061-T6 ALUMINUM"),
    line(1200, 900, "3.250 ±.005", "3.250"),
    line(100, 2800, "UNLESS OTHERWISE SPECIFIED: .XXX ±.005"),
    line(100, 2900, "NOTES:"),
    line(100, 2950, "1. BREAK SHARP EDGES .010 MAX."),
  ],
};

describe("draftFromOcr", () => {
  const d = draftFromOcr([SHEET]);

  it("drafts the same rows the text-layer drafter finds in the same text", () => {
    const text = [
      "MATERIAL: 6061-T6 ALUMINUM",
      "4X Ø.201 +.003/-.000 THRU 3.250 ±.005",
      "UNLESS OTHERWISE SPECIFIED: .XXX ±.005",
      "NOTES:",
      "1. BREAK SHARP EDGES .010 MAX.",
    ].join("\n");
    const expected = draftCharacteristics(text).characteristics.map((c) => c.requirement);
    expect(d.rows.map((r) => r.row.requirement)).toEqual(expected);
    expect(d.general).toEqual(["UNLESS OTHERWISE SPECIFIED: .XXX ±.005"]);
    expect(d.words).toBe(21);
  });

  it("proposes rows the first article save accepts as added rows", () => {
    for (const r of d.rows) expect(faiAddedRowSchema.safeParse(r.row).success).toBe(true);
  });

  it("orders lines top to bottom, then left to right, across Tesseract's block order", () => {
    expect(d.rows[0]?.kind).toBe("material");
    expect(d.rows.at(-1)?.kind).toBe("note");
  });

  it("spots each row at the start of its words on the sheet, in PDF points", () => {
    const dia = d.rows.find((r) => r.row.requirement.includes(".201"));
    expect(dia?.at).toEqual({ page: 0, x: 100, y: 792 - 905 / PX });
    const len = d.rows.find((r) => r.row.requirement.includes("3.250"));
    expect(len?.at).toEqual({ page: 0, x: 300, y: 792 - 905 / PX });
  });

  it("gives every instance of a repeat its own row at the callout", () => {
    const four = d.rows.filter((r) => r.row.requirement.includes(".201"));
    expect(four).toHaveLength(4);
    expect(new Set(four.map((r) => JSON.stringify(r.at))).size).toBe(1);
    expect(four[0]?.row).toMatchObject({ lower: 0.201, upper: 0.204, unit: "in", record: "value" });
  });

  it("marks a row unsure when the engine was unsure of one of its words, and only that row", () => {
    expect(d.rows.filter((r) => r.unsure).map((r) => r.row.requirement)).toEqual([
      expect.stringContaining("3.250"),
    ]);
  });

  it("keeps sheets apart and spots rows on their own sheet", () => {
    const two = draftFromOcr([
      { page: 0, toPdf, lines: [line(100, 100, "NOTES:"), line(100, 150, "1. DEBURR.")] },
      { page: 1, toPdf, lines: [line(100, 100, "2. MARK PER MIL-STD-130.")] },
    ]);
    // A note list continued on the next sheet reads on, each note spotted on its own sheet.
    expect(two.rows.map((r) => [r.row.requirement, r.at?.page])).toEqual([
      ["Note 1: DEBURR.", 0],
      ["Note 2: MARK PER MIL-STD-130.", 1],
    ]);
    const dim = draftFromOcr([
      { page: 0, toPdf, lines: [] },
      { page: 1, toPdf, lines: [line(40, 80, "1.000 ±.010")] },
    ]);
    expect(dim.rows[0]?.at).toEqual({ page: 1, x: 10, y: 792 - 85 / PX });
  });

  it("skips requirements already on the screen, so reading twice adds nothing twice", () => {
    const again = draftFromOcr(
      [SHEET],
      d.rows.map((r) => r.row.requirement),
    );
    expect(again.rows).toEqual([]);
  });

  it("stops at the room left for added rows and says so", () => {
    const some = draftFromOcr([SHEET], [], 3);
    expect(some.rows).toHaveLength(3);
    expect(some.truncated).toBe(true);
  });

  it("reads an empty scan as no words and no rows", () => {
    expect(draftFromOcr([{ page: 0, toPdf, lines: [] }])).toEqual({
      rows: [],
      general: [],
      words: 0,
      truncated: false,
      fixed: [],
    });
  });
});

describe("fixMisreads", () => {
  const words = (...t: string[]) =>
    t.map((text) => ({ text, x0: 0, y0: 0, x1: 1, y1: 1, confidence: 95 }));
  it("reads @ before a number as Ø, and a lone + tolerance after a number as ±", () => {
    const fixed: string[] = [];
    const out = fixMisreads(words("4X", "@.201", "THRU", "4.000", "+.005"), fixed);
    expect(out.map((w) => w.text)).toEqual(["4X", "Ø.201", "THRU", "4.000", "±.005"]);
    expect(fixed).toEqual(["@.201 → Ø.201", "+.005 → ±.005"]);
    expect(fixMisreads(words("4.000", "£.005")).map((w) => w.text)).toEqual(["4.000", "±.005"]);
    expect(out[1]?.confidence).toBeLessThan(60);
    expect(out[0]?.confidence).toBe(95);
  });
  it("reads © before a number as Ø too (seen on a scan straightened from 3°)", () => {
    const fixed: string[] = [];
    const out = fixMisreads(words("4X", "©.201", "+.003/-.000"), fixed);
    expect(out.map((w) => w.text)).toEqual(["4X", "Ø.201", "+.003/-.000"]);
    expect(fixed).toEqual(["©.201 → Ø.201"]);
    expect(fixMisreads(words("©", "2026")).map((w) => w.text)).toEqual(["©", "2026"]);
  });
  it("leaves a unilateral tolerance, a + with no number before it and an email address alone", () => {
    const t = (...w: string[]) => fixMisreads(words(...w)).map((x) => x.text);
    expect(t("1.000", "+.003", "-.000")).toEqual(["1.000", "+.003", "-.000"]);
    expect(t("1.000", "+.003/-.000")).toEqual(["1.000", "+.003/-.000"]);
    expect(t(".XXX", "+.005")).toEqual([".XXX", "+.005"]);
    expect(t("qa@shop.test")).toEqual(["qa@shop.test"]);
  });
});

describe("fixMisreads on a feature control frame", () => {
  const words = (...t: string[]) =>
    t.map((text) => ({ text, x0: 0, y0: 0, x1: 1, y1: 1, confidence: 95 }));
  const t = (...w: string[]) => fixMisreads(words(...w)).map((x) => x.text);

  it("spaces out datum letters run on to the tolerance, after the symbol or the word", () => {
    const fixed: string[] = [];
    const out = fixMisreads(words("⌖", "@.010ABC"), fixed);
    expect(out.map((w) => w.text)).toEqual(["⌖", "Ø.010 A B C"]);
    expect(fixed).toEqual(["@.010ABC → Ø.010 A B C"]);
    expect(out[1]?.confidence).toBeLessThan(60);
    expect(t("POSITION", "Ø.010A")).toEqual(["POSITION", "Ø.010 A"]);
    expect(t("TRUE", "POSITION:", ".014ⓂAB")).toEqual(["TRUE", "POSITION:", ".014 Ⓜ A B"]);
    expect(t("|⌖|Ø.010|AB|")).toEqual(["⌖ Ø.010 A B"]);
    expect(t("⌖Ø.010(M)BC")).toEqual(["⌖ Ø.010 (M) B C"]);
  });

  it("spaces out datum letters run together in a word of their own", () => {
    expect(t("⌖", "Ø.010", "ABC")).toEqual(["⌖", "Ø.010", "A B C"]);
    expect(t("⌖", "Ø.010", "Ⓜ", "AB")).toEqual(["⌖", "Ø.010", "Ⓜ", "A B"]);
    expect(t("|⊥|.002", "AB")).toEqual(["|⊥|.002", "A B"]);
  });

  it("leaves letters alone outside a frame, callout words and datums already apart", () => {
    expect(t("Ø.250", "TYP")).toEqual(["Ø.250", "TYP"]);
    expect(t("4X", "Ø.201AB")).toEqual(["4X", "Ø.201AB"]);
    expect(t("1.000", "AB")).toEqual(["1.000", "AB"]);
    expect(t("FLATNESS", ".002MAX")).toEqual(["FLATNESS", ".002MAX"]);
    expect(t("⌖", "Ø.010", "A", "B")).toEqual(["⌖", "Ø.010", "A", "B"]);
    expect(t("⌖", "Ø.010|A|B")).toEqual(["⌖", "Ø.010|A|B"]);
    // I, O and Q are never datums: "Ø.010IO" is not a frame's letters.
    expect(t("⌖", "Ø.010IO")).toEqual(["⌖", "Ø.010IO"]);
  });

  it("drafts the frame whole: the tolerance row carries its datums", () => {
    const d = draftFromOcr([{ page: 0, toPdf, lines: [line(100, 100, "⌖ @.010ABC")] }]);
    expect(d.rows.map((r) => [r.kind, r.row.requirement, r.row.upper])).toEqual([
      ["gdt", "⌖ Ø.010 A B C", 0.01],
    ]);
    expect(d.rows[0]?.at).toEqual({ page: 0, x: 25, y: 792 - 105 / PX });
    expect(d.rows[0]?.unsure).toBe(true);
    expect(d.fixed).toEqual(["@.010ABC → Ø.010 A B C"]);
    const apart = draftFromOcr([{ page: 0, toPdf, lines: [line(100, 100, "⌖ Ø.010 ABC")] }]);
    expect(apart.rows.map((r) => r.row.requirement)).toEqual(["⌖ Ø.010 A B C"]);
  });
});

// The same sheet read again turned a quarter clockwise: the canvas is the page on its side, so a
// turned pixel (x, y) is PDF (y, x) at 4 px a point (the page's bottom-left corner at the top-left).
const turnedPdf = (x: number, y: number): [number, number] => [y / PX, x / PX];
function turned(lines: OcrLine[]): OcrPage {
  return { page: 0, toPdf: turnedPdf, lines };
}

describe("turnedLines", () => {
  // Turned, the vertical "2.200 ±.005" at PDF x 530, y 380 to 440 runs across at y = 4 × 530.
  const vertical = line(380 * PX, 530 * PX, "2.200 ±.005");

  it("keeps a turned dimension where the upright read had nothing, spotted where it starts", () => {
    const extra = turnedLines(SHEET, turned([vertical]));
    expect(extra.lines).toHaveLength(1);
    const d = draftFromOcr([SHEET, extra]);
    const row = d.rows.find((r) => r.row.requirement === "2.200 ±.005");
    expect(row?.row).toMatchObject({ lower: 2.195, upper: 2.205 });
    // Its first word's left end is the text's foot on the sheet: x 530 (+ half its height), y 380.
    expect(row?.at).toEqual({ page: 0, x: 531.25, y: 380 });
    // The upright rows are all still there, before it.
    expect(d.rows.at(-1)?.row.requirement).toBe("2.200 ±.005");
    expect(d.rows).toHaveLength(draftFromOcr([SHEET]).rows.length + 1);
  });

  it("drops a turned line over a word the upright read was sure of", () => {
    // "MATERIAL:" is upright at PDF x 25 to 43, y 764.5 to 767; turned, it runs up and is read as
    // noise inside its box (turned pixels x 3058 to 3068 are PDF y 764.5 to 767, y 104 to 160 x 26 to 40).
    const noise: OcrLine = {
      words: [{ text: "6O61", x0: 3058, y0: 104, x1: 3068, y1: 160, confidence: 88 }],
    };
    expect(turnedLines(SHEET, turned([noise])).lines).toEqual([]);
  });

  it("keeps a turned line over the upright read's noise of it: unsure words and a small sure sign", () => {
    // Upright, the vertical text comes back as fragments over it (on the real scan, its ± read as a
    // sure "+H" in Chromium): an unsure "0)" over all of "2.200", and a sure "+H" over a corner of
    // it, PDF x 531 to 533, y 383 to 388 (the turned "2.200" is x 530 to 532.5, y 380 to 390).
    const frag = (
      text: string,
      confidence: number,
      x0: number,
      y0: number,
      x1: number,
      y1: number,
    ) => ({
      words: [
        { text, confidence, x0: x0 * PX, x1: x1 * PX, y0: (792 - y1) * PX, y1: (792 - y0) * PX },
      ],
    });
    const upright: OcrPage = {
      page: 0,
      toPdf,
      lines: [frag("0)", 12, 529, 379, 534, 402), frag("+H", 68, 531, 383, 533, 388)],
    };
    expect(turnedLines(upright, turned([vertical])).lines).toHaveLength(1);
    // A sure upright word over most of it is the same text read upright: dropped.
    const reread: OcrPage = { ...upright, lines: [frag("2.200", 90, 529, 379, 534, 391)] };
    expect(turnedLines(reread, turned([vertical])).lines).toEqual([]);
  });

  it("drops turned lines with no digit and lines read at low confidence", () => {
    const words = (text: string, confidence: number): OcrLine => ({
      words: line(0, 4000, text).words.map((w) => ({ ...w, confidence })),
    });
    const extra = turnedLines(SHEET, turned([words("ONC <C", 80), words(">35 2k", 41)]));
    expect(extra.lines).toEqual([]);
  });

  it("keeps the turned page's index and transform, so balloons land on the right sheet", () => {
    const t: OcrPage = { ...turned([vertical]), page: 2 };
    const extra = turnedLines({ ...SHEET, page: 2 }, t);
    expect(extra.page).toBe(2);
    expect(extra.toPdf).toBe(turnedPdf);
  });
});

describe("ocrScale", () => {
  it("renders a letter sheet at 300 pixels an inch", () => {
    expect(ocrScale(612, 792)).toBeCloseTo(300 / 72);
  });
  it("renders a D-size sheet smaller, inside a 16 million pixel canvas", () => {
    const s = ocrScale(34 * 72, 22 * 72);
    expect(34 * 72 * s * 22 * 72 * s).toBeLessThanOrEqual(16_000_000 + 1);
    expect(s).toBeLessThan(300 / 72);
  });
});

// The real engine on a real scan: test/fixtures/pdf/bracket-drawing-scan.pdf is the bracket drawing
// (bracket-drawing-chrome.pdf) printed to a 200 dpi greyscale picture, turned 0.4°, with noise, blur
// and JPEG compression, as an office copier scans it; no text layer. Tesseract (the same engine
// and model the browser runs, here in Node) reads its picture, and the rows follow.
describe("draftFromOcr on a real scan", () => {
  function scanJpeg(name = "bracket-drawing-scan.pdf"): Uint8Array {
    const pdf = readFileSync(
      fileURLToPath(new URL(`../../test/fixtures/pdf/${name}`, import.meta.url)),
    );
    const text = pdf.toString("latin1");
    const dict = text.indexOf("/DCTDecode");
    const start = text.indexOf("stream\n", dict) + "stream\n".length;
    return pdf.subarray(start, text.indexOf("endstream", start));
  }

  it("drafts the drawing's rows, with the ± and Ø misreads put right and marked unsure", async () => {
    const { createWorker, OEM, PSM } = await import("tesseract.js");
    const lang = fileURLToPath(
      new URL("../../node_modules/@tesseract.js-data/eng/4.0.0_best_int", import.meta.url),
    );
    const w = await createWorker("eng", OEM.LSTM_ONLY, {
      langPath: lang,
      gzip: true,
      // No copy of the model written into the working directory.
      cacheMethod: "none",
    });
    try {
      await w.setParameters({
        tessedit_pageseg_mode: PSM.SPARSE_TEXT,
        preserve_interword_spaces: "1",
        user_defined_dpi: "200",
      });
      const r = await w.recognize(Buffer.from(scanJpeg()), {}, { blocks: true, text: false });
      const lines: OcrLine[] = [];
      for (const b of r.data.blocks ?? [])
        for (const p of b.paragraphs)
          for (const l of p.lines)
            lines.push({
              words: l.words.map((x) => ({ text: x.text, ...x.bbox, confidence: x.confidence })),
            });
      // The picture fills a 797.04 x 618.48 point page at 200 dpi.
      const px = 72 / 200;
      const d = draftFromOcr([{ page: 0, lines, toPdf: (x, y) => [x * px, 618.48 - y * px] }]);
      const reqs = d.rows.map((r) => r.row.requirement);
      expect(reqs).toEqual(
        expect.arrayContaining([
          "Note 1: BREAK SHARP EDGES .010 MAX",
          "Note 2: DEBURR ALL HOLES",
          "4.000 ±.005",
          "1/4-20 UNC-2B",
          "MATERIAL: 6061-T6 ALUMINUM",
          "FINISH: CLEAR ANODIZE",
        ]),
      );
      // The frame's datums, read run on to the tolerance ("@.010AB"), are split back on.
      const frame = d.rows.find((r) => r.kind === "gdt");
      expect(frame?.row.requirement).toBe("POSITION Ø.010 A B C");
      expect(frame?.row).toMatchObject({ lower: 0, upper: 0.01 });
      expect(frame?.unsure).toBe(true);
      const dia = d.rows.filter((r) => r.row.requirement.includes("Ø.201"));
      expect(dia).toHaveLength(4);
      expect(dia[0]?.row).toMatchObject({ lower: 0.201, upper: 0.204, unit: "in" });
      expect(dia.every((r) => r.unsure)).toBe(true);
      const len = d.rows.find((r) => r.row.requirement === "4.000 ±.005");
      expect(len?.row).toMatchObject({ lower: 3.995, upper: 4.005 });
      expect(len?.unsure).toBe(true);
      // Every row is spotted on the sheet.
      for (const row of d.rows) {
        expect(row.at?.page).toBe(0);
        expect(row.at?.x).toBeGreaterThan(0);
        expect(row.at?.x).toBeLessThan(797);
        expect(row.at?.y).toBeGreaterThan(0);
        expect(row.at?.y).toBeLessThan(619);
      }
      expect(d.fixed.length).toBeGreaterThanOrEqual(3);
      // The upright read has no vertical dimension: the turned read below adds it.
      expect(reqs.some((q) => q.startsWith("2.200"))).toBe(false);
    } finally {
      await w.terminate();
    }
  }, 60_000);

  it("reads the vertical 2.200 ±.005 from a second read turned a quarter, and nothing twice", async () => {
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
      await w.setParameters({
        tessedit_pageseg_mode: PSM.SPARSE_TEXT,
        preserve_interword_spaces: "1",
        user_defined_dpi: "200",
      });
      const read = async (rotateRadians?: number) => {
        const opts = rotateRadians === undefined ? {} : { rotateRadians };
        const r = await w.recognize(Buffer.from(scanJpeg()), opts, { blocks: true, text: false });
        const lines: OcrLine[] = [];
        for (const b of r.data.blocks ?? [])
          for (const p of b.paragraphs)
            for (const l of p.lines)
              lines.push({
                words: l.words.map((x) => ({ text: x.text, ...x.bbox, confidence: x.confidence })),
              });
        return lines;
      };
      // The picture is 2214 x 1718 pixels at 200 dpi on a 797.04 x 618.48 point page.
      const px = 72 / 200;
      const pdf = (x: number, y: number): [number, number] => [x * px, 618.48 - y * px];
      const upright: OcrPage = { page: 0, lines: await read(), toPdf: pdf };
      // Tesseract turns the picture a quarter clockwise about its centre (1107, 859) on a canvas
      // of the same size (the browser turns the whole sheet with pdf.js instead): a turned pixel
      // (x, y) was at (1107 + (y - 859), 859 - (x - 1107)).
      const back = (x: number, y: number) => pdf(1107 + (y - 859), 859 - (x - 1107));
      const turnedRead: OcrPage = { page: 0, lines: await read(Math.PI / 2), toPdf: back };
      const extra = turnedLines(upright, turnedRead);
      // Of the turned read's ~25 lines (the upright text, now running up, read as noise), one is kept.
      expect(turnedRead.lines.length).toBeGreaterThan(10);
      expect(extra.lines).toHaveLength(1);
      const both = draftFromOcr([upright, extra]);
      const alone = draftFromOcr([upright]);
      expect(both.rows).toHaveLength(alone.rows.length + 1);
      const row = both.rows.find((r) => r.row.requirement.startsWith("2.200"));
      expect(row?.row).toMatchObject({ requirement: "2.200 ±.005", lower: 2.195, upper: 2.205 });
      // "+.005" read for "±.005", put right and marked unsure.
      expect(row?.unsure).toBe(true);
      // Spotted at the text's foot: the Chromium original prints it at x 526 to 535, y 368 to 411
      // (PDF, y up); the scan is shifted a few points by its 0.4° turn and margins.
      expect(row?.at?.x).toBeGreaterThan(515);
      expect(row?.at?.x).toBeLessThan(545);
      expect(row?.at?.y).toBeGreaterThan(355);
      expect(row?.at?.y).toBeLessThan(385);
    } finally {
      await w.terminate();
    }
  }, 60_000);

  // The three reads readScan makes of a sheet (client/lib/ocr.ts): upright, a quarter clockwise
  // for text running up, a quarter anticlockwise for text running down, each turned read filtered
  // by `turnedLines` against the reads before it.
  async function threeReads(name: string) {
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
      await w.setParameters({
        tessedit_pageseg_mode: PSM.SPARSE_TEXT,
        preserve_interword_spaces: "1",
        user_defined_dpi: "200",
      });
      const jpeg = Buffer.from(scanJpeg(name));
      const read = async (rotateRadians?: number) => {
        const opts = rotateRadians === undefined ? {} : { rotateRadians };
        const r = await w.recognize(jpeg, opts, { blocks: true, text: false });
        const lines: OcrLine[] = [];
        for (const b of r.data.blocks ?? [])
          for (const p of b.paragraphs)
            for (const l of p.lines)
              lines.push({
                words: l.words.map((x) => ({ text: x.text, ...x.bbox, confidence: x.confidence })),
              });
        return lines;
      };
      const px = 72 / 200;
      const pdf = (x: number, y: number): [number, number] => [x * px, 618.48 - y * px];
      const upright: OcrPage = { page: 0, lines: await read(), toPdf: pdf };
      // Clockwise, a turned pixel (x, y) was at (1107 + (y - 859), 859 - (x - 1107)), as above;
      // anticlockwise, at (1107 - (y - 859), 859 + (x - 1107)).
      const cw = (x: number, y: number) => pdf(1107 + (y - 859), 859 - (x - 1107));
      const acw = (x: number, y: number) => pdf(1107 - (y - 859), 859 + (x - 1107));
      const up = turnedLines(upright, { page: 0, lines: await read(Math.PI / 2), toPdf: cw });
      const downRead: OcrPage = { page: 0, lines: await read(-Math.PI / 2), toPdf: acw };
      const down = turnedLines([upright, up], downRead);
      return { upright, up, down, downRead };
    } finally {
      await w.terminate();
    }
  }

  it("reads text running down the sheet from a third read turned the other way", async () => {
    // bracket-drawing-scan-down.pdf is the same scan with the vertical "2.200 ±.005" turned half a
    // turn where it stands, so it runs down the sheet (test/fixtures/pdf/README.md).
    const { upright, up, down, downRead } = await threeReads("bracket-drawing-scan-down.pdf");
    // The anticlockwise read's ~25 lines are mostly the upright text read as noise; one is kept,
    // and the clockwise read (which sees it upside down) keeps nothing.
    expect(downRead.lines.length).toBeGreaterThan(10);
    expect(up.lines).toEqual([]);
    expect(down.lines).toHaveLength(1);
    const all = draftFromOcr([upright, up, down]);
    expect(all.rows).toHaveLength(draftFromOcr([upright]).rows.length + 1);
    const row = all.rows.find((r) => r.row.requirement.startsWith("2.200"));
    expect(row?.row).toMatchObject({ requirement: "2.200 ±.005", lower: 2.195, upper: 2.205 });
    // Spotted at where the text starts, now its top: the original's text spans y 368 to 411
    // (PDF, y up) at x 526 to 535, shifted a few points on the scan.
    expect(row?.at?.x).toBeGreaterThan(515);
    expect(row?.at?.x).toBeLessThan(545);
    expect(row?.at?.y).toBeGreaterThan(395);
    expect(row?.at?.y).toBeLessThan(425);
  }, 90_000);

  it("adds nothing from the third read on a sheet whose text runs up, so nothing is drafted twice", async () => {
    const { upright, up, down } = await threeReads("bracket-drawing-scan.pdf");
    expect(up.lines).toHaveLength(1);
    expect(down.lines).toEqual([]);
    const all = draftFromOcr([upright, up, down]);
    expect(all.rows.filter((r) => r.row.requirement.startsWith("2.200"))).toHaveLength(1);
  }, 90_000);
});
