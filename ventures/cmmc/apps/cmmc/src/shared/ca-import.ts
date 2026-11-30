// Corrective actions, import: an existing corrective-action (CAPA or CAR) log, the spreadsheet a shop
// keeps now, saved as CSV, or the chosen sheet of an .xlsx turned into CSV in the browser by
// controls/sheet-import.ts, read into the corrective-action log (ISO 9001 10.2), so a shop moves in
// with its open actions and its history and the dashboard chases what is due from day one. Pure: the
// worker checks rows against the org's log and its members and writes them
// (services/internal-audits/import.ts); the browser shows the same preview. The log's own CSV export
// (correctiveActionLogCsv) reads back in as no change.
//
// Nothing is guessed that an auditor would read as a record:
// - a row needs the date raised and the nonconformity; a row missing one is left out and the preview
//   says why;
// - the shop's own CAR number is kept when the file has one (an auditor follows it from the NCR or the
//   customer's SCAR), and a number already in the log is left as it is; rows without one get the next
//   CA-nnnn;
// - each stage after the problem comes in only when the log's own rules accept it, as the form does:
//   the date the action was done needs a root cause (validateCaDates and the form's rule), and a check
//   that it worked needs the action done first and a date no earlier. A stage the rules refuse comes
//   in as the stage before, and the preview says why;
// - a closed action needs a closing or checked date: "Closed" in a status column alone is not read
//   (the log works its stage out), and a row that says closed with no date comes in open, noted. When
//   a closed row does not say what was checked, its notes say so in words rather than inventing a
//   check;
// - the owner is a member of this workspace only when the worker finds the name or email among its
//   members; any other name is noted and the action comes in with no owner (the dashboard then asks
//   for one);
// - the clause is kept only when it is a clause in this workspace's ISO 9001 list.
// Where the problem came from is a label for sorting: read from a cell, else Other, and the preview
// says which.

import { IMPORT_MAX_BYTES, IMPORT_MAX_ROWS, parseCsv } from "./controls/csv-import";
import {
  type DateOrder,
  type DateOrderRead,
  parsePoamDate,
  readDateOrder,
} from "./controls/poam-import";
import {
  CA_SOURCE_LABEL,
  CA_SOURCES,
  type CaSource,
  suggestedVerifyDue,
  validateCaDates,
} from "./internal-audits";
import { qualityClauseById } from "./quality";
import { UNCALCULATED } from "./xlsx";

/** The longest CAR number kept from a file (the log's own are CA-0001). */
export const CA_REF_MAX = 40;
/** The form's limit on each text field (routes/org, caBody). */
export const CA_TEXT_MAX = 4000;
export const CA_NAME_MAX = 200;

export type CaColumnKind =
  | "ref"
  | "raisedOn"
  | "source"
  | "clause"
  | "nonconformity"
  | "containment"
  | "rootCause"
  | "action"
  | "owner"
  | "dueOn"
  | "completedOn"
  | "verifyDueOn"
  | "verifiedOn"
  | "verifiedBy"
  | "effective"
  | "verificationNotes"
  | "status"
  | "closedOn";

/** The fields a row comes in with, after the log's rules (the worker adds the owner and the number). */
export interface CaImportFields {
  source: CaSource;
  clauseId: string | null;
  nonconformity: string;
  containment: string;
  rootCause: string;
  action: string;
  raisedOn: string;
  dueOn: string | null;
  completedOn: string | null;
  verifyDueOn: string | null;
  verifiedOn: string | null;
  verifiedByName: string;
  effective: boolean | null;
  verificationNotes: string;
  closedOn: string | null;
}

export interface CaImportRow {
  /** 1-based line in the file (the Excel row for a workbook). */
  line: number;
  /** The file's CAR number, or "" when it has none (the log numbers it). */
  ref: string;
  sourceFrom: "file" | "default";
  /** The owner's name or email as the file gives it; the worker matches it to a member. */
  ownerCell: string;
  fields: CaImportFields;
}

export interface CaImportIssue {
  line: number | null;
  message: string;
}

export interface CaImportPlan {
  columns: Record<CaColumnKind, string | null>;
  dates: DateOrderRead;
  rows: CaImportRow[];
  issues: CaImportIssue[];
}

const normalise = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Same CAR: the same number, ignoring case, spaces and the dash or space between letters and digits. */
export const caRefKey = (ref: string) =>
  ref
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "");

