// A lien waiver (packages/lien-waivers WaiverDocument) as a one- or two-page letter PDF. The
// document's blocks are printed in order and nothing is added to the form's body; the citation and
// disclaimers go in a footer band, outside the form. Statutory notices are printed in bold at the
// largest type size on the page (12 pt), as Ariz. Rev. Stat. § 33-1008(D)(2) and (4), Nev. Rev.
// Stat. § 108.2457(5)(b) and (d) and Tex. Prop. Code § 53.284(c)(1) and (e)(1) (bold, at least the
// largest type and not under 10 pt) require. Texas's notice is the form's first block, so it prints
// at the top. A form whose statute sets a floor for the whole form (Georgia's "at least 12 point
// font", O.C.G.A. § 44-14-366(d), (e)) carries `minFontPt`, and every block on it prints at that
// size or larger; the footer band is outside the form. Preliminary notices (noticePdf) share the
// layout. Nothing a reader takes as one piece is split across a page break when it fits on one
// page (`keepHeights`): a run of consecutive notice blocks (California's boldface Notice to Property
// Owner, § 8202(a)(3), is three), with the title or heading just above it; a signature block; and a
// heading with the first lines of what follows it. A run too tall for one page keeps each notice
// paragraph whole instead, and a block taller than a page flows as before.
import type { Block, NoticeDocument, WaiverDocument } from "@lien-waivers";
import { PdfDocument, type PdfPage, textWidth, wrapText } from "./pdf";

const W = 612;
const H = 792;
const M = 54;
const BODY_PT = 10;
/** Title and notices share the largest size on the page. */
const LARGEST_PT = 12;

/** The sample job's waivers are invented: never a real waiver. */
export const SAMPLE_WAIVER_MARK = "SAMPLE DATA - NOT A REAL LIEN WAIVER";

export function waiverPdf(doc: WaiverDocument, opts: { sample?: boolean } = {}): Uint8Array {
  const foot = [
    doc.source === "statutory"
      ? `Form: ${doc.citation ?? "statutory form"}. Printed by PayApps from packages/lien-waivers.`
      : "General form, not a statutory form. Printed by PayApps from packages/lien-waivers.",
    ...doc.disclaimers.slice(-1),
  ].join(" ");
  return formPdf(
    doc.title,
    [doc.blocks],
    foot,
    opts.sample ? SAMPLE_WAIVER_MARK : null,
    doc.minFontPt,
  );
}

/** The sample job's notices are invented: never a real notice. */
export const SAMPLE_NOTICE_MARK = "SAMPLE DATA - NOT A REAL NOTICE";

/**
 * A preliminary notice of right to lien (packages/lien-waivers NoticeDocument): the notice, then
 * the attachment its form names (Wyoming's blank lien waiver) starting on a new page. Same layout,
 * notice type and footer band as a waiver.
 */
export function noticePdf(doc: NoticeDocument, opts: { sample?: boolean } = {}): Uint8Array {
  const foot = [
    `Form: ${doc.citation}${doc.attachment ? "; the attached lien waiver form is printed blank" : ""}. Printed by PayApps from packages/lien-waivers.`,
    ...doc.disclaimers.slice(-1),
  ].join(" ");
  const sections = [doc.blocks, ...(doc.attachment ? [doc.attachment.blocks] : [])];
  return formPdf(doc.title, sections, foot, opts.sample ? SAMPLE_NOTICE_MARK : null, doc.minFontPt);
}

/** Line advance for a text run: the type size plus 3 pt leading, as `lines` prints it. */
const lineStep = (size: number) => size + 3;

/**
 * For each block, the height that must fit below the cursor before it starts, so that what belongs
 * together lands on one page; 0 where the block may simply flow. `height(b)` is the printed height
 * of one block and `capacity` the usable height of an empty page. Exported for the tests.
 */
export function keepHeights(
  blocks: readonly Block[],
  height: (b: Block) => number,
  capacity: number,
  firstLines: (b: Block) => number,
): number[] {
  const keep = blocks.map(() => 0);
  // The height of the run of notices starting at i (0 if blocks[i] is not a notice).
  const run = (i: number) => {
    let h = 0;
    for (let j = i; j < blocks.length && blocks[j]?.type === "notice"; j++)
      h += height(blocks[j] as Block);
    return h;
  };
  blocks.forEach((b, i) => {
    const prev = blocks[i - 1];
    const next = blocks[i + 1];
    if (b.type === "notice") {
      const whole = prev?.type === "notice" ? 0 : run(i);
      const own = height(b);
      keep[i] = whole > 0 && whole <= capacity ? whole : own <= capacity ? own : 0;
    } else if (b.type === "signature") {
      const own = height(b);
      keep[i] = own <= capacity ? own : 0;
    } else if (b.type === "title" || b.type === "heading") {
      if (!next) return;
      const own = height(b);
      const options =
        next.type === "notice"
          ? [own + run(i + 1), own + height(next), own + firstLines(next)]
          : next.type === "signature"
            ? [own + height(next), own + firstLines(next)]
            : [own + Math.min(height(next), firstLines(next))];
      keep[i] = options.find((h) => h <= capacity) ?? 0;
    }
  });
  return keep;
}

