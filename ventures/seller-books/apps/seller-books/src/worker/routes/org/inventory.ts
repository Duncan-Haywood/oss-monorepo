// Inventory: items (each with a cost basis) and lots (bulk buys whose cost is spread over their items).
import { INVENTORY_STATUSES } from "@shared/enums";
import { MAX_RECEIPT_BYTES } from "@shared/receipts";
import { COUNT_OUTCOMES, type CountItem, MAX_COUNT_ITEMS } from "@shared/stock-count";
import { and, desc, eq, inArray, lte, type SQL, sql } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { Hono } from "hono";
import { z } from "zod";
import { rowsPerInsert } from "../../db/client";
import {
  inventoryItem,
  inventoryLot,
  itemCostAddition,
  purchaseReceipt,
  sale,
} from "../../db/schema";
import { badRequest, notFound } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { validate } from "../../lib/validate";
import { requireRole } from "../../middleware/tenant";
import { LOT_SPLITS } from "../../services/books/lots";
import {
  addPurchaseReceipt,
  deletePurchaseReceipt,
  listPurchaseReceipts,
  type PurchaseTarget,
  purchaseProofForYear,
  purchaseReceiptCounts,
  readPurchaseReceipt,
  setPurchaseReceiptRebuilt,
} from "../../services/books/purchase-receipts";
import { reallocateLot } from "../../services/books/service";
import { importInventorySheet } from "../../services/importers/inventory-store";
import type { AppEnv } from "../../types";
import { MAX_IMPORT_BYTES } from "./imports";
import { isoDate, page, pageQuery, positiveCents } from "./schemas";

const dollarsText = (cents: number) => `$${(cents / 100).toFixed(2)}`;

const routes = new Hono<AppEnv>();

const text = (max: number) => z.string().trim().max(max);

// ---- lots ------------------------------------------------------------------------------------------

const lotInput = z.object({
  name: text(200).min(1),
  acquiredDate: isoDate,
  vendor: text(200).nullish(),
  totalCostCents: positiveCents,
  /**
   * "even" (default), "value" (items without a typed-in cost share it by their expected price) or "receipt"
   * (by their price on the receipt, so sales tax and receipt-wide discounts are spread over them).
   */
  splitBy: z.enum(LOT_SPLITS).optional(),
  notes: text(2000).nullish(),
  /** Optional items to create in the lot right away. */
  items: z
    .array(
      z.object({
        title: text(300).min(1),
        sku: text(100).nullish(),
        costCents: positiveCents.nullish(),
        /** Where this item came from when not the lot's vendor. */
        source: text(200).nullish(),
        /** What the seller expects it to sell for (the "value" split). */
        estimatedValueCents: positiveCents.nullish(),
        /** Its price on the receipt, before tax (the "receipt" split). */
        receiptPriceCents: positiveCents.nullish(),
      }),
    )
    .max(500)
    .optional(),
});

routes.get("/lots", async (c) => {
  const { orgId } = c.var.tenant;
  const lots = await c.var.ctx.db
    .select()
    .from(inventoryLot)
    .where(eq(inventoryLot.orgId, orgId))
    .orderBy(desc(inventoryLot.acquiredDate));
  const items = await c.var.ctx.db
    .select({
      lotId: inventoryItem.lotId,
      costCents: inventoryItem.costCents,
      materialsCents: inventoryItem.materialsCents,
      otherCostsCents: inventoryItem.otherCostsCents,
      costIsManual: inventoryItem.costIsManual,
      estimatedValueCents: inventoryItem.estimatedValueCents,
      receiptPriceCents: inventoryItem.receiptPriceCents,
      status: inventoryItem.status,
    })
    .from(inventoryItem)
    .where(eq(inventoryItem.orgId, orgId));
  const receipts = await purchaseReceiptCounts(c.var.ctx, orgId);
  return c.json({
    items: lots.map((l) => {
      const mine = items.filter((i) => i.lotId === l.id);
      // What was put into an item after buying it is not part of the lot's cost.
      const carried = mine.reduce(
        (s, i) => s + i.costCents - i.materialsCents - i.otherCostsCents,
        0,
      );
      const shared = mine.filter((i) => !i.costIsManual);
      return {
        ...l,
        itemCount: mine.length,
        soldCount: mine.filter((i) => i.status === "sold").length,
        unallocatedCents: Math.max(0, l.totalCostCents - carried),
        /** Items sharing the cost with no expected price: a "value" lot is split evenly while any. */
        missingValueCount: shared.filter((i) => !i.estimatedValueCents).length,
        /** Items sharing the cost with no receipt price: a "receipt" lot is split evenly while any. */
        missingReceiptPriceCount: shared.filter((i) => !i.receiptPriceCents).length,
        receiptCount: receipts.lots.get(l.id) ?? 0,
      };
    }),
  });
});

