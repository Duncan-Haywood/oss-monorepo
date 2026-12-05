// RFQ intake: pasted email text + uploaded files -> stored RFQ; LLM extraction -> verified,
// estimator-editable parts. Every query is scoped by orgId; R2 keys start with orgs/{orgId}/.

import type { RfqDetailDto } from "@shared/api";
import {
  CONTROLLED_RULES_NOTE,
  type ControlledSource,
  hasStopMark,
  scanControlledData,
} from "@shared/controlled-data";
import { drawingSizesFromText } from "@shared/drawing-sizes";
import {
  llmExtractionSchema,
  matchFinishingOps,
  matchMaterial,
  normalize,
  verifyExtraction,
} from "@shared/extraction";
import { draftCharacteristics, form3Csv } from "@shared/fai-characteristics";
import {
  addedNumbers,
  buildRows,
  type FaiEntry,
  type FaiSaveInput,
  type FaiSheetDto,
  MAX_PARTS,
  summarise,
  summariseParts,
} from "@shared/fai-results";
import type { CadUnit } from "@shared/geometry";
import { countPdfPages, filePages, rfqUnitsForPages } from "@shared/pdf-pages";
import { readRfqByRules } from "@shared/rule-reader";
import { SAMPLE_SUBJECT, sampleRfqText } from "@shared/sample-rfq";
import { sinceLastRead } from "@shared/since-read";
import { shopDay } from "@shared/time-zone";
import { uploadMimeType } from "@shared/upload-pages";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { AppContext } from "../../context";
import {
  faiInspections,
  quotes,
  rfqCounts,
  rfqFiles,
  rfqParts,
  rfqs,
  shopSettings,
} from "../../db/schema";
import { AppError, badRequest, conflict, notFound } from "../../lib/errors";
import { sha256Hex } from "../../lib/hash";
import { newId } from "../../lib/ids";
import { isCadFile, isMeasuredCadFile } from "../../ports/geometry";
import { notifyAllowanceUsage } from "../allowance-notice";
import { claimRfqRead, orgPlan, usage } from "../billing";
import { getRateCardDto, getSettings, loadRateCard } from "../ratecard";
import { balloonOptions, drawingZones, scannedDrawing } from "./balloons";
import { RFQ_EXTRACT_SYSTEM, rfqExtractPrompt } from "./prompts";

/** The first warning on an RFQ the rule reader read, so nobody takes it for an AI read. */
export const RULES_NOTE =
  "Read by rules, not AI (AI reading is not switched on): only labelled lines such as " +
  '"Part number:", "Qty:" and "Material:", tables with a header row, numbered or bulleted lines ' +
  'that start with a part number ("1) BRK-1001 Rev B, Qty 25"), and lines like "25 pcs of ' +
  'BRK-1001" are read. Check every field against the RFQ and fill in the rest.';

export const MAX_FILE_BYTES = 15 * 1024 * 1024;
export const MAX_FILES = 10;
/**
 * CAD files up to this size are measured inside the upload request; larger STEP and DXF files are
 * stored at once and measured on request (`measureFile`, one file per request). Parsing is CPU and
 * memory inside the request, and an RFQ upload may carry up to MAX_FILES files. Timed in workerd on
 * 15 real STEP files from 0.4 to 12.9 MB (2026-11-27, docs/GEOMETRY-LIMITS.md): 0.03 to 0.19 ms per
 * KB, so ten 1 MB files stay under 2 s of the Worker's 30 s CPU limit. A request that runs out of
 * CPU or memory fails whole, so a slow STEP must never be able to fail the upload.
 */
export const INLINE_GEOMETRY_MAX_BYTES = 1024 * 1024;
/**
 * The largest CAD file measured at all. Memory, not CPU, is the limit: a Worker isolate has 128 MB,
 * and measuring a STEP holds its text, the parsed instances and the sampled edges at once. On 12
 * real files every one up to 6 MB measured in at most 78 MB of V8 heap, while an 8 MB and a 12.9 MB
 * file needed 124 and 132 MB, which with the app's own heap and the file's bytes cannot fit
 * (docs/GEOMETRY-LIMITS.md). A file over this is stored and marked TOO_LARGE_TO_MEASURE at upload,
 * never offered "Measure" (a request killed for memory could not record that it failed, so the
 * button would fail on every click).
 */
export const MAX_MEASURE_BYTES = 6 * 1024 * 1024;
/** Characters of RFQ text sent to the model (drawings can be long; title blocks come first). */
export const MAX_SOURCE_CHARS = 60_000;

const DOC_MIMES = new Set([
  "application/pdf",
  "text/plain",
  "text/markdown",
  "text/csv",
  "image/png",
  "image/jpeg",
]);

export interface UploadedFile {
  name: string;
  type: string;
  bytes: ArrayBuffer;
}

export async function createRfq(
  ctx: AppContext,
  orgId: string,
  userId: string,
  input: { subject?: string | undefined; bodyText: string; files: UploadedFile[] },
) {
  if (!input.bodyText.trim() && input.files.length === 0) {
    throw badRequest("Paste the RFQ email or upload at least one file");
  }
  if (input.files.length > MAX_FILES) throw badRequest(`At most ${MAX_FILES} files per RFQ`);
  for (const f of input.files) {
    if (f.bytes.byteLength > MAX_FILE_BYTES) throw badRequest(`${f.name} is larger than 15 MB`);
    if (f.bytes.byteLength === 0) throw badRequest(`${f.name} is empty`);
    const mime = mimeOf(f);
    if (!DOC_MIMES.has(mime) && !isCadFile(f.name)) {
      throw badRequest(`${f.name}: upload PDF drawings, text, images or CAD files`);
    }
  }
  const rfqId = newId("rfq");
  await ctx.db.insert(rfqs).values({
    id: rfqId,
    orgId,
    subject: input.subject?.trim() || null,
    bodyText: input.bodyText,
    createdBy: userId,
  });
  for (const f of input.files) await addFile(ctx, orgId, rfqId, f);
  return getRfq(ctx, orgId, rfqId);
}

/**
 * The sample RFQ (shared/sample-rfq.ts) for a shop with nothing to quote yet: invented customer and
 * parts, read at once by the rule reader (no model call, none of the allowance), so the estimator
 * lands on parts ready to quote. One per shop: asking again opens the one that exists.
 */
