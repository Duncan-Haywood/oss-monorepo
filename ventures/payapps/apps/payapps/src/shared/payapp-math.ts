// Pay-application math: the "application and certificate for payment" summary and the continuation
// sheet (the standard fields used on AIA G702/G703-style forms; this is not an AIA document).
//
// Pure functions, no I/O. All money is integer US cents; percentages are basis points (1000 = 10%).
// Every pay application of a project is computed in sequence because each one depends on the
// previous one ("work completed from previous application", "less previous certificates").
//
// Continuation sheet columns (per schedule-of-values line):
//   A item no. · B description · C scheduled value (original + approved change orders)
//   D work completed from previous application (previous D + E)
//   E work completed this period · F materials presently stored (not in D or E)
//   G total completed and stored to date (D + E + F) · G/C % · H balance to finish (C − G)
//   I retainage held to date
// Summary lines:
//   1 original contract sum · 2 net change by change orders · 3 contract sum to date (1 + 2)
//   4 total completed and stored to date (ΣG) · 5 retainage (5a on completed work, 5b on stored
//   material) · 6 total earned less retainage (4 − 5) · 7 less previous certificates for payment
//   (the sum of what was certified on every earlier application: the amount the GC or architect
//   certified where one is recorded, else that application's line 8, so with no certificate cut it
//   is line 6 of the previous application) · 8 current payment due (6 − 7)
//   9 balance to finish, including retainage (3 − 6)

import { formatCents } from "./money";

export const BPS_DENOMINATOR = 10_000;

/** amount × bps / 10 000, rounded half away from zero to whole cents. */
export function applyBps(amountCents: number, bps: number): number {
  const raw = (amountCents * bps) / BPS_DENOMINATOR;
  const rounded = Math.round(Math.abs(raw));
  return raw < 0 ? -rounded : rounded;
}

/**
 * Splits `total` across `weights` in proportion, rounding by largest remainder (ties go to the
 * earlier line). Assumes 0 <= total and every weight >= 0; when total <= Σ weights no share
 * exceeds its weight. BigInt keeps total × weight exact for any contract size.
 */
export function allocateProRata(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((s, w) => s + w, 0);
  if (sum <= 0 || total <= 0) return weights.map(() => 0);
  const T = BigInt(total);
  const S = BigInt(sum);
  const shares = weights.map((w) => {
    const num = T * BigInt(w);
    return { base: num / S, rem: num % S };
  });
  let left = total - shares.reduce((s, x) => s + Number(x.base), 0);
  const order = shares
    .map((x, i) => ({ i, rem: x.rem }))
    .sort((a, b) => (a.rem === b.rem ? a.i - b.i : a.rem > b.rem ? -1 : 1));
  const out = shares.map((x) => Number(x.base));
  for (const { i } of order) {
    if (left <= 0) break;
    out[i] = (out[i] ?? 0) + 1;
    left -= 1;
  }
  return out;
}

/** amount × num / den, rounded half away from zero (den > 0). */
function scaleRounded(amountCents: number, num: number, den: number): number {
  const n = BigInt(amountCents) * BigInt(num);
  const d = BigInt(den);
  const neg = n < 0n;
  const a = neg ? -n : n;
  const q = (a * 2n + d) / (2n * d);
  return Number(neg ? -q : q);
}

export interface SovLineInput {
  id: string;
  itemNumber: string;
  description: string;
  /** Scheduled value in the original contract (0 for lines added by a change order). */
  originalCents: number;
  sortOrder: number;
  /**
   * Mid-job start: work completed on this line (columns D + E, excluding stored materials) on the
   * last pay application made before the job moved here. 0 or absent for a job billed from #1.
   */
  openingCompletedCents?: number;
  /**
   * Mid-job start: retainage on this line already released (paid out) on or before that last
   * application, a line finished and its retainage let go, say. It counts as released before the
   * first application here, so column I and line 5 start from what is actually still held.
   */
  openingReleasedCents?: number;
  /**
   * The line's own retainage rate, held on both its completed work and its stored materials in
   * every application, whatever the application's rates (a bond or insurance line billed with no
   * retainage, say). null or absent: the line follows the application's rates.
   */
  retainagePctBps?: number | null;
}

/** A line held at its own retainage rate, for the "except" note beside lines 5a and 5b. */
export interface LineRate {
  sovLineId: string;
  itemNumber: string;
  retainagePctBps: number;
}

