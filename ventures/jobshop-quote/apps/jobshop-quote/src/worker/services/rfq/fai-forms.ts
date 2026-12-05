// First article, part 2b: AS9102 Forms 1 and 2 drafted for one drawing file (shared/fai-forms.ts),
// from the RFQ's part, the shop's name, the RFQ's won quote's PO number, the part's outside-service
// finishing steps (with the vendor and the customer's approval code saved on the rate card) and the
// drawing's text, with the quality person's Form 2 entries (supplier codes, certificate numbers)
// saved per file. Every query is scoped by orgId; another shop's file is a 404.

import { draftCharacteristics } from "@shared/fai-characteristics";
import {
  draftForms,
  type Form2Entry,
  type Form2SaveInput,
  type FormsDraft,
  formsCsv,
  keepForm2Entries,
  withRateCardCodes,
} from "@shared/fai-forms";
import { quoteLabel } from "@shared/quote-label";
import { and, asc, desc, eq, inArray, isNotNull } from "drizzle-orm";
import type { AppContext } from "../../context";
import {
  faiForm2,
  faiInspections,
  finishingOps,
  organization,
  quotes,
  rfqFiles,
  rfqParts,
  shopSettings,
} from "../../db/schema";
import { badRequest, notFound } from "../../lib/errors";
import { scannedDrawing } from "./balloons";

export interface FormsDto extends FormsDraft {
  fileName: string;
  /** Saved Form 2 entries by row key (form2Key), only for rows the draft still has. */
  entries: Record<string, Form2Entry>;
  updatedAt: string | null;
}

async function load(ctx: AppContext, orgId: string, rfqId: string, fileId: string) {
  const f = await ctx.db
    .select({
      fileName: rfqFiles.fileName,
      extractedText: rfqFiles.extractedText,
      mimeType: rfqFiles.mimeType,
      conversionError: rfqFiles.conversionError,
    })
    .from(rfqFiles)
    .where(and(eq(rfqFiles.id, fileId), eq(rfqFiles.rfqId, rfqId), eq(rfqFiles.orgId, orgId)))
    .get();
  if (!f) throw notFound("File");
  // A scanned drawing still gets Form 1 from the RFQ's part, the shop and the won quote, and Form 2
  // from the part's material, finish and outside services; only the drawing's own notes are missing.
  if (!f.extractedText?.trim() && !scannedDrawing(f)) {
    throw badRequest(
      "No text was read from this file (a CAD file, or a file that could not be read), so there is nothing to fill the forms from.",
    );
  }
  const parts = await ctx.db
    .select({
      partNumber: rfqParts.partNumber,
      revision: rfqParts.revision,
      description: rfqParts.description,
      materialText: rfqParts.materialText,
      finishText: rfqParts.finishText,
      finishingOpIds: rfqParts.finishingOpIds,
    })
    .from(rfqParts)
    .where(and(eq(rfqParts.rfqId, rfqId), eq(rfqParts.orgId, orgId)))
    .orderBy(asc(rfqParts.position))
    .all();
  // The same match the Form 3 list uses: the part whose number the file name carries, or the only part.
  const upper = f.fileName.toUpperCase();
  const part =
    parts.find((p) => p.partNumber && upper.includes(p.partNumber.toUpperCase())) ??
    (parts.length === 1 ? parts[0] : undefined);
  // The part's finishing steps the rate card marks as sent out (its own org's rows only).
  const opIds = (part?.finishingOpIds ?? []).slice(0, 100);
  const ops = opIds.length
    ? await ctx.db
        .select({
          id: finishingOps.id,
          name: finishingOps.name,
          vendor: finishingOps.vendor,
          supplierCode: finishingOps.supplierCode,
        })
        .from(finishingOps)
        .where(
          and(
            eq(finishingOps.orgId, orgId),
            inArray(finishingOps.id, opIds),
            eq(finishingOps.outsideService, true),
          ),
        )
        .all()
    : [];
  const outsideServices = opIds.flatMap((id) =>
    ops
      .filter((o) => o.id === id)
      .map((o) => ({ name: o.name, vendor: o.vendor, supplierCode: o.supplierCode })),
  );
  const shop = await ctx.db
    .select({ name: shopSettings.displayName })
    .from(shopSettings)
    .where(eq(shopSettings.orgId, orgId))
    .get();
  const org = shop
    ? null
    : await ctx.db
        .select({ name: organization.name })
        .from(organization)
        .where(eq(organization.id, orgId))
        .get();
  const won = await ctx.db
    .select({ po: quotes.poNumber, n: quotes.quoteNumber, rev: quotes.revNumber })
    .from(quotes)
    .where(
      and(
        eq(quotes.orgId, orgId),
        eq(quotes.rfqId, rfqId),
        eq(quotes.status, "won"),
        isNotNull(quotes.poNumber),
      ),
    )
    .orderBy(desc(quotes.updatedAt))
    .get();
  // The serial numbers listed on the Form 3 screen fill Form 1's Serial Number.
  const sheet = await ctx.db
    .select({ parts: faiInspections.parts })
    .from(faiInspections)
    .where(and(eq(faiInspections.fileId, fileId), eq(faiInspections.orgId, orgId)))
    .get();
  return {
    file: f,
    draft: draftForms({
      serials: sheet?.parts ?? [],
      text: f.extractedText,
      fileName: f.fileName,
      part: part ?? null,
      organizationName: shop?.name ?? org?.name ?? null,
      poNumber: won?.po ?? null,
      quoteLabel: won ? quoteLabel(won.n, won.rev) : null,
      outsideServices,
    }),
  };
}