export async function createSampleRfq(ctx: AppContext, orgId: string, userId: string) {
  const existing = await ctx.db
    .select({ id: rfqs.id })
    .from(rfqs)
    .where(and(eq(rfqs.orgId, orgId), eq(rfqs.isSample, true)))
    .get();
  if (existing) return getRfq(ctx, orgId, existing.id);
  const settings = await getSettings(ctx, orgId);
  const rfqId = newId("rfq");
  await ctx.db.insert(rfqs).values({
    id: rfqId,
    orgId,
    subject: SAMPLE_SUBJECT,
    bodyText: sampleRfqText(shopDay(ctx.now(), settings.timeZone)),
    isSample: true,
    createdBy: userId,
  });
  ctx.logger.info("rfq.sample_created", { orgId, rfqId });
  return extractRfq(ctx, orgId, rfqId);
}

/**
 * Removes the sample RFQ and every quote made from it (their lines, emails, links and jobs go with
 * them). Only a sample can be removed; a real RFQ is kept as the shop's record. When no quote is
 * left, quote numbering starts again where a new shop's does, so the first real quote is not
 * numbered after the sample's.
 */
export async function removeSampleRfq(ctx: AppContext, orgId: string, rfqId: string) {
  const row = await getRfqRow(ctx, orgId, rfqId);
  if (!row.isSample) throw conflict("Only the sample RFQ can be removed");
  await ctx.db.batch([
    ctx.db.delete(quotes).where(and(eq(quotes.orgId, orgId), eq(quotes.rfqId, rfqId))),
    ctx.db.delete(rfqs).where(and(eq(rfqs.orgId, orgId), eq(rfqs.id, rfqId))),
    ctx.db
      .update(shopSettings)
      .set({ nextQuoteNumber: 1001 })
      .where(
        and(
          eq(shopSettings.orgId, orgId),
          sql`not exists (select 1 from ${quotes} where ${quotes.orgId} = ${orgId})`,
        ),
      ),
  ]);
  ctx.logger.info("rfq.sample_removed", { orgId, rfqId });
}

/**
 * Refuses to send a quote made from the sample RFQ anywhere outside the app (its email, a follow-up,
 * a QuickBooks invoice): its customer is invented and must not reach a mailbox or the shop's books.
 */
export async function assertNotSampleQuote(
  ctx: AppContext,
  orgId: string,
  rfqId: string | null,
  action: "emailed" | "sent to QuickBooks" = "emailed",
) {
  if (!rfqId) return;
  const row = await ctx.db
    .select({ isSample: rfqs.isSample })
    .from(rfqs)
    .where(and(eq(rfqs.orgId, orgId), eq(rfqs.id, rfqId)))
    .get();
  if (row?.isSample) {
    throw conflict(
      `This quote is from the sample RFQ, whose customer is invented, so it is not ${action}. Download the PDF to see what a customer gets.`,
    );
  }
}

/** Whether intake can store this file (the same rule as an upload in the app). */
export function isAcceptedFile(f: Pick<UploadedFile, "name" | "type">): boolean {
  return DOC_MIMES.has(mimeOf(f)) || isCadFile(f.name);
}

/**
 * An RFQ that arrived by email (services/inbound): stored without an AI read, so a stranger who
 * learns the address cannot spend the shop's allowance. Files are already filtered by the caller.
 */
export async function createEmailedRfq(
  ctx: AppContext,
  orgId: string,
  input: {
    subject: string | null;
    bodyText: string;
    fromAddress: string | null;
    messageId: string | null;
    threadReferences?: string | null;
    intakeNotes: string[];
    files: UploadedFile[];
  },
) {
  const rfqId = newId("rfq");
  await ctx.db.insert(rfqs).values({
    id: rfqId,
    orgId,
    source: "email",
    subject: input.subject?.trim().slice(0, 300) || null,
    bodyText: input.bodyText,
    fromAddress: input.fromAddress,
    messageId: input.messageId,
    threadReferences: input.threadReferences ?? null,
    intakeNotes: input.intakeNotes,
    createdBy: null,
  });
  for (const f of input.files.slice(0, MAX_FILES)) await addFile(ctx, orgId, rfqId, f);
  return rfqId;
}

/**
 * A later email in an emailed RFQ's thread (services/inbound, `threadParent`): the model or drawing
 * the customer sends after the RFQ, and what they wrote above the quoted message ("qty is now 200").
 * Files are stored on that RFQ, linked to its parts by the same rule as an upload. The new text is
 * added to the end of the RFQ's email text under a "Later email" line, so the estimator sees it and
 * the next extraction ("Extract with AI" or "Re-extract") reads it. Both are noted under the RFQ's intake notes. A file the RFQ
 * already holds (same bytes) and text it already ends with are skipped, so a second delivery of the
 * same reply adds nothing. Returns what was added and the names left out for lack of room.
 */
export async function addFollowUp(
  ctx: AppContext,
  orgId: string,
  rfqId: string,
  input: {
    fromAddress: string | null;
    files: UploadedFile[];
    /** The reply's own new text (shared/reply-text.ts `newReplyText`); empty for none. */
    replyText?: string;
    /** Characters the RFQ's email text may grow to; the rest of the reply is cut and noted. */
    maxBodyChars?: number;
    intakeNotes: string[];
  },
): Promise<{ added: string[]; full: string[]; textAdded: boolean; wasExtracted: boolean }> {
  const row = await getRfqRow(ctx, orgId, rfqId);
  const existing = await ctx.db
    .select({ sha256: rfqFiles.sha256 })
    .from(rfqFiles)
    .where(and(eq(rfqFiles.orgId, orgId), eq(rfqFiles.rfqId, rfqId)))
    .all();
  const held = new Set(existing.map((e) => e.sha256));
  const fresh: UploadedFile[] = [];
  for (const f of input.files) {
    const hash = await sha256Hex(f.bytes);
    if (held.has(hash)) continue;
    held.add(hash);
    fresh.push(f);
  }
  const room = Math.max(0, MAX_FILES - existing.length);
  const take = fresh.slice(0, room);
  const full = fresh.slice(room).map((f) => f.name);
  const ids: string[] = [];
  for (const f of take) ids.push(await addFile(ctx, orgId, rfqId, f));
  const added = take.map((f) => f.name);

  const who = input.fromAddress ? ` from ${input.fromAddress}` : "";
  // The reply's text, once: a redelivery finds the body already holding it.
  const reply = (input.replyText ?? "").trim();
  let bodyText = row.bodyText;
  let textAdded = false;
  let textCut = false;
  if (reply && !bodyText.includes(reply)) {
    const header = `--- Later email in this thread${who} ---`;
    const sep = bodyText.trim() ? "\n\n" : "";
    const limit = input.maxBodyChars ?? Number.POSITIVE_INFINITY;
    const roomChars = limit - bodyText.length - sep.length - header.length - 1;
    if (roomChars > 0) {
      const kept = reply.slice(0, roomChars);
      textCut = kept.length < reply.length;
      bodyText = `${bodyText}${sep}${header}\n${kept}`;
      textAdded = true;
    } else {
      textCut = true;
    }
  }

  if (added.length > 0 || full.length > 0 || textAdded || textCut) {
    const notes = [...row.intakeNotes];
    const what = [
      ...(added.length > 0 ? [added.join(", ")] : []),
      ...(textAdded ? ["its message (at the end of the email text)"] : []),
    ];
    if (what.length > 0) {
      const reread =
        textAdded && row.status === "extracted" ? " Press Re-extract to include it." : "";
      notes.push(`A later email in this thread${who} added ${what.join(" and ")}.${reread}`);
    }
    if (textCut) {
      notes.push("The later email's text was cut: the RFQ's email text is at its length limit.");
    }
    for (const name of full) {
      notes.push(
        `${name} (a later email in this thread) was not stored: an RFQ holds at most ${MAX_FILES} files.`,
      );
    }
    notes.push(...input.intakeNotes.map((n) => `Later email: ${n}`));
    await ctx.db
      .update(rfqs)
      .set({ intakeNotes: notes.slice(-50), ...(textAdded ? { bodyText } : {}) })
      .where(and(eq(rfqs.orgId, orgId), eq(rfqs.id, rfqId)));
  }
  if (ids.length > 0) await linkPartsToGeometry(ctx, orgId, rfqId, { fileIds: ids });
  ctx.logger.info("inbound.follow_up", {
    orgId,
    rfqId,
    added: added.length,
    full: full.length,
    textAdded,
  });
  return { added, full, textAdded, wasExtracted: row.status === "extracted" };
}

