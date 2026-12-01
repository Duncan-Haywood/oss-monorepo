import { describe, expect, it } from "vitest";
import { drawingSizesForPart, drawingSizesFromText } from "./drawing-sizes";
import { readTolerances, toleranceNote } from "./tolerance";

// A metric drawing's text as a PDF text layer gives it: the border's zone numbers, dimensions on
// lines of their own, toleranced ones beside them, a thread, notes and the title block.
const DRAWING = [
  "1 2 3 4 5 6",
  "Ø12",
  "80",
  "25 ±0,1   40",
  "Ø6 THRU",
  "M6x1.0-6H",
  "R5",
  "(120)",
  "4X 10",
  "30°",
  "1.5",
  "2",
  "NOTES:",
  "1. BREAK ALL SHARP EDGES 0.5 MAX",
  "2. DEBURR",
  "UNLESS OTHERWISE SPECIFIED: ISO 2768-m",
  "MATERIAL: 6061-T6",
  "DWG NO 4410-22 REV B SCALE 1:2 SHEET 1 OF 1",
  "DATE 2026-11-30",
  "2026",
  "DIMENSIONS IN MM",
].join("\n");

describe("drawingSizesFromText", () => {
  it("reads the untoleranced dimensions on dimension-only lines, smallest first", () => {
    expect(drawingSizesFromText(DRAWING).map((s) => s.label)).toEqual([
      "1.5 mm dimension (text line 11)",
      "Ø6 mm dimension (text line 5)",
      "Ø12 mm dimension (text line 2)",
      "40 mm dimension (text line 4)",
      "80 mm dimension (text line 3)",
    ]);
  });

  it("leaves out toleranced dimensions, threads, radii, references, repeats, angles and words", () => {
    const mm = drawingSizesFromText(DRAWING).map((s) => s.mm);
    // 25 carries its own ±0,1; M6 is a thread; R5 is ISO 2768-1 table 2; (120) is a reference;
    // 4X 10 and 30° are not plain linear dimensions; the zone row, the "2" and the year are not sizes.
    for (const n of [25, 5, 120, 10, 30, 1, 2, 3, 4, 2026, 4410, 22, 0.5])
      expect(mm).not.toContain(n);
  });

  it("reads nothing on an inch drawing or with no text", () => {
    expect(drawingSizesFromText("1.250\n.500\nDIMENSIONS IN INCHES\n.XXX ±.005")).toEqual([]);
    expect(drawingSizesFromText(null)).toEqual([]);
    expect(drawingSizesFromText("   ")).toEqual([]);
  });

  it("counts each size once and keeps a comma decimal", () => {
    const sizes = drawingSizesFromText("DIMENSIONS IN MM\n12,5\n12.5 mm\n50; 50");
    expect(sizes.map((s) => [s.label, s.mm])).toEqual([
      ["12.5 mm dimension (text line 2)", 12.5],
      ["50 mm dimension (text line 4)", 50],
    ]);
  });
});

describe("ISO 2768 at the drawing's own dimensions", () => {
  const partSizes = drawingSizesFromText(DRAWING);

  it("reads the title block's class at each dimension, values by hand from ISO 2768-1 table 1", () => {
    // m: 1.5 mm (0.5-3) ±0.1; 6 and 12 (3-6, 6-30) ±0.1 and ±0.2; 40 and 80 (30-120) ±0.3.
    const r = readTolerances("ISO 2768-m", { partSizes }).tightest;
    expect(r).toMatchObject({
      kind: "general",
      sizeAssumed: false,
      sizeMm: 1.5,
      partSize: {
        from: "drawing",
        label: "1.5 mm dimension (text line 11)",
        loosest: { label: "80 mm dimension (text line 3)", plusMinusMm: 0.3 },
      },
    });
    expect(toleranceNote("ISO 2768-m", { partSizes })?.detail).toBe(
      "ISO 2768-m, a 0.0079 in (0.20 mm) zone, at the drawing's 1.5 mm dimension (text line 11) (0.5-3 mm, ISO 2768-1); ±0.3 mm at its 80 mm dimension (text line 3).",
    );
  });

  it("keeps a size written with the class over the drawing's dimensions", () => {
    const r = readTolerances("Ø200 ISO 2768-f", { partSizes }).tightest;
    expect(r).toMatchObject({ sizeMm: 200, sizeAssumed: false });
    expect(r?.partSize).toBeUndefined();
  });
});

describe("drawingSizesForPart", () => {
  const brk = {
    fileName: "BRK-1001 rev B.pdf",
    drawingSizes: [{ label: "a", mm: 10, from: "drawing" as const }],
  };
  const step = { fileName: "part.step", drawingSizes: [] };
  const files = [
    brk,
    {
      fileName: "PLT-7 rev A.pdf",
      drawingSizes: [{ label: "b", mm: 20, from: "drawing" as const }],
    },
    step,
  ];

  it("takes the drawing named for the part, or the only one on a one-part RFQ", () => {
    expect(drawingSizesForPart("plt-7", files, 2).map((s) => s.mm)).toEqual([20]);
    expect(drawingSizesForPart(null, files, 2)).toEqual([]);
    expect(drawingSizesForPart(null, [brk, step], 1).map((s) => s.mm)).toEqual([10]);
    expect(drawingSizesForPart("X-9", [brk, step], 2)).toEqual([]);
  });
});
