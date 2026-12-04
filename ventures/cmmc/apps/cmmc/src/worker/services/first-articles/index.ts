// The first article inspection log (AS9100D 8.5.1.3): each first article the shop ran, by part number
// and revision, with its reason, result and the customer's answer. Rows are tenant-scoped; every write
// is audited. Reading works on every plan; recording needs the Level 2 + Quality plan, like the rest of
// the ISO 9001 side. Deleting works on any plan but only for admins, since a deleted row is a record
// gone. The checks are pure, in @shared/first-articles.
import {
  FAI_CHECK,
  type FaiApproval,
  type FaiCheck,
  type FaiFields,
  type FaiKind,
  type FaiReason,
  type FaiResult,
  faiChecks,
  faiCsv,
  faiParts,
  faiSummary,
  MAX_FAI_PER_ORG,
  nextFaiRef,
  validateFai,
} from "@shared/first-articles";
import { and, desc, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { firstArticle } from "../../db/schema";
import { badRequest, conflict, notFound } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { audit } from "../audit";
import { assertQualityPlan } from "../billing";

export type FaiRow = typeof firstArticle.$inferSelect;
export type FaiInput = Pick<FaiFields, "partNumber" | "revision" | "startedOn"> & {
  ref?: string;
  partName?: string;
  serial?: string;
  customer?: string;
  jobRef?: string;
  kind?: FaiKind;
  reason?: FaiReason;
  basedOn?: string;
  completedOn?: string | null;
  characteristics?: number | null;
  rejectedCount?: number;
  result?: FaiResult;
  ncrRef?: string;
  approval?: FaiApproval;
  approvedOn?: string | null;
  inspector?: string;
  notes?: string;
};

const today = (ctx: AppContext) => ctx.now().toISOString().slice(0, 10);

async function record(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  action: string,
  id: string,
) {
  await audit(ctx, {
    orgId,
    actorUserId,
    action: `first_article.${action}`,
    targetType: "first_article",
    targetId: id,
  });
}

async function rows(ctx: AppContext, orgId: string) {
  return ctx.db
    .select()
    .from(firstArticle)
    .where(eq(firstArticle.orgId, orgId))
    .orderBy(desc(firstArticle.startedOn), desc(firstArticle.createdAt))
    .all();
}

/** The log: every row with its check (rows needing action first), one line per revision, and the counts. */
export async function faiList(ctx: AppContext, orgId: string) {
  const all = await rows(ctx, orgId);
  const checks = faiChecks(all);
  const order = (c: FaiCheck) => (c === "superseded" ? 2 : c === "current" ? 1 : 0);
  const items = all
    .map((r, i) => {
      const check = checks[i] as FaiCheck;
      return { ...r, check, checkText: FAI_CHECK[check] };
    })
    .sort((a, b) => order(a.check) - order(b.check));
  return {
    today: today(ctx),
    nextRef: nextFaiRef(all.map((r) => r.ref)),
    summary: faiSummary(all),
    parts: faiParts(all),
    items,
  };
}

export async function faiCsvFor(ctx: AppContext, orgId: string) {
  return faiCsv(await rows(ctx, orgId));
}

async function getRow(ctx: AppContext, orgId: string, id: string) {
  const row = await ctx.db
    .select()
    .from(firstArticle)
    .where(and(eq(firstArticle.id, id), eq(firstArticle.orgId, orgId)))
    .get();
  if (!row) throw notFound("First article");
  return row;
}

function fieldsOf(input: FaiInput, ref: string): FaiFields {
  const t = (s: string | undefined) => (s ?? "").trim();
  return {
    ref,
    partNumber: t(input.partNumber),
    partName: t(input.partName),
    revision: t(input.revision),
    serial: t(input.serial),
    customer: t(input.customer),
    jobRef: t(input.jobRef),
    kind: input.kind ?? "full",
    reason: input.reason ?? "new_part",
    basedOn: t(input.basedOn),
    startedOn: input.startedOn,
    completedOn: input.completedOn ?? null,
    characteristics: input.characteristics ?? null,
    rejectedCount: input.rejectedCount ?? 0,
    result: input.result ?? "open",
    ncrRef: t(input.ncrRef),
    approval: input.approval ?? "not_required",
    approvedOn: input.approvedOn ?? null,
    inspector: t(input.inspector),
    notes: input.notes ?? "",
  };
}

function check(ctx: AppContext, f: FaiFields) {
  const errors = validateFai(f, today(ctx));
  if (errors.length) throw badRequest(errors.join(" "));
}

async function refTaken(ctx: AppContext, orgId: string, ref: string, exceptId?: string) {
  const hit = await ctx.db
    .select({ id: firstArticle.id })
    .from(firstArticle)
    .where(and(eq(firstArticle.orgId, orgId), eq(firstArticle.ref, ref)))
    .get();
  return hit !== undefined && hit.id !== exceptId;
}

export async function createFai(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  input: FaiInput,
) {
  await assertQualityPlan(ctx, orgId);
  const all = await rows(ctx, orgId);
  if (all.length >= MAX_FAI_PER_ORG)
    throw conflict(
      `The log holds at most ${MAX_FAI_PER_ORG} first articles. Download the CSV and delete the oldest superseded ones to add more.`,
    );
  const ref = input.ref?.trim() || nextFaiRef(all.map((r) => r.ref));
  const fields = fieldsOf(input, ref);
  check(ctx, fields);
  if (await refTaken(ctx, orgId, ref))
    throw conflict(`FAI report number ${ref} is already in use.`);
  const id = newId("fai");
  await ctx.db.insert(firstArticle).values({ id, orgId, createdBy: actorUserId, ...fields });
  await record(ctx, orgId, actorUserId, "create", id);
  return getRow(ctx, orgId, id);
}

export async function updateFai(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  id: string,
  patch: Partial<FaiInput>,
) {
  await assertQualityPlan(ctx, orgId);
  const row = await getRow(ctx, orgId, id);
  // Checked as the row will be after the change, so a patch cannot leave it inconsistent.
  const merged = { ...row, ...patch } as FaiInput;
  const ref = merged.ref?.trim() || row.ref;
  const fields = fieldsOf(merged, ref);
  check(ctx, fields);
  if (ref !== row.ref && (await refTaken(ctx, orgId, ref, id)))
    throw conflict(`FAI report number ${ref} is already in use.`);
  await ctx.db
    .update(firstArticle)
    .set(fields)
    .where(and(eq(firstArticle.id, id), eq(firstArticle.orgId, orgId)));
  await record(ctx, orgId, actorUserId, "update", id);
  return getRow(ctx, orgId, id);
}

export async function deleteFai(ctx: AppContext, orgId: string, actorUserId: string, id: string) {
  await getRow(ctx, orgId, id);
  await ctx.db
    .delete(firstArticle)
    .where(and(eq(firstArticle.id, id), eq(firstArticle.orgId, orgId)));
  await record(ctx, orgId, actorUserId, "delete", id);
}
