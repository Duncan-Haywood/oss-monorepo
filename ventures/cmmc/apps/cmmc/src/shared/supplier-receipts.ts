// The receiving log: one row per delivery from a supplier (material, a bought-in part, an outside
// process coming back), with the date the purchase order promised, the date it arrived, how many
// pieces came and how many were rejected at receiving inspection. A small shop keeps this on the
// receiving clipboard or a spreadsheet, if at all; kept here, each supplier's on-time and accepted
// figures work themselves out, a quality objective can fill from them, and the management review's
// "Supplier performance" input (9.3.2 c 7) counts them for its period.
//
// ISO 9001 asks a shop to evaluate and monitor the performance of its external providers (8.4.1),
// and AS9100D names on-time delivery among the things to monitor; neither text is quoted here (both
// are copyrighted; docs/SOURCES.md, "Receiving log"). The figures are plain arithmetic on the rows
// the shop recorded. The app sets no default pass mark: a shop's own approved-supplier rules (or its
// customer's) say what on-time share keeps a supplier approved, so the shop types its own marks
// (supplier review, at the end of this file) and the app only compares. Shared by the Worker and the
// SPA; everything here is pure.

import { daysBetween, isIsoDate } from "./affirmation";
import { addMonths } from "./calendar-date";

export const RECEIPTS_CLAUSE_ID = "iso9001-8.4";
/** Hard cap per organization, so one tenant cannot fill the database (about 50 a working day for a year and a half). */
export const MAX_RECEIPTS_PER_ORG = 20_000;
export const RECEIPT_SHORT_MAX = 200;
export const RECEIPT_REF_MAX = 60;
export const RECEIPT_NOTES_MAX = 2000;
/** The most pieces one receipt can carry. */
export const RECEIPT_QTY_MAX = 10_000_000;
/** The default window the Suppliers tab works the figures over: the last 365 days. */
export const PERFORMANCE_WINDOW_DAYS = 365;

export interface ReceiptFields {
  supplierId: string;
  /** The purchase order or subcontract number, as the shop writes it. */
  poRef: string;
  /** What came in: a material, a part number, "anodize, 40 pcs of 7731-02". */
  item: string;
  /** The date the PO or the supplier promised (YYYY-MM-DD); null when none was given. */
  dueOn: string | null;
  /** The date it arrived at the shop (YYYY-MM-DD). */
  receivedOn: string;
  /** Pieces (or units) received. */
  quantity: number;
  /** Of those, rejected at receiving inspection. */
  rejectedQty: number;
  /** The NCR raised for the rejected pieces, if any (NCR-0001). */
  ncrRef: string;
  notes: string;
}

export interface ReceiptLike extends ReceiptFields {
  id: string;
}

/** Problems that stop a receipt being saved; an empty list means it can be saved. */
export function validateReceipt(
  r: Pick<ReceiptFields, "dueOn" | "receivedOn" | "quantity" | "rejectedQty">,
  today: string,
): string[] {
  const errors: string[] = [];
  if (!isIsoDate(r.receivedOn)) errors.push("The date received must be a date (YYYY-MM-DD).");
  else if (r.receivedOn > today) errors.push("The date received cannot be in the future.");
  if (r.dueOn !== null && !isIsoDate(r.dueOn))
    errors.push("The promised date must be a date (YYYY-MM-DD), or left blank.");
  if (!Number.isInteger(r.quantity) || r.quantity < 1 || r.quantity > RECEIPT_QTY_MAX)
    errors.push(`The quantity received must be a whole number from 1 to ${RECEIPT_QTY_MAX}.`);
  if (!Number.isInteger(r.rejectedQty) || r.rejectedQty < 0)
    errors.push("The quantity rejected must be a whole number, 0 or more.");
  else if (Number.isInteger(r.quantity) && r.rejectedQty > r.quantity)
    errors.push("More pieces cannot be rejected than were received.");
  return errors;
}

/** Days after the promised date it arrived (0 or less is on time); null with no promised date. */
export function daysLate(r: Pick<ReceiptFields, "dueOn" | "receivedOn">): number | null {
  if (!r.dueOn || !isIsoDate(r.dueOn) || !isIsoDate(r.receivedOn)) return null;
  return daysBetween(r.dueOn, r.receivedOn);
}

export const isLate = (r: Pick<ReceiptFields, "dueOn" | "receivedOn">) => (daysLate(r) ?? 0) > 0;

const pct = (part: number, whole: number) =>
  whole ? Math.round((part / whole) * 1000) / 10 : null;

