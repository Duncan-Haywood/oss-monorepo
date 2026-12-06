// Change orders adjust schedule-of-values lines (existing ones, or new lines they create). Pending
// change orders do not count; approved ones count in every pay app whose period ends on/after the
// approval date. Approved change orders are immutable. One signed on or before the end of a period
// already submitted keeps its true date and counts from the day after that period (`countsFrom`),
// so submitted applications never change. An item may carry a cost budget change; approving the
// change order moves the job-cost budgets by it, on plans with job costing
// (src/shared/change-order-budget.ts).
import type { ChangeOrderInputBody } from "@shared/api/schemas";
import {
  type BudgetPlan,
  type BudgetSplit,
  changesBudget,
  planBudgetMoves,
} from "@shared/change-order-budget";
import { COST_CATEGORIES } from "@shared/job-cost";
import { addDays } from "@shared/lien-deadline";
import { and, eq, inArray, max, ne } from "drizzle-orm";
import type { AppContext } from "../../context";
import {
  changeOrderItems,
  changeOrders,
  jobCostBudgets,
  jobCostTypeBudgets,
  payAppLines,
  payApps,
  sovLines,
} from "../../db/schema";
import { badRequest, conflict, notFound } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { orgPlan } from "../billing";
import { lastLockedPeriodTo, loadBundle } from "./bundle";

/**
 * The latest "date sent" a change order may carry: UTC's today plus a day's grace, since the user's
 * own today (the page's "Mark sent today") runs ahead of UTC's east of Greenwich. Same rule as a
 * lien waiver's date sent (waivers.ts).
 */
const latestSentOn = (ctx: AppContext) => addDays(ctx.now().toISOString().slice(0, 10), 1);

export async function createChangeOrder(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  input: ChangeOrderInputBody,
) {
  if (input.submittedOn && input.submittedOn > latestSentOn(ctx)) {
    throw badRequest("The date sent cannot be in the future");
  }
  const b = await loadBundle(ctx, orgId, projectId);
  if (b.changeOrders.some((co) => co.number === input.number)) {
    throw conflict(`Change order ${input.number} already exists`);
  }
  const known = new Set(b.sov.map((l) => l.id));
  const coId = newId("cor");
  const maxOrder = await ctx.db
    .select({ m: max(sovLines.sortOrder) })
    .from(sovLines)
    .where(and(eq(sovLines.orgId, orgId), eq(sovLines.projectId, projectId)))
    .get();
  let order = (maxOrder?.m ?? 0) + 1;
  const newLines: (typeof sovLines.$inferInsert)[] = [];
  const items: (typeof changeOrderItems.$inferInsert)[] = [];
  for (const item of input.items) {
    let sovLineId: string;
    if ("sovLineId" in item) {
      if (!known.has(item.sovLineId)) throw badRequest("Unknown schedule of values line");
      sovLineId = item.sovLineId;
    } else {
      sovLineId = newId("sov");
      newLines.push({
        id: sovLineId,
        orgId,
        projectId,
        itemNumber: item.newLine.itemNumber,
        description: item.newLine.description,
        originalCents: 0,
        sortOrder: order++,
        changeOrderId: coId,
      });
    }
    items.push({
      id: newId("coi"),
      orgId,
      changeOrderId: coId,
      sovLineId,
      amountCents: item.amountCents,
      budgetCents: item.budgetCents ?? null,
      budgetSplit: item.budgetCents != null ? (item.budgetSplit ?? null) : null,
    });
  }
  await ctx.db.batch([
    ctx.db.insert(changeOrders).values({
      id: coId,
      orgId,
      projectId,
      number: input.number,
      description: input.description,
      submittedOn: input.submittedOn ?? null,
      scheduleDays: input.scheduleDays ?? null,
    }),
    ...(newLines.length ? [ctx.db.insert(sovLines).values(newLines)] : []),
    ctx.db.insert(changeOrderItems).values(items),
  ]);
  return coId;
}

