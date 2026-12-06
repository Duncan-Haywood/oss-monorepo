// First article rows from a scanned drawing, read by OCR in the browser.
//
// Why: a drawing that arrives as a scan (a print run through the office copier, a fax, an old
// vellum) has no text layer, so the first article screen drafted nothing from it and the inspector
// typed every characteristic by hand. Here the scan's words, as an OCR engine read them with their
// boxes (in the app, Tesseract compiled to WebAssembly and run in the browser, src/client/lib/ocr.ts;
// the drawing never leaves the browser), are laid out as lines of text and run through the same
// drafter the text-layer drawings use (fai-characteristics.ts). Each drafted characteristic becomes
// an inspector-added row with its balloon spot set where its words are on the sheet, so the
// ballooned PDF, Form 3 and Forms 1 and 2 follow with no server change.
//
// Rules (a draft for the inspector to check, never a reading of the part):
//   - Rows are proposed, not added: the screen lists them and the inspector picks which to add.
//   - A row any of whose characters the engine was unsure of (Tesseract confidence under 60) is
//     marked unsure, so a misread "0.250" for "0.260" is the first thing checked.
//   - A row whose words cannot be found back on the sheet (the drafter joined text across a line
//     break) gets no spot: the inspector clicks it, as for any added row.
//   - A repeated feature ("4X ⌀.250", rows 4.1 to 4.4) becomes one row per instance, each spotted at
//     the callout; the balloons spread round it with leaders (fai-balloons.ts, `besideClick`).
//   - Text running up the sheet (a vertical dimension) is read by a second pass on the sheet
//     turned a quarter clockwise, and text running down it by a third turned a quarter the other
//     way; only their lines over no word an earlier read had are kept (`turnedLines`).
//   - Text at another angle (an aligned dimension along a sloped edge, as ISO drawings print them)
//     is read only when the inspector asks: ten more reads of the sheet turned in 15° steps each
//     way (`ANGLED_TURNS`, drawn by `angledFrame`), filtered the same way.
// Pure: the engine and the page's pixel-to-PDF transform are inputs, so tests use fakes.

import { type ZoneGrid, zoneWithin } from "./drawing-zones";
import {
  type CharacteristicKind,
  draftCharacteristics,
  GDT_SYMBOLS,
  GDT_WORDS,
} from "./fai-characteristics";
import { type FaiAddedRow, MAX_ADDED_ROWS, MAX_REQUIREMENT_LENGTH } from "./fai-results";

/** A word the engine read, as a box in the rendered page's pixels (y down from the top-left). */
export interface OcrWord {
  text: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** 0 to 100, when the engine says (Tesseract does). */
  confidence?: number;
}

/** One line of words, in the engine's reading order. */
export interface OcrLine {
  words: OcrWord[];
}

/** One sheet as read: its 0-based index, its lines, and the map from its pixels to PDF points. */
export interface OcrPage {
  page: number;
  lines: OcrLine[];
  toPdf: (x: number, y: number) => [number, number];
  /**
   * The sheet's zone grid, read from its border's labels (shared/zone-labels.ts), when the sheet
   * has one the reader could see. Only the upright read carries it.
   */
  grid?: ZoneGrid | null;
}

/** A row proposed from the scan, ready to add to the first article screen. */
export interface OcrRow {
  row: FaiAddedRow;
  kind: CharacteristicKind;
  /** Where its balloon points: the start of its words on the sheet; null when not found back. */
  at: { page: number; x: number; y: number } | null;
  /** True when the engine was unsure of a character in it. */
  unsure: boolean;
  /**
   * The drawing zone its spot lies in ("C4", "SH2 C4" on a drawing of several sheets), from the
   * sheet's border as read; null with no spot, no grid, or a spot beyond the labels read.
   */
  zone: string | null;
}

export interface OcrDraft {
  rows: OcrRow[];
  /** General tolerance lines read from the title block (shown, never applied). */
  general: string[];
  /** Words the engine read in all, so the screen can tell an empty read from a read with no rows. */
  words: number;
  /** True when rows were left out at the added-row limit. */
  truncated: boolean;
  /** Misreads put right ("@.201 → Ø.201"), each marking its row unsure. */
  fixed: string[];
}