export interface SupplierPerformance {
  supplierId: string;
  /** Receipts in the window. */
  receipts: number;
  /** Of those, the ones with a promised date (only these count for on time). */
  withDue: number;
  onTime: number;
  late: number;
  /** On time / with a promised date, in % to one decimal; null with none promised. */
  onTimePct: number | null;
  /** Mean days late over the late receipts only; null when none was late. */
  meanDaysLate: number | null;
  pieces: number;
  rejected: number;
  /** Pieces accepted / pieces received, in % to one decimal; null with nothing received. */
  acceptedPct: number | null;
  /** Receipts with pieces rejected. */
  rejectedReceipts: number;
  /** Receipts with pieces rejected and no NCR named. */
  rejectedWithoutNcr: number;
  lastReceivedOn: string | null;
}

/** One supplier's figures over the receipts given (already cut to the window). */
export function performanceOf(
  supplierId: string,
  receipts: readonly Pick<
    ReceiptFields,
    "dueOn" | "receivedOn" | "quantity" | "rejectedQty" | "ncrRef"
  >[],
): SupplierPerformance {
  let withDue = 0;
  let late = 0;
  let lateDays = 0;
  let pieces = 0;
  let rejected = 0;
  let rejectedReceipts = 0;
  let rejectedWithoutNcr = 0;
  let lastReceivedOn: string | null = null;
  for (const r of receipts) {
    const d = daysLate(r);
    if (d !== null) {
      withDue++;
      if (d > 0) {
        late++;
        lateDays += d;
      }
    }
    pieces += r.quantity;
    rejected += r.rejectedQty;
    if (r.rejectedQty > 0) {
      rejectedReceipts++;
      if (!r.ncrRef.trim()) rejectedWithoutNcr++;
    }
    if (!lastReceivedOn || r.receivedOn > lastReceivedOn) lastReceivedOn = r.receivedOn;
  }
  return {
    supplierId,
    receipts: receipts.length,
    withDue,
    onTime: withDue - late,
    late,
    onTimePct: pct(withDue - late, withDue),
    meanDaysLate: late ? Math.round((lateDays / late) * 10) / 10 : null,
    pieces,
    rejected,
    acceptedPct: pct(pieces - rejected, pieces),
    rejectedReceipts,
    rejectedWithoutNcr,
    lastReceivedOn,
  };
}

/**
 * Every supplier's figures over receipts received from `from` to `to` (inclusive), one entry per
 * supplier with a receipt in the window. Sorted worst first: lowest on-time share, then lowest
 * accepted share, then the most receipts, so the supplier to talk to heads the list.
 */
export function supplierPerformance(
  receipts: readonly ReceiptLike[],
  from: string,
  to: string,
): SupplierPerformance[] {
  const bySupplier = new Map<string, ReceiptLike[]>();
  for (const r of receipts) {
    if (r.receivedOn < from || r.receivedOn > to) continue;
    const list = bySupplier.get(r.supplierId);
    if (list) list.push(r);
    else bySupplier.set(r.supplierId, [r]);
  }
  const rank = (v: number | null) => v ?? 101;
  return [...bySupplier.entries()]
    .map(([id, list]) => performanceOf(id, list))
    .sort(
      (a, b) =>
        rank(a.onTimePct) - rank(b.onTimePct) ||
        rank(a.acceptedPct) - rank(b.acceptedPct) ||
        b.receipts - a.receipts ||
        a.supplierId.localeCompare(b.supplierId),
    );
}

// ---- The quality objective feeds (see quality-objectives.ts, "derived feeds") ----

