// Subcontractors' W-9s and licenses (src/shared/sub-documents.ts has the rules): typed by the
// contractor, listed with today's status, archived when replaced, and checked against the
// subcontracts on the company's open jobs (job_cost_commitments of kind "subcontract"). Every plan,
// like the subs' insurance certificates. Every query filters by org. A W-9 never keeps a number.
import type { InsuranceFileDto, SubDocumentDto, SubDocumentListDto } from "@shared/api/types";
import { documentStatus } from "@shared/company-documents";
import {
  type SubDocumentInput,
  type SubDocumentKind,
  subDocumentGaps,
} from "@shared/sub-documents";
import { and, eq } from "drizzle-orm";
import type { AppContext } from "../context";
import { subDocuments } from "../db/schema";
import { badRequest, notFound } from "../lib/errors";
import { newId } from "../lib/ids";
import { isoDay } from "./payapps/cash";
import { jobsOf, openSubcontracts } from "./sub-certificates";
import { purgeSubDocumentFiles, subDocumentFilesByDocument } from "./sub-document-files";

/** Enough for a few hundred subs with a W-9 and a license or two each, and their history. */
export const MAX_SUB_DOCUMENTS = 1000;

type Row = typeof subDocuments.$inferSelect;

export interface SubDocumentFields {
  vendor: string;
  kind: SubDocumentKind;
  email?: string | null;
  label?: string | null;
  jurisdiction?: string | null;
  number?: string | null;
  effectiveOn?: string | null;
  expiresOn?: string | null;
  notes?: string | null;
}

const blank = (v: string | null | undefined) => (v ? v : null);

function dto(row: Row, today: string, files: Map<string, InsuranceFileDto[]>): SubDocumentDto {
  return {
    id: row.id,
    vendor: row.vendor,
    email: row.email,
    kind: row.kind,
    label: row.label,
    jurisdiction: row.jurisdiction,
    number: row.number,
    effectiveOn: row.effectiveOn,
    expiresOn: row.expiresOn,
    notes: row.notes,
    archived: row.archived,
    ...documentStatus(row.expiresOn, today),
    updatedAt: row.updatedAt.toISOString(),
    files: files.get(row.id) ?? [],
  };
}

const KIND_ORDER: Record<SubDocumentKind, number> = {
  w9: 0,
  contractor_license: 1,
  business_license: 2,
  other: 3,
};

function byListOrder(a: Row, b: Row): number {
  if (a.archived !== b.archived) return a.archived ? 1 : -1;
  return (
    a.vendor.localeCompare(b.vendor, undefined, { sensitivity: "base" }) ||
    KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
    (a.expiresOn ?? "9999").localeCompare(b.expiresOn ?? "9999")
  );
}

export const toSubDocumentInput = (r: Row): SubDocumentInput => ({
  id: r.id,
  vendor: r.vendor,
  kind: r.kind,
  label: r.label,
  jurisdiction: r.jurisdiction,
  effectiveOn: r.effectiveOn,
  expiresOn: r.expiresOn,
  archived: r.archived,
});

/** Every sub document the company keeps, as the rules read them (the job-cost page's check). */
export async function companySubDocumentInputs(
  ctx: AppContext,
  orgId: string,
): Promise<SubDocumentInput[]> {
  const rows = await ctx.db.select().from(subDocuments).where(eq(subDocuments.orgId, orgId));
  return rows.map(toSubDocumentInput);
}

export async function listSubDocuments(
  ctx: AppContext,
  orgId: string,
): Promise<SubDocumentListDto> {
  const today = isoDay(ctx.now());
  const [rows, jobs, files] = await Promise.all([
    ctx.db.select().from(subDocuments).where(eq(subDocuments.orgId, orgId)),
    jobsOf(ctx, orgId),
    subDocumentFilesByDocument(ctx, orgId),
  ]);
  const subcontracts = await openSubcontracts(ctx, orgId, jobs);
  const vendors = [...new Set(subcontracts.map((s) => s.vendor.trim()))].sort((a, b) =>
    a.localeCompare(b),
  );
  return {
    items: rows.sort(byListOrder).map((r) => dto(r, today, files)),
    gaps: subDocumentGaps(subcontracts, rows.map(toSubDocumentInput), today),
    vendors,
    today,
  };
}