routes.post("/lots", requireRole("editor"), validate("json", lotInput), async (c) => {
  const { orgId } = c.var.tenant;
  const body = c.req.valid("json");
  const lotId = newId("lot");
  await c.var.ctx.db.insert(inventoryLot).values({
    id: lotId,
    orgId,
    name: body.name,
    acquiredDate: body.acquiredDate,
    vendor: body.vendor ?? null,
    totalCostCents: body.totalCostCents,
    splitBy: body.splitBy ?? "even",
    notes: body.notes ?? null,
  });
  const rows = (body.items ?? []).map((i) => ({
    id: newId("itm"),
    orgId,
    lotId,
    title: i.title,
    sku: i.sku || null,
    acquiredDate: body.acquiredDate,
    costCents: i.costCents ?? 0,
    costIsManual: i.costCents != null,
    source: i.source || null,
    estimatedValueCents: i.estimatedValueCents || null,
    receiptPriceCents: i.receiptPriceCents || null,
  }));
  const chunk = rowsPerInsert(inventoryItem);
  for (let i = 0; i < rows.length; i += chunk)
    await c.var.ctx.db.insert(inventoryItem).values(rows.slice(i, i + chunk));
  const result = await reallocateLot(c.var.ctx, orgId, lotId);
  return c.json(
    {
      id: lotId,
      itemCount: result.itemCount,
      unallocatedCents: result.unallocatedCents,
      warnings: result.warnings,
      splitUsed: result.splitUsed,
    },
    201,
  );
});

routes.get("/lots/:id", async (c) => {
  const { orgId } = c.var.tenant;
  const lot = await c.var.ctx.db
    .select()
    .from(inventoryLot)
    .where(and(eq(inventoryLot.id, c.req.param("id")), eq(inventoryLot.orgId, orgId)))
    .get();
  if (!lot) throw notFound("Lot");
  const items = await c.var.ctx.db
    .select()
    .from(inventoryItem)
    .where(and(eq(inventoryItem.orgId, orgId), eq(inventoryItem.lotId, lot.id)))
    .orderBy(inventoryItem.createdAt, sql`rowid`);
  return c.json({ ...lot, items });
});

routes.patch(
  "/lots/:id",
  requireRole("editor"),
  validate("json", lotInput.omit({ items: true }).partial()),
  async (c) => {
    const { orgId } = c.var.tenant;
    const body = c.req.valid("json");
    if (Object.keys(body).length === 0) throw badRequest("Nothing to update.");
    const res = await c.var.ctx.db
      .update(inventoryLot)
      .set(body)
      .where(and(eq(inventoryLot.id, c.req.param("id")), eq(inventoryLot.orgId, orgId)))
      .returning({ id: inventoryLot.id });
    if (res.length === 0) throw notFound("Lot");
    const result = await reallocateLot(c.var.ctx, orgId, c.req.param("id"));
    return c.json({
      ok: true,
      unallocatedCents: result.unallocatedCents,
      warnings: result.warnings,
      splitUsed: result.splitUsed,
    });
  },
);

routes.delete("/lots/:id", requireRole("editor"), async (c) => {
  const { orgId } = c.var.tenant;
  const id = c.req.param("id");
  const lot = await c.var.ctx.db
    .select({ id: inventoryLot.id })
    .from(inventoryLot)
    .where(and(eq(inventoryLot.id, id), eq(inventoryLot.orgId, orgId)))
    .get();
  if (!lot) throw notFound("Lot");
  // Items keep their allocated cost as a typed-in cost (lot_id becomes null via ON DELETE SET NULL).
  await c.var.ctx.db
    .update(inventoryItem)
    .set({ costIsManual: true })
    .where(and(eq(inventoryItem.orgId, orgId), eq(inventoryItem.lotId, id)));
  await c.var.ctx.db
    .delete(inventoryLot)
    .where(and(eq(inventoryLot.id, id), eq(inventoryLot.orgId, orgId)));
  return c.json({ ok: true });
});

// ---- items -----------------------------------------------------------------------------------------

const itemInput = z.object({
  title: text(300).min(1),
  sku: text(100).nullish(),
  acquiredDate: isoDate.optional(),
  /** Omit for an item in a lot to take its share of the lot cost. */
  costCents: positiveCents.nullish(),
  lotId: z.string().nullish(),
  /** Where it was bought (a store, a sale, a supplier); an item in a lot falls back to the lot's vendor. */
  source: text(200).nullish(),
  /** What the seller expects it to sell for (weights its share of a lot split by value). */
  estimatedValueCents: positiveCents.nullish(),
  /** Its price on the lot's receipt, before tax (weights its share of a lot split by receipt). */
  receiptPriceCents: positiveCents.nullish(),
});

