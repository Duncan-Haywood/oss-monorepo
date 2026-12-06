// Database side of the books: loads tenant rows for the pure P&L / Schedule C builders and keeps lot costs
// allocated. Every query filters by orgId.
import type { ExpenseCategory } from "@shared/enums";
import {
  PERIODS,
  qbiOf,
  SS_WAGE_BASE,
  selfEmployedAdjustments,
  selfEmploymentTax,
} from "@shared/estimated-tax";
import { buildPricingModels } from "@shared/pricing";
import { and, eq, gt, gte, inArray, isNotNull, lte, sql } from "drizzle-orm";
import type { AppContext } from "../../context";
import {
  expense,
  filedInventory,
  homeOffice,
  inventoryItem,
  inventoryLot,
  itemCostAddition,
  mileageTrip,
  platformCharge,
  sale,
  saleFee,
  startupCosts,
  vehicleYear,
} from "../../db/schema";
import { notFound } from "../../lib/errors";
import type { DepAsset, DepreciationMethod, RecoveryYears } from "./depreciation";
import { getEstimateSettings } from "./estimate-settings";
import { type Form8829Input, form8829Through } from "./form-8829";
import {
  carryoverWarnings,
  type EarlierYear,
  findPriorCarryover,
  type PriorForm8829Carryover,
} from "./form-8829-carryover";
import { buildSalesLedger, type LedgerSaleInput } from "./ledger";
import { allocateLotCost, LOT_SPLITS, type LotSplit } from "./lots";
import { buildPnl, type PnlSaleInput } from "./pnl";
import {
  findPriorQbiLoss,
  form8995Figures,
  type PriorQbiLoss,
  priorQbiLossNote,
} from "./qbi-carryforward";
import { fullyRefundedOrderIds } from "./refunded";
import {
  buildScheduleC,
  type CostAddition,
  DE_MINIMIS_LIMIT_CENTS,
  type HomeOfficeInput,
  type ScInput,
} from "./schedule-c";
import { buildStockReport, type StockSaleInput } from "./stock";
import { splitCents } from "./units";
import {
  buildPartIVs,
  form4562Reasons,
  partIVForm4562Warning,
  type VehicleEntry,
  type VehicleInput,
  type VehiclePartIV,
} from "./vehicle";

/**
 * The sum of a sale row's itemised fees, as a correlated subquery for a select from `sale`. The columns are
 * written out with their tables: drizzle renders `${sale.id}` inside `sql` as a bare "id", which inside the
 * subquery binds to sale_fee.id, so the sum was always 0 (fixed 2026-11-28; test/worker/pricing.test.ts and
 * the stock report's fee test).
 */
const feesOfSale = (orgId: string) =>
  sql<number>`coalesce((select sum(sf.amount_cents) from sale_fee sf where sf.sale_id = "sale"."id" and sf.org_id = ${orgId}), 0)`;

/** Sales dated in [from, to] with their fees and linked inventory items (one pass, shared by P&L and ledger). */
async function loadSaleRows(ctx: AppContext, orgId: string, from: string, to: string) {
  const rows = await ctx.db
    .select()
    .from(sale)
    .where(and(eq(sale.orgId, orgId), gte(sale.date, from), lte(sale.date, to)));
  const fees = await ctx.db
    .select({ saleId: saleFee.saleId, kind: saleFee.kind, amountCents: saleFee.amountCents })
    .from(saleFee)
    .innerJoin(sale, eq(sale.id, saleFee.saleId))
    .where(
      and(
        eq(saleFee.orgId, orgId),
        eq(sale.orgId, orgId),
        gte(sale.date, from),
        lte(sale.date, to),
      ),
    );
  const feesBySale = new Map<string, { kind: string; amountCents: number }[]>();
  for (const f of fees) {
    const list = feesBySale.get(f.saleId) ?? [];
    list.push({ kind: f.kind, amountCents: f.amountCents });
    feesBySale.set(f.saleId, list);
  }
  const itemsBySale = await loadSoldItems(
    ctx,
    orgId,
    rows.filter((r) => r.kind === "order" && r.inventoryItemId),
  );
  const returnedBySale = await loadReturnedItems(
    ctx,
    orgId,
    rows.filter((r) => r.kind === "refund").map((r) => r.id),
  );
  // Orders the buyer got all their money back on (a crosslisted item sold twice, the second cancelled): nothing
  // sold, so no cost is missing (refunded.ts). A refund dated after `to` still counts for that (an order on
  // December 30 cancelled on January 2), though it stays out of these rows and so out of this period's figures.
  const fullyRefunded = fullyRefundedOrderIds(
    rows,
    await loadLaterRefunds(
      ctx,
      orgId,
      to,
      rows.filter((r) => r.kind === "order" && r.orderId),
    ),
  );
  return rows.map((r) => {
    const sold = itemsBySale.get(r.id) ?? [];
    const refundedInFull = r.kind === "order" && fullyRefunded.has(r.id);
    return {
      row: r,
      fees: feesBySale.get(r.id) ?? [],
      items: sold,
      /** Refunds: the items the buyer sent back, now in stock again (their cost comes back on the refund). */
      returned: returnedBySale.get(r.id) ?? [],
      /** Units the order sold that no item is linked to (their cost is missing). */
      unitsWithoutItem:
        r.kind === "order" && !refundedInFull ? Math.max(0, r.quantity - sold.length) : 0,
      /** An order refunded in full: no cost belongs to it, and none is missing. */
      refundedInFull,
    };
  });
}

/**
 * Refunds dated after `to` on the given orders' order ids, for `fullyRefundedOrderIds` only. Matched by order
 * id here and by platform and order id there, as for the refunds inside the period.
 */
async function loadLaterRefunds(
  ctx: AppContext,
  orgId: string,
  to: string,
  orders: { orderId: string | null }[],
) {
  const ids = [...new Set(orders.map((o) => o.orderId as string))];
  const out: {
    id: string;
    platform: string;
    kind: string;
    orderId: string | null;
    itemCents: number;
    shippingChargedCents: number;
    refundCents: number;
  }[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    out.push(
      ...(await ctx.db
        .select({
          id: sale.id,
          platform: sale.platform,
          kind: sale.kind,
          orderId: sale.orderId,
          itemCents: sale.itemCents,
          shippingChargedCents: sale.shippingChargedCents,
          refundCents: sale.refundCents,
        })
        .from(sale)
        .where(
          and(
            eq(sale.orgId, orgId),
            eq(sale.kind, "refund"),
            gt(sale.date, to),
            inArray(sale.orderId, ids.slice(i, i + 50)),
          ),
        )),
    );
  }
  return out;
}