/** Tesseract's confidence below which a word counts as unsure (as PayApps' scan import uses). */
export const UNSURE_BELOW = 60;
/** Sheets read by OCR, at several seconds a sheet in a browser. */
export const MAX_OCR_SHEETS = 10;

interface LaidWord {
  word: OcrWord;
  page: OcrPage;
  /** Offsets of the word's characters in its line's compact (no-space, lower-case) text. */
  from: number;
  to: number;
}
interface LaidLine {
  text: string;
  compact: string;
  words: LaidWord[];
}

const compact = (s: string) =>
  s
    .replace(/[−‒–—]/g, "-")
    .replace(/\+\s*\/\s*-|±/g, "±")
    .replace(/\s+/g, "")
    .toLowerCase();

const BARE_NUMBER = /^\d*\.?\d+$/;
const PLUS_ONLY = /^[+£](\d*\.\d+)$/;

/**
 * Two misreads Tesseract makes on drawing text, put right in a line's words and reported, since no
 * drawing writes the misread form:
 *   - "@.201" or "©.201" for "Ø.201": the diameter sign read as an at sign or a copyright sign,
 *     before a number (the © on a scan straightened from 3°, shared/scan-skew.ts);
 *   - "4.000 +.005" or "4.000 £.005" for "4.000 ±.005": the plus-minus read as a plus or a pound
 *     sign (both seen on the same scan, rendered at 200 and 300 dpi). A tolerance of "+.005" alone,
 *     after a bare number and with no minus side ("+.003/-.000", "+.003 -.000"), is not a callout a
 *     drawing writes, so the sign is taken as ±.
 *   - "⌖ Ø.010ABC" or "⌖ Ø.010 ABC" for "⌖ Ø.010 A B C": a feature control frame's datum letters
 *     read with no space between them or after the tolerance (the frame's dividing lines are not
 *     spaces to the engine). The drafter takes a datum as a letter on its own, so the joined form
 *     lost the datums; they are split back, only in a frame (after a geometric tolerance's symbol
 *     or word) and never for a word a callout writes there ("TYP", "MAX").
 * A word put right counts as unsure, so its row is checked first.
 */
export function fixMisreads(words: readonly OcrWord[], fixed: string[] = []): OcrWord[] {
  return words.map((w, i) => {
    let text = w.text.trim().replace(/^[@©](?=[.\d])/, "Ø");
    const plus = PLUS_ONLY.exec(text);
    const prev = words[i - 1]?.text.trim() ?? "";
    const next = words[i + 1]?.text.trim() ?? "";
    if (plus && BARE_NUMBER.test(prev) && !/^[-/]/.test(next)) text = `±${plus[1]}`;
    text = splitDatums(text, words, i);
    if (text === w.text.trim()) return w;
    fixed.push(`${w.text.trim()} → ${text}`);
    return { ...w, text, confidence: Math.min(w.confidence ?? 0, UNSURE_BELOW - 1) };
  });
}

const SYM = `[${GDT_SYMBOLS}]`;
const MOD = String.raw`(?:Ⓜ|Ⓛ|Ⓢ|\([MLS]\))`;
const TOL = String.raw`(?:[Ø⌀@])?(?:\d+(?:\.\d+)?|\.\d+)`;
const LETTER = "[A-HJ-NP-Z]";
/** A tolerance with its datums run on: "Ø.010ABC", "⌖Ø.010Ⓜ AB", "|⌖|Ø.010|AB|". */
const RUN_ON = new RegExp(
  String.raw`^\|*(?:(${SYM})\|*)?(${TOL})(?:\|*(${MOD}))?\|*(${LETTER}(?:\|?${LETTER}){0,2})\|*$`,
  "u",
);
/** Datum letters run together in a word of their own: "ABC", "A|B". */
const LETTERS_ONLY = new RegExp(String.raw`^\|*(${LETTER}(?:\|?${LETTER}){1,2})\|*$`, "u");
const TOL_WORD = new RegExp(String.raw`^\|*(?:${SYM}\|*)?${TOL}\|*(?:${MOD}\|*)?$`, "u");
const MOD_WORD = new RegExp(String.raw`^\|*${MOD}\|*$`, "u");
const SYM_FIRST = new RegExp(String.raw`^\|*${SYM}`, "u");
const SYM_LAST = new RegExp(`${SYM}$`, "u");
/** Letters run on to the tolerance, its modifier or each other (a "|" already parts them). */
const RUN_TOGETHER = /[\d)ⓂⓁⓈ][A-Z]|[A-Z]{2}/u;
/** The last word of each geometric tolerance's name ("TRUE POSITION" ends "POSITION"). */
const GDT_LAST = new Set(GDT_WORDS.map((g) => g.split(" ").at(-1) as string));
const MAX_FRAME_WORD = 40;
/** Letters a callout writes after a number that are not datums. */
const NOT_DATUMS = new Set(["TYP", "MAX", "MIN", "REF", "BSC", "PL", "PLS", "DP", "CL", "EQ"]);

