// Balloons from a click: the inspector clicks on the rendered drawing where a row's balloon goes
// (client/components/drawing-picker.tsx), and the balloon is drawn just clear of the spot with a
// leader line to it (so the white balloon never hides the feature), on the real
// Chromium-printed two-sheet zoned drawing (test/fixtures/pdf/zoned-drawing-chrome.pdf).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { balloonPdf, balloonStream, besideClick, placeBalloons, zonesByNo } from "./fai-balloons";
import { draftCharacteristics } from "./fai-characteristics";
import { faiEntrySchema } from "./fai-results-schema";
import { extractPdfText, type PdfLayout, readPdfLayout, type TextRun } from "./pdf-text";

const fixture = (name: string) =>
  new Uint8Array(readFileSync(new URL(`../../test/fixtures/pdf/${name}`, import.meta.url)));

const setup = async () => {
  const pdf = fixture("zoned-drawing-chrome.pdf");
  const layout = (await readPdfLayout(pdf)) as PdfLayout;
  const draft = draftCharacteristics((await extractPdfText(pdf)) ?? "");
  const next = String(
    Math.max(...draft.characteristics.map((c) => Number(c.no.split(".")[0]))) + 1,
  );
  return { pdf, layout, draft, next, plain: placeBalloons(layout, draft) };
};

describe("balloons where the inspector clicked", () => {
  it("puts an added row not in the text at the clicked spot, with that spot's zone", async () => {
    const { layout, draft, next, plain } = await setup();
    const res = placeBalloons(layout, draft, {
      added: [{ no: next, requirement: "PROFILE .005" }],
      points: { [next]: { page: 1, x: 300, y: 400 } },
    });
    expect(res.byClick).toEqual([next]);
    expect(res.unplaced).toEqual([]);
    const b = res.placements.find((p) => p.label === next);
    expect(b).toMatchObject({ page: 1, leader: { x: 300, y: 400 }, byClick: true });
    // Beside the spot, not on it: the white disc leaves the clicked feature uncovered.
    const off = Math.hypot((b?.x ?? 0) - 300, (b?.y ?? 0) - 400);
    expect(off).toBeGreaterThan(2 * (b?.r ?? 0));
    expect(off).toBeLessThanOrEqual(5 * (b?.r ?? 0) + 0.01);
    expect(b?.zone).toMatch(/^SH2 [A-Z]\d+$/);
    // The drafted balloons did not move.
    expect(res.placements.filter((p) => p !== b)).toEqual(plain.placements);
    // The clicked spot's zone is offered for the row's Reference Location.
    expect(zonesByNo(draft, res, [{ no: next }])[next]).toBe(b?.zone);
  });

  it("moves a drafted row's balloon to the click, and the rows after it keep their places", async () => {
    const { layout, draft, plain } = await setup();
    const first = plain.placements[0];
    if (!first) throw new Error("nothing placed");
    const row = draft.characteristics.find((c) => (c.no.split(".")[0] ?? c.no) === first.label);
    if (!row) throw new Error("no row");
    const res = placeBalloons(layout, draft, {
      points: { [row.no]: { page: first.page, x: first.x + 40, y: first.y - 30 } },
    });
    const moved = res.placements.find((p) => p.label === first.label);
    expect(moved).toMatchObject({ leader: { x: first.x + 40, y: first.y - 30 }, byClick: true });
    expect(res.byClick).toEqual([first.label]);
    for (const p of plain.placements.slice(1)) {
      const now = res.placements.find((q) => q.label === p.label);
      expect(now?.page).toBe(p.page);
      // Same text place; a balloon may only step aside if the moved one now sits on it.
      expect(Math.hypot((now?.x ?? 0) - p.x, (now?.y ?? 0) - p.y)).toBeLessThan(2 * p.r + 2);
    }
  });

  it("beats a typed zone, and a click off the page or on a missing sheet is ignored", async () => {
    const { layout, draft, next } = await setup();
    const after = String(Number(next) + 1);
    const res = placeBalloons(layout, draft, {
      added: [
        { no: next, requirement: "PROFILE .005" },
        { no: after, requirement: "FLATNESS .002" },
      ],
      locations: { [next]: "SH1 C5", [after]: "SH1 C5" },
      points: {
        [next]: { page: 0, x: 100, y: 100 },
        [after]: { page: 7, x: 100, y: 100 },
      },
    });
    expect(res.byClick).toEqual([next]);
    expect(res.byZone).toEqual([after]);
    const off = placeBalloons(layout, draft, {
      added: [{ no: next, requirement: "PROFILE .005" }],
      points: { [next]: { page: 0, x: -50, y: 100 } },
    });
    expect(off.byClick).toEqual([]);
    expect(off.unplaced).toEqual([next]);
  });

  it("balloons an added row too short to search for once it is clicked", async () => {
    const { layout, draft, next } = await setup();
    const res = placeBalloons(layout, draft, {
      added: [{ no: next, requirement: "A" }],
      points: { [next]: { page: 0, x: 200, y: 200 } },
    });
    expect(res.byClick).toEqual([next]);
  });

  it("draws the clicked balloon in the PDF, and the clicked file reads back with the balloon", async () => {
    const { pdf, draft, next } = await setup();
    const res = await balloonPdf(pdf, draft, {
      added: [{ no: next, requirement: "PROFILE .005" }],
      points: { [next]: { page: 0, x: 250, y: 300 } },
    });
    if (!res) throw new Error("not ballooned");
    expect(res.byClick).toEqual([next]);
    expect(res.pdf.length).toBeGreaterThan(pdf.length);
    expect(await readPdfLayout(res.pdf)).not.toBeNull();
  });
});

