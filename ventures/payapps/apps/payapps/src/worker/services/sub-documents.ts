// Subcontractors' W-9s and licenses (src/shared/sub-documents.ts has the rules): typed from the
// papers each lower-tier sub sends, listed with today's status, archived when replaced, and checked
// against the subcontracts on the company's open jobs (the insurance check's input). Every plan,
// like the insurance check. Every query filters by org. A W-9 never keeps a number: the sub's tax
// ID stays on the paper, not in PayApps.
import type { SubDocumentDto, SubDocumentListDto } from "@shared/api/types";
import {
  type SubDocumentInput,
  type SubDocumentKind,
  subDocumentGaps,
  subDocumentStatus,
} from "@shared/sub-documents";
import { and, eq } from "drizzle-orm";
import type { AppContext } from "../context";
import { projects, subDocuments } from "../db/schema";
import { badRequest, notFound } from "../lib/errors";
import { newId } from "../lib/ids";
import { isoDay } from "./payapps/cash";
import { openSubcontracts } from "./sub-certificates";

/** Enough for a few dozen subs with a W-9 and licenses each, and their replacements as history. */
export const MAX_SUB_DOCUMENTS = 1000;

type Row = typeof subDocuments.$inferSelect;

export interface SubDocumentFields {
  vendor: string;
  kind: SubDocumentKind;
  email?: string | null;
  label?: string | null;
  number?: string | null;
  jurisdiction?: string | null;
  receivedOn?: string | null;
  expiresOn?: string | null;
  notes?: string | null;
}

const blank = (v: string | null | undefined) => (v?.trim() ? v.trim() : null);

function dto(row: Row, today: string): SubDocumentDto {
  return {
    id: row.id,
    vendor: row.vendor,
    email: row.email,
    kind: row.kind,
    label: row.label,
    number: row.number,
    jurisdiction: row.jurisdiction,
    receivedOn: row.receivedOn,
    expiresOn: row.expiresOn,
    notes: row.notes,
    archived: row.archived,
    ...subDocumentStatus(row, today),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function byListOrder(a: Row, b: Row): number {
  if (a.archived !== b.archived) return a.archived ? 1 : -1;
  return (
    a.vendor.localeCompare(b.vendor, undefined, { sensitivity: "base" }) ||
    (a.kind === b.kind ? 0 : a.kind === "w9" ? -1 : 1) ||
    (a.expiresOn ?? "").localeCompare(b.expiresOn ?? "")
  );
}

const toInput = (r: Row): SubDocumentInput => ({
  id: r.id,
  vendor: r.vendor,
  kind: r.kind,
  label: r.label,
  jurisdiction: r.jurisdiction,
  expiresOn: r.expiresOn,
  archived: r.archived,
});

/**
 * A W-9 keeps no number and no expiry: the number field on a W-9 would be the sub's tax ID, which
 * PayApps does not keep, and a W-9 stays good until the sub's details change.
 */
function checkFields(v: {
  kind: SubDocumentKind;
  number: string | null;
  expiresOn: string | null;
  receivedOn: string | null;
}) {
  if (v.kind === "w9" && v.number) {
    throw badRequest(
      "A W-9 keeps no number: PayApps never stores a tax ID. Keep the signed form itself somewhere secure.",
    );
  }
  if (v.kind === "w9" && v.expiresOn) throw badRequest("A W-9 has no expiry date");
  if (v.receivedOn && v.expiresOn && v.receivedOn >= v.expiresOn) {
    throw badRequest("The expiry date must be after the issue date");
  }
}

export async function listSubDocuments(
  ctx: AppContext,
  orgId: string,
): Promise<SubDocumentListDto> {
  const today = isoDay(ctx.now());
  const [rows, jobs] = await Promise.all([
    ctx.db.select().from(subDocuments).where(eq(subDocuments.orgId, orgId)),
    ctx.db
      .select({ id: projects.id, name: projects.name, status: projects.status })
      .from(projects)
      .where(eq(projects.orgId, orgId)),
  ]);
  const subcontracts = await openSubcontracts(ctx, orgId, jobs);
  const vendors = [...new Set(subcontracts.map((s) => s.vendor.trim()))].sort((a, b) =>
    a.localeCompare(b),
  );
  return {
    items: rows.sort(byListOrder).map((r) => dto(r, today)),
    gaps: subDocumentGaps(subcontracts, rows.map(toInput), today),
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
    label: input.kind === "w9" ? null : blank(input.label),
    number: blank(input.number),
    jurisdiction: input.kind === "w9" ? null : blank(input.jurisdiction),
    receivedOn: blank(input.receivedOn),
    expiresOn: blank(input.expiresOn),
    notes: blank(input.notes),
  };
  checkFields(values);
  const id = newId("sdoc");
  await ctx.db.insert(subDocuments).values({ id, orgId, ...values, createdBy: userId });
  return dto(await getRow(ctx, orgId, id), isoDay(ctx.now()));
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
    | "number"
    | "jurisdiction"
    | "receivedOn"
    | "expiresOn"
    | "notes";
  const pick = (k: Nullable) => (patch[k] === undefined ? row[k] : blank(patch[k]));
  const kind = patch.kind ?? row.kind;
  const next = {
    vendor: patch.vendor?.trim() || row.vendor,
    kind,
    email: pick("email"),
    label: kind === "w9" ? null : pick("label"),
    number: pick("number"),
    jurisdiction: kind === "w9" ? null : pick("jurisdiction"),
    receivedOn: pick("receivedOn"),
    expiresOn: pick("expiresOn"),
    notes: pick("notes"),
    archived: patch.archived ?? row.archived,
  };
  checkFields(next);
  await ctx.db
    .update(subDocuments)
    .set(next)
    .where(and(eq(subDocuments.id, id), eq(subDocuments.orgId, orgId)));
  return dto(await getRow(ctx, orgId, id), isoDay(ctx.now()));
}

export async function deleteSubDocument(ctx: AppContext, orgId: string, id: string) {
  await getRow(ctx, orgId, id);
  await ctx.db
    .delete(subDocuments)
    .where(and(eq(subDocuments.id, id), eq(subDocuments.orgId, orgId)));
}
