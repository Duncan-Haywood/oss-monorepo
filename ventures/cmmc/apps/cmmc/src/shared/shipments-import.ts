// On-time delivery from a shipments export: the order lines a shop's ERP or shipping log already holds
// (JobBOSS, E2, ProShop, Global Shop, QuickBooks or a spreadsheet), each with the date promised to the
// customer and the date it shipped, read into an on-time delivery objective's monthly results. On-time
// delivery is the figure most primes score a machine shop on and the objective most small shops track
// first, and it is the one figure the app's own records cannot work out (they hold no shipments). So
// rather than keeping a second shipping log here, the shop exports the one it has, and each ended month
// gets "lines shipped on or before the promised date / lines shipped", with the late lines named.
//
// Pure: the worker matches the months to the objective and writes them
// (services/quality-objectives/shipments.ts); the browser shows the same preview. Nothing is guessed:
// - a line counts only when it has both a promised date and a ship date it can read; a line with no
//   ship date has not shipped and is left out (counted in one note, not one note per line);
// - a ship date after today is left out (a typo or a planned date, not a shipment);
// - the month a line counts in is the month it shipped; the current month is left out until it ends,
//   so a figure for a half month is never recorded as the month's result;
// - "on time" is shipped on or before the promised date, plus the days late the shop allows (0 by
//   default; some primes allow a window, and the shop picks it, the app does not);
// - lines are counted, not pieces: a partial shipment is one line each time it ships.
// Which column is which is read from the header words; the preview names every column it used.

import { IMPORT_MAX_BYTES, IMPORT_MAX_ROWS, parseCsv } from "./controls/csv-parse";
import {
  type DateOrder,
  type DateOrderRead,
  parsePoamDate,
  readDateOrder,
} from "./controls/poam-import";
import { monthOf } from "./quality-objectives";
import { UNCALCULATED } from "./xlsx";

/** The most days after the promised date a shop can still count as on time. */
export const MAX_GRACE_DAYS = 30;
/** Late lines named in one month's note; the rest are counted. */
export const LATE_LISTED = 3;
export const SHIPMENT_REF_MAX = 60;
export const CUSTOMER_MAX = 120;

export type ShipmentColumnKind = "promisedOn" | "shippedOn" | "ref" | "lineNo" | "customer";

export interface ShipmentLine {
  /** 1-based line in the file (the Excel row for a workbook). */
  line: number;
  /** Order, job or packing-slip number with the line number when there is one ("SO-1042/2"). */
  ref: string;
  customer: string;
  promisedOn: string;
  shippedOn: string;
}

export interface ShipmentIssue {
  line: number | null;
  message: string;
}

export interface ShipmentsPlan {
  columns: Record<ShipmentColumnKind, string | null>;
  dates: DateOrderRead;
  lines: ShipmentLine[];
  /** Rows with a promised date and no ship date: open orders, left out. */
  notShipped: number;
  issues: ShipmentIssue[];
}

const normalise = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Same customer: ignoring case, punctuation and spacing ("ACME Aero, Inc." is "Acme Aero Inc"). */
export const customerKey = (s: string) => normalise(s);

