// The OSHA 301 Injury and Illness Incident Report for a case on the company's 300 Log
// (src/shared/osha-301.ts has the fields and the rules, quoted from OSHA's form and 29 CFR 1904).
// Fields 1, 10 and 11 are read from the case; the rest is what an editor typed. A save with an
// inconsistency (osha301Problems) is refused; blanks and possible PII in fields 14 to 17 are only
// reported. Every query filters by org; a case of another company is a 404.
import type { Osha301Dto } from "@shared/api/types";
import {
  blankOsha301,
  OSHA_301_TEXT_FIELDS,
  type Osha301Fields,
  osha301Missing,
  osha301Problems,
  piiWarnings,
} from "@shared/osha-301";
import { and, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { oshaCases, oshaIncidentReports } from "../../db/schema";
import { badRequest, notFound } from "../../lib/errors";
import { orgName } from "./waivers";

type CaseRow = typeof oshaCases.$inferSelect;

async function getCase(ctx: AppContext, orgId: string, caseId: string): Promise<CaseRow> {
  const row = await ctx.db
    .select()
    .from(oshaCases)
    .where(and(eq(oshaCases.id, caseId), eq(oshaCases.orgId, orgId)))
    .get();
  if (!row) throw notFound("OSHA case");
  return row;
}

/** Stored JSON read back over a blank report, so a field added later reads as blank, not undefined. */
function readFields(stored: Partial<Osha301Fields> | null | undefined): Osha301Fields {
  return { ...blankOsha301(), ...(stored ?? {}) };
}

function dto(c: CaseRow, fields: Osha301Fields, saved: { updatedAt: Date } | null): Osha301Dto {
  return {
    caseId: c.id,
    caseNumber: c.caseNumber,
    employeeName: c.employeeName,
    occurredOn: c.occurredOn,
    outcome: c.outcome,
    privacyReason: c.privacyReason,
    logDescription: c.description,
    fields,
    saved: !!saved,
    updatedAt: saved ? saved.updatedAt.toISOString() : null,
    missing: osha301Missing(c, fields),
    warnings: piiWarnings(c, fields),
  };
}

async function loadReport(ctx: AppContext, orgId: string, caseId: string) {
  return ctx.db
    .select()
    .from(oshaIncidentReports)
    .where(and(eq(oshaIncidentReports.caseId, caseId), eq(oshaIncidentReports.orgId, orgId)))
    .get();
}

export async function getOsha301(
  ctx: AppContext,
  orgId: string,
  caseId: string,
): Promise<Osha301Dto> {
  const c = await getCase(ctx, orgId, caseId);
  const row = await loadReport(ctx, orgId, caseId);
  return dto(c, readFields(row?.fields), row ?? null);
}

/** Saves the whole report (a PUT): a field left out or blank is cleared. */
export async function saveOsha301(
  ctx: AppContext,
  orgId: string,
  caseId: string,
  input: Partial<Osha301Fields>,
): Promise<Osha301Dto> {
  const c = await getCase(ctx, orgId, caseId);
  const fields = readFields(input);
  for (const k of OSHA_301_TEXT_FIELDS) {
    const v = fields[k];
    fields[k] = v?.trim() ? v.trim() : null;
  }
  for (const k of [
    "dateOfBirth",
    "dateHired",
    "dateOfDeath",
    "completedOn",
    "timeBeganWork",
    "timeOfEvent",
  ] as const) {
    if (!fields[k]) fields[k] = null;
  }
  fields.sex = fields.sex ?? null;
  fields.timeCannotBeDetermined = !!fields.timeCannotBeDetermined;
  // Field 7's facility only means something when treatment was given away from the worksite.
  if (fields.treatedAwayFromWorksite !== true) {
    fields.facilityName = null;
    fields.facilityStreet = null;
    fields.facilityCity = null;
    fields.facilityState = null;
    fields.facilityZip = null;
  }
  const problems = osha301Problems(c, fields);
  const [first] = problems;
  if (first) throw badRequest(first.message, { problems });
  await ctx.db
    .insert(oshaIncidentReports)
    .values({ caseId, orgId, fields })
    .onConflictDoUpdate({
      target: oshaIncidentReports.caseId,
      set: { fields, updatedAt: new Date() },
    });
  const row = await loadReport(ctx, orgId, caseId);
  return dto(c, readFields(row?.fields), row ?? null);
}

/** The report and the company name, for the PDF. */
export async function osha301ForPdf(ctx: AppContext, orgId: string, caseId: string) {
  const [report, companyName] = await Promise.all([
    getOsha301(ctx, orgId, caseId),
    orgName(ctx, orgId),
  ]);
  return { report, companyName, today: ctx.now().toISOString().slice(0, 10) };
}