async function getPending(ctx: AppContext, orgId: string, projectId: string, coId: string) {
  const co = await ctx.db
    .select()
    .from(changeOrders)
    .where(
      and(
        eq(changeOrders.id, coId),
        eq(changeOrders.orgId, orgId),
        eq(changeOrders.projectId, projectId),
      ),
    )
    .get();
  if (!co) throw notFound("Change order");
  if (co.status !== "pending") throw conflict(`Change order is already ${co.status}`);
  return co;
}

export async function approveChangeOrder(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  coId: string,
  approvedOn: string,
  /** Who approved it, recorded on any budget it moves. */
  userId: string | null = null,
) {
  const co = await getPending(ctx, orgId, projectId, coId);
  // GCs often sign a change order during a month already billed (or the day the pay app went in).
  // The signing date is kept as it is, and the change order counts from the day after the last
  // submitted period, so the submitted application, its PDF and its certificate never change.
  const locked = lastLockedPeriodTo(await loadBundle(ctx, orgId, projectId));
  const countsFrom = locked && approvedOn <= locked ? addDays(locked, 1) : null;
  const budget = await budgetStatements(ctx, orgId, projectId, co.id, userId);
  await ctx.db.batch([
    ctx.db
      .update(changeOrders)
      .set({ status: "approved", approvedOn, countsFrom, budgetMovedCents: budget.movedCents })
      .where(and(eq(changeOrders.id, coId), eq(changeOrders.orgId, orgId))),
    ...budget.statements,
  ]);
  return budget.plan;
}

/**
 * The job-cost budget moves approving a change order makes (src/shared/change-order-budget.ts), as
 * statements to run with the approval, on plans with job costing. A line's budget row is updated
 * by its id (so a budget saved by hand in between is not overwritten by a stale insert), and a moved
 * split writes only the types the change order names.
 */
async function budgetStatements(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  coId: string,
  userId: string | null,
) {
  const none = { statements: [], movedCents: null, plan: { moves: [], skipped: [] } as BudgetPlan };
  const items = await ctx.db
    .select()
    .from(changeOrderItems)
    .where(and(eq(changeOrderItems.orgId, orgId), eq(changeOrderItems.changeOrderId, coId)));
  if (!items.some(changesBudget)) return none;
  const { plan } = await orgPlan(ctx, orgId);
  if (!plan.jobCosting) return none;
  const ids = [...new Set(items.map((i) => i.sovLineId))];
  const [budgets, types, created] = await Promise.all([
    ctx.db
      .select()
      .from(jobCostBudgets)
      .where(and(eq(jobCostBudgets.orgId, orgId), inArray(jobCostBudgets.sovLineId, ids))),
    ctx.db
      .select()
      .from(jobCostTypeBudgets)
      .where(and(eq(jobCostTypeBudgets.orgId, orgId), inArray(jobCostTypeBudgets.sovLineId, ids))),
    ctx.db
      .select({ id: sovLines.id })
      .from(sovLines)
      .where(and(eq(sovLines.orgId, orgId), eq(sovLines.changeOrderId, coId))),
  ]);
  const splits = new Map<string, BudgetSplit>();
  for (const t of types) {
    const s = splits.get(t.sovLineId) ?? {};
    s[t.category] = t.budgetCents;
    splits.set(t.sovLineId, s);
  }
  const now = budgets.map((b) => ({
    sovLineId: b.sovLineId,
    budgetCents: b.budgetCents,
    split: splits.get(b.sovLineId) ?? null,
  }));
  const moves = planBudgetMoves(
    items.map((i) => ({
      sovLineId: i.sovLineId,
      budgetCents: i.budgetCents,
      budgetSplit: i.budgetSplit,
    })),
    now,
    new Set(created.map((l) => l.id)),
  );
  if (moves.moves.length === 0) return { ...none, plan: moves };
  const rowOf = new Map(budgets.map((b) => [b.sovLineId, b]));
  // biome-ignore lint/suspicious/noExplicitAny: drizzle's batch item type is not exported
  const statements: any[] = [];
  for (const m of moves.moves) {
    const row = rowOf.get(m.sovLineId);
    if (row) {
      statements.push(
        ctx.db
          .update(jobCostBudgets)
          .set({ budgetCents: m.afterCents, updatedBy: userId, updatedAt: ctx.now() })
          .where(and(eq(jobCostBudgets.orgId, orgId), eq(jobCostBudgets.id, row.id))),
      );
    } else {
      statements.push(
        ctx.db.insert(jobCostBudgets).values({
          id: newId("jcb"),
          orgId,
          projectId,
          sovLineId: m.sovLineId,
          budgetCents: m.afterCents,
          updatedBy: userId,
        }),
      );
    }
    if (!m.split) continue;
    for (const category of COST_CATEGORIES) {
      const v = m.split[category];
      if (v === undefined || v === splits.get(m.sovLineId)?.[category]) continue;
      statements.push(
        ctx.db
          .insert(jobCostTypeBudgets)
          .values({
            id: newId("jct"),
            orgId,
            projectId,
            sovLineId: m.sovLineId,
            category,
            budgetCents: v,
            updatedBy: userId,
          })
          .onConflictDoUpdate({
            target: [jobCostTypeBudgets.sovLineId, jobCostTypeBudgets.category],
            set: { budgetCents: v, updatedBy: userId, updatedAt: ctx.now() },
          }),
      );
    }
  }
  const movedCents = moves.moves.reduce((s, m) => s + m.afterCents - (m.beforeCents ?? 0), 0);
  return { statements, movedCents, plan: moves };
}