routes.get(
  "/items",
  validate(
    "query",
    pageQuery.extend({
      status: z.enum(INVENTORY_STATUSES).optional(),
      sku: z.string().max(100).optional(),
    }),
  ),
  async (c) => {
    const { orgId } = c.var.tenant;
    const q = c.req.valid("query");
    const where: SQL[] = [eq(inventoryItem.orgId, orgId)];
    if (q.status) where.push(eq(inventoryItem.status, q.status));
    if (q.sku) where.push(eq(inventoryItem.sku, q.sku));
    const rows = await c.var.ctx.db
      .select()
      .from(inventoryItem)
      .where(and(...where))
      .orderBy(desc(inventoryItem.acquiredDate), inventoryItem.id)
      .limit(q.limit + 1)
      .offset(q.cursor);
    const receipts = await purchaseReceiptCounts(c.var.ctx, orgId);
    const out = page(rows, q.limit, q.cursor);
    return c.json({
      ...out,
      items: out.items.map((i) => ({
        ...i,
        receiptCount: receipts.items.get(i.id) ?? 0,
        /** The lot's receipts cover this item's cost too. */
        lotReceiptCount: i.lotId ? (receipts.lots.get(i.lotId) ?? 0) : 0,
      })),
    });
  },
);

routes.post("/items", requireRole("editor"), validate("json", itemInput), async (c) => {
  const { orgId } = c.var.tenant;
  const body = c.req.valid("json");
  let acquiredDate = body.acquiredDate;
  if (body.lotId) {
    const lot = await c.var.ctx.db
      .select()
      .from(inventoryLot)
      .where(and(eq(inventoryLot.id, body.lotId), eq(inventoryLot.orgId, orgId)))
      .get();
    if (!lot) throw notFound("Lot");
    acquiredDate ??= lot.acquiredDate;
  } else if (body.costCents == null) {
    throw badRequest("An item outside a lot needs its cost.");
  }
  if (!acquiredDate) throw badRequest("acquiredDate is required for an item outside a lot.");
  const id = newId("itm");
  await c.var.ctx.db.insert(inventoryItem).values({
    id,
    orgId,
    lotId: body.lotId ?? null,
    title: body.title,
    sku: body.sku || null,
    acquiredDate,
    costCents: body.costCents ?? 0,
    costIsManual: body.costCents != null,
    source: body.source || null,
    estimatedValueCents: body.estimatedValueCents || null,
    receiptPriceCents: body.receiptPriceCents || null,
  });
  if (body.lotId) await reallocateLot(c.var.ctx, orgId, body.lotId);
  const row = await c.var.ctx.db
    .select()
    .from(inventoryItem)
    .where(and(eq(inventoryItem.id, id), eq(inventoryItem.orgId, orgId)))
    .get();
  return c.json(row, 201);
});

/**
 * A sourcing sheet saved as CSV -> inventory items (services/importers/inventory-sheet.ts). `dryRun`
 * answers the same summary without writing, for the preview on the Inventory page.
 */
routes.post(
  "/items/import",
  requireRole("editor"),
  validate(
    "json",
    z.object({
      fileName: z.string().trim().min(1).max(200),
      csv: z.string().min(1).max(MAX_IMPORT_BYTES),
      dryRun: z.boolean().optional(),
    }),
  ),
  async (c) => {
    const { orgId } = c.var.tenant;
    const { csv, dryRun } = c.req.valid("json");
    const summary = await importInventorySheet(c.var.ctx, orgId, csv, dryRun === true);
    return c.json(summary, dryRun ? 200 : 201);
  },
);