export interface ChangeOrderInput {
  id: string;
  number: string;
  status: "pending" | "approved" | "rejected";
  /** ISO date (YYYY-MM-DD) of approval; counts in every pay app whose periodTo is on/after it. */
  approvedOn: string | null;
  /**
   * Set when it was approved on or before the end of an application already submitted: the day
   * after that period, from which it counts instead of `approvedOn`.
   */
  countsFrom?: string | null;
  items: { sovLineId: string; amountCents: number }[];
}

export interface PeriodLineInput {
  workThisPeriodCents: number;
  /** Balance of materials presently stored and not yet installed (not cumulative across periods). */
  storedMaterialsCents: number;
  /** Retainage on this line released (paid out) in this period. */
  retainageReleasedCents: number;
}

export interface PeriodInput {
  id: string;
  number: number;
  periodTo: string;
  retainagePctBps: number;
  storedRetainagePctBps: number;
  /** Keyed by SOV line id; missing lines mean no activity this period. */
  lines: Record<string, PeriodLineInput>;
  /**
   * Line 8 as the GC or architect certified it, when recorded (null or absent: not certified, or
   * certified as applied for). A later application's line 7 counts this instead of the amount
   * applied for, so work the GC cut is billed again on the next line 8 rather than lost.
   */
  certifiedCents?: number | null;
  /** When that certificate was recorded (ISO timestamp); see `submittedAt`. */
  certifiedAt?: string | null;
  /**
   * When this application was submitted (ISO timestamp), null while it is a draft. A certificate
   * on an earlier application feeds this one's line 7 only if it was recorded before then, so a
   * certificate entered late never changes an application already sent; it reaches the next one.
   */
  submittedAt?: string | null;
}

/**
 * Whether the certificate on an earlier application counts in a later one's line 7: it must be
 * recorded, and recorded before the later application was submitted (or that one is a draft).
 * A certificate recorded with no time counts only in drafts.
 */
export function certificateCounts(
  earlier: Pick<PeriodInput, "certifiedCents" | "certifiedAt">,
  later: Pick<PeriodInput, "submittedAt">,
): boolean {
  if (earlier.certifiedCents === null || earlier.certifiedCents === undefined) return false;
  const submitted = later.submittedAt ?? null;
  if (submitted === null) return true;
  const at = earlier.certifiedAt ?? null;
  return at !== null && at < submitted;
}

/**
 * A job that was already being billed elsewhere when it moved here. The last application made
 * elsewhere is the "opening application": its work to date carries into column D of the first
 * application here, and its line 6 (total earned less retainage) is the first one's line 7.
 */
export interface OpeningInput {
  /** Number of the last application made elsewhere; the first one here is this + 1. */
  appNumber: number;
  /** Its period end (ISO date): change orders approved on/before it count as previous. */
  periodTo: string;
  /** Its line 6, total earned less retainage, which is the first application's line 7. */
  previousCertificatesCents: number;
  /** Its line 5a, retainage on completed work, when known: checked against the recomputed figure. */
  retainageHeldCents: number | null;
}

export interface ProjectInput {
  originalContractSumCents: number;
  opening?: OpeningInput | null;
}

export interface ContinuationLine {
  sovLineId: string;
  itemNumber: string;
  description: string;
  scheduledValueCents: number;
  fromPreviousCents: number;
  thisPeriodCents: number;
  storedMaterialsCents: number;
  completedAndStoredCents: number;
  /** G / C in basis points (null when C is 0). */
  percentCompleteBps: number | null;
  balanceToFinishCents: number;
  retainageCents: number;
  /** Retainage released on this line in this period (included in retainageCents being lower). */
  retainageReleasedThisPeriodCents: number;
  /** The line's own retainage rate; null when it follows the application's rates. */
  retainageRateBps: number | null;
}

export interface ChangeOrderSummary {
  previousAdditionsCents: number;
  previousDeductionsCents: number;
  thisPeriodAdditionsCents: number;
  thisPeriodDeductionsCents: number;
  netChangeCents: number;
}

export interface ApplicationSummary {
  originalContractSumCents: number;
  netChangeByChangeOrdersCents: number;
  contractSumToDateCents: number;
  totalCompletedAndStoredCents: number;
  retainageOnCompletedWorkCents: number;
  retainageOnStoredMaterialsCents: number;
  totalRetainageCents: number;
  totalEarnedLessRetainageCents: number;
  lessPreviousCertificatesCents: number;
  /**
   * Line 6 of the previous application less line 7: what earlier certificates cut from the amounts
   * applied for, billed again on this line 8 (negative when a GC certified more). 0 with no cut.
   */
  previousCertificateGapCents: number;
  currentPaymentDueCents: number;
  balanceToFinishIncludingRetainageCents: number;
  retainagePctBps: number;
  storedRetainagePctBps: number;
  /** Lines on this application held at their own rate instead of the two above. */
  lineRates: LineRate[];
  changeOrders: ChangeOrderSummary;
}

