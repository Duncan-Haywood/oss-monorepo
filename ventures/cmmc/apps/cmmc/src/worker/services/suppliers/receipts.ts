// The receiving log (ISO 9001 8.4): deliveries from the suppliers on the Suppliers tab, each with its
// promised date, received date and pieces rejected. Rows are tenant-scoped and checked to belong to a
// supplier of the same org; every write is audited. Reading works on every plan; recording needs the
// Level 2 + Quality plan, like the rest of the ISO 9001 side. The figures are pure, in
// @shared/supplier-receipts.
import { addDays } from "@shared/affirmation";
import {
  DEFAULT_REVIEW_POLICY,
  type FeedReceipt,
  MAX_RECEIPTS_PER_ORG,
  PERFORMANCE_WINDOW_DAYS,
  type ReceiptFields,
  type ReviewPolicy,
  receiptsCsv,
  type SupplierReviewDueDate,
  supplierPerformance,
  supplierReviewDueDates,
  supplierReviewFacts,
  supplierReviews,
  validateReceipt,
  validateReviewPolicy,
  validateSupplierReview,
} from "@shared/supplier-receipts";
import { and, count, desc, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { orgProfile, supplier, supplierReceipt } from "../../db/schema";
import { badRequest, conflict, notFound } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { audit } from "../audit";
import { assertQualityPlan } from "../billing";
import { getSupplier } from "./index";

export type ReceiptRow = typeof supplierReceipt.$inferSelect;
export type ReceiptInput = Pick<ReceiptFields, "supplierId" | "receivedOn" | "quantity"> & {
  rejectedQty?: number;
  poRef?: string;
  item?: string;
  ncrRef?: string;
  notes?: string;
  dueOn?: string | null;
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
    action: `supplier_receipt.${action}`,
    targetType: "supplier_receipt",
    targetId: id,
  });
}

/** Every receipt of the org, newest first, with its supplier's name. */
export async function listReceiptRows(ctx: AppContext, orgId: string) {
  return ctx.db
    .select({ r: supplierReceipt, supplierName: supplier.name })
    .from(supplierReceipt)
    .innerJoin(supplier, eq(supplier.id, supplierReceipt.supplierId))
    .where(and(eq(supplierReceipt.orgId, orgId), eq(supplier.orgId, orgId)))
    .orderBy(desc(supplierReceipt.receivedOn), desc(supplierReceipt.createdAt))
    .all()
    .then((rows) => rows.map(({ r, supplierName }) => ({ ...r, supplierName })));
}

/** The receipts as the quality objective feeds and the management review read them. */
export async function feedReceipts(ctx: AppContext, orgId: string): Promise<FeedReceipt[]> {
  return (await listReceiptRows(ctx, orgId)).map((r) => ({
    supplierName: r.supplierName,
    poRef: r.poRef,
    dueOn: r.dueOn,
    receivedOn: r.receivedOn,
    quantity: r.quantity,
    rejectedQty: r.rejectedQty,
  }));
}

/**
 * The Receiving log card: the latest receipts (all of one supplier's when `supplierId` is given) and
 * each supplier's figures over the last PERFORMANCE_WINDOW_DAYS days.
 */
export async function receiptList(
  ctx: AppContext,
  orgId: string,
  opts: { supplierId?: string; limit?: number } = {},
) {
  const rows = await listReceiptRows(ctx, orgId);
  const on = today(ctx);
  const from = addDays(on, -(PERFORMANCE_WINDOW_DAYS - 1));
  const shown = opts.supplierId ? rows.filter((r) => r.supplierId === opts.supplierId) : rows;
  const limit = opts.limit ?? 200;
  const performance = supplierPerformance(rows, from, on);
  const [policy, reviewed] = await Promise.all([
    getReviewPolicy(ctx, orgId),
    reviewedSuppliers(ctx, orgId),
  ]);
  return {
    today: on,
    window: { from, to: on },
    total: shown.length,
    items: shown.slice(0, limit),
    performance,
    policy,
    reviews: supplierReviews(performance, reviewed, policy, on),
  };
}