routes.patch(
  "/items/:id",
  requireRole("editor"),
  validate(
    "json",
    z.object({
      title: text(300).min(1).optional(),
      sku: text(100).nullish(),
      source: text(200).nullish(),
      acquiredDate: isoDate.optional(),
      /** A number sets a typed-in cost; null returns a lot item to its share of the lot. */
      costCents: positiveCents.nullable().optional(),
      status: z.enum(["in_stock", "written_off", "personal_use"]).optional(),
      disposedDate: isoDate.nullish(),
      /** Expected price; null clears it. */
      estimatedValueCents: positiveCents.nullish(),
      /** Price on the lot's receipt, before tax; null clears it. */
      receiptPriceCents: positiveCents.nullish(),
      /**
       * A written-off item given to charity: what it was worth that day (fair market value; 0 when worthless).
       * Null clears it (written off, not donated). Only on an item written off, or being written off.
       */
      donatedValueCents: positiveCents.nullish(),
    }),
  ),
  async (c) => {
    const { orgId } = c.var.tenant;
    const body = c.req.valid("json");
    const db = c.var.ctx.db;
    const item = await db
      .select()
      .from(inventoryItem)
      .where(and(eq(inventoryItem.id, c.req.param("id")), eq(inventoryItem.orgId, orgId)))
      .get();
    if (!item) throw notFound("Item");
    if (body.status && item.status === "sold") {
      throw badRequest("This item is linked to a sale; unlink the sale to change its status.");
    }
    const patch: Partial<typeof inventoryItem.$inferInsert> = {};
    if (body.title !== undefined) patch.title = body.title;
    if (body.sku !== undefined) patch.sku = body.sku || null;
    if (body.source !== undefined) patch.source = body.source || null;
    if (body.acquiredDate !== undefined) patch.acquiredDate = body.acquiredDate;
    if (body.estimatedValueCents !== undefined)
      patch.estimatedValueCents = body.estimatedValueCents || null;
    if (body.receiptPriceCents !== undefined)
      patch.receiptPriceCents = body.receiptPriceCents || null;
    if (body.costCents !== undefined) {
      if (body.costCents === null && !item.lotId)
        throw badRequest("An item outside a lot needs its cost.");
      const added = item.materialsCents + item.otherCostsCents;
      if (body.costCents !== null && body.costCents < added)
        throw badRequest(
          `This item's cost includes ${dollarsText(added)} of materials and other costs added to it, so it cannot be less than that.`,
        );
      patch.costIsManual = body.costCents !== null;
      if (body.costCents !== null) patch.costCents = body.costCents;
    }
    if (body.status !== undefined) {
      patch.status = body.status;
      if (body.status === "in_stock") patch.disposedDate = null;
      else {
        if (!body.disposedDate)
          throw badRequest("disposedDate is required when an item leaves inventory.");
        patch.disposedDate = body.disposedDate;
      }
      // A donation is a kind of write-off: leaving that status leaves the donation behind.
      if (body.status !== "written_off") patch.donatedValueCents = null;
      // So is a later-year return to the store: putting the item back in stock (or calling it sold or used)
      // undoes the return, and its refund no longer lowers that year's purchases.
      if (body.status !== "written_off") patch.storeRefundCents = null;
    }
    if (body.donatedValueCents !== undefined && body.donatedValueCents !== null) {
      if ((body.status ?? item.status) !== "written_off")
        throw badRequest("Only an item written off can be marked donated; write it off first.");
      if (item.storeRefundCents != null && body.status === undefined)
        throw badRequest(
          "This item went back to the store for a refund, so it cannot also be donated. Put it back in stock first if that was a mistake.",
        );
      patch.donatedValueCents = body.donatedValueCents;
    } else if (body.donatedValueCents === null) patch.donatedValueCents = null;
    await db
      .update(inventoryItem)
      .set(patch)
      .where(and(eq(inventoryItem.id, item.id), eq(inventoryItem.orgId, orgId)));
    if (
      item.lotId &&
      (body.costCents !== undefined ||
        body.estimatedValueCents !== undefined ||
        body.receiptPriceCents !== undefined)
    )
      await reallocateLot(c.var.ctx, orgId, item.lotId);
    return c.json(
      await db
        .select()
        .from(inventoryItem)
        .where(and(eq(inventoryItem.id, item.id), eq(inventoryItem.orgId, orgId)))
        .get(),
    );
  },
);

// "Add to cost": materials or other costs (hauling) put into an item after it was bought. Each amount is a dated
// row (item_cost_addition) and raises the item's cost and its materials or other-costs total, so it sits in closing
// inventory while the item waits and leaves with it when it sells, and the Schedule C worksheet puts it on Part III
// line 38 (materials and supplies) or 39 (other costs) in the year of its date, not on line 36 with what the item
// cost to buy. With no date it is dated the day the item was bought. A negative amount takes back one typed in by
// mistake, never below zero. Items in a lot take it too: the lot's split shares only the buying cost
// (services/books/service.ts, reallocateLot). Only an item still in stock: one that has left inventory has its
// cost of goods in a year that may be filed.
routes.get("/items/:id/added-cost", async (c) => {
  const { orgId } = c.var.tenant;
  const db = c.var.ctx.db;
  const item = await db
    .select()
    .from(inventoryItem)
    .where(and(eq(inventoryItem.id, c.req.param("id")), eq(inventoryItem.orgId, orgId)))
    .get();
  if (!item) throw notFound("Item");
  const rows = await db
    .select()
    .from(itemCostAddition)
    .where(and(eq(itemCostAddition.orgId, orgId), eq(itemCostAddition.itemId, item.id)))
    .orderBy(itemCostAddition.date, itemCostAddition.createdAt);
  const dated = rows.reduce((s, r) => s + r.amountCents, 0);
  return c.json({
    items: rows,
    boughtCents: item.costCents - item.materialsCents - item.otherCostsCents,
    /** Added before amounts were dated: counted in the year the item was bought. */
    undatedCents: item.materialsCents + item.otherCostsCents - dated,
  });
});

