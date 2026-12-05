// First article balloons: the drawing PDF with a numbered balloon beside each characteristic the
// Form 3 draft lists (fai-characteristics.ts), so the inspector's balloon numbers and the Form 3
// rows are the same numbers without ballooning the drawing by hand.
//
// How it works: the characteristic list is drafted from the drawing's text exactly as the CSV is
// (same text, same numbering). Each characteristic's requirement is then looked up in the PDF's text
// layer, with positions (pdf-text.ts readPdfLayout), in reading order: the k-th characteristic with
// a given requirement takes the k-th place that text appears. A balloon is drawn just before the
// text, along the text's own direction, nudged clear of earlier balloons.
//
// The original file is not rewritten. The balloons are an incremental update appended after the
// original bytes (PDF 32000-1, 7.5.6): each ballooned page gets a new revision whose /Contents is
// the original streams wrapped in q ... Q, then one stream that draws the balloons. Nothing else in
// the file changes, so the drawing itself, its fonts and any earlier signature data stay as they
// were. The digits are drawn as strokes (no font is added, so no page resources are touched).
//
// What it does not do: a characteristic whose text is not found in the text layer (a dimension
// drawn as geometry, a note that wraps differently) gets no balloon and is reported in `unplaced`,
// never guessed at a position. A repeated feature ("4X", rows 4.1 ... 4.4) gets one balloon, "4", at
// the callout, the usual practice. Encrypted files and files the reader cannot parse are refused.
//
// The first article screen feeds it too (BalloonOptions): rows the inspector added are looked for
// after every drafted row has its place, so they never take one, and drafted rows marked "not a
// characteristic" keep their place but get no balloon, so no other balloon moves.
//
// A row whose text is not in the text layer (a dimension drawn as lines, an added row typed
// differently) can still get its balloon from the zone the inspector typed as its Reference
// Location ("C4", "SH2 C4"), when that sheet's border has readable zone labels (drawing-zones.ts):
// the balloon goes in that zone, at the spot clearest of the zone's text and of other balloons. It
// marks the zone, not the feature, so it is listed in `byZone` for the inspector to check; a typed
// location that is not a zone on the grid leaves the row unplaced, as before.
//
// A spot the inspector clicked on the drawing (the first article screen renders it) beats both: the
// row's balloon points there, whether or not its text was found, so a dimension drawn as lines
// gets its balloon at the feature and a balloon the text search put in the wrong place can be moved.
// The balloon sits just clear of the spot (it is filled white, so on the spot it would hide the
// feature), at the place nearby clearest of text and other balloons, with a leader line from it to
// a dot on the spot (`besideClick`). A balloon placed beside its text that had to step past other
// balloons (a stacked title block, a crowded note list) or was pulled in at the page's edge gets a
// leader back to its callout too, so a staggered balloon still says whose number it is.
// Its text still takes its place in the search, so no other row's balloon moves. Clicked balloons
// are listed in `byClick`; a click off the page, or on a page the file does not have, is ignored.

import { parseZone, type SavedGrids, sheetGrid, zoneCell, zoneReader } from "./drawing-zones";
import { type CharacteristicDraft, draftCharacteristics } from "./fai-characteristics";
import { latin1 } from "./pdf-pages";
import { balanced, type PdfLayout, type PdfPage, readPdfLayout, type TextRun } from "./pdf-text";

export interface BalloonPlacement {
  /** The balloon's number: the characteristic's number, or its base for a repeat ("4" for 4.1). */
  label: string;
  /** 0-based page index. */
  page: number;
  /** Balloon centre and radius in the page's user space (points). */
  x: number;
  y: number;
  r: number;
  /**
   * The drawing zone the characteristic's text lies in ("C4", "SH2 C4" on a multi-sheet file), read
   * from the border's zone labels (drawing-zones.ts); null when the sheet has no readable zoned border.
   */
  zone: string | null;
  /** True when placed in the zone the inspector typed because the text was not found. */
  byZone?: true;
  /** True when placed where the inspector clicked on the drawing. */
  byClick?: true;
  /**
   * A balloon's leader, in the page's user space: for a clicked balloon, the spot the inspector
   * clicked (the feature; the balloon sits clear of it, so its white disc never hides it); for a
   * balloon beside its text that had to move off its callout (stepped past other balloons, or pulled
   * in at the page's edge), the gap just before the callout. A line with a dot at its end points
   * from the balloon to it. Absent when the balloon sits where it points.
   */
  leader?: { x: number; y: number };
}

/** A spot the inspector clicked on the drawing: 0-based page and the point in its user space. */
export interface BalloonPoint {
  page: number;
  x: number;
  y: number;
}

export interface BalloonResult {
  placements: BalloonPlacement[];
  /** Balloon numbers whose text was not found on any page (and no typed zone placed them). */
  unplaced: string[];
  /** Balloon numbers placed in the zone the inspector typed, not beside their text. */
  byZone: string[];
  /** Balloon numbers placed where the inspector clicked on the drawing. */
  byClick: string[];
}

/**
 * Each characteristic's drawing zone, by its number (the rows of a repeat share the callout's zone),
 * for Form 3's Reference Location. Characteristics not found, or on a sheet with no zoned border, are
 * left out.
 */
export function zonesByNo(
  draft: CharacteristicDraft,
  result: BalloonResult,
  added: Pick<AddedBalloon, "no">[] = [],
): Record<string, string> {
  const byLabel = new Map(result.placements.map((p) => [p.label, p.zone]));
  const out: Record<string, string> = {};
  for (const c of draft.characteristics) {
    const zone = byLabel.get(c.no.split(".")[0] ?? c.no);
    if (zone) out[c.no] = zone;
  }
  for (const a of added) {
    const zone = byLabel.get(a.no);
    if (zone) out[a.no] = zone;
  }
  return out;
}