// ---- Supplier review (AS9100D 8.4.1.1 c; ISO 9001 8.4.1): the shop's marks and review dates ----

/** The shop's pass marks and review interval; the defaults (no marks, 12 months) until it sets them. */
export async function getReviewPolicy(ctx: AppContext, orgId: string): Promise<ReviewPolicy> {
  const row = await ctx.db
    .select({
      onTimeMin: orgProfile.supplierOnTimeMin,
      acceptedMin: orgProfile.supplierAcceptedMin,
      reviewEveryMonths: orgProfile.supplierReviewMonths,
    })
    .from(orgProfile)
    .where(eq(orgProfile.orgId, orgId))
    .get();
  return row ?? { ...DEFAULT_REVIEW_POLICY };
}

export async function setReviewPolicy(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  policy: ReviewPolicy,
) {
  await assertQualityPlan(ctx, orgId);
  const errors = validateReviewPolicy(policy);
  if (errors.length) throw badRequest(errors.join(" "));
  await ctx.db.insert(orgProfile).values({ orgId }).onConflictDoNothing();
  await ctx.db
    .update(orgProfile)
    .set({
      supplierOnTimeMin: policy.onTimeMin,
      supplierAcceptedMin: policy.acceptedMin,
      supplierReviewMonths: policy.reviewEveryMonths,
    })
    .where(eq(orgProfile.orgId, orgId));
  await audit(ctx, {
    orgId,
    actorUserId,
    action: "supplier.review_policy",
    targetType: "org",
    targetId: orgId,
  });
  return getReviewPolicy(ctx, orgId);
}

async function reviewedSuppliers(ctx: AppContext, orgId: string) {
  return ctx.db
    .select({
      id: supplier.id,
      name: supplier.name,
      performanceReviewedOn: supplier.performanceReviewedOn,
      performanceReviewNote: supplier.performanceReviewNote,
    })
    .from(supplier)
    .where(eq(supplier.orgId, orgId))
    .all();
}

/** Records a supplier's periodic performance review: the date and what the shop decided. */
export async function recordSupplierReview(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  supplierId: string,
  input: { reviewedOn: string; note?: string },
) {
  await assertQualityPlan(ctx, orgId);
  const note = (input.note ?? "").trim();
  const errors = validateSupplierReview({ reviewedOn: input.reviewedOn, note }, today(ctx));
  if (errors.length) throw badRequest(errors.join(" "));
  // Tenant-scoped: 404s for another org's supplier.
  await getSupplier(ctx, orgId, supplierId);
  await ctx.db
    .update(supplier)
    .set({ performanceReviewedOn: input.reviewedOn, performanceReviewNote: note })
    .where(and(eq(supplier.id, supplierId), eq(supplier.orgId, orgId)));
  await audit(ctx, {
    orgId,
    actorUserId,
    action: "supplier.performance_review",
    targetType: "supplier",
    targetId: supplierId,
  });
  return getSupplier(ctx, orgId, supplierId);
}

/** The management review's supplier-review lines, as of today (empty with no deliveries in the year). */
export async function supplierReviewFactsFor(ctx: AppContext, orgId: string): Promise<string[]> {
  const on = today(ctx);
  const from = addDays(on, -(PERFORMANCE_WINDOW_DAYS - 1));
  const [rows, policy, reviewed] = await Promise.all([
    listReceiptRows(ctx, orgId),
    getReviewPolicy(ctx, orgId),
    reviewedSuppliers(ctx, orgId),
  ]);
  const names = new Map(reviewed.map((s) => [s.id, s.name]));
  const statuses = supplierReviews(supplierPerformance(rows, from, on), reviewed, policy, on).map(
    (s) => ({ ...s, name: names.get(s.supplierId) ?? "?" }),
  );
  return supplierReviewFacts(statuses, policy);
}

