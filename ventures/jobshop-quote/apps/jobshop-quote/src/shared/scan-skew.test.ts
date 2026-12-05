import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { draftFromOcr, type OcrLine, type OcrPage, turnedLines } from "./fai-ocr";
import { pgm, SKEW_MIN_DEG, skewAngle, straighten, straightenMap } from "./scan-skew";
import type { GreyImage } from "./zone-labels";

/** A white W x H picture with dark rows of "text" (dashes) and a frame, turned `deg` clockwise. */
function sheet(deg: number, W = 1200, H = 900): GreyImage {
  const data = new Uint8Array(W * H).fill(255);
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  // Ink in the straight sheet: a frame 40 px in, and rows of dashes every 60 px.
  const inkAt = (x: number, y: number) => {
    if (x < 40 || y < 40 || x > W - 40 || y > H - 40) return false;
    if (x < 43 || y < 43 || x > W - 43 || y > H - 43) return true;
    return y % 60 < 8 && x > 100 && x < W - 100 && x % 50 < 35;
  };
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      // The pixel of the straight sheet that lands here when it is turned clockwise by deg.
      const u = x - W / 2;
      const v = y - H / 2;
      if (inkAt(W / 2 + u * c + v * s, H / 2 - u * s + v * c)) data[y * W + x] = 0;
    }
  return { data, width: W, height: H };
}

describe("skewAngle", () => {
  it("measures a sheet turned either way to within a twentieth of a degree", () => {
    for (const deg of [0, 0.4, -1.2, 2.5, -4, 6.5]) {
      expect(Math.abs(skewAngle(sheet(deg)) - deg)).toBeLessThanOrEqual(0.05);
    }
  });

  it("claims no skew on a blank sheet", () => {
    const blank = { data: new Uint8Array(400 * 300).fill(255), width: 400, height: 300 };
    expect(skewAngle(blank)).toBe(0);
  });
});

describe("straighten", () => {
  it("turns the sheet back, keeping its corners on a larger picture", () => {
    const st = straighten(sheet(-4), -4);
    expect(st.img.width).toBeGreaterThan(1200);
    expect(st.img.height).toBeGreaterThan(900);
    expect(Math.abs(skewAngle(st.img))).toBeLessThanOrEqual(0.05);
    // The middle of the straightened picture is the middle of the scan.
    const [x, y] = st.back(st.img.width / 2, st.img.height / 2);
    expect(x).toBeCloseTo(600, 6);
    expect(y).toBeCloseTo(450, 6);
  });

  it("maps a straightened row back onto the scan's sloping row", () => {
    // Turned 3° clockwise, a row running right also runs down: tan 3° per pixel.
    const m = straightenMap(3, 1000, 800);
    const [x0, y0] = m.back(m.width / 2 - 300, m.height / 2);
    const [x1, y1] = m.back(m.width / 2 + 300, m.height / 2);
    expect((y1 - y0) / (x1 - x0)).toBeCloseTo(Math.tan((3 * Math.PI) / 180), 9);
    expect(straightenMap(0, 1000, 800)).toMatchObject({ width: 1000, height: 800 });
  });

  it("writes a picture the engine can open as a PGM", () => {
    const f = pgm({ data: new Uint8Array([0, 128, 255, 7]), width: 2, height: 2 });
    expect(new TextDecoder().decode(f.subarray(0, 11))).toBe("P5\n2 2\n255\n");
    expect([...f.subarray(11)]).toEqual([0, 128, 255, 7]);
  });
});