/** Balloon colour (a dark red that prints legibly in greyscale). */
const STROKE = "0.75 0.05 0.05";
const MAX_BALLOONS = 500;

/** One normalised character with where it came from. */
interface Glyph {
  ch: string;
  run: TextRun;
  /** Index of the character in the run's text. */
  at: number;
}

interface Line {
  page: number;
  text: string;
  glyphs: Glyph[];
}

const DASHES = /[−‒–—]/g;

/**
 * Lowercase-insensitive, space-free text with the same sign rules as the characteristic reader:
 * dashes to "-", "+/-" and "+-" before a number to "±", ⌀ to Ø.
 */
export function matchKey(s: string): string {
  return s
    .replace(DASHES, "-")
    .replace(/\+\s*\/\s*-|\+\s*-(?=\s*[\d.,])/g, "±")
    .replace(/⌀/g, "Ø")
    .replace(/\s+/g, "")
    .toUpperCase();
}

/** The layout's runs as lines of normalised glyphs, in reading order. */
function linesOf(runs: TextRun[]): Line[] {
  const out: Line[] = [];
  let cur: { page: number; line: number; raw: Glyph[] } | null = null;
  const flush = () => {
    if (!cur) return;
    // Normalise glyph by glyph so every normalised character still points at its run.
    const raw = cur.raw;
    const glyphs: Glyph[] = [];
    for (let i = 0; i < raw.length; i++) {
      const g = raw[i] as Glyph;
      if (/\s/.test(g.ch)) continue;
      const rest = raw
        .slice(i, i + 6)
        .map((x) => x.ch)
        .join("");
      const pm = /^\+\s*\/\s*-|^\+\s*-(?=\s*[\d.,])/.exec(rest);
      if (pm) {
        glyphs.push({ ...g, ch: "±" });
        i += pm[0].length - 1;
        continue;
      }
      const ch = g.ch.replace(DASHES, "-").replace("⌀", "Ø").toUpperCase();
      glyphs.push({ ...g, ch });
    }
    out.push({ page: cur.page, text: glyphs.map((g) => g.ch).join(""), glyphs });
    cur = null;
  };
  for (const run of runs) {
    if (!cur || cur.page !== run.page || cur.line !== run.line) {
      flush();
      cur = { page: run.page, line: run.line, raw: [] };
    }
    for (const [at, ch] of [...run.text].entries()) cur.raw.push({ ch, run, at });
  }
  flush();
  return out;
}

/** The search text for a characteristic: its requirement, a note without its "Note N:" prefix. */
function searchKey(requirement: string, kind: string): string {
  const text = kind === "note" ? requirement.replace(/^Note\s+\d+:\s*/, "") : requirement;
  return matchKey(text);
}

/** A row the inspector added on the first article screen: its number and requirement as typed. */
export interface AddedBalloon {
  no: string;
  requirement: string;
}

/** What the inspector has said about the list since it was drafted (first article screen). */
export interface BalloonOptions {
  /** Added rows, numbered after the draft: each gets a balloon where its text is found. */
  added?: AddedBalloon[];
  /**
   * Drafted rows marked "not a characteristic": no balloon. Their text still takes its place, so a
   * row with the same text further down keeps the place it had.
   */
  skip?: ReadonlySet<string>;
  /**
   * Reference Locations the inspector typed, by row number (drafted or added). A row whose text is
   * not found gets its balloon in the typed zone when that is a zone on the sheet's border.
   */
  locations?: Readonly<Record<string, string>>;
  /**
   * Spots the inspector clicked on the drawing, by row number (drafted or added). The row's balloon
   * is drawn there, found or not; a repeat takes the first spot clicked on any of its rows.
   */
  points?: Readonly<Record<string, BalloonPoint>>;
  /**
   * Zone grids saved with the sheet, by 0-based page, for pages whose border labels are not in the
   * text layer (drawn as lines, read by OCR in the browser). Used for zones and zone-placed balloons
   * only where the text gives no grid.
   */
  grids?: SavedGrids;
  /**
   * The ballooned file's document title (its Info /Title, what a PDF viewer shows in its title bar
   * and a document system lists), e.g. the drawing's name and the serial numbers on the sheet. The
   * drawing's other Info entries (author, dates) are kept. Absent: the drawing's own title stays.
   */
  title?: string;
}

/**
 * An added row's requirement is looked for only when it is specific enough not to land on an
 * unrelated place: at least three characters with a digit in them, or six without.
 */
export function addedKeyUsable(key: string): boolean {
  return /\d/.test(key) ? key.length >= 3 : key.length >= 6;
}

