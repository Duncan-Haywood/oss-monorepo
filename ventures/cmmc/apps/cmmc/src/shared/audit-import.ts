// Internal audits, import: the audit programme (schedule) a shop keeps now in a spreadsheet, saved as
// CSV, or the chosen sheet of an .xlsx turned into CSV in the browser by controls/sheet-import.ts,
// read into the Audits tab (ISO 9001 9.2), so the dashboard and the calendar chase the year's planned
// audits from day one and last year's done ones count toward clause coverage. Pure: the worker checks
// rows against the org's programme and its members and writes them
// (services/internal-audits/audit-import.ts); the browser shows the same preview. The programme's own
// CSV export (auditProgrammeCsv) reads back in as no change.
//
// One row per audit (the list layout). Nothing is guessed that an auditor would read as a record:
// - a row needs a planned date, a scope (clauses or a process) and an auditor, as the form does; a row
//   missing one is left out and the preview says why. A title comes from the title column, else the
//   process, else the clauses, and the preview shows which;
// - a planned month with no day ("March 2026", "2026-03") is read as that month's last day, the latest
//   the plan still holds, and the preview says so;
// - an audit comes in done only with a date it was done, not in the future; "Done" in a status column
//   alone is not read, and a row that says done with no date comes in planned, noted. "Cancelled"
//   comes in cancelled, kept on the programme as the form keeps it;
// - clauses are kept only when they are in this workspace's ISO 9001 list: "8.5.1", a section ("8"
//   or "8.5", every clause under it), a range ("4.1-4.4") or "All"; any other entry is noted;
// - the auditor is a member when the worker finds the name or email among the members; any other
//   name is kept as an outside auditor, as the form allows;
// - an audit with the same title and planned date as one already on the programme is left as it is.

import { IMPORT_MAX_BYTES, IMPORT_MAX_ROWS, parseCsv } from "./controls/csv-import";
import {
  type DateOrder,
  type DateOrderRead,
  parsePoamDate,
  readDateOrder,
} from "./controls/poam-import";
import { AUDIT_TITLE_MAX, type AuditStatus } from "./internal-audits";
import { ISO9001_CLAUSES } from "./quality";
import { UNCALCULATED } from "./xlsx";

/** The form's limits (routes/org, auditBody and the summary). */
export const AUDIT_PROCESS_MAX = 200;
export const AUDIT_NAME_MAX = 200;
export const AUDIT_SUMMARY_MAX = 4000;

export type AuditColumnKind =
  | "title"
  | "process"
  | "clauses"
  | "plannedOn"
  | "auditor"
  | "status"
  | "completedOn"
  | "summary";

export interface AuditImportRow {
  /** 1-based line in the file (the Excel row for a workbook). */
  line: number;
  title: string;
  titleFrom: "file" | "process" | "clauses";
  process: string;
  clauseIds: string[];
  plannedOn: string;
  /** True when the file gave a month, read as its last day. */
  plannedMonthOnly: boolean;
  /** The auditor's name or email as the file gives it; the worker matches it to a member. */
  auditorCell: string;
  status: AuditStatus;
  completedOn: string | null;
  summary: string;
}

export interface AuditImportIssue {
  line: number | null;
  message: string;
}

export interface AuditImportPlan {
  columns: Record<AuditColumnKind, string | null>;
  dates: DateOrderRead;
  rows: AuditImportRow[];
  issues: AuditImportIssue[];
}

const normalise = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Same audit: the same title (ignoring case and spacing) on the same planned date. */
export const auditKey = (title: string, plannedOn: string) =>
  `${title.trim().toLowerCase().replace(/\s+/g, " ")}|${plannedOn}`;