/** One receipt, as the objective feeds and the management review read it. */
export interface FeedReceipt {
  supplierName: string;
  poRef: string;
  dueOn: string | null;
  receivedOn: string;
  quantity: number;
  rejectedQty: number;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const listed = (items: string[], max = 3) =>
  items.length > max
    ? `${items.slice(0, max).join(", ")} and ${items.length - max} more`
    : items.join(", ");
const label = (r: FeedReceipt) =>
  r.poRef.trim() ? `${r.supplierName} ${r.poRef}` : r.supplierName;

/**
 * The month's on-time figure: receipts that arrived in the month with a promised date, and the
 * share that arrived on or before it. A delivery still not in at the month's end is not counted
 * until it arrives (the log records deliveries, not open orders), and then counts as late in the
 * month it arrived. A month with no promised receipts is 100 with a note, as the gauge feed does.
 */
export function receiptsOnTimeMonth(
  receipts: readonly FeedReceipt[],
  month: string,
): { value: number; note: string } {
  const due = receipts.filter((r) => r.receivedOn.slice(0, 7) === month && daysLate(r) !== null);
  if (!due.length)
    return {
      value: 100,
      note: "From the receiving log: no receipts with a promised date arrived this month.",
    };
  const late = due.filter(isLate);
  const value = pct(due.length - late.length, due.length) as number;
  return {
    value,
    note: `From the receiving log: ${due.length - late.length} of ${plural(due.length, "receipt")} with a promised date on time${late.length ? `; late: ${listed(late.map((r) => `${label(r)} (${daysLate(r)} d)`))}` : ""}.`,
  };
}

/** The month's pieces rejected at receiving inspection, naming the suppliers behind them. */
export function receiptsRejectedMonth(
  receipts: readonly FeedReceipt[],
  month: string,
): { value: number; note: string } {
  const inMonth = receipts.filter((r) => r.receivedOn.slice(0, 7) === month);
  const rejected = inMonth.filter((r) => r.rejectedQty > 0);
  const pieces = inMonth.reduce((s, r) => s + r.quantity, 0);
  if (!rejected.length)
    return {
      value: 0,
      note: inMonth.length
        ? `From the receiving log: ${plural(inMonth.length, "receipt")}, ${plural(pieces, "piece")}, none rejected.`
        : "From the receiving log: nothing received this month.",
    };
  const value = rejected.reduce((s, r) => s + r.rejectedQty, 0);
  return {
    value,
    note: `From the receiving log: ${value} of ${plural(pieces, "piece")} rejected (${listed(rejected.map((r) => `${label(r)}: ${r.rejectedQty}`))}).`,
  };
}

/**
 * The management review's supplier-performance lines for a period: how many deliveries, the on-time
 * share, the late suppliers, the pieces rejected and by whom. Empty when nothing arrived in it.
 */
export function receiptFacts(receipts: readonly FeedReceipt[], from: string, to: string): string[] {
  const inPeriod = receipts.filter((r) => r.receivedOn >= from && r.receivedOn <= to);
  if (!inPeriod.length) return [];
  const suppliers = new Set(inPeriod.map((r) => r.supplierName.trim().toLowerCase()));
  const due = inPeriod.filter((r) => daysLate(r) !== null);
  const late = due.filter(isLate);
  const lateBy = countBy(late.map((r) => r.supplierName.trim()));
  const pieces = inPeriod.reduce((s, r) => s + r.quantity, 0);
  const rejectedRows = inPeriod.filter((r) => r.rejectedQty > 0);
  const rejected = rejectedRows.reduce((s, r) => s + r.rejectedQty, 0);
  const rejectedBy = countBy(rejectedRows.map((r) => r.supplierName.trim()));
  const out = [
    `Receiving log: ${plural(inPeriod.length, "delivery", "deliveries")} from ${plural(suppliers.size, "supplier")} in the period; ${
      due.length
        ? `${due.length - late.length} of the ${due.length} with a promised date on time (${pct(due.length - late.length, due.length)}%)`
        : "none had a promised date recorded"
    }.`,
  ];
  if (late.length)
    out.push(
      `Late deliveries by supplier: ${listed(
        lateBy.map(([n, c]) => `${n} ${c}`),
        5,
      )}.`,
    );
  out.push(
    rejected
      ? `Rejected at receiving: ${rejected} of ${plural(pieces, "piece")} (${pct(rejected, pieces)}%) on ${plural(rejectedRows.length, "delivery", "deliveries")} (${listed(
          rejectedBy.map(([n, c]) => (c > 1 ? `${n}, ${c} deliveries` : n)),
          5,
        )}).`
      : `Rejected at receiving: none of ${plural(pieces, "piece")}.`,
  );
  return out;
}

function countBy(names: string[]): [string, number][] {
  const m = new Map<string, number>();
  for (const n of names) m.set(n, (m.get(n) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

// ---- CSV ----

const csvCell = (v: string) => {
  // A cell that a spreadsheet would read as a formula is prefixed with an apostrophe.
  const guarded = /^[=+\-@\t\r]/.test(v) && !/^-?\d+(\.\d+)?$/.test(v) ? `'${v}` : v;
  return /[",\n\r]/.test(guarded) ? `"${guarded.replace(/"/g, '""')}"` : guarded;
};

/** The receiving log as CSV, newest first, with days late worked out. */
export function receiptsCsv(rows: readonly (ReceiptLike & { supplierName: string })[]): string {
  const head = [
    "Received",
    "Supplier",
    "PO",
    "Item",
    "Promised",
    "Days late",
    "Quantity",
    "Rejected",
    "NCR",
    "Notes",
  ];
  const body = [...rows]
    .sort((a, b) => b.receivedOn.localeCompare(a.receivedOn) || a.id.localeCompare(b.id))
    .map((r) => {
      const d = daysLate(r);
      return [
        r.receivedOn,
        r.supplierName,
        r.poRef,
        r.item,
        r.dueOn ?? "",
        d === null ? "" : String(Math.max(0, d)),
        String(r.quantity),
        String(r.rejectedQty),
        r.ncrRef,
        r.notes,
      ];
    });
  return `${[head, ...body].map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

/** One recorded supplier review, with its supplier's name, for the review history export. */
export interface ReviewExportRow {
  supplierName: string;
  reviewedOn: string;
  note: string;
  /** The day it was typed in (YYYY-MM-DD, UTC); later than the review for one entered from paper. */
  recordedOn: string;
}

/**
 * Every supplier review the shop has recorded, as CSV: the retained record of the evaluations ISO
 * 9001 8.4.1 asks for and an auditor reads across suppliers and years. Grouped by supplier (A to Z),
 * newest review first within each, so last year's review sits under this year's. "Recorded" is the
 * day it was typed in, which shows a review entered late from a paper file for what it is.
 */
export function supplierReviewsCsv(rows: readonly ReviewExportRow[]): string {
  const head = ["Supplier", "Reviewed", "Decision", "Recorded"];
  const body = [...rows]
    .sort(
      (a, b) =>
        a.supplierName.localeCompare(b.supplierName, "en", { sensitivity: "base" }) ||
        b.reviewedOn.localeCompare(a.reviewedOn) ||
        b.recordedOn.localeCompare(a.recordedOn),
    )
    .map((r) => [r.supplierName, r.reviewedOn, r.note, r.recordedOn]);
  return `${[head, ...body].map((r) => r.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

// ---- Supplier review: the shop's own pass marks and a periodic review date ----
//
// AS9100D 8.4.1.1 c asks for a periodic review of each external provider's performance, conformity
// and on-time delivery included (IAQG's 9100:2016-series clarification table, row 8.4.1.1, says so in
// those words; docs/SOURCES.md, "Supplier review"), and ISO 9001 8.4.1 asks a shop to monitor and
// re-evaluate its providers against criteria it sets. Neither sets a number. So the marks are the
// shop's: an on-time share and an accepted share a supplier should reach over the last year, each
// optional, and how often each supplier with deliveries is reviewed. The app flags a supplier below a
// mark and one whose review is due; whether it stays approved is the shop's decision, recorded as the
// review's date and a note.

/** How often a supplier's performance is reviewed, in months; the shop picks one. */
export const REVIEW_MONTH_CHOICES = [3, 6, 12, 24] as const;
export const DEFAULT_REVIEW_MONTHS = 12;
export const REVIEW_NOTE_MAX = 2000;
/** Days before a review falls due that the card starts saying so. */
export const REVIEW_DUE_SOON_DAYS = 30;

export interface ReviewPolicy {
  /** The on-time share (%) a supplier should reach; null when the shop sets none. */
  onTimeMin: number | null;
  /** The accepted share (%) of pieces a supplier should reach; null when the shop sets none. */
  acceptedMin: number | null;
  /** Months between a supplier's performance reviews. */
  reviewEveryMonths: number;
}

export const DEFAULT_REVIEW_POLICY: ReviewPolicy = {
  onTimeMin: null,
  acceptedMin: null,
  reviewEveryMonths: DEFAULT_REVIEW_MONTHS,
};

const isMark = (v: number | null) => v === null || (Number.isFinite(v) && v >= 0 && v <= 100);

/** Problems that stop the marks being saved; an empty list means they can be saved. */
export function validateReviewPolicy(p: ReviewPolicy): string[] {
  const errors: string[] = [];
  if (!isMark(p.onTimeMin))
    errors.push("The on-time mark must be a percentage from 0 to 100, or blank.");
  if (!isMark(p.acceptedMin))
    errors.push("The accepted mark must be a percentage from 0 to 100, or blank.");
  if (!(REVIEW_MONTH_CHOICES as readonly number[]).includes(p.reviewEveryMonths))
    errors.push(`Review every ${REVIEW_MONTH_CHOICES.join(", ")} months.`);
  return errors;
}

/** Problems that stop a review being recorded. */
export function validateSupplierReview(
  r: { reviewedOn: string; note: string },
  today: string,
): string[] {
  const errors: string[] = [];
  if (!isIsoDate(r.reviewedOn)) errors.push("The review date must be a date (YYYY-MM-DD).");
  else if (r.reviewedOn > today) errors.push("The review date cannot be in the future.");
  if (r.note.length > REVIEW_NOTE_MAX)
    errors.push(`The review note can be at most ${REVIEW_NOTE_MAX} characters.`);
  return errors;
}

export type ReviewFlag = "below_on_time" | "below_accepted" | "never_reviewed" | "review_overdue";

export interface SupplierReviewStatus {
  supplierId: string;
  /** Why the supplier needs looking at, in the order they matter; empty when nothing does. */
  flags: ReviewFlag[];
  reviewedOn: string | null;
  /** The date the next review is due; null when never reviewed (due now). */
  nextReviewOn: string | null;
  /** True when the next review falls within REVIEW_DUE_SOON_DAYS days (and is not yet overdue). */
  dueSoon: boolean;
}

/**
 * Each supplier with deliveries in the window, set against the shop's marks and its review interval.
 * A mark only flags a figure that exists: a supplier with no promised dates is never "below on time".
 * A supplier with no deliveries in the window is not listed (nothing to review it on).
 */
export function supplierReviews(
  performance: readonly SupplierPerformance[],
  reviewed: readonly { id: string; performanceReviewedOn: string | null }[],
  policy: ReviewPolicy,
  today: string,
): SupplierReviewStatus[] {
  const reviewedOn = new Map(reviewed.map((s) => [s.id, s.performanceReviewedOn]));
  return performance.map((p) => {
    const flags: ReviewFlag[] = [];
    if (policy.onTimeMin !== null && p.onTimePct !== null && p.onTimePct < policy.onTimeMin)
      flags.push("below_on_time");
    if (policy.acceptedMin !== null && p.acceptedPct !== null && p.acceptedPct < policy.acceptedMin)
      flags.push("below_accepted");
    const last = reviewedOn.get(p.supplierId) ?? null;
    const next = last ? addMonths(last, policy.reviewEveryMonths) : null;
    if (!last) flags.push("never_reviewed");
    else if (next && next <= today) flags.push("review_overdue");
    const dueSoon = !!next && next > today && daysBetween(today, next) <= REVIEW_DUE_SOON_DAYS;
    return { supplierId: p.supplierId, flags, reviewedOn: last, nextReviewOn: next, dueSoon };
  });
}

/** The words for a flag, as the card and the management review print them. */
export function reviewFlagText(flag: ReviewFlag, policy: ReviewPolicy): string {
  switch (flag) {
    case "below_on_time":
      return `on time below your ${policy.onTimeMin}% mark`;
    case "below_accepted":
      return `accepted below your ${policy.acceptedMin}% mark`;
    case "never_reviewed":
      return "never reviewed";
    case "review_overdue":
      return "review overdue";
  }
}

/**
 * The management review's lines on supplier review, as of today: who is below the shop's marks and
 * how many reviews are due. Empty when the shop set no marks and has no supplier with deliveries.
 */
export function supplierReviewFacts(
  statuses: readonly (SupplierReviewStatus & { name: string })[],
  policy: ReviewPolicy,
): string[] {
  if (!statuses.length) return [];
  const out: string[] = [];
  const hasMarks = policy.onTimeMin !== null || policy.acceptedMin !== null;
  if (hasMarks) {
    const below = statuses.filter((s) =>
      s.flags.some((f) => f === "below_on_time" || f === "below_accepted"),
    );
    out.push(
      below.length
        ? `Below your pass marks today (last 365 days): ${listed(
            below.map(
              (s) =>
                `${s.name} (${s.flags
                  .filter((f) => f === "below_on_time" || f === "below_accepted")
                  .map((f) => reviewFlagText(f, policy))
                  .join(", ")})`,
            ),
            5,
          )}.`
        : `Every supplier with deliveries in the last 365 days meets your pass marks (${[
            policy.onTimeMin !== null ? `on time ${policy.onTimeMin}%` : null,
            policy.acceptedMin !== null ? `accepted ${policy.acceptedMin}%` : null,
          ]
            .filter(Boolean)
            .join(", ")}).`,
    );
  } else out.push("No supplier pass marks set (Suppliers tab, Receiving log).");
  const due = statuses.filter((s) =>
    s.flags.some((f) => f === "never_reviewed" || f === "review_overdue"),
  );
  out.push(
    due.length
      ? `Supplier performance reviews due today: ${plural(due.length, "supplier")} of ${statuses.length} with deliveries (${listed(
          due.map((s) => s.name),
          5,
        )}).`
      : `Supplier performance reviews: all ${statuses.length} with deliveries reviewed within ${policy.reviewEveryMonths} months.`,
  );
  return out;
}
