// Balloons from a click: the inspector clicks on the rendered drawing where a row's balloon goes
// (client/components/drawing-picker.tsx), and the balloon is drawn exactly there, on the real
// Chromium-printed two-sheet zoned drawing (test/fixtures/pdf/zoned-drawing-chrome.pdf).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { balloonPdf, placeBalloons, zonesByNo } from "./fai-balloons";
import { draftCharacteristics } from "./fai-characteristics";
import { faiEntrySchema } from "./fai-results";
import { extractPdfText, type PdfLayout, readPdfLayout } from "./pdf-text";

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
    expect(b).toMatchObject({ page: 1, x: 300, y: 400, byClick: true });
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
    expect(moved).toMatchObject({ x: first.x + 40, y: first.y - 30, byClick: true });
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

describe("the saved spot", () => {
  it("is a page and a point, nothing else", () => {
    expect(faiEntrySchema.safeParse({ at: { page: 0, x: 1.5, y: 2 } }).success).toBe(true);
    expect(faiEntrySchema.safeParse({ at: { page: -1, x: 1, y: 2 } }).success).toBe(false);
    expect(faiEntrySchema.safeParse({ at: { page: 0.5, x: 1, y: 2 } }).success).toBe(false);
    expect(faiEntrySchema.safeParse({ at: { page: 0, x: 1e9, y: 2 } }).success).toBe(false);
    expect(faiEntrySchema.safeParse({ at: { page: 0, x: 1, y: 2, z: 3 } }).success).toBe(false);
  });
});
