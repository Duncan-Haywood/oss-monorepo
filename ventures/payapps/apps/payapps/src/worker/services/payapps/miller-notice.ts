// The Miller Act 90-day notice drafted from a federal job (Crew plan and up, with lien waivers and
// the other notices). A company that contracted with one of the prime's subcontractors gives the
// prime written notice within 90 days of its last day before it may sue on the payment bond
// (40 U.S.C. § 3133(b)(2)); the job page already counts that date (src/shared/public-jobs.ts).
// This fills the notice from what the job holds: the company, the job, the GC on the job as the
// party the work was furnished to (on a second-tier job that is the prime's sub, who bills the
// prime), the saved last day, and the unpaid amount from the cash report (billed and not paid,
// plus retainage held). The prime's name and address are the user's to type: PayApps knows the
// party it bills, not the contractor above it. Wording and checks come from packages/lien-waivers
// (src/us-miller.ts). Printing saves nothing; each notice sent is recorded on its own, with how it
// went and the delivery date from the receipt (miller_notice_sends, src/shared/miller-log.ts), and
// one delivered on time moves the job's next Miller Act date on to the suit's. Not legal advice.
import { millerActNotice, renderNotice } from "@lien-waivers";
import type { MillerNoticeSendBody } from "@shared/api/schemas";
import type { MillerNoticeDto, MillerNoticeSendDto, NoticeFormDto } from "@shared/api/types";
import { isCalendarDate } from "@shared/calendar-date";
import { projectCash } from "@shared/cash-report";
import { nameAndAddress } from "@shared/company-contact";
import {
  checkMillerRecord,
  MILLER_SERVICE_METHOD_LABELS,
  MILLER_SERVICE_METHODS,
  millerNoticeGivenOn,
  millerNoticeTiming,
} from "@shared/miller-log";
import { formatCents } from "@shared/money";
import { jobAddress } from "@shared/property-place";
import { millerDates } from "@shared/public-jobs";
import { and, asc, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { millerNoticeSends, projects } from "../../db/schema";
import { badRequest, notFound } from "../../lib/errors";
import { assertLienWaivers, orgPlan } from "../billing";
import { loadBundle } from "./bundle";
import { isoDay, toCashInput } from "./cash";
import { millerNoticeFileCounts, purgeMillerNoticeFiles } from "./miller-notice-files";
import { fieldErrors, orgContact } from "./waivers";

function noticeDto(): NoticeFormDto {
  const n = millerActNotice();
  return {
    id: n.id,
    title: n.title,
    citation: n.citation.text,
    officialUrl: n.citation.officialUrl,
    sendTo: n.sendTo,
    fields: n.fields.map((f) => ({ ...f })),
    notes: [...n.notes],
  };
}

function applies(publicOwner: string | null, tier: string | null): MillerNoticeDto["applies"] {
  if (publicOwner !== "federal") return "not-federal";
  if (tier === "second") return "needed";
  if (tier === "first") return "not-needed";
  if (tier === "remote") return "not-covered";
  return "unsure";
}

export async function millerNoticeOverview(
  ctx: AppContext,
  orgId: string,
  projectId: string,
): Promise<MillerNoticeDto> {
  const [b, { plan }, contact] = await Promise.all([
    loadBundle(ctx, orgId, projectId),
    orgPlan(ctx, orgId),
    orgContact(ctx, orgId),
  ]);
  // "Your company: name and address", the company's saved address on the line under its name.
  const claimant = nameAndAddress(contact);
  const p = b.project;
  const cash = projectCash(toCashInput(b), isoDay(ctx.now()));
  const unpaid = cash.outstandingCents + cash.retainageHeldCents;
  const prefill: Record<string, string> = {
    noticeDate: isoDay(ctx.now()),
    project: [p.name, jobAddress(p)].filter(Boolean).join("\n"),
    claimant,
    furnishedTo: [p.gcName, p.gcAddress].filter(Boolean).join("\n"),
  };
  if (unpaid > 0) prefill.amountClaimed = formatCents(unpaid);
  if (p.lastFurnishedOn) prefill.lastDay = p.lastFurnishedOn;
  // A stored date from before the API checked calendar days (2026-11-27) gets no dates, not a 500.
  const dates = isCalendarDate(p.lastFurnishedOn)
    ? millerDates(p.lastFurnishedOn, p.millerTier ?? null)
    : null;
  const [sends, counts] = await Promise.all([
    loadSends(ctx, orgId, projectId),
    millerNoticeFileCounts(ctx, orgId, projectId),
  ]);
  const dueOn = dates?.noticeDueOn ?? null;
  return {
    enabled: plan.lienWaivers,
    applies: applies(p.publicOwner ?? null, p.millerTier ?? null),
    notice: noticeDto(),
    prefill,
    outstandingCents: cash.outstandingCents,
    retainageHeldCents: cash.retainageHeldCents,
    lastFurnishedOn: p.lastFurnishedOn ?? null,
    noticeDueOn: dueOn,
    sends: sends.map((r) => sendDto(r, dueOn, counts.get(r.id) ?? 0)),
    methods: MILLER_SERVICE_METHODS.map((id) => ({ id, label: MILLER_SERVICE_METHOD_LABELS[id] })),
    givenOn: millerNoticeGivenOn(sends, dueOn),
  };
}

/** The filled notice, checked by the package; throws with every field problem at once. */
export async function renderMillerNotice(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  input: { fields: Record<string, string> },
) {
  await assertLienWaivers(ctx, orgId);
  const b = await loadBundle(ctx, orgId, projectId);
  if (b.project.publicOwner !== "federal") {
    throw badRequest(
      "Mark the job as owned by the federal government first (the lien deadline panel)",
    );
  }
  const r = renderNotice(millerActNotice(), input.fields);
  if (!r.ok) throw fieldErrors(r.errors);
  return { document: r.document, sample: b.project.isSample };
}

// ---------------------------------------------------------------------------------------------
// The notices sent (Crew and up to record, like printing; editors only, checked by the route).

type SendRow = typeof millerNoticeSends.$inferSelect;

function loadSends(ctx: AppContext, orgId: string, projectId: string) {
  return ctx.db
    .select()
    .from(millerNoticeSends)
    .where(and(eq(millerNoticeSends.orgId, orgId), eq(millerNoticeSends.projectId, projectId)))
    .orderBy(asc(millerNoticeSends.sentOn), asc(millerNoticeSends.createdAt))
    .all();
}

export function sendDto(
  r: SendRow,
  noticeDueOn: string | null,
  fileCount = 0,
): MillerNoticeSendDto {
  const t = millerNoticeTiming(r, noticeDueOn);
  return {
    id: r.id,
    recipientNameAddress: r.recipientNameAddress,
    method: r.method,
    sentOn: r.sentOn,
    deliveredOn: r.deliveredOn,
    tracking: r.tracking,
    amountClaimedCents: r.amountClaimedCents,
    givenOn: t.givenOn,
    onTime: t.onTime,
    timing: t.text,
    fileCount,
  };
}

/** The job, which must be federal, and its notice due date (null without a last day or tier first). */
async function federalJob(ctx: AppContext, orgId: string, projectId: string) {
  const p = await ctx.db
    .select({
      publicOwner: projects.publicOwner,
      millerTier: projects.millerTier,
      lastFurnishedOn: projects.lastFurnishedOn,
      isSample: projects.isSample,
    })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)))
    .get();
  if (!p) throw notFound("Project");
  if (p.publicOwner !== "federal") {
    throw badRequest(
      "Mark the job as owned by the federal government first (the lien deadline panel)",
    );
  }
  const dueOn = isCalendarDate(p.lastFurnishedOn)
    ? millerDates(p.lastFurnishedOn, p.millerTier ?? null).noticeDueOn
    : null;
  return { isSample: p.isSample, dueOn };
}