/** Undo the export's formula guard: a leading ' before = + - @ is the guard, not the value. */
const unguard = (s: string) => (/^'[=+\-@]/.test(s) ? s.slice(1) : s);

// ---- cells ----

const NUMBERS = ISO9001_CLAUSES.map((c) => c.number);
const under = (prefix: string) =>
  NUMBERS.map((n, i) => [n, i] as const).filter(
    ([n]) => n === prefix || n.startsWith(`${prefix}.`),
  );

export interface ClauseRead {
  clauseIds: string[];
  /** Entries that name no clause in the list, as written. */
  unknown: string[];
  /** The cell said "All": every clause. */
  all: boolean;
}

/**
 * The ISO 9001 clauses an audit schedule's cell names: "7.5.1, 8.5", "Clauses 4-6", "4.1 to 4.4",
 * "ISO 9001 9.2", "All". A section or clause number with clauses under it takes them all; a range
 * takes every clause from the first under its start to the last under its end, in the standard's
 * order. Clauses come back in that order, each once.
 */
export function parseAuditClauses(cell: string): ClauseRead {
  const out = new Set<number>();
  const unknown: string[] = [];
  const text = cell
    .replace(/\b(iso|as)\s*(9001|9100d?)(:?\s*2015)?\b/gi, " ")
    .replace(/\b(clauses?|cl|sections?|elements?)\b\.?/gi, " ")
    .replace(/§/g, " ")
    .trim();
  if (
    /^(all|all clauses|whole (system|qms)|entire (system|qms)|full (system|qms)|4\s*(-|to|–)\s*10)$/i.test(
      text,
    )
  ) {
    return { clauseIds: ISO9001_CLAUSES.map((c) => c.id), unknown, all: true };
  }
  for (const raw of text.split(/[,;\n/&+]|\band\b/i)) {
    const part = raw.trim().replace(/\.$/, "");
    if (!part) continue;
    const range =
      /^(\d{1,2}(?:\.\d{1,2}){0,2})\s*(?:-|–|to|through|thru)\s*(\d{1,2}(?:\.\d{1,2}){0,2})$/i.exec(
        part,
      );
    if (range) {
      const from = under(range[1] as string);
      const to = under(range[2] as string);
      const a = from[0]?.[1];
      const b = to[to.length - 1]?.[1];
      if (a === undefined || b === undefined || b < a) unknown.push(part);
      else for (let i = a; i <= b; i++) out.add(i);
      continue;
    }
    if (/^\d{1,2}(?:\.\d{1,2}){0,2}$/.test(part)) {
      const hits = under(part);
      if (hits.length) for (const [, i] of hits) out.add(i);
      else unknown.push(part);
      continue;
    }
    unknown.push(part);
  }
  const clauseIds = [...out].sort((x, y) => x - y).map((i) => ISO9001_CLAUSES[i]?.id as string);
  return { clauseIds, unknown, all: false };
}

const MONTHS: Record<string, number> = Object.fromEntries(
  [
    "january",
    "february",
    "march",
    "april",
    "may",
    "june",
    "july",
    "august",
    "september",
    "october",
    "november",
    "december",
  ].flatMap((m, i) => [
    [m, i + 1],
    [m.slice(0, 3), i + 1],
    ...(m === "september" ? [["sept", 9]] : []),
  ]),
);

const monthEnd = (year: number, month: number) => {
  const d = new Date(Date.UTC(year, month, 0));
  return d.toISOString().slice(0, 10);
};

/** A month with no day: "March 2026", "Mar-2026", "2026-03", "03/2026". Its last day, or null. */
export function parseAuditMonth(cell: string): string | null {
  const s = cell.trim();
  let m = /^([A-Za-z]{3,9})\.?[ ,\-/]*(\d{4})$/.exec(s);
  if (m) {
    const month = MONTHS[(m[1] ?? "").toLowerCase()];
    return month ? monthEnd(Number(m[2]), month) : null;
  }
  m = /^(\d{4})[-/.](\d{1,2})$/.exec(s);
  if (m) {
    const month = Number(m[2]);
    return month >= 1 && month <= 12 ? monthEnd(Number(m[1]), month) : null;
  }
  m = /^(\d{1,2})[-/.](\d{4})$/.exec(s);
  if (m) {
    const month = Number(m[1]);
    return month >= 1 && month <= 12 ? monthEnd(Number(m[2]), month) : null;
  }
  return null;
}

// ---- columns ----

// Tried in this order, each taking the first free column whose header matches, so "Date done" is not
// the planned date, "Audit summary" not the title, and "Process owner" (left unread) not the process.
const HEADER_HINTS: [AuditColumnKind, RegExp][] = [
  [
    "completedOn",
    /\b(done|completed|conducted|performed|held|carried out)( on| date)?$|\bdate (done|completed|conducted|performed|held|audited)\b|^(actual|actual date|audit date actual|completion date)$/,
  ],
  [
    "plannedOn",
    /\bplanned( on| date| month| for)?$|\b(scheduled|planned|target|due)( date| month| for)?\b|\bdate (planned|scheduled|due)\b|^(date|month|when|schedule|audit date|audit month|planned date)$/,
  ],
  ["auditor", /\bauditors?\b|^(audited by|led by|audit lead)$/],
  ["summary", /\bsummary\b|^(notes?|comments?|remarks?|results?|outcome|findings summary)$/],
  ["status", /^(audit )?status$|^(state|stage)$/],
  [
    "clauses",
    /\bclauses?\b|\b(iso|iso 9001|as9100|standard)( 9001)? (ref|refs|reference|references|requirements?|clauses?|elements?|sections?)\b|^(iso 9001|requirements?|elements?|sections?|standard)$/,
  ],
  [
    "process",
    /^(process|processes|process audited|area|areas|area audited|department|dept|function|activity|scope|process area|process or area|area or process|department process)$/,
  ],
  [
    "title",
    /^(audit|audit title|audit name|title|name|audit no|audit number|audit id|audit ref|ref|reference|id|no|number|internal audit)$/,
  ],
];

const LABEL: Record<AuditColumnKind, string> = {
  title: "audit",
  process: "process",
  clauses: "clauses",
  plannedOn: "planned date",
  auditor: "auditor",
  status: "status",
  completedOn: "date done",
  summary: "summary",
};

export const AUDIT_COLUMN_KINDS = Object.keys(LABEL) as AuditColumnKind[];

const hint = (k: AuditColumnKind) => HEADER_HINTS.find(([kind]) => kind === k)?.[1] as RegExp;
const PLANNED_RE = hint("plannedOn");
const SCOPE_RES = [hint("title"), hint("process"), hint("clauses")];

/** Index of the header row: the first of the top 20 with a planned date and an audit, process or clauses. */
function findHeader(table: string[][]): number {
  for (let r = 0; r < Math.min(table.length, 20); r++) {
    const cells = (table[r] ?? []).map(normalise);
    if (
      cells.some((v) => PLANNED_RE.test(v)) &&
      cells.some((v) => SCOPE_RES.some((re) => re.test(v)))
    )
      return r;
  }
  return -1;
}

const BLANK = /^(n ?a|none|nil|tbd|tba|-+)$/;

/**
 * Read an audit programme. `today` (YYYY-MM-DD) refuses a done date in the future, as the form does;
 * `dateOrder` is the person's choice for numeric dates, else it is detected.
 */
export function planAuditImport(
  csv: string,
  today: string,
  dateOrder?: DateOrder,
): AuditImportPlan {
  const columns = Object.fromEntries(AUDIT_COLUMN_KINDS.map((k) => [k, null])) as Record<
    AuditColumnKind,
    string | null
  >;
  const issues: AuditImportIssue[] = [];
  const plan: AuditImportPlan = { columns, dates: readDateOrder([], dateOrder), rows: [], issues };
  if (csv.length > IMPORT_MAX_BYTES) {
    issues.push({
      line: null,
      message: "The file is over 1 MB. Save only the audit schedule as CSV.",
    });
    return plan;
  }
  const table = parseCsv(csv);
  if (table.length > IMPORT_MAX_ROWS) {
    issues.push({
      line: null,
      message: `The file has over ${IMPORT_MAX_ROWS} rows. Save only the audit schedule as CSV.`,
    });
    return plan;
  }
  const headerRow = findHeader(table);
  if (headerRow < 0) {
    issues.push({
      line: null,
      message:
        'No header row with a planned date and an audit, process or clauses was found. Name the columns "Planned" and "Process" (or "Clauses") and import again. A schedule laid out as a grid of months with an X per audit is not read; list one audit per row.',
    });
    return plan;
  }
  const header = table[headerRow] ?? [];
  const col = Object.fromEntries(AUDIT_COLUMN_KINDS.map((k) => [k, -1])) as Record<
    AuditColumnKind,
    number
  >;
  const taken = new Set<number>();
  for (const [kind, re] of HEADER_HINTS) {
    for (let c = 0; c < header.length; c++) {
      if (taken.has(c)) continue;
      const h = normalise(header[c] ?? "");
      if (h && re.test(h)) {
        taken.add(c);
        col[kind] = c;
        columns[kind] = (header[c] ?? "").trim();
        break;
      }
    }
  }
  if (col.auditor < 0)
    issues.push({
      line: null,
      message:
        'No auditor column was found, and every audit needs one (an auditor who does not audit their own work). Add an "Auditor" column and import again.',
    });

  const cellAt = (r: number, kind: AuditColumnKind) => {
    const c = col[kind];
    return c < 0 ? "" : unguard((table[r]?.[c] ?? "").replace(/\r\n?/g, "\n").trim());
  };
  const dateCells: { line: number; value: string }[] = [];
  for (let r = headerRow + 1; r < table.length; r++)
    for (const k of ["plannedOn", "completedOn"] as const) {
      const value = cellAt(r, k);
      if (value) dateCells.push({ line: r + 1, value });
    }
  plan.dates = readDateOrder(dateCells, dateOrder);
  const order = plan.dates.order;

  const seen = new Map<string, number>();
  for (let r = headerRow + 1; r < table.length; r++) {
    const line = r + 1;
    if (!(table[r] ?? []).some((v) => v.trim())) continue;
    const raw = (kind: AuditColumnKind) => cellAt(r, kind);
    const used = AUDIT_COLUMN_KINDS.filter((k) => raw(k) === UNCALCULATED);
    if (used.length) {
      issues.push({
        line,
        message: `The ${used.map((k) => LABEL[k]).join(" and ")} cell is a formula saved without its result; open the file in Excel, save it, and import again. The row is left out.`,
      });
      continue;
    }
    const short = (kind: AuditColumnKind, max: number) => {
      const v = raw(kind).replace(/\s+/g, " ").trim();
      if (BLANK.test(normalise(v))) return "";
      if (v.length <= max) return v;
      issues.push({
        line,
        message: `The ${LABEL[kind]} is over ${max} characters; the first ${max} are imported.`,
      });
      return v.slice(0, max).trim();
    };

    const process = short("process", AUDIT_PROCESS_MAX);
    const clauseCell = raw("clauses");
    const clauses =
      clauseCell && !BLANK.test(normalise(clauseCell)) ? parseAuditClauses(clauseCell) : null;
    const clauseIds = clauses?.clauseIds ?? [];
    let title = short("title", AUDIT_TITLE_MAX);
    let titleFrom: AuditImportRow["titleFrom"] = "file";
    if (!title && process) {
      title = process.slice(0, AUDIT_TITLE_MAX);
      titleFrom = "process";
    } else if (!title && clauseIds.length) {
      title = clauses?.all
        ? "Whole quality system"
        : `Clauses ${clauseIds.map((id) => id.replace(/^iso9001-/, "")).join(", ")}`.slice(
            0,
            AUDIT_TITLE_MAX,
          );
      titleFrom = "clauses";
    }
    const who = title ? `"${title.slice(0, 60)}"` : "This row";
    const note = (message: string) => issues.push({ line, message: `${who}: ${message}` });
    if (clauses?.unknown.length)
      note(
        `${clauses.unknown.map((u) => `"${u.slice(0, 30)}"`).join(", ")} ${clauses.unknown.length === 1 ? "is not an ISO 9001 clause" : "are not ISO 9001 clauses"} in this workspace's list; left out of the scope.`,
      );

    const plannedCell = raw("plannedOn");
    let plannedOn: string | null = null;
    let plannedMonthOnly = false;
    if (plannedCell && !BLANK.test(normalise(plannedCell))) {
      plannedOn = parsePoamDate(plannedCell, order);
      if (!plannedOn) {
        plannedOn = parseAuditMonth(plannedCell);
        plannedMonthOnly = plannedOn !== null;
      }
      if (!plannedOn)
        note(
          `"${plannedCell.slice(0, 30)}" in ${LABEL.plannedOn} is not a date or month this import reads.`,
        );
    }
    const auditorCell = short("auditor", AUDIT_NAME_MAX);
    const missing: string[] = [];
    if (!plannedOn) missing.push("planned date");
    if (!title || (!clauseIds.length && !process)) missing.push("clauses or process");
    if (!auditorCell) missing.push("auditor");
    if (missing.length) {
      if (plannedOn || title || auditorCell)
        note(`no ${missing.join(", no ")}, so the row is left out.`);
      continue;
    }
    const planned = plannedOn as string;

    const key = auditKey(title, planned);
    const prior = seen.get(key);
    if (prior !== undefined) {
      note(`same audit and planned date as line ${prior}; only line ${prior} is imported.`);
      continue;
    }

    let status: AuditStatus = "planned";
    let completedOn: string | null = null;
    const statusText = normalise(raw("status"));
    const doneCell = raw("completedOn");
    if (doneCell && !BLANK.test(normalise(doneCell))) {
      const d = parsePoamDate(doneCell, order);
      if (!d)
        note(
          `"${doneCell.slice(0, 30)}" in ${LABEL.completedOn} is not a date this import reads; it comes in planned.`,
        );
      else if (d > today) note(`the date done, ${d}, is in the future; it comes in planned.`);
      else {
        status = "done";
        completedOn = d;
      }
    }
    if (status === "planned" && /\bcancel+ed\b|^cancel+$/.test(statusText)) status = "cancelled";
    else if (
      status === "planned" &&
      !completedOn &&
      /\b(done|complete|completed|closed|conducted|performed)\b/.test(statusText) &&
      !doneCell
    )
      note(
        "the status says done but no date done is given, so it comes in planned; mark it done on the Audits tab with the date.",
      );

    seen.set(key, line);
    plan.rows.push({
      line,
      title,
      titleFrom,
      process,
      clauseIds,
      plannedOn: planned,
      plannedMonthOnly,
      auditorCell,
      status,
      completedOn,
      summary: raw("summary").slice(0, AUDIT_SUMMARY_MAX).trim(),
    });
  }
  if (!plan.rows.length && !issues.length)
    issues.push({ line: null, message: "No audit rows were found under the header." });
  return plan;
}

/** How many rows of a sheet would import; the browser picks the sheet with the most. */
export function auditRowsIn(csv: string, today: string): number {
  return planAuditImport(csv, today).rows.length;
}