/**
 * The copies each refund put back in stock (`returnSaleId`, "Item came back?"), by refund id. The order
 * that sold the original keeps its cost; the refund books the same cost back in its own month, the
 * P&L's and ledger's match for what Schedule C Part III does through line 41.
 */
async function loadReturnedItems(ctx: AppContext, orgId: string, refundIds: string[]) {
  const bySale = new Map<string, { id: string; title: string; costCents: number }[]>();
  for (let i = 0; i < refundIds.length; i += 50) {
    const found = await ctx.db
      .select({
        id: inventoryItem.id,
        title: inventoryItem.title,
        costCents: inventoryItem.costCents,
        returnSaleId: inventoryItem.returnSaleId,
      })
      .from(inventoryItem)
      .where(
        and(
          eq(inventoryItem.orgId, orgId),
          inArray(inventoryItem.returnSaleId, refundIds.slice(i, i + 50)),
        ),
      )
      .orderBy(inventoryItem.id);
    for (const it of found) {
      const key = it.returnSaleId as string;
      bySale.set(key, [...(bySale.get(key) ?? []), it]);
    }
  }
  return bySale;
}

const sumCost = (items: { costCents: number }[]) => items.reduce((s, it) => s + it.costCents, 0);

/** Several items as one ledger label ("Jacket and 2 more") with their total cost; null for none. */
function itemsLabel(items: { title: string; costCents: number }[]) {
  if (items.length === 0) return null;
  const first = (items[0] as { title: string }).title;
  return {
    title: items.length === 1 ? first : `${first} and ${items.length - 1} more`,
    costCents: sumCost(items),
  };
}

/**
 * The items each order sold: those whose `soldBySaleId` is the order, plus the order's own
 * `inventoryItemId` for links made before that column existed.
 */
async function loadSoldItems(
  ctx: AppContext,
  orgId: string,
  orders: { id: string; inventoryItemId: string | null }[],
) {
  const bySale = new Map<string, { id: string; title: string; costCents: number }[]>();
  const add = (saleId: string, it: { id: string; title: string; costCents: number }) => {
    const list = bySale.get(saleId) ?? [];
    if (!list.some((x) => x.id === it.id)) list.push(it);
    bySale.set(saleId, list);
  };
  const cols = {
    id: inventoryItem.id,
    title: inventoryItem.title,
    costCents: inventoryItem.costCents,
    soldBySaleId: inventoryItem.soldBySaleId,
    acquiredDate: inventoryItem.acquiredDate,
  };
  const saleIds = orders.map((o) => o.id);
  for (let i = 0; i < saleIds.length; i += 50) {
    const found = await ctx.db
      .select(cols)
      .from(inventoryItem)
      .where(
        and(
          eq(inventoryItem.orgId, orgId),
          inArray(inventoryItem.soldBySaleId, saleIds.slice(i, i + 50)),
        ),
      )
      .orderBy(inventoryItem.acquiredDate, inventoryItem.id);
    for (const it of found) if (it.soldBySaleId) add(it.soldBySaleId, it);
  }
  const legacy = orders.filter((o) => o.inventoryItemId && !bySale.has(o.id));
  const legacyIds = [...new Set(legacy.map((o) => o.inventoryItemId as string))];
  const byId = new Map<string, { id: string; title: string; costCents: number }>();
  for (let i = 0; i < legacyIds.length; i += 50) {
    const found = await ctx.db
      .select(cols)
      .from(inventoryItem)
      .where(
        and(eq(inventoryItem.orgId, orgId), inArray(inventoryItem.id, legacyIds.slice(i, i + 50))),
      );
    for (const it of found) byId.set(it.id, it);
  }
  for (const o of legacy) {
    const it = byId.get(o.inventoryItemId as string);
    if (it) add(o.id, it);
  }
  return bySale;
}

async function loadSales(ctx: AppContext, orgId: string, from: string, to: string) {
  return (await loadSaleRows(ctx, orgId, from, to)).map(
    ({ row: r, fees, items, returned, unitsWithoutItem, refundedInFull }): PnlSaleInput => ({
      platform: r.platform,
      kind: r.kind === "refund" ? "refund" : "order",
      date: r.date,
      itemCents: r.itemCents,
      shippingChargedCents: r.shippingChargedCents,
      salesTaxCents: r.salesTaxCents,
      refundCents: r.refundCents,
      shippingLabelCents: r.shippingLabelCents,
      fees,
      cogsCents:
        r.kind === "refund"
          ? returned.length > 0
            ? -sumCost(returned)
            : null
          : items.length > 0
            ? sumCost(items)
            : refundedInFull
              ? 0
              : null,
      unitsWithoutCost: items.length > 0 ? unitsWithoutItem : 0,
    }),
  );
}

async function loadCharges(ctx: AppContext, orgId: string, from: string, to: string) {
  return ctx.db
    .select({
      platform: platformCharge.platform,
      date: platformCharge.date,
      kind: platformCharge.kind,
      amountCents: platformCharge.amountCents,
    })
    .from(platformCharge)
    .where(
      and(
        eq(platformCharge.orgId, orgId),
        gte(platformCharge.date, from),
        lte(platformCharge.date, to),
      ),
    );
}

/**
 * Every equipment purchase over the de minimis limit bought by `to`, of any year, with the seller's
 * depreciation choice: Form 4562 for line 13 (depreciation.ts).
 */
export async function loadEquipmentAssets(
  ctx: AppContext,
  orgId: string,
  to: string,
): Promise<DepAsset[]> {
  const rows = await ctx.db
    .select({
      id: expense.id,
      date: expense.date,
      amountCents: expense.amountCents,
      vendor: expense.vendor,
      memo: expense.memo,
      depreciationMethod: expense.depreciationMethod,
      recoveryYears: expense.recoveryYears,
      businessUsePct: expense.businessUsePct,
    })
    .from(expense)
    .where(
      and(
        eq(expense.orgId, orgId),
        eq(expense.category, "equipment"),
        sql`${expense.amountCents} > ${DE_MINIMIS_LIMIT_CENTS}`,
        lte(expense.date, to),
      ),
    )
    .orderBy(expense.date, expense.id);
  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    amountCents: r.amountCents,
    vendor: r.vendor,
    memo: r.memo,
    method: (r.depreciationMethod as DepreciationMethod | null) ?? null,
    recoveryYears: (r.recoveryYears as RecoveryYears | null) ?? null,
    businessUsePct: r.businessUsePct ?? null,
  }));
}

async function loadExpenses(ctx: AppContext, orgId: string, from: string, to: string) {
  return ctx.db
    .select({
      platform: expense.platform,
      date: expense.date,
      category: expense.category,
      amountCents: expense.amountCents,
    })
    .from(expense)
    .where(and(eq(expense.orgId, orgId), gte(expense.date, from), lte(expense.date, to)));
}

