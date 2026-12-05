// Incident response plan and tests (IR.L2-3.6.1, 3.6.2[c]-[d], 3.6.3; src/shared/incident-response).
// One plan per org, any number of tests. Tenant-scoped; every write is audited. Approval is a separate
// step (admins), checked against approvalProblems, so a plan that misses a phase cannot be marked
// approved. On every plan, like the incident register: being ready to report in 72 hours is not a
// paid feature.
import {
  approvalProblems,
  EMPTY_PLAN,
  type IrAction,
  type IrContact,
  type IrPhase,
  type IrPlanFields,
  type IrTestFields,
  type IrTestKind,
  irAttention,
  irDueDates,
  irObjectives,
  MAX_IR_TESTS_PER_ORG,
  validatePlan,
  validateTest,
} from "@shared/incident-response";
import { and, count, desc, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { incident, incidentResponsePlan, incidentResponseTest } from "../../db/schema";
import { badRequest, conflict, notFound } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { audit } from "../audit";

export type IrPlanRow = typeof incidentResponsePlan.$inferSelect;
export type IrTestRow = typeof incidentResponseTest.$inferSelect;

const today = (ctx: AppContext) => ctx.now().toISOString().slice(0, 10);

export interface IrPlanInput {
  lead?: string;
  deputy?: string;
  dibnetReporter?: string;
  certificateHolder?: string;
  certificateExpires?: string | null;
  internalOfficials?: string;
  externalAuthorities?: string;
  contacts?: IrContact[];
  phases?: Partial<Record<IrPhase, string>>;
  testIntervalMonths?: number;
}

export interface IrTestInput {
  heldOn: string;
  kind: IrTestKind;
  scenario: string;
  participants?: string;
  phases?: IrPhase[];
  findings?: string;
  actions?: IrAction[];
}

const planFields = (r: IrPlanRow | undefined): IrPlanFields | null =>
  r
    ? {
        lead: r.lead,
        deputy: r.deputy,
        dibnetReporter: r.dibnetReporter,
        certificateHolder: r.certificateHolder,
        certificateExpires: r.certificateExpires,
        internalOfficials: r.internalOfficials,
        externalAuthorities: r.externalAuthorities,
        contacts: r.contacts,
        phases: r.phases,
        testIntervalMonths: r.testIntervalMonths,
        approvedOn: r.approvedOn,
        approvedBy: r.approvedBy,
      }
    : null;

export async function getPlan(ctx: AppContext, orgId: string): Promise<IrPlanFields | null> {
  const row = await ctx.db
    .select()
    .from(incidentResponsePlan)
    .where(eq(incidentResponsePlan.orgId, orgId))
    .get();
  return planFields(row);
}

export async function listTests(ctx: AppContext, orgId: string): Promise<IrTestRow[]> {
  return ctx.db
    .select()
    .from(incidentResponseTest)
    .where(eq(incidentResponseTest.orgId, orgId))
    .orderBy(desc(incidentResponseTest.heldOn))
    .all();
}

export async function getTest(ctx: AppContext, orgId: string, id: string): Promise<IrTestRow> {
  const row = await ctx.db
    .select()
    .from(incidentResponseTest)
    .where(and(eq(incidentResponseTest.id, id), eq(incidentResponseTest.orgId, orgId)))
    .get();
  if (!row) throw notFound("Incident response test");
  return row;
}

/** GET /incident-response: the plan (or null), the tests, the objectives and the dashboard summary. */
export async function irOverview(ctx: AppContext, orgId: string) {
  const [plan, tests, n] = await Promise.all([
    getPlan(ctx, orgId),
    listTests(ctx, orgId),
    ctx.db.select({ n: count() }).from(incident).where(eq(incident.orgId, orgId)).get(),
  ]);
  const d = today(ctx);
  return {
    today: d,
    plan,
    approvalProblems: approvalProblems(plan ?? EMPTY_PLAN),
    tests,
    objectives: irObjectives(plan, tests, d, n?.n ?? 0),
    attention: irAttention(plan, tests, d),
  };
}

export async function irDueDatesFor(ctx: AppContext, orgId: string) {
  const [plan, tests] = await Promise.all([getPlan(ctx, orgId), listTests(ctx, orgId)]);
  return irDueDates(plan, tests);
}

/**
 * Saves the plan's fields. Any change to an approved plan returns it to draft: the approval was of
 * the text as it stood, and an assessor reads the approval date as covering what is written.
 */
export async function savePlan(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  patch: IrPlanInput,
): Promise<IrPlanFields> {
  const current = (await getPlan(ctx, orgId)) ?? EMPTY_PLAN;
  // A key sent as undefined (absent from the request) keeps the saved value.
  const given = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
  const merged: IrPlanFields = { ...current, ...given, approvedOn: null, approvedBy: "" };
  const errors = validatePlan(merged);
  if (errors.length) throw badRequest(errors.join(" "));
  await ctx.db
    .insert(incidentResponsePlan)
    .values({ orgId, ...merged })
    .onConflictDoUpdate({ target: incidentResponsePlan.orgId, set: { ...merged } });
  await audit(ctx, {
    orgId,
    actorUserId,
    action: "incident_response.plan_save",
    targetType: "incident_response_plan",
    targetId: orgId,
  });
  return merged;
}

export async function approvePlan(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  approvedBy: string,
): Promise<IrPlanFields> {
  const current = await getPlan(ctx, orgId);
  if (!current) throw badRequest("Write the plan before approving it.");
  const problems = approvalProblems(current);
  if (problems.length) throw badRequest(problems.join(" "));
  const by = approvedBy.trim();
  if (!by) throw badRequest("Say who approved the plan.");
  const merged: IrPlanFields = { ...current, approvedOn: today(ctx), approvedBy: by };
  const errors = validatePlan(merged);
  if (errors.length) throw badRequest(errors.join(" "));
  await ctx.db
    .update(incidentResponsePlan)
    .set({ approvedOn: merged.approvedOn, approvedBy: merged.approvedBy })
    .where(eq(incidentResponsePlan.orgId, orgId));
  await audit(ctx, {
    orgId,
    actorUserId,
    action: "incident_response.plan_approve",
    targetType: "incident_response_plan",
    targetId: orgId,
  });
  return merged;
}

const TEST_DEFAULTS = { participants: "", phases: [] as IrPhase[], findings: "", actions: [] };

export async function createTest(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  input: IrTestInput,
): Promise<IrTestRow> {
  const values: IrTestFields = { ...TEST_DEFAULTS, ...input };
  const errors = validateTest(values, today(ctx));
  if (errors.length) throw badRequest(errors.join(" "));
  const existing = await ctx.db
    .select({ n: count() })
    .from(incidentResponseTest)
    .where(eq(incidentResponseTest.orgId, orgId))
    .get();
  if ((existing?.n ?? 0) >= MAX_IR_TESTS_PER_ORG)
    throw conflict(`At most ${MAX_IR_TESTS_PER_ORG} tests are kept.`);
  const id = newId("irt");
  await ctx.db
    .insert(incidentResponseTest)
    .values({ id, orgId, createdBy: actorUserId, ...values });
  await audit(ctx, {
    orgId,
    actorUserId,
    action: "incident_response.test_create",
    targetType: "incident_response_test",
    targetId: id,
  });
  return getTest(ctx, orgId, id);
}

export async function updateTest(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  id: string,
  patch: Partial<IrTestInput>,
): Promise<IrTestRow> {
  const row = await getTest(ctx, orgId, id);
  const merged: IrTestFields = {
    heldOn: row.heldOn,
    kind: row.kind,
    scenario: row.scenario,
    participants: row.participants,
    phases: row.phases,
    findings: row.findings,
    actions: row.actions,
    ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)),
  };
  const errors = validateTest(merged, today(ctx));
  if (errors.length) throw badRequest(errors.join(" "));
  await ctx.db
    .update(incidentResponseTest)
    .set(merged)
    .where(and(eq(incidentResponseTest.id, id), eq(incidentResponseTest.orgId, orgId)));
  await audit(ctx, {
    orgId,
    actorUserId,
    action: "incident_response.test_update",
    targetType: "incident_response_test",
    targetId: id,
  });
  return getTest(ctx, orgId, id);
}

export async function deleteTest(ctx: AppContext, orgId: string, actorUserId: string, id: string) {
  await getTest(ctx, orgId, id);
  await ctx.db
    .delete(incidentResponseTest)
    .where(and(eq(incidentResponseTest.id, id), eq(incidentResponseTest.orgId, orgId)));
  await audit(ctx, {
    orgId,
    actorUserId,
    action: "incident_response.test_delete",
    targetType: "incident_response_test",
    targetId: id,
  });
}
