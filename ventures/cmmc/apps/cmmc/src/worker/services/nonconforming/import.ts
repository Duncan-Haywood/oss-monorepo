// NCR log import: a parsed NCR log (src/shared/ncr-import.ts) checked against the org's log and written
// in one D1 batch with one audit entry. An NCR number already in the log is left as it is (an NCR
// changes by editing it, never by a spreadsheet), so importing the same log twice, or this log's own
// export, changes nothing. Every other row becomes a new NCR, up to MAX_NCRS_PER_ORG: the file's own
// number when it has one, else the next NCR-nnnn. A corrective-action number is linked only when that
// corrective action is in the org's log; any other is kept as text in the disposition notes. Recording
// needs the quality plan, as the form does; the preview works on every plan.

import type { DateOrder } from "@shared/controls/poam-import";
import {
  type NcrImportIssue,
  type NcrImportPlan,
  type NcrImportRow,
  ncrRefKey,
  planNcrImport,
} from "@shared/ncr-import";
import {
  type Disposition,
  MAX_NCRS_PER_ORG,
  NCR_TEXT_MAX,
  type NcrSource,
  type NcrStatus,
  ncrStatus,
  nextNcrRef,
} from "@shared/nonconforming";
import { eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { correctiveAction, nonconformingReport } from "../../db/schema";
import { conflict } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { audit } from "../audit";
import { assertQualityPlan } from "../billing";

export interface NcrImportChange {
  line: number;
  /** The number it gets: the file's, or the next NCR-nnnn. */
  ref: string;
  refFrom: "file" | "numbered";
  foundOn: string;
  source: NcrSource;
  sourceFrom: NcrImportRow["sourceFrom"];
  part: string;
  quantity: number;
  description: string;
  disposition: Disposition | null;
  status: NcrStatus;
  correctiveActionRef: string;
}

export interface NcrImportPreview {
  columns: NcrImportPlan["columns"];
  dates: NcrImportPlan["dates"];
  changes: NcrImportChange[];
  /** Rows whose NCR number is already in the log: left as they are. */
  alreadyListed: number;
  issues: NcrImportIssue[];
  existing: number;
  max: number;
  applied: boolean;
}

type Planned = NcrImportChange & { row: NcrImportRow };

async function match(ctx: AppContext, orgId: string, csv: string, dateOrder?: DateOrder) {
  const today = ctx.now().toISOString().slice(0, 10);
  const plan = planNcrImport(csv, today, dateOrder);
  const [rows, cas] = await Promise.all([
    ctx.db
      .select({ ref: nonconformingReport.ref })
      .from(nonconformingReport)
      .where(eq(nonconformingReport.orgId, orgId))
      .all(),
    ctx.db
      .select({ ref: correctiveAction.ref })
      .from(correctiveAction)
      .where(eq(correctiveAction.orgId, orgId))
      .all(),
  ]);
  const listed = new Set(rows.map((r) => ncrRefKey(r.ref)));
  const caByKey = new Map(cas.map((c) => [ncrRefKey(c.ref), c.ref]));
  const issues = [...plan.issues];
  let alreadyListed = 0;
  const kept = plan.rows.filter((row) => {
    if (row.ref && listed.has(ncrRefKey(row.ref))) {
      alreadyListed++;
      return false;
    }
    return true;
  });
  // Numbers for rows without one count on from the log's and the file's own NCR-nnnn numbers.
  const refs = [...rows.map((r) => r.ref), ...kept.map((r) => r.ref).filter(Boolean)];
  const planned: Planned[] = [];
  for (const row of kept) {
    let ref = row.ref;
    const refFrom: NcrImportChange["refFrom"] = ref ? "file" : "numbered";
    if (!ref) {
      ref = nextNcrRef(refs);
      refs.push(ref);
    }
    let correctiveActionRef = "";
    let dispositionNotes = row.fields.dispositionNotes;
    if (row.correctiveActionCell) {
      const linked = caByKey.get(ncrRefKey(row.correctiveActionCell));
      if (linked) correctiveActionRef = linked;
      else {
        dispositionNotes = [
          dispositionNotes,
          `Corrective action in the imported log: ${row.correctiveActionCell}`,
        ]
          .filter(Boolean)
          .join("\n")
          .slice(0, NCR_TEXT_MAX);
        issues.push({
          line: row.line,
          message: `${ref}: corrective action "${row.correctiveActionCell.slice(0, 40)}" is not in this workspace's corrective-action log, so it is kept in the NCR's notes, not linked.`,
        });
      }
    }
    const fields = { ...row.fields, dispositionNotes, correctiveActionRef };
    planned.push({
      row: { ...row, fields },
      line: row.line,
      ref,
      refFrom,
      foundOn: fields.foundOn,
      source: fields.source,
      sourceFrom: row.sourceFrom,
      part: [
        fields.partNumber
          ? `${fields.partNumber}${fields.partRev ? ` rev ${fields.partRev}` : ""}`
          : "",
        fields.jobRef ? `job ${fields.jobRef}` : "",
      ]
        .filter(Boolean)
        .join(" · "),
      quantity: fields.quantity,
      description: fields.description,
      disposition: fields.disposition,
      status: ncrStatus(fields),
      correctiveActionRef,
    });
  }
  if (rows.length + planned.length > MAX_NCRS_PER_ORG)
    issues.unshift({
      line: null,
      message: `The log holds at most ${MAX_NCRS_PER_ORG} NCRs: ${rows.length} are here and the file adds ${planned.length}. Import fewer rows.`,
    });
  const preview: NcrImportPreview = {
    columns: plan.columns,
    dates: plan.dates,
    changes: planned.map(({ row: _row, ...c }) => c),
    alreadyListed,
    issues,
    existing: rows.length,
    max: MAX_NCRS_PER_ORG,
    applied: false,
  };
  return { preview, planned };
}

export async function previewNcrImport(
  ctx: AppContext,
  orgId: string,
  csv: string,
  dateOrder?: DateOrder,
): Promise<NcrImportPreview> {
  return (await match(ctx, orgId, csv, dateOrder)).preview;
}

export async function applyNcrImport(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  csv: string,
  dateOrder?: DateOrder,
): Promise<NcrImportPreview> {
  await assertQualityPlan(ctx, orgId);
  const { preview, planned } = await match(ctx, orgId, csv, dateOrder);
  if (!planned.length) return preview;
  if (preview.existing + planned.length > MAX_NCRS_PER_ORG)
    throw conflict(`The log holds at most ${MAX_NCRS_PER_ORG} NCRs.`);
  const values: (typeof nonconformingReport.$inferInsert)[] = planned.map((p) => ({
    id: newId("ncr"),
    orgId,
    ref: p.ref,
    ...p.row.fields,
    createdBy: actorUserId,
  }));
  // About 25 bound values an NCR; D1 allows 100 per statement.
  const statements = [];
  for (let i = 0; i < values.length; i += 3)
    statements.push(ctx.db.insert(nonconformingReport).values(values.slice(i, i + 3)));
  const [first, ...rest] = statements;
  if (first) {
    try {
      await ctx.db.batch([first, ...rest]);
    } catch (e) {
      // Someone logged an NCR with one of these numbers between the preview and now: nothing was written.
      if (/UNIQUE/i.test(String((e as Error)?.message ?? e)))
        throw conflict("An NCR number in the file was just used in the log. Preview again.");
      throw e;
    }
  }
  await audit(ctx, {
    orgId,
    actorUserId,
    action: "nonconforming_report.import",
    targetType: "nonconforming_report",
    targetId: `new:${values.length}`,
  });
  return { ...preview, applied: true };
}
