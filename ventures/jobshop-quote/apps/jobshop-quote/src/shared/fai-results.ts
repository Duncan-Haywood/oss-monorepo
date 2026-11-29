// First article results: what the inspector enters against the drafted Form 3 characteristic list
// (shared/fai-characteristics.ts), and the accept / reject each entry earns.
//
// Why: after listing the characteristics, the inspector measures each one and writes the result on
// Form 3. Judging a measured value against its limits is arithmetic a person can slip on at row 140
// of 200, and a reject without a nonconformance number is a report the customer sends back. This
// does the arithmetic and says what is still open; it never fills a result in.
//
// Rules (a draft for a person to sign, not a verdict on the part):
//   value rows       every number in the result must fall within the row's limits (inclusive, to
//                    1e-9); "1.2502 1.2498" (several readings) rejects if any one is outside. A
//                    missing lower limit (surface finish) means only the maximum is checked.
//   accept/reject    the result must say accept or reject in so many words (accept, ok, pass,
//                    conforms; reject, fail, nc, nonconforming); anything else stays open.
//   either kind      a value row the inspector judges in words ("accept" on a gauge check) takes
//                    their word, and the reason says the limits were not checked.
//   reject           needs a nonconformance number before the sheet counts as complete.
//   not applicable   a drafted row the inspector marks as not a characteristic (a false read from
//                    the text) is left out of the counts and printed as such, never deleted.
//   several parts    a sheet can list up to MAX_PARTS parts by serial number (a PO that asks for
//                    the first three pieces measured, a part off a multi-cavity or multi-fixture
//                    setup). Each part gets its own result per row and is judged by the rules above;
//                    the row rejects when any part rejects (naming the part), stays open while any
//                    part has no result. Each rejecting part needs a nonconformance number: its own
//                    (`partNcr`), or the row's, which stands for every part without one.

import { z } from "zod";
import {
  type Characteristic,
  type CharacteristicKind,
  MAX_CHARACTERISTICS,
} from "./fai-characteristics";
import {
  MAX_PARTS,
  type PartSummary,
  partCount,
  partLabel,
  partNcr,
  partResult,
} from "./fai-parts";

export const MAX_RESULT_LENGTH = 200;
export const MAX_FIELD_LENGTH = 100;
export const MAX_REQUIREMENT_LENGTH = 300;
export const MAX_ADDED_ROWS = 200;
const EPS = 1e-9;

export {
  MAX_PARTS,
  type PartSummary,
  partCount,
  partLabel,
  partNcr,
  partResult,
  summariseParts,
} from "./fai-parts";

/** What the inspector writes on one row (Form 3's blank columns). */
export interface FaiEntry {
  /** Drawing zone or sheet/view, e.g. "B3". */
  location?: string;
  /** Key characteristic designator, e.g. "KC". */
  designator?: string;
  /** The measured value(s), or accept / reject: the first (or only) part's. */
  result?: string;
  /**
   * With several parts on the sheet: the results of parts 2, 3, … in the sheet's `parts` order
   * (index 0 is part 2). Absent or shorter than the parts list means those parts are still open.
   */
  more?: string[];
  /** Designed or qualified tooling used, e.g. a gauge number. */
  tooling?: string;
  /**
   * Nonconformance report number, required on a reject. With several parts it is the row's number,
   * standing for every rejecting part that has none of its own in `partNcr`.
   */
  ncr?: string;
  /**
   * With several parts: each part's own nonconformance number, in the sheet's `parts` order (index
   * 0 is part 1). A part with none here falls back to the row's `ncr`.
   */
  partNcr?: string[];
  /** True when this drafted row is not a characteristic (a false read); kept, not counted. */
  notApplicable?: boolean;
  /**
   * Where the inspector clicked on the drawing for this row's balloon: 0-based page and the point in
   * the page's PDF user space (points). The balloon is drawn there instead of where the text is.
   */
  at?: { page: number; x: number; y: number };
}

/** A characteristic the draft missed, added by the inspector (numbered after the draft's rows). */
export interface FaiAddedRow {
  requirement: string;
  lower: number | null;
  upper: number | null;
  unit: string | null;
  record: "value" | "accept/reject";
}

export type Verdict = "accept" | "reject" | "open" | "n/a";

export interface Judgement {
  verdict: Verdict;
  /** Why, when it is not a plain in-limits accept. */
  reason: string | null;
}

const ACCEPT =
  /^(?:accept(?:ed|able)?|acc|ok|okay|pass(?:ed)?|good|conform(?:s|ing)?|yes|go|✓|✔)$/i;
const REJECT =
  /^(?:reject(?:ed)?|rej|fail(?:ed)?|nc|ncr|no[\s-]?go|non[\s-]?conform(?:s|ing|ance)?|✗|✘)$/i;

