// Evidence files in R2. Keys are always `orgs/{orgId}/evidence/{evidenceId}`; the original file name
// lives only in D1 (never in the key, so user input cannot shape the path). Contents are never logged.
// R2 encrypts objects at rest (AES-256) by default; this is NOT a CUI enclave, so every upload must
// carry the uploader's attestation that the file contains no CUI (docs/SECURITY.md).

import { type ArtifactLine, artifactLines, SHA256_HEX } from "@shared/artifact-list";
import { normaliseObjectiveIds } from "@shared/controls";
import { and, count, desc, eq, isNotNull } from "drizzle-orm";
import type { AppContext } from "../../context";
import {
  affirmation,
  controlEvidenceLink,
  evidence,
  keptArtifact,
  serviceProvider,
} from "../../db/schema";
import { AppError, badRequest, notFound } from "../../lib/errors";
import { sha256Hex } from "../../lib/hash";
import { newId } from "../../lib/ids";
import { unlinkNetworkDiagram } from "../assets";
import { audit } from "../audit";
import { requireControl } from "../controls";
import { unlinkDocumentEvidence } from "../documents";
import { unlinkEvidenceEverywhere } from "../quality";
import { unlinkProviderEvidence } from "../service-providers";

export const MAX_EVIDENCE_BYTES = 25 * 1024 * 1024;

/** Allowed upload types. Anything else is refused rather than stored as an opaque blob. */
export const ALLOWED_TYPES: Readonly<Record<string, string>> = {
  "application/pdf": "pdf",
  "image/png": "png",
  "image/jpeg": "jpg",
  "text/plain": "txt",
  "text/csv": "csv",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};

export const evidenceKey = (orgId: string, evidenceId: string) =>
  `orgs/${orgId}/evidence/${evidenceId}`;

/** Defence in depth: refuse any key that is not inside the org's prefix. */
export function assertOrgKey(orgId: string, key: string) {
  if (!key.startsWith(`orgs/${orgId}/`) || key.includes("..")) {
    throw new AppError(500, "bad_storage_key", "Storage key outside tenant prefix");
  }
}

/** File names are display-only; strip paths and control characters. */
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "file";
  const cleaned = [...base]
    .map((ch) => {
      const code = ch.codePointAt(0) ?? 0;
      return code < 0x20 || code === 0x7f || '"<>|:*?'.includes(ch) ? "_" : ch;
    })
    .join("")
    .trim()
    .slice(0, 200);
  return cleaned || "file";
}

export async function uploadEvidence(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  input: { file: File; title?: string; controlId?: string | null },
) {
  if (input.controlId) requireControl(input.controlId);
  const { file } = input;
  if (file.size === 0) throw badRequest("The file is empty");
  if (file.size > MAX_EVIDENCE_BYTES)
    throw new AppError(413, "too_large", "Evidence files are limited to 25 MB");
  const contentType = (file.type || "").split(";")[0]?.trim().toLowerCase() ?? "";
  if (!ALLOWED_TYPES[contentType])
    throw new AppError(
      415,
      "unsupported_type",
      "Upload a PDF, image, text, CSV, DOCX or XLSX file",
    );
  const bytes = new Uint8Array(await file.arrayBuffer());
  const id = newId("evd");
  const key = evidenceKey(orgId, id);
  assertOrgKey(orgId, key);
  const sha256 = await sha256Hex(bytes);
  await ctx.files.put(key, bytes, {
    httpMetadata: { contentType },
    customMetadata: { orgId, sha256 },
  });
  const fileName = safeFileName(file.name);
  const row = {
    id,
    orgId,
    controlId: input.controlId ?? null,
    title: input.title?.trim() || fileName,
    fileName,
    contentType,
    sizeBytes: file.size,
    sha256,
    r2Key: key,
    objectiveIds: null,
    uploadedBy: actorUserId,
    createdAt: ctx.now(),
  };
  await ctx.db.insert(evidence).values(row);
  await audit(ctx, {
    orgId,
    actorUserId,
    action: "evidence.upload",
    targetType: "evidence",
    targetId: id,
  });
  return toDto(row);
}

