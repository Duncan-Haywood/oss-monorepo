// Suspect and counterfeit parts, import: the "Suspect items" sheet of the free counterfeit parts
// register on the marketing site (apps/cmmc-site/src/counterfeit-parts.mjs; the chosen sheet of the
// .xlsx is turned into CSV in the browser by controls/sheet-csv.ts), the register's own CSV export, or
// a shop's own suspect-parts spreadsheet saved as CSV, read into the register. A shop that started on
// the free template moves in with its history, and its open 60-day clocks keep counting in the app.
// Pure: the worker checks rows against the org's register and writes them
// (services/suspect-parts/import.ts); the browser shows the same preview. The register's own export
// (suspectCsv) reads back in as no change.
//
// Nothing is guessed that an auditor or a contracting officer would read as a record:
// - a row needs the date aware (not in the future), what the item is and why it is suspect, the three
//   things the form asks for; a row missing one is left out and the preview says why;
// - the shop's own report number is kept (an auditor follows it from the tag and the GIDEP report), and
//   a number already in the register is left as it is; rows without one get the next CF-nnn;
// - a notice, GIDEP or closing date comes in only when it is a date, not in the future and not before
//   the date aware (validateSuspect's rules); otherwise it is left blank and noted, so the register
//   shows the step as still to do rather than done on a date nobody can vouch for;
// - "Used" comes in only for an item shown authentic, and a closing date only with a disposition other
//   than Held; otherwise the row comes in open, with the file's words kept in its notes;
// - the template's worked-out columns (Report by, Check) are never read: the register works them out.
// How the item was found is a label for sorting: read from a cell, else Other, and the preview says
// which.

import { IMPORT_MAX_BYTES, IMPORT_MAX_ROWS, parseCsv } from "./controls/csv-parse";
import {
  type DateOrder,
  type DateOrderRead,
  parsePoamDate,
  readDateOrder,
} from "./controls/poam-import";
import {
  AUTHENTIC_LABEL,
  type Authentic,
  HOW_FOUND,
  HOW_FOUND_LABEL,
  type HowFound,
  SUSPECT_DISPOSITION_LABEL,
  SUSPECT_DISPOSITIONS,
  SUSPECT_REF_MAX,
  SUSPECT_SHORT_MAX,
  SUSPECT_TEXT_MAX,
  type SuspectDisposition,
  type SuspectFields,
  validateSuspect,
} from "./suspect-parts";
import { UNCALCULATED } from "./xlsx";

export type SuspectColumnKind =
  | "ref"
  | "awareOn"
  | "item"
  | "supplier"
  | "poRef"
  | "lot"
  | "quantity"
  | "electronic"
  | "howFound"
  | "why"
  | "quarantine"
  | "notifiedOn"
  | "gidepOn"
  | "noGidepReason"
  | "instructions"
  | "authentic"
  | "disposition"
  | "closedOn"
  | "notes";

/** Columns found and never read: the register works them out. */
type IgnoredKind = "reportBy" | "check";

export interface SuspectImportRow {
  /** 1-based line in the file (the Excel row for a workbook). */
  line: number;
  /** The file's report number, or "" when it has none (the register numbers it). */
  ref: string;
  howFoundFrom: "file" | "default";
  /** What the row comes in as, after the register's rules. */
  fields: Omit<SuspectFields, "ref">;
}

export interface SuspectImportIssue {
  line: number | null;
  message: string;
}

export interface SuspectImportPlan {
  columns: Record<SuspectColumnKind, string | null>;
  dates: DateOrderRead;
  rows: SuspectImportRow[];
  issues: SuspectImportIssue[];
}

const normalise = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Same report: the same number, ignoring case, spaces and the dash between letters and digits. */
export const suspectRefKey = (ref: string) =>
  ref
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "");

