// Audit programme import: a parsed audit schedule (src/shared/audit-import.ts) checked against the
// org's programme and members and written in one D1 batch with one audit-log entry. An audit already
// on the programme (same title and planned date) is left as it is (an audit changes by editing it,
// never by a spreadsheet), so importing the same schedule twice, or the programme's own export,
// changes nothing. The auditor is linked when the name or email is one member's; any other name is
// kept as an outside auditor, as the form allows, and the preview says which.
// Recording needs the quality plan, as the form does; the preview works on every plan.

import {
  type AuditImportIssue,
  type AuditImportPlan,
  auditKey,
  planAuditImport,
} from "@shared/audit-import";
import type { DateOrder } from "@shared/controls/poam-import";
import { type AuditStatus, MAX_AUDITS_PER_ORG } from "@shared/internal-audits";
import { eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { internalAudit } from "../../db/schema";
import { conflict } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { audit } from "../audit";
import { assertQualityPlan } from "../billing";
import { listMembers } from "../orgs";

export interface AuditImportChange {
  line: number;
  title: string;
  titleFrom: "file" | "process" | "clauses";
  process: string;
  /** Clause numbers in scope ("8.5.1"). */
  clauses: string[];
  plannedOn: string;
  plannedMonthOnly: boolean;
  auditor: string;
  auditorIs: "member" | "outside";
  status: AuditStatus;
  completedOn: string | null;
}

export interface AuditImportPreview {
  columns: AuditImportPlan["columns"];
  dates: AuditImportPlan["dates"];
  changes: AuditImportChange[];
  /** Rows whose audit (title and planned date) is already on the programme: left as they are. */
  alreadyListed: number;
  issues: AuditImportIssue[];
  existing: number;
  max: number;
  applied: boolean;
}

type Planned = AuditImportChange & {
  values: Omit<typeof internalAudit.$inferInsert, "id" | "orgId">;
};

const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
const number = (id: string) => id.replace(/^iso9001-/, "");

async function match(ctx: AppContext, orgId: string, csv: string, dateOrder?: DateOrder) {
  const today = ctx.now().toISOString().slice(0, 10);
  const plan = planAuditImport(csv, today, dateOrder);
  const [rows, members] = await Promise.all([
    ctx.db
      .select({ title: internalAudit.title, plannedOn: internalAudit.plannedOn })
      .from(internalAudit)
      .where(eq(internalAudit.orgId, orgId))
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
  const listed = new Set(rows.map((r) => auditKey(r.title, r.plannedOn)));
  const issues = [...plan.issues];
  let alreadyListed = 0;
  const planned: Planned[] = [];
  for (const row of plan.rows) {
    if (listed.has(auditKey(row.title, row.plannedOn))) {
      alreadyListed++;
      continue;
    }
    const found = byName.get(key(row.auditorCell));
    if (found === null)
      issues.push({
        line: row.line,
        message: `"${row.title.slice(0, 60)}": auditor "${row.auditorCell.slice(0, 40)}" is the name of two members, so neither is linked; the name is kept as an outside auditor. Set the auditor on the Audits tab.`,
      });
    const auditor = found ?? null;
    planned.push({
      values: {
        title: row.title,
        clauseIds: row.clauseIds,
        process: row.process,
        plannedOn: row.plannedOn,
        auditorUserId: auditor?.userId ?? null,
        auditorName: auditor?.name || row.auditorCell,
        status: row.status,
        completedOn: row.completedOn,
        summary: row.summary,
      },
      line: row.line,
      title: row.title,
      titleFrom: row.titleFrom,
      process: row.process,
      clauses: row.clauseIds.map(number),
      plannedOn: row.plannedOn,
      plannedMonthOnly: row.plannedMonthOnly,
      auditor: auditor?.name || row.auditorCell,
      auditorIs: auditor ? "member" : "outside",
      status: row.status,
      completedOn: row.completedOn,
    });
  }
  if (rows.length + planned.length > MAX_AUDITS_PER_ORG)
    issues.unshift({
      line: null,
      message: `An audit programme holds at most ${MAX_AUDITS_PER_ORG} audits: ${rows.length} are here and the file adds ${planned.length}. Import fewer rows.`,
    });
  const preview: AuditImportPreview = {
    columns: plan.columns,
    dates: plan.dates,
    changes: planned.map(({ values: _v, ...c }) => c),
    alreadyListed,
    issues,
    existing: rows.length,
    max: MAX_AUDITS_PER_ORG,
    applied: false,
  };
  return { preview, planned };
}

export async function previewAuditImport(
  ctx: AppContext,
  orgId: string,
  csv: string,
  dateOrder?: DateOrder,
): Promise<AuditImportPreview> {
  return (await match(ctx, orgId, csv, dateOrder)).preview;
}

export async function applyAuditImport(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  csv: string,
  dateOrder?: DateOrder,
): Promise<AuditImportPreview> {
  await assertQualityPlan(ctx, orgId);
  const { preview, planned } = await match(ctx, orgId, csv, dateOrder);
  if (!planned.length) return preview;
  if (preview.existing + planned.length > MAX_AUDITS_PER_ORG)
    throw conflict(`An audit programme holds at most ${MAX_AUDITS_PER_ORG} audits.`);
  const values: (typeof internalAudit.$inferInsert)[] = planned.map((p) => ({
    id: newId("iau"),
    orgId,
    ...p.values,
  }));
  // About 13 bound values an audit; D1 allows 100 per statement.
  const statements = [];
  for (let i = 0; i < values.length; i += 6)
    statements.push(ctx.db.insert(internalAudit).values(values.slice(i, i + 6)));
  const [first, ...rest] = statements;
  if (first) await ctx.db.batch([first, ...rest]);
  await audit(ctx, {
    orgId,
    actorUserId,
    action: "internal_audit.import",
    targetType: "internal_audit",
    targetId: `new:${values.length}`,
  });
  return { ...preview, applied: true };
}
