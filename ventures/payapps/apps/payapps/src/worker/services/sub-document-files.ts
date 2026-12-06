// Files kept with one of a lower-tier sub's W-9 or license records (services/sub-documents.ts): the
// license card or the board's printout, a business license, and the signed W-9 when the contractor
// chooses to keep it here. The typed record says what the paper claims; the file is what the GC's
// prequalification, the premium auditor or the 1099 preparer asks to see. Every plan, like the
// records; the same type rules, bucket and storage limit as the other files
// (./payapps/attachments.ts); rows in sub_document_files, keys under
// orgs/{orgId}/sub-documents/{documentId}/.
//
// Safety, as for the other files: the stored Content-Type comes from the extension allow-list, never
// the browser; downloads are served as attachments with nosniff (routes/org/sub-documents.ts);
// every lookup filters by org and record. A W-9's file needs SUB_W9_FILE_CONSENT_FIELD=yes
// (src/shared/sub-documents.ts), since the signed form shows the sub's taxpayer identification
// number; the typed record still never holds it.
import {
  ATTACHMENT_TYPES,
  type AttachmentCategory,
  attachmentProblem,
  cleanFileName,
  extensionOf,
  MAX_ATTACHMENTS_PER_SUB_DOCUMENT,
} from "@shared/attachments";
import { subDocumentFileProblem } from "@shared/sub-documents";
import { and, desc, eq } from "drizzle-orm";
import type { AppContext } from "../context";
import { subDocumentFiles, subDocuments } from "../db/schema";
import { badRequest, notFound } from "../lib/errors";
import { newId } from "../lib/ids";
import { storageLimitBytes } from "../ports/file-store";
import { orgPlan } from "./billing";
import {
  type AttachmentDto,
  type AttachmentListDto,
  bucket,
  dto,
  purgeFiles,
  usedBytes,
} from "./payapps/attachments";

export const subDocumentPrefix = (orgId: string, documentId: string) =>
  `orgs/${orgId}/sub-documents/${documentId}/`;

async function getDocument(ctx: AppContext, orgId: string, documentId: string) {
  const row = await ctx.db
    .select({ id: subDocuments.id, kind: subDocuments.kind })
    .from(subDocuments)
    .where(and(eq(subDocuments.id, documentId), eq(subDocuments.orgId, orgId)))
    .get();
  if (!row) throw notFound("Subcontractor document");
  return row;
}

const rowsOf = (ctx: AppContext, orgId: string, documentId: string) =>
  ctx.db
    .select()
    .from(subDocumentFiles)
    .where(and(eq(subDocumentFiles.orgId, orgId), eq(subDocumentFiles.documentId, documentId)))
    .orderBy(desc(subDocumentFiles.createdAt));

export async function listSubDocumentFiles(
  ctx: AppContext,
  orgId: string,
  documentId: string,
): Promise<AttachmentListDto> {
  await getDocument(ctx, orgId, documentId);
  const [rows, used, { plan }] = await Promise.all([
    rowsOf(ctx, orgId, documentId),
    usedBytes(ctx, orgId),
    orgPlan(ctx, orgId),
  ]);
  return {
    items: rows.map(dto),
    storage: { usedBytes: used, limitBytes: storageLimitBytes(ctx.env, plan) },
    enabled: Boolean(ctx.env.FILES),
  };
}

/** Each record's files, for the list's "Files (2)" links. */
export async function subDocumentFilesByDocument(
  ctx: AppContext,
  orgId: string,
): Promise<Map<string, AttachmentDto[]>> {
  const rows = await ctx.db
    .select()
    .from(subDocumentFiles)
    .where(eq(subDocumentFiles.orgId, orgId))
    .orderBy(desc(subDocumentFiles.createdAt))
    .all();
  const out = new Map<string, AttachmentDto[]>();
  for (const r of rows) out.set(r.documentId, [...(out.get(r.documentId) ?? []), dto(r)]);
  return out;
}

export async function addSubDocumentFile(
  ctx: AppContext,
  orgId: string,
  documentId: string,
  input: { file: File; category: AttachmentCategory; consent: string | null },
  userId: string,
): Promise<AttachmentDto> {
  const files = bucket(ctx);
  const doc = await getDocument(ctx, orgId, documentId);
  const refused = subDocumentFileProblem(doc.kind, input.consent);
  if (refused) throw badRequest(refused);
  const [existing, used, { plan }] = await Promise.all([
    rowsOf(ctx, orgId, documentId),
    usedBytes(ctx, orgId),
    orgPlan(ctx, orgId),
  ]);
  const problem = attachmentProblem(
    { name: input.file.name, sizeBytes: input.file.size },
    existing.length,
    { usedBytes: used, limitBytes: storageLimitBytes(ctx.env, plan) },
    { max: MAX_ATTACHMENTS_PER_SUB_DOCUMENT, noun: "document" },
  );
  if (problem) throw badRequest(problem);

  const fileName = cleanFileName(input.file.name);
  const contentType = ATTACHMENT_TYPES[extensionOf(fileName)] as string;
  const id = newId("att");
  const r2Key = `${subDocumentPrefix(orgId, documentId)}${id}`;
  await files.put(r2Key, input.file.stream(), {
    httpMetadata: { contentType },
    customMetadata: { orgId, documentId },
  });
  try {
    const [row] = await ctx.db
      .insert(subDocumentFiles)
      .values({
        id,
        orgId,
        documentId,
        r2Key,
        fileName,
        contentType,
        sizeBytes: input.file.size,
        category: input.category,
        createdBy: userId,
      })
      .returning();
    if (!row) throw new Error("insert returned no row");
    return dto(row);
  } catch (e) {
    // The document was deleted mid-upload, or D1 failed: never leave an object no row owns.
    await files.delete(r2Key).catch(() => undefined);
    throw e;
  }
}

async function findRow(
  ctx: AppContext,
  orgId: string,
  documentId: string,
  fileId: string | undefined,
) {
  const row = await ctx.db
    .select()
    .from(subDocumentFiles)
    .where(
      and(
        eq(subDocumentFiles.id, fileId ?? ""),
        eq(subDocumentFiles.orgId, orgId),
        eq(subDocumentFiles.documentId, documentId),
      ),
    )
    .get();
  if (!row) throw notFound("Attachment");
  return row;
}

export async function getSubDocumentFile(
  ctx: AppContext,
  orgId: string,
  documentId: string,
  fileId: string | undefined,
) {
  const files = bucket(ctx);
  const row = await findRow(ctx, orgId, documentId, fileId);
  const object = await files.get(row.r2Key);
  if (!object) throw notFound("Attachment file");
  return { row: dto(row), body: object.body };
}

export async function deleteSubDocumentFile(
  ctx: AppContext,
  orgId: string,
  documentId: string,
  fileId: string | undefined,
) {
  const files = bucket(ctx);
  const row = await findRow(ctx, orgId, documentId, fileId);
  await ctx.db
    .delete(subDocumentFiles)
    .where(and(eq(subDocumentFiles.id, row.id), eq(subDocumentFiles.orgId, orgId)));
  await files.delete(row.r2Key);
  return row;
}

/** The objects of a deleted record (its rows cascade in D1). */
export const purgeSubDocumentFiles = (ctx: AppContext, orgId: string, documentId: string) =>
  purgeFiles(ctx, subDocumentPrefix(orgId, documentId));