/** Undo the export's formula guard: a leading ' before = + - @ is the guard, not the value. */
const unguard = (s: string) => (/^'[=+\-@]/.test(s) ? s.slice(1) : s);

const CLEAN = /^[^\p{Cc}\s](?:[^\p{Cc}]*[^\p{Cc}\s])?$/u;

// ---- cells ----

const byLabel = <T extends string>(labels: Record<T, string>) =>
  new Map(Object.entries(labels).map(([k, v]) => [normalise(v as string), k as T]));
const HOW_BY_LABEL = byLabel(HOW_FOUND_LABEL);
const DISPOSITION_BY_LABEL = byLabel(SUSPECT_DISPOSITION_LABEL);

/** How the item was found, from the template's labels or the words a log uses; null when none say it. */
export function parseHowFound(cell: string): HowFound | null {
  const n = normalise(cell);
  if (!n) return null;
  const exact = HOW_BY_LABEL.get(n) ?? (HOW_FOUND as readonly string[]).find((k) => k === n);
  if (exact) return exact as HowFound;
  if (/\b(gidep|erai|alert|advisory|bulletin)\b/.test(n)) return "alert";
  if (/\b(receiving|incoming|receipt|received|ri)\b/.test(n)) return "receiving";
  if (/\b(in process|in proc|machining|production|shop floor|assembly)\b/.test(n))
    return "in_process";
  if (/\b(final|outgoing|pre ship|preship|shipping)\b/.test(n)) return "final";
  if (/\b(notice|notified|notification|customer|supplier|vendor)\b/.test(n)) return "notice";
  if (/\b(record|records|audit|cert|certs|paperwork|review)\b/.test(n)) return "records";
  if (/^other\b/.test(n)) return "other";
  return null;
}

/** Shown authentic? Blank and "pending"-like words are pending; null for anything else. */
export function parseAuthentic(cell: string): Authentic | null {
  const n = normalise(cell);
  if (!n || /^(pending|tbd|unknown|testing|in test|open|n a|not yet|undetermined)$/.test(n))
    return "pending";
  if (/^(yes|y|true|authentic|genuine|confirmed authentic|shown authentic)$/.test(n)) return "yes";
  if (/^(no|n|false|counterfeit|confirmed counterfeit|not authentic)$/.test(n)) return "no";
  return null;
}

/** The disposition, from the template's labels or the words a log uses; null when none say it. */
export function parseSuspectDisposition(cell: string): SuspectDisposition | null {
  const n = normalise(cell);
  if (!n) return null;
  const exact =
    DISPOSITION_BY_LABEL.get(n) ?? (SUSPECT_DISPOSITIONS as readonly string[]).find((k) => k === n);
  if (exact) return exact as SuspectDisposition;
  if (/\b(government|contracting officer|dcma|gov t|govt)\b/.test(n)) return "government";
  if (/\b(return|returned|rtv|rma|sent back|back to supplier)\b/.test(n)) return "returned";
  if (/\b(scrap|scrapped|destroy|destroyed|disposed|mutilated)\b/.test(n)) return "destroyed";
  if (/\b(used|use as is|released|released to stock)\b/.test(n)) return "used";
  if (/\b(held|hold|on hold|quarantine|quarantined|retained)\b/.test(n)) return "held";
  return null;
}

/** An electronic part? Yes-like words are true, blank and no-like words false; null otherwise. */
export function parseYesNo(cell: string): boolean | null {
  const n = normalise(cell);
  if (!n || /^(no|n|false|0|n a)$/.test(n)) return false;
  if (/^(yes|y|true|x|1|electronic)$/.test(n)) return true;
  return null;
}

// ---- columns ----

// First match wins and takes the column, so the more specific headers come first ("No GIDEP report
// because" before "GIDEP report on", "Disposition instructions from" before "Disposition").
const HEADER_HINTS: [SuspectColumnKind | IgnoredKind, RegExp][] = [
  [
    "ref",
    /^(report no|report number|report num|cf|cf no|cf number|ref|ref no|reference|no|number|id|suspect no|suspect number|scp no)$/,
  ],
  ["noGidepReason", /\bno gidep\b|gidep.*\b(reason|because|why not)\b|not reported because/],
  ["gidepOn", /\bgidep\b/],
  ["notifiedOn", /notif|^notice( sent| date| on)?$|^date of notice$/],
  ["instructions", /instruction/],
  ["disposition", /^(final )?dispo(sition)?( taken| status)?$/],
  ["closedOn", /^(date )?(closed|closure|close)( on| date)?$/],
  ["authentic", /authentic/],
  ["electronic", /electronic/],
  [
    "howFound",
    /^how (found|detected|discovered|identified)$|^found (by|at|during)$|^detection|^detected (by|at)$|^source of discovery$/,
  ],
  [
    "awareOn",
    /^date aware$|^aware( on| date)?$|^date (found|discovered|identified|detected|suspected)$|^(found|discovered|identified|suspected)( on| date)$|^date$/,
  ],
  ["reportBy", /^report by$|^due( date| by)?$|^report due$/],
  ["check", /^check$|^status$/],
  ["why", /^why|reason|evidence|^description|discrepancy|^issue$|^problem$/],
  ["quarantine", /quarantin|^held (where|at|in)$|^where held$|^location$|^held$/],
  [
    "item",
    /^(item|part|part number|part no|pn|p n|material|item part|part material|part number or material)$/,
  ],
  ["supplier", /supplier|vendor|seller|distributor/],
  ["poRef", /^(po|p o|po no|po number|purchase order|purchase order no|order no)$/],
  ["lot", /\blot\b|\bheat\b|date code|\bbatch\b/],
  ["quantity", /^(qty|quantity|pieces|pcs|count)\b/],
  ["notes", /^(notes?|comments?|remarks?)$/],
];

const LABEL: Record<SuspectColumnKind, string> = {
  ref: "report number",
  awareOn: "date aware",
  item: "item",
  supplier: "supplier",
  poRef: "PO",
  lot: "lot / heat / date code",
  quantity: "quantity",
  electronic: "electronic part",
  howFound: "how found",
  why: "why suspect",
  quarantine: "quarantine",
  notifiedOn: "notice date",
  gidepOn: "GIDEP report date",
  noGidepReason: "no GIDEP report reason",
  instructions: "disposition instructions",
  authentic: "shown authentic",
  disposition: "disposition",
  closedOn: "closed date",
  notes: "notes",
};
export const SUSPECT_COLUMN_KINDS = Object.keys(LABEL) as SuspectColumnKind[];

const hint = (k: SuspectColumnKind) => HEADER_HINTS.find(([kind]) => kind === k)?.[1] ?? /$^/;
const AWARE_RE = hint("awareOn");
const ITEM_RE = hint("item");

/** Index of the header row: the first of the top 20 with a date-aware and an item header. */
function findHeader(table: string[][]): number {
  for (let r = 0; r < Math.min(table.length, 20); r++) {
    const cells = (table[r] ?? []).map(normalise);
    if (cells.some((v) => AWARE_RE.test(v)) && cells.some((v) => ITEM_RE.test(v))) return r;
  }
  return -1;
}

const DATE_KINDS = ["awareOn", "notifiedOn", "gidepOn", "closedOn"] as const;
type DateKind = (typeof DATE_KINDS)[number];
const REF_LIKE = new Set<SuspectColumnKind>(["poRef", "quantity"]);
const LONG = new Set<SuspectColumnKind>(["why", "noGidepReason", "notes"]);
const BLANK = /^(n ?a|none|nil|tbd|-+)$/;

/**
 * Read a suspect-parts register. `today` (YYYY-MM-DD) refuses dates in the future, as the form does;
 * `dateOrder` is the person's choice for numeric dates, else it is detected.
 */
export function planSuspectImport(
  csv: string,
  today: string,
  dateOrder?: DateOrder,
): SuspectImportPlan {
  const columns = Object.fromEntries(SUSPECT_COLUMN_KINDS.map((k) => [k, null])) as Record<
    SuspectColumnKind,
    string | null
  >;
  const issues: SuspectImportIssue[] = [];
  const plan: SuspectImportPlan = {
    columns,
    dates: readDateOrder([], dateOrder),
    rows: [],
    issues,
  };
  if (csv.length > IMPORT_MAX_BYTES) {
    issues.push({
      line: null,
      message: "The file is over 1 MB. Save only the suspect items sheet as CSV.",
    });
    return plan;
  }
  const table = parseCsv(csv);
  if (table.length > IMPORT_MAX_ROWS) {
    issues.push({
      line: null,
      message: `The file has over ${IMPORT_MAX_ROWS} rows. Save only the suspect items sheet as CSV.`,
    });
    return plan;
  }
  const headerRow = findHeader(table);
  if (headerRow < 0) {
    issues.push({
      line: null,
      message:
        'No header row with a date aware and an item was found. Name the columns "Date aware" and "Item" (as the free template does) and import again.',
    });
    return plan;
  }
  const header = table[headerRow] ?? [];
  const col = Object.fromEntries(SUSPECT_COLUMN_KINDS.map((k) => [k, -1])) as Record<
    SuspectColumnKind,
    number
  >;
  const taken = new Set<number>();
  for (const [kind, re] of HEADER_HINTS) {
    for (let c = 0; c < header.length; c++) {
      if (taken.has(c)) continue;
      const h = normalise(header[c] ?? "");
      if (h && re.test(h)) {
        taken.add(c);
        if (kind !== "reportBy" && kind !== "check") {
          col[kind] = c;
          columns[kind] = (header[c] ?? "").trim();
        }
        break;
      }
    }
  }
  if (col.why < 0)
    issues.push({
      line: null,
      message:
        'No column says why each item is suspect, which the register needs for every row. Name it "Why suspect" and import again.',
    });
  if (col.howFound < 0 && col.why >= 0)
    issues.push({
      line: null,
      message:
        'No column says how each item was found (receiving inspection, an alert, a notice); every item comes in as Other. Add a "How found" column to sort them.',
    });

  const cellAt = (r: number, kind: SuspectColumnKind) => {
    const c = col[kind];
    return c < 0 ? "" : unguard((table[r]?.[c] ?? "").replace(/\r\n?/g, "\n").trim());
  };
  const dateCells: { line: number; value: string }[] = [];
  for (let r = headerRow + 1; r < table.length; r++)
    for (const k of DATE_KINDS) {
      const value = cellAt(r, k);
      if (value) dateCells.push({ line: r + 1, value });
    }
  plan.dates = readDateOrder(dateCells, dateOrder);
  const order = plan.dates.order;

  const seen = new Map<string, number>();
  for (let r = headerRow + 1; r < table.length; r++) {
    const line = r + 1;
    const raw = (kind: SuspectColumnKind) => cellAt(r, kind);
    // The template's empty rows carry only its worked-out columns: nothing read means no row.
    if (!SUSPECT_COLUMN_KINDS.some((k) => raw(k) && raw(k) !== UNCALCULATED)) continue;
    const used = SUSPECT_COLUMN_KINDS.filter((k) => raw(k) === UNCALCULATED);
    if (used.length) {
      issues.push({
        line,
        message: `The ${used.map((k) => LABEL[k]).join(" and ")} cell is a formula saved without its result; open the file in Excel, save it, and import again. The row is left out.`,
      });
      continue;
    }
    const refCell = raw("ref").replace(/\s+/g, " ");
    const who = refCell || "This row";
    const note = (message: string) => issues.push({ line, message: `${who}: ${message}` });
    const clipped = new Map<SuspectColumnKind, string>();
    const clip = (kind: SuspectColumnKind) => {
      const had = clipped.get(kind);
      if (had !== undefined) return had;
      const max = REF_LIKE.has(kind)
        ? SUSPECT_REF_MAX
        : LONG.has(kind)
          ? SUSPECT_TEXT_MAX
          : SUSPECT_SHORT_MAX;
      let v = LONG.has(kind) ? raw(kind) : raw(kind).replace(/\s+/g, " ");
      if (BLANK.test(normalise(v)) && kind !== "why" && kind !== "item") v = "";
      if (v.length > max) {
        note(`the ${LABEL[kind]} is over ${max} characters; the first ${max} are imported.`);
        v = v.slice(0, max).trim();
      }
      clipped.set(kind, v);
      return v;
    };

    let ref = "";
    if (refCell) {
      if (refCell.length > SUSPECT_REF_MAX || !CLEAN.test(refCell)) {
        issues.push({
          line,
          message: `"${refCell.slice(0, 50)}" is not a report number this register keeps (up to ${SUSPECT_REF_MAX} printable characters); the row is left out.`,
        });
        continue;
      }
      const prior = seen.get(suspectRefKey(refCell));
      if (prior !== undefined) {
        note(`same report number as line ${prior}; only line ${prior} is imported.`);
        continue;
      }
      ref = refCell;
    }

    const dates: Partial<Record<DateKind, string>> = {};
    for (const k of DATE_KINDS) {
      const v = raw(k);
      if (!v || BLANK.test(normalise(v))) continue;
      const d = parsePoamDate(v, order);
      if (!d) note(`"${v.slice(0, 30)}" in the ${LABEL[k]} is not a date this import reads.`);
      else dates[k] = d;
    }
    const item = clip("item");
    const why = clip("why");
    const missing: string[] = [];
    if (!dates.awareOn) missing.push("date aware");
    else if (dates.awareOn > today)
      missing.push(`date aware on or before today (${dates.awareOn})`);
    if (!item) missing.push("item");
    if (!why) missing.push("reason it is suspect");
    if (missing.length) {
      const anything = (table[r] ?? []).some((v, c) => c !== col.ref && v.trim());
      if (anything) note(`no ${missing.join(", ")}, so the row is left out.`);
      continue;
    }
    const awareOn = dates.awareOn as string;

    // The report steps: a date the form would refuse is left blank, so the step shows as still to do.
    const step = (k: Exclude<DateKind, "awareOn">): string | null => {
      const d = dates[k];
      if (!d) return null;
      if (d > today) {
        note(`the ${LABEL[k]} ${d} is in the future; it is left blank.`);
        return null;
      }
      if (d < awareOn) {
        note(`the ${LABEL[k]} ${d} is before the date aware ${awareOn}; it is left blank.`);
        return null;
      }
      return d;
    };
    const extra: string[] = [];
    const howCell = raw("howFound");
    let howFound = parseHowFound(howCell);
    let howFoundFrom: SuspectImportRow["howFoundFrom"] = "file";
    if (!howFound) {
      howFound = "other";
      howFoundFrom = "default";
      if (howCell) {
        note(
          `"${howCell.slice(0, 40)}" is not a way of finding it this register lists; it comes in as Other.`,
        );
        extra.push(`How found in the imported file: ${howCell}`);
      }
    }
    const elecCell = raw("electronic");
    let electronic = parseYesNo(elecCell);
    if (electronic === null) {
      note(
        `"${elecCell.slice(0, 20)}" in the electronic part column is not yes or no; it comes in as No.`,
      );
      electronic = false;
    }
    const authCell = raw("authentic");
    let authentic = parseAuthentic(authCell);
    if (!authentic) {
      note(
        `"${authCell.slice(0, 30)}" in shown authentic is not yes, no or pending; it comes in as Pending.`,
      );
      extra.push(`Shown authentic in the imported file: ${authCell}`);
      authentic = "pending";
    }
    const dispCell = raw("disposition");
    let disposition = parseSuspectDisposition(dispCell);
    if (dispCell && !BLANK.test(normalise(dispCell)) && !disposition) {
      note(
        `"${dispCell.slice(0, 40)}" is not a disposition this register lists; it is kept in the notes.`,
      );
      extra.push(`Disposition in the imported file: ${dispCell}`);
    }
    if (disposition === "used" && authentic !== "yes") {
      note("used, but not shown authentic; the disposition is kept in the notes, not recorded.");
      extra.push(`Disposition in the imported file: ${dispCell}`);
      disposition = null;
    }
    let closedOn = step("closedOn");
    if (closedOn && (disposition === null || disposition === "held")) {
      note(`closed on ${closedOn} with no disposition other than Held; it comes in open.`);
      extra.push(`Closed in the imported file on ${closedOn}`);
      closedOn = null;
    }
    const notes = [clip("notes"), ...extra].filter(Boolean).join("\n").slice(0, SUSPECT_TEXT_MAX);
    const fields: Omit<SuspectFields, "ref"> = {
      awareOn,
      item,
      supplier: clip("supplier"),
      poRef: clip("poRef"),
      lot: clip("lot"),
      quantity: clip("quantity"),
      electronic,
      howFound,
      why,
      quarantine: clip("quarantine"),
      notifiedOn: step("notifiedOn"),
      gidepOn: step("gidepOn"),
      noGidepReason: clip("noGidepReason"),
      instructions: clip("instructions"),
      authentic,
      disposition,
      closedOn,
      notes,
    };
    // Every rule above mirrors validateSuspect; a row it still refuses is left out, never forced in.
    const errors = validateSuspect(fields, today);
    if (errors.length) {
      note(`${errors.join(" ")} The row is left out.`);
      continue;
    }
    // Claimed only when the row is imported: a row left out does not take its number.
    if (ref) seen.set(suspectRefKey(ref), line);
    plan.rows.push({ line, ref, howFoundFrom, fields });
  }
  return plan;
}

/** How many rows a sheet would import: picks the likeliest sheet of a workbook. */
export function suspectRowsIn(csv: string, today: string): number {
  return planSuspectImport(csv, today).rows.length;
}

/** The labels the preview shows, re-exported so the client needs one import. */
export { AUTHENTIC_LABEL, HOW_FOUND_LABEL, SUSPECT_DISPOSITION_LABEL };
