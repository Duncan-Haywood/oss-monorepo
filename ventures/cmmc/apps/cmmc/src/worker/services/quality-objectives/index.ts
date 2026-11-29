// ISO 9001 quality objectives (6.2): the register and each objective's monthly results. Rows are
// tenant-scoped; every write is audited. Reading works on every plan; recording needs the Level 2 +
// Quality plan, like the rest of the ISO 9001 side. An objective with results is retired, not
// deleted, so the months a past management review counted stay on the record. The rules are pure,
// in @shared/quality-objectives.
import {
  MAX_OBJECTIVE_RESULTS,
  MAX_OBJECTIVES_PER_ORG,
  type MonthlyResult,
  objectiveStanding,
  objectivesCsv,
  type QualityObjectiveFields,
  upsertResult,
  validateObjective,
  validateResult,
} from "@shared/quality-objectives";
import { and, asc, count, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { qualityObjective } from "../../db/schema";
import { badRequest, conflict, notFound } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { audit } from "../audit";
import { assertQualityPlan } from "../billing";

export type ObjectiveRow = typeof qualityObjective.$inferSelect;
export type ObjectiveInput = Omit<QualityObjectiveFields, "retiredOn"> & {
  retiredOn?: string | null;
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
    action: `quality_objective.${action}`,
    targetType: "quality_objective",
    targetId: id,
  });
}

/** Every objective of the org, oldest first, for the management review's figures. */
export async function listObjectiveRows(ctx: AppContext, orgId: string): Promise<ObjectiveRow[]> {
  return ctx.db
    .select()
    .from(qualityObjective)
    .where(eq(qualityObjective.orgId, orgId))
    .orderBy(asc(qualityObjective.createdAt), asc(qualityObjective.id))
    .all();
}

async function getRow(ctx: AppContext, orgId: string, id: string) {
  const row = await ctx.db
    .select()
    .from(qualityObjective)
    .where(and(eq(qualityObjective.id, id), eq(qualityObjective.orgId, orgId)))
    .get();
  if (!row) throw notFound("Quality objective");
  return row;
}

/** Each objective with how it stands over the last twelve months, for the register on screen. */
function describe(r: ObjectiveRow, on: string) {
  const from = `${Number(on.slice(0, 4)) - 1}${on.slice(4, 7)}-01`;
  const s = objectiveStanding(r, from < `${r.startMonth}-01` ? `${r.startMonth}-01` : from, on, on);
  return {
    ...r,
    standing: {
      met: s.met,
      recorded: s.recorded.length,
      missing: s.missing,
      latest: s.latest,
    },
  };
}

export async function objectiveList(ctx: AppContext, orgId: string) {
  const on = today(ctx);
  const rows = await listObjectiveRows(ctx, orgId);
  return { today: on, items: rows.map((r) => describe(r, on)) };
}

function fieldsFrom(input: ObjectiveInput): QualityObjectiveFields {
  return {
    title: input.title.trim(),
    measure: input.measure.trim(),
    unit: input.unit.trim(),
    direction: input.direction,
    target: input.target,
    owner: input.owner.trim(),
    startMonth: input.startMonth,
    retiredOn: input.retiredOn ?? null,
  };
}

function check(fields: QualityObjectiveFields, results: readonly MonthlyResult[]) {
  const errors = validateObjective(fields);
  const early = results.filter((r) => r.month < fields.startMonth);
  if (early.length)
    errors.push(
      `Results are recorded from ${early[0]?.month}; the first month cannot be later than that.`,
    );
  if (errors.length) throw badRequest(errors.join(" "));
}

export async function createObjective(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  input: ObjectiveInput,
) {
  await assertQualityPlan(ctx, orgId);
  const existing = await ctx.db
    .select({ n: count() })
    .from(qualityObjective)
    .where(eq(qualityObjective.orgId, orgId))
    .get();
  if ((existing?.n ?? 0) >= MAX_OBJECTIVES_PER_ORG)
    throw conflict(`An organization keeps at most ${MAX_OBJECTIVES_PER_ORG} quality objectives.`);
  const fields = fieldsFrom(input);
  check(fields, []);
  const id = newId("qob");
  await ctx.db
    .insert(qualityObjective)
    .values({ id, orgId, ...fields, results: [], createdBy: actorUserId });
  await record(ctx, orgId, actorUserId, "create", id);
  return describe(await getRow(ctx, orgId, id), today(ctx));
}

export async function updateObjective(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  id: string,
  patch: Partial<ObjectiveInput>,
) {
  await assertQualityPlan(ctx, orgId);
  const row = await getRow(ctx, orgId, id);
  const fields = fieldsFrom({
    title: patch.title ?? row.title,
    measure: patch.measure ?? row.measure,
    unit: patch.unit ?? row.unit,
    direction: patch.direction ?? row.direction,
    target: patch.target ?? row.target,
    owner: patch.owner ?? row.owner,
    startMonth: patch.startMonth ?? row.startMonth,
    retiredOn: patch.retiredOn !== undefined ? patch.retiredOn : row.retiredOn,
  });
  check(fields, row.results);
  await ctx.db
    .update(qualityObjective)
    .set(fields)
    .where(and(eq(qualityObjective.id, id), eq(qualityObjective.orgId, orgId)));
  await record(ctx, orgId, actorUserId, "update", id);
  return describe(await getRow(ctx, orgId, id), today(ctx));
}

/** Records (or corrects) one month's result. */
export async function setResult(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  id: string,
  result: MonthlyResult,
) {
  await assertQualityPlan(ctx, orgId);
  const row = await getRow(ctx, orgId, id);
  const errors = validateResult(row, result, today(ctx));
  if (errors.length) throw badRequest(errors.join(" "));
  const results = upsertResult(row.results, result);
  if (results.length > MAX_OBJECTIVE_RESULTS)
    throw conflict(`An objective keeps at most ${MAX_OBJECTIVE_RESULTS} monthly results.`);
  await ctx.db
    .update(qualityObjective)
    .set({ results })
    .where(and(eq(qualityObjective.id, id), eq(qualityObjective.orgId, orgId)));
  await record(ctx, orgId, actorUserId, "result_set", id);
  return describe(await getRow(ctx, orgId, id), today(ctx));
}

export async function deleteResult(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  id: string,
  month: string,
) {
  await assertQualityPlan(ctx, orgId);
  const row = await getRow(ctx, orgId, id);
  if (!row.results.some((r) => r.month === month)) throw notFound("Result");
  await ctx.db
    .update(qualityObjective)
    .set({ results: row.results.filter((r) => r.month !== month) })
    .where(and(eq(qualityObjective.id, id), eq(qualityObjective.orgId, orgId)));
  await record(ctx, orgId, actorUserId, "result_delete", id);
  return describe(await getRow(ctx, orgId, id), today(ctx));
}

/** Only an objective with no results can be deleted; one with results is retired instead. */
export async function deleteObjective(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  id: string,
) {
  await assertQualityPlan(ctx, orgId);
  const row = await getRow(ctx, orgId, id);
  if (row.results.length)
    throw conflict(
      "This objective has results on record: retire it instead, so past reviews still add up.",
    );
  await ctx.db
    .delete(qualityObjective)
    .where(and(eq(qualityObjective.id, id), eq(qualityObjective.orgId, orgId)));
  await record(ctx, orgId, actorUserId, "delete", id);
}

export async function objectiveResultsCsv(ctx: AppContext, orgId: string) {
  return objectivesCsv(await listObjectiveRows(ctx, orgId));
}