export interface Totals {
  scheduledValueCents: number;
  fromPreviousCents: number;
  thisPeriodCents: number;
  storedMaterialsCents: number;
  completedAndStoredCents: number;
  balanceToFinishCents: number;
  retainageCents: number;
}

export type WarningCode =
  | "overbilled_line"
  | "billed_on_unapproved_change_order"
  | "negative_to_date"
  | "negative_stored"
  | "retainage_release_exceeds_held"
  | "unknown_line"
  | "sov_does_not_match_contract"
  | "opening_retainage_differs";

/** Warnings that must be fixed before a pay application can be submitted. */
export const BLOCKING_WARNINGS: ReadonlySet<WarningCode> = new Set<WarningCode>([
  "negative_to_date",
  "negative_stored",
  "retainage_release_exceeds_held",
  "sov_does_not_match_contract",
]);

export interface Warning {
  code: WarningCode;
  sovLineId?: string;
  message: string;
}

export interface ComputedApplication {
  periodId: string;
  number: number;
  lines: ContinuationLine[];
  totals: Totals;
  summary: ApplicationSummary;
  warnings: Warning[];
}

/** The date an approved change order starts counting: `countsFrom` when set, else `approvedOn`. */
export const changeOrderCountsFrom = (
  co: Pick<ChangeOrderInput, "approvedOn" | "countsFrom">,
): string | null => co.countsFrom ?? co.approvedOn;

const isApprovedBy = (co: ChangeOrderInput, date: string | null): boolean => {
  const from = changeOrderCountsFrom(co);
  return co.status === "approved" && from !== null && (date === null || from <= date);
};

/** Scheduled value adjustment per SOV line from change orders approved on/before `date`. */
export function changeOrderAdjustments(
  changeOrders: readonly ChangeOrderInput[],
  date: string,
): Map<string, number> {
  const out = new Map<string, number>();
  for (const co of changeOrders) {
    if (!isApprovedBy(co, date)) continue;
    for (const item of co.items) {
      out.set(item.sovLineId, (out.get(item.sovLineId) ?? 0) + item.amountCents);
    }
  }
  return out;
}

/** Additions/deductions split by whether the change order counted in the previous application. */
export function summarizeChangeOrders(
  changeOrders: readonly ChangeOrderInput[],
  periodTo: string,
  previousPeriodTo: string | null,
): ChangeOrderSummary {
  const s: ChangeOrderSummary = {
    previousAdditionsCents: 0,
    previousDeductionsCents: 0,
    thisPeriodAdditionsCents: 0,
    thisPeriodDeductionsCents: 0,
    netChangeCents: 0,
  };
  for (const co of changeOrders) {
    if (!isApprovedBy(co, periodTo)) continue;
    const amount = co.items.reduce((sum, i) => sum + i.amountCents, 0);
    const previous = previousPeriodTo !== null && isApprovedBy(co, previousPeriodTo);
    if (amount >= 0) {
      if (previous) s.previousAdditionsCents += amount;
      else s.thisPeriodAdditionsCents += amount;
    } else if (previous) s.previousDeductionsCents += -amount;
    else s.thisPeriodDeductionsCents += -amount;
    s.netChangeCents += amount;
  }
  return s;
}

/** The checks are read by people: "$1,500.00", as the rest of the page and the PDF show money. */
const fmtUsd = formatCents;

/**
 * Computes every pay application of a project, in order. `periods` must be sorted by `number`.
 * The result at index i is the application for periods[i].
 */
