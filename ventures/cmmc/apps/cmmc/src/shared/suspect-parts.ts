// The suspect and counterfeit parts register: one row per item a shop has reason to suspect is
// counterfeit (a heat number that does not match its mill cert, a grade mark that looks wrong, re-marked
// packaging), from the day the shop became aware of it to the day it was dealt with. It is the record
// behind the AS9100D 8.1.4 row of the ISO 9001 tab (prevention of counterfeit parts; heading only, the
// standard is copyrighted) and behind FAR 52.246-26 (b)(2) to (b)(4) where that clause is in the shop's
// contract or flowed down to it: written notice within 60 days, a GIDEP report within 60 days unless
// the report is not the shop's to make, and the item held until the shop is told what to do with it.
//
// The fields, lists and checks are the same as the "Suspect items" sheet of the free counterfeit parts
// register on the marketing site (apps/cmmc-site/src/counterfeit-parts.mjs), whose regulation quotes are
// checked word for word against the eCFR text there; this file quotes nothing. The order of the checks
// and the wording of each are ours. The app does not report to GIDEP or decide whether an item is
// counterfeit: it keeps the dates and says the first thing still to do. Shared by the Worker and the SPA;
// everything here is pure.

import { addDays, isIsoDate } from "./affirmation";

export const SUSPECT_CLAUSE_ID = "as9100d-8.1.4";
/** FAR 52.246-26 (b)(2) and (b)(4): notice and the GIDEP report within 60 days of becoming aware. */
export const REPORT_DAYS = 60;
/** Hard cap per organization, so one tenant cannot fill the database. */
export const MAX_SUSPECT_PER_ORG = 2_000;
export const SUSPECT_SHORT_MAX = 200;
export const SUSPECT_REF_MAX = 40;
export const SUSPECT_TEXT_MAX = 2000;

export const HOW_FOUND = [
  "receiving",
  "in_process",
  "final",
  "notice",
  "alert",
  "records",
  "other",
] as const;
export type HowFound = (typeof HOW_FOUND)[number];
export const HOW_FOUND_LABEL: Record<HowFound, string> = {
  receiving: "Receiving inspection",
  in_process: "In process",
  final: "Final inspection",
  notice: "Notice from a supplier or customer",
  alert: "GIDEP or other alert",
  records: "Record review",
  other: "Other",
};

export const AUTHENTIC = ["pending", "yes", "no"] as const;
export type Authentic = (typeof AUTHENTIC)[number];
export const AUTHENTIC_LABEL: Record<Authentic, string> = {
  pending: "Pending",
  yes: "Yes",
  no: "No",
};

export const SUSPECT_DISPOSITIONS = [
  "held",
  "returned",
  "destroyed",
  "government",
  "used",
] as const;
export type SuspectDisposition = (typeof SUSPECT_DISPOSITIONS)[number];
export const SUSPECT_DISPOSITION_LABEL: Record<SuspectDisposition, string> = {
  held: "Held",
  returned: "Returned to supplier",
  destroyed: "Scrapped or destroyed",
  government: "Handed to the Government",
  used: "Used (shown authentic)",
};

/** The register's checks, the first that applies; the same words as the free template's Check column. */
export const SUSPECT_CHECK = {
  notHeld: "Not quarantined: tag it and keep it apart",
  returned: "Returned to the supply chain before it was shown authentic",
  noticeLate: "Notice past the 60 days",
  gidepLate: "GIDEP report past the 60 days",
  due: "Notice and GIDEP report still to send",
  waiting: "Reported: waiting on disposition instructions",
  closed: "Closed",
} as const;
export type SuspectCheck = keyof typeof SUSPECT_CHECK;
/** The checks that need someone to act, worst first. */
export const SUSPECT_PROBLEMS: readonly SuspectCheck[] = [
  "notHeld",
  "returned",
  "noticeLate",
  "gidepLate",
  "due",
];

export interface SuspectFields {
  /** The shop's own number (CF-001). */
  ref: string;
  /** The day the shop became aware of it or had reason to suspect it (YYYY-MM-DD). */
  awareOn: string;
  /** Part number, or the material and size. */
  item: string;
  /** Who sold it to the shop, as written. */
  supplier: string;
  poRef: string;
  /** Lot, heat or date code, as marked and as certified. */
  lot: string;
  /** Pieces, feet or pounds held, as written. */
  quantity: string;
  /** An integrated circuit, a discrete component or a circuit assembly (the DFARS clauses may apply). */
  electronic: boolean;
  howFound: HowFound;
  /** What raised the doubt. */
  why: string;
  /** Where it is tagged and kept apart; blank means not quarantined. */
  quarantine: string;
  /** The date of the written notice to the customer or contracting officer. */
  notifiedOn: string | null;
  /** The date the GIDEP report was submitted. */
  gidepOn: string | null;
  /** Filled instead of a GIDEP date when the report is not the shop's to make. */
  noGidepReason: string;
  /** Who said what to do with it, and when. */
  instructions: string;
  authentic: Authentic;
  /** Null until a disposition is picked. */
  disposition: SuspectDisposition | null;
  closedOn: string | null;
  notes: string;
}

export interface SuspectLike extends SuspectFields {
  id: string;
}

/** The day the notice and the GIDEP report are due: the day aware plus 60 days. */
export const reportBy = (awareOn: string) => addDays(awareOn, REPORT_DAYS);

const blank = (s: string) => s.trim() === "";

/** A report step is late when it was made after the deadline, or not made and the deadline has passed. */
function late(on: string | null, by: string, today: string) {
  return on ? on > by : today > by;
}