const mimeOf = (f: Pick<UploadedFile, "name" | "type">) => uploadMimeType(f.name, f.type);

async function addFile(
  ctx: AppContext,
  orgId: string,
  rfqId: string,
  f: UploadedFile,
): Promise<string> {
  const id = newId("rfl");
  const mimeType = mimeOf(f);
  const r2Key = `orgs/${orgId}/rfqs/${rfqId}/${id}`;
  await ctx.env.FILES.put(r2Key, f.bytes, { httpMetadata: { contentType: mimeType } });
  let extractedText: string | null = null;
  let conversionError: string | null = null;
  let geometry = null;
  // Pages count toward the plan ("an RFQ counts once per 10 drawing pages"); never guessed.
  const pageCount =
    mimeType === "application/pdf" ? await countPdfPages(new Uint8Array(f.bytes)) : null;
  if (isCadFile(f.name)) {
    // Larger STEP/DXF files wait for "Measure" (geometryPending); the upload never parses them.
    if (isMeasuredCadFile(f.name) && f.bytes.byteLength > MAX_MEASURE_BYTES) {
      conversionError = TOO_LARGE_TO_MEASURE;
    } else if (f.bytes.byteLength <= INLINE_GEOMETRY_MAX_BYTES) {
      try {
        geometry = await ctx.geometry.extract({ name: f.name, bytes: f.bytes });
      } catch (e) {
        ctx.logger.warn("rfq.geometry_failed", {
          rfqId,
          fileId: id,
          error: String(e).slice(0, 200),
        });
      }
    }
  } else {
    try {
      extractedText = (await ctx.converter.toMarkdown({ name: f.name, mimeType, bytes: f.bytes }))
        .markdown;
    } catch (e) {
      conversionError = e instanceof Error ? e.message.slice(0, 300) : "Could not read this file";
    }
  }
  await ctx.db.insert(rfqFiles).values({
    id,
    orgId,
    rfqId,
    r2Key,
    fileName: f.name.slice(0, 200),
    mimeType,
    sizeBytes: f.bytes.byteLength,
    sha256: await sha256Hex(f.bytes),
    extractedText,
    pageCount,
    conversionError,
    geometry,
  });
  return id;
}

export async function addFiles(
  ctx: AppContext,
  orgId: string,
  rfqId: string,
  files: UploadedFile[],
) {
  await getRfqRow(ctx, orgId, rfqId);
  const existing = await ctx.db
    .select({ id: rfqFiles.id })
    .from(rfqFiles)
    .where(and(eq(rfqFiles.orgId, orgId), eq(rfqFiles.rfqId, rfqId)))
    .all();
  if (existing.length + files.length > MAX_FILES)
    throw badRequest(`At most ${MAX_FILES} files per RFQ`);
  for (const f of files) {
    if (f.bytes.byteLength > MAX_FILE_BYTES) throw badRequest(`${f.name} is larger than 15 MB`);
    if (!DOC_MIMES.has(mimeOf(f)) && !isCadFile(f.name)) {
      throw badRequest(`${f.name}: upload PDF drawings, text, images or CAD files`);
    }
  }
  const added: string[] = [];
  for (const f of files) added.push(await addFile(ctx, orgId, rfqId, f));
  // A STEP/DXF added after the parts were entered (by hand, or extracted before the file came)
  // reaches the parts it names, by the same rule as extraction.
  await linkPartsToGeometry(ctx, orgId, rfqId, { fileIds: added });
  return getRfq(ctx, orgId, rfqId);
}

async function getRfqRow(ctx: AppContext, orgId: string, rfqId: string) {
  const row = await ctx.db
    .select()
    .from(rfqs)
    .where(and(eq(rfqs.id, rfqId), eq(rfqs.orgId, orgId)))
    .get();
  if (!row) throw notFound("RFQ");
  return row;
}

export async function listRfqs(ctx: AppContext, orgId: string, status?: string) {
  const rows = await ctx.db
    .select()
    .from(rfqs)
    .where(
      status
        ? and(eq(rfqs.orgId, orgId), eq(rfqs.status, status as typeof rfqs.$inferSelect.status))
        : eq(rfqs.orgId, orgId),
    )
    .orderBy(desc(rfqs.createdAt))
    .limit(200)
    .all();
  return rows.map(rfqDto);
}

function rfqDto(r: typeof rfqs.$inferSelect) {
  return {
    id: r.id,
    status: r.status,
    subject: r.subject,
    customerCompany: r.customerCompany,
    customerContact: r.customerContact,
    customerEmail: r.customerEmail,
    bodyText: r.bodyText,
    missingInfo: r.missingInfo,
    extractionWarnings: r.extractionWarnings,
    source: r.source,
    isSample: r.isSample,
    fromAddress: r.fromAddress,
    intakeNotes: r.intakeNotes,
    extractedAt: r.extractedAt?.toISOString() ?? null,
    createdAt: r.createdAt.toISOString(),
  };
}

