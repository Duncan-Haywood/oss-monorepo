// Zones from a border grid saved with the first article sheet: a PDF whose callouts are in its text
// layer but whose border letters and numbers are glyph outlines (a CAD export that outlines its
// border font) gives no grid from its text. The grid the browser reads from the border by OCR
// (client/lib/ocr.ts readBorders, checked in test/e2e/22-fai-outlined-border.spec.ts) is saved and
// fills the zones, the zone-placed balloons and Form 3; on a sheet whose text has a grid, the text
// wins. Fixture: test/fixtures/pdf/zoned-drawing-outlined-border.pdf (scripts/fixtures/).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type SavedGrids, sheetGrid, type ZoneGrid, zoneGrid, zoneReader } from "./drawing-zones";
import { placeBalloons, zonesByNo } from "./fai-balloons";
import { draftCharacteristics } from "./fai-characteristics";
import { faiSaveSchema } from "./fai-results-schema";
import { extractPdfText, type PdfLayout, readPdfLayout } from "./pdf-text";

const fixture = (name: string) =>
  new Uint8Array(readFileSync(new URL(`../../test/fixtures/pdf/${name}`, import.meta.url)));

// The border as drawn (scripts/fixtures/stroked-border-drawing.py): 792 x 612 points, inner frame
// 36 points in, numbers 8 to 1 left to right, letters A to D from the bottom up, labels midway
// between the frames. Page space, y up.
const zw = 720 / 8;
const zh = 540 / 4;
const GRID: ZoneGrid = {
  rows: { labels: ["A", "B", "C", "D"], centres: [0, 1, 2, 3].map((j) => 36 + (j + 0.5) * zh) },
  cols: {
    labels: ["8", "7", "6", "5", "4", "3", "2", "1"],
    centres: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => 36 + (i + 0.5) * zw),
  },
};

async function outlined() {
  const pdf = fixture("zoned-drawing-outlined-border.pdf");
  const layout = (await readPdfLayout(pdf)) as PdfLayout;
  const draft = draftCharacteristics((await extractPdfText(pdf)) ?? "");
  return { layout, draft };
}

describe("a border drawn as outlines on a PDF with a text layer", () => {
  it("has its callouts in the text and no zone grid from it", async () => {
    const { layout, draft } = await outlined();
    expect(layout.pages).toHaveLength(1);
    const reqs = draft.characteristics.map((c) => c.requirement);
    expect(reqs).toEqual(
      expect.arrayContaining(["4.000 ±.005", "1/4-20 UNC-2B", "Ø.201 +.003/-.000", "R.125 ±.010"]),
    );
    expect(zoneGrid(layout, 0)).toBeNull();
    expect(zonesByNo(draft, placeBalloons(layout, draft))).toEqual({});
  });

  it("takes its zones from a saved grid: each callout in the zone it is drawn in", async () => {
    const { layout, draft } = await outlined();
    const res = placeBalloons(layout, draft, { grids: { "0": GRID } });
    const zones = zonesByNo(draft, res);
    const zoneOf = (req: string) => {
      const c = draft.characteristics.find((x) => x.requirement === req);
      return c ? zones[c.no] : undefined;
    };
    expect(zoneOf("4.000 ±.005")).toBe("D7");
    expect(zoneOf("1/4-20 UNC-2B")).toBe("C4");
    expect(zoneOf("Ø.201 +.003/-.000")).toBe("B3");
    expect(zoneOf("R.125 ±.010")).toBe("C6");
  });

  it("balloons a row by its typed zone on the saved grid", async () => {
    const { layout, draft } = await outlined();
    const next = String(draft.characteristics.length + 1);
    const added = [{ no: next, requirement: "BREAK SHARP EDGES .01 MAX" }];
    const without = placeBalloons(layout, draft, { added, locations: { [next]: "A5" } });
    expect(without.unplaced).toContain(next);
    const res = placeBalloons(layout, draft, {
      added,
      locations: { [next]: "A5" },
      grids: { "0": GRID },
    });
    expect(res.byZone).toEqual([next]);
    const b = res.placements.find((p) => p.label === next);
    // Zone A5: x from 306 to 396, y from 36 to 171.
    expect(b?.x).toBeGreaterThan(306);
    expect(b?.x).toBeLessThan(396);
    expect(b?.y).toBeGreaterThan(36);
    expect(b?.y).toBeLessThan(171);
    expect(b?.zone).toBe("A5");
  });

  it("ignores a saved grid for a page the file does not have", async () => {
    const { layout } = await outlined();
    expect(sheetGrid(layout, 1, { "1": GRID })).toBeNull();
    expect(sheetGrid(layout, 0, { "1": GRID })).toBeNull();
    expect(sheetGrid(layout, 0, { "0": GRID })).toBe(GRID);
  });
});

describe("a sheet whose text has a grid", () => {
  it("keeps the text's grid over a saved one", async () => {
    const pdf = fixture("zoned-drawing-chrome.pdf");
    const layout = (await readPdfLayout(pdf)) as PdfLayout;
    const fromText = zoneGrid(layout, 0);
    expect(fromText).not.toBeNull();
    // A saved grid with its letters the other way up would move every zone if it were used.
    const flipped: SavedGrids = {
      "0": { rows: { ...GRID.rows, labels: ["D", "C", "B", "A"] }, cols: GRID.cols },
    };
    expect(sheetGrid(layout, 0, flipped)).toEqual(fromText);
    const a = zoneReader(layout);
    const b = zoneReader(layout, flipped);
    for (const [x, y] of [
      [100, 100],
      [400, 300],
      [700, 500],
    ] as const)
      expect(b(0, x, y)).toBe(a(0, x, y));
  });
});

describe("faiSaveSchema grids", () => {
  const base = { entries: {}, added: [] };
  it("takes a grid per sheet", () => {
    expect(faiSaveSchema.safeParse({ ...base, grids: { "0": GRID } }).success).toBe(true);
  });
  it("refuses a grid that is not a border's", () => {
    const bad = (grids: unknown) => faiSaveSchema.safeParse({ ...base, grids }).success;
    // Labels without positions, two-letter labels, too few labels, a sheet past the tenth.
    expect(bad({ "0": { ...GRID, rows: { labels: ["A", "B", "C"], centres: [1, 2] } } })).toBe(
      false,
    );
    expect(bad({ "0": { ...GRID, rows: { labels: ["AA", "B", "C"], centres: [1, 2, 3] } } })).toBe(
      false,
    );
    expect(bad({ "0": { ...GRID, cols: { labels: ["1", "2"], centres: [1, 2] } } })).toBe(false);
    expect(bad({ "10": GRID })).toBe(false);
    expect(bad({ "0": { ...GRID, extra: 1 } })).toBe(false);
    expect(
      bad({ "0": { ...GRID, cols: { labels: ["1", "2", "3"], centres: [1, 2, Number.NaN] } } }),
    ).toBe(false);
  });
});
