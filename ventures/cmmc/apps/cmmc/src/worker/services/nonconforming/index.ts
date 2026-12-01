// Nonconforming parts (ISO 9001 8.7): the NCR log. Rows are tenant-scoped; every write is audited.
// Reading works on every plan; recording needs the Level 2 + Quality plan, like the rest of the
// ISO 9001 side. A closed NCR is kept as it was closed (reopen it to change it), and one that opened
// a corrective action is kept for the record. The rules are pure, in @shared/nonconforming.
import {
  correctiveActionFromNcr,
  costWindowStart,
  type Disposition,
  MAX_NCRS_PER_ORG,
  type NcrFields,
  type NcrSource,
  NONCONFORMING_CLAUSE_ID,
  ncrCostSummary,
  ncrCsv,
  ncrReminders,
  ncrStatus,
  nextNcrRef,
  repeatParts,
  validateNcr,
} from "@shared/nonconforming";
import { and, asc, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { correctiveAction, nonconformingReport } from "../../db/schema";
import { badRequest, conflict, notFound } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { audit } from "../audit";
import { assertQualityPlan } from "../billing";
import { insertCorrectiveAction } from "../internal-audits";

export type NcrRow = typeof nonconformingReport.$inferSelect;

export interface NcrInput {
  foundOn: string;
  source: NcrSource;
  partNumber?: string;
  partRev?: string;
  jobRef?: string;
  customer?: string;
  supplier?: string;
  quantity: number;
  description: string;
  containment?: string;
  disposition?: Disposition | null;
  dispositionBy?: string;
  dispositionOn?: string | null;
  customerApproval?: string;
  dispositionNotes?: string;
  reinspectedOn?: string | null;
  reinspectedBy?: string;
  closedOn?: string | null;
  /** Cents of the shop's currency; null clears it. */
  costCents?: number | null;
}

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
    action: `nonconforming_report.${action}`,
    targetType: "nonconforming_report",
    targetId: id,
  });
}

/** Every NCR of the org, oldest first, for the log, the CSV and the management review's figures. */
export async function listNcrRows(ctx: AppContext, orgId: string): Promise<NcrRow[]> {
  return ctx.db
    .select()
    .from(nonconformingReport)
    .where(eq(nonconformingReport.orgId, orgId))
    .orderBy(asc(nonconformingReport.foundOn), asc(nonconformingReport.ref))
    .all();
}

async function getRow(ctx: AppContext, orgId: string, id: string) {
  const row = await ctx.db
    .select()
    .from(nonconformingReport)
    .where(and(eq(nonconformingReport.id, id), eq(nonconformingReport.orgId, orgId)))
    .get();
  if (!row) throw notFound("NCR");
  return row;
}

const describe = (r: NcrRow) => ({ ...r, status: ncrStatus(r), reminders: ncrReminders(r) });

/**
 * The log, newest first, with each NCR's status and reminders, and, for the last twelve months, the
 * repeat parts and the cost of nonconforming parts (this month and the eleven before it, from the
 * 1st, so the twelve month rows line up for a cost objective and match the free NCR log template).
 */
export async function ncrList(ctx: AppContext, orgId: string) {
  const on = today(ctx);
  const rows = await listNcrRows(ctx, orgId);
  const from = `${Number(on.slice(0, 4)) - 1}${on.slice(4)}`;
  return {
    today: on,
    items: rows.map(describe).reverse(),
    repeats: repeatParts(rows, from, on),
    cost: ncrCostSummary(rows, costWindowStart(on), on),
  };
}

function fieldsFrom(input: NcrInput, keep: Pick<NcrFields, "correctiveActionRef">): NcrFields {
  return {
    foundOn: input.foundOn,
    source: input.source,
    partNumber: input.partNumber?.trim() ?? "",
    partRev: input.partRev?.trim() ?? "",
    jobRef: input.jobRef?.trim() ?? "",
    customer: input.customer?.trim() ?? "",
    supplier: input.supplier?.trim() ?? "",
    quantity: input.quantity,
    description: input.description.trim(),
    containment: input.containment?.trim() ?? "",
    disposition: input.disposition ?? null,
    dispositionBy: input.dispositionBy?.trim() ?? "",
    dispositionOn: input.dispositionOn ?? null,
    customerApproval: input.customerApproval?.trim() ?? "",
    dispositionNotes: input.dispositionNotes?.trim() ?? "",
    reinspectedOn: input.reinspectedOn ?? null,
    reinspectedBy: input.reinspectedBy?.trim() ?? "",
    closedOn: input.closedOn ?? null,
    correctiveActionRef: keep.correctiveActionRef,
    costCents: input.costCents ?? null,
  };
}

function check(ctx: AppContext, fields: NcrFields) {
  const errors = validateNcr(fields, today(ctx));
  if (errors.length) throw badRequest(errors.join(" "));
}

export async function createNcr(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  input: NcrInput,
) {
  await assertQualityPlan(ctx, orgId);
  const fields = fieldsFrom(input, { correctiveActionRef: "" });
  check(ctx, fields);
  // Two people logging at the same moment can both read the same last number; the unique index
  // refuses the second insert, so read again and take the next one.
  for (let attempt = 0; ; attempt++) {
    const refs = await ctx.db
      .select({ ref: nonconformingReport.ref })
      .from(nonconformingReport)
      .where(eq(nonconformingReport.orgId, orgId))
      .all();
    if (refs.length >= MAX_NCRS_PER_ORG)
      throw conflict(`The log holds at most ${MAX_NCRS_PER_ORG} NCRs.`);
    const id = newId("ncr");
    try {
      await ctx.db.insert(nonconformingReport).values({
        id,
        orgId,
        ref: nextNcrRef(refs.map((r) => r.ref)),
        ...fields,
        createdBy: actorUserId,
      });
    } catch (e) {
      if (attempt < 2 && /UNIQUE/i.test(String((e as Error)?.message ?? e))) continue;
      throw e;
    }
    await record(ctx, orgId, actorUserId, "create", id);
    return describe(await getRow(ctx, orgId, id));
  }
}

