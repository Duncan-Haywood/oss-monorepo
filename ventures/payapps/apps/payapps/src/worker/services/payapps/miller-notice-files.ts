// Files kept with a Miller Act 90-day notice recorded as sent (miller_notice_sends): the mailing
// receipt, the return receipt or carrier's delivery record, and the process server's proof.
// 40 U.S.C. § 3133(b)(2)(A) asks for a means that gives written, third-party verification of
// delivery, and that record is what a surety asks for first. The same rules, bucket and storage
// limit as the California notice files (./notice-files.ts); rows in miller_notice_files, keys under
// orgs/{orgId}/projects/{projectId}/miller-notices/{sendId}/, so deleting the job clears them. Crew
// and up to add or remove, like the log itself; any member lists and downloads.
//
// Safety, as for the other files: the stored Content-Type comes from the extension allow-list, never
// the browser; downloads are served as attachments with nosniff (routes/org/projects.ts); every
// lookup filters by org, job and notice record.
import {
  ATTACHMENT_TYPES,
  type AttachmentCategory,
  attachmentProblem,
  cleanFileName,
  extensionOf,
  MAX_ATTACHMENTS_PER_NOTICE,
} from "@shared/attachments";
import { and, desc, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { millerNoticeFiles, millerNoticeSends } from "../../db/schema";
import { badRequest, notFound } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { storageLimitBytes } from "../../ports/file-store";
import { assertLienWaivers, orgPlan } from "../billing";
import { type AttachmentDto, type AttachmentListDto, bucket, dto, usedBytes } from "./attachments";

export const millerNoticePrefix = (orgId: string, projectId: string, sendId: string) =>
  `orgs/${orgId}/projects/${projectId}/miller-notices/${sendId}/`;

async function assertSend(ctx: AppContext, orgId: string, projectId: string, sendId: string) {
  const row = await ctx.db
    .select({ id: millerNoticeSends.id, sentOn: millerNoticeSends.sentOn })
    .from(millerNoticeSends)
    .where(
      and(
        eq(millerNoticeSends.id, sendId),
        eq(millerNoticeSends.orgId, orgId),
        eq(millerNoticeSends.projectId, projectId),
      ),
    )
    .get();
  if (!row) throw notFound("Notice");
  return row;
}

const rowsOf = (ctx: AppContext, orgId: string, sendId: string) =>
  ctx.db
    .select()
    .from(millerNoticeFiles)
    .where(and(eq(millerNoticeFiles.orgId, orgId), eq(millerNoticeFiles.sendId, sendId)))
    .orderBy(desc(millerNoticeFiles.createdAt));

export async function listMillerNoticeFiles(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  sendId: string,
): Promise<AttachmentListDto> {
  await assertSend(ctx, orgId, projectId, sendId);
  const [rows, used, { plan }] = await Promise.all([
    rowsOf(ctx, orgId, sendId),
    usedBytes(ctx, orgId),
    orgPlan(ctx, orgId),
  ]);
  return {
    items: rows.map(dto),
    storage: { usedBytes: used, limitBytes: storageLimitBytes(ctx.env, plan) },
    enabled: Boolean(ctx.env.FILES),
  };
}

/** How many files each of the job's notice records holds, for the log's "Files (2)" links. */
export async function millerNoticeFileCounts(
  ctx: AppContext,
  orgId: string,
  projectId: string,
): Promise<Map<string, number>> {
  const rows = await ctx.db
    .select({ sendId: millerNoticeFiles.sendId })
    .from(millerNoticeFiles)
    .where(and(eq(millerNoticeFiles.orgId, orgId), eq(millerNoticeFiles.projectId, projectId)))
    .all();
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.sendId, (counts.get(r.sendId) ?? 0) + 1);
  return counts;
}

export async function addMillerNoticeFile(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  sendId: string,
  input: { file: File; category: AttachmentCategory },
  userId: string,
) {
  await assertLienWaivers(ctx, orgId);
  const files = bucket(ctx);
  const send = await assertSend(ctx, orgId, projectId, sendId);
  const [existing, used, { plan }] = await Promise.all([
    rowsOf(ctx, orgId, sendId),
    usedBytes(ctx, orgId),
    orgPlan(ctx, orgId),
  ]);
  const problem = attachmentProblem(
    { name: input.file.name, sizeBytes: input.file.size },
    existing.length,
    { usedBytes: used, limitBytes: storageLimitBytes(ctx.env, plan) },
    { max: MAX_ATTACHMENTS_PER_NOTICE, noun: "notice" },
  );
  if (problem) throw badRequest(problem);

  const fileName = cleanFileName(input.file.name);
  const contentType = ATTACHMENT_TYPES[extensionOf(fileName)] as string;
  const id = newId("att");
  const r2Key = `${millerNoticePrefix(orgId, projectId, sendId)}${id}`;
  await files.put(r2Key, input.file.stream(), {
    httpMetadata: { contentType },
    customMetadata: { orgId, sendId },
  });
  try {
    const [row] = await ctx.db
      .insert(millerNoticeFiles)
      .values({
        id,
        orgId,
        projectId,
        sendId,
        r2Key,
        fileName,
        contentType,
        sizeBytes: input.file.size,
        category: input.category,
        createdBy: userId,
      })
      .returning();
    if (!row) throw new Error("insert returned no row");
    return { file: dto(row) as AttachmentDto, sentOn: send.sentOn };
  } catch (e) {
    // The record was deleted mid-upload, or D1 failed: never leave an object no row owns.
    await files.delete(r2Key).catch(() => undefined);
    throw e;
  }
}

async function findRow(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  sendId: string,
  fileId: string | undefined,
) {
  const row = await ctx.db
    .select()
    .from(millerNoticeFiles)
    .where(
      and(
        eq(millerNoticeFiles.id, fileId ?? ""),
        eq(millerNoticeFiles.orgId, orgId),
        eq(millerNoticeFiles.projectId, projectId),
        eq(millerNoticeFiles.sendId, sendId),
      ),
    )
    .get();
  if (!row) throw notFound("Attachment");
  return row;
}

export async function getMillerNoticeFile(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  sendId: string,
  fileId: string | undefined,
) {
  const files = bucket(ctx);
  const row = await findRow(ctx, orgId, projectId, sendId, fileId);
  const object = await files.get(row.r2Key);
  if (!object) throw notFound("Attachment file");
  return { row: dto(row), body: object.body };
}

export async function deleteMillerNoticeFile(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  sendId: string,
  fileId: string | undefined,
) {
  await assertLienWaivers(ctx, orgId);
  const files = bucket(ctx);
  const send = await assertSend(ctx, orgId, projectId, sendId);
  const row = await findRow(ctx, orgId, projectId, sendId, fileId);
  await ctx.db
    .delete(millerNoticeFiles)
    .where(and(eq(millerNoticeFiles.id, row.id), eq(millerNoticeFiles.orgId, orgId)));
  await files.delete(row.r2Key);
  return { row, sentOn: send.sentOn };
}

/**
 * The objects of a notice record's files, deleted before the record (whose rows then cascade). With
 * no bucket bound there can be no objects, so nothing to do.
 */
export async function purgeMillerNoticeFiles(ctx: AppContext, orgId: string, sendId: string) {
  const rows = await rowsOf(ctx, orgId, sendId);
  if (rows.length === 0 || !ctx.env.FILES) return;
  await ctx.env.FILES.delete(rows.map((r) => r.r2Key));
}
