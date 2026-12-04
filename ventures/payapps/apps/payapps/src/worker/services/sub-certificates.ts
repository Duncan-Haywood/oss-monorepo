// Sub-subcontractor certificates (src/shared/sub-certificates.ts has the rules): the certificates of
// insurance the contractor collects from its own lower-tier subs, typed from each ACORD 25, listed
// with today's status, archived when renewed, and checked against the subcontracts on the company's
// open jobs (job_cost_commitments of kind "subcontract"). Every plan: any contractor that hires subs
// is asked about their insurance at its premium audit. Every query filters by org.
import type { SubCertificateDto, SubCertificateListDto } from "@shared/api/types";
import type { CompanySubInsuranceInput } from "@shared/cash-digest";
import type { InsuranceKind } from "@shared/insurance";
import { certificateStatus } from "@shared/insurance";
import {
  type SubCertificateInput,
  type SubcontractInput,
  subCertificateGaps,
} from "@shared/sub-certificates";
import { and, eq } from "drizzle-orm";
import type { AppContext } from "../context";
import { jobCostCommitments, projects, subCertificates } from "../db/schema";
import { badRequest, notFound } from "../lib/errors";
import { newId } from "../lib/ids";
import { flowDownRequirements } from "./insurance-requirements";
import type { AttachmentDto } from "./payapps/attachments";
import { isoDay } from "./payapps/cash";
import {
  purgeSubCertificateFiles,
  subCertificateFilesByCertificate,
} from "./sub-certificate-files";

/** Enough for a few dozen subs with several coverages each and their renewals as history. */
export const MAX_SUB_CERTIFICATES = 1000;

type Row = typeof subCertificates.$inferSelect;

export interface SubCertificateFields {
  vendor: string;
  kind: InsuranceKind;
  expiresOn: string;
  email?: string | null;
  label?: string | null;
  carrier?: string | null;
  policyNumber?: string | null;
  projectId?: string | null;
  effectiveOn?: string | null;
  notes?: string | null;
  additionalInsured?: boolean;
  waiverOfSubrogation?: boolean;
  primaryNoncontributory?: boolean;
  eachOccurrenceCents?: number | null;
  aggregateCents?: number | null;
}

const blank = (v: string | null | undefined) => (v ? v : null);