/**
 * Edits an NCR: the details, the disposition, the re-inspection, closing it (closedOn) or reopening
 * it (closedOn: null). A closed NCR only takes a reopen; everything else needs it open.
 */
export async function updateNcr(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  id: string,
  patch: Partial<NcrInput>,
) {
  await assertQualityPlan(ctx, orgId);
  const row = await getRow(ctx, orgId, id);
  const reopening = row.closedOn !== null && patch.closedOn === null;
  if (row.closedOn && !reopening)
    throw conflict("A closed NCR is kept as it was closed: reopen it to change it.");
  const merged: NcrInput = {
    foundOn: patch.foundOn ?? row.foundOn,
    source: patch.source ?? row.source,
    partNumber: patch.partNumber ?? row.partNumber,
    partRev: patch.partRev ?? row.partRev,
    jobRef: patch.jobRef ?? row.jobRef,
    customer: patch.customer ?? row.customer,
    supplier: patch.supplier ?? row.supplier,
    quantity: patch.quantity ?? row.quantity,
    description: patch.description ?? row.description,
    containment: patch.containment ?? row.containment,
    disposition: patch.disposition !== undefined ? patch.disposition : row.disposition,
    dispositionBy: patch.dispositionBy ?? row.dispositionBy,
    dispositionOn: patch.dispositionOn !== undefined ? patch.dispositionOn : row.dispositionOn,
    customerApproval: patch.customerApproval ?? row.customerApproval,
    dispositionNotes: patch.dispositionNotes ?? row.dispositionNotes,
    reinspectedOn: patch.reinspectedOn !== undefined ? patch.reinspectedOn : row.reinspectedOn,
    reinspectedBy: patch.reinspectedBy ?? row.reinspectedBy,
    closedOn: patch.closedOn !== undefined ? patch.closedOn : row.closedOn,
    costCents: patch.costCents !== undefined ? patch.costCents : row.costCents,
  };
  const fields = fieldsFrom(merged, row);
  check(ctx, fields);
  await ctx.db
    .update(nonconformingReport)
    .set(fields)
    .where(and(eq(nonconformingReport.id, id), eq(nonconformingReport.orgId, orgId)));
  const action = reopening ? "reopen" : fields.closedOn && !row.closedOn ? "close" : "update";
  await record(ctx, orgId, actorUserId, action, id);
  return describe(await getRow(ctx, orgId, id));
}

async function linkedCaExists(ctx: AppContext, orgId: string, ref: string) {
  if (!ref) return false;
  const linked = await ctx.db
    .select({ id: correctiveAction.id })
    .from(correctiveAction)
    .where(and(eq(correctiveAction.orgId, orgId), eq(correctiveAction.ref, ref)))
    .get();
  return !!linked;
}

/**
 * "Raise a corrective action": opens CA-nnnn in the corrective-action log (10.2), drafted from the
 * NCR, raised on the day the parts were found, and writes its number on the NCR. A customer return
 * is logged with the customer-return source; anything else as found in the shop, or as a supplier
 * problem when found at receiving. One live link per NCR.
 */
export async function raiseCorrectiveActionFromNcr(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  id: string,
  input: { ownerUserId?: string | null; dueOn?: string | null },
) {
  await assertQualityPlan(ctx, orgId);
  const row = await getRow(ctx, orgId, id);
  if (await linkedCaExists(ctx, orgId, row.correctiveActionRef))
    throw conflict(`This NCR already has ${row.correctiveActionRef}.`);
  const ca = await insertCorrectiveAction(ctx, orgId, actorUserId, {
    source:
      row.source === "customer_return"
        ? "customer_return"
        : row.source === "receiving"
          ? "supplier"
          : "process",
    clauseId: NONCONFORMING_CLAUSE_ID,
    ...correctiveActionFromNcr(row),
    raisedOn: row.foundOn,
    ownerUserId: input.ownerUserId ?? null,
    dueOn: input.dueOn ?? null,
  });
  await ctx.db
    .update(nonconformingReport)
    .set({ correctiveActionRef: ca.ref })
    .where(and(eq(nonconformingReport.id, id), eq(nonconformingReport.orgId, orgId)));
  await record(ctx, orgId, actorUserId, "corrective_action", id);
  return { correctiveAction: ca, ncr: describe(await getRow(ctx, orgId, id)) };
}

/** Deletes an NCR logged by mistake. A closed one, or one that opened a corrective action, is kept. */
export async function deleteNcr(ctx: AppContext, orgId: string, actorUserId: string, id: string) {
  await assertQualityPlan(ctx, orgId);
  const row = await getRow(ctx, orgId, id);
  if (row.closedOn) throw conflict("A closed NCR is kept for the record.");
  if (await linkedCaExists(ctx, orgId, row.correctiveActionRef))
    throw conflict(`This NCR opened ${row.correctiveActionRef}, so it is kept for the record.`);
  await ctx.db
    .delete(nonconformingReport)
    .where(and(eq(nonconformingReport.id, id), eq(nonconformingReport.orgId, orgId)));
  await record(ctx, orgId, actorUserId, "delete", id);
}

export async function ncrLogCsv(ctx: AppContext, orgId: string) {
  return ncrCsv(await listNcrRows(ctx, orgId));
}