/** Undo the export's formula guard: a leading ' before = + - @ is the guard, not the value. */
const unguard = (s: string) => (/^'[=+\-@]/.test(s) ? s.slice(1) : s);

const words = (s: string) => normalise(s).replace(/\d+/g, " ").replace(/\s+/g, " ").trim();

const CLEAN = /^[^\p{Cc}\s](?:[^\p{Cc}]*[^\p{Cc}\s])?$/u;

// ---- cells ----

const SOURCE_BY_LABEL = new Map(
  CA_SOURCES.map((s) => [words(CA_SOURCE_LABEL[s]), s] as [string, CaSource]),
);

/** Where the problem came from, from the words a log uses; null when none say it. */
export function parseCaSource(cell: string): CaSource | null {
  const n = words(cell);
  if (!n) return null;
  const exact = SOURCE_BY_LABEL.get(n);
  if (exact) return exact;
  if (/\binternal (audit|qms audit|quality audit)\b|^(ia|internal)$/.test(n))
    return "internal_audit";
  if (
    /\b(external|registrar|certification|surveillance|recertification|customer|third party|second party|source) audit\b|\b(registrar|cb|dcma|nadcap)\b|^(external|audit finding)$/.test(
      n,
    )
  )
    return "external_audit";
  if (/\b(complaint|customer feedback|customer concern|customer car|scar from customer)\b/.test(n))
    return "customer_complaint";
  if (/\b(return|returned|rma|reject(ed|ion)?|escape|field failure|customer ncr)\b/.test(n))
    return "customer_return";
  if (/\b(supplier|vendor|subcontractor|outside process|scar|receiving|incoming)\b/.test(n))
    return "supplier";
  if (
    /\b(process|in process|internal ncr|ncr|shop floor|production|inspection|final|machining|employee|operator|management review|risk|calibration|gauge|preventive)\b/.test(
      n,
    )
  )
    return "process";
  if (/\binternal audit\b|\baudit\b/.test(n)) return "internal_audit";
  return n === "other" ? "other" : null;
}

/**
 * An ISO 9001 clause id from a cell: "10.2", "ISO 9001 8.7", "Cl. 8.5.1". Null when the cell has no
 * number this workspace's clause list has.
 */
export function parseCaClause(cell: string): string | null {
  const m = /(\d{1,2}(?:\.\d{1,2}){0,3})/.exec(cell.replace(/\b9001\b|\b2015\b/g, " "));
  if (!m?.[1]) return null;
  const id = `iso9001-${m[1]}`;
  return qualityClauseById(id) ? id : null;
}

/** Was the action effective: yes, no, or not said. */
export function parseEffective(cell: string): boolean | null {
  const n = normalise(cell);
  if (!n) return null;
  if (/^(yes|y|true|effective|ok|pass|passed|verified|closed effective|1)$/.test(n)) return true;
  if (/^(no|n|false|not effective|ineffective|fail|failed|0)$/.test(n)) return false;
  return null;
}

// ---- columns ----

// Tried in this order, each taking the first free column whose header matches, so "Check due" is not
// the check, "Verified by" is not the verified date, "Action due" is not the action, "Action done" is
// not the action, and "Root cause" is not a cause of anything else.
const HEADER_HINTS: [CaColumnKind, RegExp][] = [
  [
    "verifiedBy",
    /\b(verified|checked|verification|effectiveness (check|verification)) by\b|^verifier$/,
  ],
  [
    "verifyDueOn",
    /\bcheck due\b|\b(verification|verify|effectiveness)( check)? (due|due date|date due)\b|\bdue to verify\b|\bdate to verify\b/,
  ],
  [
    "verificationNotes",
    /\bwhat was checked\b|\b(verification|effectiveness)( check)? (notes?|comments?|evidence|method|details|results?)\b|\bevidence of effectiveness\b/,
  ],
  [
    "verifiedOn",
    /\bchecked on\b|\b(verified|verification|effectiveness)( check)?( on| date)?$|\bdate (verified|checked)\b|\bverification date\b/,
  ],
  ["effective", /^(effective|effective yes no|effective y n|was it effective|effectiveness)$/],
  [
    "closedOn",
    /\bclosed( on| date)?$|\bdate closed\b|\bclose (date|out date)\b|\bclosure date\b|\bdate of closure\b/,
  ],
  [
    "completedOn",
    /\baction (done|completed|complete|implemented)( on| date)?\b|\b(date )?(completed|implemented)( on| date)?$|\bcompletion date\b|\bdate (completed|implemented)\b/,
  ],
  [
    "dueOn",
    /\baction due\b|^(due|due date|target date|target|date due|target completion|due on|planned completion)$|\b(target|due) date\b/,
  ],
  ["rootCause", /\broot cause\b|^(cause|causes|why|5 why|five why|cause analysis)$/],
  [
    "containment",
    /\bcorrection\b|\bcontainment\b|\bimmediate action\b|\bquick fix\b|^(contain|interim action)$/,
  ],
  [
    "owner",
    /^(owner|responsible|assigned to|assignee|action owner|responsibility|who|person responsible|responsible person|champion|lead)$|\bowner\b|\bassigned to\b|\bresponsible\b/,
  ],
  [
    "raisedOn",
    /\braised on\b|\bdate (raised|opened|issued|initiated|reported|logged|written|received|found)\b|^(date|opened|raised|issued|initiated|open date|date opened|car date|capa date|issue date)$|\b(open|issue|report|initiation) date\b/,
  ],
  [
    "source",
    /^(source|origin|type|car type|capa type|category|raised from|found by|from|source of nc|nc source)$|\bsource\b|\borigin\b/,
  ],
  [
    "clause",
    /\bclause\b|\b(iso|as9100|standard) (ref|reference|requirement|clause)\b|^(iso 9001|requirement)$/,
  ],
  [
    "action",
    /\bcorrective action\b|^(action|actions|action taken|action plan|actions taken|planned action|permanent action|permanent corrective action|pca)$/,
  ],
  [
    "nonconformity",
    /\bnonconform\w*\b|\bnon conform\w*\b|\bdescription\b|^(problem|issue|finding|problem statement|issue description|defect|complaint|details|what happened|what is wrong|concern)$/,
  ],
  ["status", /^(car |capa |ca )?status$|^(state|stage)$/],
  [
    "ref",
    /^(ref|reference|no|number|id|car|car no|car number|car num|car id|capa|capa no|capa number|capa id|ca|ca no|ca number|ca id|corrective action no|corrective action number|scar no|scar number)$/,
  ],
];

const LABEL: Record<CaColumnKind, string> = {
  ref: "CAR number",
  raisedOn: "raised on",
  source: "source",
  clause: "clause",
  nonconformity: "nonconformity",
  containment: "correction",
  rootCause: "root cause",
  action: "corrective action",
  owner: "owner",
  dueOn: "action due",
  completedOn: "action done",
  verifyDueOn: "check due",
  verifiedOn: "checked on",
  verifiedBy: "checked by",
  effective: "effective",
  verificationNotes: "what was checked",
  status: "status",
  closedOn: "closed on",
};

export const CA_COLUMN_KINDS = Object.keys(LABEL) as CaColumnKind[];

const hint = (k: CaColumnKind) => HEADER_HINTS.find(([kind]) => kind === k)?.[1] as RegExp;
const NC_RE = hint("nonconformity");
const RAISED_RE = hint("raisedOn");

/** Index of the header row: the first of the top 20 with a nonconformity and a date-raised header. */
function findHeader(table: string[][]): number {
  for (let r = 0; r < Math.min(table.length, 20); r++) {
    const cells = (table[r] ?? []).map(normalise);
    if (cells.some((v) => NC_RE.test(v)) && cells.some((v) => RAISED_RE.test(v))) return r;
  }
  return -1;
}

const DATE_KINDS = [
  "raisedOn",
  "dueOn",
  "completedOn",
  "verifyDueOn",
  "verifiedOn",
  "closedOn",
] as const;
type DateKind = (typeof DATE_KINDS)[number];
const LONG = new Set<CaColumnKind>([
  "nonconformity",
  "containment",
  "rootCause",
  "action",
  "verificationNotes",
]);
const BLANK = /^(n ?a|none|nil|tbd|pending|open|-+)$/;

/**
 * Read a corrective-action log. `today` (YYYY-MM-DD) refuses dates in the future, as the form does;
 * `dateOrder` is the person's choice for numeric dates, else it is detected.
 */
export function planCaImport(csv: string, today: string, dateOrder?: DateOrder): CaImportPlan {
  const columns = Object.fromEntries(CA_COLUMN_KINDS.map((k) => [k, null])) as Record<
    CaColumnKind,
    string | null
  >;
  const issues: CaImportIssue[] = [];
  const plan: CaImportPlan = { columns, dates: readDateOrder([], dateOrder), rows: [], issues };
  if (csv.length > IMPORT_MAX_BYTES) {
    issues.push({
      line: null,
      message: "The file is over 1 MB. Save only the corrective-action log as CSV.",
    });
    return plan;
  }
  const table = parseCsv(csv);
  if (table.length > IMPORT_MAX_ROWS) {
    issues.push({
      line: null,
      message: `The file has over ${IMPORT_MAX_ROWS} rows. Save only the corrective-action log as CSV.`,
    });
    return plan;
  }
  const headerRow = findHeader(table);
  if (headerRow < 0) {
    issues.push({
      line: null,
      message:
        'No header row with a date raised and a nonconformity was found. Name the columns "Raised on" and "Nonconformity" and import again.',
    });
    return plan;
  }
  const header = table[headerRow] ?? [];
  const col = Object.fromEntries(CA_COLUMN_KINDS.map((k) => [k, -1])) as Record<
    CaColumnKind,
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
  if (col.source < 0)
    issues.push({
      line: null,
      message:
        'No column says where each problem came from (internal audit, customer complaint, supplier, the shop); every action comes in as Other. Add a "Source" column to sort them.',
    });

  const cellAt = (r: number, kind: CaColumnKind) => {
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
    if (!(table[r] ?? []).some((v) => v.trim())) continue;
    const raw = (kind: CaColumnKind) => cellAt(r, kind);
    const used = CA_COLUMN_KINDS.filter((k) => raw(k) === UNCALCULATED);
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
    const clipped = new Map<CaColumnKind, string>();
    const clip = (kind: CaColumnKind) => {
      const got = clipped.get(kind) ?? clipOnce(kind);
      clipped.set(kind, got);
      return got;
    };
    const clipOnce = (kind: CaColumnKind) => {
      const max = LONG.has(kind) ? CA_TEXT_MAX : CA_NAME_MAX;
      const v = LONG.has(kind) ? raw(kind) : raw(kind).replace(/\s+/g, " ");
      if (BLANK.test(normalise(v)) && kind !== "nonconformity") return "";
      if (v.length <= max) return v;
      note(`the ${LABEL[kind]} is over ${max} characters; the first ${max} are imported.`);
      return v.slice(0, max).trim();
    };

    let ref = "";
    let refKey = "";
    if (refCell) {
      if (refCell.length > CA_REF_MAX || !CLEAN.test(refCell)) {
        issues.push({
          line,
          message: `"${refCell.slice(0, 50)}" is not a CAR number this log keeps (up to ${CA_REF_MAX} printable characters); the row is left out.`,
        });
        continue;
      }
      refKey = caRefKey(refCell);
      const prior = seen.get(refKey);
      if (prior !== undefined) {
        note(`same CAR number as line ${prior}; only line ${prior} is imported.`);
        continue;
      }
      ref = refCell;
    }

    const dates: Partial<Record<DateKind, string>> = {};
    for (const k of DATE_KINDS) {
      const v = raw(k);
      if (!v || BLANK.test(normalise(v))) continue;
      const d = parsePoamDate(v, order);
      if (!d) note(`"${v.slice(0, 30)}" in ${LABEL[k]} is not a date this import reads.`);
      else dates[k] = d;
    }
    const nonconformity = clip("nonconformity").trim();
    const missing: string[] = [];
    if (!dates.raisedOn) missing.push("the date raised");
    if (!nonconformity) missing.push("the nonconformity");
    if (missing.length) {
      const anything = (table[r] ?? []).some((v, c) => c !== col.ref && v.trim());
      if (anything) note(`no ${missing.join(" or ")}, so the row is left out.`);
      continue;
    }
    const raisedOn = dates.raisedOn as string;
    const base = validateCaDates(
      { raisedOn, dueOn: null, completedOn: null, verifyDueOn: null },
      today,
    );
    if (base.length) {
      note(`${base.join(" ")} The row is left out.`);
      continue;
    }

    const sourceCell = raw("source");
    let source = parseCaSource(sourceCell);
    let sourceFrom: CaImportRow["sourceFrom"] = "file";
    if (!source) {
      if (sourceCell)
        note(
          `"${sourceCell.slice(0, 40)}" is not a source this log sorts by (internal audit, customer or registrar audit, customer complaint, returned parts, supplier, the shop); it is read as Other.`,
        );
      source = "other";
      sourceFrom = "default";
    }

    const clauseCell = raw("clause");
    const clauseId = clauseCell ? parseCaClause(clauseCell) : null;
    if (clauseCell && !clauseId && !BLANK.test(normalise(clauseCell)))
      note(
        `"${clauseCell.slice(0, 30)}" is not an ISO 9001 clause in this workspace's list; it is left blank.`,
      );

    const rootCause = clip("rootCause").trim();
    const fields: CaImportFields = {
      source,
      clauseId,
      nonconformity,
      containment: clip("containment").trim(),
      rootCause,
      action: clip("action").trim(),
      raisedOn,
      dueOn: dates.dueOn ?? null,
      completedOn: null,
      verifyDueOn: dates.verifyDueOn ?? null,
      verifiedOn: null,
      verifiedByName: "",
      effective: null,
      verificationNotes: "",
      closedOn: null,
    };

    // The action done: needs a root cause (the form's rule) and a date the rules accept.
    if (dates.completedOn) {
      const errs = validateCaDates(
        { raisedOn, dueOn: null, completedOn: dates.completedOn, verifyDueOn: null },
        today,
      );
      if (!rootCause)
        note(
          `the action done on ${dates.completedOn} is not recorded: no root cause is given. It comes in at "Find the cause".`,
        );
      else if (errs.length) note(`the action done date is not recorded: ${errs.join(" ")}`);
      else fields.completedOn = dates.completedOn;
    }

    // The check, then the closing: each only on top of an action done, dated no earlier, never future.
    const effectiveCell = raw("effective");
    let effective = parseEffective(effectiveCell);
    if (effectiveCell && effective === null && !BLANK.test(normalise(effectiveCell)))
      note(`"${effectiveCell.slice(0, 30)}" in effective is not yes or no; it is not read.`);
    const closedOn = dates.closedOn ?? null;
    const checkedOn = dates.verifiedOn ?? (effective !== false ? closedOn : null);
    if (closedOn && effective === null) effective = true;
    const statusSaysClosed = /\b(closed|complete|completed|done|effective)\b/.test(
      normalise(raw("status")),
    );
    const verifiedBy = clip("verifiedBy");
    const checkNotes = clip("verificationNotes").trim();
    if (checkedOn && effective !== null) {
      const why = !fields.completedOn
        ? "the action has no date it was done"
        : checkedOn > today
          ? "the check is dated in the future"
          : checkedOn < fields.completedOn
            ? "the check comes before the action was done"
            : closedOn && closedOn < checkedOn
              ? "it was closed before the check"
              : closedOn && closedOn > today
                ? "the closing is dated in the future"
                : "";
      if (why) {
        note(
          `the ${effective ? "closing" : "check"} on ${checkedOn} is not recorded: ${why}. It comes in open; record the check on the Audits tab.`,
        );
      } else {
        fields.verifiedOn = checkedOn;
        fields.verifiedByName = verifiedBy;
        fields.effective = effective;
        fields.verificationNotes =
          checkNotes ||
          `${effective ? "Closed" : "Found not effective"} in the imported log on ${checkedOn}; the log did not say what was checked.`;
        if (effective) fields.closedOn = closedOn ?? checkedOn;
      }
    } else if (statusSaysClosed && !checkedOn) {
      note(
        "the status says closed but no closed or checked date is given, so it comes in open; record the check on the Audits tab.",
      );
    }
    if (!fields.verifiedOn && checkNotes) fields.verificationNotes = checkNotes;
    if (fields.completedOn && !fields.closedOn && !fields.verifyDueOn)
      fields.verifyDueOn = suggestedVerifyDue(fields.completedOn);

    if (refKey) seen.set(refKey, line);
    plan.rows.push({ line, ref, sourceFrom, ownerCell: clip("owner"), fields });
  }
  if (!plan.rows.length && !issues.length)
    issues.push({ line: null, message: "No corrective-action rows were found under the header." });
  return plan;
}

/** How many rows of a sheet would import; the browser picks the sheet with the most. */
export function caRowsIn(csv: string, today: string): number {
  return planCaImport(csv, today).rows.length;
}