type EvidenceRow = typeof evidence.$inferSelect;
const toDto = ({ r2Key: _key, ...rest }: EvidenceRow) => rest;

/**
 * The org's evidence files. With `controlId`: the files uploaded to that requirement, then the
 * files uploaded elsewhere and linked to it (`linkId` set, so the page offers Unlink, not Delete).
 */
export async function listEvidence(ctx: AppContext, orgId: string, controlId?: string) {
  if (!controlId) {
    const rows = await ctx.db
      .select()
      .from(evidence)
      .where(eq(evidence.orgId, orgId))
      .orderBy(desc(evidence.createdAt))
      .all();
    return rows.map((r) => ({ ...toDto(r), linkId: null as string | null }));
  }
  const [own, linked] = await Promise.all([
    ctx.db
      .select()
      .from(evidence)
      .where(and(eq(evidence.orgId, orgId), eq(evidence.controlId, controlId)))
      .orderBy(desc(evidence.createdAt))
      .all(),
    ctx.db
      .select({
        linkId: controlEvidenceLink.id,
        linkObjectiveIds: controlEvidenceLink.objectiveIds,
        row: evidence,
      })
      .from(controlEvidenceLink)
      .innerJoin(
        evidence,
        and(eq(evidence.id, controlEvidenceLink.evidenceId), eq(evidence.orgId, orgId)),
      )
      .where(
        and(eq(controlEvidenceLink.orgId, orgId), eq(controlEvidenceLink.controlId, controlId)),
      )
      .orderBy(desc(controlEvidenceLink.createdAt))
      .all(),
  ]);
  const ownIds = new Set(own.map((r) => r.id));
  return [
    ...own.map((r) => ({ ...toDto(r), linkId: null as string | null })),
    ...linked
      .filter((l) => !ownIds.has(l.row.id))
      // The file's own tags name objectives of the requirement it was uploaded to; on a linked
      // requirement only the link's tags mean anything.
      .map((l) => ({
        ...toDto(l.row),
        objectiveIds: l.linkObjectiveIds,
        linkId: l.linkId as string | null,
      })),
  ];
}

/**
 * Tag a file to some of a requirement's SP 800-171A objectives ("3.1.1[a]"), or to the whole
 * requirement with an empty list. The file must be on the requirement: uploaded to it (the tags go
 * on the file) or linked to it (the tags go on the link, so one file can back 3.1.1[a] and
 * 3.1.2[b] at once). Unknown objective ids are refused, not dropped.
 */
export async function setEvidenceObjectives(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  controlId: string,
  evidenceId: string,
  objectiveIds: readonly string[],
) {
  const def = requireControl(controlId);
  const { ids, unknown } = normaliseObjectiveIds(def.objectives, objectiveIds);
  if (unknown.length)
    throw badRequest(`Not an objective of ${def.id}: ${unknown.slice(0, 5).join(", ")}`);
  const stored = ids.length ? ids : null;
  const file = await ctx.db
    .select({ id: evidence.id, controlId: evidence.controlId })
    .from(evidence)
    .where(and(eq(evidence.orgId, orgId), eq(evidence.id, evidenceId)))
    .get();
  if (!file) throw notFound("Evidence");
  if (file.controlId === def.id) {
    await ctx.db
      .update(evidence)
      .set({ objectiveIds: stored })
      .where(and(eq(evidence.orgId, orgId), eq(evidence.id, evidenceId)));
  } else {
    const where = and(
      eq(controlEvidenceLink.orgId, orgId),
      eq(controlEvidenceLink.controlId, def.id),
      eq(controlEvidenceLink.evidenceId, evidenceId),
    );
    const link = await ctx.db
      .select({ id: controlEvidenceLink.id })
      .from(controlEvidenceLink)
      .where(where)
      .get();
    if (!link) throw notFound("Evidence on this requirement");
    await ctx.db.update(controlEvidenceLink).set({ objectiveIds: stored }).where(where);
  }
  await audit(ctx, {
    orgId,
    actorUserId,
    action: "evidence.objectives",
    targetType: "evidence",
    targetId: evidenceId,
  });
  return { controlId: def.id, evidenceId, objectiveIds: ids };
}

