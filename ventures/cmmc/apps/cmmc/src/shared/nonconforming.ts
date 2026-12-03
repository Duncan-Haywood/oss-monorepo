// Nonconforming parts (ISO 9001 clause 8.7, "Control of nonconforming outputs"), kept as a log of
// NCRs: what was found wrong, on which part and job, how many pieces, what was done to keep them
// from shipping, what was decided (the disposition), who decided it, and, for reworked or repaired
// parts, the re-inspection that shows they now conform. A small shop keeps this on a red tag, a
// clipboard by the inspection bench or a spreadsheet; kept here, the management review's
// nonconformities input counts it, and a repeat problem opens a corrective action (10.2) in one click.
//
// ISO 9001's text is copyrighted, so nothing here quotes it (docs/SOURCES.md, "Nonconforming
// parts"). The clause is named by number and heading only. The disposition words (use as is, rework,
// repair, scrap, return to supplier) are the common shop vocabulary, not quoted from any standard.
// The checks are the app's own reading of what an auditor of a small shop asks to see on an NCR,
// and the "customer approval" prompt is a reminder, never a rule: whether a customer must approve a
// use-as-is or a repair is set by the customer's purchase order and quality clauses, which the app
// cannot read. AS9100D's additions to 8.7 are not covered. Shared by the Worker and the SPA; pure.

import { isIsoDate } from "./affirmation";

export const NONCONFORMING_CLAUSE_ID = "iso9001-8.7";
export const MAX_NCRS_PER_ORG = 5000;
export const NCR_SHORT_MAX = 200;
export const NCR_TEXT_MAX = 2000;
/** The largest cost one NCR takes, in cents (ten million in the shop's currency). */
export const NCR_COST_MAX_CENTS = 1_000_000_000;
/** How many parts the review and the cost card name one by one. */
export const COSTLIEST_LISTED = 5;
/** How many parts the review names one by one as repeats. */
export const REPEATS_LISTED = 5;

export const NCR_SOURCES = [
  "receiving",
  "in_process",
  "final_inspection",
  "customer_return",
  "other",
] as const;
export type NcrSource = (typeof NCR_SOURCES)[number];
export const NCR_SOURCE_LABEL: Record<NcrSource, string> = {
  receiving: "Receiving inspection (supplier material or outside process)",
  in_process: "In process (at the machine, first piece, in-process check)",
  final_inspection: "Final inspection",
  customer_return: "Returned or rejected by the customer",
  other: "Other",
};
const SOURCE_WORD: Record<NcrSource, string> = {
  receiving: "at receiving",
  in_process: "in process",
  final_inspection: "at final inspection",
  customer_return: "returned by customers",
  other: "other",
};

export const DISPOSITIONS = [
  "use_as_is",
  "rework",
  "repair",
  "scrap",
  "return_to_supplier",
] as const;
export type Disposition = (typeof DISPOSITIONS)[number];
export const DISPOSITION_LABEL: Record<Disposition, string> = {
  use_as_is: "Use as is",
  rework: "Rework (to the drawing)",
  repair: "Repair (usable, not to the drawing)",
  scrap: "Scrap",
  return_to_supplier: "Return to supplier",
};

/** Dispositions that leave a part shipping in a state other than the drawing's: worth asking the customer. */
export const ASK_CUSTOMER: readonly Disposition[] = ["use_as_is", "repair"];
/** Dispositions whose parts go back through inspection before they can ship. */
export const REINSPECT: readonly Disposition[] = ["rework", "repair"];

export interface NcrFields {
  foundOn: string;
  source: NcrSource;
  partNumber: string;
  partRev: string;
  /** Job, work order or PO the parts belong to, as the shop writes it. */
  jobRef: string;
  customer: string;
  /** The supplier or outside processor, for parts found wrong at receiving or returned to them. */
  supplier: string;
  quantity: number;
  /** What is wrong, against which requirement: "Ø12.00 +0.02/-0 bore measured 11.97 on 6 of 40". */
  description: string;
  /** What was done straight away to keep the parts from going on: tagged, quarantined, line stopped. */
  containment: string;
  disposition: Disposition | null;
  dispositionBy: string;
  dispositionOn: string | null;
  /** The customer's concession, deviation or waiver number, or how their approval was recorded. */
  customerApproval: string;
  dispositionNotes: string;
  /** For reworked or repaired parts: the re-inspection that shows the result. */
  reinspectedOn: string | null;
  reinspectedBy: string;
  closedOn: string | null;
  correctiveActionRef: string;
  /**
   * What the nonconformity cost the shop, in cents of the shop's own currency, as the shop works it
   * out (scrapped material and machine time, rework hours, sorting, re-inspection, freight); null
   * when not recorded. Optional: the log's rules never need it.
   */
  costCents: number | null;
}

