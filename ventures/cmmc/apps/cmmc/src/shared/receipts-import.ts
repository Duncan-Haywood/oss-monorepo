// The receiving log, import: a receiving log the shop already keeps (the clipboard sheet typed into
// Excel, a purchasing export, saved as CSV, or the chosen sheet of an .xlsx turned into CSV in the
// browser by controls/sheet-csv.ts) read into the Receiving log card, so a shop's supplier on-time and
// accepted figures start from last year's deliveries, not from the day it signed up. Pure: the worker
// matches suppliers and writes the rows (services/suppliers/receipts-import.ts); the browser shows the
// same preview. The log's own CSV export (receiptsCsv) reads back in as no change.
//
// Nothing is guessed that an auditor would read as a record:
// - a row needs the date received, the supplier, and the quantity received as a whole number; a row
//   missing one is left out and the preview says why;
// - the supplier is matched by name to the Suppliers tab (the worker does this); a supplier that is not
//   there is never created from a receiving row, since the approved supplier list is its own record;
// - a promised date comes only from a promised / due date column. An "on time" or "days late" column is
//   never read: the figures work out from the two dates, and a yes/no with no date behind it is not one;
// - pieces rejected come from a rejected count, else from received minus accepted; a row whose result
//   says rejected but gives no count is left out (a whole lot rejected is not assumed);
// - a delivery already in the log (same supplier, PO, item, date received and quantity) is left as it is.

import { IMPORT_MAX_BYTES, IMPORT_MAX_ROWS, parseCsv } from "./controls/csv-parse";
import {
  type DateOrder,
  type DateOrderRead,
  parsePoamDate,
  readDateOrder,
} from "./controls/poam-import";
import { parseQuantity } from "./ncr-import";
import {
  RECEIPT_NOTES_MAX,
  RECEIPT_QTY_MAX,
  RECEIPT_REF_MAX,
  RECEIPT_SHORT_MAX,
  validateReceipt,
} from "./supplier-receipts";
import { supplierKey } from "./suppliers-import";
import { UNCALCULATED } from "./xlsx";

export type ReceiptColumnKind =
  | "receivedOn"
  | "supplier"
  | "poRef"
  | "item"
  | "description"
  | "dueOn"
  | "quantity"
  | "accepted"
  | "rejectedQty"
  | "result"
  | "ncrRef"
  | "notes";

/** Columns found and never imported: worked out from the dates, not recorded. */
type IgnoredKind = "daysLate" | "onTime";

export interface ReceiptImportRow {
  /** 1-based line in the file (the Excel row for a workbook). */
  line: number;
  /** The supplier as the file names it; the worker matches it to the Suppliers tab. */
  supplierName: string;
  poRef: string;
  item: string;
  dueOn: string | null;
  receivedOn: string;
  quantity: number;
  rejectedQty: number;
  /** Where the rejected count came from. */
  rejectedFrom: "file" | "accepted" | "none";
  ncrRef: string;
  notes: string;
}

export interface ReceiptImportIssue {
  line: number | null;
  message: string;
}

export interface ReceiptImportPlan {
  columns: Record<ReceiptColumnKind, string | null>;
  dates: DateOrderRead;
  rows: ReceiptImportRow[];
  issues: ReceiptImportIssue[];
}