function partDto(p: typeof rfqParts.$inferSelect) {
  const { orgId: _o, rfqId: _r, createdAt: _c, updatedAt: _u, ...rest } = p;
  return rest;
}

export async function getRfq(ctx: AppContext, orgId: string, rfqId: string): Promise<RfqDetailDto> {
  const row = await getRfqRow(ctx, orgId, rfqId);
  const [files, parts, qs, counted] = await Promise.all([
    ctx.db
      .select()
      .from(rfqFiles)
      .where(and(eq(rfqFiles.orgId, orgId), eq(rfqFiles.rfqId, rfqId)))
      .orderBy(asc(rfqFiles.createdAt))
      .all(),
    ctx.db
      .select()
      .from(rfqParts)
      .where(and(eq(rfqParts.orgId, orgId), eq(rfqParts.rfqId, rfqId)))
      .orderBy(asc(rfqParts.position), asc(rfqParts.createdAt))
      .all(),
    ctx.db
      .select({ id: quotes.id })
      .from(quotes)
      .where(and(eq(quotes.orgId, orgId), eq(quotes.rfqId, rfqId)))
      .all(),
    ctx.db
      .select({ n: sql<number>`coalesce(sum(${rfqCounts.units}), 0)` })
      .from(rfqCounts)
      .where(and(eq(rfqCounts.orgId, orgId), eq(rfqCounts.rfqId, rfqId)))
      .get(),
  ]);
  const pages = files.reduce((n, f) => n + filePages({ ...f, isCad: isCadFile(f.fileName) }), 0);
  return {
    ...rfqDto(row),
    files: files.map((f) => ({
      id: f.id,
      fileName: f.fileName,
      mimeType: f.mimeType,
      sizeBytes: f.sizeBytes,
      hasText: !!f.extractedText?.trim(),
      pageCount: f.pageCount,
      conversionError: f.conversionError,
      geometry: f.geometry ?? null,
      drawingSizes:
        f.mimeType === "application/pdf" && f.extractedText
          ? drawingSizesFromText(f.extractedText)
          : [],
      geometryPending: geometryPending(f),
      createdAt: f.createdAt.toISOString(),
    })),
    allowance: { pages, units: rfqUnitsForPages(pages), counted: Number(counted?.n ?? 0) },
    reader: ctx.rfqReader,
    controlled: scanControlledData(controlledSources(row, files)),
    parts: parts.map(partDto),
    quoteIds: qs.map((q) => q.id),
    sinceRead: sinceLastRead({
      extractedAt: row.extractedAt,
      readBodyChars: row.readBodyChars,
      bodyText: row.bodyText,
      files,
      parts,
    }),
  };
}

/** The subject, email text and each file's text, as the controlled-data scan reads them. */
export function controlledSources(
  rfq: { subject: string | null; bodyText: string },
  files: { id: string; fileName: string; extractedText: string | null }[],
): ControlledSource[] {
  return [
    { kind: "subject", name: "Subject", text: rfq.subject },
    { kind: "body", name: "Email text", text: rfq.bodyText },
    ...files.map((f) => ({
      kind: "file" as const,
      fileId: f.id,
      name: f.fileName,
      text: f.extractedText,
    })),
  ];
}

/** The text the model reads and the verifier checks quotes against. */
export function rfqSourceText(
  rfq: { subject: string | null; bodyText: string },
  files: { fileName: string; extractedText: string | null }[],
): string {
  const parts: string[] = [];
  if (rfq.subject) parts.push(`Subject: ${rfq.subject}`);
  if (rfq.bodyText.trim()) parts.push(rfq.bodyText.trim());
  for (const f of files) {
    if (f.extractedText?.trim()) {
      parts.push(`--- Attachment: ${f.fileName} ---\n${f.extractedText.trim()}`);
    }
  }
  return parts.join("\n\n").slice(0, MAX_SOURCE_CHARS);
}

/**
 * Run the LLM extractor, verify every value against the RFQ text, and replace the unconfirmed
 * extracted parts. Confirmed parts and parts the estimator added by hand are kept.
 */