/** The days supplier performance reviews fall due, as counts per date (the calendar file and link). */
export async function supplierReviewDueDatesFor(
  ctx: AppContext,
  orgId: string,
): Promise<SupplierReviewDueDate[]> {
  const on = today(ctx);
  const from = addDays(on, -(PERFORMANCE_WINDOW_DAYS - 1));
  const [rows, policy, reviewed] = await Promise.all([
    listReceiptRows(ctx, orgId),
    getReviewPolicy(ctx, orgId),
    reviewedSuppliers(ctx, orgId),
  ]);
  return supplierReviewDueDates(
    supplierReviews(supplierPerformance(rows, from, on), reviewed, policy, on),
  );
}

export async function receiptsCsvFor(ctx: AppContext, orgId: string) {
  return receiptsCsv(await listReceiptRows(ctx, orgId));
}

async function getRow(ctx: AppContext, orgId: string, id: string) {
  const row = await ctx.db
    .select()
    .from(supplierReceipt)
    .where(and(eq(supplierReceipt.id, id), eq(supplierReceipt.orgId, orgId)))
    .get();
  if (!row) throw notFound("Receipt");
  return row;
}

function fieldsOf(input: ReceiptInput): ReceiptFields {
  return {
    supplierId: input.supplierId,
    poRef: (input.poRef ?? "").trim(),
    item: (input.item ?? "").trim(),
    dueOn: input.dueOn ?? null,
    receivedOn: input.receivedOn,
    quantity: input.quantity,
    rejectedQty: input.rejectedQty ?? 0,
    ncrRef: (input.ncrRef ?? "").trim(),
    notes: input.notes ?? "",
  };
}

function check(ctx: AppContext, f: ReceiptFields) {
  const errors = validateReceipt(f, today(ctx));
  if (errors.length) throw badRequest(errors.join(" "));
}

export async function createReceipt(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  input: ReceiptInput,
) {
  await assertQualityPlan(ctx, orgId);
  const fields = fieldsOf(input);
  check(ctx, fields);
  // The supplier must be this org's: getSupplier is tenant-scoped and 404s otherwise.
  await getSupplier(ctx, orgId, fields.supplierId);
  const existing = await ctx.db
    .select({ n: count() })
    .from(supplierReceipt)
    .where(eq(supplierReceipt.orgId, orgId))
    .get();
  if ((existing?.n ?? 0) >= MAX_RECEIPTS_PER_ORG)
    throw conflict(
      `The receiving log holds at most ${MAX_RECEIPTS_PER_ORG} receipts. Download the CSV and delete the oldest to add more.`,
    );
  const id = newId("rcv");
  await ctx.db.insert(supplierReceipt).values({ id, orgId, createdBy: actorUserId, ...fields });
  await record(ctx, orgId, actorUserId, "create", id);
  return getRow(ctx, orgId, id);
}

export async function updateReceipt(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  id: string,
  patch: Partial<ReceiptInput>,
) {
  await assertQualityPlan(ctx, orgId);
  const row = await getRow(ctx, orgId, id);
  // Checked as the row will be after the change, so a patch cannot leave it inconsistent.
  const fields = fieldsOf({ ...row, ...patch } as ReceiptInput);
  check(ctx, fields);
  if (fields.supplierId !== row.supplierId) await getSupplier(ctx, orgId, fields.supplierId);
  await ctx.db
    .update(supplierReceipt)
    .set(fields)
    .where(and(eq(supplierReceipt.id, id), eq(supplierReceipt.orgId, orgId)));
  await record(ctx, orgId, actorUserId, "update", id);
  return getRow(ctx, orgId, id);
}

/** Deleting works on any plan, so a shop that stops paying can still clear its records. */
export async function deleteReceipt(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  id: string,
) {
  await getRow(ctx, orgId, id);
  await ctx.db
    .delete(supplierReceipt)
    .where(and(eq(supplierReceipt.id, id), eq(supplierReceipt.orgId, orgId)));
  await record(ctx, orgId, actorUserId, "delete", id);
}
