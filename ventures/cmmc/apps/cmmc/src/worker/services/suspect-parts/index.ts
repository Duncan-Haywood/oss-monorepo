// The suspect and counterfeit parts register (AS9100D 8.1.4, FAR 52.246-26): each item a shop has reason
// to suspect, its quarantine, notice, GIDEP report and disposition. Rows are tenant-scoped; every write is
// audited. Reading works on every plan; recording needs the Level 2 + Quality plan, like the rest of the
// ISO 9001 side. Deleting works on any plan but only for admins, since a deleted row is a record gone.
// The checks are pure, in @shared/suspect-parts.
import {
  type Authentic,
  type HowFound,
  MAX_SUSPECT_PER_ORG,
  nextSuspectRef,
  reportBy,
  SUSPECT_CHECK,
  type SuspectDisposition,
  type SuspectFields,
  suspectCheck,
  suspectCsv,
  suspectSummary,
  validateSuspect,
} from "@shared/suspect-parts";
import { suspectRelated } from "@shared/suspect-related";
import { suspectReportDates } from "@shared/suspect-reminders";
import { and, desc, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { suspectPart } from "../../db/schema";
import { badRequest, conflict, notFound } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { audit } from "../audit";
import { assertQualityPlan } from "../billing";
import { listNcrRows } from "../nonconforming";
import { listReceiptRows } from "../suppliers/receipts";

export type SuspectRow = typeof suspectPart.$inferSelect;
export type SuspectInput = Pick<SuspectFields, "awareOn" | "item" | "why"> & {
  ref?: string;
  supplier?: string;
  poRef?: string;
  lot?: string;
  quantity?: string;
  electronic?: boolean;
  howFound?: HowFound;
  quarantine?: string;
  notifiedOn?: string | null;
  gidepOn?: string | null;
  noGidepReason?: string;
  instructions?: string;
  authentic?: Authentic;
  disposition?: SuspectDisposition | null;
  closedOn?: string | null;
  notes?: string;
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
    action: `suspect_part.${action}`,
    targetType: "suspect_part",
    targetId: id,
  });
}

async function rows(ctx: AppContext, orgId: string) {
  return ctx.db
    .select()
    .from(suspectPart)
    .where(eq(suspectPart.orgId, orgId))
    .orderBy(desc(suspectPart.awareOn), desc(suspectPart.createdAt))
    .all();
}

/**
 * The register: every row with its report-by date and check, the receipts and NCRs from the same PO or
 * lot (@shared/suspect-related), open rows first, and the counts.
 */
export async function suspectList(ctx: AppContext, orgId: string) {
  const [all, receipts, ncrs] = await Promise.all([
    rows(ctx, orgId),
    listReceiptRows(ctx, orgId),
    listNcrRows(ctx, orgId),
  ]);
  const on = today(ctx);
  const items = all
    .map((r) => {
      const check = suspectCheck(r, on);
      return {
        ...r,
        reportBy: reportBy(r.awareOn),
        check,
        checkText: SUSPECT_CHECK[check],
        related: suspectRelated(r, receipts, ncrs),
      };
    })
    .sort((a, b) => Number(a.closedOn !== null) - Number(b.closedOn !== null));
  return {
    today: on,
    nextRef: nextSuspectRef(all.map((r) => r.ref)),
    summary: suspectSummary(all, on),
    items,
  };
}

/** Open items' report dates with a count per date, for the due-dates calendar (no part or supplier). */
export async function suspectReportDatesFor(ctx: AppContext, orgId: string) {
  return suspectReportDates(await rows(ctx, orgId));
}

export async function suspectCsvFor(ctx: AppContext, orgId: string) {
  return suspectCsv(await rows(ctx, orgId), today(ctx));
}

async function getRow(ctx: AppContext, orgId: string, id: string) {
  const row = await ctx.db
    .select()
    .from(suspectPart)
    .where(and(eq(suspectPart.id, id), eq(suspectPart.orgId, orgId)))
    .get();
  if (!row) throw notFound("Suspect item");
  return row;
}

function fieldsOf(input: SuspectInput, ref: string): SuspectFields {
  const t = (s: string | undefined) => (s ?? "").trim();
  return {
    ref,
    awareOn: input.awareOn,
    item: t(input.item),
    supplier: t(input.supplier),
    poRef: t(input.poRef),
    lot: t(input.lot),
    quantity: t(input.quantity),
    electronic: input.electronic ?? false,
    howFound: input.howFound ?? "receiving",
    why: t(input.why),
    quarantine: t(input.quarantine),
    notifiedOn: input.notifiedOn ?? null,
    gidepOn: input.gidepOn ?? null,
    noGidepReason: t(input.noGidepReason),
    instructions: t(input.instructions),
    authentic: input.authentic ?? "pending",
    disposition: input.disposition ?? null,
    closedOn: input.closedOn ?? null,
    notes: input.notes ?? "",
  };
}

function check(ctx: AppContext, f: SuspectFields) {
  const errors = validateSuspect(f, today(ctx));
  if (errors.length) throw badRequest(errors.join(" "));
}

async function refTaken(ctx: AppContext, orgId: string, ref: string, exceptId?: string) {
  const hit = await ctx.db
    .select({ id: suspectPart.id })
    .from(suspectPart)
    .where(and(eq(suspectPart.orgId, orgId), eq(suspectPart.ref, ref)))
    .get();
  return hit !== undefined && hit.id !== exceptId;
}

export async function createSuspect(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  input: SuspectInput,
) {
  await assertQualityPlan(ctx, orgId);
  const all = await rows(ctx, orgId);
  if (all.length >= MAX_SUSPECT_PER_ORG)
    throw conflict(
      `The register holds at most ${MAX_SUSPECT_PER_ORG} items. Download the CSV and delete the oldest closed ones to add more.`,
    );
  const ref = input.ref?.trim() || nextSuspectRef(all.map((r) => r.ref));
  const fields = fieldsOf(input, ref);
  check(ctx, fields);
  if (await refTaken(ctx, orgId, ref)) throw conflict(`Report number ${ref} is already in use.`);
  const id = newId("cfp");
  await ctx.db.insert(suspectPart).values({ id, orgId, createdBy: actorUserId, ...fields });
  await record(ctx, orgId, actorUserId, "create", id);
  return getRow(ctx, orgId, id);
}

export async function updateSuspect(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  id: string,
  patch: Partial<SuspectInput>,
) {
  await assertQualityPlan(ctx, orgId);
  const row = await getRow(ctx, orgId, id);
  // Checked as the row will be after the change, so a patch cannot leave it inconsistent.
  const merged = { ...row, ...patch } as SuspectInput;
  const ref = merged.ref?.trim() || row.ref;
  const fields = fieldsOf(merged, ref);
  check(ctx, fields);
  if (ref !== row.ref && (await refTaken(ctx, orgId, ref, id)))
    throw conflict(`Report number ${ref} is already in use.`);
  await ctx.db
    .update(suspectPart)
    .set(fields)
    .where(and(eq(suspectPart.id, id), eq(suspectPart.orgId, orgId)));
  await record(ctx, orgId, actorUserId, "update", id);
  return getRow(ctx, orgId, id);
}

export async function deleteSuspect(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  id: string,
) {
  await getRow(ctx, orgId, id);
  await ctx.db.delete(suspectPart).where(and(eq(suspectPart.id, id), eq(suspectPart.orgId, orgId)));
  await record(ctx, orgId, actorUserId, "delete", id);
}