export async function extractRfq(ctx: AppContext, orgId: string, rfqId: string) {
  const rfq = await getRfqRow(ctx, orgId, rfqId);
  const files = await ctx.db
    .select()
    .from(rfqFiles)
    .where(and(eq(rfqFiles.orgId, orgId), eq(rfqFiles.rfqId, rfqId)))
    .all();
  const source = rfqSourceText(rfq, files);
  if (!source.trim()) {
    throw new AppError(422, "no_text", "This RFQ has no readable text to extract from");
  }
  // Without an AI key the rule reader reads the RFQ (src/shared/rule-reader.ts): no model, no cost,
  // so it uses none of the plan's allowance. The first AI read counts against the plan's monthly RFQ
  // allowance; a failed read gives it back.
  // A CUI or export-control marking keeps the RFQ away from the model: the rule reader reads it
  // here, with no third party, and the page asks the shop to remove the marked text
  // (src/shared/controlled-data.ts; Terms, "Controlled data").
  const controlled =
    ctx.rfqReader !== "rules" && hasStopMark(scanControlledData(controlledSources(rfq, files)));
  // The sample RFQ is written for the rule reader and never costs a model call or allowance.
  const byRules = ctx.rfqReader === "rules" || controlled || rfq.isSample;
  const count = byRules
    ? { release: async () => {}, units: 0, pages: 0 }
    : await claimRfqRead(ctx, orgId, rfqId);
  const { data } = byRules
    ? { data: readRfqByRules(source) }
    : await ctx.llm
        .generateStructured({
          purpose: "rfq.extract",
          orgId,
          system: RFQ_EXTRACT_SYSTEM,
          context: source,
          prompt: rfqExtractPrompt(),
          schema: llmExtractionSchema,
          effort: "medium",
          maxTokens: 8000,
        })
        .catch(async (e: unknown) => {
          await count.release();
          throw e;
        });
  const verified = verifyExtraction(data, source);
  if (byRules && !rfq.isSample) {
    verified.warnings.unshift(controlled ? CONTROLLED_RULES_NOTE : RULES_NOTE);
  }
  // Suggestions only from active rate-card rows; the estimator confirms each choice.
  const card = await getRateCardDto(ctx, orgId);
  const activeMaterials = card.materials.filter((m) => m.active);
  const activeFinishing = card.finishingOps.filter((f) => f.active);
  const geometryFiles = files.filter((f) => f.geometry);

  // Unconfirmed extracted parts are replaced; confirmed and hand-entered parts are kept.
  const existing = await ctx.db
    .select({
      id: rfqParts.id,
      position: rfqParts.position,
      origin: rfqParts.origin,
      confirmed: rfqParts.confirmed,
    })
    .from(rfqParts)
    .where(and(eq(rfqParts.orgId, orgId), eq(rfqParts.rfqId, rfqId)))
    .all();
  const stale = existing.filter((p) => p.origin === "llm" && !p.confirmed);
  const staleIds = new Set(stale.map((s) => s.id));
  let position =
    Math.max(-1, ...existing.filter((k) => !staleIds.has(k.id)).map((k) => k.position)) + 1;

  const stmts = [];
  if (staleIds.size > 0) {
    stmts.push(
      ctx.db.delete(rfqParts).where(
        and(
          eq(rfqParts.orgId, orgId),
          inArray(rfqParts.id, [...staleIds]),
          // A part confirmed while the model was running is kept.
          eq(rfqParts.origin, "llm"),
          eq(rfqParts.confirmed, false),
        ),
      ),
    );
  }
  for (const p of verified.parts) {
    const geometryFile = geometryFileFor(p.partNumber, geometryFiles, verified.parts.length);
    stmts.push(
      ctx.db.insert(rfqParts).values({
        id: newId("prt"),
        orgId,
        rfqId,
        position: position++,
        partNumber: p.partNumber,
        revision: p.revision,
        description: p.description,
        materialText: p.materialText,
        materialId: matchMaterial(p.materialText, activeMaterials),
        quantities: p.quantities,
        tolerances: p.tolerances,
        finishText: p.finishText,
        finishingOpIds: matchFinishingOps(p.finishText, activeFinishing),
        dueDate: p.dueDate,
        sources: p.sources,
        origin: "llm",
        confirmed: false,
        geometryFileId: geometryFile?.id ?? null,
      }),
    );
  }
  stmts.push(
    ctx.db
      .update(rfqs)
      .set({
        status: rfq.status === "new" ? "extracted" : rfq.status,
        customerCompany: rfq.customerCompany ?? verified.customer.company,
        customerContact: rfq.customerContact ?? verified.customer.contactName,
        customerEmail: rfq.customerEmail ?? verified.customer.email,
        missingInfo: verified.missingInfo,
        extractionWarnings: verified.warnings,
        extractedAt: ctx.now(),
        // The text this read saw: a later email appended past it shows as new (shared/since-read).
        readBodyChars: rfq.bodyText.length,
      })
      .where(and(eq(rfqs.id, rfqId), eq(rfqs.orgId, orgId))),
  );
  const [first, ...rest] = stmts;
  if (first) await ctx.db.batch([first, ...rest]);
  ctx.logger.info("rfq.extracted", {
    orgId,
    rfqId,
    parts: verified.parts.length,
    warnings: verified.warnings.length,
  });
  // A read that used allowance may cross 80% or 100% of the month's: tell the shop's admins once.
  if (count.units > 0) {
    const [{ plan }, used] = await Promise.all([orgPlan(ctx, orgId), usage(ctx, orgId)]);
    await notifyAllowanceUsage(ctx, orgId, plan, used.rfqsThisMonth, ctx.now());
  }
  return getRfq(ctx, orgId, rfqId);
}

export async function updateRfq(
  ctx: AppContext,
  orgId: string,
  rfqId: string,
  patch: Partial<
    Pick<
      typeof rfqs.$inferInsert,
      "subject" | "customerCompany" | "customerContact" | "customerEmail" | "status"
    >
  >,
) {
  await getRfqRow(ctx, orgId, rfqId);
  if (Object.keys(patch).length > 0) {
    await ctx.db
      .update(rfqs)
      .set(patch)
      .where(and(eq(rfqs.id, rfqId), eq(rfqs.orgId, orgId)));
  }
  return getRfq(ctx, orgId, rfqId);
}

type PartPatch = Partial<
  Omit<typeof rfqParts.$inferInsert, "id" | "orgId" | "rfqId" | "sources" | "origin">
>;

async function assertRateRefs(ctx: AppContext, orgId: string, patch: PartPatch) {
  if (patch.materialId === undefined && patch.finishingOpIds === undefined) return;
  const card = await loadRateCard(ctx, orgId);
  if (patch.materialId && !card.materials.some((m) => m.id === patch.materialId)) {
    throw badRequest("Material is not on your rate card");
  }
  for (const id of patch.finishingOpIds ?? []) {
    if (!card.finishingOps.some((f) => f.id === id)) {
      throw badRequest("Finishing operation is not on your rate card");
    }
  }
}

/** A CAD file the estimator picks for a part must be one of this RFQ's files, and measured. */
async function assertGeometryFile(ctx: AppContext, orgId: string, rfqId: string, patch: PartPatch) {
  if (!patch.geometryFileId) return;
  const f = await ctx.db
    .select({ geometry: rfqFiles.geometry })
    .from(rfqFiles)
    .where(
      and(
        eq(rfqFiles.id, patch.geometryFileId),
        eq(rfqFiles.rfqId, rfqId),
        eq(rfqFiles.orgId, orgId),
      ),
    )
    .get();
  if (!f) throw badRequest("CAD file is not on this RFQ");
  if (!f.geometry) throw badRequest("That CAD file is not measured");
}

export async function addPart(ctx: AppContext, orgId: string, rfqId: string, patch: PartPatch) {
  await getRfqRow(ctx, orgId, rfqId);
  await assertRateRefs(ctx, orgId, patch);
  await assertGeometryFile(ctx, orgId, rfqId, patch);
  const existing = await ctx.db
    .select({ position: rfqParts.position })
    .from(rfqParts)
    .where(and(eq(rfqParts.orgId, orgId), eq(rfqParts.rfqId, rfqId)))
    .all();
  const id = newId("prt");
  await ctx.db.insert(rfqParts).values({
    ...patch,
    id,
    orgId,
    rfqId,
    position: Math.max(-1, ...existing.map((e) => e.position)) + 1,
    origin: "user",
  });
  if (patch.geometryFileId === undefined) {
    await linkPartsToGeometry(ctx, orgId, rfqId, { partIds: [id] });
  }
  return getRfq(ctx, orgId, rfqId);
}