routes.post(
  "/items/:id/added-cost",
  requireRole("editor"),
  validate(
    "json",
    z.object({
      kind: z.enum(["materials", "other"]),
      amountCents: z.number().int().min(-100_000_000).max(100_000_000),
      date: isoDate.optional(),
      note: text(200).nullish(),
    }),
  ),
  async (c) => {
    const { orgId } = c.var.tenant;
    const { kind, amountCents, date, note } = c.req.valid("json");
    if (amountCents === 0) throw badRequest("Type an amount other than zero.");
    const db = c.var.ctx.db;
    const item = await db
      .select()
      .from(inventoryItem)
      .where(and(eq(inventoryItem.id, c.req.param("id")), eq(inventoryItem.orgId, orgId)))
      .get();
    if (!item) throw notFound("Item");
    if (item.status !== "in_stock")
      throw badRequest("Only an item in stock can take added cost: this one has left inventory.");
    if (item.returnSaleId)
      throw badRequest(
        "This item came back on a refund at its original cost; add to the cost of a new item instead.",
      );
    const day = date ?? item.acquiredDate;
    if (day < item.acquiredDate)
      throw badRequest(`The date is before the item was bought (${item.acquiredDate}).`);
    const column = kind === "materials" ? "materialsCents" : "otherCostsCents";
    const next = item[column] + amountCents;
    if (next < 0)
      throw badRequest(
        `Only ${dollarsText(item[column])} of ${kind === "materials" ? "materials" : "other costs"} has been added to this item.`,
      );
    const col = kind === "materials" ? inventoryItem.materialsCents : inventoryItem.otherCostsCents;
    await db.batch([
      db.insert(itemCostAddition).values({
        id: newId("ica"),
        orgId,
        itemId: item.id,
        date: day,
        kind,
        amountCents,
        note: note || null,
      }),
      db
        .update(inventoryItem)
        .set({
          [column]: sql`${col} + ${amountCents}`,
          costCents: sql`${inventoryItem.costCents} + ${amountCents}`,
        })
        .where(and(eq(inventoryItem.id, item.id), eq(inventoryItem.orgId, orgId))),
    ]);
    return c.json(
      await db
        .select()
        .from(inventoryItem)
        .where(and(eq(inventoryItem.id, item.id), eq(inventoryItem.orgId, orgId)))
        .get(),
    );
  },
);

/** Removes one dated amount (and takes it off the item), while the item is in stock. */
routes.delete("/items/:id/added-cost/:aid", requireRole("editor"), async (c) => {
  const { orgId } = c.var.tenant;
  const db = c.var.ctx.db;
  const item = await db
    .select()
    .from(inventoryItem)
    .where(and(eq(inventoryItem.id, c.req.param("id")), eq(inventoryItem.orgId, orgId)))
    .get();
  if (!item) throw notFound("Item");
  if (item.status !== "in_stock")
    throw badRequest("This item has left inventory; its cost stays as it was when it left.");
  const row = await db
    .select()
    .from(itemCostAddition)
    .where(
      and(
        eq(itemCostAddition.id, c.req.param("aid")),
        eq(itemCostAddition.orgId, orgId),
        eq(itemCostAddition.itemId, item.id),
      ),
    )
    .get();
  if (!row) throw notFound("Added cost");
  const column = row.kind === "materials" ? "materialsCents" : "otherCostsCents";
  if (item[column] - row.amountCents < 0)
    throw badRequest("Removing this would take the item's added cost below zero.");
  const col =
    row.kind === "materials" ? inventoryItem.materialsCents : inventoryItem.otherCostsCents;
  await db.batch([
    db
      .delete(itemCostAddition)
      .where(and(eq(itemCostAddition.id, row.id), eq(itemCostAddition.orgId, orgId))),
    db
      .update(inventoryItem)
      .set({
        [column]: sql`${col} - ${row.amountCents}`,
        costCents: sql`${inventoryItem.costCents} - ${row.amountCents}`,
      })
      .where(and(eq(inventoryItem.id, item.id), eq(inventoryItem.orgId, orgId))),
  ]);
  return c.json({ ok: true });
});