/** Where to draw each balloon; a pure function of the layout and the draft (tested directly). */
export function placeBalloons(
  layout: PdfLayout,
  draft: CharacteristicDraft,
  opts: BalloonOptions = {},
): BalloonResult {
  const lines = linesOf(layout.runs);
  const grids = opts.grids ?? {};
  const zoneOf = zoneReader(layout, grids);
  // Used match starts per line, so two characteristics with the same text take different places.
  const used = new Map<number, Set<number>>();
  const placements: BalloonPlacement[] = [];
  const unplaced: string[] = [];
  const byZone: string[] = [];
  const byClick: string[] = [];
  const seen = new Set<string>();
  const skip = opts.skip ?? new Set<string>();
  const locations = opts.locations ?? {};
  const points = opts.points ?? {};
  // The clicked spot for a balloon's rows, when it lies on a page of the file.
  const clickedFor = (rows: string[]) => {
    for (const no of rows) {
      const p = points[no];
      if (p && onPage(layout, p)) return p;
    }
    return null;
  };
  // Rows not found whose typed zone may place them, after every row found has its place.
  const missed: { label: string; rows: string[] }[] = [];

  const find = (key: string) => {
    if (!key) return null;
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li] as Line;
      const taken = used.get(li) ?? new Set<number>();
      for (let at = line.text.indexOf(key); at >= 0; at = line.text.indexOf(key, at + 1)) {
        if (!taken.has(at)) {
          taken.add(at);
          used.set(li, taken);
          return { line, at };
        }
      }
    }
    return null;
  };

  const put = (label: string, key: string, kind: string, draw: boolean, rows: string[]) => {
    if (draw && placements.length >= MAX_BALLOONS) {
      unplaced.push(label);
      return;
    }
    const hit = find(key);
    if (!draw) return; // the place is taken, nothing drawn
    const clicked = clickedFor(rows);
    if (clicked) {
      // The zone is the feature's (the click), not the balloon's, which sits beside it.
      placements.push({
        ...besideClick(layout, label, clicked, placements),
        zone: zoneOf(clicked.page, clicked.x, clicked.y),
        byClick: true,
      });
      byClick.push(label);
      return;
    }
    if (!hit) {
      missed.push({ label, rows });
      return;
    }
    // A note's balloon goes before its number ("3."), not on top of it.
    let anchor = hit.at;
    if (kind === "note") {
      const lead = /\d{1,2}[.)]$/.exec(hit.line.text.slice(Math.max(0, hit.at - 3), hit.at));
      if (lead) anchor = hit.at - lead[0].length;
    }
    const page = layout.pages[hit.line.page];
    if (!page) {
      unplaced.push(label);
      return;
    }
    // The zone is where the text itself lies: the middle of the matched text's first and last glyph.
    const first = glyphPoint(hit.line.glyphs[hit.at] as Glyph);
    const last = glyphPoint(
      (hit.line.glyphs[hit.at + key.length - 1] ?? hit.line.glyphs[hit.at]) as Glyph,
    );
    const zone = zoneOf(hit.line.page, (first.x + last.x) / 2, (first.y + last.y) / 2);
    placements.push({
      ...place(label, hit.line.glyphs[anchor] as Glyph, page, hit.line.page, placements),
      zone,
    });
  };

  // Rows of a repeat ("4X": 4.1 ... 4.4) share one balloon; it is skipped only when every row is.
  const rowsOf = new Map<string, string[]>();
  for (const c of draft.characteristics) {
    const label = c.no.split(".")[0] ?? c.no;
    rowsOf.set(label, [...(rowsOf.get(label) ?? []), c.no]);
  }
  for (const c of draft.characteristics) {
    const label = c.no.split(".")[0] ?? c.no;
    if (seen.has(label)) continue; // a repeat's later rows share the first row's balloon
    seen.add(label);
    const rows = rowsOf.get(label) ?? [c.no];
    const draw = !rows.every((no) => skip.has(no));
    put(label, searchKey(c.requirement, c.kind), c.kind, draw, rows);
  }
  for (const a of opts.added ?? []) {
    if (seen.has(a.no)) continue;
    seen.add(a.no);
    const key = matchKey(a.requirement);
    if (!addedKeyUsable(key) && !clickedFor([a.no])) {
      missed.push({ label: a.no, rows: [a.no] });
      continue;
    }
    put(a.no, key, /^Note\s+\d+:/i.test(a.requirement) ? "note" : "added", true, [a.no]);
  }
  // The typed zones, in row order. A repeat takes the first zone typed on any of its rows.
  for (const m of missed) {
    const typed = m.rows.map((no) => locations[no]).find((l) => l && parseZone(l));
    const spot =
      typed && placements.length < MAX_BALLOONS
        ? placeInZone(layout, m.label, typed, placements, grids)
        : null;
    if (!spot) {
      unplaced.push(m.label);
      continue;
    }
    placements.push({ ...spot, zone: zoneOf(spot.page, spot.x, spot.y), byZone: true });
    byZone.push(m.label);
  }
  return { placements, unplaced, byZone, byClick };
}