/** Titles of every file that is evidence for one requirement, uploaded to it or linked. */
export async function evidenceTitlesFor(ctx: AppContext, orgId: string, controlId: string) {
  return (await listEvidence(ctx, orgId, controlId)).map((f) => ({ title: f.title }));
}

/**
 * Requirement id to the distinct evidence files behind it (uploads and links), for counts. A file
 * linked to the requirement it was uploaded to counts once.
 */
export async function evidenceIdsByControl(
  ctx: AppContext,
  orgId: string,
): Promise<Map<string, Set<string>>> {
  const [own, links] = await Promise.all([
    ctx.db
      .select({ id: evidence.id, controlId: evidence.controlId })
      .from(evidence)
      .where(eq(evidence.orgId, orgId))
      .all(),
    ctx.db
      .select({ id: controlEvidenceLink.evidenceId, controlId: controlEvidenceLink.controlId })
      .from(controlEvidenceLink)
      .where(eq(controlEvidenceLink.orgId, orgId))
      .all(),
  ]);
  const out = new Map<string, Set<string>>();
  for (const f of [...own, ...links]) {
    if (!f.controlId) continue;
    const set = out.get(f.controlId) ?? new Set<string>();
    set.add(f.id);
    out.set(f.controlId, set);
  }
  return out;
}

/**
 * Point another requirement at a file the org already holds. Linking twice, or linking a file to
 * the requirement it was uploaded to, is a no-op. The route checks the plan for Level 2.
 */
export async function linkControlEvidence(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  controlId: string,
  evidenceId: string,
) {
  requireControl(controlId);
  const file = await ctx.db
    .select({ id: evidence.id, controlId: evidence.controlId })
    .from(evidence)
    .where(and(eq(evidence.orgId, orgId), eq(evidence.id, evidenceId)))
    .get();
  if (!file) throw notFound("Evidence");
  if (file.controlId === controlId) return { linked: false };
  await ctx.db
    .insert(controlEvidenceLink)
    .values({ id: newId("cln"), orgId, controlId, evidenceId, linkedBy: actorUserId })
    .onConflictDoNothing();
  await audit(ctx, {
    orgId,
    actorUserId,
    action: "evidence.link",
    targetType: "evidence",
    targetId: evidenceId,
  });
  return { linked: true };
}

/** Removes the link only; the file stays on the requirement it was uploaded to. */
export async function unlinkControlEvidence(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  linkId: string,
) {
  const where = and(eq(controlEvidenceLink.orgId, orgId), eq(controlEvidenceLink.id, linkId));
  const row = await ctx.db
    .select({ evidenceId: controlEvidenceLink.evidenceId })
    .from(controlEvidenceLink)
    .where(where)
    .get();
  if (!row) throw notFound("Evidence link");
  await ctx.db.delete(controlEvidenceLink).where(where);
  await audit(ctx, {
    orgId,
    actorUserId,
    action: "evidence.unlink",
    targetType: "evidence",
    targetId: row.evidenceId,
  });
}

/**
 * The artifact hash list (32 CFR 170.17(c)(4)): every evidence file with its stored SHA-256, and
 * how long to keep it, from the CMMC Status Dates recorded on the affirmations page.
 */
export async function artifactList(ctx: AppContext, orgId: string): Promise<ArtifactLine[]> {
  const [rows, kept, dates, links] = await Promise.all([
    ctx.db.select().from(evidence).where(eq(evidence.orgId, orgId)).all(),
    ctx.db.select().from(keptArtifact).where(eq(keptArtifact.orgId, orgId)).all(),
    ctx.db
      .select({ d: affirmation.cmmcStatusDate })
      .from(affirmation)
      .where(eq(affirmation.orgId, orgId))
      .all(),
    ctx.db
      .select({
        evidenceId: controlEvidenceLink.evidenceId,
        controlId: controlEvidenceLink.controlId,
      })
      .from(controlEvidenceLink)
      .where(eq(controlEvidenceLink.orgId, orgId))
      .all(),
  ]);
  const linkedTo = new Map<string, string[]>();
  for (const l of links)
    linkedTo.set(l.evidenceId, [...(linkedTo.get(l.evidenceId) ?? []), l.controlId]);
  return artifactLines(
    [
      ...rows.map((r) => ({ ...toDto(r), linkedControlIds: (linkedTo.get(r.id) ?? []).sort() })),
      ...kept.map(keptDto),
    ],
    dates.map((r) => r.d),
  );
}