// "Returned to the store" (2026-11-30, returned-to-store): an item from a lot taken back for a refund, in one
// step. The item leaves the books, the lot's total drops by the refund and the rest of the lot is split again,
// so the store's money back comes off the year's purchases (IRS Publication 334: "Reduce your purchases by
// any returns") and nothing of the returned item stays in closing inventory. A refund below the item's share
// (a restocking fee, a coupon the store takes back) leaves the difference in the lot, carried by what is
// left. The lot's notes keep a line naming what went back, when, and for how much; a receipt kept on the item
// itself moves to the lot, so the proof of the purchase is not deleted with it. Refused: an item not in a
// lot (delete it instead), one no longer in stock, one with costs added to it (take those back first, since
// they were not bought from the store), a refund above the lot's total and a date before the lot was bought.
//
// A return in a later year than the lot (2026-11-30, return-later-year; a December haul taken back in
// January) does not lower the lot: that would rewrite the year it was bought, whose purchases and closing
// inventory may already be filed. The item stays on the books, written off on the day it went back with the
// refund kept on it (`storeRefundCents`): the year bought keeps it as a purchase on hand at December 31, and
// the year of the return has it in opening inventory, out of closing inventory, and its refund off line 36
// (services/books/schedule-c.ts). The lot's split and the receipt stay as they are.
routes.post(
  "/items/:id/return-to-store",
  requireRole("editor"),
  validate(
    "json",
    z.object({
      /** What the store gave back, sales tax included. */
      refundCents: positiveCents,
      /** The day it went back; today when left out. */
      date: isoDate.optional(),
    }),
  ),
  async (c) => {
    const { orgId } = c.var.tenant;
    const body = c.req.valid("json");
    const db = c.var.ctx.db;
    const item = await db
      .select()
      .from(inventoryItem)
      .where(and(eq(inventoryItem.id, c.req.param("id")), eq(inventoryItem.orgId, orgId)))
      .get();
    if (!item) throw notFound("Item");
    if (!item.lotId)
      throw badRequest(
        "Only an item in a lot is returned this way; delete an item bought on its own instead.",
      );
    if (item.status !== "in_stock")
      throw badRequest("Only an item still in stock can go back to the store.");
    if (item.materialsCents + item.otherCostsCents !== 0)
      throw badRequest(
        "This item has materials or other costs added to it; take those back first, since the store does not refund them.",
      );
    const lot = await db
      .select()
      .from(inventoryLot)
      .where(and(eq(inventoryLot.id, item.lotId), eq(inventoryLot.orgId, orgId)))
      .get();
    if (!lot) throw notFound("Lot");
    const date = body.date ?? new Date().toISOString().slice(0, 10);
    if (date < lot.acquiredDate)
      throw badRequest(
        `The lot was bought on ${lot.acquiredDate}; a return cannot be before that.`,
      );
    if (body.refundCents > lot.totalCostCents)
      throw badRequest(
        `The refund (${dollarsText(body.refundCents)}) is more than the lot's total (${dollarsText(lot.totalCostCents)}).`,
      );
    const line = `Returned to the store ${date}: ${item.title}${item.sku ? ` (${item.sku})` : ""}, ${dollarsText(body.refundCents)} back.`;
    const notes = (lot.notes ? `${lot.notes}\n${line}` : line).slice(-2000);
    if (date.slice(0, 4) !== lot.acquiredDate.slice(0, 4)) {
      // Later year: keep the item and the lot as they are, write the item off with the refund on it.
      await db.batch([
        db
          .update(inventoryItem)
          .set({
            status: "written_off",
            disposedDate: date,
            donatedValueCents: null,
            storeRefundCents: body.refundCents,
          })
          .where(and(eq(inventoryItem.id, item.id), eq(inventoryItem.orgId, orgId))),
        db
          .update(inventoryLot)
          .set({ notes })
          .where(and(eq(inventoryLot.id, lot.id), eq(inventoryLot.orgId, orgId))),
      ]);
      return c.json({
        ok: true,
        lotId: lot.id,
        laterYear: true,
        totalCostCents: lot.totalCostCents,
        /** The item's cost less the refund: in cost of goods sold in the year of the return. */
        keptInLotCents: 0,
        notRefundedCents: item.costCents - body.refundCents,
        purchasesLoweredInYear: Number(date.slice(0, 4)),
        warnings: [] as string[],
      });
    }
    const totalCostCents = lot.totalCostCents - body.refundCents;
    await db.batch([
      // A buyer's refund that brought this item back keeps pointing at another item of its order, if any.
      db
        .update(sale)
        .set({
          inventoryItemId: sql`(select ii.id from inventory_item ii where ii.org_id = ${orgId} and ii.sold_by_sale_id = "sale"."id" and ii.id <> ${item.id} order by ii.acquired_date, ii.id limit 1)`,
        })
        .where(and(eq(sale.orgId, orgId), eq(sale.inventoryItemId, item.id))),
      db
        .update(purchaseReceipt)
        .set({ itemId: null, lotId: lot.id })
        .where(and(eq(purchaseReceipt.orgId, orgId), eq(purchaseReceipt.itemId, item.id))),
      db
        .delete(inventoryItem)
        .where(and(eq(inventoryItem.id, item.id), eq(inventoryItem.orgId, orgId))),
      db
        .update(inventoryLot)
        .set({ totalCostCents, notes })
        .where(and(eq(inventoryLot.id, lot.id), eq(inventoryLot.orgId, orgId))),
    ]);
    const result = await reallocateLot(c.var.ctx, orgId, lot.id);
    return c.json({
      ok: true,
      lotId: lot.id,
      totalCostCents,
      /** What the item carried before it went back, less the refund: left in the lot (a restocking fee). */
      keptInLotCents: Math.max(0, item.costCents - body.refundCents),
      itemCount: result.itemCount,
      unallocatedCents: result.unallocatedCents,
      warnings: result.warnings,
      splitUsed: result.splitUsed,
    });
  },
);