describe("the leader to the clicked spot", () => {
  const page = (rotate = 0, w = 792, h = 612) => ({ num: 3, mediaBox: [0, 0, w, h], rotate });
  const layoutOf = (runs: TextRun[], rotate = 0, w = 792, h = 612) =>
    ({ objects: new Map(), pages: [page(rotate, w, h)], runs }) as unknown as PdfLayout;
  const run = (x0: number, y0: number, x1: number): TextRun =>
    ({ page: 0, text: "XXXX", x0, y0, x1, y1: y0, upX: 0, upY: 1, size: 10 }) as TextRun;

  it("goes up and to the right of a clear spot, on the nearest ring", () => {
    const b = besideClick(layoutOf([]), "7", { page: 0, x: 400, y: 300 }, []);
    expect(b.leader).toEqual({ x: 400, y: 300 });
    expect(b.x).toBeGreaterThan(400);
    expect(b.y).toBeGreaterThan(300);
    expect(Math.hypot(b.x - 400, b.y - 300)).toBeCloseTo(2.4 * b.r, 1);
  });

  it("turns with the page, so up-right is up-right as the sheet is shown", () => {
    // /Rotate 90 shows user-space -x as up and +y as right.
    const b = besideClick(layoutOf([], 90), "7", { page: 0, x: 400, y: 300 }, []);
    expect(b.x).toBeLessThan(400);
    expect(b.y).toBeGreaterThan(300);
  });

  it("steps off text and off a balloon already there", () => {
    // Text above-right and above-left of the spot pushes the balloon below it.
    const runs = [run(360, 312, 460), run(360, 322, 460), run(360, 332, 460)];
    const b = besideClick(layoutOf(runs), "7", { page: 0, x: 400, y: 300 }, []);
    expect(b.y).toBeLessThan(300);
    const first = besideClick(layoutOf([]), "7", { page: 0, x: 400, y: 300 }, []);
    const second = besideClick(layoutOf([]), "8", { page: 0, x: 400, y: 300 }, [
      { ...first, zone: null },
    ]);
    expect(Math.hypot(second.x - first.x, second.y - first.y)).toBeGreaterThan(first.r * 2);
  });

  it("stays on the page at a corner, and sits on the spot when nothing fits", () => {
    const b = besideClick(layoutOf([]), "7", { page: 0, x: 790, y: 610 }, []);
    expect(b.x + b.r).toBeLessThanOrEqual(792);
    expect(b.y + b.r).toBeLessThanOrEqual(612);
    expect(b.leader).toBeDefined();
    const tiny = besideClick(layoutOf([], 0, 12, 12), "7", { page: 0, x: 6, y: 6 }, []);
    expect(tiny).toMatchObject({ x: 6, y: 6 });
    expect(tiny.leader).toBeUndefined();
  });

  it("draws the line from the balloon's edge to a dot on the spot, under the balloon", () => {
    const s = balloonStream(
      [{ label: "7", page: 0, x: 100, y: 100, r: 10, zone: null, leader: { x: 100, y: 60 } }],
      0,
    );
    const line = s.indexOf("100 90 m 100 60 l S");
    expect(line).toBeGreaterThanOrEqual(0);
    expect(s).toMatch(/ c f Q/);
    // The balloon's white disc comes after the leader, so it covers the line's root.
    expect(s.indexOf("1 1 1 rg")).toBeGreaterThan(line);
    expect(balloonStream([{ label: "7", page: 0, x: 1, y: 1, r: 10, zone: null }], 0)).not.toMatch(
      / l S/,
    );
  });
});

describe("the saved spot", () => {
  it("is a page and a point, nothing else", () => {
    expect(faiEntrySchema.safeParse({ at: { page: 0, x: 1.5, y: 2 } }).success).toBe(true);
    expect(faiEntrySchema.safeParse({ at: { page: -1, x: 1, y: 2 } }).success).toBe(false);
    expect(faiEntrySchema.safeParse({ at: { page: 0.5, x: 1, y: 2 } }).success).toBe(false);
    expect(faiEntrySchema.safeParse({ at: { page: 0, x: 1e9, y: 2 } }).success).toBe(false);
    expect(faiEntrySchema.safeParse({ at: { page: 0, x: 1, y: 2, z: 3 } }).success).toBe(false);
  });
});