export async function pnlReport(ctx: AppContext, orgId: string, from: string, to: string) {
  const [sales, charges, expenses] = await Promise.all([
    loadSales(ctx, orgId, from, to),
    loadCharges(ctx, orgId, from, to),
    loadExpenses(ctx, orgId, from, to),
  ]);
  return buildPnl(from, to, { sales, charges, expenses });
}

/** Every sale, refund and account charge in [from, to], row by row; its gross-profit total equals the P&L's. */
export async function salesLedger(ctx: AppContext, orgId: string, from: string, to: string) {
  const [sales, charges] = await Promise.all([
    loadSaleRows(ctx, orgId, from, to),
    ctx.db
      .select({
        platform: platformCharge.platform,
        date: platformCharge.date,
        kind: platformCharge.kind,
        amountCents: platformCharge.amountCents,
        orderId: platformCharge.orderId,
        description: platformCharge.description,
      })
      .from(platformCharge)
      .where(
        and(
          eq(platformCharge.orgId, orgId),
          gte(platformCharge.date, from),
          lte(platformCharge.date, to),
        ),
      ),
  ]);
  return buildSalesLedger(from, to, {
    sales: sales.map(
      ({ row: r, fees, items, returned, unitsWithoutItem, refundedInFull }): LedgerSaleInput => ({
        platform: r.platform,
        kind: r.kind === "refund" ? "refund" : "order",
        date: r.date,
        orderId: r.orderId,
        title: r.title,
        sku: r.sku,
        quantity: r.quantity,
        itemCents: r.itemCents,
        shippingChargedCents: r.shippingChargedCents,
        salesTaxCents: r.salesTaxCents,
        refundCents: r.refundCents,
        shippingLabelCents: r.shippingLabelCents,
        netCents: r.netCents,
        fees,
        item: itemsLabel(items),
        unitsWithoutItem,
        refundedInFull,
        returned: itemsLabel(returned),
      }),
    ),
    charges,
  });
}

export async function businessMiles(ctx: AppContext, orgId: string, from: string, to: string) {
  const trips = await ctx.db
    .select({
      date: mileageTrip.date,
      milesTenths: mileageTrip.milesTenths,
      roundTrip: mileageTrip.roundTrip,
      vehicle: mileageTrip.vehicle,
    })
    .from(mileageTrip)
    .where(
      and(eq(mileageTrip.orgId, orgId), gte(mileageTrip.date, from), lte(mileageTrip.date, to)),
    );
  return {
    trips: trips.length,
    miles: totalMiles(trips),
    /** Each trip's date and counted miles, for line 9 at the rate in force on its date. */
    byTrip: trips.map((t) => ({
      date: t.date,
      miles: (t.milesTenths * (t.roundTrip ? 2 : 1)) / 10,
      vehicle: t.vehicle,
    })),
  };
}

/** Sum of trip miles (round trips count twice), to one decimal place. */
export function totalMiles(trips: { milesTenths: number; roundTrip: boolean }[]): number {
  return trips.reduce((s, t) => s + t.milesTenths * (t.roundTrip ? 2 : 1), 0) / 10;
}

/** The year's rows for the Schedule C builder (everything but the miles, which callers count per range). */
async function loadScheduleCInput(
  ctx: AppContext,
  orgId: string,
  year: number,
  mileageRateCents: number | null,
): Promise<Omit<ScInput, "businessMiles">> {
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  const [
    sales,
    charges,
    expenses,
    itemRows,
    lots,
    filedOpeningCents,
    equipmentAssets,
    additions,
    startup,
  ] = await Promise.all([
    loadSales(ctx, orgId, from, to),
    loadCharges(ctx, orgId, from, to),
    loadExpenses(ctx, orgId, from, to),
    ctx.db
      .select({
        id: inventoryItem.id,
        acquiredDate: inventoryItem.acquiredDate,
        costCents: inventoryItem.costCents,
        materialsCents: inventoryItem.materialsCents,
        otherCostsCents: inventoryItem.otherCostsCents,
        status: inventoryItem.status,
        disposedDate: inventoryItem.disposedDate,
        returnSaleId: inventoryItem.returnSaleId,
        title: inventoryItem.title,
        sku: inventoryItem.sku,
        donatedValueCents: inventoryItem.donatedValueCents,
        storeRefundCents: inventoryItem.storeRefundCents,
      })
      .from(inventoryItem)
      .where(and(eq(inventoryItem.orgId, orgId), lte(inventoryItem.acquiredDate, to))),
    ctx.db
      .select()
      .from(inventoryLot)
      .where(
        and(
          eq(inventoryLot.orgId, orgId),
          gte(inventoryLot.acquiredDate, from),
          lte(inventoryLot.acquiredDate, to),
        ),
      ),
    getFiledInventory(ctx, orgId, year - 1),
    loadEquipmentAssets(ctx, orgId, to),
    ctx.db
      .select({
        itemId: itemCostAddition.itemId,
        date: itemCostAddition.date,
        kind: itemCostAddition.kind,
        amountCents: itemCostAddition.amountCents,
      })
      .from(itemCostAddition)
      .where(eq(itemCostAddition.orgId, orgId)),
    getStartupCosts(ctx, orgId),
  ]);
  // Every dated addition, whatever its date: an item's cost holds them all, and the builder takes out those after
  // the day it counts.
  const byItem = new Map<string, CostAddition[]>();
  for (const a of additions) {
    const list = byItem.get(a.itemId) ?? [];
    list.push({
      date: a.date,
      kind: a.kind === "materials" ? "materials" : "other",
      amountCents: a.amountCents,
    });
    byItem.set(a.itemId, list);
  }
  const items = itemRows.map(({ id, ...it }) => {
    const adds = byItem.get(id);
    return adds ? { ...it, additions: adds } : it;
  });
  const unallocatedLots: { acquiredDate: string; cents: number }[] = [];
  for (const lot of lots) {
    const lotItems = await ctx.db
      .select({
        id: inventoryItem.id,
        costCents: inventoryItem.costCents,
        materialsCents: inventoryItem.materialsCents,
        otherCostsCents: inventoryItem.otherCostsCents,
      })
      .from(inventoryItem)
      .where(and(eq(inventoryItem.orgId, orgId), eq(inventoryItem.lotId, lot.id)));
    // What was put into an item after buying it is not part of the lot's cost.
    const carried = lotItems.reduce(
      (s, i) => s + i.costCents - i.materialsCents - i.otherCostsCents,
      0,
    );
    if (carried < lot.totalCostCents) {
      unallocatedLots.push({ acquiredDate: lot.acquiredDate, cents: lot.totalCostCents - carried });
    }
  }
  return {
    year,
    sales,
    charges,
    expenses: expenses.map((e) => ({ ...e, category: e.category as ExpenseCategory })),
    items,
    unallocatedLots,
    mileageRateCents,
    filedOpeningCents,
    equipmentAssets,
    startupCosts: startup,
  };
}

