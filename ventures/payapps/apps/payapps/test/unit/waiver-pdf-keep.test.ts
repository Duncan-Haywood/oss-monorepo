// What a reader takes as one piece is not split across a page break: a run of statutory notice
// paragraphs with its title (California's boldface Notice to Property Owner is a title and three
// notice blocks, Cal. Civ. Code § 8202(a)(3)), a signature block, and a heading with what follows.
// Each case pushes the piece down the page one paragraph at a time, so every break point is tried.
import type { Block, WaiverDocument } from "@lien-waivers";
import { keepHeights, waiverPdf } from "@worker/services/export/waiver-pdf";
import { describe, expect, it } from "vitest";

const decode = (b: Uint8Array) => new TextDecoder("latin1").decode(b);
/** Each page's content stream, in page order (text streams only; the PDF is not compressed). */
const pageTexts = (pdf: string) =>
  [...pdf.matchAll(/stream\n([\s\S]*?)\nendstream/g)].map((m) => m[1] ?? "");
/** The page (0-based) whose content holds `marker`, or -1. */
const pageOf = (pages: string[], marker: string) => pages.findIndex((p) => p.includes(marker));

const LONG = "and the owner should read this before paying the contractor ".repeat(6);
const doc = (blocks: Block[]): WaiverDocument =>
  ({
    formId: "general/conditional-progress",
    state: null,
    kind: "conditional-progress",
    source: "general",
    title: "Test",
    citation: null,
    disclaimers: ["Not legal advice."],
    values: {},
    blocks,
  }) as never;
const padding = (n: number): Block[] =>
  Array.from({ length: n }, (_, i) => ({ type: "paragraph", text: `Padding ${i}` }));

describe("waiver PDF keeps pieces together", () => {
  it("prints the title and a run of notices on one page wherever the run falls", () => {
    let moved = 0;
    for (let n = 0; n <= 60; n++) {
      const blocks: Block[] = [
        ...padding(n),
        { type: "title", text: "NOTICE TO PROPERTY OWNER" },
        { type: "notice", text: `MARKA ${LONG}` },
        { type: "notice", text: `MARKB ${LONG}` },
        { type: "notice", text: `MARKC ${LONG}` },
        { type: "paragraph", text: "After the statement" },
      ];
      const pages = pageTexts(decode(waiverPdf(doc(blocks))));
      const title = pageOf(pages, "(NOTICE TO PROPERTY OWNER)");
      expect(title, `padding ${n}`).toBeGreaterThanOrEqual(0);
      for (const m of ["MARKA", "MARKB", "MARKC"])
        expect(pageOf(pages, m), `${m} at ${n}`).toBe(title);
      // The last line of the last notice is on that page too.
      const lastWords = pages.findLastIndex((p) => p.includes("contractor"));
      expect(lastWords, `end at ${n}`).toBe(title);
      if (title > pageOf(pages, `(Padding ${Math.max(0, n - 1)})`)) moved++;
    }
    // Some padding counts would have split the run; the statement moved to the next page there.
    expect(moved).toBeGreaterThan(0);
  });

  it("keeps a signature block on one page", () => {
    for (let n = 0; n <= 60; n++) {
      const blocks: Block[] = [
        ...padding(n),
        {
          type: "signature",
          lines: [
            { label: "SIGA", value: "" },
            { label: "SIGB", value: "" },
            { label: "SIGC", value: "" },
            { label: "SIGD", value: "" },
          ],
        } as never,
      ];
      const pages = pageTexts(decode(waiverPdf(doc(blocks))));
      const a = pageOf(pages, "SIGA");
      expect(pageOf(pages, "SIGD"), `padding ${n}`).toBe(a);
    }
  });

  it("does not leave a heading alone at the foot of a page", () => {
    for (let n = 0; n <= 60; n++) {
      const blocks: Block[] = [
        ...padding(n),
        { type: "heading", text: "HEADX" },
        { type: "paragraph", text: `BODYX ${LONG}` },
      ];
      const pages = pageTexts(decode(waiverPdf(doc(blocks))));
      expect(pageOf(pages, "BODYX"), `padding ${n}`).toBe(pageOf(pages, "HEADX"));
    }
  });
});

describe("keepHeights", () => {
  const h = (b: Block) => (b.type === "notice" ? 100 : b.type === "signature" ? 50 : 20);
  const first = () => 30;
  const n = (t: string): Block => ({ type: "notice", text: t });

  it("asks room for the whole run at its first notice and for each notice alone after", () => {
    const blocks: Block[] = [{ type: "title", text: "T" }, n("a"), n("b"), n("c")];
    expect(keepHeights(blocks, h, 600, first)).toEqual([320, 300, 100, 100]);
  });

  it("falls back to one notice at a time when the run is taller than a page", () => {
    const blocks: Block[] = [{ type: "title", text: "T" }, n("a"), n("b"), n("c")];
    expect(keepHeights(blocks, h, 250, first)).toEqual([120, 100, 100, 100]);
  });

  it("lets a block taller than a page flow", () => {
    expect(keepHeights([n("a")], h, 80, first)).toEqual([0]);
    expect(keepHeights([{ type: "heading", text: "H" }, n("a")], h, 80, first)).toEqual([50, 0]);
  });

  it("leaves paragraphs and fields free to flow", () => {
    const blocks: Block[] = [
      { type: "paragraph", text: "p" },
      { type: "field", label: "l", value: "v" },
    ];
    expect(keepHeights(blocks, h, 600, first)).toEqual([0, 0]);
  });
});
