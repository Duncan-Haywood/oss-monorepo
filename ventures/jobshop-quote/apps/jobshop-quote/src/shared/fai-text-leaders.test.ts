// Leaders for balloons placed beside their text: a balloon that had to step past the balloons
// already on the page (a stacked title block, a crowded note list) or was pulled in at the page's
// edge points back to its callout, so a staggered balloon still says whose number it is. A balloon
// sitting where it belongs gets no leader. Checked on a hand-made layout and on the real
// Chromium-printed drawing (test/fixtures/pdf/bracket-drawing-chrome.pdf).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { balloonPdf, balloonStream, placeBalloons } from "./fai-balloons";
import { type CharacteristicDraft, draftCharacteristics } from "./fai-characteristics";
import { extractPdfText, type PdfLayout, readPdfLayout, type TextRun } from "./pdf-text";

const fixture = (name: string) =>
  new Uint8Array(readFileSync(new URL(`../../test/fixtures/pdf/${name}`, import.meta.url)));

const empty: CharacteristicDraft = { characteristics: [], general: [], truncated: false };
const layoutOf = (runs: TextRun[], w = 792, h = 612) =>
  ({
    objects: new Map(),
    pages: [{ num: 3, mediaBox: [0, 0, w, h], rotate: 0 }],
    runs,
  }) as unknown as PdfLayout;
/** A run of 10 pt text along +x starting at (x0, y0), on its own line. */
const run = (text: string, x0: number, y0: number, line: number): TextRun =>
  ({
    page: 0,
    line,
    text,
    x0,
    y0,
    x1: x0 + text.length * 6,
    y1: y0,
    upX: 0,
    upY: 1,
    size: 10,
  }) as TextRun;

describe("a leader for a balloon stepped off its callout", () => {
  // Three dimensions stacked 8 pt apart: each balloon would land on the one above.
  const runs = [
    run("1.250 ±.005", 300, 300, 0),
    run("0.750 ±.002", 300, 292, 1),
    run("0.375 ±.010", 300, 284, 2),
  ];
  const added = [
    { no: "1", requirement: "1.250 ±.005" },
    { no: "2", requirement: "0.750 ±.002" },
    { no: "3", requirement: "0.375 ±.010" },
  ];

  it("leaves the first balloon beside its text with no leader, and points the staggered ones back", () => {
    const res = placeBalloons(layoutOf(runs), empty, { added });
    expect(res.unplaced).toEqual([]);
    const [one, two, three] = res.placements;
    if (!one || !two || !three) throw new Error("not placed");
    expect(one.leader).toBeUndefined();
    for (const [p, y0] of [
      [two, 292],
      [three, 284],
    ] as const) {
      expect(p.leader).toBeDefined();
      const l = p.leader as { x: number; y: number };
      // The leader ends just before the text, at mid-height, not on a glyph.
      expect(l.x).toBeLessThan(300);
      expect(l.x).toBeGreaterThan(297);
      expect(l.y).toBeCloseTo(y0 + 3.5, 1);
      // The balloon is clear of the leader's end, so the line is drawn.
      expect(Math.hypot(p.x - l.x, p.y - l.y)).toBeGreaterThan(p.r * 1.5);
    }
    // No balloon overlaps another.
    for (const a of res.placements)
      for (const b of res.placements)
        if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(a.r + b.r);
  });

  it("draws the staggered balloons' leaders under the balloons", () => {
    const res = placeBalloons(layoutOf(runs), empty, { added });
    const s = balloonStream(res.placements, 0);
    expect(s.match(/ l S\n/g)?.length).toBe(2);
    expect(s.lastIndexOf(" c f Q")).toBeLessThan(s.indexOf("1 1 1 rg"));
  });

  it("keeps no leader for a balloon pulled in over its own callout at the page's edge", () => {
    // Text at the left edge: the balloon before it would fall off the page, so it is pulled in
    // over the text's start; a leader there would end under the balloon and draw nothing.
    const res = placeBalloons(layoutOf([run("2.000 ±.010", 4, 300, 0)]), empty, {
      added: [{ no: "1", requirement: "2.000 ±.010" }],
    });
    const p = res.placements[0];
    if (!p) throw new Error("not placed");
    expect(p.x - p.r).toBeGreaterThanOrEqual(0);
    expect(p.leader).toBeUndefined();
  });
});

describe("leaders on the real drawing", () => {
  it("gives a leader only to a balloon that moved off its callout, and the file still reads", async () => {
    const pdf = fixture("bracket-drawing-chrome.pdf");
    const layout = (await readPdfLayout(pdf)) as PdfLayout;
    const draft = draftCharacteristics((await extractPdfText(pdf)) ?? "");
    const res = placeBalloons(layout, draft);
    // Note 2 and the title block's FINISH line: each balloon steps past the one on the line above.
    expect(res.placements.filter((p) => p.leader).map((p) => p.label)).toEqual(["8", "10"]);
    for (const p of res.placements) {
      const l = p.leader;
      if (!l) continue;
      // Every leader is drawn (its end is clear of its own balloon) and ends just before text.
      expect(Math.hypot(p.x - l.x, p.y - l.y)).toBeGreaterThan(p.r * 1.5);
      const before = layout.runs.some(
        (r) =>
          r.page === p.page && Math.abs(r.x0 - l.x) < 3 && Math.abs(r.y0 + r.size * 0.35 - l.y) < 1,
      );
      expect(before).toBe(true);
    }
    const out = await balloonPdf(pdf, draft);
    expect(out).not.toBeNull();
    if (out) expect(await readPdfLayout(out.pdf)).not.toBeNull();
  });
});