export async function scheduleCWorksheet(
  ctx: AppContext,
  orgId: string,
  year: number,
  mileageRateCents: number | null,
  /** False below admin: the Form 8995 figures leave out the saved wages and typed carry-ins. */
  { savedFigures = true }: { savedFigures?: boolean } = {},
) {
  const [input, miles, home, vehicles, priorForm8829, settings] = await Promise.all([
    loadScheduleCInput(ctx, orgId, year, mileageRateCents),
    businessMiles(ctx, orgId, `${year}-01-01`, `${year}-12-31`),
    getHomeOffice(ctx, orgId, year),
    listVehicles(ctx, orgId, year),
    priorForm8829Carryover(ctx, orgId, year),
    savedFigures ? getEstimateSettings(ctx, orgId, year) : null,
  ]);
  const ws = buildScheduleC({
    ...input,
    businessMiles: miles.miles,
    mileage: miles.byTrip,
    homeOffice: home,
  });
  const carryWarnings = priorForm8829
    ? carryoverWarnings(year, home?.regular, home != null, priorForm8829)
    : [];
  // Part IV for each vehicle driven: the first on the form, the rest on the statement (vehicle.ts).
  const [partIV, ...partIVStatement] = buildPartIVs(year, vehicles, miles.byTrip) as [
    VehiclePartIV,
    ...VehiclePartIV[],
  ];
  // Equipment depreciated this year can make Form 4562 required, which moves the vehicles to its Part V.
  const partIVForm4562 = form4562Reasons(ws.depreciation, year);
  const form4562Warning = partIVForm4562Warning(
    year,
    partIVForm4562,
    miles.miles,
    1 + partIVStatement.length,
  );
  // Form 8995 lines 2, 3, 4 and 16 for this business: this year's line 31 less the deductible half of
  // self-employment tax (on the saved W-2 wages, for the Social Security wage base), and the loss carried in.
  const profit = ws.lines.find((l) => l.line === "31")?.amountCents ?? 0;
  const wages = Math.max(0, Math.round((settings?.wages ?? 0) * 100));
  const carry = await qbiCarryIn(ctx, orgId, year, settings?.qbiLossCarryforward ?? null, {
    savedFigures,
  });
  // Self-employed health insurance and retirement contributions saved with the year's figures (owner and
  // admin only, like the wages) also come off line 2, held to what the profit supports.
  const se = selfEmploymentTax(profit, SS_WAGE_BASE[year], wages);
  const adjustments = selfEmployedAdjustments(
    profit,
    se,
    Math.round((settings?.seHealthInsurance ?? 0) * 100),
    Math.round((settings?.seRetirement ?? 0) * 100),
  );
  const form8995 = form8995Figures({
    year,
    qbiCents: qbiOf(profit, se, adjustments),
    adjustments,
    carryInCents: carry.cents,
    source: carry.source,
    savedFigures,
    carryNote: carry.warnings[0] ?? null,
  });
  return {
    ...ws,
    warnings: [
      ...ws.warnings,
      ...carryWarnings,
      ...partIV.warnings,
      ...partIVStatement.flatMap((p) => p.warnings),
      ...(form4562Warning ? [form4562Warning] : []),
    ],
    form8995,
    mileageRateCents,
    businessMiles: miles.miles,
    homeOffice: home,
    /** An earlier year's Form 8829 lines 43 and 44 for this year's lines 25 and 31; null = none. */
    priorForm8829,
    /** Vehicle 1's entry, kept for clients that know one vehicle; `vehicles` has them all. */
    vehicle: vehicles.find((v) => v.vehicle === 1) ?? null,
    vehicles,
    partIV,
    /** Part IV for the second and later vehicles, for a statement attached to the return. */
    partIVStatement,
    /** Why Form 4562 is required this year (vehicles then go on its Part V, not Part IV); empty = not. */
    partIVForm4562,
  };
}

/**
 * What an earlier year's Form 8829 in the app carries into `year` (form-8829-carryover.ts has the rules).
 * That year's Form 8829 is worked out from its own books, since its line 8 limit is its own line 29. Its
 * mileage is priced at the one rate saved with that year's estimated-tax figures, when the seller saved one
 * (the only rate the app keeps per year; the rate typed on the worksheet page is for the year being
 * viewed), and otherwise at the IRS table's rates by date.
 */
export async function priorForm8829Carryover(
  ctx: AppContext,
  orgId: string,
  year: number,
): Promise<PriorForm8829Carryover | null> {
  return findPriorCarryover(year, async (y): Promise<EarlierYear> => {
    const home = await getHomeOffice(ctx, orgId, y);
    if (!home) return { kind: "none" };
    if (!home.regular) return { kind: "simplified" };
    const mileageRateCents = (await getEstimateSettings(ctx, orgId, y))?.mileageRate ?? null;
    const [input, miles] = await Promise.all([
      loadScheduleCInput(ctx, orgId, y, mileageRateCents),
      businessMiles(ctx, orgId, `${y}-01-01`, `${y}-12-31`),
    ]);
    const f = buildScheduleC({
      ...input,
      businessMiles: miles.miles,
      mileage: miles.byTrip,
      homeOffice: home,
    }).form8829;
    // No whole-home square feet that year: line 30 fell back to the simplified method.
    if (!f) return { kind: "simplified" };
    return {
      kind: "form8829",
      line43Cents: f.carryoverOperatingCents,
      line44Cents: f.carryoverDepreciationCents,
      mileageRateCents,
    };
  });
}

/**
 * The qualified business loss carried into `year` from the shop's earlier books (qbi-carryforward.ts has the
 * rules). Each earlier year's line 31 profit is worked out from its own books, its mileage priced at the rate
 * saved with that year's estimated-tax figures (else the IRS table by date), and its self-employment tax
 * from that year's saved wages.
 */