export function computeApplications(
  project: ProjectInput,
  sovLines: readonly SovLineInput[],
  changeOrders: readonly ChangeOrderInput[],
  periods: readonly PeriodInput[],
): ComputedApplication[] {
  const lines = [...sovLines].sort((a, b) => a.sortOrder - b.sortOrder);
  const known = new Set(lines.map((l) => l.id));
  // Running per-line state across periods.
  const completedToDate = new Map<string, number>(); // Σ work (D + E), excluding stored materials
  const releasedToDate = new Map<string, number>();
  // Per line, the part of releasedToDate that an earlier application held enough to cover.
  const acceptedReleased = new Map<string, number>();
  const opening = project.opening ?? null;
  for (const line of lines) {
    if (line.openingCompletedCents) completedToDate.set(line.id, line.openingCompletedCents);
    if (line.openingReleasedCents) releasedToDate.set(line.id, line.openingReleasedCents);
  }
  const carried = periods[0] && opening ? openingCarry(lines, opening, periods[0]) : null;
  if (carried) {
    for (const [id, cents] of carried.byLine) {
      releasedToDate.set(id, (releasedToDate.get(id) ?? 0) + cents);
    }
  }
  const openingCertificates = opening?.previousCertificatesCents ?? 0;
  let previousEarnedLessRetainage = openingCertificates;
  // Each earlier application here: its line 8 as applied for, and its period (for the certificate).
  const earlier: { dueCents: number; period: PeriodInput }[] = [];
  let previousPeriodTo: string | null = opening?.periodTo ?? null;
  const results: ComputedApplication[] = [];
  const sovTotal = sovOriginalTotal(lines);
  // Mid-job start: per line, the retainage held elsewhere less what the first application here
  // would recompute, and the rate that first application held the line at (see
  // `openingRetainageCarry`).
  let carry = new Map<string, number>();
  const carryRate = new Map<string, number>();

  for (const period of periods) {
    const warnings: Warning[] = [];
    if (sovTotal !== project.originalContractSumCents) {
      warnings.push({
        code: "sov_does_not_match_contract",
        message: `Schedule of values totals ${fmtUsd(sovTotal)} but the original contract sum is ${fmtUsd(project.originalContractSumCents)}.`,
      });
    }
    for (const id of Object.keys(period.lines)) {
      if (!known.has(id)) {
        warnings.push({
          code: "unknown_line",
          sovLineId: id,
          message: "Entry for a schedule-of-values line that no longer exists was ignored.",
        });
      }
    }
    if (opening && results.length === 0 && opening.retainageHeldCents !== null) {
      const warning = openingRetainageWarning(lines, opening, period, carried);
      if (warning) warnings.push(warning);
      carry = openingRetainageCarry(lines, opening, period);
      for (const line of lines) {
        carryRate.set(line.id, line.retainagePctBps ?? period.retainagePctBps);
      }
    }
    const adjustments = changeOrderAdjustments(changeOrders, period.periodTo);
    const out: ContinuationLine[] = [];
    const acceptedNow = new Map<string, number>();
    let retainageOnWork = 0;
    let retainageOnStored = 0;

    for (const line of lines) {
      const entry = period.lines[line.id];
      const scheduled = line.originalCents + (adjustments.get(line.id) ?? 0);
      const fromPrevious = completedToDate.get(line.id) ?? 0;
      const thisPeriod = entry?.workThisPeriodCents ?? 0;
      const stored = entry?.storedMaterialsCents ?? 0;
      const releasedNow = entry?.retainageReleasedCents ?? 0;
      const workToDate = fromPrevious + thisPeriod;
      const completedAndStored = workToDate + stored;
      // A line with no value and no activity (e.g. one added by a change order not yet approved for
      // this period) is not shown.
      if (scheduled === 0 && workToDate === 0 && stored === 0 && fromPrevious === 0) {
        continue;
      }

      const ownRate = line.retainagePctBps ?? null;
      const workRate = ownRate ?? period.retainagePctBps;
      // The carried opening difference follows the rate: unchanged while the line is held at the
      // first application's rate, halved when the rate is halved, gone at 0%.
      const adjust = carry.get(line.id) ?? 0;
      const firstRate = carryRate.get(line.id) ?? 0;
      const carried =
        adjust === 0 ? 0 : firstRate === 0 ? adjust : scaleRounded(adjust, workRate, firstRate);
      const grossWork = applyBps(workToDate, workRate) + carried;
      const grossStored = applyBps(stored, ownRate ?? period.storedRetainagePctBps);
      // Earlier releases that an earlier application already accepted (the line held at least as
      // much then) are capped at what the line holds now: when the rate is later cut (10% to 5% at
      // half complete, or 0% on the final application), a line already released in full stays at
      // zero instead of going negative and paying the difference out again. Releases never checked
      // against a held amount (the opening balance on the first application here, or one that was
      // already over) still count in full, so an over-release is still flagged.
      const releasedBefore = releasedToDate.get(line.id) ?? 0;
      const accepted = Math.min(acceptedReleased.get(line.id) ?? 0, releasedBefore);
      const releasedBeforeNow =
        Math.min(accepted, Math.max(grossWork + grossStored, 0)) + (releasedBefore - accepted);
      const releasedTotal = releasedBeforeNow + releasedNow;
      const held = grossWork + grossStored - releasedTotal;
      if (held >= 0) acceptedNow.set(line.id, releasedBefore + releasedNow);
      if (held < 0) {
        warnings.push({
          code: "retainage_release_exceeds_held",
          sovLineId: line.id,
          message: `Item ${line.itemNumber}: retainage released (${fmtUsd(releasedTotal)}) exceeds retainage held (${fmtUsd(grossWork + grossStored)}).`,
        });
      }
      if (completedAndStored > scheduled) {
        warnings.push(overbilledWarning(line, completedAndStored, scheduled, changeOrders, period));
      }
      if (workToDate < 0) {
        warnings.push({
          code: "negative_to_date",
          sovLineId: line.id,
          message: `Item ${line.itemNumber}: work completed to date is negative.`,
        });
      }
      if (stored < 0) {
        warnings.push({
          code: "negative_stored",
          sovLineId: line.id,
          message: `Item ${line.itemNumber}: stored materials cannot be negative.`,
        });
      }
      // Releases reduce retainage on completed work first, then on stored material.
      const releaseFromWork = Math.min(releasedTotal, Math.max(grossWork, 0));
      retainageOnWork += grossWork - releaseFromWork;
      retainageOnStored += grossStored - (releasedTotal - releaseFromWork);

      out.push({
        sovLineId: line.id,
        itemNumber: line.itemNumber,
        description: line.description,
        scheduledValueCents: scheduled,
        fromPreviousCents: fromPrevious,
        thisPeriodCents: thisPeriod,
        storedMaterialsCents: stored,
        completedAndStoredCents: completedAndStored,
        percentCompleteBps:
          scheduled === 0 ? null : Math.round((completedAndStored * BPS_DENOMINATOR) / scheduled),
        balanceToFinishCents: scheduled - completedAndStored,
        retainageCents: held,
        retainageReleasedThisPeriodCents: releasedNow,
        retainageRateBps: ownRate,
      });
    }

    const totals: Totals = {
      scheduledValueCents: 0,
      fromPreviousCents: 0,
      thisPeriodCents: 0,
      storedMaterialsCents: 0,
      completedAndStoredCents: 0,
      balanceToFinishCents: 0,
      retainageCents: 0,
    };
    for (const l of out) {
      totals.scheduledValueCents += l.scheduledValueCents;
      totals.fromPreviousCents += l.fromPreviousCents;
      totals.thisPeriodCents += l.thisPeriodCents;
      totals.storedMaterialsCents += l.storedMaterialsCents;
      totals.completedAndStoredCents += l.completedAndStoredCents;
      totals.balanceToFinishCents += l.balanceToFinishCents;
      totals.retainageCents += l.retainageCents;
    }

    const coSummary = summarizeChangeOrders(changeOrders, period.periodTo, previousPeriodTo);
    const contractSumToDate = project.originalContractSumCents + coSummary.netChangeCents;
    const totalRetainage = retainageOnWork + retainageOnStored;
    const earnedLessRetainage = totals.completedAndStoredCents - totalRetainage;
    // Line 7: the sum of the earlier certificates. With none recorded (or each certified as applied
    // for) the line 8s telescope to the previous line 6.
    const lessPrevious =
      openingCertificates +
      earlier.reduce(
        (sum, e) =>
          sum + (certificateCounts(e.period, period) ? (e.period.certifiedCents ?? 0) : e.dueCents),
        0,
      );
    const summary: ApplicationSummary = {
      originalContractSumCents: project.originalContractSumCents,
      netChangeByChangeOrdersCents: coSummary.netChangeCents,
      contractSumToDateCents: contractSumToDate,
      totalCompletedAndStoredCents: totals.completedAndStoredCents,
      retainageOnCompletedWorkCents: retainageOnWork,
      retainageOnStoredMaterialsCents: retainageOnStored,
      totalRetainageCents: totalRetainage,
      totalEarnedLessRetainageCents: earnedLessRetainage,
      lessPreviousCertificatesCents: lessPrevious,
      previousCertificateGapCents: previousEarnedLessRetainage - lessPrevious,
      currentPaymentDueCents: earnedLessRetainage - lessPrevious,
      balanceToFinishIncludingRetainageCents: contractSumToDate - earnedLessRetainage,
      retainagePctBps: period.retainagePctBps,
      storedRetainagePctBps: period.storedRetainagePctBps,
      lineRates: out
        .filter((l) => l.retainageRateBps !== null)
        .map((l) => ({
          sovLineId: l.sovLineId,
          itemNumber: l.itemNumber,
          retainagePctBps: l.retainageRateBps ?? 0,
        })),
      changeOrders: coSummary,
    };

    results.push({
      periodId: period.id,
      number: period.number,
      lines: out,
      totals,
      summary,
      warnings,
    });

    // Carry state forward: stored materials are a balance, not cumulative, so only work carries.
    for (const line of lines) {
      const entry = period.lines[line.id];
      if (!entry) continue;
      completedToDate.set(line.id, (completedToDate.get(line.id) ?? 0) + entry.workThisPeriodCents);
      releasedToDate.set(
        line.id,
        (releasedToDate.get(line.id) ?? 0) + entry.retainageReleasedCents,
      );
    }
    for (const [id, cents] of acceptedNow) acceptedReleased.set(id, cents);
    earlier.push({ dueCents: earnedLessRetainage - lessPrevious, period });
    previousEarnedLessRetainage = earnedLessRetainage;
    previousPeriodTo = period.periodTo;
  }
  return results;
}

