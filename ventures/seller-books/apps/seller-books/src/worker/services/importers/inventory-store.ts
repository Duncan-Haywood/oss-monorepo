// Persists a parsed sourcing sheet (inventory-sheet.ts) for one org.
//
// - Re-imports are safe: an item is the same as one already in the books when its title, SKU, purchase
//   date and cost all match. For each such key only the extra copies are created, so importing the same
//   sheet twice (or a sheet that grew by a few rows) adds only what is new.
// - Orders imported before the sheet, still without an item, are linked to the new in-stock items with the
//   same SKU, oldest order first, and only to an item bought on or before the sale date. Those items
//   become sold on the sale date, the same as when the sheet comes first (store.ts).
// - A lot named in the sheet (inventory-sheet.ts) is the same as one already in the books when its name
//   (ignoring case and spacing) and purchase date match; such a lot is left as it is, items and all, and
//   its items count as already in the books.
// - `dryRun` parses and counts without writing, so the page can show what would happen first.
// - Receipt files the sheet names (inventory-sheet.ts) come back as a plan, `receipts`: which new lot or
//   item each file goes on. The page uploads the files to those ids through the purchase-receipt routes,
//   so the files never ride in this JSON request and each one gets the same checks as a typed-in upload.

import { receiptKey } from "@shared/receipts";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { AppContext } from "../../context";
import { rowsPerInsert } from "../../db/client";
import { inventoryItem, inventoryLot, sale } from "../../db/schema";
import { badRequest } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { reallocateLot } from "../books/service";
import { takeUnits } from "../books/units";
import { parseInventorySheet, type SheetItem } from "./inventory-sheet";
import { ImportFormatError } from "./parse";

export interface InventoryImportSummary {
  dryRun: boolean;
  rowCount: number;
  itemsCreated: number;
  /** Lots the sheet's lot column made, with how each one's cost was read. */
  lotsCreated: { name: string; acquiredDate: string; itemCount: number; note: string }[];
  /** Lots already in the books under the same name and date, left as they are. */
  lotsAlreadyInBooks: number;
  duplicatesSkipped: number;
  rowsSkipped: number;
  salesLinked: number;
  totalCostCents: number;
  skipped: { line: number; reason: string }[];
  warnings: string[];
  matched: Record<string, string>;
  /** Receipt files the sheet names, and where each goes; `target` is set once the import has run. */
  receipts: SheetReceipt[];
}

export interface SheetReceipt {
  fileName: string;
  /** Who the file belongs to, for the page: `lot "Estate sale" (2026-03-04)` or `"Blue vase", line 4`. */
  purchase: string;
  /** False when the purchase was already in the books, so nothing new is attached. */
  attach: boolean;
  target: { kind: "lot" | "item"; id: string } | null;
}

/** Receipts listed in the summary, at most; a sheet of 5,000 rows each with a photo is not a real case. */
const MAX_PLAN = 1000;

/**
 * Each receipt file goes on one purchase, the first that names it: the sheet's lots in order, then its
 * rows outside a lot. A file named by several purchases is kept once (storage is per shop), and the
 * others are named in a warning.
 */
export function receiptPlan(
  lots: { name: string; acquiredDate: string; receipts: string[]; id: string | null }[],
  items: { item: SheetItem; id: string | null }[],
): { receipts: SheetReceipt[]; shared: { fileName: string; purchases: number }[] } {
  const receipts: SheetReceipt[] = [];
  const byKey = new Map<string, { fileName: string; purchases: number }>();
  const take = (fileName: string, purchase: string, target: SheetReceipt["target"]) => {
    const k = receiptKey(fileName);
    const seen = byKey.get(k);
    if (seen) {
      seen.purchases++;
      return;
    }
    byKey.set(k, { fileName, purchases: 1 });
    receipts.push({ fileName, purchase, attach: target != null, target });
  };
  for (const l of lots)
    for (const f of l.receipts)
      take(f, `lot "${l.name}" (${l.acquiredDate})`, l.id ? { kind: "lot", id: l.id } : null);
  for (const { item, id } of items)
    for (const f of item.receipts)
      take(f, `"${item.title}", line ${item.line}`, id ? { kind: "item", id } : null);
  return {
    receipts: receipts.slice(0, MAX_PLAN),
    shared: [...byKey.values()].filter((v) => v.purchases > 1),
  };
}

const itemKey = (i: {
  title: string;
  sku: string | null;
  acquiredDate: string;
  costCents: number;
}) => JSON.stringify([i.title.toLowerCase(), i.sku ?? "", i.acquiredDate, i.costCents]);

