// Seller books: imports, sales (+ their fees), account-level charges, inventory, mileage, expenses.
// Every table is tenant-scoped by org_id (ON DELETE CASCADE from organization). Money in integer cents,
// calendar dates as ISO "YYYY-MM-DD" text (the seller's books are by calendar day, not instant).

import type { ColumnMapping } from "@shared/column-mapping";
import { FILINGS } from "@shared/estimated-tax";
import {
  blob,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { bool, cents, createdAt, json, ts, updatedAt } from "./_columns";
import { organization, user } from "./auth";

const orgId = () =>
  text("org_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" });

/** One uploaded report file. Deleting a batch deletes the sales/charges it created. */
export const importBatch = sqliteTable(
  "import_batch",
  {
    id: text("id").primaryKey(),
    orgId: orgId(),
    platform: text("platform").notNull(),
    reportKind: text("report_kind").notNull(),
    fileName: text("file_name").notNull(),
    sha256: text("sha256").notNull(),
    rowCount: integer("row_count").notNull(),
    salesCreated: integer("sales_created").notNull(),
    chargesCreated: integer("charges_created").notNull(),
    duplicatesSkipped: integer("duplicates_skipped").notNull(),
    rowsSkipped: integer("rows_skipped").notNull(),
    warnings: json<string[]>("warnings").notNull(),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("import_batch_org_idx").on(t.orgId, t.createdAt)],
);