export async function priorQbiLoss(
  ctx: AppContext,
  orgId: string,
  year: number,
  { savedFigures = true }: { savedFigures?: boolean } = {},
): Promise<PriorQbiLoss> {
  return findPriorQbiLoss(year, async (y) => {
    const saved = await getEstimateSettings(ctx, orgId, y);
    const mileageRateCents = saved?.mileageRate ?? null;
    // Below admin, the saved wages and typed carry-ins (the taxpayer's own figures) are not read: the
    // mileage rate alone is shared with every member.
    const settings = savedFigures ? saved : null;
    const [input, miles, home] = await Promise.all([
      loadScheduleCInput(ctx, orgId, y, mileageRateCents),
      businessMiles(ctx, orgId, `${y}-01-01`, `${y}-12-31`),
      getHomeOffice(ctx, orgId, y),
    ]);
    const ws = buildScheduleC({
      ...input,
      businessMiles: miles.miles,
      mileage: miles.byTrip,
      homeOffice: home,
    });
    const profit = ws.lines.find((l) => l.line === "31")?.amountCents ?? 0;
    const wages = Math.max(0, Math.round((settings?.wages ?? 0) * 100));
    const se = selfEmploymentTax(profit, SS_WAGE_BASE[y], wages);
    const adjustments = selfEmployedAdjustments(
      profit,
      se,
      Math.round((settings?.seHealthInsurance ?? 0) * 100),
      Math.round((settings?.seRetirement ?? 0) * 100),
    );
    return {
      qbiCents: qbiOf(profit, se, adjustments),
      typedCarryInCents:
        settings?.qbiLossCarryforward == null
          ? null
          : Math.max(0, Math.round(settings.qbiLossCarryforward * 100)),
    };
  });
}

export interface QbiCarryIn {
  /** The loss carried into the year (positive cents; 0 = none). */
  cents: number;
  /** "typed": the seller's own figure for the year; "books": worked out from earlier years' books. */
  source: "typed" | "books";
  /** The earlier years rolled forward, oldest first (empty when typed). */
  years: PriorQbiLoss["years"];
  warnings: string[];
}

/**
 * The QBI loss carried into `year` for the estimated-tax figures: the seller's typed figure (dollars) when
 * given, else the one the shop's earlier books carry.
 */
export async function qbiCarryIn(
  ctx: AppContext,
  orgId: string,
  year: number,
  typedDollars: number | null,
  { savedFigures = true }: { savedFigures?: boolean } = {},
): Promise<QbiCarryIn> {
  if (typedDollars != null)
    return {
      cents: Math.max(0, Math.round(typedDollars * 100)),
      source: "typed",
      years: [],
      warnings: [],
    };
  const p = await priorQbiLoss(ctx, orgId, year, { savedFigures });
  const note = priorQbiLossNote(year, p);
  const warnings = note ? [note] : [];
  if (!savedFigures && p.cents > 0)
    warnings.push(
      "This carry-in is from the books alone: the wages and carry-ins saved on this page are seen only by owners and admins, so theirs can differ.",
    );
  return { cents: p.cents, source: "books", years: p.years, warnings };
}

const fromTenths = (n: number | null) => (n == null ? null : n / 10);
const toTenths = (n: number | null) => (n == null ? null : Math.round(n * 10));

function vehicleEntry(row: typeof vehicleYear.$inferSelect): VehicleEntry {
  return {
    vehicle: row.vehicle,
    name: row.name,
    placedInService: row.placedInService,
    odometerStart: fromTenths(row.odometerStartTenths),
    odometerEnd: fromTenths(row.odometerEndTenths),
    totalMiles: fromTenths(row.totalMilesTenths),
    commuteMiles: fromTenths(row.commuteMilesTenths),
    offDutyPersonalUse: row.offDutyPersonalUse,
    anotherVehicle: row.anotherVehicle,
    evidence: row.evidence,
    evidenceWritten: row.evidenceWritten,
  };
}

/** Every vehicle entry saved for `year` (Schedule C Part IV), lowest number first. */
export async function listVehicles(
  ctx: AppContext,
  orgId: string,
  year: number,
): Promise<VehicleEntry[]> {
  const rows = await ctx.db
    .select()
    .from(vehicleYear)
    .where(and(eq(vehicleYear.orgId, orgId), eq(vehicleYear.year, year)))
    .orderBy(vehicleYear.vehicle);
  return rows.map(vehicleEntry);
}

/** The seller's entry for one vehicle (1 by default) in `year`, or null when none is saved. */
export async function getVehicle(
  ctx: AppContext,
  orgId: string,
  year: number,
  vehicle = 1,
): Promise<VehicleEntry | null> {
  const [row] = await ctx.db
    .select()
    .from(vehicleYear)
    .where(
      and(
        eq(vehicleYear.orgId, orgId),
        eq(vehicleYear.year, year),
        eq(vehicleYear.vehicle, vehicle),
      ),
    );
  return row ? vehicleEntry(row) : null;
}

export async function putVehicle(
  ctx: AppContext,
  orgId: string,
  year: number,
  v: VehicleInput & { name?: string | null },
  vehicle = 1,
): Promise<void> {
  const values = {
    name: v.name ?? null,
    placedInService: v.placedInService,
    odometerStartTenths: toTenths(v.odometerStart),
    odometerEndTenths: toTenths(v.odometerEnd),
    totalMilesTenths: toTenths(v.totalMiles),
    commuteMilesTenths: toTenths(v.commuteMiles),
    offDutyPersonalUse: v.offDutyPersonalUse,
    anotherVehicle: v.anotherVehicle,
    evidence: v.evidence,
    // 47b is asked only after a "Yes" on 47a.
    evidenceWritten: v.evidence === true ? v.evidenceWritten : null,
  };
  await ctx.db
    .insert(vehicleYear)
    .values({ orgId, year, vehicle, ...values })
    .onConflictDoUpdate({
      target: [vehicleYear.orgId, vehicleYear.year, vehicleYear.vehicle],
      set: { ...values, updatedAt: new Date() },
    });
}

/** Removes one vehicle's entry for the year (its trips stay); false when there was none. */
export async function deleteVehicle(ctx: AppContext, orgId: string, year: number, vehicle = 1) {
  const res = await ctx.db
    .delete(vehicleYear)
    .where(
      and(
        eq(vehicleYear.orgId, orgId),
        eq(vehicleYear.year, year),
        eq(vehicleYear.vehicle, vehicle),
      ),
    )
    .returning({ year: vehicleYear.year });
  return res.length > 0;
}

/** Every item bought by December 31 of `year`, with its lot's name, for the closing inventory list. */
export async function yearEndInventory(ctx: AppContext, orgId: string, year: number) {
  return ctx.db
    .select({
      sku: inventoryItem.sku,
      title: inventoryItem.title,
      acquiredDate: inventoryItem.acquiredDate,
      costCents: inventoryItem.costCents,
      costIsManual: inventoryItem.costIsManual,
      status: inventoryItem.status,
      disposedDate: inventoryItem.disposedDate,
      lotName: inventoryLot.name,
    })
    .from(inventoryItem)
    .leftJoin(
      inventoryLot,
      and(eq(inventoryLot.id, inventoryItem.lotId), eq(inventoryLot.orgId, orgId)),
    )
    .where(and(eq(inventoryItem.orgId, orgId), lte(inventoryItem.acquiredDate, `${year}-12-31`)));
}