export async function updatePart(
  ctx: AppContext,
  orgId: string,
  rfqId: string,
  partId: string,
  patch: PartPatch,
) {
  await assertRateRefs(ctx, orgId, patch);
  await assertGeometryFile(ctx, orgId, rfqId, patch);
  if (Object.keys(patch).length === 0) return getRfq(ctx, orgId, rfqId);
  const before = await ctx.db
    .select({ partNumber: rfqParts.partNumber })
    .from(rfqParts)
    .where(and(eq(rfqParts.id, partId), eq(rfqParts.rfqId, rfqId), eq(rfqParts.orgId, orgId)))
    .get();
  const res = await ctx.db
    .update(rfqParts)
    .set(patch)
    .where(and(eq(rfqParts.id, partId), eq(rfqParts.rfqId, rfqId), eq(rfqParts.orgId, orgId)))
    .returning({ id: rfqParts.id });
  if (res.length === 0) throw notFound("Part");
  // A part number typed (or changed) by hand finds its measured STEP/DXF, unless the estimator chose
  // the file, or none, in this same save; an unchanged number leaves an earlier "none" alone.
  if (
    patch.partNumber !== undefined &&
    patch.partNumber !== before?.partNumber &&
    patch.geometryFileId === undefined
  ) {
    await linkPartsToGeometry(ctx, orgId, rfqId, { partIds: [partId] });
  }
  return getRfq(ctx, orgId, rfqId);
}

export async function deletePart(ctx: AppContext, orgId: string, rfqId: string, partId: string) {
  const res = await ctx.db
    .delete(rfqParts)
    .where(and(eq(rfqParts.id, partId), eq(rfqParts.rfqId, rfqId), eq(rfqParts.orgId, orgId)))
    .returning({ id: rfqParts.id });
  if (res.length === 0) throw notFound("Part");
  return getRfq(ctx, orgId, rfqId);
}

/**
 * Remove one file from an RFQ: its stored bytes, its row (first-article sheets made from it go with
 * it) and any part's link to it as the geometry source. For a file the shop should not have
 * uploaded (a CUI or export-control marking, src/shared/controlled-data.ts) or simply the wrong
 * one. Quotes already made keep their own figures.
 */
export async function deleteRfqFile(ctx: AppContext, orgId: string, rfqId: string, fileId: string) {
  await getRfqRow(ctx, orgId, rfqId);
  const f = await ctx.db
    .select({ id: rfqFiles.id, r2Key: rfqFiles.r2Key })
    .from(rfqFiles)
    .where(and(eq(rfqFiles.id, fileId), eq(rfqFiles.rfqId, rfqId), eq(rfqFiles.orgId, orgId)))
    .get();
  if (!f) throw notFound("File");
  if (!f.r2Key.startsWith(`orgs/${orgId}/`)) throw conflict("File key outside the tenant prefix");
  await ctx.env.FILES.delete(f.r2Key);
  await ctx.db.batch([
    ctx.db
      .update(rfqParts)
      .set({ geometryFileId: null })
      .where(
        and(
          eq(rfqParts.orgId, orgId),
          eq(rfqParts.rfqId, rfqId),
          eq(rfqParts.geometryFileId, fileId),
        ),
      ),
    ctx.db.delete(rfqFiles).where(and(eq(rfqFiles.id, fileId), eq(rfqFiles.orgId, orgId))),
  ]);
  ctx.logger.info("rfq.file_deleted", { orgId, rfqId, fileId });
  return getRfq(ctx, orgId, rfqId);
}

/** Clear an RFQ's email text (the subject and parts stay), for text that should not be here. */
export async function clearRfqBodyText(ctx: AppContext, orgId: string, rfqId: string) {
  const row = await getRfqRow(ctx, orgId, rfqId);
  await ctx.db
    .update(rfqs)
    .set({ bodyText: "", ...(row.readBodyChars != null ? { readBodyChars: 0 } : {}) })
    .where(and(eq(rfqs.id, rfqId), eq(rfqs.orgId, orgId)));
  ctx.logger.info("rfq.body_cleared", { orgId, rfqId });
  return getRfq(ctx, orgId, rfqId);
}

/**
 * The measured CAD file a part's geometry comes from: the first whose name contains the part
 * number, else the only measured file when the RFQ has a single part. Null when neither holds.
 */
export function geometryFileFor<F extends { fileName: string }>(
  partNumber: string | null,
  geometryFiles: readonly F[],
  partCount: number,
): F | null {
  const named = partNumber
    ? geometryFiles.find((f) => normalize(f.fileName).includes(normalize(partNumber)))
    : undefined;
  return (
    named ?? (partCount === 1 && geometryFiles.length === 1 ? (geometryFiles[0] ?? null) : null)
  );
}

/**
 * Link the RFQ's parts that have no CAD file yet to their measured file, by `geometryFileFor` (the
 * rule extraction uses). `partIds` limits which parts are looked at, `fileIds` which files may be
 * linked. A part that already has a file is never changed, so an estimator's choice stands.
 */
export async function linkPartsToGeometry(
  ctx: AppContext,
  orgId: string,
  rfqId: string,
  only: { partIds?: readonly string[]; fileIds?: readonly string[] },
) {
  const [files, parts] = await Promise.all([
    ctx.db
      .select({ id: rfqFiles.id, fileName: rfqFiles.fileName, geometry: rfqFiles.geometry })
      .from(rfqFiles)
      .where(and(eq(rfqFiles.orgId, orgId), eq(rfqFiles.rfqId, rfqId)))
      .orderBy(asc(rfqFiles.createdAt))
      .all(),
    ctx.db
      .select({
        id: rfqParts.id,
        partNumber: rfqParts.partNumber,
        geometryFileId: rfqParts.geometryFileId,
      })
      .from(rfqParts)
      .where(and(eq(rfqParts.orgId, orgId), eq(rfqParts.rfqId, rfqId)))
      .all(),
  ]);
  const measured = files.filter((x) => x.geometry);
  if (measured.length === 0) return;
  const byFile = new Map<string, string[]>();
  for (const p of parts) {
    if (p.geometryFileId) continue;
    if (only.partIds && !only.partIds.includes(p.id)) continue;
    const file = geometryFileFor(p.partNumber, measured, parts.length);
    if (!file || (only.fileIds && !only.fileIds.includes(file.id))) continue;
    byFile.set(file.id, [...(byFile.get(file.id) ?? []), p.id]);
  }
  for (const [fileId, partIds] of byFile) {
    await ctx.db
      .update(rfqParts)
      .set({ geometryFileId: fileId })
      .where(
        and(
          eq(rfqParts.orgId, orgId),
          eq(rfqParts.rfqId, rfqId),
          inArray(rfqParts.id, partIds),
          isNull(rfqParts.geometryFileId),
        ),
      );
  }
}