/** A change order adding to one line that this application does not count. */
export interface UncountedChange {
  changeOrderId: string;
  number: string;
  status: "pending" | "approved" | "rejected";
  approvedOn: string | null;
  /** The date it counts from (`countsFrom`, else `approvedOn`). */
  countsFrom: string | null;
  /** What it adds to this line (positive; deductions never explain billing over the value). */
  amountCents: number;
}

/**
 * Change orders that would add to `sovLineId` but do not count in an application ending
 * `periodTo`: pending, rejected, or approved after the period end. Sorted by change order number.
 */
export function uncountedChangesOnLine(
  changeOrders: readonly ChangeOrderInput[],
  sovLineId: string,
  periodTo: string,
): UncountedChange[] {
  const out: UncountedChange[] = [];
  for (const co of changeOrders) {
    if (isApprovedBy(co, periodTo)) continue;
    const amount = co.items
      .filter((i) => i.sovLineId === sovLineId)
      .reduce((s, i) => s + i.amountCents, 0);
    if (amount <= 0) continue;
    out.push({
      changeOrderId: co.id,
      number: co.number,
      status: co.status,
      approvedOn: co.approvedOn,
      countsFrom: changeOrderCountsFrom(co),
      amountCents: amount,
    });
  }
  return out.sort((a, b) => a.number.localeCompare(b.number, "en", { numeric: true }));
}