/** Prints each section's blocks in order, each section from a new page, with the footer band. */
function formPdf(
  title: string,
  sections: readonly (readonly Block[])[],
  footText: string,
  mark: string | null,
  minFontPt = 0,
): Uint8Array {
  const BODY = Math.max(BODY_PT, minFontPt);
  const LARGEST = Math.max(LARGEST_PT, minFontPt);
  const pdf = new PdfDocument({ title });
  let page: PdfPage = pdf.addPage(W, H);
  let y = M;
  const width = W - 2 * M;
  const footerTop = H - M - 40;

  const ensure = (h: number) => {
    if (y + h > footerTop) {
      page = pdf.addPage(W, H);
      y = M;
    }
  };
  const lines = (text: string, size: number, font: "regular" | "bold" = "regular", gap = 6) => {
    const wrapped = wrapText(text, width, size, font);
    for (const l of wrapped) {
      ensure(lineStep(size));
      page.text(M, y + size, l, { size, font });
      y += lineStep(size);
    }
    y += gap;
  };
  // How each block prints: text, type size, font and the gap after it (signatures and spacers
  // aside). `height` below must match what the switch prints.
  const style = (b: Block): [string, number, "regular" | "bold", number] | null => {
    switch (b.type) {
      case "title":
      case "notice":
        return [b.text, LARGEST, "bold", 10];
      case "heading":
        return [b.text, BODY + 1, "bold", 4];
      case "paragraph":
        return [b.text, BODY, "regular", 6];
      case "field":
        return [`${b.label}: ${b.value}`, BODY, "regular", 2];
      default:
        return null;
    }
  };
  const SIG_STEP = 24;
  const height = (b: Block): number => {
    if (b.type === "signature") return b.lines.length * SIG_STEP + 8 + 2;
    if (b.type === "spacer") return 12;
    const s = style(b);
    if (!s) return 0;
    return wrapText(s[0], width, s[1], s[2]).length * lineStep(s[1]) + s[3];
  };
  // A heading keeps at least two lines (or one signature line) of what follows.
  const firstLines = (b: Block): number => {
    if (b.type === "signature") return SIG_STEP + 2;
    const s = style(b);
    if (!s) return height(b);
    return Math.min(2, wrapText(s[0], width, s[1], s[2]).length) * lineStep(s[1]);
  };
  const capacity = footerTop - M;

  sections.forEach((blocks, si) => {
    if (si > 0) {
      page = pdf.addPage(W, H);
      y = M;
    }
    const keep = keepHeights(blocks, height, capacity, firstLines);
    blocks.forEach((b, bi) => {
      const k = keep[bi] ?? 0;
      if (k > 0) ensure(k);
      switch (b.type) {
        case "title":
        case "heading":
        case "paragraph":
        case "notice":
        case "field": {
          const s = style(b);
          if (s) lines(...s);
          break;
        }
        case "spacer":
          y += 12;
          break;
        case "signature": {
          // The rule (and the value on it) start past the block's widest label, so a long label
          // ("Name of person signing:" on Missouri's residential form) never prints over them.
          const col = Math.max(
            110,
            ...b.lines.map((l) => Math.ceil(textWidth(`${l.label}:`, BODY, "bold")) + 6),
          );
          for (const l of b.lines) {
            ensure(SIG_STEP + 2);
            y += 16;
            page.text(M, y, `${l.label}:`, { size: BODY, font: "bold" });
            page.line(M + col, y + 2, M + Math.max(360, col + 200), y + 2);
            if (l.value) page.text(M + col + 4, y - 1, l.value, { size: BODY });
            y += 8;
          }
          y += 8;
          break;
        }
      }
    });
  });

  // Footer on every page: where the wording comes from and the disclaimer.
  const foot = footText.replaceAll("§§", "Secs.").replaceAll("§", "Sec.");
  pdf.pages.forEach((p, i) => {
    // Above the form, outside its body, like the footer band.
    if (mark) p.text(W - M, 30, mark, { size: 9, font: "bold", align: "right" });
    let fy = H - M - 30;
    p.line(M, fy - 8, W - M, fy - 8, 0.3);
    for (const l of wrapText(foot, width - 40, 7)) {
      p.text(M, fy, l, { size: 7 });
      fy += 9;
    }
    p.text(W - M, H - M - 30, `${i + 1}/${pdf.pages.length}`, { size: 7, align: "right" });
  });
  return pdf.toBytes();
}