/** The year's mileage trips, for the mileage log. */
export async function yearEndTrips(ctx: AppContext, orgId: string, year: number) {
  return ctx.db
    .select({
      date: mileageTrip.date,
      purpose: mileageTrip.purpose,
      startPlace: mileageTrip.startPlace,
      endPlace: mileageTrip.endPlace,
      milesTenths: mileageTrip.milesTenths,
      roundTrip: mileageTrip.roundTrip,
      vehicle: mileageTrip.vehicle,
    })
    .from(mileageTrip)
    .where(
      and(
        eq(mileageTrip.orgId, orgId),
        gte(mileageTrip.date, `${year}-01-01`),
        lte(mileageTrip.date, `${year}-12-31`),
      ),
    );
}

/** The year's expenses, for the expense list. */
export async function yearEndExpenses(ctx: AppContext, orgId: string, year: number) {
  const rows = await ctx.db
    .select({
      date: expense.date,
      category: expense.category,
      amountCents: expense.amountCents,
      vendor: expense.vendor,
      memo: expense.memo,
      platform: expense.platform,
    })
    .from(expense)
    .where(
      and(
        eq(expense.orgId, orgId),
        gte(expense.date, `${year}-01-01`),
        lte(expense.date, `${year}-12-31`),
      ),
    );
  return rows.map((r) => ({ ...r, category: r.category as ExpenseCategory }));
}

/** Months 1..12 from the stored bit mask (bit 0 = January) and back. */
export const monthsFromMask = (mask: number) =>
  Array.from({ length: 12 }, (_, i) => i + 1).filter((m) => (mask >> (m - 1)) & 1);
export const maskFromMonths = (months: number[]) =>
  [...new Set(months)].reduce((mask, m) => mask | (1 << (m - 1)), 0);

/** The seller's business use of the home for `year`, or null when none is entered. */
export async function getHomeOffice(
  ctx: AppContext,
  orgId: string,
  year: number,
): Promise<HomeOfficeInput | null> {
  const [row] = await ctx.db
    .select()
    .from(homeOffice)
    .where(and(eq(homeOffice.orgId, orgId), eq(homeOffice.year, year)));
  if (!row) return null;
  return {
    officeSqft: row.officeSqft,
    homeSqft: row.homeSqft,
    months: monthsFromMask(row.monthsMask),
    // Only when saved, so a simplified-method entry reads as it did before Form 8829.
    ...(row.regularJson ? { regular: JSON.parse(row.regularJson) as Form8829Input } : {}),
  };
}

export async function putHomeOffice(
  ctx: AppContext,
  orgId: string,
  year: number,
  ho: HomeOfficeInput,
): Promise<void> {
  const values = {
    officeSqft: ho.officeSqft,
    homeSqft: ho.homeSqft,
    monthsMask: maskFromMonths(ho.months),
    regularJson: ho.regular ? JSON.stringify(ho.regular) : null,
  };
  await ctx.db
    .insert(homeOffice)
    .values({ orgId, year, ...values })
    .onConflictDoUpdate({
      target: [homeOffice.orgId, homeOffice.year],
      set: { ...values, updatedAt: new Date() },
    });
}

/** Removes the year's entry; false when there was none. */
export async function deleteHomeOffice(ctx: AppContext, orgId: string, year: number) {
  const res = await ctx.db
    .delete(homeOffice)
    .where(and(eq(homeOffice.orgId, orgId), eq(homeOffice.year, year)))
    .returning({ year: homeOffice.year });
  return res.length > 0;
}

/** Line 41 of the seller's filed return for `year`, as they entered it, or null when none is entered. */
export async function getFiledInventory(
  ctx: AppContext,
  orgId: string,
  year: number,
): Promise<number | null> {
  const [row] = await ctx.db
    .select({ closingCents: filedInventory.closingCents })
    .from(filedInventory)
    .where(and(eq(filedInventory.orgId, orgId), eq(filedInventory.year, year)));
  return row?.closingCents ?? null;
}

export async function putFiledInventory(
  ctx: AppContext,
  orgId: string,
  year: number,
  closingCents: number,
): Promise<void> {
  await ctx.db
    .insert(filedInventory)
    .values({ orgId, year, closingCents })
    .onConflictDoUpdate({
      target: [filedInventory.orgId, filedInventory.year],
      set: { closingCents, updatedAt: new Date() },
    });
}

/** The shop's startup costs (section 195) and the day the business began, or null when none are entered. */
export async function getStartupCosts(
  ctx: AppContext,
  orgId: string,
): Promise<{ totalCents: number; began: string } | null> {
  const [row] = await ctx.db
    .select({ totalCents: startupCosts.totalCents, began: startupCosts.began })
    .from(startupCosts)
    .where(eq(startupCosts.orgId, orgId));
  return row ?? null;
}

export async function putStartupCosts(
  ctx: AppContext,
  orgId: string,
  totalCents: number,
  began: string,
): Promise<void> {
  await ctx.db
    .insert(startupCosts)
    .values({ orgId, totalCents, began })
    .onConflictDoUpdate({
      target: [startupCosts.orgId],
      set: { totalCents, began, updatedAt: new Date() },
    });
}

/** Removes the shop's startup costs; false when there were none. */
export async function deleteStartupCosts(ctx: AppContext, orgId: string) {
  const res = await ctx.db
    .delete(startupCosts)
    .where(eq(startupCosts.orgId, orgId))
    .returning({ orgId: startupCosts.orgId });
  return res.length > 0;
}

/** Removes the year's filed figure; false when there was none. */
export async function deleteFiledInventory(ctx: AppContext, orgId: string, year: number) {
  const res = await ctx.db
    .delete(filedInventory)
    .where(and(eq(filedInventory.orgId, orgId), eq(filedInventory.year, year)))
    .returning({ year: filedInventory.year });
  return res.length > 0;
}

/**
 * The home office months that count by `through` (YYYY-MM-DD): a month counts once its 15th day has passed,
 * since the simplified method counts a month with 15 or more days of business use. So line 30 for the year
 * to March 31 takes January to March, and for the year to April 10 still January to March.
 */
export function homeOfficeThrough(ho: HomeOfficeInput, through: string): HomeOfficeInput {
  const month = Number(through.slice(5, 7));
  const day = Number(through.slice(8, 10));
  const counts = (m: number) => m < month || (m === month && day >= 15);
  return {
    ...ho,
    months: ho.months.filter(counts),
    // Form 8829's figures are the year's: a period takes its share of the months by the same 15th-day rule.
    ...(ho.regular
      ? {
          regular: form8829Through(
            ho.regular,
            Array.from({ length: 12 }, (_, i) => i + 1).filter(counts).length,
          ),
        }
      : {}),
  };
}