routes.delete("/items/:id", requireRole("editor"), async (c) => {
  const { orgId } = c.var.tenant;
  const db = c.var.ctx.db;
  const item = await db
    .select()
    .from(inventoryItem)
    .where(and(eq(inventoryItem.id, c.req.param("id")), eq(inventoryItem.orgId, orgId)))
    .get();
  if (!item) throw notFound("Item");
  // An order that sold this item and others keeps pointing at one of the others.
  await db.batch([
    db
      .update(sale)
      .set({
        // Columns written with their tables: drizzle renders ${sale.id} as a bare "id", which here bound to
        // inventory_item.id, so the order was always unlinked instead of moved to another item (2026-11-28).
        inventoryItemId: sql`(select ii.id from inventory_item ii where ii.org_id = ${orgId} and ii.sold_by_sale_id = "sale"."id" and ii.id <> ${item.id} order by ii.acquired_date, ii.id limit 1)`,
      })
      .where(and(eq(sale.orgId, orgId), eq(sale.inventoryItemId, item.id))),
    db
      .delete(inventoryItem)
      .where(and(eq(inventoryItem.id, item.id), eq(inventoryItem.orgId, orgId))),
  ]);
  if (item.lotId) await reallocateLot(c.var.ctx, orgId, item.lotId);
  return c.json({ ok: true });
});

// ---- stock count (src/shared/stock-count.ts) -------------------------------------------------------

/** IN lists stay under D1's 100 bound parameters a statement, with room for the other conditions. */
const ID_SLICE = 90;
const slices = <T>(xs: T[]) =>
  Array.from({ length: Math.ceil(xs.length / ID_SLICE) }, (_, n) =>
    xs.slice(n * ID_SLICE, (n + 1) * ID_SLICE),
  );

/** The items a count on `asOf` expects: in stock now and bought on or before it. */
routes.get("/count", validate("query", z.object({ asOf: isoDate })), async (c) => {
  const { orgId } = c.var.tenant;
  const { asOf } = c.req.valid("query");
  const rows = await c.var.ctx.db
    .select({
      id: inventoryItem.id,
      title: inventoryItem.title,
      sku: inventoryItem.sku,
      acquiredDate: inventoryItem.acquiredDate,
      costCents: inventoryItem.costCents,
      source: inventoryItem.source,
      lotName: inventoryLot.name,
      lotVendor: inventoryLot.vendor,
    })
    .from(inventoryItem)
    .leftJoin(
      inventoryLot,
      and(eq(inventoryLot.id, inventoryItem.lotId), eq(inventoryLot.orgId, orgId)),
    )
    .where(
      and(
        eq(inventoryItem.orgId, orgId),
        eq(inventoryItem.status, "in_stock"),
        lte(inventoryItem.acquiredDate, asOf),
      ),
    )
    .orderBy(inventoryItem.acquiredDate, inventoryItem.id)
    .limit(MAX_COUNT_ITEMS + 1);
  const items: CountItem[] = rows.slice(0, MAX_COUNT_ITEMS).map((r) => ({
    id: r.id,
    title: r.title,
    sku: r.sku,
    acquiredDate: r.acquiredDate,
    costCents: r.costCents,
    lotName: r.lotName ?? null,
    source: r.source ?? r.lotVendor ?? null,
  }));
  return c.json({ asOf, items, truncated: rows.length > MAX_COUNT_ITEMS });
});

/**
 * Applies a count: the items not found leave inventory on the count's date, all as written off or all as
 * taken for personal use. Every id must be this shop's, still in stock and bought on or before the date,
 * or nothing is written (an item sold in another tab since the count began is named, not skipped).
 */
routes.post(
  "/count",
  requireRole("editor"),
  validate(
    "json",
    z.object({
      asOf: isoDate,
      outcome: z.enum(COUNT_OUTCOMES),
      missing: z.array(z.string().min(1).max(64)).min(1).max(MAX_COUNT_ITEMS),
    }),
  ),
  async (c) => {
    const { orgId } = c.var.tenant;
    const { asOf, outcome, missing } = c.req.valid("json");
    const ids = [...new Set(missing)];
    const db = c.var.ctx.db;
    const rows: { id: string; status: string; acquiredDate: string; costCents: number }[] = [];
    for (const part of slices(ids)) {
      rows.push(
        ...(await db
          .select({
            id: inventoryItem.id,
            status: inventoryItem.status,
            acquiredDate: inventoryItem.acquiredDate,
            costCents: inventoryItem.costCents,
          })
          .from(inventoryItem)
          .where(and(eq(inventoryItem.orgId, orgId), inArray(inventoryItem.id, part)))),
      );
    }
    if (rows.length !== ids.length) throw notFound("Item");
    const notInStock = rows.filter((r) => r.status !== "in_stock").length;
    if (notInStock)
      throw badRequest(
        `${notInStock} of these items are no longer in stock (sold or removed since the count began). Reload the count and try again.`,
      );
    const later = rows.filter((r) => r.acquiredDate > asOf).length;
    if (later)
      throw badRequest(
        `${later} of these items were bought after ${asOf}, so this count cannot include them.`,
      );
    const updates: BatchItem<"sqlite">[] = slices(ids).map((part) =>
      db
        .update(inventoryItem)
        .set({ status: outcome, disposedDate: asOf })
        .where(
          and(
            eq(inventoryItem.orgId, orgId),
            eq(inventoryItem.status, "in_stock"),
            inArray(inventoryItem.id, part),
          ),
        ),
    );
    // One batch is one transaction: the count lands whole or not at all.
    await db.batch(updates as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]]);
    return c.json({
      updated: ids.length,
      costCents: rows.reduce((s, r) => s + r.costCents, 0),
      asOf,
      outcome,
    });
  },
);