// The real engine on a scan fed in crooked: test/fixtures/pdf/bracket-drawing-scan-skew.pdf is the
// bracket drawing printed to a 200 dpi picture turned 4° anticlockwise, with the same noise, blur
// and JPEG compression as bracket-drawing-scan.pdf (turned 0.4°; test/fixtures/pdf/README.md).
describe("a crooked scan, straightened before it is read", () => {
  function scanJpeg(name: string): Uint8Array {
    const pdf = readFileSync(
      fileURLToPath(new URL(`../../test/fixtures/pdf/${name}`, import.meta.url)),
    );
    const text = pdf.toString("latin1");
    const dict = text.indexOf("/DCTDecode");
    const start = text.indexOf("stream\n", dict) + "stream\n".length;
    return pdf.subarray(start, text.indexOf("endstream", start));
  }

  async function decodeGrey(jpeg: Uint8Array): Promise<GreyImage> {
    const decoders = "pdfjs-dist/image_decoders/pdf.image_decoders.mjs";
    const { JpegImage } = (await import(decoders)) as {
      JpegImage: new () => {
        parse(data: Uint8Array): void;
        getData(o: { width: number; height: number; forceRGB: boolean }): Uint8Array;
        width: number;
        height: number;
      };
    };
    const j = new JpegImage();
    j.parse(jpeg);
    return {
      data: j.getData({ width: j.width, height: j.height, forceRGB: false }),
      width: j.width,
      height: j.height,
    };
  }

  // The picture fills a 797.04 x 618.48 point page at 200 dpi.
  const px = 72 / 200;
  const pdf = (x: number, y: number): [number, number] => [x * px, 618.48 - y * px];
  /** A page point turned `deg` clockwise (as seen) about the page's middle; PDF y runs up. */
  const turnPt = (x: number, y: number, deg: number): [number, number] => {
    const a = (deg * Math.PI) / 180;
    const dx = x - 797.04 / 2;
    const dy = y - 618.48 / 2;
    return [
      797.04 / 2 + dx * Math.cos(a) + dy * Math.sin(a),
      618.48 / 2 - dx * Math.sin(a) + dy * Math.cos(a),
    ];
  };

  it("measures the turn, drafts every row, and spots each on its callout as scanned", async () => {
    const skewed = await decodeGrey(scanJpeg("bracket-drawing-scan-skew.pdf"));
    const straight = await decodeGrey(scanJpeg("bracket-drawing-scan.pdf"));
    const deg = skewAngle(skewed);
    expect(deg).toBeGreaterThan(-4.1);
    expect(deg).toBeLessThan(-3.9);
    // The fixtures' ordinary scan is turned 0.4°: under the threshold, read as it is.
    const small = skewAngle(straight);
    expect(small).toBeGreaterThan(0.3);
    expect(small).toBeLessThan(0.5);
    expect(Math.abs(small)).toBeLessThan(SKEW_MIN_DEG);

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
      const read = async (picture: Uint8Array, rotateRadians?: number) => {
        const opts = rotateRadians === undefined ? {} : { rotateRadians };
        const r = await w.recognize(Buffer.from(picture), opts, { blocks: true, text: false });
        const lines: OcrLine[] = [];
        for (const b of r.data.blocks ?? [])
          for (const p of b.paragraphs)
            for (const l of p.lines)
              lines.push({
                words: l.words.map((x) => ({ text: x.text, ...x.bbox, confidence: x.confidence })),
              });
        return lines;
      };

      const asScanned = draftFromOcr([
        { page: 0, lines: await read(scanJpeg("bracket-drawing-scan-skew.pdf")), toPdf: pdf },
      ]);
      const st = straighten(skewed, deg);
      const toPdf = (x: number, y: number) => pdf(...st.back(x, y));
      const upright: OcrPage = { page: 0, lines: await read(pgm(st.img)), toPdf };
      const fixed = draftFromOcr([upright]);
      const reference = draftFromOcr([
        { page: 0, lines: await read(scanJpeg("bracket-drawing-scan.pdf")), toPdf: pdf },
      ]);

      const reqs = fixed.rows.map((r) => r.row.requirement);
      expect(reqs).toEqual(
        expect.arrayContaining([
          "Note 1: BREAK SHARP EDGES .010 MAX",
          "Note 2: DEBURR ALL HOLES",
          "4.000 ±.005",
          "1/4-20 UNC-2B",
          "Ra 63",
          "MATERIAL: 6061-T6 ALUMINUM",
          "FINISH: CLEAR ANODIZE",
        ]),
      );
      expect(reqs.filter((q) => q.includes("Ø.201 +.003/-.000"))).toHaveLength(4);
      // The frame and its datums come back; its Ø is read as a 2 here ("POSITION 2.010 A B C"),
      // a misread no rule can put right (2.010 is a number a drawing can write), so it is left for
      // the inspector, as on the straight scan's other misreads.
      expect(reqs.some((q) => /^POSITION [Ø2]\.010 A B C$/.test(q))).toBe(true);
      // Read as scanned, the crooked sheet loses rows (12 straightened, 10 not, on this fixture).
      expect(asScanned.rows.length).toBeLessThan(fixed.rows.length);
      expect(fixed.rows.length).toBe(reference.rows.length);

      // Each row is spotted where its callout is on the crooked scan: where the same row sits on
      // the 0.4° scan, turned the 4.4° between the two.
      for (const row of fixed.rows) {
        const key = (q: string) => q.replace(/^POSITION 2\./, "POSITION Ø.");
        const ref = reference.rows.find((r) => key(r.row.requirement) === key(row.row.requirement));
        expect(ref?.at, row.row.requirement).toBeTruthy();
        const [ex, ey] = turnPt(ref?.at?.x ?? 0, ref?.at?.y ?? 0, deg - small);
        expect(Math.abs((row.at?.x ?? 0) - ex), row.row.requirement).toBeLessThan(5);
        expect(Math.abs((row.at?.y ?? 0) - ey), row.row.requirement).toBeLessThan(5);
      }

      // The quarter-turn read is straightened by the same angle and finds the vertical dimension.
      // Tesseract turns the straightened picture a quarter clockwise about its middle on a canvas
      // of the same size: a turned pixel (x, y) was at (cx + (y - cy), cy - (x - cx)).
      const cx = st.img.width / 2;
      const cy = st.img.height / 2;
      const cw = (x: number, y: number) => toPdf(cx + (y - cy), cy - (x - cx));
      const up = turnedLines(upright, {
        page: 0,
        lines: await read(pgm(st.img), Math.PI / 2),
        toPdf: cw,
      });
      const both = draftFromOcr([upright, up]);
      const dim = both.rows.find((r) => r.row.requirement.startsWith("2.200"));
      expect(dim?.row).toMatchObject({ lower: 2.195, upper: 2.205 });
      // Its foot on the 0.4° scan is at about (530, 370) (fai-ocr.test.ts), turned 4.4° here.
      const [fx, fy] = turnPt(530, 370, deg - small);
      expect(Math.abs((dim?.at?.x ?? 0) - fx)).toBeLessThan(15);
      expect(Math.abs((dim?.at?.y ?? 0) - fy)).toBeLessThan(15);
    } finally {
      await w.terminate();
    }
  }, 120_000);
});