export const sale = sqliteTable(
  "sale",
  {
    id: text("id").primaryKey(),
    orgId: orgId(),
    platform: text("platform").notNull(),
    kind: text("kind").notNull(), // SaleKind
    /** Stable key from the report (order/line/transaction id) used to skip re-imported rows. */
    externalId: text("external_id").notNull(),
    orderId: text("order_id"),
    date: text("date").notNull(),
    title: text("title"),
    sku: text("sku"),
    quantity: integer("quantity").notNull().default(1),
    /** Item price the buyer paid, after seller-funded discounts. */
    itemCents: cents("item_cents").notNull().default(0),
    shippingChargedCents: cents("shipping_charged_cents").notNull().default(0),
    /**
     * Sales tax on the sale, never the seller's income: collected and sent by the marketplace, or, on
     * Square, PayPal, Shopify and direct sales, collected by the seller (shared/sales-tax.ts). On a
     * refund row, the tax handed back to the buyer.
     */
    salesTaxCents: cents("sales_tax_cents").notNull().default(0),
    /** Refund kind only: money returned to the buyer (positive). */
    refundCents: cents("refund_cents").notNull().default(0),
    /** Postage bought through the platform and deducted from this order (positive). */
    shippingLabelCents: cents("shipping_label_cents").notNull().default(0),
    /** What the report says the seller received for this row, when it says. */
    netCents: cents("net_cents"),
    inventoryItemId: text("inventory_item_id"),
    importBatchId: text("import_batch_id").references(() => importBatch.id, {
      onDelete: "cascade",
    }),
    notes: text("notes"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("sale_org_platform_ext_uq").on(t.orgId, t.platform, t.externalId),
    index("sale_org_date_idx").on(t.orgId, t.date),
    index("sale_org_item_idx").on(t.orgId, t.inventoryItemId),
  ],
);

/** Fees on one sale, exactly as the report itemised them (positive = charged, negative = credited). */
export const saleFee = sqliteTable(
  "sale_fee",
  {
    id: text("id").primaryKey(),
    orgId: orgId(),
    saleId: text("sale_id")
      .notNull()
      .references(() => sale.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(), // FeeKind
    amountCents: cents("amount_cents").notNull(),
    /** The report column this came from, e.g. "Final Value Fee - variable". */
    sourceColumn: text("source_column").notNull(),
  },
  (t) => [index("sale_fee_org_sale_idx").on(t.orgId, t.saleId)],
);

/** Charges not tied to one sale line: postage, ad fees, listing fees, subscriptions (+ credits < 0). */
export const platformCharge = sqliteTable(
  "platform_charge",
  {
    id: text("id").primaryKey(),
    orgId: orgId(),
    platform: text("platform").notNull(),
    externalId: text("external_id").notNull(),
    date: text("date").notNull(),
    kind: text("kind").notNull(), // ChargeKind
    amountCents: cents("amount_cents").notNull(),
    orderId: text("order_id"),
    description: text("description"),
    importBatchId: text("import_batch_id").references(() => importBatch.id, {
      onDelete: "cascade",
    }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("platform_charge_org_platform_ext_uq").on(t.orgId, t.platform, t.externalId),
    index("platform_charge_org_date_idx").on(t.orgId, t.date),
  ],
);

/** A bulk purchase (bin, pallet, estate-sale haul) whose cost is spread over its items. */
export const inventoryLot = sqliteTable(
  "inventory_lot",
  {
    id: text("id").primaryKey(),
    orgId: orgId(),
    name: text("name").notNull(),
    acquiredDate: text("acquired_date").notNull(),
    vendor: text("vendor"),
    totalCostCents: cents("total_cost_cents").notNull(),
    /**
     * How the cost is spread over items without a typed-in cost: "even", "value" or "receipt"
     * (services/books/lots.ts).
     */
    splitBy: text("split_by").notNull().default("even"),
    notes: text("notes"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("inventory_lot_org_idx").on(t.orgId)],
);

export const inventoryItem = sqliteTable(
  "inventory_item",
  {
    id: text("id").primaryKey(),
    orgId: orgId(),
    lotId: text("lot_id").references(() => inventoryLot.id, { onDelete: "set null" }),
    sku: text("sku"),
    title: text("title").notNull(),
    acquiredDate: text("acquired_date").notNull(),
    costCents: cents("cost_cents").notNull(),
    /**
     * The part of `costCents` that is materials and supplies put into the piece after it was bought (paint,
     * stain, hardware, parts): Schedule C line 38 in the year it was bought, not line 36. Added with "Add to
     * cost" (routes/org/inventory.ts, "added-cost"); 0 for most items. The dated part of it is in
     * `itemCostAddition` rows, each on line 38 in the year of its own date; any rest (added before rows were
     * kept) counts in the year the item was bought.
     */
    materialsCents: cents("materials_cents").notNull().default(0),
    /** The part of `costCents` that is other costs put into it (hauling it home, cartage in): line 39. */
    otherCostsCents: cents("other_costs_cents").notNull().default(0),
    /**
     * Where it was bought (a thrift store, a garage sale, a supplier), as the seller typed it. Null for an
     * item in a lot means the lot's vendor; the stock report groups profit by it (services/books/stock.ts).
     */
    source: text("source"),
    /** True when the cost was typed in, false when it is the item's share of its lot. */
    costIsManual: integer("cost_is_manual", { mode: "boolean" }).notNull().default(false),
    /** What the seller expects it to sell for; weights its share of a lot split by value. */
    estimatedValueCents: cents("estimated_value_cents"),
    /**
     * Its price on the purchase receipt, before tax and receipt-wide discounts; weights its share of a lot
     * split by receipt (the lot's total being what was paid, sales tax included).
     */
    receiptPriceCents: cents("receipt_price_cents"),
    status: text("status").notNull().default("in_stock"), // InventoryStatus
    /** Day it left inventory (sold, written off, taken for personal use). */
    disposedDate: text("disposed_date"),
    /**
     * Set on a written-off item that was donated to charity: what the seller says it was worth (fair market
     * value) on the day it was given (`disposedDate`). Null for anything else. The worksheet lists donations
     * from opening inventory with the smaller of this and the cost (IRS Publication 526), and never moves
     * line 35 by itself (services/books/schedule-c.ts, "Donations").
     */
    donatedValueCents: cents("donated_value_cents"),
    /**
     * Set on a written-off item from a lot that went back to the store in a later year than the lot was
     * bought (routes/org/inventory.ts, "return-later-year"): what the store gave back, tax included. The year
     * bought stays as filed (the item was a purchase and sat in closing inventory); in the year of the return
     * (`disposedDate`) the item leaves stock and the refund lowers that year's purchases, line 36 (IRS
     * Publication 334, "Reduce your purchases by any returns"). Null for anything else.
     */
    storeRefundCents: cents("store_refund_cents"),
    /** The order that sold this item (status "sold"). One order can sell several items (quantity > 1). */
    soldBySaleId: text("sold_by_sale_id"),
    /**
     * Set on a copy made when a sold item came back on a refund (routes/org/sales.ts, "returned-items"):
     * the refund that brought it back. The copy is in stock from the refund's date at the original's cost,
     * outside any lot, and is not a purchase (Schedule C line 36), so the year the original sold stays as
     * filed. Deleting the refund deletes the copy.
     */
    returnSaleId: text("return_sale_id").references(() => sale.id, { onDelete: "cascade" }),
    /** The sold item the copy stands for; an item comes back at most once. */
    returnedFromItemId: text("returned_from_item_id"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("inventory_item_org_idx").on(t.orgId, t.status),
    index("inventory_item_org_sku_idx").on(t.orgId, t.sku),
    index("inventory_item_lot_idx").on(t.lotId),
    index("inventory_item_org_sold_by_idx").on(t.orgId, t.soldBySaleId),
    index("inventory_item_org_return_sale_idx").on(t.orgId, t.returnSaleId),
    uniqueIndex("inventory_item_org_returned_from_uq").on(t.orgId, t.returnedFromItemId),
  ],
);

export const mileageTrip = sqliteTable(
  "mileage_trip",
  {
    id: text("id").primaryKey(),
    orgId: orgId(),
    date: text("date").notNull(),
    purpose: text("purpose").notNull(),
    startPlace: text("start_place"),
    endPlace: text("end_place"),
    /** Miles x 10 (one decimal place). */
    milesTenths: integer("miles_tenths").notNull(),
    roundTrip: integer("round_trip", { mode: "boolean" }).notNull().default(false),
    /** Which of the year's vehicles (1 to 5, `vehicle_year.vehicle`) the trip was driven in. */
    vehicle: integer("vehicle").notNull().default(1),
    createdAt: createdAt(),
  },
  (t) => [index("mileage_trip_org_date_idx").on(t.orgId, t.date)],
);

export const expense = sqliteTable(
  "expense",
  {
    id: text("id").primaryKey(),
    orgId: orgId(),
    date: text("date").notNull(),
    category: text("category").notNull(), // ExpenseCategory
    amountCents: cents("amount_cents").notNull(),
    vendor: text("vendor"),
    memo: text("memo"),
    platform: text("platform"),
    /**
     * Equipment over the de minimis limit only (services/books/depreciation.ts): "bonus" (null, the law's
     * default), "section_179" or "no_bonus"; the MACRS class in years (5 or 7, null = not chosen); and the
     * business-use percent (null = 100).
     */
    depreciationMethod: text("depreciation_method"),
    recoveryYears: integer("recovery_years"),
    businessUsePct: integer("business_use_pct"),
    createdAt: createdAt(),
  },
  (t) => [index("expense_org_date_idx").on(t.orgId, t.date)],
);

/**
 * A receipt file on an expense (shared/receipts.ts, services/books/receipts.ts): the name, the type read
 * from its extension and checked against its first bytes, and its size. The bytes are in
 * `expense_receipt_chunk`. Deleting the expense (or the shop) deletes its receipts.
 */
export const expenseReceipt = sqliteTable(
  "expense_receipt",
  {
    id: text("id").primaryKey(),
    orgId: orgId(),
    expenseId: text("expense_id")
      .notNull()
      .references(() => expense.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    contentType: text("content_type").notNull(),
    size: integer("size").notNull(),
    sha256: text("sha256").notNull(),
    /**
     * A record put together after the fact (a card or bank statement line, an order confirmation, a dated
     * note), not the vendor's own receipt (2026-12-01, expense-receipt-rebuilt, migration 0030).
     */
    rebuilt: integer("rebuilt", { mode: "boolean" }).notNull().default(false),
    /** Who added it; null once that user is gone. */
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("expense_receipt_org_idx").on(t.orgId),
    index("expense_receipt_expense_idx").on(t.expenseId),
  ],
);

/** A receipt's bytes, cut under D1's 2 MB value limit (RECEIPT_CHUNK_BYTES each, in order). */
export const expenseReceiptChunk = sqliteTable(
  "expense_receipt_chunk",
  {
    receiptId: text("receipt_id")
      .notNull()
      .references(() => expenseReceipt.id, { onDelete: "cascade" }),
    chunk: integer("chunk").notNull(),
    bytes: blob("bytes").notNull(),
  },
  (t) => [primaryKey({ columns: [t.receiptId, t.chunk] })],
);

/**
 * A purchase receipt (2026-11-28, purchase-receipts): the proof of what was paid for stock, on a lot (the
 * estate-sale or pallet receipt covers every item in it) or on one item bought on its own. Exactly one of
 * lot_id and item_id is set. Same checks and storage as expense receipts (shared/receipts.ts); the bytes
 * are in `purchase_receipt_chunk`. Deleting the lot or the item (or the shop) deletes its receipts.
 * `rebuilt` (2026-12-01, rebuilt-receipt-label): the file is a record the seller put together after the
 * fact (a bank or card statement line, a written note of the sale), not the seller's own receipt, so the
 * year-end ZIP can name it as a reconstruction.
 */
export const purchaseReceipt = sqliteTable(
  "purchase_receipt",
  {
    id: text("id").primaryKey(),
    orgId: orgId(),
    lotId: text("lot_id").references(() => inventoryLot.id, { onDelete: "cascade" }),
    itemId: text("item_id").references(() => inventoryItem.id, { onDelete: "cascade" }),
    fileName: text("file_name").notNull(),
    contentType: text("content_type").notNull(),
    size: integer("size").notNull(),
    sha256: text("sha256").notNull(),
    rebuilt: integer("rebuilt", { mode: "boolean" }).notNull().default(false),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("purchase_receipt_org_idx").on(t.orgId),
    index("purchase_receipt_lot_idx").on(t.lotId),
    index("purchase_receipt_item_idx").on(t.itemId),
  ],
);

/**
 * One amount put into an item after it was bought (paint, stain, parts, fabric: "materials"; a hauler or freight
 * bringing it in: "other"), dated, for Schedule C Part III: line 38 or 39 in the year of `date` (IRS Publication
 * 334, "Cost of Goods Sold"). The item's `materialsCents` / `otherCostsCents` and `costCents` include it, so it
 * leaves with the item. A negative amount takes back an earlier one typed by mistake.
 */
export const itemCostAddition = sqliteTable(
  "item_cost_addition",
  {
    id: text("id").primaryKey(),
    orgId: orgId(),
    itemId: text("item_id")
      .notNull()
      .references(() => inventoryItem.id, { onDelete: "cascade" }),
    date: text("date").notNull(),
    /** "materials" (line 38) or "other" (line 39: hauling, freight in). */
    kind: text("kind").notNull(),
    amountCents: cents("amount_cents").notNull(),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [
    index("item_cost_addition_org_date_idx").on(t.orgId, t.date),
    index("item_cost_addition_item_idx").on(t.itemId),
  ],
);

/** A purchase receipt's bytes, in RECEIPT_CHUNK_BYTES pieces like expense receipts'. */
export const purchaseReceiptChunk = sqliteTable(
  "purchase_receipt_chunk",
  {
    receiptId: text("receipt_id")
      .notNull()
      .references(() => purchaseReceipt.id, { onDelete: "cascade" }),
    chunk: integer("chunk").notNull(),
    bytes: blob("bytes").notNull(),
  },
  (t) => [primaryKey({ columns: [t.receiptId, t.chunk] })],
);

/**
 * Merchants the seller asked the statement import to leave out (statement-memory.ts): only the merchant
 * key ("NETFLIX COM"), how many lines were left out and the latest one's statement date. Never the
 * description, the amount or the statement. One row per shop and merchant; "Forget" deletes it.
 */
export const leftOutMerchant = sqliteTable(
  "left_out_merchant",
  {
    orgId: orgId(),
    merchant: text("merchant").notNull(),
    count: integer("count").notNull(),
    lastDate: text("last_date").notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("left_out_merchant_org_merchant_idx").on(t.orgId, t.merchant)],
);

/**
 * The columns a seller chose for a marketplace with no fixed report layout (importers/mapped.ts), saved on
 * each import so the next file from that platform starts from them. Header names only, never file content.
 */
export const importMapping = sqliteTable(
  "import_mapping",
  {
    orgId: orgId(),
    platform: text("platform").notNull(),
    mapping: json<ColumnMapping>("mapping").notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("import_mapping_org_platform_idx").on(t.orgId, t.platform)],
);

/**
 * Business use of the home for one tax year, for Schedule C line 30 by the simplified method
 * (services/books/schedule-c.ts, `homeOfficeLine30`). `months_mask` has bit 0 for January through bit 11
 * for December: a month is set when the space was used for business on 15 days or more of it.
 */
export const homeOffice = sqliteTable(
  "home_office",
  {
    orgId: orgId(),
    year: integer("year").notNull(),
    /** Square feet used for the business (line 30 (b)). */
    officeSqft: integer("office_sqft").notNull(),
    /** Square feet of the whole home (line 30 (a)); null when the seller has not entered it. */
    homeSqft: integer("home_sqft"),
    monthsMask: integer("months_mask").notNull(),
    /**
     * Form 8829 figures (services/books/form-8829.ts, `Form8829Input`) as JSON when line 30 is by the regular
     * method; null = the simplified method.
     */
    regularJson: text("regular_json"),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("home_office_org_year_idx").on(t.orgId, t.year)],
);

/**
 * The vehicle behind line 9 for one tax year, for Schedule C Part IV (services/books/vehicle.ts). Business
 * miles (line 44a) come from the mileage log; everything here is typed in by the seller. Miles are x 10
 * (one decimal place); a yes/no answer is null until the seller gives it. A seller who drove more than one
 * vehicle has one row per vehicle (1 to 5); vehicle 1 goes on the form, the rest on an attached statement.
 */
export const vehicleYear = sqliteTable(
  "vehicle_year",
  {
    orgId: orgId(),
    year: integer("year").notNull(),
    /** 1 to 5; trips name it in `mileage_trip.vehicle`. */
    vehicle: integer("vehicle").notNull().default(1),
    /** The seller's name for it ("2018 Transit"); null = "Vehicle N". */
    name: text("name"),
    /** Line 43: the day the vehicle was placed in service for business (YYYY-MM-DD). */
    placedInService: text("placed_in_service"),
    /** Odometer on January 1 (or the day the vehicle was bought) and on December 31 (or when sold). */
    odometerStartTenths: integer("odometer_start_tenths"),
    odometerEndTenths: integer("odometer_end_tenths"),
    /** Every mile driven in the year, business or not; when null, the odometer readings give it. */
    totalMilesTenths: integer("total_miles_tenths"),
    /** Line 44b. */
    commuteMilesTenths: integer("commute_miles_tenths"),
    /** Lines 45, 46, 47a and 47b. */
    offDutyPersonalUse: bool("off_duty_personal_use"),
    anotherVehicle: bool("another_vehicle"),
    evidence: bool("evidence"),
    evidenceWritten: bool("evidence_written"),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("vehicle_year_org_year_vehicle_idx").on(t.orgId, t.year, t.vehicle)],
);

/**
 * Line 41 (inventory at end of year) as the seller reported it on the filed return for `year`, typed in by
 * the seller. The next year's worksheet uses it as line 35 and compares it with the items on hand in the
 * books on December 31 (services/books/schedule-c.ts).
 */
export const filedInventory = sqliteTable(
  "filed_inventory",
  {
    orgId: orgId(),
    year: integer("year").notNull(),
    closingCents: integer("closing_cents").notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("filed_inventory_org_year_idx").on(t.orgId, t.year)],
);

/**
 * Business startup costs (section 195) the seller paid before the business began, as one total, and the day
 * it began. Not stock (Part III) and not equipment. The worksheet deducts up to $5,000 the year it began and
 * amortizes the rest over 180 months from that month (shared/startup-costs.ts). One row per shop.
 */
export const startupCosts = sqliteTable(
  "startup_costs",
  {
    orgId: orgId(),
    totalCents: integer("total_cents").notNull(),
    /** YYYY-MM-DD. */
    began: text("began").notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("startup_costs_org_idx").on(t.orgId)],
);

/**
 * The seller's own figures for the quarterly estimated-tax page (routes/org/reports.ts, "estimated-tax"):
 * what the books cannot know (filing status, W-2 wages and withholding, other income, last year's tax)
 * and the estimated payments sent toward each of the year's four due dates. Saved so the page shows the
 * same figures on every device; read and written by the shop's owner and admins only, since wages and
 * last year's tax are the taxpayer's own.
 */
export const estimateSettings = sqliteTable(
  "estimate_settings",
  {
    orgId: orgId(),
    year: integer("year").notNull(),
    filing: text("filing", { enum: FILINGS }).notNull(),
    wagesCents: cents("wages_cents").notNull(),
    /** May be negative (a loss elsewhere). */
    otherIncomeCents: cents("other_income_cents").notNull(),
    withholdingCents: cents("withholding_cents").notNull(),
    /** Form 1040 line 24 less refundable credits (IRC 6654(f)) for the year before; null when not entered. */
    priorYearTaxCents: cents("prior_year_tax_cents"),
    priorAgiOver150k: bool("prior_agi_over_150k").notNull(),
    /** Form 1040 line 11 for the year before; null when not entered (the checkbox above then decides). */
    priorYearAgiCents: cents("prior_year_agi_cents"),
    /** Cents per mile for every trip; null for the IRS rate on each trip's date. */
    mileageRate: real("mileage_rate"),
    /**
     * Qualified business loss carried into this year (Form 8995 line 3, positive cents) as the seller typed
     * it; null = worked out from the shop's earlier books (services/books/qbi-carryforward.ts).
     */
    qbiLossCarryforwardCents: cents("qbi_loss_carryforward_cents"),
    /** Self-employed health insurance premiums for the year (Schedule 1 line 17, Form 7206), as typed. */
    seHealthInsuranceCents: cents("se_health_insurance_cents").notNull().default(0),
    /** The seller's own SEP, SIMPLE or solo 401(k) contributions for the year (Schedule 1 line 16). */
    seRetirementCents: cents("se_retirement_cents").notNull().default(0),
    /** Estimated payments sent toward the April, June, September and January due dates. */
    paidQ1Cents: cents("paid_q1_cents").notNull(),
    paidQ2Cents: cents("paid_q2_cents").notNull(),
    paidQ3Cents: cents("paid_q3_cents").notNull(),
    paidQ4Cents: cents("paid_q4_cents").notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("estimate_settings_org_year_idx").on(t.orgId, t.year)],
);

/**
 * The California 540-ES figures on the estimated-tax page (shared/ca-estimated-tax.ts), per shop and tax
 * year, for the same owner and admins as the federal ones above: what the books cannot know (California AGI
 * when it differs, itemized deductions, exemptions, last year's California tax and AGI, state withholding)
 * and the 540-ES payments sent toward each of the four dates. `resident` is the page's "I live in
 * California all year" box: unticking it keeps the figures but leaves California out of the calendar feed.
 */
export const caEstimateSettings = sqliteTable(
  "ca_estimate_settings",
  {
    orgId: orgId(),
    year: integer("year").notNull(),
    resident: bool("resident").notNull(),
    /** Null: the same as the federal AGI the books project. */
    caAgiCents: cents("ca_agi_cents"),
    /** Null: the standard deduction. */
    itemizedCents: cents("itemized_cents"),
    dependents: integer("dependents").notNull(),
    /** Blind and 65-or-older exemptions. */
    extraPersonal: integer("extra_personal").notNull(),
    priorYearTaxCents: cents("prior_year_tax_cents"),
    priorYearAgiCents: cents("prior_year_agi_cents"),
    withholdingCents: cents("withholding_cents").notNull(),
    paidQ1Cents: cents("paid_q1_cents").notNull(),
    paidQ2Cents: cents("paid_q2_cents").notNull(),
    paidQ3Cents: cents("paid_q3_cents").notNull(),
    paidQ4Cents: cents("paid_q4_cents").notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("ca_estimate_settings_org_year_idx").on(t.orgId, t.year)],
);

/**
 * Who asked for the 1040-ES reminder email (services/books/estimate-reminders.ts): one row per member per
 * shop, owner and admins only (the amount in it comes from their saved figures). `lastSentDue` is the due
 * date last reminded of, claimed with a conditional update before sending so two runs never mail twice.
 * Deleting the row turns the email off; it goes with the shop or the user.
 */
export const estimateReminders = sqliteTable(
  "estimate_reminder",
  {
    orgId: orgId(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    lastSentDue: text("last_sent_due"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("estimate_reminder_org_user_idx").on(t.orgId, t.userId)],
);

/**
 * A member's subscribable calendar of the 1040-ES due dates with the shop's amounts
 * (services/books/estimate-calendar.ts): at most one per owner or admin per shop, like the reminder
 * email. Only the SHA-256 of the secret token is kept, so a database read cannot rebuild the link; the
 * member sees it once when it is made. Resetting replaces the hash (the old link stops at once) and
 * deleting the row turns it off; it goes with the shop or the user.
 */
export const estimateCalendarFeeds = sqliteTable(
  "estimate_calendar_feed",
  {
    orgId: orgId(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    createdAt: createdAt(),
    /** When a calendar last fetched it, at most hourly; null until the first fetch. */
    lastFetchedAt: ts("last_fetched_at"),
  },
  (t) => [
    uniqueIndex("estimate_calendar_feed_org_user_idx").on(t.orgId, t.userId),
    uniqueIndex("estimate_calendar_feed_token_idx").on(t.tokenHash),
  ],
);