/** A STEP/DXF file left unmeasured at upload because of its size, and not yet tried since. */
export function geometryPending(f: {
  fileName: string;
  sizeBytes: number;
  geometry: unknown;
  conversionError: string | null;
}): boolean {
  return (
    isMeasuredCadFile(f.fileName) &&
    f.sizeBytes > INLINE_GEOMETRY_MAX_BYTES &&
    f.sizeBytes <= MAX_MEASURE_BYTES &&
    !f.geometry &&
    !f.conversionError
  );
}

/** Stored at upload on a CAD file over MAX_MEASURE_BYTES; the file itself is kept for download. */
export const TOO_LARGE_TO_MEASURE =
  "Over 6 MB, too large to measure here; enter the blank size and operations by hand, or send the part on its own, without the assembly or PMI, which is usually smaller";

/** Stored on a file whose measuring was tried and gave nothing (so "Measure" is not offered again). */
export const MEASURE_FAILED =
  "Could not measure this CAD file; enter the blank size and operations by hand";

/**
 * Measure one CAD file that was too large to measure at upload, in a request of its own: if it runs
 * out of CPU, only this request fails and the file stays pending. On success, parts of the RFQ with
 * no geometry yet are linked to it by the same rule as extraction, so a quote made afterwards gets
 * the CAD suggestions (a quote that already exists is not changed).
 */
export async function measureFile(ctx: AppContext, orgId: string, rfqId: string, fileId: string) {
  const f = await ctx.db
    .select()
    .from(rfqFiles)
    .where(and(eq(rfqFiles.id, fileId), eq(rfqFiles.rfqId, rfqId), eq(rfqFiles.orgId, orgId)))
    .get();
  if (!f) throw notFound("File");
  if (!geometryPending(f)) throw conflict("This file is already measured or cannot be measured");
  if (!f.r2Key.startsWith(`orgs/${orgId}/`)) throw conflict("File key outside the tenant prefix");
  const obj = await ctx.env.FILES.get(f.r2Key);
  if (!obj) throw notFound("File");
  let geometry = null;
  try {
    geometry = await ctx.geometry.extract({ name: f.fileName, bytes: await obj.arrayBuffer() });
  } catch (e) {
    ctx.logger.warn("rfq.geometry_failed", { rfqId, fileId, error: String(e).slice(0, 200) });
  }
  await ctx.db
    .update(rfqFiles)
    .set(geometry ? { geometry } : { conversionError: MEASURE_FAILED })
    .where(and(eq(rfqFiles.id, fileId), eq(rfqFiles.orgId, orgId)));
  if (geometry) await linkPartsToGeometry(ctx, orgId, rfqId, { fileIds: [fileId] });
  return getRfq(ctx, orgId, rfqId);
}

/**
 * The estimator says which unit a CAD file that states none (an STL, a DXF without $INSUNITS) was
 * drawn in: the file is measured again in that unit and stored with the units marked as chosen, so
 * quotes made afterwards get its blank and roughing suggestions (a quote that already exists is not
 * changed). Choosing again replaces the earlier choice.
 */
export async function setFileUnits(
  ctx: AppContext,
  orgId: string,
  rfqId: string,
  fileId: string,
  units: CadUnit,
) {
  const f = await ctx.db
    .select()
    .from(rfqFiles)
    .where(and(eq(rfqFiles.id, fileId), eq(rfqFiles.rfqId, rfqId), eq(rfqFiles.orgId, orgId)))
    .get();
  if (!f) throw notFound("File");
  if (!f.geometry?.units) throw conflict("This file states its own units, or is not measured");
  if (!f.r2Key.startsWith(`orgs/${orgId}/`)) throw conflict("File key outside the tenant prefix");
  const obj = await ctx.env.FILES.get(f.r2Key);
  if (!obj) throw notFound("File");
  let geometry = null;
  try {
    geometry = await ctx.geometry.extract({
      name: f.fileName,
      bytes: await obj.arrayBuffer(),
      units,
    });
  } catch (e) {
    ctx.logger.warn("rfq.geometry_units_failed", { rfqId, fileId, error: String(e).slice(0, 200) });
  }
  if (!geometry) throw conflict("Could not measure this file again; enter the blank size by hand");
  await ctx.db
    .update(rfqFiles)
    .set({ geometry })
    .where(and(eq(rfqFiles.id, fileId), eq(rfqFiles.orgId, orgId)));
  return getRfq(ctx, orgId, rfqId);
}

export async function getFile(ctx: AppContext, orgId: string, rfqId: string, fileId: string) {
  const f = await ctx.db
    .select()
    .from(rfqFiles)
    .where(and(eq(rfqFiles.id, fileId), eq(rfqFiles.rfqId, rfqId), eq(rfqFiles.orgId, orgId)))
    .get();
  if (!f) throw notFound("File");
  if (!f.r2Key.startsWith(`orgs/${orgId}/`)) throw conflict("File key outside the tenant prefix");
  const obj = await ctx.env.FILES.get(f.r2Key);
  if (!obj) throw notFound("File");
  return { file: f, body: obj.body };
}

/** One drawing file's text, its part and its drafted characteristics; 404 across shops. */
async function loadDrawing(ctx: AppContext, orgId: string, rfqId: string, fileId: string) {
  const f = await ctx.db
    .select({
      fileName: rfqFiles.fileName,
      extractedText: rfqFiles.extractedText,
      mimeType: rfqFiles.mimeType,
      r2Key: rfqFiles.r2Key,
      sizeBytes: rfqFiles.sizeBytes,
      conversionError: rfqFiles.conversionError,
    })
    .from(rfqFiles)
    .where(and(eq(rfqFiles.id, fileId), eq(rfqFiles.rfqId, rfqId), eq(rfqFiles.orgId, orgId)))
    .get();
  if (!f) throw notFound("File");
  // A PDF that read without error but has no text is a scan: it opens with no drafted rows, and
  // the inspector adds each characteristic and clicks its place on the drawing (scannedDrawing).
  const scanned = !f.extractedText?.trim();
  if (scanned && !scannedDrawing(f)) {
    throw badRequest(
      "No text was read from this file (a CAD file, or a file that could not be read), so there is nothing to list.",
    );
  }
  const parts = await ctx.db
    .select({ partNumber: rfqParts.partNumber, revision: rfqParts.revision })
    .from(rfqParts)
    .where(and(eq(rfqParts.rfqId, rfqId), eq(rfqParts.orgId, orgId)))
    .orderBy(asc(rfqParts.position))
    .all();
  const upper = f.fileName.toUpperCase();
  const part =
    parts.find((p) => p.partNumber && upper.includes(p.partNumber.toUpperCase())) ??
    (parts.length === 1 ? parts[0] : undefined);
  const saved = await ctx.db
    .select()
    .from(faiInspections)
    .where(and(eq(faiInspections.fileId, fileId), eq(faiInspections.orgId, orgId)))
    .get();
  return { file: f, part, draft: draftCharacteristics(f.extractedText), saved, scanned };
}