// ---- kept artifacts: the hash recorded, the file left on the shop's own systems ----

/** A size the browser could have hashed; anything larger is a typo or a forged request. */
export const MAX_KEPT_BYTES = 1024 ** 4;

type KeptRow = typeof keptArtifact.$inferSelect;
const keptDto = (r: KeptRow) => ({ ...r, keptAt: r.keptAt });

/**
 * Record a file the shop keeps itself (it holds CUI, or is too big to upload). The browser
 * computes the SHA-256; only the name, size and hash arrive, so nothing here can hold CUI unless
 * the name or the "kept at" note does, which the form warns against.
 */
export async function recordKeptArtifact(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  input: {
    fileName: string;
    sizeBytes: number;
    sha256: string;
    title?: string;
    controlId?: string | null;
    keptAt?: string;
  },
) {
  if (input.controlId) requireControl(input.controlId);
  const sha256 = input.sha256.trim().toLowerCase();
  if (!SHA256_HEX.test(sha256)) throw badRequest("The hash must be a SHA-256 (64 hex characters)");
  if (
    !Number.isSafeInteger(input.sizeBytes) ||
    input.sizeBytes <= 0 ||
    input.sizeBytes > MAX_KEPT_BYTES
  )
    throw badRequest("The size must be a whole number of bytes, more than zero");
  const fileName = safeFileName(input.fileName);
  const row = {
    id: newId("kpa"),
    orgId,
    controlId: input.controlId ?? null,
    title: input.title?.trim().slice(0, 200) || fileName,
    fileName,
    sizeBytes: input.sizeBytes,
    sha256,
    keptAt: (input.keptAt ?? "").trim().slice(0, 300),
    recordedBy: actorUserId,
    createdAt: ctx.now(),
  };
  await ctx.db.insert(keptArtifact).values(row);
  await audit(ctx, {
    orgId,
    actorUserId,
    action: "evidence.kept.record",
    targetType: "kept_artifact",
    targetId: row.id,
  });
  return keptDto(row);
}

/**
 * Files (uploaded on or linked to the requirement), kept artifacts, and providers' CRM files (for the
 * requirements the CRM gives wholly to the provider) per requirement id, for the evidence coverage check
 * (`evidenceCoverage` in @shared/controls): `count` is everything, `whole` what backs every objective
 * (untagged files and links, kept artifacts, CRMs) and `tagged` the objective ids tagged files and links
 * name. No names or contents leave the query.
 */
export async function evidenceBackingByControl(
  ctx: AppContext,
  orgId: string,
): Promise<Map<string, { count: number; whole: number; tagged: string[] }>> {
  const [files, kept, linked, crms] = await Promise.all([
    ctx.db
      .select({ controlId: evidence.controlId, objectiveIds: evidence.objectiveIds })
      .from(evidence)
      .where(and(eq(evidence.orgId, orgId), isNotNull(evidence.controlId)))
      .all(),
    ctx.db
      .select({ controlId: keptArtifact.controlId, n: count() })
      .from(keptArtifact)
      .where(and(eq(keptArtifact.orgId, orgId), isNotNull(keptArtifact.controlId)))
      .groupBy(keptArtifact.controlId)
      .all(),
    // A file uploaded on one requirement and linked to others (migration 0031) backs each of them;
    // on a linked requirement only the link's tags mean anything (migration 0033).
    ctx.db
      .select({
        controlId: controlEvidenceLink.controlId,
        objectiveIds: controlEvidenceLink.objectiveIds,
      })
      .from(controlEvidenceLink)
      .where(eq(controlEvidenceLink.orgId, orgId))
      .all(),
    // A provider's customer responsibility matrix, held as one of this org's files, backs the
    // requirements it gives wholly to the provider (32 CFR 170.19(c)(2)(ii): the CRM "describes the
    // responsibilities of the OSA and ESP"). A shared requirement is not counted: the shop's own part
    // still needs its own evidence. The join keeps another org's file id from ever counting.
    ctx.db
      .select({ controls: serviceProvider.controls })
      .from(serviceProvider)
      .innerJoin(
        evidence,
        and(eq(evidence.id, serviceProvider.crmEvidenceId), eq(evidence.orgId, orgId)),
      )
      .where(eq(serviceProvider.orgId, orgId))
      .all(),
  ]);
  const out = new Map<string, { count: number; whole: number; tagged: string[] }>();
  const add = (controlId: string, n: number, objectiveIds?: string[] | null) => {
    const row = out.get(controlId) ?? { count: 0, whole: 0, tagged: [] };
    row.count += n;
    if (objectiveIds?.length) {
      for (const id of objectiveIds) if (!row.tagged.includes(id)) row.tagged.push(id);
    } else row.whole += n;
    out.set(controlId, row);
  };
  for (const r of [...files, ...linked]) if (r.controlId) add(r.controlId, 1, r.objectiveIds);
  for (const r of kept) if (r.controlId) add(r.controlId, r.n);
  for (const p of crms)
    for (const share of p.controls ?? [])
      if (share.responsibility === "provider") add(share.controlId, 1);
  return out;
}

