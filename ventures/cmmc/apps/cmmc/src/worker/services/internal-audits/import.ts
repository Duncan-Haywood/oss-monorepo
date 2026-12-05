// Corrective-action log import: a parsed CAPA log (src/shared/ca-import.ts) checked against the org's
// log and members and written in one D1 batch with one audit entry. A CAR number already in the log is
// left as it is (an action changes by editing it, never by a spreadsheet), so importing the same log
// twice, or this log's own export, changes nothing. Every other row becomes a new corrective action, up
// to MAX_CORRECTIVE_ACTIONS_PER_ORG: the file's own number when it has one, else the next CA-nnnn. The
// owner is linked only when the name or email is a member's; any other is noted and left empty.
// Recording needs the quality plan, as the form does; the preview works on every plan.

import { type CaImportIssue, type CaImportPlan, caRefKey, planCaImport } from "@shared/ca-import";
import type { DateOrder } from "@shared/controls/poam-import";
import {
  type CaSource,
  type CaStage,
  caStage,
  MAX_CORRECTIVE_ACTIONS_PER_ORG,
  nextCaRef,
} from "@shared/internal-audits";
import { eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { correctiveAction } from "../../db/schema";
import { conflict } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { audit } from "../audit";
import { assertQualityPlan } from "../billing";
import { listMembers } from "../orgs";

export interface CaImportChange {
  line: number;
  /** The number it gets: the file's, or the next CA-nnnn. */
  ref: string;
  refFrom: "file" | "numbered";
  raisedOn: string;
  source: CaSource;
  sourceFrom: "file" | "default";
  nonconformity: string;
  /** The member's name, or "" when none is linked. */
  owner: string;
  stage: CaStage;
  closedOn: string | null;
}

export interface CaImportPreview {
  columns: CaImportPlan["columns"];
  dates: CaImportPlan["dates"];
  changes: CaImportChange[];
  /** Rows whose CAR number is already in the log: left as they are. */
  alreadyListed: number;
  issues: CaImportIssue[];
  existing: number;
  max: number;
  applied: boolean;
}

type Planned = CaImportChange & {
  values: Omit<typeof correctiveAction.$inferInsert, "id" | "orgId">;
};

const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

async function match(ctx: AppContext, orgId: string, csv: string, dateOrder?: DateOrder) {
  const today = ctx.now().toISOString().slice(0, 10);
  const plan = planCaImport(csv, today, dateOrder);
  const [rows, members] = await Promise.all([
    ctx.db
      .select({ ref: correctiveAction.ref })
      .from(correctiveAction)
      .where(eq(correctiveAction.orgId, orgId))
      .all(),
    listMembers(ctx, orgId),
  ]);
  // A name two members share links neither: the import never picks between people.
  const byName = new Map<string, { userId: string; name: string } | null>();
  for (const m of members) {
    for (const k of [key(m.name ?? ""), key(m.email ?? "")]) {
      if (!k) continue;
      byName.set(k, byName.has(k) && byName.get(k)?.userId !== m.userId ? null : m);
    }
  }
  const listed = new Set(rows.map((r) => caRefKey(r.ref)));
  const issues = [...plan.issues];
  let alreadyListed = 0;
  const kept = plan.rows.filter((row) => {
    if (row.ref && listed.has(caRefKey(row.ref))) {
      alreadyListed++;
      return false;
    }
    return true;
  });
  const refs = [...rows.map((r) => r.ref), ...kept.map((r) => r.ref).filter(Boolean)];
  const planned: Planned[] = [];
  for (const row of kept) {
    let ref = row.ref;
    const refFrom: CaImportChange["refFrom"] = ref ? "file" : "numbered";
    if (!ref) {
      ref = nextCaRef(refs);
      refs.push(ref);
    }
    let owner: { userId: string; name: string } | null = null;
    if (row.ownerCell) {
      owner = byName.get(key(row.ownerCell)) ?? null;
      if (!owner)
        issues.push({
          line: row.line,
          message: `${ref}: owner "${row.ownerCell.slice(0, 40)}" is not ${byName.has(key(row.ownerCell)) ? "one member (two share the name)" : "a member of this workspace by name or email"}, so the action comes in with no owner. Invite them, then set the owner on the Audits tab.`,
        });
    }
    const f = row.fields;
    const values = { ref, ...f, findingId: null, ownerUserId: owner?.userId ?? null };
    planned.push({
      values,
      line: row.line,
      ref,
      refFrom,
      raisedOn: f.raisedOn,
      source: f.source,
      sourceFrom: row.sourceFrom,
      nonconformity: f.nonconformity.slice(0, 160),
      owner: owner?.name ?? "",
      stage: caStage({ ...f, id: "", ref, ownerUserId: owner?.userId ?? null }),
      closedOn: f.closedOn,
    });
  }
  if (rows.length + planned.length > MAX_CORRECTIVE_ACTIONS_PER_ORG)
    issues.unshift({
      line: null,
      message: `The log holds at most ${MAX_CORRECTIVE_ACTIONS_PER_ORG} corrective actions: ${rows.length} are here and the file adds ${planned.length}. Import fewer rows.`,
    });
  const preview: CaImportPreview = {
    columns: plan.columns,
    dates: plan.dates,
    changes: planned.map(({ values: _v, ...c }) => c),
    alreadyListed,
    issues,
    existing: rows.length,
    max: MAX_CORRECTIVE_ACTIONS_PER_ORG,
    applied: false,
  };
  return { preview, planned };
}

export async function previewCaImport(
  ctx: AppContext,
  orgId: string,
  csv: string,
  dateOrder?: DateOrder,
): Promise<CaImportPreview> {
  return (await match(ctx, orgId, csv, dateOrder)).preview;
}

export async function applyCaImport(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  csv: string,
  dateOrder?: DateOrder,
): Promise<CaImportPreview> {
  await assertQualityPlan(ctx, orgId);
  const { preview, planned } = await match(ctx, orgId, csv, dateOrder);
  if (!planned.length) return preview;
  if (preview.existing + planned.length > MAX_CORRECTIVE_ACTIONS_PER_ORG)
    throw conflict(`The log holds at most ${MAX_CORRECTIVE_ACTIONS_PER_ORG} corrective actions.`);
  const values: (typeof correctiveAction.$inferInsert)[] = planned.map((p) => ({
    id: newId("cap"),
    orgId,
    ...p.values,
  }));
  // About 22 bound values an action; D1 allows 100 per statement.
  const statements = [];
  for (let i = 0; i < values.length; i += 4)
    statements.push(ctx.db.insert(correctiveAction).values(values.slice(i, i + 4)));
  const [first, ...rest] = statements;
  if (first) {
    try {
      await ctx.db.batch([first, ...rest]);
    } catch (e) {
      // Someone logged an action with one of these numbers between the preview and now: nothing written.
      if (/UNIQUE/i.test(String((e as Error)?.message ?? e)))
        throw conflict("A CAR number in the file was just used in the log. Preview again.");
      throw e;
    }
  }
  await audit(ctx, {
    orgId,
    actorUserId,
    action: "corrective_action.import",
    targetType: "corrective_action",
    targetId: `new:${values.length}`,
  });
  return { ...preview, applied: true };
}