function dto(
  row: Row,
  today: string,
  jobNames: Map<string, string>,
  files: Map<string, AttachmentDto[]>,
): SubCertificateDto {
  return {
    id: row.id,
    vendor: row.vendor,
    email: row.email,
    kind: row.kind,
    label: row.label,
    carrier: row.carrier,
    policyNumber: row.policyNumber,
    projectId: row.projectId,
    projectName: row.projectId ? (jobNames.get(row.projectId) ?? null) : null,
    effectiveOn: row.effectiveOn,
    expiresOn: row.expiresOn,
    additionalInsured: row.additionalInsured,
    waiverOfSubrogation: row.waiverOfSubrogation,
    primaryNoncontributory: row.primaryNoncontributory,
    eachOccurrenceCents: row.eachOccurrenceCents,
    aggregateCents: row.aggregateCents,
    notes: row.notes,
    archived: row.archived,
    files: files.get(row.id) ?? [],
    ...certificateStatus(row.expiresOn, today),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function byListOrder(a: Row, b: Row): number {
  if (a.archived !== b.archived) return a.archived ? 1 : -1;
  return (
    a.vendor.localeCompare(b.vendor, undefined, { sensitivity: "base" }) ||
    a.expiresOn.localeCompare(b.expiresOn)
  );
}

export async function jobsOf(ctx: AppContext, orgId: string) {
  return ctx.db
    .select({ id: projects.id, name: projects.name, status: projects.status })
    .from(projects)
    .where(eq(projects.orgId, orgId));
}

/** The lower-tier subcontracts on the company's open jobs. */
export async function openSubcontracts(
  ctx: AppContext,
  orgId: string,
  jobs: { id: string; name: string; status: string }[],
): Promise<SubcontractInput[]> {
  const open = new Map(jobs.filter((j) => j.status === "active").map((j) => [j.id, j.name]));
  const rows = await ctx.db
    .select({ projectId: jobCostCommitments.projectId, vendor: jobCostCommitments.vendor })
    .from(jobCostCommitments)
    .where(and(eq(jobCostCommitments.orgId, orgId), eq(jobCostCommitments.kind, "subcontract")));
  return rows
    .filter((r) => open.has(r.projectId))
    .map((r) => ({
      projectId: r.projectId,
      projectName: open.get(r.projectId) ?? "",
      vendor: r.vendor,
    }));
}

const toInput = (r: Row): SubCertificateInput => ({
  id: r.id,
  vendor: r.vendor,
  kind: r.kind,
  projectId: r.projectId,
  expiresOn: r.expiresOn,
  archived: r.archived,
  effectiveOn: r.effectiveOn,
  eachOccurrenceCents: r.eachOccurrenceCents,
  aggregateCents: r.aggregateCents,
  additionalInsured: r.additionalInsured,
  waiverOfSubrogation: r.waiverOfSubrogation,
  primaryNoncontributory: r.primaryNoncontributory,
});

/**
 * What the weekly email checks (shared/cash-digest.ts): the subcontracts on open jobs and every
 * sub certificate the company keeps, with the requirements each job flows down. The sample job is
 * left out of the email: its subs are invented.
 */
export async function companySubInsuranceInputs(
  ctx: AppContext,
  orgId: string,
  opts: { excludeSample?: boolean } = {},
): Promise<CompanySubInsuranceInput> {
  const [rows, jobs, flowDowns] = await Promise.all([
    ctx.db.select().from(subCertificates).where(eq(subCertificates.orgId, orgId)),
    ctx.db
      .select({
        id: projects.id,
        name: projects.name,
        status: projects.status,
        isSample: projects.isSample,
      })
      .from(projects)
      .where(eq(projects.orgId, orgId)),
    flowDownRequirements(ctx, orgId),
  ]);
  const kept = opts.excludeSample ? jobs.filter((j) => !j.isSample) : jobs;
  return {
    subcontracts: await openSubcontracts(ctx, orgId, kept),
    certificates: rows.map(toInput),
    flowDowns,
  };
}

export async function listSubCertificates(
  ctx: AppContext,
  orgId: string,
): Promise<SubCertificateListDto> {
  const today = isoDay(ctx.now());
  const [rows, jobs, files, flowDowns] = await Promise.all([
    ctx.db.select().from(subCertificates).where(eq(subCertificates.orgId, orgId)),
    jobsOf(ctx, orgId),
    subCertificateFilesByCertificate(ctx, orgId),
    flowDownRequirements(ctx, orgId),
  ]);
  const names = new Map(jobs.map((j) => [j.id, j.name]));
  const subcontracts = await openSubcontracts(ctx, orgId, jobs);
  const vendors = [...new Set(subcontracts.map((s) => s.vendor.trim()))].sort((a, b) =>
    a.localeCompare(b),
  );
  return {
    items: rows.sort(byListOrder).map((r) => dto(r, today, names, files)),
    gaps: subCertificateGaps(subcontracts, rows.map(toInput), today, flowDowns),
    vendors,
    today,
  };
}

async function getRow(ctx: AppContext, orgId: string, id: string) {
  const row = await ctx.db
    .select()
    .from(subCertificates)
    .where(and(eq(subCertificates.id, id), eq(subCertificates.orgId, orgId)))
    .get();
  if (!row) throw notFound("Subcontractor certificate");
  return row;
}

/** A job id from the client must be this company's: another company's job is "not found". */
async function checkJob(ctx: AppContext, orgId: string, projectId: string | null) {
  if (!projectId) return;
  const job = await ctx.db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)))
    .get();
  if (!job) throw notFound("Project");
}

function checkDates(effectiveOn: string | null, expiresOn: string) {
  if (effectiveOn && effectiveOn >= expiresOn) {
    throw badRequest("The expiry date must be after the effective date");
  }
}

