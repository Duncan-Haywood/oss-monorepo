// Texas notices of claim sent (Tex. Prop. Code §§ 53.056, 53.057), under the notice panel when the
// job's state is TX: whether the job is a residential construction project (saved with the job; it
// turns on the per-month reminder), the months the job's pay apps leave unpaid with each month's
// notice date (src/shared/tx-notices.ts), and each notice recorded per recipient with how it went
// (§ 53.003(b)) and the mail or tracking number, with its receipts and proof of receipt kept as files
// (./tx-notice-files.ts). Crew plan and up, like the notice. Not legal advice.
import {
  TX_DELIVERY_METHOD_LABELS,
  TX_DELIVERY_METHODS,
  TX_NOTICE_RECIPIENT_LABELS,
  TX_NOTICE_RECIPIENTS,
  txSendTiming,
} from "@lien-waivers";
import type {
  TxAffidavitFilingBody,
  TxNoticeSendBody,
  TxRetainageDatesBody,
} from "@shared/api/schemas";
import type {
  TxNoticeLogDto,
  TxNoticeSendDto,
  TxRetainageDto,
  TxWorkAffidavitDto,
} from "@shared/api/types";
import { expectedCents, paymentPosition } from "@shared/payments";
import {
  type TxRetainageDates,
  txRetainageDeadlines,
  txUnpaidMonths,
  txWorkAffidavit,
} from "@shared/tx-notices";
import { and, asc, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { projects, txNoticeSends } from "../../db/schema";
import { badRequest, notFound } from "../../lib/errors";
import { assertLienWaivers } from "../billing";
import { loadBundle, paymentsOf } from "./bundle";
import { purgeTxNoticeFiles, txNoticeFileCounts } from "./tx-notice-files";

type SendRow = typeof txNoticeSends.$inferSelect;
type ProjectKind = "commercial" | "residential";

async function loadProject(ctx: AppContext, orgId: string, projectId: string) {
  const p = await ctx.db
    .select({
      txProjectKind: projects.txProjectKind,
      txContractEndedOn: projects.txContractEndedOn,
      txOriginalEndedOn: projects.txOriginalEndedOn,
      txOriginalEndedHow: projects.txOriginalEndedHow,
      txAffidavitFiledOn: projects.txAffidavitFiledOn,
      txAffidavitRecording: projects.txAffidavitRecording,
      txLienAffidavitFiledOn: projects.txLienAffidavitFiledOn,
      txLienAffidavitRecording: projects.txLienAffidavitRecording,
      lastFurnishedOn: projects.lastFurnishedOn,
      isSample: projects.isSample,
    })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)))
    .get();
  if (!p) throw notFound("Project");
  return p;
}

/** The two affidavits' filing days, which date the "affidavit-copy" and "lien-affidavit-copy" records. */
export interface TxFilings {
  affidavitFiledOn: string | null;
  lienAffidavitFiledOn: string | null;
}
const NO_FILINGS: TxFilings = { affidavitFiledOn: null, lienAffidavitFiledOn: null };
const filingsOf = (p: {
  txAffidavitFiledOn: string | null;
  txLienAffidavitFiledOn: string | null;
}): TxFilings => ({
  affidavitFiledOn: p.txAffidavitFiledOn,
  lienAffidavitFiledOn: p.txLienAffidavitFiledOn,
});

function timing(r: SendRow, residential: boolean, filings: TxFilings) {
  try {
    return txSendTiming({
      kind: r.kind,
      workMonth: r.workMonth,
      residential,
      method: r.method,
      sentOn: r.sentOn,
      ...filings,
    });
  } catch (e) {
    throw badRequest(e instanceof Error ? e.message : "Bad date");
  }
}