async function getRow(ctx: AppContext, orgId: string, id: string) {
  const row = await ctx.db
    .select()
    .from(subDocuments)
    .where(and(eq(subDocuments.id, id), eq(subDocuments.orgId, orgId)))
    .get();
  if (!row) throw notFound("Subcontractor document");
  return row;
}

function check(v: {
  kind: SubDocumentKind;
  number: string | null;
  effectiveOn: string | null;
  expiresOn: string | null;
}) {
  if (v.kind === "w9" && v.number) {
    throw badRequest(
      "PayApps does not keep a W-9's taxpayer identification number: leave the number blank",
    );
  }
  if (v.effectiveOn && v.expiresOn && v.effectiveOn >= v.expiresOn) {
    throw badRequest("The expiry date must be after the effective date");
  }
}

async function one(ctx: AppContext, orgId: string, id: string): Promise<SubDocumentDto> {
  const [row, files] = await Promise.all([
    getRow(ctx, orgId, id),
    subDocumentFilesByDocument(ctx, orgId),
  ]);
  return dto(row, isoDay(ctx.now()), files);
}

export async function createSubDocument(
  ctx: AppContext,
  orgId: string,
  userId: string,
  input: SubDocumentFields,
): Promise<SubDocumentDto> {
  const existing = await ctx.db
    .select({ id: subDocuments.id })
    .from(subDocuments)
    .where(eq(subDocuments.orgId, orgId));
  if (existing.length >= MAX_SUB_DOCUMENTS) {
    throw badRequest(
      `A company can keep up to ${MAX_SUB_DOCUMENTS} subcontractor documents. Delete old archived ones first.`,
    );
  }
  const values = {
    vendor: input.vendor.trim(),
    kind: input.kind,
    email: blank(input.email),
    label: blank(input.label),
    jurisdiction: blank(input.jurisdiction),
    number: blank(input.number),
    effectiveOn: blank(input.effectiveOn),
    expiresOn: blank(input.expiresOn),
    notes: blank(input.notes),
  };
  check(values);
  const id = newId("sdoc");
  await ctx.db.insert(subDocuments).values({ id, orgId, ...values, createdBy: userId });
  return one(ctx, orgId, id);
}

export async function updateSubDocument(
  ctx: AppContext,
  orgId: string,
  id: string,
  patch: Partial<SubDocumentFields> & { archived?: boolean },
): Promise<SubDocumentDto> {
  const row = await getRow(ctx, orgId, id);
  type Nullable =
    | "email"
    | "label"
    | "jurisdiction"
    | "number"
    | "effectiveOn"
    | "expiresOn"
    | "notes";
  const pick = (k: Nullable) => (patch[k] === undefined ? row[k] : blank(patch[k]));
  const next = {
    vendor: patch.vendor?.trim() || row.vendor,
    kind: patch.kind ?? row.kind,
    email: pick("email"),
    label: pick("label"),
    jurisdiction: pick("jurisdiction"),
    number: pick("number"),
    effectiveOn: pick("effectiveOn"),
    expiresOn: pick("expiresOn"),
    notes: pick("notes"),
    archived: patch.archived ?? row.archived,
  };
  check(next);
  if (next.kind === "w9" && row.kind !== "w9") {
    const files = (await subDocumentFilesByDocument(ctx, orgId)).get(id) ?? [];
    if (files.length > 0) {
      throw badRequest(
        "This record has files, and a W-9's file is kept only by choice: delete its files first, " +
          "or add the W-9 as a new record",
      );
    }
  }
  await ctx.db
    .update(subDocuments)
    .set(next)
    .where(and(eq(subDocuments.id, id), eq(subDocuments.orgId, orgId)));
  return one(ctx, orgId, id);
}

export async function deleteSubDocument(ctx: AppContext, orgId: string, id: string) {
  await getRow(ctx, orgId, id);
  await ctx.db
    .delete(subDocuments)
    .where(and(eq(subDocuments.id, id), eq(subDocuments.orgId, orgId)));
  await purgeSubDocumentFiles(ctx, orgId, id);
}
