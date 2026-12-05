// Layout invariants for any PDF the export writer (src/worker/services/export/pdf.ts) draws: every
// text run and outlined box stays on its page, no two text runs print over each other, and no two
// outlined boxes cut across one another (one inside another, or apart, is fine). A mis-typed
// coordinate breaks one of these even when every word is still in the file, which is all a string
// check on the PDF sees. Added by the red-team run of 2026-12-03 (application-pdf.ts: 7 of 8 layout
// mutants escaped the string checks).
import { PdfPage, type TextOptions, textWidth, toPdfText } from "@worker/services/export/pdf";
import { vi } from "vitest";

export interface Box {
  page: PdfPage;
  text?: string;
  size?: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Runs `render` and records the box of every text run and stroked rectangle, per page. */
export function pdfLayout(render: () => unknown): { texts: Box[]; rects: Box[] } {
  const texts: Box[] = [];
  const rects: Box[] = [];
  const text = PdfPage.prototype.text;
  const rect = PdfPage.prototype.rect;
  vi.spyOn(PdfPage.prototype, "text").mockImplementation(function (
    this: PdfPage,
    x: number,
    y: number,
    s: string,
    opts: TextOptions = {},
  ) {
    const size = opts.size ?? 9;
    const clean = toPdfText(s);
    const w = textWidth(clean, size, opts.font ?? "regular");
    const left = opts.align === "right" ? x - w : opts.align === "center" ? x - w / 2 : x;
    // Cap height above the baseline, descenders below it.
    if (clean.trim())
      texts.push({
        page: this,
        text: clean,
        size,
        x0: left,
        x1: left + w,
        y0: y - size * 0.7,
        y1: y + size * 0.2,
      });
    return text.call(this, x, y, s, opts);
  });
  vi.spyOn(PdfPage.prototype, "rect").mockImplementation(function (
    this: PdfPage,
    x: number,
    y: number,
    w: number,
    h: number,
    opts: { fill?: number; stroke?: boolean } = {},
  ) {
    if (opts.stroke !== false) rects.push({ page: this, x0: x, y0: y, x1: x + w, y1: y + h });
    return rect.call(this, x, y, w, h, opts);
  });
  try {
    render();
  } finally {
    vi.restoreAllMocks();
  }
  return { texts, rects };
}

const overlap = (a: Box, b: Box, slack: number) =>
  a.page === b.page &&
  Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > slack &&
  Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > slack;
const inside = (a: Box, b: Box) => a.x0 >= b.x0 && a.x1 <= b.x1 && a.y0 >= b.y0 && a.y1 <= b.y1;
const at = (b: Box) => `${b.text ? `"${b.text}"` : "box"} at ${b.x0.toFixed(1)},${b.y0.toFixed(1)}`;

/** Every broken invariant, as a readable line; empty when the layout is sound. */
export function layoutProblems({ texts, rects }: { texts: Box[]; rects: Box[] }): string[] {
  const out: string[] = [];
  for (const b of [...texts, ...rects]) {
    if (b.x0 < 20 || b.x1 > b.page.width - 20 || b.y0 < 20 || b.y1 > b.page.height - 8)
      out.push(`off the page: ${at(b)}`);
  }
  texts.forEach((a, i) => {
    for (const b of texts.slice(i + 1))
      if (overlap(a, b, 0.5)) out.push(`overprint: ${at(a)} / ${at(b)}`);
  });
  rects.forEach((a, i) => {
    for (const b of rects.slice(i + 1))
      if (overlap(a, b, 0) && !inside(a, b) && !inside(b, a))
        out.push(`boxes cross: ${at(a)} / ${at(b)}`);
  });
  return out;
}