/** Records the date a pending change order went to the GC (null clears it). */
export async function setChangeOrderSubmitted(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  coId: string,
  submittedOn: string | null,
) {
  await getPending(ctx, orgId, projectId, coId);
  if (submittedOn !== null && submittedOn > latestSentOn(ctx)) {
    throw badRequest("The date sent cannot be in the future");
  }
  await ctx.db
    .update(changeOrders)
    .set({ submittedOn })
    .where(and(eq(changeOrders.id, coId), eq(changeOrders.orgId, orgId)));
}

/**
 * Records that an email draft about a pending change order was copied or opened today ("last
 * chased"). Returns the date stored. Approved and rejected change orders have no draft (409).
 */
export async function recordChangeOrderEmailed(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  coId: string,
): Promise<string> {
  await getPending(ctx, orgId, projectId, coId);
  const today = ctx.now().toISOString().slice(0, 10);
  await ctx.db
    .update(changeOrders)
    .set({ lastEmailedOn: today })
    .where(and(eq(changeOrders.id, coId), eq(changeOrders.orgId, orgId)));
  return today;
}

/** Records the contract time a pending change order asks for (null: not stated). */
export async function setChangeOrderSchedule(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  coId: string,
  scheduleDays: number | null,
) {
  await getPending(ctx, orgId, projectId, coId);
  await ctx.db
    .update(changeOrders)
    .set({ scheduleDays })
    .where(and(eq(changeOrders.id, coId), eq(changeOrders.orgId, orgId)));
}

export async function rejectChangeOrder(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  coId: string,
) {
  await getPending(ctx, orgId, projectId, coId);
  await ctx.db
    .update(changeOrders)
    .set({ status: "rejected" })
    .where(and(eq(changeOrders.id, coId), eq(changeOrders.orgId, orgId)));
}

/** Deletes a pending change order and any lines it created that were never billed. */
export async function deleteChangeOrder(
  ctx: AppContext,
  orgId: string,
  projectId: string,
  coId: string,
) {
  await getPending(ctx, orgId, projectId, coId);
  const billed = await ctx.db
    .select({ id: payAppLines.id })
    .from(payAppLines)
    .innerJoin(sovLines, eq(sovLines.id, payAppLines.sovLineId))
    .innerJoin(payApps, eq(payApps.id, payAppLines.payAppId))
    .where(
      and(
        eq(payAppLines.orgId, orgId),
        eq(sovLines.changeOrderId, coId),
        ne(payApps.status, "draft"),
      ),
    )
    .get();
  if (billed)
    throw conflict("A line from this change order was billed on a submitted pay application");
  await ctx.db.batch([
    ctx.db
      .delete(changeOrders)
      .where(and(eq(changeOrders.id, coId), eq(changeOrders.orgId, orgId))),
    ctx.db.delete(sovLines).where(and(eq(sovLines.changeOrderId, coId), eq(sovLines.orgId, orgId))),
  ]);
}