/**
 * A draft AS9102 Form 3 characteristic list for one drawing file, as CSV, read from its text
 * (shared/fai-characteristics.ts). The part number and revision come from the RFQ's part whose
 * number the file name carries, or its only part. Refused when no text was read from the file.
 * Once results are saved on the first article screen, the CSV carries them and each row's verdict.
 */
// csv-safe: form3Csv (shared/fai-characteristics.ts) quotes and defuses every cell it writes.
export async function characteristicsCsv(
  ctx: AppContext,
  orgId: string,
  rfqId: string,
  fileId: string,
): Promise<{ csv: string; fileName: string; count: number }> {
  const { file, part, draft, saved } = await loadDrawing(ctx, orgId, rfqId, fileId);
  const { zones } = await drawingZones(ctx, orgId, file, draft, balloonOptions(draft, saved));
  const header = {
    fileName: file.fileName,
    partNumber: part?.partNumber ?? null,
    revision: part?.revision ?? null,
  };
  const base = file.fileName.replace(/\.[A-Za-z0-9]{1,5}$/, "") || "drawing";
  if (!saved) {
    const csv = form3Csv(draft, header, undefined, undefined, zones);
    return { csv, fileName: `${base}-form3-draft.csv`, count: draft.characteristics.length };
  }
  const parts = saved.parts ?? [];
  const rows = buildRows(draft.characteristics, saved.added, saved.entries, parts);
  const csv = form3Csv(draft, header, rows, summarise(rows), zones, parts);
  return { csv, fileName: `${base}-form3.csv`, count: rows.length };
}

/** The first article screen: the drafted rows, the inspector's added rows, entries and verdicts. */
export async function getFaiSheet(
  ctx: AppContext,
  orgId: string,
  rfqId: string,
  fileId: string,
): Promise<FaiSheetDto> {
  const { file, part, draft, saved, scanned } = await loadDrawing(ctx, orgId, rfqId, fileId);
  const added = saved?.added ?? [];
  const parts = saved?.parts ?? [];
  const rows = buildRows(draft.characteristics, added, saved?.entries ?? {}, parts);
  const places = await drawingZones(ctx, orgId, file, draft, balloonOptions(draft, saved));
  return {
    fileName: file.fileName,
    pdf: file.mimeType === "application/pdf",
    scanned,
    zones: places.zones,
    addedFound: places.found,
    byZone: places.byZone,
    byClick: places.byClick,
    bordersUnread: places.bordersUnread,
    bordersRead: places.bordersRead,
    partNumber: part?.partNumber ?? null,
    revision: part?.revision ?? null,
    general: draft.general.map((g) => g.text),
    truncated: draft.truncated,
    rows,
    added,
    parts,
    summary: summarise(rows),
    partSummaries: summariseParts(rows, parts),
    updatedAt: saved ? saved.updatedAt.toISOString() : null,
  };
}

/**
 * Saves the inspector's entries and added rows for one drawing. Entries for numbers that are
 * neither a drafted row nor an added row are dropped, and empty entries are not kept.
 */
export async function saveFaiSheet(
  ctx: AppContext,
  orgId: string,
  userId: string,
  rfqId: string,
  fileId: string,
  input: FaiSaveInput,
): Promise<FaiSheetDto> {
  const { draft, saved, scanned } = await loadDrawing(ctx, orgId, rfqId, fileId);
  const known = new Set([
    ...draft.characteristics.map((c) => c.no),
    ...addedNumbers(draft.characteristics, input.added.length),
  ]);
  // One serial number means a single part; it is kept as the part's label for Form 1.
  const parts = (input.parts ?? []).map((p) => p.trim()).slice(0, MAX_PARTS);
  if (parts.length === 1 && !parts[0]) parts.length = 0;
  const entries: Record<string, FaiEntry> = {};
  for (const [no, e] of Object.entries(input.entries)) {
    if (!known.has(no)) continue;
    const kept: FaiEntry = {};
    for (const k of ["location", "designator", "result", "tooling", "ncr"] as const) {
      const v = e[k]?.trim();
      if (v) kept[k] = v;
    }
    // Results of parts 2 on: only as many as the sheet has parts, trailing blanks dropped.
    const more = (e.more ?? []).slice(0, Math.max(0, parts.length - 1)).map((m) => m.trim());
    while (more.length && !more[more.length - 1]) more.pop();
    if (more.length && parts.length > 1) kept.more = more;
    // Each part's own nonconformance number: only as many as the sheet has parts.
    const ncrs = (e.partNcr ?? []).slice(0, parts.length).map((m) => m.trim());
    while (ncrs.length && !ncrs[ncrs.length - 1]) ncrs.pop();
    if (ncrs.length && parts.length > 1) kept.partNcr = ncrs;
    if (e.notApplicable) kept.notApplicable = true;
    if (e.at) {
      const r = (v: number) => Math.round(v * 100) / 100;
      kept.at = { page: e.at.page, x: r(e.at.x), y: r(e.at.y) };
    }
    if (Object.keys(kept).length) entries[no] = kept;
  }
  // Border grids read in the browser merge over those saved before, sheet by sheet. A scan keeps
  // none: its grid is read with its rows each time, and its zones go into the rows themselves.
  const grids = scanned ? {} : { ...(saved?.grids ?? {}), ...(input.grids ?? {}) };
  const now = ctx.now();
  await ctx.db
    .insert(faiInspections)
    .values({
      fileId,
      orgId,
      rfqId,
      entries,
      added: input.added,
      parts,
      grids,
      updatedBy: userId,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: faiInspections.fileId,
      set: { entries, added: input.added, parts, grids, updatedBy: userId, updatedAt: now },
    });
  ctx.logger.info("rfq.fai_saved", {
    orgId,
    rfqId,
    fileId,
    entries: Object.keys(entries).length,
    added: input.added.length,
    parts: parts.length,
    grids: Object.keys(grids).length,
  });
  return getFaiSheet(ctx, orgId, rfqId, fileId);
}
