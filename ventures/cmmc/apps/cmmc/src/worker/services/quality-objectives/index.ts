// ISO 9001 quality objectives (6.2): the register and each objective's monthly results. Rows are
// tenant-scoped; every write is audited. Reading works on every plan; recording needs the Level 2 +
// Quality plan, like the rest of the ISO 9001 side. An objective with results is retired, not
// deleted, so the months a past management review counted stay on the record. The rules are pure,
// in @shared/quality-objectives.

import type { DateOrder } from "@shared/controls/poam-import";
import {
  correctiveActionFromObjective,
  type DerivedFeed,
  FEED_LABEL,
  type FeedSources,
  feedResults,
  feedSource,
  isGaugeFeed,
  isNcrFeed,
  isReceiptFeed,
  MAX_OBJECTIVE_RESULTS,
  MAX_OBJECTIVES_PER_ORG,
  MISSED_RUN_FOR_CA,
  type MonthlyResult,
  meetsTarget,
  missedRun,
  type ObjectiveFeed,
  objectiveStanding,
  objectivesCsv,
  QUALITY_OBJECTIVES_CLAUSE_ID,
  type QualityObjectiveFields,
  sameResults,
  upsertResult,
  validateObjective,
  validateResult,
} from "@shared/quality-objectives";
import {
  customerKey,
  onTimeMonths,
  planShipmentsImport,
  shipmentCustomers,
} from "@shared/shipments-import";
import { and, asc, count, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { correctiveAction, qualityObjective } from "../../db/schema";
import { badRequest, conflict, notFound } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { audit } from "../audit";
import { assertQualityPlan } from "../billing";
import { feedCalibrations } from "../calibration";
import { insertCorrectiveAction } from "../internal-audits";
import { listNcrRows } from "../nonconforming";
import { feedReceipts } from "../suppliers/receipts";

export type ObjectiveRow = typeof qualityObjective.$inferSelect;
export type ObjectiveInput = Omit<QualityObjectiveFields, "retiredOn"> & {
  retiredOn?: string | null;
  feed?: ObjectiveFeed;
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

/**
 * Brings the objectives that fill from the NCR log or the gauge list up to date: each ended month's
 * figure worked out from the record as it stands. Written only when a figure changed (an NCR or a
 * calibration added, edited, deleted or backdated, or a month ended), so every read sees the record's
 * figures, the management review's included. A derived write, so it is not audited; linking the
 * objective to the record was.
 */
async function syncFed(ctx: AppContext, orgId: string, rows: ObjectiveRow[]) {
  const fed = rows.filter((r) => r.feed !== "manual");
  if (!fed.length) return rows;
  // Read only the records some objective feeds from.
  const [ncrs, calibrations, receipts] = await Promise.all([
    fed.some((r) => isNcrFeed(r.feed)) ? listNcrRows(ctx, orgId) : [],
    fed.some((r) => isGaugeFeed(r.feed)) ? feedCalibrations(ctx, orgId) : [],
    fed.some((r) => isReceiptFeed(r.feed)) ? feedReceipts(ctx, orgId) : [],
  ]);
  const sources: FeedSources = { ncrs, calibrations, receipts };
  const on = today(ctx);
  const synced = new Map<string, MonthlyResult[]>();
  for (const r of fed) {
    const results = feedResults(r, r.feed as DerivedFeed, sources, on);
    if (sameResults(results, r.results)) continue;
    await ctx.db
      .update(qualityObjective)
      .set({ results })
      .where(and(eq(qualityObjective.id, r.id), eq(qualityObjective.orgId, orgId)));
    synced.set(r.id, results);
  }
  return rows.map((r) => {
    const results = synced.get(r.id);
    return results ? { ...r, results } : r;
  });
}

/** Every objective of the org, oldest first, for the management review's figures. */
export async function listObjectiveRows(ctx: AppContext, orgId: string): Promise<ObjectiveRow[]> {
  const rows = await ctx.db
    .select()
    .from(qualityObjective)
    .where(eq(qualityObjective.orgId, orgId))
    .orderBy(asc(qualityObjective.createdAt), asc(qualityObjective.id))
    .all();
  return syncFed(ctx, orgId, rows);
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

/** The row with its results brought up to date when it fills from the NCR log or the gauge list. */
async function getSynced(ctx: AppContext, orgId: string, id: string) {
  const [row] = await syncFed(ctx, orgId, [await getRow(ctx, orgId, id)]);
  return row as ObjectiveRow;
}

/** Typed results are refused on an objective a record fills: the next read would undo them. */
function assertTyped(row: ObjectiveRow) {
  if (row.feed !== "manual")
    throw conflict(
      `This objective fills itself from ${feedSource(row.feed)} (${FEED_LABEL[row.feed].toLowerCase()}). Switch it to "${FEED_LABEL.manual}" to enter months by hand.`,
    );
}

/** Each objective with how it stands over the last twelve months, for the register on screen. */
function describe(r: ObjectiveRow, on: string) {
  const from = `${Number(on.slice(0, 4)) - 1}${on.slice(4, 7)}-01`;
  const s = objectiveStanding(r, from < `${r.startMonth}-01` ? `${r.startMonth}-01` : from, on, on);
  const run = missedRun(r);
  return {
    ...r,
    standing: {
      met: s.met,
      recorded: s.recorded.length,
      missing: s.missing,
      latest: s.latest,
      // The latest results missed in a row, and the corrective action raised on them, if any.
      missedRun: run.months.map((m) => m.month),
      correctiveActionRef: run.correctiveActionRef,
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
  await ctx.db.insert(qualityObjective).values({
    id,
    orgId,
    ...fields,
    feed: input.feed ?? "manual",
    results: [],
    createdBy: actorUserId,
  });
  await record(ctx, orgId, actorUserId, "create", id);
  return describe(await getSynced(ctx, orgId, id), today(ctx));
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
  const feed = patch.feed ?? row.feed;
  // A fed objective's results are rebuilt from its (new) first month, so typed months before it
  // do not block moving it; a typed objective keeps the rule that results fix the first month.
  check(fields, feed === "manual" ? row.results : []);
  // Linking to the log replaces the typed figures (the sync rewrites every ended month); switching
  // back to typed keeps the log's figures as they stand, to be corrected by hand from then on.
  await ctx.db
    .update(qualityObjective)
    .set({ ...fields, feed })
    .where(and(eq(qualityObjective.id, id), eq(qualityObjective.orgId, orgId)));
  await record(ctx, orgId, actorUserId, feed !== row.feed ? `feed_${feed}` : "update", id);
  return describe(await getSynced(ctx, orgId, id), today(ctx));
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
  assertTyped(row);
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
  assertTyped(row);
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

/**
 * "Raise a corrective action" on an objective that missed its target MISSED_RUN_FOR_CA or more
 * months running: opens CA-nnnn in the corrective-action log (clause 10.2) against clause 6.2,
 * drafted from the objective and the missed months, raised today, and writes its number on the
 * latest missed month. One link per run: a second press while the linked action exists is refused;
 * if that action was deleted, a new one can be raised. A run that ends (a month meets the target)
 * and starts again later is a new run and can raise its own.
 */
export async function raiseObjectiveCorrectiveAction(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  id: string,
  input: { ownerUserId?: string | null; dueOn?: string | null },
) {
  await assertQualityPlan(ctx, orgId);
  const row = await getSynced(ctx, orgId, id);
  const run = missedRun(row);
  if (run.months.length < MISSED_RUN_FOR_CA)
    throw conflict(
      `A corrective action is raised here once the target is missed ${MISSED_RUN_FOR_CA} months running; open one on the Audits tab for anything else.`,
    );
  if (run.correctiveActionRef) {
    const linked = await ctx.db
      .select({ id: correctiveAction.id })
      .from(correctiveAction)
      .where(
        and(eq(correctiveAction.orgId, orgId), eq(correctiveAction.ref, run.correctiveActionRef)),
      )
      .get();
    if (linked) throw conflict(`These months already have ${run.correctiveActionRef}.`);
  }
  const ca = await insertCorrectiveAction(ctx, orgId, actorUserId, {
    source: "other",
    clauseId: QUALITY_OBJECTIVES_CLAUSE_ID,
    ...correctiveActionFromObjective(row, run.months),
    raisedOn: today(ctx),
    ownerUserId: input.ownerUserId ?? null,
    dueOn: input.dueOn ?? null,
  });
  const last = run.months[run.months.length - 1]?.month;
  // The link moves to the run's latest month; an older month's stale link (deleted action) is cleared.
  const runMonths = new Set(run.months.map((m) => m.month));
  const results = row.results.map((r) => {
    if (!runMonths.has(r.month)) return r;
    const { correctiveActionRef: _old, ...rest } = r;
    return r.month === last ? { ...rest, correctiveActionRef: ca.ref } : rest;
  });
  await ctx.db
    .update(qualityObjective)
    .set({ results })
    .where(and(eq(qualityObjective.id, id), eq(qualityObjective.orgId, orgId)));
  await record(ctx, orgId, actorUserId, "corrective_action", id);
  return { correctiveAction: ca, objective: describe(await getRow(ctx, orgId, id), today(ctx)) };
}

// ---- on-time delivery from a shipments export (@shared/shipments-import) ----

export interface ShipmentsImportInput {
  csv: string;
  apply: boolean;
  dateOrder?: DateOrder;
  graceDays?: number;
  /** A customerKey from the preview's list, for one customer's on-time figure; empty for all. */
  customer?: string;
}

/**
 * Reads a shipments export into a typed objective's monthly results: each ended month the file has
 * shipments in gets the share shipped on time, with a note naming the late lines. The preview says
 * which months would be added and which typed results it would replace; applying writes them in one
 * update with one audit entry. Months before the objective's first month, or after it was retired,
 * are left out and said so. An objective that fills from the NCR log or the gauge list refuses, as it
 * refuses a typed month. The preview works on every plan; writing needs the quality plan.
 */
export async function importShipments(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  id: string,
  input: ShipmentsImportInput,
) {
  const row = await getRow(ctx, orgId, id);
  assertTyped(row);
  const on = today(ctx);
  const plan = planShipmentsImport(input.csv, on, input.dateOrder);
  const customers = shipmentCustomers(plan.lines);
  const chosen = input.customer
    ? customers.find((c) => c.key === customerKey(input.customer ?? ""))
    : undefined;
  const months = onTimeMonths(plan.lines, on, {
    graceDays: input.graceDays,
    customer: input.customer ?? "",
    customerName: chosen?.name,
  });
  const issues = [...plan.issues];
  const lastMonth = row.retiredOn ? row.retiredOn.slice(0, 7) : null;
  const early = months.filter((m) => m.month < row.startMonth).map((m) => m.month);
  const late = lastMonth ? months.filter((m) => m.month > lastMonth).map((m) => m.month) : [];
  if (early.length)
    issues.push({
      line: null,
      message: `${early.length} month${early.length === 1 ? "" : "s"} before this objective's first month (${row.startMonth}) left out: ${early[0]} to ${early[early.length - 1]}. Move its first month back to record them.`,
    });
  if (late.length)
    issues.push({
      line: null,
      message: `${late.length} month${late.length === 1 ? "" : "s"} after the objective was retired left out.`,
    });
  const kept = months
    .filter((m) => m.month >= row.startMonth && (!lastMonth || m.month <= lastMonth))
    .slice(-MAX_OBJECTIVE_RESULTS);
  const byMonth = new Map(row.results.map((r) => [r.month, r]));
  let results = row.results;
  for (const m of kept)
    results = upsertResult(results, { month: m.month, value: m.value, note: m.note });
  if (results.length > MAX_OBJECTIVE_RESULTS)
    issues.push({
      line: null,
      message: `An objective keeps at most ${MAX_OBJECTIVE_RESULTS} monthly results; import a shorter range.`,
    });
  const preview = {
    columns: plan.columns,
    dates: plan.dates,
    counted: kept.reduce((s, m) => s + m.shipped, 0),
    linesRead: plan.lines.length,
    notShipped: plan.notShipped,
    customers,
    customer: chosen?.key ?? "",
    months: kept.map((m) => ({
      month: m.month,
      shipped: m.shipped,
      onTime: m.onTime,
      value: m.value,
      note: m.note,
      met: meetsTarget(row, m.value),
      replaces: byMonth.get(m.month)?.value ?? null,
    })),
    issues,
    applied: false,
  };
  if (!input.apply) return preview;
  await assertQualityPlan(ctx, orgId);
  if (!kept.length) throw badRequest("No ended month in the file has shipments to record.");
  if (results.length > MAX_OBJECTIVE_RESULTS)
    throw conflict(`An objective keeps at most ${MAX_OBJECTIVE_RESULTS} monthly results.`);
  await ctx.db
    .update(qualityObjective)
    .set({ results })
    .where(and(eq(qualityObjective.id, id), eq(qualityObjective.orgId, orgId)));
  await record(ctx, orgId, actorUserId, "results_import", id);
  return { ...preview, applied: true, objective: describe(await getRow(ctx, orgId, id), on) };
}