const listText = (items: readonly string[]): string =>
  items.length <= 1
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;

/**
 * A line billed above its scheduled value. When the excess rests on a change order this
 * application cannot count yet (pending, or approved after the period end), say which one and
 * what to do: GCs do not certify work on a change order before it is approved, and a line billed
 * over its approved value is the most common reason an application comes back. Rejected change
 * orders on the line are named on the plain warning.
 */
function overbilledWarning(
  line: SovLineInput,
  completedAndStored: number,
  scheduled: number,
  changeOrders: readonly ChangeOrderInput[],
  period: PeriodInput,
): Warning {
  const over = completedAndStored - scheduled;
  const uncounted = uncountedChangesOnLine(changeOrders, line.id, period.periodTo);
  const waiting = uncounted.filter((c) => c.status !== "rejected");
  const rejected = uncounted.filter((c) => c.status === "rejected");
  const rejectedText =
    rejected.length === 0
      ? ""
      : ` ${rejected.length === 1 ? "Change order" : "Change orders"} ${listText(rejected.map((c) => c.number))} for this line ${rejected.length === 1 ? "was" : "were"} rejected and ${rejected.length === 1 ? "adds" : "add"} nothing.`;
  if (waiting.length === 0) {
    return {
      code: "overbilled_line",
      sovLineId: line.id,
      message: `Item ${line.itemNumber}: completed and stored (${fmtUsd(completedAndStored)}) exceeds the scheduled value (${fmtUsd(scheduled)}).${rejectedText}`,
    };
  }
  const pending = waiting.filter((c) => c.status === "pending");
  const late = waiting.filter((c) => c.status === "approved");
  const parts: string[] = [];
  if (pending.length > 0) {
    parts.push(
      `${pending.length === 1 ? "change order" : "change orders"} ${listText(
        pending.map((c) => `${c.number} (${fmtUsd(c.amountCents)})`),
      )} ${pending.length === 1 ? "is" : "are"} still pending`,
    );
  }
  if (late.length > 0) {
    parts.push(
      `${late.length === 1 ? "change order" : "change orders"} ${listText(
        late.map(
          (c) =>
            `${c.number} (${fmtUsd(c.amountCents)}, approved ${c.approvedOn}${
              c.countsFrom !== c.approvedOn ? `, counted from ${c.countsFrom}` : ""
            })`,
        ),
      )} ${
        late.some((c) => c.countsFrom !== c.approvedOn)
          ? `${late.length === 1 ? "counts" : "count"} only from after`
          : `${late.length === 1 ? "was" : "were"} approved after`
      } this period ends (${period.periodTo})`,
    );
  }
  const waitingTotal = waiting.reduce((s, c) => s + c.amountCents, 0);
  const advice =
    late.length > 0 && pending.length === 0
      ? ` It counts from the first application ending on or after its approval date: bill the ${fmtUsd(over)} then, or correct the approval date if the GC signed it earlier.`
      : ` GCs do not certify work on a change order before it is approved: hold the ${fmtUsd(over)} until it is signed, or mark it approved with the date the GC signed.`;
  const stillOver =
    over > waitingTotal
      ? ` Even with ${waiting.length === 1 ? "it" : "them"} counted, the line is ${fmtUsd(over - waitingTotal)} over.`
      : "";
  return {
    code: "billed_on_unapproved_change_order",
    sovLineId: line.id,
    message: `Item ${line.itemNumber}: completed and stored (${fmtUsd(completedAndStored)}) is ${fmtUsd(over)} over the approved scheduled value (${fmtUsd(scheduled)}), and ${listText(parts)}.${advice}${stillOver}${rejectedText}`,
  };
}