/** True when the point lies on that page (inside its media box). */
function onPage(layout: PdfLayout, p: BalloonPoint): boolean {
  const page = Number.isInteger(p.page) ? layout.pages[p.page] : undefined;
  if (!page || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
  const [x0, y0, x1, y1] = page.mediaBox;
  return (
    p.x >= Math.min(x0, x1) &&
    p.x <= Math.max(x0, x1) &&
    p.y >= Math.min(y0, y1) &&
    p.y <= Math.max(y0, y1)
  );
}

/**
 * A clicked balloon beside the spot, with a leader to it: the balloon is filled white, so drawn on
 * the spot it would hide the very feature the inspector clicked. Tries rings of 2.4, 3.6 and 5
 * radii around the spot, twelve directions each (up and to the right as the page is displayed
 * first, the usual ballooning convention), keeping on the page, and takes the spot farthest from
 * the page's text, the balloons already placed and their leaders' ends (clear past one radius;
 * ties go to the nearer ring, then the earlier direction). On a page too small for any of them the
 * balloon goes on the spot itself, with no leader, as before.
 */
export function besideClick(
  layout: PdfLayout,
  label: string,
  at: BalloonPoint,
  others: BalloonPlacement[],
): Omit<BalloonPlacement, "zone"> {
  const page = layout.pages[at.page] as PdfPage;
  const r = radiusFor(label, medianSize(layout, at.page));
  const onSpot = { label, page: at.page, x: round2(at.x), y: round2(at.y), r: round2(r) };
  const [bx0, by0, bx1, by1] = page.mediaBox;
  const lox = Math.min(bx0, bx1) + r + 1;
  const hix = Math.max(bx0, bx1) - r - 1;
  const loy = Math.min(by0, by1) + r + 1;
  const hiy = Math.max(by0, by1) - r - 1;
  const reach = 6 * r;
  const runs = layout.runs.filter(
    (run) =>
      run.page === at.page &&
      Math.max(run.x0, run.x1) + run.size >= at.x - reach &&
      Math.min(run.x0, run.x1) - run.size <= at.x + reach &&
      Math.max(run.y0, run.y1) + run.size >= at.y - reach &&
      Math.min(run.y0, run.y1) - run.size <= at.y + reach,
  );
  const mine = others.filter((o) => o.page === at.page);
  // Display angles in degrees: up-right first, then the other diagonals, then the rest.
  const order = [45, 135, 315, 225, 90, 0, 180, 270, 15, 75, 165, 195];
  let best: { x: number; y: number; score: number } | null = null;
  for (const ring of [2.4, 3.6, 5]) {
    for (const deg of order) {
      // A page shown turned by /Rotate R (clockwise) shows the user-space angle deg + R as deg.
      const rad = ((deg + page.rotate) * Math.PI) / 180;
      const x = at.x + Math.cos(rad) * ring * r;
      const y = at.y + Math.sin(rad) * ring * r;
      if (!(lox < hix && loy < hiy) || x < lox || x > hix || y < loy || y > hiy) continue;
      let score = r;
      for (const run of runs) score = Math.min(score, distToRun(run, x, y) - r);
      for (const o of mine) {
        score = Math.min(score, Math.hypot(o.x - x, o.y - y) - o.r - r);
        if (o.leader) score = Math.min(score, Math.hypot(o.leader.x - x, o.leader.y - y) - r);
      }
      if (!best || score > best.score + 1e-9) best = { x, y, score };
    }
  }
  if (!best) return onSpot;
  return {
    ...onSpot,
    x: round2(best.x),
    y: round2(best.y),
    leader: { x: round2(at.x), y: round2(at.y) },
  };
}

/** The page's median text size (10 when it has no text), which sizes balloons not beside text. */
function medianSize(layout: PdfLayout, pageIndex: number): number {
  const sizes = layout.runs
    .filter((r) => r.page === pageIndex)
    .map((r) => r.size)
    .sort((a, b) => a - b);
  return sizes[Math.floor(sizes.length / 2)] ?? 10;
}

/** A balloon's radius for its label at a text size: room for the digits, at least one digit high. */
function radiusFor(label: string, size: number): number {
  const digitH = clamp(size * 0.9, 5, 10);
  return Math.max(digitH * 1.05, (label.length * digitH * 0.75) / 2 + digitH * 0.45);
}

/** The page a typed zone names: its sheet, or the only page; null when that is ambiguous. */
function pageOfZone(layout: PdfLayout, sheet: number | null): number | null {
  if (sheet !== null) return sheet >= 1 && sheet <= layout.pages.length ? sheet - 1 : null;
  return layout.pages.length === 1 ? 0 : null;
}

/** How far a point is from a text run's glyph box (0 inside it), in points. */
function distToRun(run: TextRun, x: number, y: number): number {
  // The run as a segment along its middle line, thickened by half its height.
  const ax = run.x0 + (run.upX * run.size) / 2;
  const ay = run.y0 + (run.upY * run.size) / 2;
  const bx = run.x1 + (run.upX * run.size) / 2;
  const by = run.y1 + (run.upY * run.size) / 2;
  const vx = bx - ax;
  const vy = by - ay;
  const len2 = vx * vx + vy * vy;
  const t = len2 > 0 ? clamp(((x - ax) * vx + (y - ay) * vy) / len2, 0, 1) : 0;
  return Math.max(0, Math.hypot(x - (ax + vx * t), y - (ay + vy * t)) - run.size / 2);
}

/**
 * A balloon in the zone the inspector typed: the spot in the zone's inner part farthest from the
 * page's text and from the balloons already placed (a 9 x 9 search, ties to the zone's middle).
 * Null when the location is not a zone, the page is not known, or the sheet has no grid with it.
 */
export function placeInZone(
  layout: PdfLayout,
  label: string,
  typed: string,
  others: BalloonPlacement[],
  grids: SavedGrids = {},
): Omit<BalloonPlacement, "zone"> | null {
  const z = parseZone(typed);
  if (!z) return null;
  const pageIndex = pageOfZone(layout, z.sheet);
  if (pageIndex === null) return null;
  const page = layout.pages[pageIndex];
  const grid = sheetGrid(layout, pageIndex, grids);
  if (!page || !grid) return null;
  const cell = zoneCell(grid, z.letter, z.number);
  if (!cell) return null;
  const runs = layout.runs.filter((r) => r.page === pageIndex);
  const r = radiusFor(label, medianSize(layout, pageIndex));
  const [cx0, cy0, cx1, cy1] = cell;
  // Keep inside the zone, a margin in from its edges (the border's labels sit on its outer edge).
  const mx = Math.max(r + 1, (cx1 - cx0) * 0.12);
  const my = Math.max(r + 1, (cy1 - cy0) * 0.12);
  const x0 = cx0 + mx;
  const x1 = cx1 - mx;
  const y0 = cy0 + my;
  const y1 = cy1 - my;
  const midX = (cx0 + cx1) / 2;
  const midY = (cy0 + cy1) / 2;
  const near = runs.filter(
    (run) =>
      Math.max(run.x0, run.x1) + run.size >= cx0 - r &&
      Math.min(run.x0, run.x1) - run.size <= cx1 + r &&
      Math.max(run.y0, run.y1) + run.size >= cy0 - r &&
      Math.min(run.y0, run.y1) - run.size <= cy1 + r,
  );
  const mine = others.filter((o) => o.page === pageIndex);
  const N = 9;
  let best: { x: number; y: number; score: number; mid: number } | null = null;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const x = x1 > x0 ? x0 + ((x1 - x0) * i) / (N - 1) : midX;
      const y = y1 > y0 ? y0 + ((y1 - y0) * j) / (N - 1) : midY;
      let score = Number.POSITIVE_INFINITY;
      for (const run of near) score = Math.min(score, distToRun(run, x, y) - r);
      for (const o of mine) score = Math.min(score, Math.hypot(o.x - x, o.y - y) - o.r - r);
      // Clear is clear: past 3 balloon radii, prefer the zone's middle.
      score = Math.min(score, 3 * r);
      const mid = Math.hypot(x - midX, y - midY);
      if (
        !best ||
        score > best.score + 1e-9 ||
        (Math.abs(score - best.score) <= 1e-9 && mid < best.mid)
      )
        best = { x, y, score, mid };
    }
  }
  if (!best) return null;
  return { label, page: pageIndex, x: round2(best.x), y: round2(best.y), r: round2(r) };
}