const NUMBER = /^[-+]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/;

/** The readings in a result: numbers separated by spaces, commas followed by a space, ; or /. */
export function readings(result: string): number[] | null {
  const parts = result
    .trim()
    .replace(/\s*(?:in|mm|µin|uin|µm|um|°|")\s*$/i, "")
    .split(/\s*[;/]\s*|,\s+|\s+/)
    .filter(Boolean);
  if (parts.length === 0 || parts.length > 20) return null;
  const out: number[] = [];
  for (const p of parts) {
    if (!NUMBER.test(p)) return null;
    out.push(Number(p.replace(",", ".")));
  }
  return out;
}

const fmt = (n: number) => String(Number(n.toFixed(8)));

/** The verdict for one characteristic and what the inspector entered on it. */
export function judge(
  c: Pick<Characteristic, "lower" | "upper" | "record" | "unit">,
  entry: FaiEntry | undefined,
): Judgement {
  if (entry?.notApplicable) return { verdict: "n/a", reason: "marked not a characteristic" };
  const result = (entry?.result ?? "").trim();
  if (!result) return { verdict: "open", reason: "no result yet" };
  const word = result.replace(/[.!]$/, "");
  const needsNcr = !(entry?.ncr ?? "").trim();
  const rejected = (reason: string): Judgement => ({
    verdict: "reject",
    reason: needsNcr ? `${reason}; enter a nonconformance number` : reason,
  });
  if (ACCEPT.test(word)) {
    return {
      verdict: "accept",
      reason:
        c.record === "value" ? "accepted by the inspector; the limits were not checked" : null,
    };
  }
  if (REJECT.test(word)) return rejected("rejected by the inspector");
  if (c.record !== "value") {
    return {
      verdict: "open",
      reason: "write accept or reject (this row is checked, not measured)",
    };
  }
  const values = readings(result);
  if (!values) {
    return { verdict: "open", reason: "not read as a number: write the reading, e.g. 1.2502" };
  }
  if (c.lower === null && c.upper === null) {
    return { verdict: "open", reason: "this row has no limits: write accept or reject" };
  }
  const unit = c.unit ? ` ${c.unit}` : "";
  for (const v of values) {
    if (c.lower !== null && v < c.lower - EPS) {
      return rejected(`${fmt(v)} is under the lower limit ${fmt(c.lower)}${unit}`);
    }
    if (c.upper !== null && v > c.upper + EPS) {
      return rejected(`${fmt(v)} is over the upper limit ${fmt(c.upper)}${unit}`);
    }
  }
  return { verdict: "accept", reason: null };
}

/**
 * The verdict for one row over every part on the sheet, and each part's own verdict. With one part
 * this is `judge`. With several, the row rejects when any part rejects (each rejecting part named),
 * is open while any part has no accepted or rejected result, and accepts when every part does.
 */
export function judgeParts(
  c: Pick<Characteristic, "lower" | "upper" | "record" | "unit">,
  entry: FaiEntry | undefined,
  parts: readonly string[] = [],
): Judgement & { perPart?: Verdict[] } {
  const n = partCount(parts);
  if (n === 1) return judge(c, entry);
  if (entry?.notApplicable) return { verdict: "n/a", reason: "marked not a characteristic" };
  // Each part judged alone, with the row's NCR so a reject's "enter a nonconformance number" is
  // said once for the row rather than per part.
  const each = Array.from({ length: n }, (_, i) =>
    judge(c, { ...entry, result: partResult(entry, i), ncr: "x" }),
  );
  const perPart = each.map((j) => j.verdict);
  const named = (pick: (j: Judgement) => boolean, say: (j: Judgement) => string) =>
    each.flatMap((j, i) => (pick(j) ? [`${partLabel(parts, i)}: ${say(j)}`] : []));
  const rejects = named(
    (j) => j.verdict === "reject",
    (j) => j.reason ?? "rejected",
  );
  if (rejects.length) {
    // Each rejecting part needs a nonconformance number: its own, or the row's for all of them.
    const without = each.flatMap((j, i) =>
      j.verdict === "reject" && !partNcr(entry, i) ? [partLabel(parts, i)] : [],
    );
    const reason = rejects.join("; ");
    const ask =
      without.length === 0
        ? ""
        : without.length === rejects.length
          ? "; enter a nonconformance number"
          : `; enter a nonconformance number for ${without.join(", ")}`;
    return { verdict: "reject", reason: `${reason}${ask}`, perPart };
  }
  const empty = each.flatMap((j, i) =>
    j.verdict === "open" && !partResult(entry, i).trim() ? [partLabel(parts, i)] : [],
  );
  const unread = named(
    (j) => j.verdict === "open" && j.reason !== "no result yet",
    (j) => j.reason ?? "open",
  );
  if (empty.length || unread.length) {
    const why = [...unread, ...(empty.length ? [`no result yet for ${empty.join(", ")}`] : [])];
    return { verdict: "open", reason: why.join("; "), perPart };
  }
  const notes = [...new Set(each.map((j) => j.reason).filter((r): r is string => !!r))];
  return { verdict: "accept", reason: notes.length ? notes.join("; ") : null, perPart };
}

export interface FaiSummary {
  total: number;
  accepted: number;
  rejected: number;
  open: number;
  notApplicable: number;
  /** Rejects without a nonconformance number. */
  rejectsWithoutNcr: number;
  /** Every counted row judged, and every reject has a nonconformance number. */
  complete: boolean;
}

export function summarise(
  rows: { verdict: Verdict; entry?: FaiEntry; perPart?: Verdict[] }[],
): FaiSummary {
  const s: FaiSummary = {
    total: 0,
    accepted: 0,
    rejected: 0,
    open: 0,
    notApplicable: 0,
    rejectsWithoutNcr: 0,
    complete: false,
  };
  for (const r of rows) {
    if (r.verdict === "n/a") {
      s.notApplicable++;
      continue;
    }
    s.total++;
    if (r.verdict === "accept") s.accepted++;
    else if (r.verdict === "reject") {
      s.rejected++;
      // With several parts, every rejecting part needs a number (its own or the row's).
      const missing = r.perPart
        ? r.perPart.some((v, i) => v === "reject" && !partNcr(r.entry, i))
        : !(r.entry?.ncr ?? "").trim();
      if (missing) s.rejectsWithoutNcr++;
    } else s.open++;
  }
  s.complete = s.total > 0 && s.open === 0 && s.rejectsWithoutNcr === 0;
  return s;
}

/** Number the inspector's added rows after the draft: the next whole number on from the last. */
export function addedNumbers(draft: Pick<Characteristic, "no">[], count: number): string[] {
  const last = draft.reduce((m, c) => Math.max(m, Number.parseInt(c.no, 10) || 0), 0);
  return Array.from({ length: count }, (_, i) => String(last + i + 1));
}

/** Entries are keyed by characteristic number: "3", "4.2", or an added row's number. */
export const CHAR_NO = /^\d{1,4}(?:\.\d{1,3})?$/;
export const MAX_ENTRIES = MAX_CHARACTERISTICS + MAX_ADDED_ROWS;

const field = z.string().trim().max(MAX_FIELD_LENGTH).optional();
const limit = z.number().finite().min(-1e6).max(1e6).nullable();

export const faiEntrySchema = z
  .object({
    location: field,
    designator: field,
    result: z.string().trim().max(MAX_RESULT_LENGTH).optional(),
    more: z
      .array(z.string().trim().max(MAX_RESULT_LENGTH))
      .max(MAX_PARTS - 1)
      .optional(),
    tooling: field,
    ncr: field,
    partNcr: z.array(z.string().trim().max(MAX_FIELD_LENGTH)).max(MAX_PARTS).optional(),
    notApplicable: z.boolean().optional(),
    at: z
      .object({
        page: z.number().int().min(0).max(999),
        x: z.number().finite().min(-1e5).max(1e5),
        y: z.number().finite().min(-1e5).max(1e5),
      })
      .strict()
      .optional(),
  })
  .strict();

export const faiAddedRowSchema = z
  .object({
    requirement: z.string().trim().min(1).max(MAX_REQUIREMENT_LENGTH),
    lower: limit,
    upper: limit,
    unit: z.string().trim().max(10).nullable(),
    record: z.enum(["value", "accept/reject"]),
  })
  .strict()
  .refine((r) => r.lower === null || r.upper === null || r.lower <= r.upper, {
    message: "The lower limit is above the upper limit.",
  });

/** Sheets a saved border grid can be for: the first ten, as many as the browser's OCR reads. */
export const MAX_SAVED_GRIDS = 10;

const coord = z.number().finite().min(-1e5).max(1e5);
const axisSchema = (label: z.ZodString, max: number) =>
  z
    .object({ labels: z.array(label).min(3).max(max), centres: z.array(coord).min(3).max(max) })
    .strict()
    .refine((a) => a.labels.length === a.centres.length, {
      message: "Each zone label needs its position.",
    });

/** One sheet's zone grid as the browser read it from the border (shared/drawing-zones ZoneGrid). */
export const zoneGridSchema = z
  .object({
    rows: axisSchema(z.string().regex(/^[A-Z]$/), 26),
    cols: axisSchema(z.string().regex(/^[1-9]\d?$/), 50),
  })
  .strict();

export const faiSaveSchema = z
  .object({
    entries: z
      .record(z.string().regex(CHAR_NO), faiEntrySchema)
      .refine((e) => Object.keys(e).length <= MAX_ENTRIES, { message: "Too many rows." }),
    added: z.array(faiAddedRowSchema).max(MAX_ADDED_ROWS),
    /** Serial numbers of the parts inspected on this sheet; none or one means a single part. */
    parts: z.array(z.string().trim().max(MAX_FIELD_LENGTH)).max(MAX_PARTS).optional(),
    /**
     * Zone grids read in the browser from borders whose labels are drawn as lines, by 0-based
     * page ("0" to "9"). Merged over the grids saved before; absent keeps them as they are.
     */
    grids: z
      .record(z.string().regex(/^\d$/), zoneGridSchema)
      .refine((g) => Object.keys(g).length <= MAX_SAVED_GRIDS, { message: "Too many sheets." })
      .optional(),
  })
  .strict();
export type FaiSaveInput = z.infer<typeof faiSaveSchema>;

/** One row on the inspection screen: the characteristic, the inspector's entry and its verdict. */
export interface FaiRowDto {
  no: string;
  kind: CharacteristicKind | "added";
  requirement: string;
  lower: number | null;
  upper: number | null;
  unit: string | null;
  record: "value" | "accept/reject";
  /** Drawing text line, null for an added row. */
  line: number | null;
  entry: FaiEntry;
  verdict: Verdict;
  reason: string | null;
  /** With several parts on the sheet: each part's verdict, in the parts order. */
  perPart?: Verdict[];
}

export interface FaiSheetDto {
  fileName: string;
  /** The drawing is a PDF, so it has a ballooned copy. */
  pdf: boolean;
  /**
   * The PDF has no text layer (a scan): nothing is drafted, so the inspector adds every row and
   * clicks its place on the drawing for its balloon.
   */
  scanned: boolean;
  /**
   * Drawing zones read from the PDF's zoned border, by row number ("C4"; "SH2 C4" on a multi-sheet
   * file): a suggestion for the Zone column, used in the CSV where the inspector entered none.
   */
  zones: Record<string, string>;
  /**
   * The inspector's added rows whose requirement was found in the drawing's text layer: they get a
   * balloon on the ballooned drawing and a zone. The others are ballooned by hand.
   */
  addedFound: string[];
  /**
   * Rows (drafted or added) whose text was not found but whose typed Zone is on the drawing
   * border's grid: their balloon is drawn in that zone, to be checked by eye.
   */
  byZone?: string[];
  /** Rows (drafted or added) whose balloon is drawn where the inspector clicked on the drawing. */
  byClick?: string[];
  /**
   * 0-based sheets of a PDF with a text layer whose border gave no zone grid from its text and has
   * none saved (labels drawn as lines, or no zoned border at all): the screen offers to read their
   * borders by OCR in the browser. Only the first MAX_SAVED_GRIDS sheets are listed.
   */
  bordersUnread?: number[];
  /** 0-based sheets whose zones come from a border grid read in the browser and saved. */
  bordersRead?: number[];
  partNumber: string | null;
  revision: string | null;
  general: string[];
  truncated: boolean;
  rows: FaiRowDto[];
  added: FaiAddedRow[];
  /** Serial numbers of the parts inspected on this sheet (empty or one: a single part). */
  parts: string[];
  summary: FaiSummary;
  /** Per part, when the sheet lists several. */
  partSummaries: PartSummary[];
  updatedAt: string | null;
}

/** Drafted rows plus the inspector's added rows, each with its entry and verdict. */
export function buildRows(
  draft: Pick<
    FaiRowDto,
    "no" | "kind" | "requirement" | "lower" | "upper" | "unit" | "record" | "line"
  >[],
  added: FaiAddedRow[],
  entries: Record<string, FaiEntry>,
  parts: readonly string[] = [],
): FaiRowDto[] {
  const rows: FaiRowDto[] = draft.map((c) => {
    const entry = entries[c.no] ?? {};
    const { no, kind, requirement, lower, upper, unit, record, line } = c;
    return {
      no,
      kind,
      requirement,
      lower,
      upper,
      unit,
      record,
      line,
      entry,
      ...judgeParts(c, entry, parts),
    };
  });
  const nos = addedNumbers(draft, added.length);
  added.forEach((a, i) => {
    const no = nos[i] as string;
    const entry = entries[no] ?? {};
    rows.push({ no, kind: "added", ...a, line: null, entry, ...judgeParts(a, entry, parts) });
  });
  return rows;
}
