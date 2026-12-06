// Nonconforming parts, import: an existing NCR log (the red-tag spreadsheet a shop keeps now, saved as
// CSV, or the chosen sheet of an .xlsx turned into CSV in the browser by controls/sheet-import.ts) read
// into the NCR log, so a shop moves in with its history and the management review counts last year's
// nonconformities from day one. Pure: the worker checks rows against the org's log and writes them
// (services/nonconforming/import.ts); the browser shows the same preview. The log's own CSV export
// (ncrCsv) reads back in as no change.
//
// Nothing is guessed that an auditor would read as a record:
// - a row needs the date found, what is wrong, the part number or the job, and the number of pieces as
//   a whole number; a row missing one is left out and the preview says why;
// - the shop's own NCR number is kept when the file has one (an auditor follows it from the red tag),
//   and a number already in the log is left as it is; rows without one get the next NCR-nnnn;
// - each stage after the finding (the disposition, the re-inspection, the closing) comes in only when
//   the log's own rules (validateNcr) accept it: a disposition with no one who decided it or no date
//   comes in as awaiting disposition, with the file's words kept in the disposition notes, so the log
//   never shows a decision nobody can vouch for;
// - a corrective-action number is linked only when that corrective action is in this workspace's log;
//   any other is kept as text in the disposition notes;
// - the status column is never read as a record (the log works it out); a "closed" status with no
//   closed date is noted, and the NCR comes in open.
// Where the parts were found is a label for sorting: read from a cell, else Other, and the preview says
// which. A cost column ("Cost", "Scrap cost", "COPQ") is read as an amount of the shop's money; a cell
// that is not one is noted and the NCR comes in with no cost.

import { IMPORT_MAX_BYTES, IMPORT_MAX_ROWS, parseCsv } from "./controls/csv-parse";
import {
  type DateOrder,
  type DateOrderRead,
  parsePoamDate,
  readDateOrder,
} from "./controls/poam-import";
import {
  DISPOSITION_LABEL,
  DISPOSITIONS,
  type Disposition,
  NCR_SHORT_MAX,
  NCR_SOURCE_LABEL,
  NCR_SOURCES,
  NCR_TEXT_MAX,
  type NcrFields,
  type NcrSource,
  parseMoney,
  validateNcr,
} from "./nonconforming";
import { UNCALCULATED } from "./xlsx";

/** The longest NCR number kept from a file (the log's own are NCR-0001). */
export const NCR_REF_MAX = 40;
export const NCR_REV_MAX = 40;

export type NcrColumnKind =
  | "ref"
  | "foundOn"
  | "source"
  | "partNumber"
  | "partRev"
  | "jobRef"
  | "customer"
  | "supplier"
  | "quantity"
  | "description"
  | "containment"
  | "disposition"
  | "dispositionBy"
  | "dispositionOn"
  | "customerApproval"
  | "dispositionNotes"
  | "reinspectedOn"
  | "reinspectedBy"
  | "correctiveAction"
  | "status"
  | "closedOn"
  | "cost";

/** Columns found and never imported: a part's own name is not what is wrong with it. */
type IgnoredKind = "partDescription";

export interface NcrImportRow {
  /** 1-based line in the file (the Excel row for a workbook). */
  line: number;
  /** The file's NCR number, or "" when it has none (the log numbers it). */
  ref: string;
  sourceFrom: "file" | "default";
  /** The file's corrective-action number, linked by the worker only when it is in the log. */
  correctiveActionCell: string;
  /** The stages the row keeps, after the log's rules: what it comes in as. */
  fields: Omit<NcrFields, "correctiveActionRef">;
}

export interface NcrImportIssue {
  line: number | null;
  message: string;
}

export interface NcrImportPlan {
  columns: Record<NcrColumnKind, string | null>;
  dates: DateOrderRead;
  rows: NcrImportRow[];
  issues: NcrImportIssue[];
}

const normalise = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Same NCR: the same number, ignoring case, spaces and the dash or space between letters and digits. */
export const ncrRefKey = (ref: string) =>
  ref
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, "");

