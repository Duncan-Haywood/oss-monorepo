// The FOD log (foreign object prevention, AS9100D's addition inside ISO 9001 8.5.4): each walk,
// close-out inspection and tool count, and each lost tool or foreign object reported, with what was
// done and the NCR when a part was reached. Rows are tenant-scoped; every write is audited. Reading
// works on every plan; recording needs the Level 2 + Quality plan, like the rest of the ISO 9001 side.
// Deleting works on any plan but only for admins, since a deleted row is a record gone. The checks are
// pure, in @shared/fod-log.
import {
  fodCheck as checkOf,
  FOD_CHECK,
  type FodFields,
  type FodKind,
  type FodResult,
  fodCsv,
  fodSummary,
  MAX_FOD_PER_ORG,
  nextFodRef,
  validateFod,
} from "@shared/fod-log";
import { and, desc, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { fodCheck } from "../../db/schema";
import { badRequest, conflict, notFound } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { audit } from "../audit";
import { assertQualityPlan } from "../billing";

export type FodRow = typeof fodCheck.$inferSelect;
export type FodInput = Pick<FodFields, "on" | "area"> & {
  ref?: string;
  kind?: FodKind;
  by?: string;
  result?: FodResult;
  what?: string;
  partRef?: string;
  productAffected?: boolean;
  action?: string;
  ncrRef?: string;
  resolvedOn?: string | null;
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
    action: `fod_check.${action}`,
    targetType: "fod_check",
    targetId: id,
  });
}

async function rows(ctx: AppContext, orgId: string) {
  return ctx.db
    .select()
    .from(fodCheck)
    .where(eq(fodCheck.orgId, orgId))
    .orderBy(desc(fodCheck.on), desc(fodCheck.createdAt))
    .all();
}

/** The log: every row with its check, rows needing action first, then newest first, and the counts. */
export async function fodList(ctx: AppContext, orgId: string) {
  const all = await rows(ctx, orgId);
  const on = today(ctx);
  const rank = (c: keyof typeof FOD_CHECK) =>
    c === "missing" || c === "noNcr" || c === "noAction" ? 0 : c === "open" ? 1 : 2;
  const items = all
    .map((r) => {
      const check = checkOf(r);
      return { ...r, check, checkText: FOD_CHECK[check] };
    })
    .sort((a, b) => rank(a.check) - rank(b.check));
  return {
    today: on,
    nextRef: nextFodRef(all.map((r) => r.ref)),
    summary: fodSummary(all, on),
    items,
  };
}

export async function fodCsvFor(ctx: AppContext, orgId: string) {
  return fodCsv(await rows(ctx, orgId));
}

async function getRow(ctx: AppContext, orgId: string, id: string) {
  const row = await ctx.db
    .select()
    .from(fodCheck)
    .where(and(eq(fodCheck.id, id), eq(fodCheck.orgId, orgId)))
    .get();
  if (!row) throw notFound("FOD log entry");
  return row;
}

function fieldsOf(input: FodInput, ref: string): FodFields {
  const t = (s: string | undefined) => (s ?? "").trim();
  return {
    ref,
    on: input.on,
    kind: input.kind ?? "walk",
    area: t(input.area),
    by: t(input.by),
    result: input.result ?? "clear",
    what: t(input.what),
    partRef: t(input.partRef),
    productAffected: input.productAffected ?? false,
    action: t(input.action),
    ncrRef: t(input.ncrRef),
    resolvedOn: input.resolvedOn ?? null,
    notes: input.notes ?? "",
  };
}

function check(ctx: AppContext, f: FodFields) {
  const errors = validateFod(f, today(ctx));
  if (errors.length) throw badRequest(errors.join(" "));
}

async function refTaken(ctx: AppContext, orgId: string, ref: string, exceptId?: string) {
  const hit = await ctx.db
    .select({ id: fodCheck.id })
    .from(fodCheck)
    .where(and(eq(fodCheck.orgId, orgId), eq(fodCheck.ref, ref)))
    .get();
  return hit !== undefined && hit.id !== exceptId;
}

export async function createFod(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  input: FodInput,
) {
  await assertQualityPlan(ctx, orgId);
  const all = await rows(ctx, orgId);
  if (all.length >= MAX_FOD_PER_ORG)
    throw conflict(
      `The log holds at most ${MAX_FOD_PER_ORG} entries. Download the CSV and delete the oldest clear checks to add more.`,
    );
  const ref = input.ref?.trim() || nextFodRef(all.map((r) => r.ref));
  const fields = fieldsOf(input, ref);
  check(ctx, fields);
  if (await refTaken(ctx, orgId, ref)) throw conflict(`Number ${ref} is already in use.`);
  const id = newId("fod");
  await ctx.db.insert(fodCheck).values({ id, orgId, createdBy: actorUserId, ...fields });
  await record(ctx, orgId, actorUserId, "create", id);
  return getRow(ctx, orgId, id);
}

export async function updateFod(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  id: string,
  patch: Partial<FodInput>,
) {
  await assertQualityPlan(ctx, orgId);
  const row = await getRow(ctx, orgId, id);
  // Checked as the row will be after the change, so a patch cannot leave it inconsistent.
  const merged = { ...row, ...patch } as FodInput;
  const ref = merged.ref?.trim() || row.ref;
  const fields = fieldsOf(merged, ref);
  check(ctx, fields);
  if (ref !== row.ref && (await refTaken(ctx, orgId, ref, id)))
    throw conflict(`Number ${ref} is already in use.`);
  await ctx.db
    .update(fodCheck)
    .set(fields)
    .where(and(eq(fodCheck.id, id), eq(fodCheck.orgId, orgId)));
  await record(ctx, orgId, actorUserId, "update", id);
  return getRow(ctx, orgId, id);
}

export async function deleteFod(ctx: AppContext, orgId: string, actorUserId: string, id: string) {
  await getRow(ctx, orgId, id);
  await ctx.db.delete(fodCheck).where(and(eq(fodCheck.id, id), eq(fodCheck.orgId, orgId)));
  await record(ctx, orgId, actorUserId, "delete", id);
}
