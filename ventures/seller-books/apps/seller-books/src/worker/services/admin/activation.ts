// The getting-started checklist counted across shops, for the owner's metrics: how many shops reached
// each step and on which step each one stalled, so the first change to onboarding goes where shops stop
// rather than where we guess (docs/ARCHITECTURE.md, "Onboarding"). Cross-tenant, so it selects shop ids,
// creation times and row counts only (no names, titles, amounts or any other tenant content), and each
// step is decided by the same rules as the shop's own checklist (src/shared/getting-started.ts, which
// GET /api/orgs/:orgId/getting-started feeds from the same counts). Sample shops are left out.
import {
  type ActivationFunnel,
  type ActivationStepDef,
  activationCohorts,
  type OrgActivation,
} from "@admin-metrics";
import { type GettingStartedCounts, gettingStarted } from "@shared/getting-started";
import { SAMPLE_METADATA } from "@shared/sample-shop";
import { count, eq, isNull, ne, or, sql } from "drizzle-orm";
import type { AppContext } from "../../context";
import {
  expense,
  importBatch,
  inventoryItem,
  mileageTrip,
  organization,
  sale,
} from "../../db/schema";

/** Short labels for the console; the keys and order are the checklist's own. */
const LABELS: Record<string, string> = {
  import: "Imported a marketplace report",
  cost: "Added stock costs",
  link: "Linked a sale to its item",
  expenses: "Logged an expense or trip",
};

export const ACTIVATION_DEFINITION =
  "A shop is one organization (sample shops left out); each step is done exactly as the shop's own getting-started checklist decides, from row counts in its books. Every step is required. Stalled = the first step not yet done.";

export async function activationFunnel(
  ctx: AppContext,
  since: Date,
  windowDays: number,
): Promise<ActivationFunnel> {
  const { db } = ctx;
  const realShop = or(isNull(organization.metadata), ne(organization.metadata, SAMPLE_METADATA));
  const [orgs, imports, items, orders, expenses, trips] = await Promise.all([
    db
      .select({ id: organization.id, createdAt: organization.createdAt })
      .from(organization)
      .where(realShop)
      .all(),
    db
      .select({ orgId: importBatch.orgId, n: count() })
      .from(importBatch)
      .groupBy(importBatch.orgId)
      .all(),
    db
      .select({ orgId: inventoryItem.orgId, n: count() })
      .from(inventoryItem)
      .groupBy(inventoryItem.orgId)
      .all(),
    db
      .select({
        orgId: sale.orgId,
        n: count(),
        unlinked:
          sql<number>`sum(case when ${sale.inventoryItemId} is null then 1 else 0 end)`.mapWith(
            Number,
          ),
      })
      .from(sale)
      .where(eq(sale.kind, "order"))
      .groupBy(sale.orgId)
      .all(),
    db.select({ orgId: expense.orgId, n: count() }).from(expense).groupBy(expense.orgId).all(),
    db
      .select({ orgId: mileageTrip.orgId, n: count() })
      .from(mileageTrip)
      .groupBy(mileageTrip.orgId)
      .all(),
  ]);

  const byOrg = (rows: { orgId: string; n: number }[]) => new Map(rows.map((r) => [r.orgId, r.n]));
  const importCount = byOrg(imports);
  const itemCount = byOrg(items);
  const expenseCount = byOrg(expenses);
  const tripCount = byOrg(trips);
  const orderRows = new Map(orders.map((o) => [o.orgId, o]));

  const counts = (orgId: string): GettingStartedCounts => {
    const o = orderRows.get(orgId);
    return {
      imports: importCount.get(orgId) ?? 0,
      // Only feeds the checklist's wording, never whether a step is done.
      platforms: 0,
      items: itemCount.get(orgId) ?? 0,
      orders: o?.n ?? 0,
      ordersWithoutCost: o?.unlinked ?? 0,
      expensesAndTrips: (expenseCount.get(orgId) ?? 0) + (tripCount.get(orgId) ?? 0),
    };
  };
  // The step list and its order come from the checklist itself; it has no optional steps.
  const defs: ActivationStepDef[] = gettingStarted(counts("")).steps.map((s) => ({
    key: s.key,
    label: LABELS[s.key] ?? s.title,
    optional: false,
  }));
  const rows: OrgActivation[] = orgs.map((o) => ({
    createdAt: o.createdAt,
    done: Object.fromEntries(gettingStarted(counts(o.id)).steps.map((s) => [s.key, s.done])),
  }));
  return {
    definition: ACTIVATION_DEFINITION,
    cohorts: activationCohorts(defs, rows, since, windowDays),
  };
}