/** True when the word names a geometric tolerance: ends in its symbol, or is its name's last word. */
function gdtHead(word: string | undefined): boolean {
  const t = (word ?? "").trim().replace(/[|:]+$/, "");
  return SYM_LAST.test(t) || GDT_LAST.has(t.toUpperCase());
}

/** The word at `i` with a frame's run-together datum letters spaced out, or unchanged. */
function splitDatums(text: string, words: readonly OcrWord[], i: number): string {
  // A frame's cell is a few characters; a longer word is not one (and costs no regex time).
  if (text.length > MAX_FRAME_WORD) return text;
  const at = (k: number) => words[k]?.text.trim();
  const spaced = (letters: string) => letters.replace(/\|/g, "").split("").join(" ");
  const run = RUN_ON.exec(text);
  if (run) {
    const [, sym, tol, mod, letters = ""] = run;
    if (
      RUN_TOGETHER.test(text) &&
      !NOT_DATUMS.has(letters.replace(/\|/g, "")) &&
      (sym || gdtHead(at(i - 1)))
    ) {
      return [sym, tol, mod, spaced(letters)].filter(Boolean).join(" ");
    }
    return text;
  }
  const only = LETTERS_ONLY.exec(text);
  if (only && RUN_TOGETHER.test(text) && !NOT_DATUMS.has((only[1] ?? "").replace(/\|/g, ""))) {
    // After the tolerance (and its modifier, if a word of its own) in a frame.
    let k = i - 1;
    if (MOD_WORD.test(at(k) ?? "")) k -= 1;
    const tol = at(k) ?? "";
    if (TOL_WORD.test(tol) && (SYM_FIRST.test(tol) || gdtHead(at(k - 1)))) {
      return spaced(only[1] ?? "");
    }
  }
  return text;
}

/** The sheets' lines as text, top to bottom and left to right on each sheet, sheet by sheet. */
function layOut(pages: readonly OcrPage[], fixed: string[]): LaidLine[] {
  const out: LaidLine[] = [];
  for (const page of pages) {
    const lines = page.lines
      .map((l) =>
        fixMisreads(
          l.words.filter((w) => w.text.trim()),
          fixed,
        ),
      )
      .filter((ws) => ws.length > 0)
      .map((ws) => ({
        ws,
        top: Math.min(...ws.map((w) => w.y0)),
        left: Math.min(...ws.map((w) => w.x0)),
      }))
      .sort((a, b) => a.top - b.top || a.left - b.left);
    for (const { ws } of lines) {
      const words: LaidWord[] = [];
      let c = "";
      for (const w of ws) {
        const k = compact(w.text);
        words.push({ word: w, page, from: c.length, to: c.length + k.length });
        c += k;
      }
      out.push({ text: ws.map((w) => w.text.trim()).join(" "), compact: c, words });
    }
    // A blank line between sheets (the drafter skips it, so a note list continued on the next
    // sheet reads on, as it does across a text-layer PDF's pages).
    out.push({ text: "", compact: "", words: [] });
  }
  return out;
}

/**
 * Proposed first article rows from a scan's OCR. `taken` lists requirements already on the screen
 * (drafted or added), compared without spaces or case, so a second read adds nothing twice.
 * `sheets` is the drawing's sheet count (a zone is prefixed with its sheet when there are several);
 * left out, the sheets read are counted.
 */