async function one(ctx: AppContext, orgId: string, id: string): Promise<SubCertificateDto> {
  const [jobs, files] = await Promise.all([
    jobsOf(ctx, orgId),
    subCertificateFilesByCertificate(ctx, orgId),
  ]);
  const names = new Map(jobs.map((j) => [j.id, j.name]));
  return dto(await getRow(ctx, orgId, id), isoDay(ctx.now()), names, files);
}

export async function createSubCertificate(
  ctx: AppContext,
  orgId: string,
  userId: string,
  input: SubCertificateFields,
): Promise<SubCertificateDto> {
  const existing = await ctx.db
    .select({ id: subCertificates.id })
    .from(subCertificates)
    .where(eq(subCertificates.orgId, orgId));
  if (existing.length >= MAX_SUB_CERTIFICATES) {
    throw badRequest(
      `A company can keep up to ${MAX_SUB_CERTIFICATES} subcontractor certificates. Delete old archived ones first.`,
    );
  }
  const values = {
    vendor: input.vendor.trim(),
    email: blank(input.email),
    kind: input.kind,
    label: blank(input.label),
    carrier: blank(input.carrier),
    policyNumber: blank(input.policyNumber),
    projectId: blank(input.projectId),
    effectiveOn: blank(input.effectiveOn),
    expiresOn: input.expiresOn,
    additionalInsured: input.additionalInsured ?? false,
    waiverOfSubrogation: input.waiverOfSubrogation ?? false,
    primaryNoncontributory: input.primaryNoncontributory ?? false,
    eachOccurrenceCents: input.eachOccurrenceCents ?? null,
    aggregateCents: input.aggregateCents ?? null,
    notes: blank(input.notes),
  };
  checkDates(values.effectiveOn, values.expiresOn);
  await checkJob(ctx, orgId, values.projectId);
  const id = newId("scrt");
  await ctx.db.insert(subCertificates).values({ id, orgId, ...values, createdBy: userId });
  return one(ctx, orgId, id);
}

export async function updateSubCertificate(
  ctx: AppContext,
  orgId: string,
  id: string,
  patch: Partial<SubCertificateFields> & { archived?: boolean },
): Promise<SubCertificateDto> {
  const row = await getRow(ctx, orgId, id);
  type Nullable =
    | "email"
    | "label"
    | "carrier"
    | "policyNumber"
    | "projectId"
    | "effectiveOn"
    | "notes";
  const pick = (k: Nullable) => (patch[k] === undefined ? row[k] : blank(patch[k]));
  const next = {
    vendor: patch.vendor?.trim() || row.vendor,
    kind: patch.kind ?? row.kind,
    expiresOn: patch.expiresOn ?? row.expiresOn,
    email: pick("email"),
    label: pick("label"),
    carrier: pick("carrier"),
    policyNumber: pick("policyNumber"),
    projectId: pick("projectId"),
    effectiveOn: pick("effectiveOn"),
    notes: pick("notes"),
    additionalInsured: patch.additionalInsured ?? row.additionalInsured,
    waiverOfSubrogation: patch.waiverOfSubrogation ?? row.waiverOfSubrogation,
    primaryNoncontributory: patch.primaryNoncontributory ?? row.primaryNoncontributory,
    eachOccurrenceCents:
      patch.eachOccurrenceCents === undefined ? row.eachOccurrenceCents : patch.eachOccurrenceCents,
    aggregateCents: patch.aggregateCents === undefined ? row.aggregateCents : patch.aggregateCents,
    archived: patch.archived ?? row.archived,
  };
  checkDates(next.effectiveOn, next.expiresOn);
  if (next.projectId !== row.projectId) await checkJob(ctx, orgId, next.projectId);
  await ctx.db
    .update(subCertificates)
    .set(next)
    .where(and(eq(subCertificates.id, id), eq(subCertificates.orgId, orgId)));
  return one(ctx, orgId, id);
}

export async function deleteSubCertificate(ctx: AppContext, orgId: string, id: string) {
  await getRow(ctx, orgId, id);
  await ctx.db
    .delete(subCertificates)
    .where(and(eq(subCertificates.id, id), eq(subCertificates.orgId, orgId)));
  await purgeSubCertificateFiles(ctx, orgId, id);
}