/**
 * Schedule C profit from January 1 through each Form 2210 Schedule AI period end, or through `asOf` for the
 * period it falls in; null for periods that start after it. Rows load once. With a home office saved for
 * the year, it is line 31 (line 29 less line 30, counting only the months used by that date, each period
 * held to its own line 29); with none, line 29, which is then line 31 too.
 */
export async function profitToDateByPeriod(
  ctx: AppContext,
  orgId: string,
  year: number,
  asOf: string,
  mileageRateCents: number | null,
): Promise<{
  profitToDate: (number | null)[];
  /** Line 30 taken off each period's profit (null where the period has no profit yet or none is saved). */
  homeOfficeToDate: (number | null)[];
  homeOffice: HomeOfficeInput | null;
  warnings: string[];
}> {
  const ends = PERIODS.map((p) => `${year}-${p.end}`);
  if (asOf < `${year}-01-01`)
    return {
      profitToDate: ends.map(() => null),
      homeOfficeToDate: ends.map(() => null),
      homeOffice: null,
      warnings: [],
    };
  const [input, home] = await Promise.all([
    loadScheduleCInput(ctx, orgId, year, mileageRateCents),
    getHomeOffice(ctx, orgId, year),
  ]);
  const warnings = new Set<string>();
  const profitToDate: (number | null)[] = [];
  const homeOfficeToDate: (number | null)[] = [];
  let stopped = false;
  for (const end of ends) {
    if (stopped) {
      profitToDate.push(null);
      homeOfficeToDate.push(null);
      continue;
    }
    const through = end <= asOf ? end : asOf;
    if (through === asOf) stopped = true;
    const miles = await businessMiles(ctx, orgId, `${year}-01-01`, through);
    const ws = buildScheduleC({
      ...input,
      through,
      businessMiles: miles.miles,
      mileage: miles.byTrip,
      homeOffice: home ? homeOfficeThrough(home, through) : null,
    });
    // The line 29 limit on a period's own profit is not a year-end figure, so its warning stays on the
    // Schedule C page; every other warning (missing costs, unlinked sales) carries over.
    // The donations note points at the worksheet's list, which this page does not show.
    for (const w of ws.warnings)
      if (
        !w.startsWith("Line 30 is limited to line 29") &&
        !w.includes("donations list names each one")
      )
        warnings.add(w);
    profitToDate.push(ws.lines.find((l) => l.line === "31")?.amountCents ?? 0);
    homeOfficeToDate.push(home ? (ws.lines.find((l) => l.line === "30")?.amountCents ?? 0) : null);
  }
  return { profitToDate, homeOfficeToDate, homeOffice: home, warnings: [...warnings] };
}

/** Re-spreads a lot's cost over its items (manual costs kept). Returns what is still unallocated. */
export async function reallocateLot(ctx: AppContext, orgId: string, lotId: string) {
  const lot = await ctx.db
    .select()
    .from(inventoryLot)
    .where(and(eq(inventoryLot.id, lotId), eq(inventoryLot.orgId, orgId)))
    .get();
  if (!lot) throw notFound("Lot");
  const items = await ctx.db
    .select({
      id: inventoryItem.id,
      costCents: inventoryItem.costCents,
      costIsManual: inventoryItem.costIsManual,
      estimatedValueCents: inventoryItem.estimatedValueCents,
      receiptPriceCents: inventoryItem.receiptPriceCents,
      materialsCents: inventoryItem.materialsCents,
      otherCostsCents: inventoryItem.otherCostsCents,
    })
    .from(inventoryItem)
    .where(and(eq(inventoryItem.orgId, orgId), eq(inventoryItem.lotId, lotId)))
    .orderBy(inventoryItem.createdAt, sql`rowid`);
  const result = allocateLotCost(
    lot.totalCostCents,
    items.map((i) => ({
      id: i.id,
      // The lot shares only what the items cost to buy; what was put into one afterwards stays on it.
      manualCostCents: i.costIsManual ? i.costCents - i.materialsCents - i.otherCostsCents : null,
      estimatedValueCents: i.estimatedValueCents,
      receiptPriceCents: i.receiptPriceCents,
    })),
    (LOT_SPLITS as readonly string[]).includes(lot.splitBy) ? (lot.splitBy as LotSplit) : "even",
  );
  for (const i of items) {
    const share = result.costs.get(i.id);
    const cost = share === undefined ? undefined : share + i.materialsCents + i.otherCostsCents;
    if (!i.costIsManual && cost !== undefined && cost !== i.costCents) {
      await ctx.db
        .update(inventoryItem)
        .set({ costCents: cost })
        .where(and(eq(inventoryItem.id, i.id), eq(inventoryItem.orgId, orgId)));
    }
  }
  return {
    lot,
    itemCount: items.length,
    unallocatedCents: result.unallocatedCents,
    warnings: result.warnings,
    splitUsed: result.splitUsed,
  };
}

/**
 * Items made "sold" by sales of a batch go back in stock before the batch is deleted, and the copies its
 * refunds brought back into stock are removed.
 */
export async function releaseItemsOfBatch(ctx: AppContext, orgId: string, batchId: string) {
  const refunds = await ctx.db
    .select({ id: sale.id })
    .from(sale)
    .where(and(eq(sale.orgId, orgId), eq(sale.importBatchId, batchId), eq(sale.kind, "refund")));
  await removeReturnedCopies(ctx, orgId, { refundIds: refunds.map((r) => r.id) });
  const linked = await ctx.db
    .select({ id: sale.id, itemId: sale.inventoryItemId })
    .from(sale)
    .where(
      and(eq(sale.orgId, orgId), eq(sale.importBatchId, batchId), isNotNull(sale.inventoryItemId)),
    );
  return releaseItemsOfSales(
    ctx,
    orgId,
    linked.map((l) => ({ id: l.id, inventoryItemId: l.itemId })),
  );
}

/**
 * Puts back in stock every item the given orders sold (`soldBySaleId`, and each order's own
 * `inventoryItemId` for links made before that column). Returns how many items were released.
 */