/** Undoes a count: the items it took out go back in stock (only items written off or used, never sold). */
routes.post(
  "/count/undo",
  requireRole("editor"),
  validate(
    "json",
    z.object({ ids: z.array(z.string().min(1).max(64)).min(1).max(MAX_COUNT_ITEMS) }),
  ),
  async (c) => {
    const { orgId } = c.var.tenant;
    const ids = [...new Set(c.req.valid("json").ids)];
    const db = c.var.ctx.db;
    let updated = 0;
    for (const part of slices(ids)) {
      const res = await db
        .update(inventoryItem)
        .set({ status: "in_stock", disposedDate: null, storeRefundCents: null })
        .where(
          and(
            eq(inventoryItem.orgId, orgId),
            inArray(inventoryItem.status, [...COUNT_OUTCOMES]),
            inArray(inventoryItem.id, part),
          ),
        );
      updated += res.meta.changes ?? 0;
    }
    return c.json({ updated });
  },
);

// ---- purchase receipts (services/books/purchase-receipts.ts) ---------------------------------------
// The receipt behind a lot's or an item's cost. Like expense receipts: the file's own bytes as the body,
// its name in `?name=`, the size checked before the body is read, always downloaded as an attachment.

routes.get(
  "/receipts/proof",
  validate("query", z.object({ year: z.coerce.number().int().min(2000).max(2100) })),
  async (c) => {
    return c.json(
      await purchaseProofForYear(c.var.ctx, c.var.tenant.orgId, c.req.valid("query").year),
    );
  },
);

for (const kind of ["lot", "item"] as const) {
  const base = `/${kind}s/:id/receipts`;
  const target = (id: string): PurchaseTarget => ({ kind, id });
  routes.get(base, async (c) => {
    const rows = await listPurchaseReceipts(
      c.var.ctx,
      c.var.tenant.orgId,
      target(String(c.req.param("id"))),
    );
    return c.json({ items: rows });
  });
  routes.post(
    base,
    requireRole("editor"),
    validate(
      "query",
      z.object({
        name: z.string().trim().min(1).max(255),
        // A record put together after the fact (rebuilt-receipt-label), not the seller's own receipt.
        rebuilt: z.enum(["0", "1"]).optional(),
      }),
    ),
    async (c) => {
      const declared = Number(c.req.header("Content-Length") ?? "0");
      if (declared > MAX_RECEIPT_BYTES) {
        throw badRequest(`A receipt can be up to ${MAX_RECEIPT_BYTES / 1024 / 1024} MB.`);
      }
      const body = new Uint8Array(await c.req.arrayBuffer());
      const row = await addPurchaseReceipt(
        c.var.ctx,
        c.var.tenant.orgId,
        target(String(c.req.param("id"))),
        {
          fileName: c.req.valid("query").name,
          bytes: body,
          userId: c.var.tenant.userId,
          rebuilt: c.req.valid("query").rebuilt === "1",
        },
      );
      return c.json(row, 201);
    },
  );
  routes.get(`${base}/:receiptId`, async (c) => {
    const r = await readPurchaseReceipt(
      c.var.ctx,
      c.var.tenant.orgId,
      target(String(c.req.param("id"))),
      String(c.req.param("receiptId")),
    );
    const ascii = r.fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
    return new Response(r.bytes, {
      headers: {
        "Content-Type": r.contentType,
        "Content-Disposition": `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(r.fileName)}`,
        "Cache-Control": "private, no-store",
      },
    });
  });
  routes.patch(
    `${base}/:receiptId`,
    requireRole("editor"),
    validate("json", z.object({ rebuilt: z.boolean() }).strict()),
    async (c) => {
      const row = await setPurchaseReceiptRebuilt(
        c.var.ctx,
        c.var.tenant.orgId,
        target(String(c.req.param("id"))),
        String(c.req.param("receiptId")),
        c.req.valid("json").rebuilt,
      );
      return c.json(row);
    },
  );
  routes.delete(`${base}/:receiptId`, requireRole("editor"), async (c) => {
    await deletePurchaseReceipt(
      c.var.ctx,
      c.var.tenant.orgId,
      target(String(c.req.param("id"))),
      String(c.req.param("receiptId")),
    );
    return c.json({ ok: true });
  });
}

export default routes;
