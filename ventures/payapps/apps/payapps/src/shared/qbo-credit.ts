// A balance closed short (a backcharge, a dispute, a write-off) as a QuickBooks Online credit memo
// against the pay application's invoice (pure). Without it the invoice keeps the short balance open
// in QuickBooks, so the A/R aging there disagrees with PayApps' cash report.
//
// The credit is exactly what QuickBooks still shows open on the invoice once every payment is
// there: the balance closed short, plus, when the GC certified less than was billed, the difference
// between line 8 (the invoice) and the certified amount. Anything else is a mismatch, and nothing
// is planned: the editor checks QuickBooks rather than PayApps guessing which figure is right.
import type { ShortCloseReason } from "./enums";
import { formatCents } from "./money";
import { certificateCounts } from "./payapp-math";
import { SHORT_REASON_LABELS } from "./payments";
import { QBO_DOC_NUMBER_MAX } from "./qbo-invoice";

export type QboCreditLineKind = "closed_short" | "certified_below_billed";

export interface QboCreditLinePlan {
  kind: QboCreditLineKind;
  description: string;
  amountCents: number;
}

export interface QboCreditPlan {
  lines: QboCreditLinePlan[];
  totalCents: number;
}

export interface QboCreditInput {
  appNumber: number;
  shortClosedCents: number;
  reason: ShortCloseReason;
  note: string | null;
  /** The invoice's total in QuickBooks (line 8 when it was sent). */
  invoiceTotalCents: number;
  certifiedAmountCents: number | null;
  /** What QuickBooks shows open on the invoice now. */
  openCents: number;
}

export class QboCreditPlanError extends Error {
  override name = "QboCreditPlanError";
}

/** "PA24-117-03" becomes "CR24-117-03": same length, so it always fits QuickBooks' 21 characters. */
export function qboCreditDocNumber(invoiceDocNumber: string): string {
  return invoiceDocNumber.startsWith("PA")
    ? `CR${invoiceDocNumber.slice(2)}`
    : `CR${invoiceDocNumber}`.slice(0, QBO_DOC_NUMBER_MAX);
}

export function planQboCredit(i: QboCreditInput): QboCreditPlan {
  if (!(i.shortClosedCents > 0)) {
    throw new QboCreditPlanError("This application has no balance closed short to credit.");
  }
  const gap = i.openCents - i.shortClosedCents;
  if (gap < 0) {
    throw new QboCreditPlanError(
      `QuickBooks shows ${formatCents(i.openCents)} open on the invoice, less than the ${formatCents(i.shortClosedCents)} closed short. A payment or credit may already be entered there; check the invoice, and if the credit is there, mark it as already in QuickBooks.`,
    );
  }
  const label = SHORT_REASON_LABELS[i.reason];
  const note = i.note?.trim();
  const lines: QboCreditLinePlan[] = [
    {
      kind: "closed_short",
      description: `${label}, pay application #${i.appNumber}${note ? `: ${note}` : ""}`,
      amountCents: i.shortClosedCents,
    },
  ];
  if (gap > 0) {
    const certifiedGap =
      i.certifiedAmountCents === null ? null : i.invoiceTotalCents - i.certifiedAmountCents;
    if (certifiedGap !== gap) {
      throw new QboCreditPlanError(
        `QuickBooks shows ${formatCents(i.openCents)} open on the invoice, more than the ${formatCents(i.shortClosedCents)} closed short. A payment received may not be in QuickBooks yet, or the invoice was changed there; nothing was sent.`,
      );
    }
    lines.push({
      kind: "certified_below_billed",
      description: `Certified by the GC at ${formatCents(i.certifiedAmountCents ?? 0)}, below the ${formatCents(i.invoiceTotalCents)} billed (pay application #${i.appNumber})`,
      amountCents: gap,
    });
  }
  return { lines, totalCents: i.openCents };
}

// ---------------------------------------------------------------------------------------------
// The GC's cut, credited on its own once a later application bills it again (no short close).
//
// When the GC certifies less than an application billed, the next application submitted after the
// certificate bills the cut again on its line 8 (`previousCertificateGapCents`, carried on that
// invoice's `certificate_gap` line). Unless the earlier application is closed short, its invoice in
// QuickBooks still shows the cut open as well, so QuickBooks' A/R counts it twice. This credit memo
// moves it: the earlier invoice is credited by the cut, the later one carries it.

/** "PA24-117-03" becomes "CC24-117-03" (the cut on application 3); "CR" stays the short close's. */
export function qboCertificateCreditDocNumber(invoiceDocNumber: string): string {
  return invoiceDocNumber.startsWith("PA")
    ? `CC${invoiceDocNumber.slice(2)}`
    : `CC${invoiceDocNumber}`.slice(0, QBO_DOC_NUMBER_MAX);
}

export interface RebillCandidate {
  id: string;
  number: number;
  /** ISO timestamp, null while a draft (as the bundle feeds `certificateCounts`). */
  submittedAt: string | null;
}

export interface CertifiedApp {
  number: number;
  certifiedCents: number | null;
  /** ISO timestamp the certificate was recorded. */
  certifiedAt: string | null;
}

/**
 * The application whose line 8 bills this one's cut again: the first later one whose line 7 counts
 * this certificate (`certificateCounts`). A draft counts every certificate, so a draft found here (no
 * `submittedAt`) means the cut will be billed when it is submitted, not that it has been. Null when no later application
 * counts it yet.
 */
export function rebillingApplication<T extends RebillCandidate>(
  app: CertifiedApp,
  later: readonly T[],
): T | null {
  if (app.certifiedCents === null) return null;
  const sorted = later.filter((l) => l.number > app.number).sort((a, b) => a.number - b.number);
  for (const l of sorted) {
    // The same test line 7 uses (payapp-math.ts), so this is the application that billed it.
    if (certificateCounts(app, l)) return l;
  }
  return null;
}

export interface QboCertificateCreditInput {
  appNumber: number;
  /** The invoice's total in QuickBooks (line 8 when it was sent). */
  invoiceTotalCents: number;
  certifiedAmountCents: number;
  /** What QuickBooks shows open on the invoice now (already checked against PayApps' payments). */
  openCents: number;
  /** The later application whose invoice bills the cut again. */
  rebilledOnAppNumber: number;
}

export function planQboCertificateCredit(i: QboCertificateCreditInput): QboCreditPlan {
  const cut = i.invoiceTotalCents - i.certifiedAmountCents;
  if (!(cut > 0)) {
    throw new QboCreditPlanError(
      "The GC certified this application at or above the amount billed: there is no cut to credit.",
    );
  }
  if (i.openCents < cut) {
    throw new QboCreditPlanError(
      `QuickBooks shows ${formatCents(i.openCents)} open on the invoice, less than the ${formatCents(cut)} the GC cut. The GC may have paid more than certified, or a credit is already entered there; check the invoice, and if the cut is credited there, mark it as already in QuickBooks.`,
    );
  }
  return {
    totalCents: cut,
    lines: [
      {
        kind: "certified_below_billed",
        description: `Certified by the GC at ${formatCents(i.certifiedAmountCents)}, below the ${formatCents(i.invoiceTotalCents)} billed on pay application #${i.appNumber}; billed again on pay application #${i.rebilledOnAppNumber}`,
        amountCents: cut,
      },
    ],
  };
}