/** Where a glyph starts on the page, raised to half its height (the text's middle line). */
function glyphPoint(g: Glyph): { x: number; y: number } {
  const run = g.run;
  const t = g.at / Math.max(1, [...run.text].length);
  return {
    x: run.x0 + (run.x1 - run.x0) * t + (run.upX * run.size) / 2,
    y: run.y0 + (run.y1 - run.y0) * t + (run.upY * run.size) / 2,
  };
}

/** The balloon's centre: before the text's first glyph, along the text direction, clear of others. */
function place(
  label: string,
  g: Glyph,
  page: PdfPage,
  pageIndex: number,
  others: BalloonPlacement[],
): Omit<BalloonPlacement, "zone"> {
  const run = g.run;
  const n = Math.max(1, [...run.text].length);
  const t = g.at / n;
  const ox = run.x0 + (run.x1 - run.x0) * t;
  const oy = run.y0 + (run.y1 - run.y0) * t;
  const len = Math.hypot(run.x1 - run.x0, run.y1 - run.y0);
  // The text's reading direction; for an empty advance, perpendicular to "up".
  const dx = len > 0 ? (run.x1 - run.x0) / len : run.upY;
  const dy = len > 0 ? (run.y1 - run.y0) / len : -run.upX;
  const digitH = clamp(run.size * 0.9, 5, 10);
  const r = Math.max(digitH * 1.05, (label.length * digitH * 0.75) / 2 + digitH * 0.45);
  const gap = Math.max(1.5, run.size * 0.2);
  const homeX = ox - dx * (r + gap) + run.upX * run.size * 0.35;
  const homeY = oy - dy * (r + gap) + run.upY * run.size * 0.35;
  let x = homeX;
  let y = homeY;
  // Step back along the text's line (away from the text) until clear of the balloons already on
  // this page: stacked title-block lines then stagger instead of landing on the line above.
  for (let i = 0; i < 8; i++) {
    const clash = others.some(
      (o) => o.page === pageIndex && Math.hypot(o.x - x, o.y - y) < o.r + r + 0.5,
    );
    if (!clash) break;
    x -= dx * (2 * r + 1);
    y -= dy * (2 * r + 1);
  }
  const [bx0, by0, bx1, by1] = page.mediaBox;
  const lox = Math.min(bx0, bx1) + r + 1;
  const hix = Math.max(bx0, bx1) - r - 1;
  const loy = Math.min(by0, by1) + r + 1;
  const hiy = Math.max(by0, by1) - r - 1;
  const fx = lox < hix ? clamp(x, lox, hix) : x;
  const fy = loy < hiy ? clamp(y, loy, hiy) : y;
  const out: Omit<BalloonPlacement, "zone"> = {
    label,
    page: pageIndex,
    x: round2(fx),
    y: round2(fy),
    r: round2(r),
  };
  // A balloon pushed off its callout (staggered past the balloons already there, or pulled in at
  // the page's edge) gets a leader back to the callout, so the inspector can tell whose number it
  // is. The leader ends in the gap just before the text, at mid-height, so its dot hides no glyph.
  // A balloon moved less than one radius from where it would sit still touches its text: no leader.
  // A leader whose end is under the balloon itself would draw nothing, so none is kept.
  const lx = ox - dx * gap * 0.5 + run.upX * run.size * 0.35;
  const ly = oy - dy * gap * 0.5 + run.upY * run.size * 0.35;
  if (Math.hypot(fx - homeX, fy - homeY) > r && Math.hypot(fx - lx, fy - ly) > 1.5 * r) {
    out.leader = { x: round2(lx), y: round2(ly) };
  }
  return out;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const round2 = (v: number) => Math.round(v * 100) / 100;
const f = (v: number) => {
  const s = (Math.round(v * 1000) / 1000).toFixed(3).replace(/\.?0+$/, "");
  return s === "-0" ? "0" : s;
};

/** Stroke digits in a 0.6 x 1 box: polylines of [x, y] points. */
const DIGITS: Record<string, [number, number][][]> = {
  "0": [
    [
      [0, 0],
      [0.6, 0],
      [0.6, 1],
      [0, 1],
      [0, 0],
    ],
  ],
  "1": [
    [
      [0.12, 0.78],
      [0.32, 1],
      [0.32, 0],
    ],
    [
      [0.1, 0],
      [0.54, 0],
    ],
  ],
  "2": [
    [
      [0, 1],
      [0.6, 1],
      [0.6, 0.5],
      [0, 0.5],
      [0, 0],
      [0.6, 0],
    ],
  ],
  "3": [
    [
      [0, 1],
      [0.6, 1],
      [0.6, 0],
      [0, 0],
    ],
    [
      [0.12, 0.5],
      [0.6, 0.5],
    ],
  ],
  "4": [
    [
      [0.45, 0],
      [0.45, 1],
      [0, 0.35],
      [0.6, 0.35],
    ],
  ],
  "5": [
    [
      [0.6, 1],
      [0, 1],
      [0, 0.55],
      [0.6, 0.55],
      [0.6, 0],
      [0, 0],
    ],
  ],
  "6": [
    [
      [0.6, 1],
      [0, 1],
      [0, 0],
      [0.6, 0],
      [0.6, 0.5],
      [0, 0.5],
    ],
  ],
  "7": [
    [
      [0, 1],
      [0.6, 1],
      [0.18, 0],
    ],
  ],
  "8": [
    [
      [0, 0],
      [0.6, 0],
      [0.6, 1],
      [0, 1],
      [0, 0],
    ],
    [
      [0, 0.5],
      [0.6, 0.5],
    ],
  ],
  "9": [
    [
      [0, 0],
      [0.6, 0],
      [0.6, 1],
      [0, 1],
      [0, 0.5],
      [0.6, 0.5],
    ],
  ],
};

/** The content stream that draws one page's balloons, upright as the page is displayed. */
export function balloonStream(placements: BalloonPlacement[], rotate: number): string {
  const rad = (rotate * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // Four Bézier arcs make the circle (k = 0.5523 of the radius for the control points).
  const out: string[] = [];
  for (const p of placements) {
    if (!p.leader) continue;
    // The leader first, in page space (a line needs no turning), so the balloon covers its root.
    const dx = p.leader.x - p.x;
    const dy = p.leader.y - p.y;
    const len = Math.hypot(dx, dy);
    if (len <= p.r) continue;
    const ex = p.x + (dx / len) * p.r;
    const ey = p.y + (dy / len) * p.r;
    const d = Math.max(0.8, p.r * 0.14);
    const dk = 0.5523 * d;
    const { x: lx, y: ly } = p.leader;
    out.push(`q ${STROKE} RG ${STROKE} rg ${f(Math.max(0.4, p.r * 0.08))} w 1 J`);
    out.push(`${f(ex)} ${f(ey)} m ${f(lx)} ${f(ly)} l S`);
    out.push(
      `${f(lx + d)} ${f(ly)} m ${f(lx + d)} ${f(ly + dk)} ${f(lx + dk)} ${f(ly + d)} ${f(lx)} ${f(ly + d)} c ` +
        `${f(lx - dk)} ${f(ly + d)} ${f(lx - d)} ${f(ly + dk)} ${f(lx - d)} ${f(ly)} c ` +
        `${f(lx - d)} ${f(ly - dk)} ${f(lx - dk)} ${f(ly - d)} ${f(lx)} ${f(ly - d)} c ` +
        `${f(lx + dk)} ${f(ly - d)} ${f(lx + d)} ${f(ly - dk)} ${f(lx + d)} ${f(ly)} c f Q`,
    );
  }
  for (const p of placements) {
    const r = p.r;
    const k = 0.5523 * r;
    // Digit height: as tall as the circle allows, narrower labels first (0.6 wide, 0.75 apart).
    const h = Math.min(r, (1.5 * r) / (0.6 + 0.75 * (p.label.length - 1)));
    out.push(`q ${f(cos)} ${f(sin)} ${f(-sin)} ${f(cos)} ${f(p.x)} ${f(p.y)} cm`);
    out.push(`1 1 1 rg ${STROKE} RG ${f(Math.max(0.4, r * 0.11))} w`);
    out.push(
      `${f(r)} 0 m ${f(r)} ${f(k)} ${f(k)} ${f(r)} 0 ${f(r)} c ${f(-k)} ${f(r)} ${f(-r)} ${f(k)} ${f(-r)} 0 c ` +
        `${f(-r)} ${f(-k)} ${f(-k)} ${f(-r)} 0 ${f(-r)} c ${f(k)} ${f(-r)} ${f(r)} ${f(-k)} ${f(r)} 0 c B`,
    );
    const digitW = 0.6 * h;
    const advance = 0.75 * h;
    const total = digitW + advance * (p.label.length - 1);
    let x0 = -total / 2;
    const y0 = -h / 2;
    out.push(`${STROKE} RG ${f(Math.max(0.35, h * 0.13))} w 1 J 1 j`);
    for (const ch of p.label) {
      for (const poly of DIGITS[ch] ?? []) {
        out.push(
          poly
            .map(([px, py], i) => `${f(x0 + px * h)} ${f(y0 + py * h)} ${i === 0 ? "m" : "l"}`)
            .join(" "),
        );
      }
      x0 += advance;
    }
    out.push("S Q");
  }
  return out.join("\n");
}

/** The value span of `/Key` at the top level of a dictionary body: [start of key, end of value]. */
function keySpan(body: string, key: string): [number, number] | null {
  const re = new RegExp(`/${key}(?![A-Za-z0-9#])\\s*`, "g");
  for (let m = re.exec(body); m; m = re.exec(body)) {
    let d = 0;
    for (let i = 0; i < m.index; i++) {
      if (body[i] === "<" && body[i + 1] === "<") {
        d++;
        i++;
      } else if (body[i] === ">" && body[i + 1] === ">") {
        d--;
        i++;
      }
    }
    if (d !== 1) continue;
    const at = m.index + m[0].length;
    const ref = /^\d+\s+\d+\s+R(?![A-Za-z])/.exec(body.slice(at, at + 32));
    if (ref) return [m.index, at + ref[0].length];
    if (body[at] === "[") return [m.index, at + balanced(body, at, "[", "]").length];
    return null;
  }
  return null;
}

/** "n g R" references in a string, kept as written (generation included). */
const refStrings = (s: string) => [...s.matchAll(/\d+\s+\d+\s+R(?![A-Za-z])/g)].map((m) => m[0]);

interface TrailerInfo {
  /** Offset of the last cross-reference section (startxref). */
  prev: number;
  /** True when that section is a cross-reference stream (PDF 1.5+). */
  stream: boolean;
  size: number;
  root: string;
  info: string | null;
  id: string | null;
}

/** The latest trailer: classic `trailer << >>` or the dictionary of a cross-reference stream. */
function trailerOf(text: string, head: number): TrailerInfo | null {
  const sx = [...text.matchAll(/startxref\s+(\d+)/g)].at(-1);
  if (!sx?.[1]) return null;
  const prev = Number(sx[1]);
  const at = head + prev;
  const here = text.slice(at, at + 64);
  let dict: string;
  let stream = false;
  if (/^\s*xref\b/.test(here)) {
    const t = text.indexOf("trailer", at);
    if (t < 0) return null;
    const open = text.indexOf("<<", t);
    if (open < 0) return null;
    dict = balanced(text, open, "<<", ">>");
  } else if (/^\s*\d+\s+\d+\s+obj\b/.test(here)) {
    const open = text.indexOf("<<", at);
    if (open < 0) return null;
    dict = balanced(text, open, "<<", ">>");
    if (!/\/Type\s*\/XRef(?![A-Za-z0-9#])/.test(dict)) return null;
    stream = true;
  } else return null;
  const size = Number(/\/Size\s+(\d+)/.exec(dict)?.[1] ?? 0);
  const root = /\/Root\s+(\d+\s+\d+\s+R)/.exec(dict)?.[1];
  if (!size || !root) return null;
  const info = /\/Info\s+(\d+\s+\d+\s+R)/.exec(dict)?.[1] ?? null;
  const idAt = keySpan(dict, "ID");
  const id = idAt ? dict.slice(idAt[0], idAt[1]).replace(/^\/ID\s*/, "") : null;
  return { prev, stream, size, root, info, id };
}

/**
 * A PDF text string for any text (PDF 32000-1, 7.9.2.2): UTF-16BE with its byte order mark, as a
 * hex string, so no character typed into the title (a parenthesis, a backslash) can end it early.
 */
export function pdfTextString(s: string): string {
  let hex = "FEFF";
  for (let i = 0; i < s.length; i++)
    hex += s.charCodeAt(i).toString(16).padStart(4, "0").toUpperCase();
  return `<${hex}>`;
}

/**
 * A dictionary's inner text with the top-level `/Key value` entry removed, the value read as a
 * literal string (balanced parentheses, backslash escapes), a hex string, a name, a number, a
 * reference, an array or a dictionary. Unchanged when the key is not there.
 */
export function withoutKey(inner: string, key: string): string {
  let i = 0;
  const n = inner.length;
  const skipWs = () => {
    while (i < n && /\s/.test(inner[i] as string)) i++;
  };
  // Skips one value starting at i.
  const value = (): void => {
    skipWs();
    const c = inner[i];
    if (c === "(") {
      let d = 0;
      for (; i < n; i++) {
        const ch = inner[i];
        if (ch === "\\") i++;
        else if (ch === "(") d++;
        else if (ch === ")" && --d === 0) {
          i++;
          return;
        }
      }
    } else if (c === "<" && inner[i + 1] === "<") {
      i += 2;
      for (skipWs(); i < n && !(inner[i] === ">" && inner[i + 1] === ">"); skipWs()) {
        if (inner[i] === "/") name();
        else {
          i++;
          continue;
        }
        value();
      }
      i += 2;
    } else if (c === "<") {
      const end = inner.indexOf(">", i);
      i = end < 0 ? n : end + 1;
    } else if (c === "[") {
      i++;
      for (skipWs(); i < n && inner[i] !== "]"; skipWs()) value();
      i++;
    } else if (c === "/") name();
    else {
      const ref = /^\d+\s+\d+\s+R(?![A-Za-z])/.exec(inner.slice(i, i + 32));
      if (ref) i += ref[0].length;
      else while (i < n && !/[\s/<>[\]()]/.test(inner[i] as string)) i++;
    }
  };
  const name = (): string => {
    const start = i++;
    while (i < n && !/[\s/<>[\]()%{}]/.test(inner[i] as string)) i++;
    return inner.slice(start + 1, i);
  };
  for (skipWs(); i < n; skipWs()) {
    if (inner[i] !== "/") return inner;
    const start = i;
    const k = name();
    value();
    if (k === key) return `${inner.slice(0, start)}${inner.slice(i)}`;
  }
  return inner;
}

const encodeLatin1 = (s: string) => {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
  return out;
};

/** The generation number a plain object was written with (0 for one in an object stream). */
function generationOf(text: string, num: number): number {
  const all = [...text.matchAll(new RegExp(`(?:^|[\\s>\\]])${num}\\s+(\\d+)\\s+obj\\b`, "g"))];
  return Number(all.at(-1)?.[1] ?? 0);
}

export interface BalloonedPdf extends BalloonResult {
  pdf: Uint8Array;
}

/**
 * The drawing with balloons appended as an incremental update. Null when the file is not a PDF the
 * reader can parse or update (encrypted, no trailer); `placements` empty when nothing was found.
 */
export async function balloonPdf(
  bytes: Uint8Array,
  draft: CharacteristicDraft,
  opts: BalloonOptions = {},
): Promise<BalloonedPdf | null> {
  const layout = await readPdfLayout(bytes);
  if (!layout) return null;
  const text = latin1(bytes);
  const head = text.indexOf("%PDF-");
  const trailer = trailerOf(text, head);
  if (!trailer) return null;
  const result = placeBalloons(layout, draft, opts);
  if (result.placements.length === 0) return { pdf: bytes, ...result };

  const byPage = new Map<number, BalloonPlacement[]>();
  for (const p of result.placements) byPage.set(p.page, [...(byPage.get(p.page) ?? []), p]);

  let next = trailer.size;
  const chunks: string[] = [];
  // Offsets are from %PDF- (the file's own offsets are, too, when bytes precede it).
  let pos = bytes.length - head;
  const lead = /[\r\n]$/.test(text.slice(-1)) ? "" : "\n";
  chunks.push(lead);
  pos += lead.length;
  const entries: { num: number; gen: number; off: number }[] = [];
  const write = (num: number, gen: number, body: string) => {
    entries.push({ num, gen, off: pos });
    const s = `${num} ${gen} obj\n${body}\nendobj\n`;
    chunks.push(s);
    pos += s.length;
  };
  const stream = (num: number, content: string) =>
    write(num, 0, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);

  const open = next++;
  stream(open, "q");
  for (const [pageIndex, placements] of byPage) {
    const page = layout.pages[pageIndex];
    if (!page) continue;
    const body = layout.objects.get(page.num)?.body?.trim();
    if (!body?.startsWith("<<")) continue;
    const span = keySpan(body, "Contents");
    if (!span) continue;
    const value = body.slice(span[0], span[1]).replace(/^\/Contents\s*/, "");
    let refs = refStrings(value);
    if (!value.startsWith("[")) {
      // A reference: to the one stream, or to an array of streams.
      const target = layout.objects.get(Number(/^\d+/.exec(value)?.[0]));
      if (target && !target.stream) refs = refStrings(target.body);
    }
    const draw = next++;
    stream(draw, `Q\n${balloonStream(placements, page.rotate)}`);
    const contents = `/Contents [${open} 0 R ${refs.join(" ")} ${draw} 0 R]`;
    write(
      page.num,
      generationOf(text, page.num),
      body.slice(0, span[0]) + contents + body.slice(span[1]),
    );
  }

  let info = trailer.info;
  const title = opts.title?.trim();
  if (title) {
    const num = info ? Number(/^\d+/.exec(info)?.[0]) : null;
    const body = num != null ? layout.objects.get(num)?.body?.trim() : undefined;
    const dict = body?.startsWith("<<") ? body : null;
    const kept = dict ? withoutKey(dict.slice(2, -2), "Title").trim() : "";
    const entries = `/Title ${pdfTextString(title)}${kept ? ` ${kept}` : ""}`;
    // The drawing's own Info object is replaced in place when it could be read; otherwise a new one.
    const n = dict && num != null ? num : next++;
    write(n, dict && num != null ? generationOf(text, n) : 0, `<< ${entries} >>`);
    info = `${n} ${dict && num != null ? generationOf(text, n) : 0} R`;
  }

  const xrefAt = pos;
  const extra = `${info ? ` /Info ${info}` : ""}${trailer.id ? ` /ID ${trailer.id}` : ""}`;
  if (trailer.stream) {
    // A cross-reference stream for an update to a file that uses them (PDF 32000-1, 7.5.8):
    // W [1 4 2], uncompressed, its own entry included.
    const self = next++;
    entries.push({ num: self, gen: 0, off: xrefAt });
    const sorted = [...entries].sort((a, b) => a.num - b.num);
    const index: string[] = [];
    const data: number[] = [];
    for (const e of sorted) {
      index.push(`${e.num} 1`);
      data.push(
        1,
        (e.off >>> 24) & 0xff,
        (e.off >>> 16) & 0xff,
        (e.off >>> 8) & 0xff,
        e.off & 0xff,
      );
      data.push((e.gen >>> 8) & 0xff, e.gen & 0xff);
    }
    const raw = String.fromCharCode(...data);
    const s =
      `${self} 0 obj\n<< /Type /XRef /Size ${next} /Root ${trailer.root}${extra} /Prev ${trailer.prev} ` +
      `/Index [${index.join(" ")}] /W [1 4 2] /Length ${raw.length} >>\nstream\n${raw}\nendstream\nendobj\n` +
      `startxref\n${xrefAt}\n%%EOF\n`;
    chunks.push(s);
  } else {
    const sorted = [...entries].sort((a, b) => a.num - b.num);
    const rows = sorted
      .map(
        (e) =>
          `${e.num} 1\n${String(e.off).padStart(10, "0")} ${String(e.gen).padStart(5, "0")} n\r\n`,
      )
      .join("");
    chunks.push(
      `xref\n${rows}trailer\n<< /Size ${next} /Root ${trailer.root}${extra} /Prev ${trailer.prev} >>\n` +
        `startxref\n${xrefAt}\n%%EOF\n`,
    );
  }
  const tail = encodeLatin1(chunks.join(""));
  const pdf = new Uint8Array(bytes.length + tail.length);
  pdf.set(bytes, 0);
  pdf.set(tail, bytes.length);
  return { pdf, ...result };
}

/** Drafts the list from the drawing's text (as the CSV does) and balloons the PDF to match it. */
export async function balloonDrawing(
  bytes: Uint8Array,
  drawingText: string,
  opts: BalloonOptions = {},
) {
  return balloonPdf(bytes, draftCharacteristics(drawingText), opts);
}
