// GET /api/orgs/:orgId/getting-started -> the first-run checklist (src/shared/getting-started.ts), read
// from row counts in the shop's own books. Viewers can read it; nothing is written.
// GET /api/orgs/:orgId/getting-started/years -> the span of dated rows (src/shared/books-span.ts), so an
// empty P&L or worksheet can say whether the shop has no books yet or just none in the range on screen.
import { mergeSpans } from "@shared/books-span";
import { gettingStarted } from "@shared/getting-started";
import { and, count, countDistinct, eq, isNull, max, min, sql } from "drizzle-orm";
import { Hono } from "hono";
import {
  expense,
  importBatch,
  inventoryItem,
  mileageTrip,
  platformCharge,
  sale,
} from "../../db/schema";
import type { AppEnv } from "../../types";

const routes = new Hono<AppEnv>();

routes.get("/", async (c) => {
  const { db } = c.var.ctx;
  const { orgId } = c.var.tenant;
  const orders = and(eq(sale.orgId, orgId), eq(sale.kind, "order"));
  const [imports, items, orderRows, unlinked, expenses, trips] = await Promise.all([
    db
      .select({ n: count(), platforms: countDistinct(importBatch.platform) })
      .from(importBatch)
      .where(eq(importBatch.orgId, orgId))
      .get(),
    db.select({ n: count() }).from(inventoryItem).where(eq(inventoryItem.orgId, orgId)).get(),
    db.select({ n: count() }).from(sale).where(orders).get(),
    db
      .select({ n: count() })
      .from(sale)
      .where(and(orders, isNull(sale.inventoryItemId)))
      .get(),
    db.select({ n: count() }).from(expense).where(eq(expense.orgId, orgId)).get(),
    db.select({ n: count() }).from(mileageTrip).where(eq(mileageTrip.orgId, orgId)).get(),
  ]);
  return c.json(
    gettingStarted({
      imports: imports?.n ?? 0,
      platforms: imports?.platforms ?? 0,
      items: items?.n ?? 0,
      orders: orderRows?.n ?? 0,
      ordersWithoutCost: unlinked?.n ?? 0,
      expensesAndTrips: (expenses?.n ?? 0) + (trips?.n ?? 0),
    }),
  );
});

routes.get("/years", async (c) => {
  const { db } = c.var.ctx;
  const { orgId } = c.var.tenant;
  const spanOf = async (
    t: typeof sale | typeof platformCharge | typeof expense | typeof mileageTrip,
  ) => {
    const where = eq(t.orgId, orgId);
    const [range, years] = await Promise.all([
      db
        .select({ first: min(t.date), last: max(t.date) })
        .from(t)
        .where(where)
        .get(),
      db
        .selectDistinct({ y: sql<string>`substr(${t.date}, 1, 4)` })
        .from(t)
        .where(where),
    ]);
    return { first: range?.first ?? null, last: range?.last ?? null, years: years.map((r) => r.y) };
  };
  const parts = await Promise.all([sale, platformCharge, expense, mileageTrip].map(spanOf));
  return c.json(mergeSpans(parts));
});

export default routes;