export async function listKeptArtifacts(ctx: AppContext, orgId: string, controlId?: string) {
  const where = controlId
    ? and(eq(keptArtifact.orgId, orgId), eq(keptArtifact.controlId, controlId))
    : eq(keptArtifact.orgId, orgId);
  const rows = await ctx.db
    .select()
    .from(keptArtifact)
    .where(where)
    .orderBy(desc(keptArtifact.createdAt))
    .all();
  return rows.map(keptDto);
}

export async function deleteKeptArtifact(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  id: string,
) {
  const row = await ctx.db
    .select({ id: keptArtifact.id })
    .from(keptArtifact)
    .where(and(eq(keptArtifact.id, id), eq(keptArtifact.orgId, orgId)))
    .get();
  if (!row) throw notFound("Kept artifact");
  await ctx.db
    .delete(keptArtifact)
    .where(and(eq(keptArtifact.id, id), eq(keptArtifact.orgId, orgId)));
  await audit(ctx, {
    orgId,
    actorUserId,
    action: "evidence.kept.delete",
    targetType: "kept_artifact",
    targetId: id,
  });
}

async function getRow(ctx: AppContext, orgId: string, id: string) {
  const row = await ctx.db
    .select()
    .from(evidence)
    .where(and(eq(evidence.id, id), eq(evidence.orgId, orgId)))
    .get();
  if (!row) throw notFound("Evidence");
  assertOrgKey(orgId, row.r2Key);
  return row;
}

export async function downloadEvidence(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  id: string,
) {
  const row = await getRow(ctx, orgId, id);
  const obj = await ctx.files.get(row.r2Key);
  if (!obj) throw notFound("Evidence file");
  await audit(ctx, {
    orgId,
    actorUserId,
    action: "evidence.download",
    targetType: "evidence",
    targetId: id,
  });
  return { row, body: obj.body };
}

export async function deleteEvidence(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  id: string,
) {
  const row = await getRow(ctx, orgId, id);
  // Links first: the file may also serve other requirements and the ISO 9001 checklist.
  await ctx.db
    .delete(controlEvidenceLink)
    .where(and(eq(controlEvidenceLink.orgId, orgId), eq(controlEvidenceLink.evidenceId, id)));
  await unlinkEvidenceEverywhere(ctx, orgId, id);
  // And any service provider whose service description or CRM it was.
  await unlinkProviderEvidence(ctx, orgId, id);
  // And the asset inventory, if it was the network diagram.
  await unlinkNetworkDiagram(ctx, orgId, id);
  // And any controlled document whose controlled copy it was (the history keeps its name and hash).
  await unlinkDocumentEvidence(ctx, orgId, id);
  await ctx.files.delete(row.r2Key);
  await ctx.db.delete(evidence).where(and(eq(evidence.id, id), eq(evidence.orgId, orgId)));
  await audit(ctx, {
    orgId,
    actorUserId,
    action: "evidence.delete",
    targetType: "evidence",
    targetId: id,
  });
}