function check(r: Pick<SendRow, "method" | "sentOn" | "deliveredOn">) {
  try {
    checkMillerRecord(r);
  } catch (e) {
    throw badRequest(e instanceof Error ? e.message : "Bad date");
  }
}

/** Record a 90-day notice as sent to the prime. */
export async function recordMillerNoticeSend(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  userId: string,
  input: MillerNoticeSendBody,
): Promise<{ send: MillerNoticeSendDto; isSample: boolean }> {
  await assertLienWaivers(ctx, orgId);
  const job = await federalJob(ctx, orgId, projectId);
  const row: SendRow = {
    id: crypto.randomUUID(),
    orgId,
    projectId,
    recipientNameAddress: input.recipientNameAddress,
    method: input.method,
    sentOn: input.sentOn,
    deliveredOn: input.deliveredOn || null,
    tracking: input.tracking?.trim() || null,
    amountClaimedCents: input.amountClaimedCents ?? null,
    createdBy: userId,
    createdAt: ctx.now(),
  };
  check(row);
  await ctx.db.insert(millerNoticeSends).values(row);
  return { send: sendDto(row, job.dueOn), isSample: job.isSample };
}

async function loadSend(ctx: AppContext, orgId: string, projectId: string, sendId: string) {
  const r = await ctx.db
    .select()
    .from(millerNoticeSends)
    .where(
      and(
        eq(millerNoticeSends.id, sendId),
        eq(millerNoticeSends.orgId, orgId),
        eq(millerNoticeSends.projectId, projectId),
      ),
    )
    .get();
  if (!r) throw notFound("Notice");
  return r;
}

/** Enter or clear the delivery date once the return receipt or carrier record is back. */
export async function setMillerNoticeDelivered(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  sendId: string,
  deliveredOn: string | null,
): Promise<{ send: MillerNoticeSendDto; isSample: boolean; changed: boolean }> {
  await assertLienWaivers(ctx, orgId);
  const [job, r] = await Promise.all([
    federalJob(ctx, orgId, projectId),
    loadSend(ctx, orgId, projectId, sendId),
  ]);
  const next: SendRow = { ...r, deliveredOn };
  check(next);
  await ctx.db
    .update(millerNoticeSends)
    .set({ deliveredOn })
    .where(and(eq(millerNoticeSends.id, sendId), eq(millerNoticeSends.orgId, orgId)));
  const counts = await millerNoticeFileCounts(ctx, orgId, projectId);
  return {
    send: sendDto(next, job.dueOn, counts.get(sendId) ?? 0),
    isSample: job.isSample,
    changed: (r.deliveredOn ?? null) !== deliveredOn,
  };
}

/**
 * Delete a record and the files kept with it (the job may since have been unmarked federal, so only
 * the job must exist).
 */
export async function deleteMillerNoticeSend(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  sendId: string,
) {
  await assertLienWaivers(ctx, orgId);
  const r = await loadSend(ctx, orgId, projectId, sendId);
  const p = await ctx.db
    .select({ isSample: projects.isSample })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)))
    .get();
  // The objects first: the rows cascade with the record, the objects would not.
  await purgeMillerNoticeFiles(ctx, orgId, sendId);
  await ctx.db
    .delete(millerNoticeSends)
    .where(and(eq(millerNoticeSends.id, sendId), eq(millerNoticeSends.orgId, orgId)));
  return { send: r, isSample: p?.isSample ?? false };
}
