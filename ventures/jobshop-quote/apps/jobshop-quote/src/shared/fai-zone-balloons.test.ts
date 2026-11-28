// Balloons from a typed zone: a first article row whose text is not in the drawing's text layer is
// ballooned in the zone the inspector typed as its Reference Location, on the real Chromium-printed
// two-sheet zoned drawing (test/fixtures/pdf/zoned-drawing-chrome.pdf) and on a hand-made layout.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseZone, zoneCell, zoneGrid } from "./drawing-zones";
import { balloonPdf, placeBalloons, placeInZone } from "./fai-balloons";
import { type CharacteristicDraft, draftCharacteristics } from "./fai-characteristics";
import { extractPdfText, type PdfLayout, readPdfLayout, type TextRun } from "./pdf-text";

const fixture = (name: string) =>
  new Uint8Array(readFileSync(new URL(`../../test/fixtures/pdf/${name}`, import.meta.url)));

describe("parseZone", () => {
  it("reads the ways a zone is typed", () => {
    expect(parseZone("C4")).toEqual({ sheet: null, letter: "C", number: "4" });
    expect(parseZone(" c-4 ")).toEqual({ sheet: null, letter: "C", number: "4" });
    expect(parseZone("4C")).toEqual({ sheet: null, letter: "C", number: "4" });
    expect(parseZone("SH2 C4")).toEqual({ sheet: 2, letter: "C", number: "4" });
    expect(parseZone("Sheet 2, C04")).toEqual({ sheet: 2, letter: "C", number: "4" });
    expect(parseZone("sht 1/b-12")).toEqual({ sheet: 1, letter: "B", number: "12" });
  });
  it("leaves anything else as the inspector's text", () => {
    for (const s of ["", "view A", "title block", "B3-B4", "C0", "CC4", "SECTION A-A", "C123"])
      expect(parseZone(s)).toBeNull();
  });
});

describe("zoneCell", () => {
  it("spans halfway to each neighbouring label, half a spacing past the end labels", () => {
    const grid = {
      rows: { labels: ["A", "B", "C"], centres: [100, 200, 300] },
      cols: { labels: ["3", "2", "1"], centres: [50, 150, 250] },
    };
    expect(zoneCell(grid, "B", "2")).toEqual([100, 150, 200, 250]);
    expect(zoneCell(grid, "A", "3")).toEqual([0, 50, 100, 150]);
    expect(zoneCell(grid, "C", "1")).toEqual([200, 250, 300, 350]);
    expect(zoneCell(grid, "D", "1")).toBeNull();
    expect(zoneCell(grid, "A", "4")).toBeNull();
  });
});

describe("balloons from a typed zone on a zoned drawing", () => {
  const setup = async () => {
    const pdf = fixture("zoned-drawing-chrome.pdf");
    const layout = (await readPdfLayout(pdf)) as PdfLayout;
    const draft = draftCharacteristics((await extractPdfText(pdf)) ?? "");
    const next = String(
      Math.max(...draft.characteristics.map((c) => Number(c.no.split(".")[0]))) + 1,
    );
    return { pdf, layout, draft, next, plain: placeBalloons(layout, draft) };
  };

  it("puts an added row not on the drawing in its typed zone, inside the zone, clear of text and balloons", async () => {
    const { layout, draft, next, plain } = await setup();
    const res = placeBalloons(layout, draft, {
      added: [{ no: next, requirement: "BREAK SHARP EDGES .01 MAX" }],
      locations: { [next]: "SH1 C5" },
    });
    expect(res.unplaced).toEqual([]);
    expect(res.byZone).toEqual([next]);
    const b = res.placements.find((p) => p.label === next);
    expect(b?.byZone).toBe(true);
    expect(b?.page).toBe(0);
    // Its zone, read back from the border at the balloon's centre, is the one typed.
    expect(b?.zone).toBe("SH1 C5");
    const grid = zoneGrid(layout, 0);
    const cell = grid && zoneCell(grid, "C", "5");
    if (!b || !cell) throw new Error("no balloon or no cell");
    expect(b.x - b.r).toBeGreaterThanOrEqual(cell[0]);
    expect(b.x + b.r).toBeLessThanOrEqual(cell[2]);
    expect(b.y - b.r).toBeGreaterThanOrEqual(cell[1]);
    expect(b.y + b.r).toBeLessThanOrEqual(cell[3]);
    // Not on another balloon; the drafted balloons did not move.
    for (const o of res.placements)
      if (o !== b) expect(Math.hypot(o.x - b.x, o.y - b.y)).toBeGreaterThanOrEqual(o.r + b.r);
    expect(res.placements.filter((p) => p !== b)).toEqual(plain.placements);
  });

  it("keeps clear of a callout in the zone (the 1/4-20 tap note sits in SH1 C4)", async () => {
    const { layout, draft, next } = await setup();
    const res = placeBalloons(layout, draft, {
      added: [{ no: next, requirement: "CHAMFER .03 X 45" }],
      locations: { [next]: "SH1 C4" },
    });
    const b = res.placements.find((p) => p.label === next);
    if (!b) throw new Error("not placed");
    const tap = layout.runs.filter((r) => r.page === 0 && /1\/4-20/.test(r.text));
    expect(tap.length).toBeGreaterThan(0);
    for (const r of tap) {
      const inX = b.x + b.r > Math.min(r.x0, r.x1) && b.x - b.r < Math.max(r.x0, r.x1);
      const inY = b.y + b.r > r.y0 && b.y - b.r < r.y0 + r.size;
      expect(inX && inY).toBe(false);
    }
  });

  it("needs the sheet on a two-sheet file, a zone on the grid, and a location that is a zone", async () => {
    const { layout, draft, next, plain } = await setup();
    for (const loc of ["C5", "SH3 C5", "SH1 F9", "SH1 Z1", "view A", ""]) {
      const res = placeBalloons(layout, draft, {
        added: [{ no: next, requirement: "BREAK SHARP EDGES" }],
        locations: { [next]: loc },
      });
      expect(res.unplaced, loc).toEqual([next]);
      expect(res.byZone).toEqual([]);
      expect(res.placements).toEqual(plain.placements);
    }
    // Sheet 2 is ISO-zoned (letters A-F from the top): its own zones work.
    const res = placeBalloons(layout, draft, {
      added: [{ no: next, requirement: "BREAK SHARP EDGES" }],
      locations: { [next]: "SH2 F1" },
    });
    expect(res.placements.find((p) => p.label === next)?.zone).toBe("SH2 F1");
  });

  it("prefers the text: a row found on the drawing is ballooned at its text whatever zone is typed", async () => {
    const { layout, draft, next, plain } = await setup();
    const row = draft.characteristics.find((c) => c.requirement.startsWith("1/4-20"));
    if (!row) throw new Error("no tap row");
    const res = placeBalloons(layout, draft, { locations: { [row.no]: "SH2 A1" } });
    expect(res.placements).toEqual(plain.placements);
    expect(res.byZone).toEqual([]);
    expect(res.placements.some((p) => p.label === next)).toBe(false);
  });

  it("draws the zone balloon in the PDF and staggers two balloons typed into one zone", async () => {
    const { pdf, draft, next } = await setup();
    const after = String(Number(next) + 1);
    const res = await balloonPdf(pdf, draft, {
      added: [
        { no: next, requirement: "BREAK SHARP EDGES" },
        { no: after, requirement: "DEBURR ALL" },
      ],
      locations: { [next]: "SH2 B6", [after]: "sheet 2 b-6" },
    });
    expect(res?.byZone).toEqual([next, after]);
    const a = res?.placements.find((p) => p.label === next);
    const b = res?.placements.find((p) => p.label === after);
    if (!a || !b || !res) throw new Error("not placed");
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(a.r + b.r);
    expect(res.pdf.length).toBeGreaterThan(pdf.length);
  });
});