async function savedEntries(ctx: AppContext, orgId: string, fileId: string) {
  return ctx.db
    .select({ entries: faiForm2.entries, updatedAt: faiForm2.updatedAt })
    .from(faiForm2)
    .where(and(eq(faiForm2.fileId, fileId), eq(faiForm2.orgId, orgId)))
    .get();
}

/** Forms 1 and 2 for the first article screen. */
export async function getFaiForms(
  ctx: AppContext,
  orgId: string,
  rfqId: string,
  fileId: string,
): Promise<FormsDto> {
  const { file, draft } = await load(ctx, orgId, rfqId, fileId);
  const saved = await savedEntries(ctx, orgId, fileId);
  return {
    fileName: file.fileName,
    ...draft,
    // Typed entries, with the rate card's supplier code on a special process row none was typed for.
    entries: withRateCardCodes(draft.form2, keepForm2Entries(draft.form2, saved?.entries ?? {})),
    updatedAt: saved ? saved.updatedAt.toISOString() : null,
  };
}

/**
 * Saves the quality person's Form 2 entries for one drawing. Entries for rows the draft does not
 * have are dropped, and empty fields and rows are not kept.
 */
export async function saveFaiForm2(
  ctx: AppContext,
  orgId: string,
  userId: string,
  rfqId: string,
  fileId: string,
  input: Form2SaveInput,
): Promise<FormsDto> {
  const { draft } = await load(ctx, orgId, rfqId, fileId);
  const entries = keepForm2Entries(draft.form2, input.entries);
  const now = ctx.now();
  await ctx.db
    .insert(faiForm2)
    .values({ fileId, orgId, rfqId, entries, updatedBy: userId, updatedAt: now })
    .onConflictDoUpdate({
      target: faiForm2.fileId,
      set: { entries, updatedBy: userId, updatedAt: now },
    });
  ctx.logger.info("rfq.fai_form2_saved", {
    orgId,
    rfqId,
    fileId,
    rows: Object.keys(entries).length,
  });
  return getFaiForms(ctx, orgId, rfqId, fileId);
}

/** Forms 1 and 2 as one CSV, named after the drawing. */
export async function faiFormsCsv(
  ctx: AppContext,
  orgId: string,
  rfqId: string,
  fileId: string,
): Promise<{ csv: string; fileName: string; rows: number }> {
  const { file, draft } = await load(ctx, orgId, rfqId, fileId);
  const base = file.fileName.replace(/\.[A-Za-z0-9]{1,5}$/, "") || "drawing";
  const saved = await savedEntries(ctx, orgId, fileId);
  const csv = formsCsv(
    draft,
    file.fileName,
    draftCharacteristics(file.extractedText).characteristics,
    withRateCardCodes(draft.form2, keepForm2Entries(draft.form2, saved?.entries ?? {})),
  );
  ctx.logger.info("rfq.fai_forms_csv", { orgId, rfqId, fileId, form2: draft.form2.length });
  return { csv, fileName: `${base}-forms-1-2-draft.csv`, rows: draft.form2.length };
}
