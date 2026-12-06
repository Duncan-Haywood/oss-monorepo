// Suspect parts register import: a parsed register (src/shared/suspect-import.ts) checked against the
// org's register and written in one D1 batch with one audit entry. A report number already in the
// register is left as it is (a row changes by editing it, never by a spreadsheet), so importing the same
// file twice, or the register's own export, changes nothing. Every other row becomes a new item, up to
// MAX_SUSPECT_PER_ORG: the file's own number when it has one, else the next CF-nnn. Recording needs the
// quality plan, as the form does; the preview works on every plan.

import type { DateOrder } from "@shared/controls/poam-import";
import {
  planSuspectImport,
  type SuspectImportIssue,
  type SuspectImportPlan,
  type SuspectImportRow,
  suspectRefKey,
} from "@shared/suspect-import";
import {
  type HowFound,
  MAX_SUSPECT_PER_ORG,
  nextSuspectRef,
  reportBy,
  type SuspectCheck,
  type SuspectDisposition,
  suspectCheck,
} from "@shared/suspect-parts";
import { eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { suspectPart } from "../../db/schema";
import { conflict } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { audit } from "../audit";
import { assertQualityPlan } from "../billing";

export interface SuspectImportChange {
  line: number;
  /** The number it gets: the file's, or the next CF-nnn. */
  ref: string;
  refFrom: "file" | "numbered";
  awareOn: string;
  item: string;
  howFound: HowFound;
  howFoundFrom: SuspectImportRow["howFoundFrom"];
  disposition: SuspectDisposition | null;
  reportBy: string;
  /** The register's check on the day of the import: what it will say first. */
  check: SuspectCheck;
}

export interface SuspectImportPreview {
  columns: SuspectImportPlan["columns"];
  dates: SuspectImportPlan["dates"];
  changes: SuspectImportChange[];
  /** Rows whose report number is already in the register: left as they are. */
  alreadyListed: number;
  issues: SuspectImportIssue[];
  existing: number;
  max: number;
  applied: boolean;
}

type Planned = SuspectImportChange & { row: SuspectImportRow };

async function match(ctx: AppContext, orgId: string, csv: string, dateOrder?: DateOrder) {
  const today = ctx.now().toISOString().slice(0, 10);
  const plan = planSuspectImport(csv, today, dateOrder);
  const rows = await ctx.db
    .select({ ref: suspectPart.ref })
    .from(suspectPart)
    .where(eq(suspectPart.orgId, orgId))
    .all();
  const listed = new Set(rows.map((r) => suspectRefKey(r.ref)));
  const issues = [...plan.issues];
  let alreadyListed = 0;
  const kept = plan.rows.filter((row) => {
    if (row.ref && listed.has(suspectRefKey(row.ref))) {
      alreadyListed++;
      return false;
    }
    return true;
  });
  // Numbers for rows without one count on from the register's and the file's own CF-nnn numbers.
  const refs = [...rows.map((r) => r.ref), ...kept.map((r) => r.ref).filter(Boolean)];
  const planned: Planned[] = kept.map((row) => {
    let ref = row.ref;
    const refFrom: SuspectImportChange["refFrom"] = ref ? "file" : "numbered";
    if (!ref) {
      ref = nextSuspectRef(refs);
      refs.push(ref);
    }
    const f = row.fields;
    return {
      row,
      line: row.line,
      ref,
      refFrom,
      awareOn: f.awareOn,
      item: f.item,
      howFound: f.howFound,
      howFoundFrom: row.howFoundFrom,
      disposition: f.disposition,
      reportBy: reportBy(f.awareOn),
      check: suspectCheck(f, today),
    };
  });
  if (rows.length + planned.length > MAX_SUSPECT_PER_ORG)
    issues.unshift({
      line: null,
      message: `The register holds at most ${MAX_SUSPECT_PER_ORG} items: ${rows.length} are here and the file adds ${planned.length}. Import fewer rows.`,
    });
  const preview: SuspectImportPreview = {
    columns: plan.columns,
    dates: plan.dates,
    changes: planned.map(({ row: _row, ...c }) => c),
    alreadyListed,
    issues,
    existing: rows.length,
    max: MAX_SUSPECT_PER_ORG,
    applied: false,
  };
  return { preview, planned };
}

export async function previewSuspectImport(
  ctx: AppContext,
  orgId: string,
  csv: string,
  dateOrder?: DateOrder,
): Promise<SuspectImportPreview> {
  return (await match(ctx, orgId, csv, dateOrder)).preview;
}

export async function applySuspectImport(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  csv: string,
  dateOrder?: DateOrder,
): Promise<SuspectImportPreview> {
  await assertQualityPlan(ctx, orgId);
  const { preview, planned } = await match(ctx, orgId, csv, dateOrder);
  if (!planned.length) return preview;
  if (preview.existing + planned.length > MAX_SUSPECT_PER_ORG)
    throw conflict(`The register holds at most ${MAX_SUSPECT_PER_ORG} items.`);
  const values: (typeof suspectPart.$inferInsert)[] = planned.map((p) => ({
    id: newId("cfp"),
    orgId,
    ref: p.ref,
    ...p.row.fields,
    createdBy: actorUserId,
  }));
  // About 25 bound values an item; D1 allows 100 per statement.
  const statements = [];
  for (let i = 0; i < values.length; i += 3)
    statements.push(ctx.db.insert(suspectPart).values(values.slice(i, i + 3)));
  const [first, ...rest] = statements;
  if (first) {
    try {
      await ctx.db.batch([first, ...rest]);
    } catch (e) {
      // Someone recorded an item with one of these numbers between the preview and now: nothing written.
      if (/UNIQUE/i.test(String((e as Error)?.message ?? e)))
        throw conflict("A report number in the file was just used in the register. Preview again.");
      throw e;
    }
  }
  await audit(ctx, {
    orgId,
    actorUserId,
    action: "suspect_part.import",
    targetType: "suspect_part",
    targetId: `new:${values.length}`,
  });
  return { ...preview, applied: true };
}