export interface NcrLike extends NcrFields {
  id: string;
  ref: string;
}

export type NcrStatus =
  | "awaiting_disposition"
  | "awaiting_reinspection"
  | "ready_to_close"
  | "closed";
export const NCR_STATUS_LABEL: Record<NcrStatus, string> = {
  awaiting_disposition: "Awaiting disposition",
  awaiting_reinspection: "Awaiting re-inspection",
  ready_to_close: "Ready to close",
  closed: "Closed",
};

export function ncrStatus(n: NcrFields): NcrStatus {
  if (n.closedOn) return "closed";
  if (!n.disposition) return "awaiting_disposition";
  if (REINSPECT.includes(n.disposition) && !n.reinspectedOn) return "awaiting_reinspection";
  return "ready_to_close";
}

/** NCR-0001, NCR-0002 … : one past the highest number in use (never reused after a delete). */
export function nextNcrRef(refs: readonly string[]): string {
  let max = 0;
  for (const r of refs) {
    const m = /^NCR-(\d+)$/.exec(r);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `NCR-${String(max + 1).padStart(4, "0")}`;
}

/**
 * Errors in an NCR as it would be saved, given today's date. Dates are calendar dates, none in the
 * future, in order (found, then disposition, then re-inspection, then closed). A disposition needs who
 * decided and when; parts going back to a supplier need the supplier; closing needs a disposition and,
 * for rework or repair, the re-inspection.
 */
export function validateNcr(n: NcrFields, today: string): string[] {
  const errors: string[] = [];
  if (!NCR_SOURCES.includes(n.source)) errors.push("Say where the parts were found.");
  if (!n.description.trim()) errors.push("Describe what is wrong and against which requirement.");
  if (!n.partNumber.trim() && !n.jobRef.trim())
    errors.push("Give the part number or the job, so the parts can be found.");
  if (!Number.isInteger(n.quantity) || n.quantity < 1)
    errors.push("Give the number of pieces affected as a whole number, at least 1.");
  const dated: [string, string | null][] = [
    ["found", n.foundOn],
    ["disposition", n.dispositionOn],
    ["re-inspection", n.reinspectedOn],
    ["closed", n.closedOn],
  ];
  let prev: [string, string] | null = null;
  for (const [label, d] of dated) {
    if (d === null) continue;
    if (!isIsoDate(d)) {
      errors.push(`Give the ${label} date as a calendar date (YYYY-MM-DD).`);
      continue;
    }
    if (d > today) errors.push(`The ${label} date cannot be in the future.`);
    if (prev && d < prev[1]) errors.push(`The ${label} date cannot be before the ${prev[0]} date.`);
    prev = [label, d];
  }
  if (n.disposition !== null && !DISPOSITIONS.includes(n.disposition))
    errors.push("Unknown disposition.");
  if (n.disposition) {
    if (!n.dispositionBy.trim()) errors.push("Say who decided the disposition.");
    if (!n.dispositionOn) errors.push("Give the date the disposition was decided.");
    if (n.disposition === "return_to_supplier" && !n.supplier.trim())
      errors.push("Name the supplier the parts go back to.");
  } else if (n.dispositionOn || n.dispositionBy.trim()) {
    errors.push("Choose the disposition, or clear who decided it and when.");
  }
  if (n.reinspectedOn && !(n.disposition && REINSPECT.includes(n.disposition)))
    errors.push("A re-inspection is recorded only for reworked or repaired parts.");
  if (n.reinspectedOn && !n.reinspectedBy.trim()) errors.push("Say who re-inspected the parts.");
  if (
    n.costCents !== null &&
    !(Number.isSafeInteger(n.costCents) && n.costCents >= 0 && n.costCents <= NCR_COST_MAX_CENTS)
  )
    errors.push("Give the cost as an amount of money, zero or more.");
  if (n.closedOn) {
    if (!n.disposition) errors.push("Record the disposition before closing the NCR.");
    else if (REINSPECT.includes(n.disposition) && !n.reinspectedOn)
      errors.push("Record the re-inspection of the reworked or repaired parts before closing.");
  }
  return errors;
}

/**
 * Reminders, not errors: things an auditor or a customer would ask about on this NCR. The app cannot
 * read the purchase order, so whether the customer has to approve is the shop's call.
 */
export function ncrReminders(n: NcrFields): string[] {
  const out: string[] = [];
  if (n.disposition && ASK_CUSTOMER.includes(n.disposition) && !n.customerApproval.trim())
    out.push(
      `${DISPOSITION_LABEL[n.disposition]} ships parts that do not match the drawing: check whether the customer's order asks for their approval (a concession or deviation), and record it here.`,
    );
  if (!n.containment.trim() && !n.closedOn)
    out.push(
      "No containment recorded: say how the parts were kept from moving on (tagged, quarantined).",
    );
  if (n.source === "customer_return" && !n.correctiveActionRef)
    out.push(
      "A customer return usually opens a corrective action, so the cause is found and fixed.",
    );
  return out;
}

export interface PartRepeat {
  /** Part number (with revision when given), as typed. */
  part: string;
  ncrs: number;
  pieces: number;
  refs: string[];
}

const partKey = (n: Pick<NcrFields, "partNumber">) => n.partNumber.trim().toUpperCase();

/** Parts with two or more NCRs found inside the window, most NCRs first: the candidates for a corrective action. */
export function repeatParts(ncrs: readonly NcrLike[], from: string, to: string): PartRepeat[] {
  const by = new Map<string, PartRepeat>();
  for (const n of ncrs) {
    const k = partKey(n);
    if (!k || n.foundOn < from || n.foundOn > to) continue;
    const r = by.get(k) ?? { part: n.partNumber.trim(), ncrs: 0, pieces: 0, refs: [] };
    r.ncrs += 1;
    r.pieces += n.quantity;
    r.refs.push(n.ref);
    by.set(k, r);
  }
  return [...by.values()]
    .filter((r) => r.ncrs >= 2)
    .sort((a, b) => b.ncrs - a.ncrs || b.pieces - a.pieces || a.part.localeCompare(b.part));
}

// ---- cost of nonconforming parts ----
// The shop's own figure per NCR, in its own currency: the app shows amounts with no currency sign
// and never converts. Totals count only the NCRs that carry a cost, and every line says how many
// that is, so a half-costed log is never read as the whole cost.

/**
 * An amount of money typed or read from a cell, in cents: "1250", "1,250.50", "$1,250", "1250 USD",
 * "€ 80". Null when the cell is not an amount (a negative, more than two decimals, words). A comma
 * as the decimal mark ("80,50") is not read, since "1,250" means twelve hundred and fifty.
 */
export function parseMoney(cell: string): number | null {
  const t = cell
    .trim()
    .replace(/^(?:[$€£¥]|usd|eur|gbp|cad|aud)\s*/i, "")
    .replace(/\s*(?:[$€£¥]|usd|eur|gbp|cad|aud)$/i, "")
    .trim();
  const m = /^([1-9]\d{0,2}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(t);
  if (!m) return null;
  const whole = Number((m[1] ?? "").replace(/,/g, ""));
  const cents = Math.round(whole * 100 + Number((m[2] ?? "").padEnd(2, "0") || 0));
  return Number.isSafeInteger(cents) && cents <= NCR_COST_MAX_CENTS ? cents : null;
}

/** Cents as the app prints them: 125050 -> "1,250.50" (no currency sign: the shop's own currency). */
export function formatMoney(cents: number): string {
  const whole = Math.floor(cents / 100);
  const rest = String(cents % 100).padStart(2, "0");
  return `${String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${rest}`;
}

export interface CostLine {
  label: string;
  cents: number;
  ncrs: number;
}

export interface NcrCostSummary {
  from: string;
  to: string;
  /** NCRs found in the window. */
  ncrs: number;
  /** Of those, the ones with a cost recorded. */
  costed: number;
  totalCents: number;
  /** Costed NCRs by disposition (no disposition yet: "Not decided"), largest first. */
  byDisposition: CostLine[];
  /** The costliest parts (part number, ignoring case), largest first, at most COSTLIEST_LISTED. */
  costliestParts: CostLine[];
  /** One line per calendar month in the window, oldest first, months with no cost at zero: for a cost objective. */
  byMonth: CostLine[];
}

function monthsBetween(from: string, to: string): string[] {
  const out: string[] = [];
  let y = Number(from.slice(0, 4));
  let m = Number(from.slice(5, 7));
  const endY = Number(to.slice(0, 4));
  const endM = Number(to.slice(5, 7));
  while ((y < endY || (y === endY && m <= endM)) && out.length < 240) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

/** Calendar months the NCRs tab totals cost over: this month to date and the eleven before it. */
export const COST_MONTHS = 12;

/**
 * The first day of the cost window ending `today`: the 1st of the month COST_MONTHS - 1 months back,
 * so the window holds exactly COST_MONTHS month rows, the same rows the free NCR log template's
 * Summary shows (cmmc-site ncr-log.mjs). 2026-12-15 -> 2026-01-01 (not 2025-12-01, which made
 * thirteen rows under a "last twelve months" heading).
 */
export function costWindowStart(today: string): string {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7)) - (COST_MONTHS - 1);
  const yy = m >= 1 ? y : y - Math.ceil((1 - m) / 12);
  const mm = ((((m - 1) % 12) + 12) % 12) + 1;
  return `${yy}-${String(mm).padStart(2, "0")}-01`;
}

/** The cost of the NCRs found between `from` and `to` (inclusive, YYYY-MM-DD). */
export function ncrCostSummary(ncrs: readonly NcrLike[], from: string, to: string): NcrCostSummary {
  const found = ncrs.filter((n) => n.foundOn >= from && n.foundOn <= to);
  const costed = found.filter((n) => n.costCents !== null);
  const add = (map: Map<string, CostLine>, key: string, label: string, cents: number) => {
    const l = map.get(key) ?? { label, cents: 0, ncrs: 0 };
    l.cents += cents;
    l.ncrs += 1;
    map.set(key, l);
  };
  const disp = new Map<string, CostLine>();
  const parts = new Map<string, CostLine>();
  const months = new Map<string, CostLine>(
    monthsBetween(from, to).map((m) => [m, { label: m, cents: 0, ncrs: 0 }]),
  );
  for (const n of costed) {
    const c = n.costCents as number;
    const d = n.disposition
      ? (DISPOSITION_LABEL[n.disposition].split(" (")[0] ?? "")
      : "Not decided";
    add(disp, d, d, c);
    const k = partKey(n);
    if (k) add(parts, k, n.partNumber.trim(), c);
    const m = n.foundOn.slice(0, 7);
    if (months.has(m)) add(months, m, m, c);
  }
  const big = (a: CostLine, b: CostLine) => b.cents - a.cents || a.label.localeCompare(b.label);
  return {
    from,
    to,
    ncrs: found.length,
    costed: costed.length,
    totalCents: costed.reduce((s, n) => s + (n.costCents as number), 0),
    byDisposition: [...disp.values()].sort(big),
    costliestParts: [...parts.values()]
      .filter((l) => l.cents > 0)
      .sort(big)
      .slice(0, COSTLIEST_LISTED),
    byMonth: [...months.values()],
  };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const listed = (items: string[], max = 4) =>
  items.length > max
    ? `${items.slice(0, max).join(", ")} and ${items.length - max} more`
    : items.join(", ");

/**
 * The lines the management review shows under nonconformities for NCRs found in the period: how many
 * and how many pieces, where they were found, what was decided, what is still open today, and the
 * parts that came back more than once. Counts only NCRs logged here.
 */
export function ncrFacts(
  ncrs: readonly NcrLike[],
  from: string,
  to: string,
  today: string,
): string[] {
  const found = ncrs.filter((n) => n.foundOn >= from && n.foundOn <= to);
  const out: string[] = [];
  if (found.length) {
    const pieces = found.reduce((s, n) => s + n.quantity, 0);
    const bySource = new Map<NcrSource, number>();
    for (const n of found) bySource.set(n.source, (bySource.get(n.source) ?? 0) + 1);
    const sources = [...bySource.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([s, k]) => `${k} ${SOURCE_WORD[s]}`);
    out.push(
      `${plural(found.length, "nonconforming-part report (NCR)", "nonconforming-part reports (NCRs)")} logged in the period, ${plural(pieces, "piece")} in all (${sources.join(", ")}).`,
    );
    const byDisp = new Map<Disposition, number>();
    for (const n of found)
      if (n.disposition) byDisp.set(n.disposition, (byDisp.get(n.disposition) ?? 0) + n.quantity);
    if (byDisp.size)
      out.push(
        `Pieces by disposition: ${[...byDisp.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([d, k]) => `${DISPOSITION_LABEL[d].split(" (")[0]?.toLowerCase()} ${k}`)
          .join(", ")}.`,
      );
  }
  const cost = ncrCostSummary(ncrs, from, to);
  if (cost.costed) {
    const split =
      cost.byDisposition.length > 1
        ? ` (${cost.byDisposition.map((l) => `${l.label.toLowerCase()} ${formatMoney(l.cents)}`).join(", ")})`
        : "";
    const parts = cost.costliestParts.length
      ? ` Costliest parts: ${cost.costliestParts
          .slice(0, 3)
          .map((l) => `${l.label} ${formatMoney(l.cents)}`)
          .join(", ")}.`
      : "";
    out.push(
      `Cost of nonconforming parts recorded on ${cost.costed} of ${plural(cost.ncrs, "NCR")}: ${formatMoney(cost.totalCents)} in all${split}.${parts}`,
    );
  }
  const open = ncrs.filter((n) => !n.closedOn && n.foundOn <= today);
  if (open.length) {
    const waiting = open.filter((n) => !n.disposition);
    out.push(
      `NCRs open today: ${open.length}${waiting.length ? `, ${waiting.length} still awaiting a disposition (${listed(waiting.map((n) => n.ref))})` : ""}.`,
    );
  } else if (found.length) out.push("No NCR is open today.");
  const repeats = repeatParts(ncrs, from, to);
  if (repeats.length) {
    const named = repeats
      .slice(0, REPEATS_LISTED)
      .map((r) => `${r.part} (${r.ncrs} NCRs, ${listed(r.refs, 3)})`);
    const withoutCa = repeats.filter(
      (r) => !ncrs.some((n) => r.refs.includes(n.ref) && n.correctiveActionRef),
    ).length;
    out.push(
      `Parts with more than one NCR in the period: ${named.join("; ")}${repeats.length > REPEATS_LISTED ? ` and ${repeats.length - REPEATS_LISTED} more` : ""}${withoutCa ? `; ${withoutCa} with no corrective action raised` : ""}.`,
    );
  }
  return out;
}

/** The corrective action's opening text, drafted from the NCR (the user edits it in the log). */
export function correctiveActionFromNcr(n: NcrLike): {
  nonconformity: string;
  containment: string;
} {
  const part = n.partNumber.trim()
    ? `part ${n.partNumber.trim()}${n.partRev.trim() ? ` rev ${n.partRev.trim()}` : ""}`
    : "";
  const job = n.jobRef.trim() ? `job ${n.jobRef.trim()}` : "";
  const what = [part, job].filter(Boolean).join(", ");
  const lines = [
    `${n.ref}: ${plural(n.quantity, "piece")}${what ? ` of ${what}` : ""} found nonconforming ${SOURCE_WORD[n.source]} on ${n.foundOn}.`,
    n.description.trim(),
  ];
  if (n.disposition) lines.push(`Disposition: ${DISPOSITION_LABEL[n.disposition].toLowerCase()}.`);
  return { nonconformity: lines.join("\n"), containment: n.containment.trim() };
}

const csvCell = (s: string) => {
  // A leading =, +, - or @ would run as a formula when the sheet is opened; a plain number
  // such as -2 or -12.5 is let through so it stays a number.
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export const NCR_CSV_HEADER = [
  "NCR",
  "Found on",
  "Found",
  "Part number",
  "Rev",
  "Job / PO",
  "Customer",
  "Supplier",
  "Quantity",
  "Description",
  "Containment",
  "Disposition",
  "Disposition by",
  "Disposition on",
  "Customer approval",
  "Disposition notes",
  "Cost",
  "Re-inspected on",
  "Re-inspected by",
  "Corrective action",
  "Status",
  "Closed on",
] as const;

/** The whole log, one row per NCR, for a spreadsheet, a customer or the registrar. */
export function ncrCsv(ncrs: readonly NcrLike[]): string {
  const rows: string[][] = [[...NCR_CSV_HEADER]];
  for (const n of ncrs)
    rows.push([
      n.ref,
      n.foundOn,
      NCR_SOURCE_LABEL[n.source],
      n.partNumber,
      n.partRev,
      n.jobRef,
      n.customer,
      n.supplier,
      String(n.quantity),
      n.description,
      n.containment,
      n.disposition ? DISPOSITION_LABEL[n.disposition] : "",
      n.dispositionBy,
      n.dispositionOn ?? "",
      n.customerApproval,
      n.dispositionNotes,
      n.costCents === null ? "" : formatMoney(n.costCents),
      n.reinspectedOn ?? "",
      n.reinspectedBy,
      n.correctiveActionRef,
      NCR_STATUS_LABEL[ncrStatus(n)],
      n.closedOn ?? "",
    ]);
  return `${rows.map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