/**
 * The first check that applies, in the template's order: not quarantined (unless shown authentic),
 * returned to the supplier before it was shown authentic, notice late, GIDEP report late (unless a
 * reason says it is not the shop's to make), still to report, waiting on instructions, closed. A late
 * step stays flagged after it is sent: the register shows the notice went out late.
 */
export function suspectCheck(
  r: Pick<
    SuspectFields,
    | "awareOn"
    | "quarantine"
    | "authentic"
    | "disposition"
    | "notifiedOn"
    | "gidepOn"
    | "noGidepReason"
    | "closedOn"
  >,
  today: string,
): SuspectCheck {
  const shown = r.authentic === "yes";
  if (blank(r.quarantine) && !shown) return "notHeld";
  if (r.disposition === "returned" && !shown) return "returned";
  const by = reportBy(r.awareOn);
  if (late(r.notifiedOn, by, today)) return "noticeLate";
  const noReport = !blank(r.noGidepReason);
  if (!noReport && late(r.gidepOn, by, today)) return "gidepLate";
  if (!r.notifiedOn || (!r.gidepOn && !noReport)) return "due";
  if (!r.closedOn) return "waiting";
  return "closed";
}

/** Problems that stop a row being saved; an empty list means it can be saved. */
export function validateSuspect(
  r: Pick<
    SuspectFields,
    "awareOn" | "item" | "why" | "notifiedOn" | "gidepOn" | "closedOn" | "authentic" | "disposition"
  >,
  today: string,
): string[] {
  const errors: string[] = [];
  if (!isIsoDate(r.awareOn)) errors.push("The date aware must be a date (YYYY-MM-DD).");
  else if (r.awareOn > today) errors.push("The date aware cannot be in the future.");
  if (blank(r.item)) errors.push("Say what the item is: a part number, or the material and size.");
  if (blank(r.why)) errors.push("Say why it is suspect.");
  const dates: [string | null, string][] = [
    [r.notifiedOn, "notice"],
    [r.gidepOn, "GIDEP report"],
    [r.closedOn, "closing"],
  ];
  for (const [on, name] of dates) {
    if (on === null) continue;
    if (!isIsoDate(on)) errors.push(`The ${name} date must be a date (YYYY-MM-DD), or left blank.`);
    else if (on > today) errors.push(`The ${name} date cannot be in the future.`);
    else if (isIsoDate(r.awareOn) && on < r.awareOn)
      errors.push(`The ${name} date cannot be before the date aware.`);
  }
  if (r.disposition === "used" && r.authentic !== "yes")
    errors.push("An item can be used only once it is shown authentic.");
  if (r.closedOn && (r.disposition === null || r.disposition === "held"))
    errors.push("Pick the disposition before closing it: an item still held is not closed.");
  return errors;
}

export interface SuspectSummary {
  total: number;
  open: number;
  /** Rows per check. */
  byCheck: Record<SuspectCheck, number>;
  /** Open rows whose 60 days end within the next 14 days with a report step still to make. */
  dueSoon: number;
  /** The rows with any of the problem checks. */
  problems: number;
}

export function suspectSummary(rows: readonly SuspectFields[], today: string): SuspectSummary {
  const byCheck = Object.fromEntries(Object.keys(SUSPECT_CHECK).map((k) => [k, 0])) as Record<
    SuspectCheck,
    number
  >;
  let open = 0;
  let dueSoon = 0;
  for (const r of rows) {
    const c = suspectCheck(r, today);
    byCheck[c] += 1;
    if (!r.closedOn) open += 1;
    if (c === "due" && reportBy(r.awareOn) <= addDays(today, 14)) dueSoon += 1;
  }
  const problems = SUSPECT_PROBLEMS.reduce((n, k) => n + byCheck[k], 0);
  return { total: rows.length, open, byCheck, dueSoon, problems };
}

/** The next free CF-nnn number, after the highest already used in that shape. */
export function nextSuspectRef(existing: readonly string[]): string {
  let max = 0;
  for (const ref of existing) {
    const m = /^CF-(\d+)$/i.exec(ref.trim());
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `CF-${String(max + 1).padStart(3, "0")}`;
}

const csvCell = (v: string) => {
  // A cell that a spreadsheet would read as a formula is prefixed with an apostrophe.
  const guarded = /^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
};

/**
 * The register as CSV, newest first, in the column order of the free template's Suspect items sheet,
 * with Report by and Check worked out.
 */
export function suspectCsv(rows: readonly SuspectLike[], today: string): string {
  const head = [
    "Report no.",
    "Date aware",
    "Item",
    "Supplier",
    "PO",
    "Lot / heat / date code",
    "Quantity",
    "Electronic part?",
    "How found",
    "Why suspect",
    "Quarantined where",
    "Customer or CO notified on",
    "GIDEP report on",
    "No GIDEP report because",
    "Disposition instructions from",
    "Shown authentic?",
    "Disposition",
    "Closed on",
    "Report by",
    "Check",
    "Notes",
  ];
  const body = [...rows]
    .sort((a, b) => b.awareOn.localeCompare(a.awareOn) || a.ref.localeCompare(b.ref))
    .map((r) => [
      r.ref,
      r.awareOn,
      r.item,
      r.supplier,
      r.poRef,
      r.lot,
      r.quantity,
      r.electronic ? "Yes" : "No",
      HOW_FOUND_LABEL[r.howFound],
      r.why,
      r.quarantine,
      r.notifiedOn ?? "",
      r.gidepOn ?? "",
      r.noGidepReason,
      r.instructions,
      AUTHENTIC_LABEL[r.authentic],
      r.disposition ? SUSPECT_DISPOSITION_LABEL[r.disposition] : "",
      r.closedOn ?? "",
      reportBy(r.awareOn),
      SUSPECT_CHECK[suspectCheck(r, today)],
      r.notes,
    ]);
  return `${[head, ...body].map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