/**
 * Splits `total` across `weights` in proportion, rounding by largest remainder (ties go to the
 * earlier line). Assumes 0 <= total <= Σ weights and every weight >= 0, so no share exceeds its
 * weight. BigInt keeps total × weight exact for any contract size.
 */
export function allocateProRata(total: number, weights: readonly number[]): number[] {
  const sum = weights.reduce((s, w) => s + w, 0);
  if (sum <= 0 || total <= 0) return weights.map(() => 0);
  const T = BigInt(total);
  const S = BigInt(sum);
  const shares = weights.map((w) => {
    const num = T * BigInt(w);
    return { base: num / S, rem: num % S };
  });
  let left = total - shares.reduce((s, x) => s + Number(x.base), 0);
  const order = shares
    .map((x, i) => ({ i, rem: x.rem }))
    .sort((a, b) => (a.rem === b.rem ? a.i - b.i : a.rem > b.rem ? -1 : 1));
  const out = shares.map((x) => Number(x.base));
  for (const { i } of order) {
    if (left <= 0) break;
    out[i] = (out[i] ?? 0) + 1;
    left -= 1;
  }
  return out;
}

/** The opening retainage, recomputed here: per line, the rate in force on the work carried over. */
function openingRecomputed(
  lines: readonly SovLineInput[],
  period: PeriodInput,
): { id: string; net: number }[] {
  return lines.map((l) => ({
    id: l.id,
    net:
      applyBps(l.openingCompletedCents ?? 0, l.retainagePctBps ?? period.retainagePctBps) -
      (l.openingReleasedCents ?? 0),
  }));
}

/** Retainage carried from the last application elsewhere, as releases before the move. */
export interface OpeningCarry {
  /** What the recomputed figure held above the old line 5a: the total spread over the lines. */
  totalCents: number;
  byLine: Map<string, number>;
}

/**
 * When the last application elsewhere held less retainage (its line 5a) than the rate in force
 * gives on the work carried over, the first application here carries the held figure instead of
 * withholding the difference again: a lower rate on the early work, or a release nobody entered,
 * was already accepted by the GC. The difference counts as released before the move, spread over
 * the lines in proportion to what each would hold (largest remainder, so it adds up to the cent
 * and no line goes below zero). When the old figure is higher, nothing is carried: the rate in
 * force applies to all work to date (a rate cut releases the difference), and the warning says so.
 */
export function openingCarry(
  lines: readonly SovLineInput[],
  opening: OpeningInput,
  period: PeriodInput,
): OpeningCarry | null {
  const held = opening.retainageHeldCents;
  if (held === null || held < 0) return null;
  const per = openingRecomputed(lines, period);
  const recomputed = per.reduce((s, l) => s + l.net, 0);
  if (recomputed <= held) return null;
  const weights = per.map((l) => Math.max(l.net, 0));
  const total = Math.min(
    recomputed - held,
    weights.reduce((s, w) => s + w, 0),
  );
  const shares = allocateProRata(total, weights);
  const byLine = new Map<string, number>();
  per.forEach((l, i) => {
    const c = shares[i] ?? 0;
    if (c > 0) byLine.set(l.id, c);
  });
  return total > 0 ? { totalCents: total, byLine } : null;
}

