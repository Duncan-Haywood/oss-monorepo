// Files kept with a Texas notice of claim recorded as sent (tx_notice_sends): the certified mail
// receipt, the return receipt or the private carrier's proof of receipt, and for a copy of the filed
// retainage lien affidavit, the file-stamped affidavit. § 53.003(b) allows certified mail or "any
// other form of traceable, private delivery or mailing service that can confirm proof of receipt",
// and that record is what proves the notice went out in time. The same rules, bucket and storage
// limit as the California and Miller notice files (./notice-files.ts, ./miller-notice-files.ts);
// rows in tx_notice_files, keys under orgs/{orgId}/projects/{projectId}/tx-notices/{sendId}/, so
// deleting the job clears them. Crew and up to add or remove, like the log itself; any member lists
// and downloads.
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
import { txNoticeFiles, txNoticeSends } from "../../db/schema";
import { badRequest, notFound } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { storageLimitBytes } from "../../ports/file-store";
import { assertLienWaivers, orgPlan } from "../billing";
import { type AttachmentDto, type AttachmentListDto, bucket, dto, usedBytes } from "./attachments";

export const txNoticePrefix = (orgId: string, projectId: string, sendId: string) =>
  `orgs/${orgId}/projects/${projectId}/tx-notices/${sendId}/`;

async function assertSend(ctx: AppContext, orgId: string, projectId: string, sendId: string) {
  const row = await ctx.db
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
  if (!row) throw notFound("Notice");
  return row;
}

const rowsOf = (ctx: AppContext, orgId: string, sendId: string) =>
  ctx.db
    .select()
    .from(txNoticeFiles)
    .where(and(eq(txNoticeFiles.orgId, orgId), eq(txNoticeFiles.sendId, sendId)))
    .orderBy(desc(txNoticeFiles.createdAt));

export async function listTxNoticeFiles(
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

/** How many files each of the job's notice records holds, for the log's "Receipts and proof (2)" links. */
export async function txNoticeFileCounts(
  ctx: AppContext,
  orgId: string,
  projectId: string,
): Promise<Map<string, number>> {
  const rows = await ctx.db
    .select({ sendId: txNoticeFiles.sendId })
    .from(txNoticeFiles)
    .where(and(eq(txNoticeFiles.orgId, orgId), eq(txNoticeFiles.projectId, projectId)))
    .all();
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r.sendId, (counts.get(r.sendId) ?? 0) + 1);
  return counts;
}

export async function addTxNoticeFile(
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
  const r2Key = `${txNoticePrefix(orgId, projectId, sendId)}${id}`;
  await files.put(r2Key, input.file.stream(), {
    httpMetadata: { contentType },
    customMetadata: { orgId, sendId },
  });
  try {
    const [row] = await ctx.db
      .insert(txNoticeFiles)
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
    return { file: dto(row) as AttachmentDto, send };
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
    .from(txNoticeFiles)
    .where(
      and(
        eq(txNoticeFiles.id, fileId ?? ""),
        eq(txNoticeFiles.orgId, orgId),
        eq(txNoticeFiles.projectId, projectId),
        eq(txNoticeFiles.sendId, sendId),
      ),
    )
    .get();
  if (!row) throw notFound("Attachment");
  return row;
}

export async function getTxNoticeFile(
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

export async function deleteTxNoticeFile(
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
    .delete(txNoticeFiles)
    .where(and(eq(txNoticeFiles.id, row.id), eq(txNoticeFiles.orgId, orgId)));
  await files.delete(row.r2Key);
  return { row, send };
}

/**
 * The objects of a notice record's files, deleted before the record (whose rows then cascade). With
 * no bucket bound there can be no objects, so nothing to do.
 */
export async function purgeTxNoticeFiles(ctx: AppContext, orgId: string, sendId: string) {
  const rows = await rowsOf(ctx, orgId, sendId);
  if (rows.length === 0 || !ctx.env.FILES) return;
  await ctx.env.FILES.delete(rows.map((r) => r.r2Key));
}
