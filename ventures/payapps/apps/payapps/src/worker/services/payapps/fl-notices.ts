// Florida Notices to Owner served (Fla. Stat. §§ 713.06(2), 713.18), under the notice panel when the
// job's state is FL: the day the company first furnished work (saved with the job, so the 45-day
// serve-by and 40-day mail-by dates and the cash page's reminder follow from it), and each notice or
// copy recorded per person with how and when it went. When it counts as served comes from
// packages/lien-waivers (fl-service.ts): on mailing for registered, Global Express Guaranteed or
// certified mail within the 40 days, on mailing or shipping for a notice that came back refused,
// unclaimed or not forwardable (§ 713.18(3)), otherwise on delivery. Crew plan and up, like the notice.
// Not legal advice; see the package README.
import {
  FL_NOTICE_RECIPIENT_LABELS,
  FL_NOTICE_RECIPIENTS,
  FL_RETURN_REASON_LABELS,
  FL_RETURN_REASONS,
  FL_SERVICE_METHOD_LABELS,
  FL_SERVICE_METHODS,
  FL_TIER_LABELS,
  FL_TIERS,
  type FlNoticeRecipient,
  type FlReturnReason,
  type FlTier,
  flNoticeDates,
  flNoticeService,
  flReminderRecipients,
  flServiceText,
} from "@lien-waivers";
import type { FlNoticeSendBody } from "@shared/api/schemas";
import type { FlNoticeLogDto, FlNoticeSendDto } from "@shared/api/types";
import { and, asc, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { flNoticeSends, projects } from "../../db/schema";
import { badRequest, notFound } from "../../lib/errors";
import { assertLienWaivers } from "../billing";
import { flNoticeFileCounts, purgeFlNoticeFiles } from "./fl-notice-files";

type SendRow = typeof flNoticeSends.$inferSelect;

async function loadProject(ctx: AppContext, orgId: string, projectId: string) {
  const p = await ctx.db
    .select({
      flFirstFurnishedOn: projects.flFirstFurnishedOn,
      flTier: projects.flTier,
      isSample: projects.isSample,
    })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)))
    .get();
  if (!p) throw notFound("Project");
  return p;
}

/** The package's rule, with its RangeError turned into a 400. */
type Given = Pick<SendRow, "method" | "sentOn" | "deliveredOn" | "returnedAs">;

function service(firstFurnishedOn: string, r: Given) {
  try {
    return flNoticeService(firstFurnishedOn, {
      method: r.method,
      on: r.sentOn,
      deliveredOn: r.deliveredOn,
      returned: r.returnedAs,
    });
  } catch (e) {
    throw badRequest(e instanceof Error ? e.message : "Bad date");
  }
}

export function flSendDto(
  r: SendRow,
  firstFurnishedOn: string | null,
  fileCount = 0,
): FlNoticeSendDto {
  const s = firstFurnishedOn ? service(firstFurnishedOn, r) : null;
  return {
    id: r.id,
    recipient: r.recipient,
    recipientNameAddress: r.recipientNameAddress,
    method: r.method,
    sentOn: r.sentOn,
    deliveredOn: r.deliveredOn,
    returnedAs: r.returnedAs ?? null,
    tracking: r.tracking,
    servedOn: s?.servedOn ?? null,
    basis: s?.basis ?? null,
    onTime: s?.onTime ?? null,
    timing: s ? flServiceText(s) : null,
    fileCount,
  };
}

/**
 * The recipients the reminder waits on with no notice recorded: the owner, and the contractor's
 * copy when the job's tier is a subcontractor or below (§ 713.06(2)(a)).
 */
export function flMissingRecipients(
  sends: readonly { recipient: FlNoticeRecipient }[],
  tier: FlTier | null = null,
) {
  const have = new Set(sends.map((s) => s.recipient));
  return flReminderRecipients(tier).filter((r) => !have.has(r));
}

export async function flNoticeLog(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  recipientPrefill: FlNoticeLogDto["recipientPrefill"],
): Promise<FlNoticeLogDto> {
  const [p, rows, counts] = await Promise.all([
    loadProject(ctx, orgId, projectId),
    ctx.db
      .select()
      .from(flNoticeSends)
      .where(and(eq(flNoticeSends.orgId, orgId), eq(flNoticeSends.projectId, projectId)))
      .orderBy(asc(flNoticeSends.sentOn), asc(flNoticeSends.createdAt))
      .all(),
    flNoticeFileCounts(ctx, orgId, projectId),
  ]);
  const first = p.flFirstFurnishedOn;
  const dates = first ? flNoticeDates(first) : null;
  return {
    firstFurnishedOn: first,
    serveBy: dates?.serveBy ?? null,
    mailBy: dates?.mailBy ?? null,
    sends: rows.map((r) => flSendDto(r, first, counts.get(r.id) ?? 0)),
    missing: flMissingRecipients(rows, p.flTier ?? null),
    tier: p.flTier ?? null,
    tiers: FL_TIERS.map((id) => ({ id, label: FL_TIER_LABELS[id] })),
    methods: FL_SERVICE_METHODS.map((id) => ({ id, label: FL_SERVICE_METHOD_LABELS[id] })),
    returnReasons: FL_RETURN_REASONS.map((id) => ({ id, label: FL_RETURN_REASON_LABELS[id] })),
    recipients: FL_NOTICE_RECIPIENTS.map((id) => ({ id, label: FL_NOTICE_RECIPIENT_LABELS[id] })),
    recipientPrefill,
  };
}