/**
 * The first application here recomputes retainage on all work to date at its own rate, less what
 * was released per line before the move. When that differs from the retainage the last application
 * elsewhere held, say so: a lower old figure is carried (`openingCarry`), a higher one is not, and
 * that gap shows up in this application's payment due.
 */
function openingRetainageWarning(
  lines: readonly SovLineInput[],
  opening: OpeningInput,
  period: PeriodInput,
  carried: OpeningCarry | null,
): Warning | null {
  const recomputed = openingRecomputed(lines, period).reduce((s, l) => s + l.net, 0);
  const releasedBefore = lines.reduce((s, l) => s + (l.openingReleasedCents ?? 0), 0);
  const held = opening.retainageHeldCents ?? recomputed;
  if (recomputed === held) return null;
  const pct = (period.retainagePctBps / 100).toFixed(2).replace(/\.?0+$/, "");
  const own = lines.some((l) => (l.retainagePctBps ?? null) !== null && l.openingCompletedCents);
  const basis = own ? `${pct}% (and each line's own rate)` : `${pct}%`;
  const less = releasedBefore ? `, less ${fmtUsd(releasedBefore)} released before the move,` : "";
  const head = `Application #${opening.appNumber} (the last one before this job moved here) held ${fmtUsd(held)} of retainage, but ${basis} of the work carried over${less} is ${fmtUsd(recomputed)}.`;
  if (carried) {
    const left = recomputed - held - carried.totalCents;
    return {
      code: "opening_retainage_differs",
      message: `${head} This application carries the ${fmtUsd(held)} held instead of withholding the ${fmtUsd(carried.totalCents)} difference again: it counts as released before the move, spread over the lines in proportion to their retainage.${left > 0 ? ` ${fmtUsd(left)} more could not be spread (no line holds it).` : ""} If you know which lines it was released from, enter it on them in the opening balance ("Retainage released before the move"); if the GC holds more than the old application shows, correct its line 5a.`,
    };
  }
  const advice = releasedBefore
    ? " Check the retainage released before the move on each line; if the rate is now lower, the difference is released on this application, so check it with the GC."
    : " If the rate is now lower, the difference is released on this application, so check it with the GC; otherwise set this application's rate to the one in force.";
  return { code: "opening_retainage_differs", message: `${head}${advice}` };
}

/** Original contract sum = Σ original scheduled values (the SOV must reconcile to the contract). */
export function sovOriginalTotal(lines: readonly SovLineInput[]): number {
  return lines.reduce((s, l) => s + l.originalCents, 0);
}

const pctText = (bps: number) => `${(bps / 100).toFixed(2).replace(/\.?0+$/, "")}%`;

/**
 * The note beside lines 5a and 5b when some lines are held at their own rate, grouped by rate:
 * "items 1, 2 at 0%; item 7 at 5%". Empty when every line follows the application's rates.
 */
/**
 * Why line 7 is not the previous application's line 6, for the page and every export the GC
 * receives (PDF, summary CSV, Excel): the earlier certificates differed from what was applied for
 * by `gapCents` (`summary.previousCertificateGapCents`), which line 8 bills again (or, when a GC
 * certified more, is lower by). "" when there is no gap.
 */
export function certificateGapNote(gapCents: number): string {
  if (gapCents === 0) return "";
  const amount = formatCents(Math.abs(gapCents));
  return gapCents > 0
    ? `Line 7 is the sum of the amounts certified on earlier applications, ${amount} less than was applied for, so line 8 bills that ${amount} again.`
    : `Line 7 is the sum of the amounts certified on earlier applications, ${amount} more than was applied for, so line 8 is ${amount} lower.`;
}

export function lineRatesNote(lineRates: readonly LineRate[]): string {
  const byRate = new Map<number, string[]>();
  for (const l of lineRates) {
    byRate.set(l.retainagePctBps, [...(byRate.get(l.retainagePctBps) ?? []), l.itemNumber]);
  }
  return [...byRate.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(
      ([rate, items]) =>
        `${items.length === 1 ? "item" : "items"} ${items.join(", ")} at ${pctText(rate)}`,
    )
    .join("; ");
}