export function draftFromOcr(
  pages: readonly OcrPage[],
  taken: readonly string[] = [],
  room = MAX_ADDED_ROWS,
  sheets?: number,
): OcrDraft {
  const multi = (sheets ?? new Set(pages.map((p) => p.page)).size) > 1;
  // The zone is where the middle of the callout's words lies, as the text-layer reader names it
  // (fai-balloons.ts), not the balloon's spot at their start.
  const zoneOf = (at: OcrRow["at"]): string | null => {
    if (!at) return null;
    const grid = pages.find((p) => p.page === at.page && p.grid)?.grid;
    const zone = grid ? zoneWithin(grid, at.x, at.y) : null;
    return zone && multi ? `SH${at.page + 1} ${zone}` : zone;
  };
  const fixed: string[] = [];
  const lines = layOut(pages, fixed);
  const words = lines.reduce((n, l) => n + l.words.length, 0);
  const draft = draftCharacteristics(lines.map((l) => l.text).join("\n"));
  const seen = new Set(taken.map(compact));
  // Where each requirement was last found on its line, so a second "±.005" on a line takes the next.
  const searchFrom = new Map<string, number>();
  const rows: OcrRow[] = [];
  let truncated = draft.truncated;
  // A repeat's later instances ("4.2" to "4.4") take the spot and sureness found for its first.
  let repeatOf = null as {
    base: string;
    at: OcrRow["at"];
    mid: OcrRow["at"];
    unsure: boolean;
  } | null;
  for (const c of draft.characteristics) {
    const key = compact(c.requirement);
    if (seen.has(key)) continue;
    if (rows.length >= room) {
      truncated = true;
      break;
    }
    const [base, part] = c.no.split(".");
    let at: OcrRow["at"] = null;
    let mid: OcrRow["at"] = null;
    let unsure = false;
    if (part && part !== "1" && repeatOf && repeatOf.base === base) {
      ({ at, mid, unsure } = repeatOf);
    } else {
      const line = lines[c.line - 1];
      if (line && key) {
        const slot = `${c.line}\u0000${key}`;
        const hit = line.compact.indexOf(key, searchFrom.get(slot) ?? 0);
        const doubt = (ws: LaidWord[]) =>
          ws.some((w) => w.word.confidence !== undefined && w.word.confidence < UNSURE_BELOW);
        // A note or a material line is the whole line, reworded ("1. DEBURR." is "Note 1:
        // DEBURR."), so it is spotted at the line's start.
        const whole = c.kind === "note" || c.kind === "material";
        if (whole || hit >= 0) {
          const span = whole
            ? line.words
            : line.words.filter((w) => w.to > hit && w.from < hit + key.length);
          if (!whole) searchFrom.set(slot, hit + key.length);
          const first = span[0];
          if (first) {
            const { word, page } = first;
            const [x, y] = page.toPdf(word.x0, (word.y0 + word.y1) / 2);
            at = { page: page.page, x: round(x), y: round(y) };
            const on = span.filter((w) => w.page === page);
            const cx =
              (Math.min(...on.map((w) => w.word.x0)) + Math.max(...on.map((w) => w.word.x1))) / 2;
            const cy =
              (Math.min(...on.map((w) => w.word.y0)) + Math.max(...on.map((w) => w.word.y1))) / 2;
            const [mx, my] = page.toPdf(cx, cy);
            mid = { page: page.page, x: mx, y: my };
          }
          unsure = doubt(span);
        } else {
          // Not found back word for word (the drafter tidied the text): judge by the whole line.
          unsure = doubt(line.words);
        }
      }
      repeatOf = part ? { base: base as string, at, mid, unsure } : null;
    }
    rows.push({
      row: {
        requirement: c.requirement.slice(0, MAX_REQUIREMENT_LENGTH),
        lower: c.lower,
        upper: c.upper,
        unit: c.unit,
        record: c.record,
      },
      kind: c.kind,
      at,
      unsure,
      zone: zoneOf(mid),
    });
  }
  return { rows, general: draft.general.map((g) => g.text), words, truncated, fixed };
}

const round = (n: number) => Math.round(n * 100) / 100;

/** A turned read's line must average at least this confidence to be kept (its noise does not). */
export const TURNED_MIN_CONFIDENCE = 70;

/**
 * A word's box on the sheet in PDF points: the box round all four of its corners, since on a read
 * turned by an angle that is not a quarter turn the word's box is a slanted rectangle on the sheet.
 */
