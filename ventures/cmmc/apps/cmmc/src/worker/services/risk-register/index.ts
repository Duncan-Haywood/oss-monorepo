// The risk and opportunity register (ISO 9001 6.1; NIST SP 800-171 3.11.1 on a Level 2 workspace):
// each risk or opportunity with its scores, treatment, action, owner, dates, the check that the action
// worked, and when it was last assessed. Rows are tenant-scoped; every write is audited. Reading works
// on every plan; recording needs the Level 2 + Quality plan, like the rest of the ISO 9001 side.
// Deleting works on any plan but only for admins, since a deleted row is a record gone. The checks are
// pure, in @shared/risk-register.
import {
  MAX_RISKS_PER_ORG,
  nextReviewOn,
  nextRiskRef,
  RISK_CHECK,
  type RiskFields,
  type RiskKind,
  type RiskScope,
  type RiskTreatment,
  riskCheck,
  riskCsv,
  riskLevel,
  riskOrder,
  riskScore,
  riskSummary,
  TREATMENTS_FOR,
  validateRisk,
} from "@shared/risk-register";
import { and, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { riskItem } from "../../db/schema";
import { badRequest, conflict, notFound } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { audit } from "../audit";
import { assertQualityPlan } from "../billing";

export type RiskRow = typeof riskItem.$inferSelect;
export type RiskInput = Pick<RiskFields, "title" | "likelihood" | "impact" | "assessedOn"> & {
  ref?: string;
  kind?: RiskKind;
  scope?: RiskScope;
  description?: string;
  area?: string;
  owner?: string;
  treatment?: RiskTreatment;
  action?: string;
  dueOn?: string | null;
  doneOn?: string | null;
  effect?: string;
  residualLikelihood?: number | null;
  residualImpact?: number | null;
  reviewMonths?: number;
  caRef?: string;
  closedOn?: string | null;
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
    action: `risk_item.${action}`,
    targetType: "risk_item",
    targetId: id,
  });
}

/** Every row of the register, for this module and the management review. */
export async function listRiskRows(ctx: AppContext, orgId: string) {
  return ctx.db.select().from(riskItem).where(eq(riskItem.orgId, orgId)).all();
}

/** The register in reading order, each row with its score, band, next assessment and check. */
export async function riskList(ctx: AppContext, orgId: string) {
  const all = await listRiskRows(ctx, orgId);
  const on = today(ctx);
  const items = riskOrder(all, on).map((r) => {
    const score = riskScore(r.likelihood, r.impact);
    const check = riskCheck(r, on);
    return {
      ...r,
      score,
      level: riskLevel(score),
      residualScore:
        r.residualLikelihood !== null && r.residualImpact !== null
          ? riskScore(r.residualLikelihood, r.residualImpact)
          : null,
      nextReviewOn: r.closedOn ? null : nextReviewOn(r),
      check,
      checkText: RISK_CHECK[check],
    };
  });
  return {
    today: on,
    nextRef: nextRiskRef(all.map((r) => r.ref)),
    summary: riskSummary(all, on),
    items,
  };
}

export async function riskCsvFor(ctx: AppContext, orgId: string) {
  return riskCsv(await listRiskRows(ctx, orgId), today(ctx));
}

async function getRow(ctx: AppContext, orgId: string, id: string) {
  const row = await ctx.db
    .select()
    .from(riskItem)
    .where(and(eq(riskItem.id, id), eq(riskItem.orgId, orgId)))
    .get();
  if (!row) throw notFound("Risk register entry");
  return row;
}

function fieldsOf(input: RiskInput, ref: string): RiskFields {
  const t = (s: string | undefined) => (s ?? "").trim();
  const kind = input.kind ?? "risk";
  return {
    ref,
    kind,
    scope: input.scope ?? "quality",
    title: t(input.title),
    description: input.description ?? "",
    area: t(input.area),
    owner: t(input.owner),
    likelihood: input.likelihood,
    impact: input.impact,
    treatment: input.treatment ?? (TREATMENTS_FOR[kind][0] as RiskTreatment),
    action: t(input.action),
    dueOn: input.dueOn ?? null,
    doneOn: input.doneOn ?? null,
    effect: t(input.effect),
    residualLikelihood: input.residualLikelihood ?? null,
    residualImpact: input.residualImpact ?? null,
    assessedOn: input.assessedOn,
    reviewMonths: input.reviewMonths ?? 12,
    caRef: t(input.caRef),
    closedOn: input.closedOn ?? null,
    notes: input.notes ?? "",
  };
}

function check(ctx: AppContext, f: RiskFields) {
  const errors = validateRisk(f, today(ctx));
  if (errors.length) throw badRequest(errors.join(" "));
}

async function refTaken(ctx: AppContext, orgId: string, ref: string, exceptId?: string) {
  const hit = await ctx.db
    .select({ id: riskItem.id })
    .from(riskItem)
    .where(and(eq(riskItem.orgId, orgId), eq(riskItem.ref, ref)))
    .get();
  return hit !== undefined && hit.id !== exceptId;
}

export async function createRisk(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  input: RiskInput,
) {
  await assertQualityPlan(ctx, orgId);
  const all = await listRiskRows(ctx, orgId);
  if (all.length >= MAX_RISKS_PER_ORG)
    throw conflict(
      `The register holds at most ${MAX_RISKS_PER_ORG} entries. Download the CSV and delete closed rows to add more.`,
    );
  const ref = input.ref?.trim() || nextRiskRef(all.map((r) => r.ref));
  const fields = fieldsOf(input, ref);
  check(ctx, fields);
  if (await refTaken(ctx, orgId, ref)) throw conflict(`Number ${ref} is already in use.`);
  const id = newId("rsk");
  await ctx.db.insert(riskItem).values({ id, orgId, createdBy: actorUserId, ...fields });
  await record(ctx, orgId, actorUserId, "create", id);
  return getRow(ctx, orgId, id);
}

export async function updateRisk(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  id: string,
  patch: Partial<RiskInput>,
) {
  await assertQualityPlan(ctx, orgId);
  const row = await getRow(ctx, orgId, id);
  // Checked as the row will be after the change, so a patch cannot leave it inconsistent.
  const merged = { ...row, ...patch } as RiskInput;
  const ref = merged.ref?.trim() || row.ref;
  const fields = fieldsOf(merged, ref);
  check(ctx, fields);
  if (ref !== row.ref && (await refTaken(ctx, orgId, ref, id)))
    throw conflict(`Number ${ref} is already in use.`);
  await ctx.db
    .update(riskItem)
    .set(fields)
    .where(and(eq(riskItem.id, id), eq(riskItem.orgId, orgId)));
  await record(ctx, orgId, actorUserId, "update", id);
  return getRow(ctx, orgId, id);
}

export async function deleteRisk(ctx: AppContext, orgId: string, actorUserId: string, id: string) {
  await getRow(ctx, orgId, id);
  await ctx.db.delete(riskItem).where(and(eq(riskItem.id, id), eq(riskItem.orgId, orgId)));
  await record(ctx, orgId, actorUserId, "delete", id);
}
