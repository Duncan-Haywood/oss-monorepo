// Files kept with a certificate of insurance the company collected from one of its own lower-tier
// subs (services/sub-certificates.ts): the ACORD 25 PDF the sub's agent sent and the endorsements
// (additional insured, waiver of subrogation) the subcontract asks for. A typed record says what the
// certificate claims; the file is what an auditor, the GC or the company's own insurer asks to see.
// Every plan, like the certificates; the same type rules, bucket and storage limit as the other
// files (./payapps/attachments.ts); rows in sub_certificate_files, keys under
// orgs/{orgId}/sub-insurance/{certificateId}/.
//
// Safety, as for the other files: the stored Content-Type comes from the extension allow-list, never
// the browser; downloads are served as attachments with nosniff (routes/org/sub-certificates.ts);
// every lookup filters by org and certificate.
import {
  ATTACHMENT_TYPES,
  type AttachmentCategory,
  attachmentProblem,
  cleanFileName,
  extensionOf,
  MAX_ATTACHMENTS_PER_CERTIFICATE,
} from "@shared/attachments";
import { and, desc, eq } from "drizzle-orm";
import type { AppContext } from "../context";
import { subCertificateFiles, subCertificates } from "../db/schema";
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

export const subCertificatePrefix = (orgId: string, certificateId: string) =>
  `orgs/${orgId}/sub-insurance/${certificateId}/`;

async function assertCertificate(ctx: AppContext, orgId: string, certificateId: string) {
  const row = await ctx.db
    .select({ id: subCertificates.id })
    .from(subCertificates)
    .where(and(eq(subCertificates.id, certificateId), eq(subCertificates.orgId, orgId)))
    .get();
  if (!row) throw notFound("Subcontractor certificate");
}

const rowsOf = (ctx: AppContext, orgId: string, certificateId: string) =>
  ctx.db
    .select()
    .from(subCertificateFiles)
    .where(
      and(
        eq(subCertificateFiles.orgId, orgId),
        eq(subCertificateFiles.certificateId, certificateId),
      ),
    )
    .orderBy(desc(subCertificateFiles.createdAt));

export async function listSubCertificateFiles(
  ctx: AppContext,
  orgId: string,
  certificateId: string,
): Promise<AttachmentListDto> {
  await assertCertificate(ctx, orgId, certificateId);
  const [rows, used, { plan }] = await Promise.all([
    rowsOf(ctx, orgId, certificateId),
    usedBytes(ctx, orgId),
    orgPlan(ctx, orgId),
  ]);
  return {
    items: rows.map(dto),
    storage: { usedBytes: used, limitBytes: storageLimitBytes(ctx.env, plan) },
    enabled: Boolean(ctx.env.FILES),
  };
}

/** Each certificate's files, for the list's "Files (2)" links. */
export async function subCertificateFilesByCertificate(
  ctx: AppContext,
  orgId: string,
): Promise<Map<string, AttachmentDto[]>> {
  const rows = await ctx.db
    .select()
    .from(subCertificateFiles)
    .where(eq(subCertificateFiles.orgId, orgId))
    .orderBy(desc(subCertificateFiles.createdAt))
    .all();
  const out = new Map<string, AttachmentDto[]>();
  for (const r of rows) out.set(r.certificateId, [...(out.get(r.certificateId) ?? []), dto(r)]);
  return out;
}

export async function addSubCertificateFile(
  ctx: AppContext,
  orgId: string,
  certificateId: string,
  input: { file: File; category: AttachmentCategory },
  userId: string,
): Promise<AttachmentDto> {
  const files = bucket(ctx);
  await assertCertificate(ctx, orgId, certificateId);
  const [existing, used, { plan }] = await Promise.all([
    rowsOf(ctx, orgId, certificateId),
    usedBytes(ctx, orgId),
    orgPlan(ctx, orgId),
  ]);
  const problem = attachmentProblem(
    { name: input.file.name, sizeBytes: input.file.size },
    existing.length,
    { usedBytes: used, limitBytes: storageLimitBytes(ctx.env, plan) },
    { max: MAX_ATTACHMENTS_PER_CERTIFICATE, noun: "certificate" },
  );
  if (problem) throw badRequest(problem);

  const fileName = cleanFileName(input.file.name);
  const contentType = ATTACHMENT_TYPES[extensionOf(fileName)] as string;
  const id = newId("att");
  const r2Key = `${subCertificatePrefix(orgId, certificateId)}${id}`;
  await files.put(r2Key, input.file.stream(), {
    httpMetadata: { contentType },
    customMetadata: { orgId, certificateId },
  });
  try {
    const [row] = await ctx.db
      .insert(subCertificateFiles)
      .values({
        id,
        orgId,
        certificateId,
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
    // The certificate was deleted mid-upload, or D1 failed: never leave an object no row owns.
    await files.delete(r2Key).catch(() => undefined);
    throw e;
  }
}

async function findRow(
  ctx: AppContext,
  orgId: string,
  certificateId: string,
  fileId: string | undefined,
) {
  const row = await ctx.db
    .select()
    .from(subCertificateFiles)
    .where(
      and(
        eq(subCertificateFiles.id, fileId ?? ""),
        eq(subCertificateFiles.orgId, orgId),
        eq(subCertificateFiles.certificateId, certificateId),
      ),
    )
    .get();
  if (!row) throw notFound("Attachment");
  return row;
}

export async function getSubCertificateFile(
  ctx: AppContext,
  orgId: string,
  certificateId: string,
  fileId: string | undefined,
) {
  const files = bucket(ctx);
  const row = await findRow(ctx, orgId, certificateId, fileId);
  const object = await files.get(row.r2Key);
  if (!object) throw notFound("Attachment file");
  return { row: dto(row), body: object.body };
}

export async function deleteSubCertificateFile(
  ctx: AppContext,
  orgId: string,
  certificateId: string,
  fileId: string | undefined,
) {
  const files = bucket(ctx);
  const row = await findRow(ctx, orgId, certificateId, fileId);
  await ctx.db
    .delete(subCertificateFiles)
    .where(and(eq(subCertificateFiles.id, row.id), eq(subCertificateFiles.orgId, orgId)));
  await files.delete(row.r2Key);
  return row;
}

/** The objects of a deleted certificate (its rows cascade in D1). */
export const purgeSubCertificateFiles = (ctx: AppContext, orgId: string, certificateId: string) =>
  purgeFiles(ctx, subCertificatePrefix(orgId, certificateId));

/**
 * Deleting a job deletes the certificates issued for it by cascade, but not their stored objects.
 * Called before the job is deleted, it reads those certificates; the function it returns purges their
 * objects once the job is gone (so a failed delete leaves every file in place).
 */
export async function jobSubCertificatePurge(ctx: AppContext, orgId: string, projectId: string) {
  const rows = await ctx.db
    .select({ id: subCertificates.id })
    .from(subCertificates)
    .where(and(eq(subCertificates.orgId, orgId), eq(subCertificates.projectId, projectId)));
  return async () => {
    for (const r of rows) await purgeSubCertificateFiles(ctx, orgId, r.id);
  };
}