/** Set or clear the day the company first furnished work (the § 713.06(2)(a) start). */
export async function setFlFirstFurnished(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  firstFurnishedOn: string | null,
) {
  await assertLienWaivers(ctx, orgId);
  const p = await loadProject(ctx, orgId, projectId);
  if (firstFurnishedOn) {
    try {
      flNoticeDates(firstFurnishedOn);
    } catch {
      throw badRequest(`Not a date: ${firstFurnishedOn}`);
    }
  }
  await ctx.db
    .update(projects)
    .set({ flFirstFurnishedOn: firstFurnishedOn })
    .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)));
  return {
    firstFurnishedOn,
    changed: (p.flFirstFurnishedOn ?? null) !== firstFurnishedOn,
    isSample: p.isSample,
  };
}

/** Set or clear who the company contracted with on the job (decides the contractor's copy). */
export async function setFlTier(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  tier: FlTier | null,
) {
  await assertLienWaivers(ctx, orgId);
  const p = await loadProject(ctx, orgId, projectId);
  await ctx.db
    .update(projects)
    .set({ flTier: tier })
    .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)));
  return { tier, changed: (p.flTier ?? null) !== tier, isSample: p.isSample };
}

/** A placeholder first day for checking a record's own dates when the job has none yet. */
const checkDates = (r: Given, first: string | null) => service(first ?? r.sentOn, r);

/** Record a Florida Notice to Owner, or a copy, as served on one person. */
export async function recordFlNoticeSend(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  userId: string,
  input: FlNoticeSendBody,
): Promise<{ send: FlNoticeSendDto; isSample: boolean }> {
  await assertLienWaivers(ctx, orgId);
  const p = await loadProject(ctx, orgId, projectId);
  const row: SendRow = {
    id: crypto.randomUUID(),
    orgId,
    projectId,
    recipient: input.recipient,
    recipientNameAddress: input.recipientNameAddress,
    method: input.method,
    sentOn: input.sentOn,
    deliveredOn: input.deliveredOn || null,
    returnedAs: input.returnedAs || null,
    tracking: input.tracking?.trim() || null,
    createdBy: userId,
    createdAt: ctx.now(),
  };
  checkDates(row, p.flFirstFurnishedOn);
  await ctx.db.insert(flNoticeSends).values(row);
  return { send: flSendDto(row, p.flFirstFurnishedOn), isSample: p.isSample };
}

async function loadSend(ctx: AppContext, orgId: string, projectId: string, sendId: string) {
  const r = await ctx.db
    .select()
    .from(flNoticeSends)
    .where(
      and(
        eq(flNoticeSends.id, sendId),
        eq(flNoticeSends.orgId, orgId),
        eq(flNoticeSends.projectId, projectId),
      ),
    )
    .get();
  if (!r) throw notFound("Notice");
  return r;
}

/**
 * Enter or clear the delivery date once the evidence of delivery is back, or how the notice came back
 * undelivered (§ 713.18(3)). A key left undefined keeps the saved value; the two never stand together
 * (the package refuses it, a 400).
 */
export async function setFlNoticeDelivered(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  sendId: string,
  patch: { deliveredOn?: string | null; returnedAs?: FlReturnReason | null },
): Promise<{
  send: FlNoticeSendDto;
  isSample: boolean;
  deliveredChanged: boolean;
  returnedChanged: boolean;
}> {
  await assertLienWaivers(ctx, orgId);
  const [p, r] = await Promise.all([
    loadProject(ctx, orgId, projectId),
    loadSend(ctx, orgId, projectId, sendId),
  ]);
  const deliveredOn = patch.deliveredOn === undefined ? r.deliveredOn : patch.deliveredOn || null;
  const returnedAs = patch.returnedAs === undefined ? r.returnedAs : patch.returnedAs || null;
  const next: SendRow = { ...r, deliveredOn, returnedAs };
  const files = (await flNoticeFileCounts(ctx, orgId, projectId)).get(sendId) ?? 0;
  checkDates(next, p.flFirstFurnishedOn);
  await ctx.db
    .update(flNoticeSends)
    .set({ deliveredOn, returnedAs })
    .where(and(eq(flNoticeSends.id, sendId), eq(flNoticeSends.orgId, orgId)));
  return {
    send: flSendDto(next, p.flFirstFurnishedOn, files),
    isSample: p.isSample,
    deliveredChanged: (r.deliveredOn ?? null) !== deliveredOn,
    returnedChanged: (r.returnedAs ?? null) !== returnedAs,
  };
}

export async function deleteFlNoticeSend(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  sendId: string,
) {
  await assertLienWaivers(ctx, orgId);
  const [p, r] = await Promise.all([
    loadProject(ctx, orgId, projectId),
    loadSend(ctx, orgId, projectId, sendId),
  ]);
  // The objects first: the rows cascade with the record, the objects would not.
  await purgeFlNoticeFiles(ctx, orgId, sendId);
  await ctx.db
    .delete(flNoticeSends)
    .where(and(eq(flNoticeSends.id, sendId), eq(flNoticeSends.orgId, orgId)));
  return { send: r, isSample: p.isSample };
}
