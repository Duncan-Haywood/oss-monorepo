// A GC's schedule read from the PDF it prints (Primavera P6's "Print" of a layout, Microsoft
// Project's "Print" or "Save as PDF", a lookahead exported from Excel), into the same activities the
// P6 .xer import offers (src/shared/schedule-xer.ts), so a sub who is only ever sent the PDF can still
// tick their activities onto the job. Read in the browser: the file never leaves it.
//
// What is read, and how:
// - The table: the first line on a page that names an activity (or task) name column, a start and a
//   finish is the header. A two-line header ("Activity" over "ID") is read as one. Recognised
//   columns: ID (Activity ID, Task ID, Unique ID, ID), name (Activity Name, Task Name, Description),
//   duration, start, finish, percent complete and predecessors. Columns a layout adds that are not
//   recognised (Total Float, Resource Names) are ignored. The Gantt bars and their labels to the right
//   of the table are past the last column and are left out.
// - A cell's text goes by what it is and where it sits: a date goes to the nearer of the start and
//   finish columns; other text to the column it starts in, and a long name that runs on under the
//   duration column stays with the name.
// - Rows: a line with dates and an ID is an activity. A line with dates but no ID, where the layout
//   has an ID column, is a WBS band (P6 groups activities under bands with summary dates): its text
//   is the WBS of the activities below it. A line with neither, right under an activity, is the rest
//   of a wrapped name; further away, it is a band.
// - Dates: 12-Mar-26 (P6's default), 12-Mar-2026, Mar 12, 2026, 3/12/26 or Thu 3/12/26 (US month
//   first, as Microsoft Project prints it), 2026-03-12. P6 marks an actual date with "A" and a
//   constrained one with "*"; both are read and the mark dropped.
// - Percent complete: the column's figure when the layout prints one. Otherwise 100 when both dates
//   are actual, 1 when only the start is (so a started activity never reads as a late start; the
//   notes say the percent was not printed), else 0.
// - Milestones: a duration of 0, or a row with one date printed.
// - Predecessors, when the layout prints them: "3FS+2 days, 4, 5SS" (Project) or "A1000, A1010" (P6),
//   each to an ID on the sheet; weeks are 5 workdays and a lag in elapsed days is kept as workdays.
// - The data date: "Data Date" followed by a date anywhere on the sheet (P6 prints it in the title
//   block).
//
// What a PDF cannot say is never guessed: a scan with no text layer, or a sheet with no header the
// reader recognises, ends with a message that says to ask the GC for the .xer or a PDF of the table.

import { PdfUnreadable } from "./pdf/reader";
import { extractText, type PdfText, type TextRun } from "./pdf/text";
import type { XerActivity, XerLink, XerLinkType, XerScheduleRead } from "./schedule-xer";

/** The longest name kept, as the schedule's form allows. */
const MAX_NAME = 300;
/** The longest ID kept, as the import's schema allows. */
const MAX_CODE = 100;

type Col = "id" | "name" | "duration" | "start" | "finish" | "percent" | "predecessors";