describe("a drafted row whose text is not found", () => {
  // A hand-made sheet: a zone border (letters A-C up the left, numbers 1-4 along the bottom) and
  // no text for the drafted dimension, as when a CAD export draws the dimension as lines.
  const run = (text: string, x: number, y: number, size = 10): TextRun => ({
    page: 0,
    line: Math.round(y * 10 + x),
    text,
    x0: x,
    y0: y,
    x1: x + size * 0.6 * text.length,
    y1: y,
    size,
    upX: 0,
    upY: 1,
  });
  const layout: PdfLayout = {
    objects: new Map(),
    pages: [{ num: 1, mediaBox: [0, 0, 800, 600], rotate: 0 }],
    runs: [
      run("A", 10, 100),
      run("B", 10, 300),
      run("C", 10, 500),
      run("1", 100, 10),
      run("2", 300, 10),
      run("3", 500, 10),
      run("4", 700, 10),
    ],
  };
  const draft: CharacteristicDraft = {
    characteristics: [
      {
        no: "1",
        requirement: "2.500 ±.010",
        kind: "dimension",
        lower: 2.49,
        upper: 2.51,
        unit: "in",
        line: 1,
      } as unknown as CharacteristicDraft["characteristics"][number],
    ],
    general: [],
    truncated: false,
  } as unknown as CharacteristicDraft;

  it("is ballooned in the zone the inspector typed for it, and unplaced without one", () => {
    expect(placeBalloons(layout, draft).unplaced).toEqual(["1"]);
    const res = placeBalloons(layout, draft, { locations: { "1": "B3" } });
    expect(res.byZone).toEqual(["1"]);
    const b = res.placements[0];
    expect(b?.zone).toBe("B3");
    // An empty zone: the balloon sits at its middle (the labels' centres: "3" at x 503, "B" at y 305).
    const cell = zoneCell(
      zoneGrid(layout, 0) ?? {
        rows: { labels: [], centres: [] },
        cols: { labels: [], centres: [] },
      },
      "B",
      "3",
    );
    if (!b || !cell) throw new Error("not placed");
    expect(b.x).toBeCloseTo((cell[0] + cell[2]) / 2, 0);
    expect(b.y).toBeCloseTo((cell[1] + cell[3]) / 2, 0);
    expect(Math.abs(b.x - 503) < 1 && Math.abs(b.y - 305) < 1).toBe(true);
  });

  it("placeInZone refuses a location that is not a zone on the grid", () => {
    expect(placeInZone(layout, "1", "D1", [])).toBeNull();
    expect(placeInZone(layout, "1", "SH2 B3", [])).toBeNull();
    expect(placeInZone(layout, "1", "near the hole", [])).toBeNull();
    expect(placeInZone(layout, "1", "SH1 B3", [])?.page).toBe(0);
  });
});