export async function releaseItemsOfSales(
  ctx: AppContext,
  orgId: string,
  sales: { id: string; inventoryItemId: string | null }[],
) {
  const ids = new Set(sales.map((s) => s.inventoryItemId).filter((x): x is string => !!x));
  const saleIds = sales.map((s) => s.id);
  for (let i = 0; i < saleIds.length; i += 50) {
    const rows = await ctx.db
      .select({ id: inventoryItem.id })
      .from(inventoryItem)
      .where(
        and(
          eq(inventoryItem.orgId, orgId),
          inArray(inventoryItem.soldBySaleId, saleIds.slice(i, i + 50)),
        ),
      );
    for (const r of rows) ids.add(r.id);
  }
  const all = [...ids];
  // An item back in stock is no longer one that came back on a refund: its copy goes.
  await removeReturnedCopies(ctx, orgId, { originalIds: all });
  for (let i = 0; i < all.length; i += 50) {
    await ctx.db
      .update(inventoryItem)
      .set({ status: "in_stock", disposedDate: null, soldBySaleId: null })
      .where(and(eq(inventoryItem.orgId, orgId), inArray(inventoryItem.id, all.slice(i, i + 50))));
  }
  return all.length;
}

/** Stock aging, sell-through, days to sell by platform and lot payback (services/books/stock.ts). */
export async function stockReport(
  ctx: AppContext,
  orgId: string,
  asOf: string,
  from: string,
  to: string,
) {
  const [items, lots, linked] = await Promise.all([
    ctx.db
      .select({
        id: inventoryItem.id,
        title: inventoryItem.title,
        sku: inventoryItem.sku,
        lotId: inventoryItem.lotId,
        acquiredDate: inventoryItem.acquiredDate,
        costCents: inventoryItem.costCents,
        status: inventoryItem.status,
        disposedDate: inventoryItem.disposedDate,
        soldBySaleId: inventoryItem.soldBySaleId,
        source: inventoryItem.source,
      })
      .from(inventoryItem)
      .where(eq(inventoryItem.orgId, orgId)),
    ctx.db
      .select({
        id: inventoryLot.id,
        name: inventoryLot.name,
        acquiredDate: inventoryLot.acquiredDate,
        totalCostCents: inventoryLot.totalCostCents,
        vendor: inventoryLot.vendor,
      })
      .from(inventoryLot)
      .where(eq(inventoryLot.orgId, orgId)),
    ctx.db
      .select({
        id: sale.id,
        itemId: sale.inventoryItemId,
        platform: sale.platform,
        kind: sale.kind,
        date: sale.date,
        itemCents: sale.itemCents,
        shippingChargedCents: sale.shippingChargedCents,
        refundCents: sale.refundCents,
        shippingLabelCents: sale.shippingLabelCents,
        feesCents: feesOfSale(orgId),
      })
      .from(sale)
      .where(and(eq(sale.orgId, orgId), isNotNull(sale.inventoryItemId), lte(sale.date, asOf))),
  ]);
  // A multi-unit order sold several items: each gets an equal share of the order's money (the cents
  // left over go to the first), so lot payback and days to sell count every unit.
  const itemsBySale = new Map<string, string[]>();
  for (const it of items) {
    if (!it.soldBySaleId) continue;
    const list = itemsBySale.get(it.soldBySaleId) ?? [];
    list.push(it.id);
    itemsBySale.set(it.soldBySaleId, list);
  }
  const sales: StockSaleInput[] = linked.flatMap((s) => {
    const ids = itemsBySale.get(s.id) ?? [s.itemId as string];
    const n = ids.length;
    const item = splitCents(s.itemCents, n);
    const ship = splitCents(s.shippingChargedCents, n);
    const refund = splitCents(s.refundCents, n);
    const label = splitCents(s.shippingLabelCents, n);
    const fees = splitCents(Number(s.feesCents), n);
    return ids.map(
      (itemId, k): StockSaleInput => ({
        itemId,
        platform: s.platform,
        kind: s.kind === "refund" ? "refund" : "order",
        date: s.date,
        itemCents: item[k] as number,
        shippingChargedCents: ship[k] as number,
        refundCents: refund[k] as number,
        shippingLabelCents: label[k] as number,
        feesCents: fees[k] as number,
      }),
    );
  });
  return buildStockReport({ asOf, from, to, items, sales, lots });
}

/**
 * Fee models by platform from the seller's own orders and charges dated in [from, to] (shared/pricing.ts):
 * what each platform took, as a fixed part and a percent, plus ads and net postage, for the stock page's
 * "Price an item".
 */
export async function pricingReport(ctx: AppContext, orgId: string, from: string, to: string) {
  const [orders, charges] = await Promise.all([
    ctx.db
      .select({
        platform: sale.platform,
        itemCents: sale.itemCents,
        shippingChargedCents: sale.shippingChargedCents,
        shippingLabelCents: sale.shippingLabelCents,
        feesCents: feesOfSale(orgId),
      })
      .from(sale)
      .where(
        and(
          eq(sale.orgId, orgId),
          eq(sale.kind, "order"),
          gte(sale.date, from),
          lte(sale.date, to),
        ),
      ),
    loadCharges(ctx, orgId, from, to),
  ]);
  return buildPricingModels({
    from,
    to,
    orders: orders.map((o) => ({ ...o, feesCents: Number(o.feesCents) })),
    charges,
  });
}

/**
 * Deletes the copies made when sold items came back on refunds (`returnSaleId`), chosen by the refunds
 * that brought them back or by the original items they stand for. An order that sold a copy again is left
 * with no item linked, so the worksheet's unlinked-sales check names it. Returns how many were removed.
 */
export async function removeReturnedCopies(
  ctx: AppContext,
  orgId: string,
  by: { refundIds?: string[]; originalIds?: string[] },
) {
  const copyIds: string[] = [];
  const pick = async (
    col: typeof inventoryItem.returnSaleId | typeof inventoryItem.returnedFromItemId,
    ids: string[],
  ) => {
    for (let i = 0; i < ids.length; i += 50) {
      const rows = await ctx.db
        .select({ id: inventoryItem.id })
        .from(inventoryItem)
        .where(and(eq(inventoryItem.orgId, orgId), inArray(col, ids.slice(i, i + 50))));
      for (const r of rows) copyIds.push(r.id);
    }
  };
  await pick(inventoryItem.returnSaleId, by.refundIds ?? []);
  await pick(inventoryItem.returnedFromItemId, by.originalIds ?? []);
  const ids = [...new Set(copyIds)];
  for (let i = 0; i < ids.length; i += 50) {
    const chunk = ids.slice(i, i + 50);
    await ctx.db.batch([
      ctx.db
        .update(sale)
        .set({ inventoryItemId: null })
        .where(and(eq(sale.orgId, orgId), inArray(sale.inventoryItemId, chunk))),
      ctx.db
        .delete(inventoryItem)
        .where(and(eq(inventoryItem.orgId, orgId), inArray(inventoryItem.id, chunk))),
    ]);
  }
  return ids.length;
}