export function txSendDto(
  r: SendRow,
  kind: ProjectKind | null,
  filings: TxFilings = NO_FILINGS,
  fileCount = 0,
): TxNoticeSendDto {
  const t = timing(r, kind === "residential", filings);
  return {
    id: r.id,
    kind: r.kind,
    workMonth: r.workMonth,
    recipient: r.recipient,
    recipientNameAddress: r.recipientNameAddress,
    method: r.method,
    sentOn: r.sentOn,
    tracking: r.tracking,
    amountCents: r.amountCents,
    dueOn: t.due?.due ?? null,
    onTime: t.onTime,
    timing: t.text,
    fileCount,
  };
}

/**
 * Each pay app's balance, read the way the cash report reads it (src/shared/cash-report.ts), and the
 * retainage held: line 5 of the latest sent application, as the cash report counts it.
 */
export async function txAppBalances(ctx: AppContext, orgId: string, projectId: string) {
  const b = await loadBundle(ctx, orgId, projectId);
  const computed = new Map(b.computed.map((c) => [c.periodId, c]));
  let retainageHeldCents = 0;
  // The contract sum to date on the latest sent pay app (G702 line 3): the Florida claim of lien's
  // "total value" (fl-claim-of-lien.ts).
  let contractSumToDateCents = 0;
  let latest = 0;
  for (const a of b.payApps) {
    const c = computed.get(a.id);
    if (c && a.status !== "draft" && a.number > latest) {
      latest = a.number;
      retainageHeldCents = c.summary.totalRetainageCents;
      contractSumToDateCents = c.summary.contractSumToDateCents;
    }
  }
  const balances = b.payApps.flatMap((a) => {
    const c = computed.get(a.id);
    if (!c) return [];
    const pos = paymentPosition(
      a.status,
      expectedCents(a.certifiedAmountCents, c.summary.currentPaymentDueCents),
      paymentsOf(b, a.id).map((p) => ({ amountCents: p.amountCents, receivedOn: p.receivedOn })),
      a.status === "paid" ? a.shortClosedCents : null,
    );
    return [
      {
        number: a.number,
        sent: a.status !== "draft",
        periodFrom: a.periodFrom,
        periodTo: a.periodTo,
        remainingCents: pos.remainingCents,
      },
    ];
  });
  const outstandingCents = balances.reduce(
    (s, a) => s + (a.sent && a.remainingCents > 0 ? a.remainingCents : 0),
    0,
  );
  return { balances, retainageHeldCents, contractSumToDateCents, outstandingCents };
}

const retainageDatesOf = (p: {
  txContractEndedOn: string | null;
  txOriginalEndedOn: string | null;
  txOriginalEndedHow: TxRetainageDates["originalEndedHow"];
  txAffidavitFiledOn: string | null;
}): TxRetainageDates => ({
  contractEndedOn: p.txContractEndedOn,
  originalEndedOn: p.txOriginalEndedOn,
  originalEndedHow: p.txOriginalEndedHow,
  affidavitFiledOn: p.txAffidavitFiledOn,
});