/** Undo the export's formula guard: a leading ' before = + - @ is the guard, not the value. */
const unguard = (s: string) => (/^'[=+\-@]/.test(s) ? s.slice(1) : s);

/** The words of a where-found or disposition cell, without the numbers ("RTV 2231", "CNC2"). */
const words = (s: string) => normalise(s).replace(/\d+/g, " ").replace(/\s+/g, " ").trim();

const CLEAN = /^[^\p{Cc}\s](?:[^\p{Cc}]*[^\p{Cc}\s])?$/u;

// ---- cells ----

const SOURCE_BY_LABEL = new Map(
  NCR_SOURCES.map((s) => [normalise(NCR_SOURCE_LABEL[s]), s] as [string, NcrSource]),
);

/** Where the parts were found, from the words a log uses; null when none say it. */
export function parseNcrSource(cell: string): NcrSource | null {
  const n = words(cell);
  if (!n) return null;
  const exact = SOURCE_BY_LABEL.get(n);
  if (exact) return exact;
  if (/\b(customer|rma|field|returned|return|escape|complaint)\b/.test(n)) return "customer_return";
  if (/\b(receiving|receipt|incoming|received|supplier|vendor|outside process|ri)\b/.test(n))
    return "receiving";
  if (/\b(final|fi|outgoing|shipping|pre ship|preship|packing)\b/.test(n))
    return "final_inspection";
  if (
    /\b(in process|inprocess|process|ip|machining|machine|production|shop floor|first piece|first article|fai|setup|set up|operator|cnc|mill|lathe|weld|assembly)\b/.test(
      n,
    )
  )
    return "in_process";
  return n === "other" ? "other" : null;
}

const DISPOSITION_BY_LABEL = new Map(
  DISPOSITIONS.flatMap((d) => {
    const label = DISPOSITION_LABEL[d];
    return [
      [normalise(label), d],
      [normalise(label.split(" (")[0] ?? label), d],
    ] as [string, Disposition][];
  }),
);

/**
 * The disposition from the words a log uses: use as is (UAI), rework, repair, scrap, return to
 * supplier (RTV). "Accept" alone is not read: it can mean use as is or that the part was good.
 */
export function parseDisposition(cell: string): Disposition | null {
  const n = words(cell);
  if (!n) return null;
  const exact = DISPOSITION_BY_LABEL.get(n);
  if (exact) return exact;
  if (/^(uai|uas|use as is|use as it is|use|accept as is)$|\buse as is\b/.test(n))
    return "use_as_is";
  if (/^(rw|rwk|re work|rework(ed)?)$|\brework\b/.test(n)) return "rework";
  if (/^(rp|rpr|repair(ed)?)$|\brepair\b/.test(n)) return "repair";
  if (/^(sc|scr|scrap(ped)?)$|\bscrap\b/.test(n)) return "scrap";
  if (
    /^(rtv|rts|return)$|\breturn(ed)? to (the )?(supplier|vendor|manufacturer|subcontractor|sub)\b/.test(
      n,
    )
  )
    return "return_to_supplier";
  return null;
}

/** A whole number of pieces: "6", "6 pcs", "1,200". Null when the cell is not one. */
export function parseQuantity(cell: string): number | null {
  const m =
    /^([1-9]\d{0,2}(?:,\d{3})+|\d+)(?:\.0+)?\s*(?:pcs?|pieces?|ea|each|parts?|units?)?\.?$/i.exec(
      cell.trim(),
    );
  if (!m) return null;
  const q = Number((m[1] ?? "").replace(/,/g, ""));
  return Number.isSafeInteger(q) ? q : null;
}

// ---- columns ----

// Tried in this order, each taking the first free column whose header matches, so "Disposition by"
// is not the disposition, "Re-inspected on" is not the found date, "Found on" (a date) is not "Found"
// (where), and "Part number" is not the NCR number.
const HEADER_HINTS: [NcrColumnKind | IgnoredKind, RegExp][] = [
  ["partDescription", /^(part|item|drawing) (description|name)$/],
  [
    "dispositionBy",
    /\bdisposition(ed)? by\b|\bmrb (by|members?|signature|sign off)\b|\bdecided by\b|\bapproved by\b/,
  ],
  ["dispositionOn", /\bdisposition (date|on|dated)\b|\bdate (of )?disposition(ed)?\b|\bmrb date\b/],
  ["dispositionNotes", /\bdisposition (notes?|comments?|instructions?|details?|remarks?)\b/],
  ["reinspectedBy", /\bre ?inspect(ed|ion)? by\b|\bverified by\b/],
  [
    "reinspectedOn",
    /\bre ?inspect(ed|ion)?( on| date)?\b|\bverif(ied|ication)( on| date)?$|\bdate re ?inspected\b/,
  ],
  [
    "closedOn",
    /\bclosed( on| date)?$|\bdate closed\b|\bclose (date|out date)\b|\bclosure date\b|\bdate of closure\b/,
  ],
  [
    "correctiveAction",
    /\bcorrective action\b|^(car|capa|ca|scar)( no| number| num| ref| id)?$|\bcar (no|number|ref)\b/,
  ],
  [
    "customerApproval",
    /\bcustomer (approval|concession|deviation|waiver|authori[sz]ation)\b|^(concession|deviation|waiver)( no| number| num)?$/,
  ],
  ["disposition", /\bdisposition\b|^(mrb|decision|action taken|action)$/],
  ["containment", /\bcontainment\b|\bimmediate action\b|\bquarantine\b|\bcontain(ed)?\b/],
  [
    "foundOn",
    /\b(date )?found on\b|\bdate (found|opened|raised|issued|reported|detected|identified|written|logged)\b|^(date|opened|raised|issued|reported|date opened|ncr date|open date)$|\b(found|open|issue|report) date\b/,
  ],
  [
    "source",
    /^(found|where found|found at|found in|source|detected at|detected by|detected in|stage|origin|area found|inspection stage)$|\bwhere (found|detected)\b|\bfound (at|in|during)\b|\bsource\b|\bnc type\b/,
  ],
  [
    "partRev",
    /^(rev|revision|part rev|rev level|drawing rev|dwg rev|part revision|rev no|rev letter)$/,
  ],
  [
    "partNumber",
    /\bpart( no| number| num| id)?$|^(p n|pn|part|item|item no|item number|drawing|drawing no|dwg|dwg no)$/,
  ],
  [
    "jobRef",
    /^(job|job no|job number|job po|job or po|wo|w o|work order|work order no|traveler|traveller|po|po no|purchase order|order|order no|lot|lot no|batch)$|\bjob\b|\bwork order\b/,
  ],
  ["customer", /^customer( name)?$/],
  ["supplier", /^(supplier|vendor|subcontractor|outside processor|supplier name|vendor name)$/],
  [
    "quantity",
    /^(qty|quantity|pcs|pieces|qty rejected|qty affected|qty nc|qty nonconforming|quantity rejected|quantity affected|reject qty|nc qty|no of pieces|number of pieces|qty found)$|\bqty\b|\bquantity\b/,
  ],
  [
    "description",
    /\bdescription\b|^(nonconformance|nonconformity|nonconforming condition|defect|defects|problem|issue|condition|discrepancy|what is wrong|reason|finding|details)$|\b(defect|discrepancy|nonconform\w*) (description|details)\b/,
  ],
  ["status", /^(ncr )?status$|^state$/],
  [
    "cost",
    /^(cost|costs|ncr cost|total cost|scrap cost|rework cost|scrap value|cost of (poor quality|quality|nonconformance|nonconformity)|copq|loss)( usd| eur| gbp)?$|\b(cost|copq)\b(?! (cent(er|re)|code))/,
  ],
  [
    "ref",
    /^(ncr|ncr no|ncr number|ncr num|ncr id|ncr ref|ncr reference|report no|report number|nc no|nc number|nonconformance no|nonconformance number|tag no|tag number|reject tag|red tag|no|number|id|ref)$/,
  ],
];

const LABEL: Record<NcrColumnKind, string> = {
  ref: "NCR number",
  foundOn: "found on",
  source: "where found",
  partNumber: "part number",
  partRev: "revision",
  jobRef: "job / PO",
  customer: "customer",
  supplier: "supplier",
  quantity: "quantity",
  description: "description",
  containment: "containment",
  disposition: "disposition",
  dispositionBy: "disposition by",
  dispositionOn: "disposition on",
  customerApproval: "customer approval",
  dispositionNotes: "disposition notes",
  reinspectedOn: "re-inspected on",
  reinspectedBy: "re-inspected by",
  correctiveAction: "corrective action",
  status: "status",
  closedOn: "closed on",
  cost: "cost",
};

export const NCR_COLUMN_KINDS = Object.keys(LABEL) as NcrColumnKind[];

const hint = (k: NcrColumnKind | IgnoredKind) =>
  HEADER_HINTS.find(([kind]) => kind === k)?.[1] as RegExp;
const DESC_RE = hint("description");
const FOUND_RE = hint("foundOn");

/** Index of the header row: the first of the top 20 with a description and a date-found header. */
function findHeader(table: string[][]): number {
  for (let r = 0; r < Math.min(table.length, 20); r++) {
    const cells = (table[r] ?? []).map(normalise);
    if (cells.some((v) => DESC_RE.test(v)) && cells.some((v) => FOUND_RE.test(v))) return r;
  }
  return -1;
}

const DATE_KINDS = ["foundOn", "dispositionOn", "reinspectedOn", "closedOn"] as const;
type DateKind = (typeof DATE_KINDS)[number];
const SHORT: Record<string, number> = { partRev: NCR_REV_MAX };
const LONG = new Set<NcrColumnKind>(["description", "containment", "dispositionNotes"]);
const BLANK = /^(n ?a|none|nil|tbd|pending|open|-+)$/;

/**
 * Read an NCR log. `today` (YYYY-MM-DD) refuses dates in the future, as the form does; `dateOrder` is
 * the person's choice for numeric dates, else it is detected.
 */
export function planNcrImport(csv: string, today: string, dateOrder?: DateOrder): NcrImportPlan {
  const columns = Object.fromEntries(NCR_COLUMN_KINDS.map((k) => [k, null])) as Record<
    NcrColumnKind,
    string | null
  >;
  const issues: NcrImportIssue[] = [];
  const plan: NcrImportPlan = { columns, dates: readDateOrder([], dateOrder), rows: [], issues };
  if (csv.length > IMPORT_MAX_BYTES) {
    issues.push({ line: null, message: "The file is over 1 MB. Save only the NCR log as CSV." });
    return plan;
  }
  const table = parseCsv(csv);
  if (table.length > IMPORT_MAX_ROWS) {
    issues.push({
      line: null,
      message: `The file has over ${IMPORT_MAX_ROWS} rows. Save only the NCR log as CSV.`,
    });
    return plan;
  }
  const headerRow = findHeader(table);
  if (headerRow < 0) {
    issues.push({
      line: null,
      message:
        'No header row with a date found and a description was found. Name the columns "Found on" and "Description" and import again.',
    });
    return plan;
  }
  const header = table[headerRow] ?? [];
  const col = Object.fromEntries(NCR_COLUMN_KINDS.map((k) => [k, -1])) as Record<
    NcrColumnKind,
    number
  >;
  const taken = new Set<number>();
  for (const [kind, re] of HEADER_HINTS) {
    for (let c = 0; c < header.length; c++) {
      if (taken.has(c)) continue;
      const h = normalise(header[c] ?? "");
      if (h && re.test(h)) {
        taken.add(c);
        if (kind !== "partDescription") {
          col[kind] = c;
          columns[kind] = (header[c] ?? "").trim();
        }
        break;
      }
    }
  }
  if (col.source < 0)
    issues.push({
      line: null,
      message:
        'No column says where the parts were found (receiving, in process, final inspection, customer return); every NCR comes in as Other. Add a "Found" column to sort them.',
    });

  const cellAt = (r: number, kind: NcrColumnKind) => {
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
    const raw = (kind: NcrColumnKind) => cellAt(r, kind);
    const used = NCR_COLUMN_KINDS.filter((k) => raw(k) === UNCALCULATED);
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
    // Each cell is read once per row, so a second read of a column never repeats its note.
    const clipped = new Map<NcrColumnKind, string>();
    const clip = (kind: NcrColumnKind) => {
      const got = clipped.get(kind) ?? clipOnce(kind);
      clipped.set(kind, got);
      return got;
    };
    const clipOnce = (kind: NcrColumnKind) => {
      const max = SHORT[kind] ?? (LONG.has(kind) ? NCR_TEXT_MAX : NCR_SHORT_MAX);
      const v = LONG.has(kind) ? raw(kind) : raw(kind).replace(/\s+/g, " ");
      if (BLANK.test(normalise(v)) && kind !== "description") return "";
      if (v.length <= max) return v;
      note(`the ${LABEL[kind]} is over ${max} characters; the first ${max} are imported.`);
      return v.slice(0, max).trim();
    };

    let ref = "";
    let refKey = "";
    if (refCell) {
      if (refCell.length > NCR_REF_MAX || !CLEAN.test(refCell)) {
        issues.push({
          line,
          message: `"${refCell.slice(0, 50)}" is not an NCR number this log keeps (up to ${NCR_REF_MAX} printable characters); the row is left out.`,
        });
        continue;
      }
      refKey = ncrRefKey(refCell);
      const prior = seen.get(refKey);
      if (prior !== undefined) {
        note(`same NCR number as line ${prior}; only line ${prior} is imported.`);
        continue;
      }
      // Claimed only when the row is imported (below): a row left out does not take its number.
      ref = refCell;
    }

    // The finding: what the log needs before anything else.
    const dates: Partial<Record<DateKind, string>> = {};
    for (const k of DATE_KINDS) {
      const v = raw(k);
      if (!v || BLANK.test(normalise(v))) continue;
      const d = parsePoamDate(v, order);
      if (!d) note(`"${v.slice(0, 30)}" in ${LABEL[k]} is not a date this import reads.`);
      else dates[k] = d;
    }
    const description = clip("description");
    const partNumber = clip("partNumber");
    const jobRef = clip("jobRef");
    const qtyCell = raw("quantity");
    const quantity = qtyCell ? parseQuantity(qtyCell) : null;
    const missing: string[] = [];
    if (!dates.foundOn) missing.push("the date found");
    if (!description.trim()) missing.push("what is wrong");
    if (!partNumber && !jobRef) missing.push("a part number or job");
    if (quantity === null || quantity < 1)
      missing.push(
        !qtyCell
          ? "a quantity"
          : quantity === null
            ? `a quantity ("${qtyCell.slice(0, 20)}" is not a whole number)`
            : `a quantity of at least 1 ("${qtyCell.slice(0, 20)}")`,
      );
    if (missing.length) {
      const anything = (table[r] ?? []).some((v, c) => c !== col.ref && v.trim());
      if (anything) note(`no ${missing.join(", ")}, so the row is left out.`);
      continue;
    }

    const sourceCell = raw("source");
    let source = parseNcrSource(sourceCell);
    let sourceFrom: NcrImportRow["sourceFrom"] = "file";
    if (!source) {
      if (sourceCell)
        note(
          `"${sourceCell.slice(0, 40)}" is not where-found this log sorts by (receiving, in process, final inspection, customer return); it is read as Other.`,
        );
      source = "other";
      sourceFrom = "default";
    }

    const costCell = raw("cost");
    let costCents: number | null = null;
    if (costCell && !BLANK.test(normalise(costCell))) {
      costCents = parseMoney(costCell);
      if (costCents === null)
        note(
          `"${costCell.slice(0, 30)}" in cost is not an amount this import reads (like 1250 or 1,250.50); the NCR comes in with no cost.`,
        );
    }

    const notes: string[] = [];
    const dispNotes = clip("dispositionNotes");
    if (dispNotes) notes.push(dispNotes);
    const fields: NcrImportRow["fields"] = {
      foundOn: dates.foundOn as string,
      source,
      partNumber,
      partRev: clip("partRev"),
      jobRef,
      customer: clip("customer"),
      supplier: clip("supplier"),
      quantity: quantity as number,
      description,
      containment: clip("containment"),
      disposition: null,
      dispositionBy: "",
      dispositionOn: null,
      customerApproval: "",
      dispositionNotes: "",
      reinspectedOn: null,
      reinspectedBy: "",
      closedOn: null,
      costCents,
    };
    const errorsOf = (f: NcrImportRow["fields"]) =>
      validateNcr({ ...f, correctiveActionRef: "" }, today);
    const base = errorsOf(fields);
    if (base.length) {
      note(`${base.join(" ")} The row is left out.`);
      continue;
    }

    // The disposition, then the re-inspection, then the closing: each kept only if the log's rules
    // accept it on top of what came before.
    const dispCell = raw("disposition");
    const disposition = parseDisposition(dispCell);
    const dispositionBy = clip("dispositionBy");
    const approval = clip("customerApproval");
    const byAndOn = `${dispositionBy ? `, by ${dispositionBy}` : ""}${dates.dispositionOn ? `, on ${dates.dispositionOn}` : ""}`;
    if (dispCell && !BLANK.test(normalise(dispCell)) && !disposition) {
      note(
        `"${dispCell.slice(0, 40)}" is not a disposition this log reads (use as is, rework, repair, scrap, return to supplier); the NCR comes in awaiting disposition, with those words in its notes.`,
      );
      notes.push(`Disposition in the imported log: ${dispCell.slice(0, 200)}${byAndOn}.`);
    }
    if (disposition) {
      const withDisp = {
        ...fields,
        disposition,
        dispositionBy,
        dispositionOn: dates.dispositionOn ?? null,
        customerApproval: approval,
      };
      const errs = errorsOf(withDisp);
      if (errs.length) {
        note(
          `the disposition (${DISPOSITION_LABEL[disposition].toLowerCase()}) is not recorded: ${errs.join(" ")} The NCR comes in awaiting disposition, with the file's words in its notes.`,
        );
        notes.push(`Disposition in the imported log: ${dispCell}${byAndOn}.`);
      } else Object.assign(fields, withDisp);
    } else if (dispositionBy || dates.dispositionOn) {
      // Who and when with no readable decision: kept as text, not as a disposition.
      if (!dispCell) notes.push(`Disposition in the imported log: none given${byAndOn}.`);
    }

    const reinspectedBy = clip("reinspectedBy");
    if (dates.reinspectedOn || reinspectedBy) {
      const withRe = {
        ...fields,
        reinspectedOn: dates.reinspectedOn ?? null,
        reinspectedBy,
      };
      const errs = errorsOf(withRe);
      if (!fields.disposition || !dates.reinspectedOn || errs.length) {
        const why = errs.length ? errs.join(" ") : "it gives no re-inspection date.";
        if (
          fields.disposition &&
          (fields.disposition === "rework" || fields.disposition === "repair")
        )
          note(`the re-inspection is not recorded: ${why} Record it on the NCRs tab.`);
        notes.push(
          `Re-inspection in the imported log: ${dates.reinspectedOn ?? "no date"}${reinspectedBy ? `, by ${reinspectedBy}` : ""}.`,
        );
      } else Object.assign(fields, withRe);
    }

    if (dates.closedOn) {
      const withClose = { ...fields, closedOn: dates.closedOn };
      const errs = errorsOf(withClose);
      if (errs.length) {
        note(`it comes in open: ${errs.join(" ")}`);
        notes.push(`Closed in the imported log on ${dates.closedOn}.`);
      } else fields.closedOn = dates.closedOn;
    } else if (/\b(closed|complete|completed|done)\b/.test(normalise(raw("status")))) {
      note(
        "the status says closed but no closed date is given, so it comes in open; close it on the NCRs tab.",
      );
    }

    if (approval && !fields.disposition)
      notes.push(`Customer approval in the imported log: ${approval}`);
    fields.dispositionNotes = notes.join("\n").slice(0, NCR_TEXT_MAX);
    if (refKey) seen.set(refKey, line);
    plan.rows.push({
      line,
      ref,
      sourceFrom,
      correctiveActionCell: clip("correctiveAction"),
      fields,
    });
  }
  if (!plan.rows.length && !issues.length)
    issues.push({ line: null, message: "No NCR rows were found under the header." });
  return plan;
}

/** How many rows of a sheet would import; the browser picks the sheet with the most. */
export function ncrRowsIn(csv: string, today: string): number {
  return planNcrImport(csv, today).rows.length;
}