const CHUNK = 50;

export async function importInventorySheet(
  ctx: AppContext,
  orgId: string,
  text: string,
  dryRun: boolean,
): Promise<InventoryImportSummary> {
  let parsed: ReturnType<typeof parseInventorySheet>;
  try {
    parsed = parseInventorySheet(text);
  } catch (e) {
    if (e instanceof ImportFormatError) throw badRequest(e.message, e.details);
    throw e;
  }
  const db = ctx.db;

  // Items already in the books with the same key, counted per key.
  const existing = new Map<string, number>();
  const dates = [...new Set(parsed.items.map((i) => i.acquiredDate))];
  for (let i = 0; i < dates.length; i += CHUNK) {
    const rows = await db
      .select({
        title: inventoryItem.title,
        sku: inventoryItem.sku,
        acquiredDate: inventoryItem.acquiredDate,
        costCents: inventoryItem.costCents,
      })
      .from(inventoryItem)
      .where(
        and(
          eq(inventoryItem.orgId, orgId),
          inArray(inventoryItem.acquiredDate, dates.slice(i, i + CHUNK)),
        ),
      );
    for (const r of rows) existing.set(itemKey(r), (existing.get(itemKey(r)) ?? 0) + 1);
  }
  // Lots already in the books, by name and date.
  const lotKey = (name: string, date: string) =>
    JSON.stringify([name.toLowerCase().replace(/\s+/g, " ").trim(), date]);
  const knownLots = new Set<string>();
  if (parsed.lots.length > 0) {
    const lotDates = [...new Set(parsed.lots.map((l) => l.acquiredDate))];
    for (let i = 0; i < lotDates.length; i += CHUNK) {
      const rows = await db
        .select({ name: inventoryLot.name, acquiredDate: inventoryLot.acquiredDate })
        .from(inventoryLot)
        .where(
          and(
            eq(inventoryLot.orgId, orgId),
            inArray(inventoryLot.acquiredDate, lotDates.slice(i, i + CHUNK)),
          ),
        );
      for (const r of rows) knownLots.add(lotKey(r.name, r.acquiredDate));
    }
  }
  const newLots = parsed.lots.map((l) => ({
    ...l,
    id: knownLots.has(lotKey(l.name, l.acquiredDate)) ? null : newId("lot"),
  }));

  const fresh: SheetItem[] = [];
  let duplicates = 0;
  for (const item of parsed.items) {
    if (item.lot != null) {
      if (newLots[item.lot]?.id) fresh.push(item);
      else duplicates++;
      continue;
    }
    const k = itemKey(item);
    const left = existing.get(k) ?? 0;
    if (left > 0) {
      existing.set(k, left - 1);
      duplicates++;
    } else fresh.push(item);
  }

  const rows = fresh.map((i) => ({
    id: newId("itm"),
    orgId,
    lotId: i.lot == null ? null : (newLots[i.lot]?.id ?? null),
    title: i.title,
    sku: i.sku,
    acquiredDate: i.acquiredDate,
    costCents: i.costCents,
    costIsManual: i.costIsManual,
    estimatedValueCents: i.estimatedValueCents,
    source: i.source,
    status: i.status as string,
    disposedDate: i.disposedDate,
  }));

  // Unlinked orders with a SKU the new in-stock items carry, oldest first.
  const freeBySku = new Map<string, { id: string; acquiredDate: string }[]>();
  for (const r of [...rows].sort((a, b) => a.acquiredDate.localeCompare(b.acquiredDate))) {
    if (r.status !== "in_stock" || !r.sku) continue;
    const list = freeBySku.get(r.sku) ?? [];
    list.push({ id: r.id, acquiredDate: r.acquiredDate });
    freeBySku.set(r.sku, list);
  }
  const skus = [...freeBySku.keys()];
  const links: { saleId: string; itemIds: string[]; date: string }[] = [];
  for (let i = 0; i < skus.length; i += CHUNK) {
    const orders = await db
      .select({ id: sale.id, sku: sale.sku, date: sale.date, quantity: sale.quantity })
      .from(sale)
      .where(
        and(
          eq(sale.orgId, orgId),
          eq(sale.kind, "order"),
          isNull(sale.inventoryItemId),
          inArray(sale.sku, skus.slice(i, i + CHUNK)),
        ),
      )
      .orderBy(asc(sale.date), asc(sale.id));
    for (const o of orders) {
      const free = freeBySku.get(o.sku ?? "");
      if (!free) continue;
      const units = takeUnits(free, o.date, o.quantity);
      if (units.length > 0)
        links.push({ saleId: o.id, itemIds: units.map((u) => u.id), date: o.date });
    }
  }

  // A row's receipt goes on its first new item: when a re-import finds some of a row's copies already in
  // the books, the receipt still lands on a copy made now.
  const firstNewOnLine = new Map<number, string>();
  fresh.forEach((item, k) => {
    const id = rows[k]?.id;
    if (item.lot == null && id && !firstNewOnLine.has(item.line)) firstNewOnLine.set(item.line, id);
  });
  const plan = receiptPlan(
    newLots,
    parsed.items
      .filter((i) => i.lot == null && i.receipts.length > 0)
      .map((item) => ({ item, id: firstNewOnLine.get(item.line) ?? null })),
  );
  const warnings = [...parsed.warnings];
  if (plan.shared.length > 0) {
    const named = plan.shared
      .slice(0, 3)
      .map((s) => `${s.fileName} (${s.purchases})`)
      .join(", ");
    warnings.push(
      `${plan.shared.length === 1 ? "1 receipt file is" : `${plan.shared.length} receipt files are`} named by more than one purchase: ${named}${plan.shared.length > 3 ? ", …" : ""}. Each is kept once, on the first; give rows that share a receipt one lot name so it covers them all.`,
    );
  }

  const summary: InventoryImportSummary = {
    dryRun,
    rowCount: parsed.rowCount,
    itemsCreated: rows.length,
    lotsCreated: newLots
      .filter((l) => l.id)
      .map((l) => ({
        name: l.name,
        acquiredDate: l.acquiredDate,
        itemCount: l.itemCount,
        note: l.note,
      })),
    lotsAlreadyInBooks: newLots.filter((l) => !l.id).length,
    duplicatesSkipped: duplicates,
    rowsSkipped: parsed.skipped.length,
    salesLinked: links.length,
    totalCostCents: rows.reduce((s, r) => s + r.costCents, 0),
    skipped: parsed.skipped.slice(0, 100),
    warnings,
    matched: parsed.matched,
    // The ids exist only once the rows are written; a preview says where each file would go.
    receipts: plan.receipts.map((r) => (dryRun ? { ...r, target: null } : r)),
  };
  if (dryRun) return summary;

  const lotRows = newLots.flatMap((l) =>
    l.id
      ? [
          {
            id: l.id,
            orgId,
            name: l.name,
            acquiredDate: l.acquiredDate,
            vendor: l.vendor,
            totalCostCents: l.totalCostCents,
            splitBy: l.splitBy,
            notes: "From a sourcing sheet import.",
          },
        ]
      : [],
  );
  const lotChunk = rowsPerInsert(inventoryLot);
  for (let i = 0; i < lotRows.length; i += lotChunk)
    await db.insert(inventoryLot).values(lotRows.slice(i, i + lotChunk));
  const chunk = rowsPerInsert(inventoryItem);
  for (let i = 0; i < rows.length; i += chunk)
    await db.insert(inventoryItem).values(rows.slice(i, i + chunk));
  // The parser already split each lot with the same function; this keeps the stored shares exactly what
  // the lot page will compute later.
  for (const l of lotRows) await reallocateLot(ctx, orgId, l.id);
  // Link each order only if it is still unlinked (another import may have linked it meanwhile), and mark
  // the item sold only when the link took.
  let linked = 0;
  for (const l of links) {
    const done = await db
      .update(sale)
      .set({ inventoryItemId: l.itemIds[0] })
      .where(and(eq(sale.id, l.saleId), eq(sale.orgId, orgId), isNull(sale.inventoryItemId)))
      .returning({ id: sale.id });
    if (done.length === 0) continue;
    linked++;
    // In slices: an order for more units than D1's 100 bound parameters (one row of 120 pins) failed
    // here with the sale already linked (test/worker/d1-bind-limit.test.ts).
    for (let i = 0; i < l.itemIds.length; i += CHUNK)
      await db
        .update(inventoryItem)
        .set({ status: "sold", disposedDate: l.date, soldBySaleId: l.saleId })
        .where(
          and(
            eq(inventoryItem.orgId, orgId),
            inArray(inventoryItem.id, l.itemIds.slice(i, i + CHUNK)),
          ),
        );
  }
  summary.salesLinked = linked;
  ctx.logger.info("inventory_import.done", {
    orgId,
    items: rows.length,
    duplicates,
    linked,
  });
  return summary;
}