export async function txNoticeLog(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  recipientPrefill: TxNoticeLogDto["recipientPrefill"],
): Promise<TxNoticeLogDto> {
  const [p, rows, counts] = await Promise.all([
    loadProject(ctx, orgId, projectId),
    ctx.db
      .select()
      .from(txNoticeSends)
      .where(and(eq(txNoticeSends.orgId, orgId), eq(txNoticeSends.projectId, projectId)))
      .orderBy(asc(txNoticeSends.sentOn), asc(txNoticeSends.createdAt))
      .all(),
    txNoticeFileCounts(ctx, orgId, projectId),
  ]);
  const kind = p.txProjectKind ?? null;
  const { balances, retainageHeldCents, outstandingCents } = await txAppBalances(
    ctx,
    orgId,
    projectId,
  );
  const unpaidMonths = kind ? txUnpaidMonths(balances, rows, kind === "residential") : [];
  const dates = retainageDatesOf(p);
  const deadlines = txRetainageDeadlines(dates, rows);
  const f = deadlines.filed;
  const retainage: TxRetainageDto = {
    contractEndedOn: dates.contractEndedOn,
    originalEndedOn: dates.originalEndedOn,
    originalEndedHow: dates.originalEndedHow,
    retainageHeldCents,
    notice: deadlines.notice
      ? {
          statutory: deadlines.notice.statutory,
          due: deadlines.notice.due,
          holidays: deadlines.notice.holidays,
          basis: deadlines.notice.basis,
          missing: deadlines.notice.missing,
        }
      : null,
    affidavit: deadlines.affidavit
      ? {
          statutory: deadlines.affidavit.statutory,
          due: deadlines.affidavit.due,
          holidays: deadlines.affidavit.holidays,
        }
      : null,
    filing: f
      ? {
          filedOn: f.filedOn,
          recording: p.txAffidavitRecording,
          late: f.late,
          copyDue: f.copy.due,
          copyHolidays: f.copy.holidays,
          copyMissing: f.copy.missing,
          suitDue: f.suit?.due ?? null,
        }
      : null,
  };
  const work = txWorkAffidavit(
    { lastFurnishedOn: p.lastFurnishedOn, filedOn: p.txLienAffidavitFiledOn },
    kind === "residential",
    rows,
  );
  const wf = work.filed;
  const workAffidavit: TxWorkAffidavitDto = {
    lastFurnishedOn: p.lastFurnishedOn,
    outstandingCents,
    affidavit: work.affidavit
      ? {
          statutory: work.affidavit.statutory,
          due: work.affidavit.due,
          holidays: work.affidavit.holidays,
        }
      : null,
    filing: wf
      ? {
          filedOn: wf.filedOn,
          recording: p.txLienAffidavitRecording,
          late: wf.late,
          copyDue: wf.copy.due,
          copyHolidays: wf.copy.holidays,
          copyMissing: wf.copy.missing,
          suitDue: wf.suit?.due ?? null,
        }
      : null,
  };
  const filings = filingsOf(p);
  return {
    projectKind: kind,
    sends: rows.map((r) => txSendDto(r, kind, filings, counts.get(r.id) ?? 0)),
    unpaidMonths,
    methods: TX_DELIVERY_METHODS.map((id) => ({ id, label: TX_DELIVERY_METHOD_LABELS[id] })),
    recipients: TX_NOTICE_RECIPIENTS.map((id) => ({ id, label: TX_NOTICE_RECIPIENT_LABELS[id] })),
    recipientPrefill,
    retainage,
    workAffidavit,
  };
}

/** Residential or not (§ 53.001(10)); null stops tracking the job's Texas notices. */
export async function setTxProjectKind(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  projectKind: ProjectKind | null,
) {
  await assertLienWaivers(ctx, orgId);
  const p = await loadProject(ctx, orgId, projectId);
  await ctx.db
    .update(projects)
    .set({ txProjectKind: projectKind })
    .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)));
  return { projectKind, changed: (p.txProjectKind ?? null) !== projectKind, isSample: p.isSample };
}

/**
 * When this company's contract and the original contract ended (§§ 53.057(a-1), 53.052(d)). A date
 * after today is refused: these record what happened, and a planned date would start the clock early.
 */
export async function setTxRetainageDates(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  input: TxRetainageDatesBody,
) {
  await assertLienWaivers(ctx, orgId);
  const p = await loadProject(ctx, orgId, projectId);
  const today = ctx.now().toISOString().slice(0, 10);
  for (const d of [input.contractEndedOn, input.originalEndedOn]) {
    if (d && d > today) throw badRequest("Enter a date that has passed, not a planned one");
  }
  const next = {
    txContractEndedOn: input.contractEndedOn,
    txOriginalEndedOn: input.originalEndedOn,
    txOriginalEndedHow: input.originalEndedOn ? input.originalEndedHow : null,
  };
  await ctx.db
    .update(projects)
    .set(next)
    .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)));
  const changed =
    p.txContractEndedOn !== next.txContractEndedOn ||
    p.txOriginalEndedOn !== next.txOriginalEndedOn ||
    p.txOriginalEndedHow !== next.txOriginalEndedHow;
  return { ...next, changed, isSample: p.isSample };
}