const normalise = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Undo the export's formula guard: a leading ' before = + - @ is the guard, not the value. */
const unguard = (s: string) => (/^'[=+\-@]/.test(s) ? s.slice(1) : s);

/**
 * Same delivery: same supplier, PO, item, date received and quantity (case and spacing ignored). Two
 * identical deliveries on one day under one PO are one row in any log a shop keeps.
 */
export const receiptKey = (r: {
  supplierName: string;
  poRef: string;
  item: string;
  receivedOn: string;
  quantity: number;
}) =>
  [
    supplierKey(r.supplierName),
    normalise(r.poRef),
    normalise(r.item),
    r.receivedOn,
    r.quantity,
  ].join("|");

/** Accepted or rejected, from an inspection result cell; null when it says neither. */
export function parseReceiptResult(cell: string): "accepted" | "rejected" | null {
  const n = normalise(cell);
  if (!n) return null;
  if (/^(a|acc|accept|accepted|pass|passed|ok|good|conforming|released|approved|y|yes)$/.test(n))
    return "accepted";
  if (
    /^(r|rej|reject|rejected|fail|failed|nc|nonconforming|non conforming|rtv|returned|hold|on hold|quarantine|quarantined|n|no)$/.test(
      n,
    ) ||
    /\b(reject(ed)?|rtv|return(ed)? to (the )?(supplier|vendor))\b/.test(n)
  )
    return "rejected";
  if (/\b(accept(ed)?|pass(ed)?)\b/.test(n)) return "accepted";
  return null;
}

// ---- columns ----

// Tried in this order, each taking the first free column whose header matches, so "Days late" and "On
// time" are set aside before "Date" is looked for, "Qty rejected" is not the quantity received, "Date
// promised" is not the date received, and "NCR" is not the PO.
const HEADER_HINTS: [ReceiptColumnKind | IgnoredKind, RegExp][] = [
  ["daysLate", /\bdays? (late|early|over|past due)\b|\blate days\b|\bdays late early\b/],
  ["onTime", /\bon time\b|^(otd|late|late y n|on time y n|ot)$/],
  [
    "ncrRef",
    /\bncr\b|\bnonconformance (report|no|number)\b|^(nc report|dmr|dmr no|mrb no|scar|scar no|reject tag|red tag)$/,
  ],
  [
    "rejectedQty",
    /\b(qty|quantity|pcs|pieces) (rejected|rej|reject|nc|nonconforming|failed|bad)\b|^(rejected|reject|rej|rejects|nc|nc qty|rejected qty|reject qty|rej qty|rejected pieces|rejected pcs|qty rej|bad|failed qty)$/,
  ],
  [
    "accepted",
    /\b(qty|quantity|pcs|pieces) (accepted|accept|good|passed)\b|^(accepted|accepted qty|accept qty|good qty|qty good|good|passed qty)$/,
  ],
  [
    "result",
    /^(result|inspection result|inspection|accept reject|accept or reject|accepted rejected|pass fail|pass or fail|disposition|status|insp|insp result|ri result|receiving inspection)$/,
  ],
  [
    "dueOn",
    /\b(promised|promise|due|required|req|need(ed)?|expected|scheduled|ack(nowledged)?|committed|requested)( ship| delivery| dock)?( date| by| on)?\b|\bpo (due|date due)\b/,
  ],
  [
    "quantity",
    /^(qty|quantity|pcs|pieces|units|count|qty received|quantity received|received qty|rec d qty|recd qty|qty rec d|qty recd|qty in|received quantity|qty rcvd|rcvd qty|pieces received|pcs received)$|\bqty\b|\bquantity\b/,
  ],
  [
    "receivedOn",
    /\breceived( on| date)?$|\bdate (received|in|rec d|recd|recvd|rcvd|arrived|delivered)\b|^(date|rec d|recd|rcvd|recv d|receipt date|date in|delivery date|delivered|delivered on|arrived|arrived on|arrival date|dock date|receiving date|rec date)$/,
  ],
  [
    "supplier",
    /^(supplier|vendor|subcontractor|sub|outside processor|processor|supplier name|vendor name|from|shipper|source|mill)$|\b(supplier|vendor)\b/,
  ],
  [
    "poRef",
    /^(po|p o|po no|po number|po num|purchase order|purchase order no|purchase order number|order|order no|order number|subcontract|sub po|po line|po ln)$|\bpurchase order\b|\bpo\b/,
  ],
  [
    "item",
    /^(item|part|part no|part number|part num|pn|p n|item no|item number|material|material spec|sku|product|goods|what|item part)$|\b(part (no|number)|item (no|number))\b/,
  ],
  ["description", /\bdescription\b|^(desc|what came in|material description)$/],
  ["notes", /\b(notes?|comments?|remarks?)\b/],
];

const LABEL: Record<ReceiptColumnKind, string> = {
  receivedOn: "date received",
  supplier: "supplier",
  poRef: "PO",
  item: "item",
  description: "description",
  dueOn: "date promised",
  quantity: "quantity",
  accepted: "accepted",
  rejectedQty: "rejected",
  result: "result",
  ncrRef: "NCR",
  notes: "notes",
};

export const RECEIPT_COLUMN_KINDS = Object.keys(LABEL) as ReceiptColumnKind[];

const hint = (k: ReceiptColumnKind | IgnoredKind) =>
  HEADER_HINTS.find(([kind]) => kind === k)?.[1] as RegExp;
const RECEIVED_RE = hint("receivedOn");
const SUPPLIER_RE = hint("supplier");

/** Index of the header row: the first of the top 20 with a date received and a supplier header. */
function findHeader(table: string[][]): number {
  for (let r = 0; r < Math.min(table.length, 20); r++) {
    const cells = (table[r] ?? []).map(normalise);
    if (cells.some((v) => RECEIVED_RE.test(v)) && cells.some((v) => SUPPLIER_RE.test(v))) return r;
  }
  return -1;
}

const DATE_KINDS = ["receivedOn", "dueOn"] as const;
const BLANK = /^(n ?a|none|nil|tbd|-+)$/;
const ZERO = /^(n ?a|none|nil|no|-+|0+)$/;
const MAX: Partial<Record<ReceiptColumnKind, number>> = {
  supplier: RECEIPT_SHORT_MAX,
  poRef: RECEIPT_REF_MAX,
  ncrRef: RECEIPT_REF_MAX,
  notes: RECEIPT_NOTES_MAX,
};

/**
 * Read a receiving log. `today` (YYYY-MM-DD) refuses a date received in the future, as the form does;
 * `dateOrder` is the person's choice for numeric dates, else it is detected.
 */
export function planReceiptImport(
  csv: string,
  today: string,
  dateOrder?: DateOrder,
): ReceiptImportPlan {
  const columns = Object.fromEntries(RECEIPT_COLUMN_KINDS.map((k) => [k, null])) as Record<
    ReceiptColumnKind,
    string | null
  >;
  const issues: ReceiptImportIssue[] = [];
  const plan: ReceiptImportPlan = {
    columns,
    dates: readDateOrder([], dateOrder),
    rows: [],
    issues,
  };
  if (csv.length > IMPORT_MAX_BYTES) {
    issues.push({
      line: null,
      message: "The file is over 1 MB. Save only the receiving log as CSV.",
    });
    return plan;
  }
  const table = parseCsv(csv);
  if (table.length > IMPORT_MAX_ROWS) {
    issues.push({
      line: null,
      message: `The file has over ${IMPORT_MAX_ROWS} rows. Save the receiving log a year at a time and import each.`,
    });
    return plan;
  }
  const headerRow = findHeader(table);
  if (headerRow < 0) {
    issues.push({
      line: null,
      message:
        'No header row with a date received and a supplier was found. Name the columns "Received" and "Supplier" and import again.',
    });
    return plan;
  }
  const header = table[headerRow] ?? [];
  const col = Object.fromEntries(RECEIPT_COLUMN_KINDS.map((k) => [k, -1])) as Record<
    ReceiptColumnKind,
    number
  >;
  const taken = new Set<number>();
  let onTimeHeader: string | null = null;
  for (const [kind, re] of HEADER_HINTS) {
    for (let c = 0; c < header.length; c++) {
      if (taken.has(c)) continue;
      const h = normalise(header[c] ?? "");
      if (h && re.test(h)) {
        taken.add(c);
        if (kind === "onTime") onTimeHeader = (header[c] ?? "").trim();
        else if (kind !== "daysLate") {
          col[kind] = c;
          columns[kind] = (header[c] ?? "").trim();
        }
        break;
      }
    }
  }
  if (col.dueOn < 0)
    issues.push({
      line: null,
      message: `No promised or due date column was found, so no delivery counts for on time${onTimeHeader ? ` (the "${onTimeHeader}" column is not read: on time works out from the promised date)` : ""}. Add a "Promised" column to count them.`,
    });
  else if (onTimeHeader)
    issues.push({
      line: null,
      message: `The "${onTimeHeader}" column is not read: on time works out from the promised and received dates.`,
    });
  if (col.quantity < 0)
    issues.push({
      line: null,
      message:
        'No quantity column was found, so every row is left out. Add a "Quantity" column with the pieces received.',
    });

  const cellAt = (r: number, kind: ReceiptColumnKind) => {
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
    const raw = (kind: ReceiptColumnKind) => cellAt(r, kind);
    const used = RECEIPT_COLUMN_KINDS.filter((k) => raw(k) === UNCALCULATED);
    if (used.length) {
      issues.push({
        line,
        message: `The ${used.map((k) => LABEL[k]).join(" and ")} cell is a formula saved without its result; open the file in Excel, save it, and import again. The row is left out.`,
      });
      continue;
    }
    const supplierName = raw("supplier").replace(/\s+/g, " ");
    const who =
      [supplierName, raw("poRef").replace(/\s+/g, " ")].filter(Boolean).join(" ") || "This row";
    const note = (message: string) => issues.push({ line, message: `${who}: ${message}` });
    const clip = (kind: ReceiptColumnKind) => {
      const max = MAX[kind] ?? RECEIPT_SHORT_MAX;
      const v = kind === "notes" ? raw(kind) : raw(kind).replace(/\s+/g, " ");
      if (BLANK.test(normalise(v) || v)) return "";
      if (v.length <= max) return v;
      note(`the ${LABEL[kind]} is over ${max} characters; the first ${max} are imported.`);
      return v.slice(0, max).trim();
    };

    const dates: Partial<Record<(typeof DATE_KINDS)[number], string>> = {};
    for (const k of DATE_KINDS) {
      const v = raw(k);
      if (!v || BLANK.test(normalise(v) || v)) continue;
      const d = parsePoamDate(v, order);
      if (!d)
        note(
          `"${v.slice(0, 30)}" in ${LABEL[k]} is not a date this import reads${k === "dueOn" ? "; it is left blank, so the delivery does not count for on time" : ""}.`,
        );
      else dates[k] = d;
    }
    const qtyCell = raw("quantity");
    const quantity = qtyCell ? parseQuantity(qtyCell) : null;
    const missing: string[] = [];
    if (!dates.receivedOn) missing.push("date received");
    if (!supplierName) missing.push("supplier");
    if (quantity === null || quantity < 1)
      missing.push(
        !qtyCell
          ? "quantity"
          : quantity === null
            ? `quantity ("${qtyCell.slice(0, 20)}" is not a whole number)`
            : `quantity of at least 1 ("${qtyCell.slice(0, 20)}")`,
      );
    if (missing.length) {
      note(`no ${missing.join(", ")}, so the row is left out.`);
      continue;
    }
    if (supplierName.length > RECEIPT_SHORT_MAX) {
      issues.push({
        line,
        message: `The supplier name is over ${RECEIPT_SHORT_MAX} characters; the row is left out.`,
      });
      continue;
    }
    const qty = quantity as number;

    // Pieces rejected: a count, else received minus accepted, else none.
    let rejectedQty = 0;
    let rejectedFrom: ReceiptImportRow["rejectedFrom"] = "none";
    const rejCell = raw("rejectedQty");
    const accCell = raw("accepted");
    if (rejCell && !ZERO.test(normalise(rejCell) || rejCell)) {
      const n = parseQuantity(rejCell);
      if (n === null) {
        note(
          `"${rejCell.slice(0, 20)}" in rejected is not a whole number, so the row is left out.`,
        );
        continue;
      }
      rejectedQty = n;
      rejectedFrom = "file";
    } else if (rejCell) {
      rejectedFrom = "file";
    } else if (accCell && !BLANK.test(normalise(accCell) || accCell)) {
      const n = parseQuantity(accCell);
      if (n === null || n > qty) {
        note(
          n === null
            ? `"${accCell.slice(0, 20)}" in accepted is not a whole number, so the row is left out.`
            : `${n} accepted is more than the ${qty} received, so the row is left out.`,
        );
        continue;
      }
      rejectedQty = qty - n;
      rejectedFrom = "accepted";
    }
    const result = parseReceiptResult(raw("result"));
    if (result === "rejected" && rejectedQty === 0 && rejectedFrom === "none") {
      note(
        "the result says rejected but no count of rejected pieces is given, so the row is left out. Add a rejected column, or log it on the Suppliers tab.",
      );
      continue;
    }

    const partCell = clip("item");
    const descCell = clip("description");
    let item = [partCell, descCell].filter(Boolean).join(", ");
    if (item.length > RECEIPT_SHORT_MAX) {
      note(
        `the item is over ${RECEIPT_SHORT_MAX} characters; the first ${RECEIPT_SHORT_MAX} are imported.`,
      );
      item = item.slice(0, RECEIPT_SHORT_MAX).trim();
    }
    const fields = {
      poRef: clip("poRef"),
      item,
      dueOn: dates.dueOn ?? null,
      receivedOn: dates.receivedOn as string,
      quantity: qty,
      rejectedQty,
    };
    if (fields.quantity > RECEIPT_QTY_MAX) {
      note(
        `${fields.quantity} pieces is more than one receipt holds (${RECEIPT_QTY_MAX}); the row is left out.`,
      );
      continue;
    }
    const errors = validateReceipt(fields, today);
    if (errors.length) {
      note(`${errors.join(" ")} The row is left out.`);
      continue;
    }
    const key = receiptKey({ supplierName, ...fields });
    const prior = seen.get(key);
    if (prior !== undefined) {
      note(
        `the same delivery as line ${prior} (supplier, PO, item, date and quantity); only line ${prior} is imported.`,
      );
      continue;
    }
    seen.set(key, line);
    plan.rows.push({
      line,
      supplierName,
      ...fields,
      rejectedFrom,
      ncrRef: clip("ncrRef"),
      notes: clip("notes"),
    });
  }
  if (!plan.rows.length && !issues.length)
    issues.push({ line: null, message: "No deliveries were found under the header." });
  return plan;
}

/** How many rows of a sheet would import; the browser picks the sheet with the most. */
export function receiptRowsIn(csv: string, today: string): number {
  return planReceiptImport(csv, today).rows.length;
}