/** Undo a CSV export's formula guard: a leading ' before = + - @ is the guard, not the value. */
const unguard = (s: string) => (/^'[=+\-@]/.test(s) ? s.slice(1) : s);

const BLANK = /^(n ?a|none|nil|tbd|pending|open|not shipped|unshipped|-+)$/;

// For each kind, the header patterns in order of preference: the first pattern any column matches
// wins, so a file with both "Promised date" and "Requested date" is measured against the promise, and
// one with "Ship date" and "Ship by" reads "Ship by" as the promise. Kinds are taken in this order and
// a column is used once, so "Promised ship date" is the promise, never the ship date.
const HEADER_HINTS: [ShipmentColumnKind, RegExp[]][] = [
  [
    "promisedOn",
    [
      /\b(promised?|commit(ted|ment)?|acknowledged|confirmed)\b.*\b(date|ship|delivery|dt)\b|^(promised?|commit(ted)?)$/,
      /^(customer )?(due|due date|date due|due dt)$|\b(customer|line|order|ship) due( date)?\b|\bdue date\b/,
      /\b(required|req|need|needed|requested|request|req d|want)( by)?( ship| delivery)? (date|dt|by)\b|^(required|need by|needed by|ship by|deliver by|requested)$|\bship by\b|\bdeliver by\b/,
      /\bsched(uled)? (ship|delivery)( date)?\b|\bplanned (ship|delivery)( date)?\b|\btarget (ship|delivery)( date)?\b/,
    ],
  ],
  [
    "shippedOn",
    [
      /\b(actual|date) (ship(ped)?|delivery|delivered)\b|\bship(ped)? (on|date|dt)\b|^(shipped|ship date|date shipped|ship dt|shipped date)$/,
      /\b(delivered|delivery)( on)?$|\bdate delivered\b|\bpacking (slip|list) date\b|\bpack slip date\b|\bshipment date\b/,
    ],
  ],
  [
    "ref",
    [
      /^(sales order|so|s o|so no|so number|so num|so #|order|order no|order number|order num|order id|sales order no|sales order number)$|\bsales order\b/,
      /^(job|job no|job number|job num|work order|wo|w o|wo no|work order no|traveler|traveller)$|\bjob (no|number)\b|\bwork order\b/,
      /\bpacking (slip|list)( no| number| num)?$|^(pack slip|ps no|shipper|shipper no|shipment|shipment no|shipment number|bol|bill of lading)$/,
      /^(customer po|cust po|po|po no|po number|purchase order|purchase order no)$|\bcustomer po\b/,
      /^(invoice|invoice no|invoice number|inv no)$/,
    ],
  ],
  ["lineNo", [/^(line|line no|line number|line num|ln|item no|line item|rel|release|release no)$/]],
  [
    "customer",
    [
      /^(customer|customer name|cust|cust name|customer id|sold to|sold to name|bill to|bill to name|ship to name|client)$/,
    ],
  ],
];

export const SHIPMENT_COLUMN_LABEL: Record<ShipmentColumnKind, string> = {
  promisedOn: "promised date",
  shippedOn: "ship date",
  ref: "order / job",
  lineNo: "line",
  customer: "customer",
};

export const SHIPMENT_COLUMN_KINDS = Object.keys(SHIPMENT_COLUMN_LABEL) as ShipmentColumnKind[];

// A ship-date header never names a plan: "Requested ship date" left over after the promise was taken
// is not when the parts shipped.
const NOT_SHIPPED_WORDS =
  /\b(promised?|commit(ted|ment)?|due|required|req|need|needed|requested|request|sched|scheduled|planned|target|estimated|est|by)\b/;

const PROMISE_RES = HEADER_HINTS[0]?.[1] ?? [];
const SHIP_RES = HEADER_HINTS[1]?.[1] ?? [];

/** Index of the header row: the first of the top 20 with a promised-date and a ship-date header. */
function findHeader(table: string[][]): number {
  for (let r = 0; r < Math.min(table.length, 20); r++) {
    const cells = (table[r] ?? []).map(normalise);
    if (
      cells.some((v) => PROMISE_RES.some((re) => re.test(v))) &&
      cells.some((v) => SHIP_RES.some((re) => re.test(v)))
    )
      return r;
  }
  return -1;
}

/** Columns for each kind, in the preference order of HEADER_HINTS. */
function readColumns(header: string[]) {
  const col = Object.fromEntries(SHIPMENT_COLUMN_KINDS.map((k) => [k, -1])) as Record<
    ShipmentColumnKind,
    number
  >;
  const names = Object.fromEntries(SHIPMENT_COLUMN_KINDS.map((k) => [k, null])) as Record<
    ShipmentColumnKind,
    string | null
  >;
  const taken = new Set<number>();
  const cells = header.map(normalise);
  for (const [kind, res] of HEADER_HINTS) {
    found: for (const re of res)
      for (let c = 0; c < cells.length; c++) {
        const h = cells[c] as string;
        if (taken.has(c) || !h || !re.test(h)) continue;
        if (kind === "shippedOn" && NOT_SHIPPED_WORDS.test(h)) continue;
        taken.add(c);
        col[kind] = c;
        names[kind] = (header[c] ?? "").trim();
        break found;
      }
  }
  return { col, names };
}

const clip = (s: string, max: number) => (s.length > max ? s.slice(0, max).trim() : s);

/**
 * Read a shipments export. `today` (YYYY-MM-DD) refuses ship dates in the future; `dateOrder` is the
 * person's choice for numeric dates like 03/04/2026, else it is detected from the file.
 */
export function planShipmentsImport(
  csv: string,
  today: string,
  dateOrder?: DateOrder,
): ShipmentsPlan {
  const columns = Object.fromEntries(SHIPMENT_COLUMN_KINDS.map((k) => [k, null])) as Record<
    ShipmentColumnKind,
    string | null
  >;
  const issues: ShipmentIssue[] = [];
  const plan: ShipmentsPlan = {
    columns,
    dates: readDateOrder([], dateOrder),
    lines: [],
    notShipped: 0,
    issues,
  };
  if (csv.length > IMPORT_MAX_BYTES) {
    issues.push({
      line: null,
      message: "The file is over 1 MB. Export a shorter date range, or only these columns.",
    });
    return plan;
  }
  const table = parseCsv(csv);
  if (table.length > IMPORT_MAX_ROWS) {
    issues.push({
      line: null,
      message: `The file has over ${IMPORT_MAX_ROWS} rows. Export a shorter date range (a year at a time works).`,
    });
    return plan;
  }
  const headerRow = findHeader(table);
  if (headerRow < 0) {
    issues.push({
      line: null,
      message:
        'No header row with a promised date and a ship date was found. Name the columns "Promised date" and "Ship date" and try again.',
    });
    return plan;
  }
  const { col, names } = readColumns(table[headerRow] ?? []);
  Object.assign(columns, names);

  const cellAt = (r: number, kind: ShipmentColumnKind) => {
    const c = col[kind];
    return c < 0 ? "" : unguard((table[r]?.[c] ?? "").replace(/\s+/g, " ").trim());
  };
  const dateCells: { line: number; value: string }[] = [];
  for (let r = headerRow + 1; r < table.length; r++)
    for (const k of ["promisedOn", "shippedOn"] as const) {
      const value = cellAt(r, k);
      if (value) dateCells.push({ line: r + 1, value });
    }
  plan.dates = readDateOrder(dateCells, dateOrder);
  const order = plan.dates.order;

  for (let r = headerRow + 1; r < table.length; r++) {
    const line = r + 1;
    if (!(table[r] ?? []).some((v) => v.trim())) continue;
    const raw = (k: ShipmentColumnKind) => cellAt(r, k);
    const formulas = SHIPMENT_COLUMN_KINDS.filter((k) => raw(k) === UNCALCULATED);
    if (formulas.length) {
      issues.push({
        line,
        message: `The ${formulas.map((k) => SHIPMENT_COLUMN_LABEL[k]).join(" and ")} cell is a formula saved without its result; open the file in Excel, save it, and try again. The line is left out.`,
      });
      continue;
    }
    const refCell = clip(raw("ref"), SHIPMENT_REF_MAX);
    const lineCell = clip(raw("lineNo"), 20);
    const ref = refCell && lineCell ? `${refCell}/${lineCell}` : refCell;
    const who = ref || "This line";
    const promisedCell = raw("promisedOn");
    const shippedCell = raw("shippedOn");
    const promisedBlank = !promisedCell || BLANK.test(normalise(promisedCell));
    const shippedBlank = !shippedCell || BLANK.test(normalise(shippedCell));
    // A totals or notes row: nothing in either date column and nothing to name it by.
    if (promisedBlank && shippedBlank) {
      if (ref)
        issues.push({ line, message: `${who}: no promised date and no ship date; left out.` });
      continue;
    }
    if (shippedBlank) {
      plan.notShipped++;
      continue;
    }
    if (promisedBlank) {
      issues.push({
        line,
        message: `${who}: shipped with no promised date, so it cannot be on time or late; left out.`,
      });
      continue;
    }
    const promisedOn = parsePoamDate(promisedCell, order);
    const shippedOn = parsePoamDate(shippedCell, order);
    if (!promisedOn || !shippedOn) {
      const bad = [
        !promisedOn && `promised date "${promisedCell.slice(0, 30)}"`,
        !shippedOn && `ship date "${shippedCell.slice(0, 30)}"`,
      ]
        .filter(Boolean)
        .join(" and ");
      issues.push({ line, message: `${who}: the ${bad} is not a date; left out.` });
      continue;
    }
    if (shippedOn > today) {
      issues.push({
        line,
        message: `${who}: the ship date ${shippedOn} is after today, so it has not shipped; left out.`,
      });
      continue;
    }
    plan.lines.push({
      line,
      ref,
      customer: clip(raw("customer"), CUSTOMER_MAX),
      promisedOn,
      shippedOn,
    });
  }
  return plan;
}

/** Whole days from `a` to `b` (both YYYY-MM-DD); positive when `b` is later. */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export interface ShipmentCustomer {
  name: string;
  key: string;
  lines: number;
}

/** The customers in the file, most lines first, for the "one customer only" choice. */
export function shipmentCustomers(lines: readonly ShipmentLine[]): ShipmentCustomer[] {
  const by = new Map<string, ShipmentCustomer>();
  for (const l of lines) {
    const key = customerKey(l.customer);
    if (!key) continue;
    const c = by.get(key);
    if (c) c.lines++;
    else by.set(key, { name: l.customer, key, lines: 1 });
  }
  return [...by.values()].sort((a, b) => b.lines - a.lines || a.name.localeCompare(b.name));
}

export interface OnTimeOptions {
  /** Days after the promised date still counted as on time (0 to MAX_GRACE_DAYS). */
  graceDays?: number;
  /** Only this customer's lines (a customerKey); empty for every customer. */
  customer?: string;
  /** The customer's name as the file spells it, for the note. */
  customerName?: string;
}

export interface LateLine {
  ref: string;
  line: number;
  promisedOn: string;
  shippedOn: string;
  daysLate: number;
}

export interface OnTimeMonth {
  month: string;
  shipped: number;
  onTime: number;
  /** Percent of lines on time, to one decimal place. */
  value: number;
  late: LateLine[];
  /** What the objective's result note says. */
  note: string;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The note for one month: the count behind the figure, the rule used and the late lines by name. */
function monthNote(m: Omit<OnTimeMonth, "note">, grace: number, customerName: string): string {
  const rule = grace
    ? `on time = shipped no more than ${plural(grace, "day")} after the promised date`
    : "on time = shipped on or before the promised date";
  const whose = customerName ? ` for ${customerName}` : "";
  const head = `From a shipments file${whose}: ${m.onTime} of ${plural(m.shipped, "line")} on time (${rule})`;
  if (!m.late.length) return `${head}.`;
  const named = [...m.late]
    .sort((a, b) => b.daysLate - a.daysLate || a.line - b.line)
    .slice(0, LATE_LISTED)
    .map(
      (l) =>
        `${l.ref || `line ${l.line}`} (promised ${l.promisedOn}, shipped ${l.shippedOn}, ${plural(l.daysLate, "day")} late)`,
    );
  const more = m.late.length > LATE_LISTED ? ` and ${m.late.length - LATE_LISTED} more` : "";
  return `${head}; late: ${named.join(", ")}${more}.`;
}

/**
 * Each ended month's on-time figure, oldest first: the lines that shipped in the month, how many
 * shipped no later than the promised date plus the grace days, and the late ones. Months with no
 * shipments are not listed (nothing shipped is not 100% on time, and not 0% either). The current
 * month, and any later one, is left out until it ends.
 */
export function onTimeMonths(
  lines: readonly ShipmentLine[],
  today: string,
  options: OnTimeOptions = {},
): OnTimeMonth[] {
  const grace = Math.max(0, Math.min(MAX_GRACE_DAYS, Math.floor(options.graceDays ?? 0)));
  const want = options.customer ? customerKey(options.customer) : "";
  const current = monthOf(today);
  const by = new Map<string, Omit<OnTimeMonth, "note">>();
  for (const l of lines) {
    if (want && customerKey(l.customer) !== want) continue;
    const month = monthOf(l.shippedOn);
    if (month >= current) continue;
    let m = by.get(month);
    if (!m) {
      m = { month, shipped: 0, onTime: 0, value: 0, late: [] };
      by.set(month, m);
    }
    m.shipped++;
    const daysLate = daysBetween(l.promisedOn, l.shippedOn);
    if (daysLate <= grace) m.onTime++;
    else
      m.late.push({
        ref: l.ref,
        line: l.line,
        promisedOn: l.promisedOn,
        shippedOn: l.shippedOn,
        daysLate,
      });
  }
  const name = want ? options.customerName?.trim() || want : "";
  return [...by.values()]
    .sort((a, b) => a.month.localeCompare(b.month))
    .map((m) => {
      const value = Math.round((m.onTime / m.shipped) * 1000) / 10;
      const done = { ...m, value };
      return { ...done, note: monthNote(done, grace, name) };
    });
}

/** Lines in a sheet that would count, for picking the likeliest sheet of a workbook. */
export function shipmentLinesIn(csv: string, today: string): number {
  return planShipmentsImport(csv, today).lines.length;
}