/**
 * The day the retainage lien affidavit was filed with the county clerk (§ 53.052(d)) and its
 * instrument number; null clears both. A future day is refused, like the contract end dates.
 */
export async function setTxAffidavitFiling(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  input: TxAffidavitFilingBody,
) {
  await assertLienWaivers(ctx, orgId);
  const p = await loadProject(ctx, orgId, projectId);
  const today = ctx.now().toISOString().slice(0, 10);
  if (input.filedOn && input.filedOn > today) {
    throw badRequest("Enter the day it was filed, not a planned one");
  }
  const next = {
    txAffidavitFiledOn: input.filedOn,
    txAffidavitRecording: input.filedOn ? input.recording?.trim() || null : null,
  };
  await ctx.db
    .update(projects)
    .set(next)
    .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)));
  const changed =
    p.txAffidavitFiledOn !== next.txAffidavitFiledOn ||
    p.txAffidavitRecording !== next.txAffidavitRecording;
  return { ...next, changed, isSample: p.isSample };
}

/**
 * The day the lien affidavit for unpaid labor or materials was filed with the county clerk
 * (§ 53.052(b)-(c)) and its instrument number; null clears both. A future day is refused.
 */
export async function setTxLienAffidavitFiling(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  input: TxAffidavitFilingBody,
) {
  await assertLienWaivers(ctx, orgId);
  const p = await loadProject(ctx, orgId, projectId);
  const today = ctx.now().toISOString().slice(0, 10);
  if (input.filedOn && input.filedOn > today) {
    throw badRequest("Enter the day it was filed, not a planned one");
  }
  const next = {
    txLienAffidavitFiledOn: input.filedOn,
    txLienAffidavitRecording: input.filedOn ? input.recording?.trim() || null : null,
  };
  await ctx.db
    .update(projects)
    .set(next)
    .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)));
  const changed =
    p.txLienAffidavitFiledOn !== next.txLienAffidavitFiledOn ||
    p.txLienAffidavitRecording !== next.txLienAffidavitRecording;
  return { ...next, changed, isSample: p.isSample };
}

/** Record a Texas notice of claim as sent to one recipient. */
export async function recordTxNoticeSend(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  userId: string,
  input: TxNoticeSendBody,
): Promise<{ send: TxNoticeSendDto; isSample: boolean }> {
  await assertLienWaivers(ctx, orgId);
  const p = await loadProject(ctx, orgId, projectId);
  const row: SendRow = {
    id: crypto.randomUUID(),
    orgId,
    projectId,
    kind: input.kind,
    workMonth: input.kind === "labor-materials" ? (input.workMonth ?? null) : null,
    recipient: input.recipient,
    recipientNameAddress: input.recipientNameAddress,
    method: input.method,
    sentOn: input.sentOn,
    tracking: input.tracking?.trim() || null,
    amountCents: input.amountCents ?? null,
    createdBy: userId,
    createdAt: ctx.now(),
  };
  const send = txSendDto(row, p.txProjectKind ?? null, filingsOf(p));
  await ctx.db.insert(txNoticeSends).values(row);
  return { send, isSample: p.isSample };
}

export async function deleteTxNoticeSend(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  sendId: string,
) {
  await assertLienWaivers(ctx, orgId);
  const p = await loadProject(ctx, orgId, projectId);
  const r = await ctx.db
    .select()
    .from(txNoticeSends)
    .where(
      and(
        eq(txNoticeSends.id, sendId),
        eq(txNoticeSends.orgId, orgId),
        eq(txNoticeSends.projectId, projectId),
      ),
    )
    .get();
  if (!r) throw notFound("Notice");
  // The objects first: the rows cascade with the record, the objects would not.
  await purgeTxNoticeFiles(ctx, orgId, sendId);
  await ctx.db
    .delete(txNoticeSends)
    .where(and(eq(txNoticeSends.id, sendId), eq(txNoticeSends.orgId, orgId)));
  return { send: r, isSample: p.isSample };
}