function pdfBox(page: OcrPage, w: OcrWord): Box {
  const pts = [
    page.toPdf(w.x0, w.y0),
    page.toPdf(w.x1, w.y0),
    page.toPdf(w.x1, w.y1),
    page.toPdf(w.x0, w.y1),
  ];
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

type Box = [number, number, number, number];

/** The area two boxes share, in square points. */
function shared(a: Box, b: Box): number {
  const w = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
  const h = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  return w > 0 && h > 0 ? w * h : 0;
}

/** Of a turned word's box, the share that sure upright words cover above which it is a re-read. */
export const TURNED_COVERED = 0.5;

/**
 * The lines worth keeping from a second read of a sheet turned a quarter clockwise: the text that
 * runs up the sheet (a vertical dimension, "2.200 ±.005" beside a part's height), which the upright
 * read skips because Tesseract's sparse mode reads only text that runs across. Turned, that text
 * runs across, and everything the upright read already had runs up and comes back as noise. So a
 * turned line is kept only when:
 *   - it has a digit (every dimension and tolerance does; the noise is mostly letters and signs);
 *   - its words average at least TURNED_MIN_CONFIDENCE (the noise reads at 0 to 60), leaving out
 *     a word `fixMisreads` puts right;
 *   - none of its words is half or more covered by words the upright read was sure of (that text
 *     is already read). Covered, not touched: upright, the vertical text itself comes back as a
 *     small sure fragment of its own (its "±" read as "+" in Node and "+H" in Chromium on the real
 *     scan), which must not hide it.
 * The kept lines keep the turned page's own transform, so their balloons land on the sheet where
 * the text is, whatever way the sheet was turned to read it.
 *
 * Text running down the sheet (a drafter's vertical text the other way, or a sheet scanned the
 * other way up) is read by a third pass turned a quarter anticlockwise and filtered the same way;
 * `earlier` then holds the upright read and what the clockwise pass kept, so a vertical dimension
 * both passes read (the anticlockwise one upside down, which is mostly noise) is kept once.
 * The optional angled reads (`ANGLED_TURNS`) are filtered the same way, each against every read
 * kept before it, so text two neighbouring angles both read is kept from the first, and with
 * `minDigits` at ANGLED_MIN_DIGITS: ten reads of upright text at a slant turn up the odd sure lone
 * digit (a "2" at 74 on the bracket scan), and no dimension worth a row has fewer than two.
 */
export function turnedLines(
  earlier: OcrPage | readonly OcrPage[],
  turned: OcrPage,
  minDigits = 1,
): OcrPage {
  const known: readonly OcrPage[] = Array.isArray(earlier) ? earlier : [earlier as OcrPage];
  const taken = known.flatMap((p) =>
    p.lines
      .flatMap((l) => l.words)
      .filter((w) => w.text.trim() && (w.confidence ?? 100) >= UNSURE_BELOW)
      .map((w) => pdfBox(p, w)),
  );
  const lines = turned.lines.filter((l) => {
    const ws = l.words.filter((w) => w.text.trim());
    if (ws.length === 0) return false;
    if (ws.reduce((n, w) => n + (w.text.match(/\d/g)?.length ?? 0), 0) < minDigits) return false;
    // A word fixMisreads puts right ("£.005" after "2.200" is "±.005") is a known misread, read at
    // low confidence by nature (30 in Chromium on the 45° fixture, beside "2.200" at 93); it is
    // left out of the mean, and its row is marked unsure anyway.
    const fixed = fixMisreads(ws);
    const judged = ws.filter((w, i) => fixed[i] === w);
    const by = judged.length > 0 ? judged : ws;
    const mean = by.reduce((n, w) => n + (w.confidence ?? 100), 0) / by.length;
    if (mean < TURNED_MIN_CONFIDENCE) return false;
    return !ws.some((w) => {
      const box = pdfBox(turned, w);
      const area = (box[2] - box[0]) * (box[3] - box[1]);
      const covered = taken.reduce((n, t) => n + shared(box, t), 0);
      return area > 0 && covered >= TURNED_COVERED * area;
    });
  });
  return { page: turned.page, lines, toPdf: turned.toPdf };
}

/**
 * The scale to render a sheet at for OCR: about 300 pixels an inch, less on a large sheet so the
 * picture stays within what every browser's canvas draws (Safari's is 16.7 million pixels).
 */
export function ocrScale(widthPt: number, heightPt: number, maxPixels = 16_000_000): number {
  const want = 300 / 72;
  const fit = Math.sqrt(maxPixels / Math.max(1, widthPt * heightPt));
  return Math.max(0.5, Math.min(want, fit));
}

/**
 * How many OCR engines a scan is read on at once: one per core past the first (the page keeps one),
 * at most three, and one on a device that says it has under 4 GB of memory. Each engine past the
 * first costs about 160 MB while the read runs; a sheet's three quarter-turn reads take about 55% of
 * the time on three engines, with every word, box and confidence the same as on one
 * (docs/history/jobshop-quote-scan-read-pool-perf-2026-12-05.md).
 */
export function ocrEngines(cores: number | undefined, memoryGb: number | undefined): number {
  if (memoryGb !== undefined && memoryGb < 4) return 1;
  return Math.max(1, Math.min(3, Math.floor((cores ?? 1) - 1)));
}

/**
 * The turns, in degrees clockwise, of the optional angled reads: text within about 8° of a read's
 * angle is read (measured on the 45° fixture: read at 38° to 55°, not at 30°, 35° or 60°), so 15°
 * steps each way cover text at any slope between the quarter turns. Positive turns read text
 * rising to the right; negative, text falling to the right.
 */
export const ANGLED_TURNS: readonly number[] = [45, 30, 60, 15, 75, -45, -30, -60, -15, -75];

/** Digits a line of an angled read must have to be kept (`turnedLines`' `minDigits`). */
export const ANGLED_MIN_DIGITS = 2;

/** A canvas a sheet is drawn on turned by an angle, and the way back to the upright sheet. */
export interface AngledFrame {
  /** Pixels a point, for the upright sheet and the turned canvas alike. */
  scale: number;
  /** The upright sheet's size in pixels at `scale`. */
  uprightWidth: number;
  uprightHeight: number;
  /** The turned canvas's size in pixels: the whole sheet fits on it, corners and all. */
  width: number;
  height: number;
  /** A pixel on the turned canvas to the same spot on the upright sheet's pixels. */
  back: (x: number, y: number) => [number, number];
}

/**
 * The frame for reading a sheet of `widthPt` x `heightPt` points turned `degrees` clockwise about
 * its middle. The canvas is the turned sheet's bounding box, so no corner is cut off (pdf.js turns
 * a page only by quarter turns, and Tesseract's own turn keeps the canvas size and crops). The
 * scale is the one every turn in `turns` fits at inside `maxPixels`, so the upright picture is
 * drawn once for all the angled reads of a sheet.
 */
export function angledFrame(
  widthPt: number,
  heightPt: number,
  degrees: number,
  turns: readonly number[] = ANGLED_TURNS,
  maxPixels = 16_000_000,
): AngledFrame {
  const box = (deg: number) => {
    const t = (deg * Math.PI) / 180;
    const c = Math.abs(Math.cos(t));
    const s = Math.abs(Math.sin(t));
    return [widthPt * c + heightPt * s, widthPt * s + heightPt * c] as const;
  };
  const scale = Math.min(...[degrees, ...turns].map((d) => ocrScale(...box(d), maxPixels)));
  const [bw, bh] = box(degrees);
  const uprightWidth = Math.floor(widthPt * scale);
  const uprightHeight = Math.floor(heightPt * scale);
  const width = Math.ceil(bw * scale);
  const height = Math.ceil(bh * scale);
  const t = (degrees * Math.PI) / 180;
  const cos = Math.cos(t);
  const sin = Math.sin(t);
  // Turning clockwise by t (y down) takes an offset (dx, dy) from the middle to
  // (dx cos t - dy sin t, dx sin t + dy cos t); back is the inverse.
  const back = (x: number, y: number): [number, number] => {
    const ex = x - width / 2;
    const ey = y - height / 2;
    return [uprightWidth / 2 + ex * cos + ey * sin, uprightHeight / 2 - ex * sin + ey * cos];
  };
  return { scale, uprightWidth, uprightHeight, width, height, back };
}