interface Cell {
  x0: number;
  x1: number;
  text: string;
}
interface Line {
  y: number;
  size: number;
  runs: Cell[];
}
interface Column {
  col: Col;
  x0: number;
  x1: number;
}

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};
const WEEKDAY = /^(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\.?,?$/i;

function isoOf(y: number, m: number, d: number): string | null {
  const year = y < 100 ? 2000 + y : y;
  if (year < 1990 || year > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const iso = `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  // Date.parse rolls 30 February over to 2 March, so round-trip it.
  const t = Date.parse(`${iso}T00:00:00Z`);
  return Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== iso ? null : iso;
}

export interface PdfDay {
  iso: string;
  /** P6's "A": the date is the actual one. */
  actual: boolean;
}

/**
 * A printed schedule date, with P6's marks: "12-Mar-26 A", "05-Apr-26*", "Thu 3/12/26",
 * "Mar 12, 2026", "2026-03-12". Anything else is null.
 */
export function pdfDay(text: string): PdfDay | null {
  let s = text.trim();
  let actual = false;
  const mark = /\s*([A*]{1,2})$/.exec(s);
  if (mark && /\d$/.test(s.slice(0, mark.index))) {
    actual = (mark[1] as string).includes("A");
    s = s.slice(0, mark.index);
  }
  s = s.replace(/^(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)\.?,?\s+/i, "");
  let m = /^(\d{1,2})[-\s]?([A-Za-z]{3,4})[-\s]?(\d{2}|\d{4})$/.exec(s);
  if (m) {
    const mon = MONTHS[(m[2] as string).toLowerCase()];
    const iso = mon ? isoOf(Number(m[3]), mon, Number(m[1])) : null;
    return iso ? { iso, actual } : null;
  }
  m = /^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4}|'\d{2})$/.exec(s);
  if (m) {
    const mon = MONTHS[(m[1] as string).toLowerCase().slice(0, 3)];
    const iso = mon ? isoOf(Number((m[3] as string).replace("'", "")), mon, Number(m[2])) : null;
    return iso ? { iso, actual } : null;
  }
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(s);
  if (m) {
    const iso = isoOf(Number(m[3]), Number(m[1]), Number(m[2]));
    return iso ? { iso, actual } : null;
  }
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) {
    const iso = isoOf(Number(m[1]), Number(m[2]), Number(m[3]));
    return iso ? { iso, actual } : null;
  }
  return null;
}

/** A printed duration in workdays: "5", "5d", "5 days", "2w", "0 mons" is not read; null if none. */
export function pdfDuration(text: string): number | null {
  const m =
    /^(\d+(?:\.\d+)?)\s*(d|ds|day|days|wd|wds|w|wk|wks|week|weeks|ed|edays|h|hr|hrs)?\??$/i.exec(
      text.trim(),
    );
  if (!m) return null;
  const n = Number(m[1]);
  const unit = (m[2] ?? "d").toLowerCase();
  if (unit.startsWith("w")) return n * 5;
  if (unit.startsWith("h")) return n / 8;
  return n;
}

/** The column a header label names, or null. */
export function headerColumn(label: string): Col | null {
  const s = label
    .toLowerCase()
    .replace(/[^a-z%]+/g, " ")
    .trim();
  if (/^(?:activity id|act id|task id|unique id|id|activity code|task code)$/.test(s)) return "id";
  if (/^(?:activity name|task name|name|activity description|description|task|activity)$/.test(s))
    return "name";
  if (/^(?:original duration|orig dur|orig duration|duration|dur|od|planned duration)$/.test(s))
    return "duration";
  if (/^(?:start|start date|early start|planned start|forecast start)$/.test(s)) return "start";
  if (/^(?:finish|finish date|end|end date|early finish|planned finish|forecast finish)$/.test(s))
    return "finish";
  if (/(?:^|\s)(?:% complete|% comp|percent complete|complete %|%)$/.test(s)) return "percent";
  if (/^(?:predecessors|predecessor|preds)$/.test(s)) return "predecessors";
  return null;
}

/** Runs on one baseline as a line, left to right; runs a hair apart are joined into one cell. */
function toLines(runs: readonly TextRun[]): Line[] {
  const sorted = [...runs].filter((r) => r.text.trim()).sort((a, b) => a.y - b.y || a.x0 - b.x0);
  const groups: TextRun[][] = [];
  let cur: TextRun[] = [];
  let y = Number.NEGATIVE_INFINITY;
  for (const r of sorted) {
    if (cur.length && Math.abs(r.y - y) > 0.3 * r.size) {
      groups.push(cur);
      cur = [];
    }
    if (!cur.length) y = r.y;
    cur.push(r);
  }
  if (cur.length) groups.push(cur);
  return groups.map((g) => {
    const byX = [...g].sort((a, b) => a.x0 - b.x0);
    const cells: Cell[] = [];
    for (const r of byX) {
      const prev = cells[cells.length - 1];
      // A space's width or less: the same phrase ("Thu" "3/12/26", "Rough" "in", a kerned pair).
      if (prev && r.x0 - prev.x1 < 0.35 * r.size) {
        const gap = r.x0 - prev.x1 > 0.1 * r.size ? " " : "";
        prev.text = `${prev.text}${gap}${r.text}`.replace(/\s+/g, " ");
        prev.x1 = Math.max(prev.x1, r.x1);
      } else cells.push({ x0: r.x0, x1: r.x1, text: r.text.replace(/\s+/g, " ").trim() });
    }
    return {
      y: g.reduce((a, r) => a + r.y, 0) / g.length,
      size: Math.max(...g.map((r) => r.size)),
      runs: cells.filter((c) => c.text),
    };
  });
}

/** The header's columns, from one line or two stacked ("Activity" over "ID"); null if not one. */
function headerOf(lines: readonly Line[], i: number): { columns: Column[]; used: number } | null {
  const one = lines[i] as Line;
  const tries: Line[][] = [[one]];
  const next = lines[i + 1];
  if (next && next.y - one.y < 1.6 * one.size) tries.push([one, next]);
  const third = lines[i + 2];
  if (next && third && third.y - one.y < 2.8 * one.size) tries.push([one, next, third]);
  let best: { columns: Column[]; used: number } | null = null;
  for (const t of tries) {
    // Labels stacked over each other are one label, top line first.
    const labels: Cell[] = [];
    for (const l of t)
      for (const c of l.runs) {
        const over = labels.find((b) => c.x0 < b.x1 + 2 && c.x1 > b.x0 - 2);
        if (over) {
          over.text = `${over.text} ${c.text}`;
          over.x0 = Math.min(over.x0, c.x0);
          over.x1 = Math.max(over.x1, c.x1);
        } else labels.push({ ...c });
      }
    const columns: Column[] = [];
    for (const b of labels) {
      const col = headerColumn(b.text);
      if (col && !columns.some((c) => c.col === col)) columns.push({ col, x0: b.x0, x1: b.x1 });
    }
    const has = (c: Col) => columns.some((x) => x.col === c);
    if (!has("name") || !has("start") || !has("finish")) continue;
    if (!best || columns.length > best.columns.length)
      best = { columns: columns.sort((a, b) => a.x0 - b.x0), used: t.length };
  }
  return best;
}

const DATE_COLS = new Set<Col>(["start", "finish"]);
const TEXT_COLS = new Set<Col>(["id", "name", "predecessors"]);

/** Each cell of a data line put in its column; text past the last column (the Gantt) is dropped. */
function placeLine(line: Line, columns: readonly Column[]): Map<Col, string[]> {
  const out = new Map<Col, string[]>();
  const put = (c: Col, t: string) => out.set(c, [...(out.get(c) ?? []), t]);
  // Edges: halfway between one header label's right and the next one's left.
  const lefts = columns.map((c, j) =>
    j === 0 ? Number.NEGATIVE_INFINITY : ((columns[j - 1] as Column).x1 + c.x0) / 2,
  );
  const last = columns[columns.length - 1] as Column;
  const right = last.x1 + Math.max(24, 2 * line.size);
  const at = (x: number) => {
    for (let j = columns.length - 1; j >= 0; j--) if (x >= (lefts[j] as number)) return j;
    return 0;
  };
  let skipNext = false;
  for (const [k, cell] of line.runs.entries()) {
    if (skipNext) {
      skipNext = false;
      continue;
    }
    if (cell.x0 > right) continue;
    let text = cell.text;
    // P6's actual mark drawn as a cell of its own right after the date.
    const after = line.runs[k + 1];
    if (
      after &&
      /^[A*]{1,2}$/.test(after.text) &&
      pdfDay(text) &&
      after.x0 - cell.x1 < 2 * line.size
    ) {
      text = `${text} ${after.text}`;
      skipNext = true;
    }
    // A weekday drawn apart from its date ("Thu" then "3/12/26").
    if (WEEKDAY.test(text) && after && pdfDay(after.text)) continue;
    const mid = (cell.x0 + cell.x1) / 2;
    if (pdfDay(text)) {
      const dates = columns.filter((c) => DATE_COLS.has(c.col));
      const near = dates.reduce((a, b) =>
        Math.abs((a.x0 + a.x1) / 2 - mid) <= Math.abs((b.x0 + b.x1) / 2 - mid) ? a : b,
      );
      put(near.col, text);
      continue;
    }
    let j = at(cell.x0 + 0.5);
    const col = (columns[j] as Column).col;
    const numeric = /^[\d.,%\s]+[a-z]*\??$/i.test(text);
    // Words of a long name running on under the duration or date columns stay with the name.
    if (!TEXT_COLS.has(col) && !numeric) {
      while (j > 0 && !TEXT_COLS.has((columns[j] as Column).col)) j--;
    }
    // A figure starting left of a right-aligned number column's edge: its middle decides.
    if (numeric && TEXT_COLS.has(col) && col !== "predecessors") {
      const k2 = at(mid);
      if (!TEXT_COLS.has((columns[k2] as Column).col)) j = k2;
    }
    put((columns[j] as Column).col, text);
  }
  return out;
}

// A link with its type, and a lag only after the type ("3FS+2 days", "P-1000SS+2"), or a bare ID
// ("E-1000", whose hyphen is not a lead).
const TYPED_LINK =
  /^([A-Za-z0-9][A-Za-z0-9._\-/]*?)(FS|SS|FF|SF)(?:\s*([+-])\s*(\d+(?:\.\d+)?)\s*([a-z]*)\??)?$/;
const BARE_LINK = /^[A-Za-z0-9][A-Za-z0-9._\-/]*$/;

/** A predecessors cell: "3FS+2 days, 4, 5SS" or "A1000, A1010". Unreadable parts are dropped. */
export function pdfLinks(text: string): XerLink[] {
  const out: XerLink[] = [];
  for (const raw of text.split(/[,;]\s*/)) {
    const part = raw.trim();
    const m = TYPED_LINK.exec(part);
    if (m) {
      let lag = 0;
      if (m[4]) {
        const unit = (m[5] ?? "d").toLowerCase();
        const n = Number(m[4]) * (unit.startsWith("w") ? 5 : unit.startsWith("h") ? 1 / 8 : 1);
        lag = Math.round(m[3] === "-" ? -n : n);
      }
      out.push({
        code: (m[1] as string).slice(0, MAX_CODE),
        type: m[2] as XerLinkType,
        lagDays: lag,
      });
    } else if (BARE_LINK.test(part)) {
      out.push({ code: part.slice(0, MAX_CODE), type: "FS", lagDays: 0 });
    }
  }
  return out;
}

/** An activity read from a printed sheet: the .xer shape, plus whether its percent was printed. */
export interface PdfActivity extends XerActivity {
  /** False when the sheet has no percent column and the figure was set from the "A" marks. */
  percentPrinted: boolean;
}

export type PdfScheduleRead =
  | (Extract<XerScheduleRead, { ok: true }> & {
      activities: PdfActivity[];
      /** The pages a header was found on. */
      pages: number[];
      /** The columns the header named, left to right. */
      columns: Col[];
    })
  | { ok: false; error: string };

/** A short, stable ID for an activity printed without one: its name, so a later sheet matches. */
function codeFromName(name: string): string {
  return `PDF ${name.toLowerCase().replace(/\s+/g, " ").trim()}`.slice(0, MAX_CODE);
}

const NOT_A_SCHEDULE =
  "No schedule table found: the reader looks for a header with an activity or task name, a start and a finish. Ask the GC for the P6 .xer export, or a PDF of the schedule's table";

/** Reads the activities of a printed schedule from its text. */
export function scheduleFromText(text: PdfText, name = "Schedule PDF"): PdfScheduleRead {
  if (text.pages.every((p) => p.runs.length === 0))
    return {
      ok: false,
      error:
        "The PDF has no text to read (a scan or a picture of the schedule). Ask the GC for the P6 .xer export, or a PDF printed from the scheduling program",
    };
  const activities: PdfActivity[] = [];
  const pages: number[] = [];
  const seen = new Set<string>();
  let columns: Column[] | null = null;
  let dataDate: string | null = null;
  let skippedSummary = 0;
  let skippedNoDates = 0;
  // The bands above the current row, outermost first; a band indented less closes the deeper ones.
  let bands: { x0: number; name: string }[] = [];
  const band = (line: Line, name: string) => {
    const x0 = Math.min(...line.runs.map((c) => c.x0));
    bands = bands.filter((b) => b.x0 < x0 - 1);
    if (name) bands.push({ x0, name: name.slice(0, 100) });
  };
  const wbsNow = () =>
    bands.length
      ? bands
          .map((b) => b.name)
          .join(" / ")
          .slice(0, 300)
      : null;
  for (const page of text.pages) {
    const lines = toLines(page.runs);
    // The data date, from the title block.
    for (const l of lines) {
      const joined = l.runs.map((c) => c.text).join(" ");
      const m = /data\s*date:?\s*(.+)$/i.exec(joined);
      if (!dataDate && m) {
        const words = (m[1] as string).split(/\s+/);
        for (let n = Math.min(4, words.length); n >= 1 && !dataDate; n--) {
          const d = pdfDay(words.slice(0, n).join(" "));
          if (d) dataDate = d.iso;
        }
      }
    }
    let start = -1;
    for (let i = 0; i < lines.length; i++) {
      const h = headerOf(lines, i);
      if (h) {
        columns = h.columns;
        start = i + h.used;
        break;
      }
    }
    // A later page with no header of its own (a header printed once) keeps the first page's columns.
    if (start < 0) {
      if (!columns) continue;
      start = 0;
    }
    const cols = columns as Column[];
    pages.push(page.page);
    const hasId = cols.some((c) => c.col === "id");
    let prev: { act: PdfActivity | null; y: number; size: number } | null = null;
    for (const line of lines.slice(start)) {
      const cells = placeLine(line, cols);
      if (cells.size === 0) continue;
      const joined = (c: Col) => (cells.get(c) ?? []).join(" ").trim();
      const id = joined("id");
      const nameText = joined("name");
      const days = [...(cells.get("start") ?? []), ...(cells.get("finish") ?? [])];
      const startDay = pdfDay(joined("start"));
      const finishDay = pdfDay(joined("finish"));
      const anyDate = days.some((d) => pdfDay(d));
      // Page furniture: "Page 2 of 3", a printed-on date line with nothing in the table's columns.
      if (/^page\s+\d+(\s+of\s+\d+)?$/i.test([...cells.values()].flat().join(" ").trim())) continue;
      if (!anyDate) {
        const words = [id, nameText].filter(Boolean).join(" ");
        if (!words) continue;
        const close = prev && line.y - prev.y < 1.5 * prev.size;
        if (prev?.act && close && !id && nameText) {
          prev.act.name = `${prev.act.name} ${nameText}`.slice(0, MAX_NAME);
          prev = { act: prev.act, y: line.y, size: prev.size };
          continue;
        }
        if (hasId && !id) {
          band(line, nameText);
          prev = { act: null, y: line.y, size: line.size };
          continue;
        }
        skippedNoDates++;
        prev = { act: null, y: line.y, size: line.size };
        continue;
      }
      if (hasId && !id) {
        // A band with its summary dates: the WBS of what follows.
        band(line, nameText);
        skippedSummary++;
        prev = { act: null, y: line.y, size: line.size };
        continue;
      }
      const s = startDay ?? finishDay;
      const f = finishDay ?? startDay;
      if (!s || !f) {
        skippedNoDates++;
        continue;
      }
      const name = (nameText || id).slice(0, MAX_NAME);
      const code = (id || codeFromName(name)).slice(0, MAX_CODE);
      const dur = pdfDuration(joined("duration"));
      const milestone = dur === 0 || !startDay || !finishDay;
      const pctText = joined("percent").replace(/%/g, "").trim();
      const pctNum = pctText ? Number(pctText) : Number.NaN;
      let percentComplete: number;
      let percentPrinted = true;
      if (Number.isFinite(pctNum)) percentComplete = Math.min(100, Math.max(0, Math.round(pctNum)));
      else {
        percentPrinted = false;
        const startedA = (startDay ?? finishDay)?.actual ?? false;
        const doneA = (finishDay ?? startDay)?.actual ?? false;
        percentComplete = doneA && startedA ? 100 : startedA ? 1 : 0;
      }
      const act: PdfActivity = {
        code,
        name,
        wbs: wbsNow(),
        milestone,
        startOn: s.iso,
        finishOn: [s.iso, f.iso].sort()[1] as string, // the later of two ISO days
        percentComplete,
        percentPrinted,
        predecessors: pdfLinks(joined("predecessors")),
      };
      prev = { act: null, y: line.y, size: line.size };
      // An ID repeated (a row printed on two pages) keeps the first.
      if (seen.has(code)) continue;
      seen.add(code);
      activities.push(act);
      prev = { act, y: line.y, size: line.size };
    }
  }
  if (!columns) return { ok: false, error: NOT_A_SCHEDULE };
  if (activities.length === 0)
    return {
      ok: false,
      error: `The schedule's header was found on page ${pages[0] ?? 1}, but no activity under it had a start or finish date the reader knows (12-Mar-26, 3/12/26, Mar 12, 2026 or 2026-03-12)`,
    };
  activities.sort(
    (a, b) => a.startOn.localeCompare(b.startOn) || a.code.localeCompare(b.code, "en"),
  );
  const project = { projId: "pdf", shortName: name, activityCount: activities.length, dataDate };
  return {
    ok: true,
    projects: [project],
    project,
    activities,
    skippedSummary,
    skippedNoDates,
    pages,
    columns: (columns as Column[]).map((c) => c.col),
  };
}

/** Reads the bytes of a schedule PDF; a file that is not one comes back as `ok: false` in words. */
export async function readPdfSchedule(bytes: Uint8Array, name?: string): Promise<PdfScheduleRead> {
  let text: PdfText;
  try {
    text = await extractText(bytes);
  } catch (err) {
    if (err instanceof PdfUnreadable) return { ok: false, error: err.message };
    return { ok: false, error: err instanceof Error ? err.message : "The file could not be read" };
  }
  return scheduleFromText(text, name);
}
