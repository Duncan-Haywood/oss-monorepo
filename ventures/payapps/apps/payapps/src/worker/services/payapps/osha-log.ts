// The company's OSHA 300 Log and 300A summary (src/shared/osha-log.ts has the rules, each quoted from
// 29 CFR part 1904). Cases are typed by an editor; PayApps never decides whether an injury is
// recordable. The log prints "Privacy case" for a privacy concern case; the name stays in the row, as
// the separate confidential list § 1904.29(b)(6) requires, and is read only by editors. Every plan:
// any contractor with more than ten employees keeps the log. Every query filters by org.
import type { OshaCaseDto, OshaLogDto, OshaYearDto } from "@shared/api/types";
import { joinAddress } from "@shared/osha-ita";
import {
  caseProblems,
  coverage,
  logName,
  OSHA_CASE_TYPE_LABELS,
  type OshaCaseInput,
  type OshaCaseType,
  type OshaOutcome,
  type OshaPrivacyReason,
  summarise,
  yearDates,
  yearOf,
} from "@shared/osha-log";
import { and, eq, gte, lt } from "drizzle-orm";
import type { AppContext } from "../../context";
import { organization, oshaCases, oshaYears, projects } from "../../db/schema";
import { badRequest, notFound } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { csvCell } from "../export/csv";
import { isoDay } from "./cash";

/** Far more than a small contractor records in a year; a guard against a runaway client. */
export const MAX_OSHA_CASES_PER_YEAR = 500;

type CaseRow = typeof oshaCases.$inferSelect;
type YearRow = typeof oshaYears.$inferSelect;

export interface OshaCaseFields {
  projectId?: string | null;
  caseNumber?: string | null;
  employeeName: string;
  jobTitle?: string | null;
  occurredOn: string;
  location?: string | null;
  description: string;
  outcome: OshaOutcome;
  daysAway?: number;
  daysRestricted?: number;
  caseType: OshaCaseType;
  privacyReason?: OshaPrivacyReason | null;
}

const blank = (v: string | null | undefined) => (v ? v : null);

function caseDto(r: CaseRow, projectName: string | null): OshaCaseDto {
  return {
    id: r.id,
    projectId: r.projectId,
    projectName,
    caseNumber: r.caseNumber,
    employeeName: r.employeeName,
    logName: logName(r),
    jobTitle: r.jobTitle,
    occurredOn: r.occurredOn,
    location: r.location,
    description: r.description,
    outcome: r.outcome,
    daysAway: r.daysAway,
    daysRestricted: r.daysRestricted,
    caseType: r.caseType,
    privacyReason: r.privacyReason,
    updatedAt: r.updatedAt.toISOString(),
  };
}

function yearDto(year: number, r: YearRow | undefined): OshaYearDto {
  return {
    year,
    establishmentName: r?.establishmentName ?? null,
    establishmentAddress: r?.establishmentAddress ?? null,
    establishmentStreet: r?.establishmentStreet ?? null,
    establishmentCity: r?.establishmentCity ?? null,
    establishmentState: r?.establishmentState ?? null,
    establishmentZip: r?.establishmentZip ?? null,
    naics: r?.naics ?? null,
    peakEmployees: r?.peakEmployees ?? null,
    averageEmployees: r?.averageEmployees ?? null,
    hoursWorked: r?.hoursWorked ?? null,
    certifiedBy: r?.certifiedBy ?? null,
    certifiedTitle: r?.certifiedTitle ?? null,
    certifiedOn: r?.certifiedOn ?? null,
  };
}

/** Case numbers sort as numbers where they are numbers ("2" before "10"), else as text. */
function byCaseNumber(a: CaseRow, b: CaseRow): number {
  const na = Number(a.caseNumber);
  const nb = Number(b.caseNumber);
  if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
  return a.caseNumber.localeCompare(b.caseNumber) || a.occurredOn.localeCompare(b.occurredOn);
}

async function yearCases(ctx: AppContext, orgId: string, year: number): Promise<CaseRow[]> {
  const rows = await ctx.db
    .select()
    .from(oshaCases)
    .where(
      and(
        eq(oshaCases.orgId, orgId),
        gte(oshaCases.occurredOn, `${year}-01-01`),
        lt(oshaCases.occurredOn, `${year + 1}-01-01`),
      ),
    );
  return rows.sort(byCaseNumber);
}

async function projectNames(ctx: AppContext, orgId: string): Promise<Map<string, string>> {
  const rows = await ctx.db
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .where(eq(projects.orgId, orgId));
  return new Map(rows.map((r) => [r.id, r.name]));
}

/** What the 300A still lacks before a company executive can certify it and post it. */
export function missingForSummary(s: OshaYearDto): string[] {
  const out: string[] = [];
  if (!s.establishmentName) out.push("the establishment's name");
  if (!s.establishmentAddress) out.push("the establishment's address");
  if (s.averageEmployees == null) out.push("the annual average number of employees");
  if (s.hoursWorked == null) out.push("the total hours worked by all employees");
  if (!s.certifiedBy || !s.certifiedTitle || !s.certifiedOn)
    out.push("the company executive's certification");
  return out;
}

export async function oshaLog(ctx: AppContext, orgId: string, year: number): Promise<OshaLogDto> {
  const [cases, names, yearRows, company, allDays] = await Promise.all([
    yearCases(ctx, orgId, year),
    projectNames(ctx, orgId),
    ctx.db.select().from(oshaYears).where(eq(oshaYears.orgId, orgId)),
    ctx.db
      .select({ name: organization.name, phone: organization.phone })
      .from(organization)
      .where(eq(organization.id, orgId))
      .get(),
    ctx.db.select({ d: oshaCases.occurredOn }).from(oshaCases).where(eq(oshaCases.orgId, orgId)),
  ]);
  if (!company) throw notFound("Organization");
  const byYear = new Map(yearRows.map((r) => [r.year, r]));
  const settings = yearDto(year, byYear.get(year));
  const years = new Set<number>([
    year,
    ...yearRows.map((r) => r.year),
    ...allDays.map((r) => yearOf(r.d)),
  ]);
  return {
    year,
    years: [...years].sort((a, b) => b - a),
    companyName: company.name,
    companyPhone: company.phone?.trim() || null,
    cases: cases.map((r) => caseDto(r, r.projectId ? (names.get(r.projectId) ?? null) : null)),
    summary: summarise(year, cases),
    settings,
    coverage: coverage({
      naics: settings.naics,
      peakEmployees: settings.peakEmployees,
      peakEmployeesYearBefore: byYear.get(year - 1)?.peakEmployees ?? null,
    }),
    dates: yearDates(year),
    missing: missingForSummary(settings),
    today: isoDay(ctx.now()),
  };
}

async function getCase(ctx: AppContext, orgId: string, id: string): Promise<CaseRow> {
  const row = await ctx.db
    .select()
    .from(oshaCases)
    .where(and(eq(oshaCases.id, id), eq(oshaCases.orgId, orgId)))
    .get();
  if (!row) throw notFound("OSHA case");
  return row;
}

async function checkProject(ctx: AppContext, orgId: string, projectId: string | null | undefined) {
  if (!projectId) return;
  const p = await ctx.db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.orgId, orgId)))
    .get();
  if (!p) throw notFound("Project");
}

function checkCase(c: OshaCaseInput) {
  const problems = caseProblems(c);
  const [first] = problems;
  if (first) throw badRequest(first.message, { problems });
}

/** The next free number in the case's year: one more than the highest number used. */
function nextCaseNumber(rows: CaseRow[]): string {
  const used = rows.map((r) => Number(r.caseNumber)).filter((n) => Number.isInteger(n) && n > 0);
  return String(used.length ? Math.max(...used) + 1 : 1);
}

function assertNumberFree(rows: CaseRow[], caseNumber: string, exceptId?: string) {
  if (rows.some((r) => r.caseNumber === caseNumber && r.id !== exceptId)) {
    throw badRequest(`Case ${caseNumber} is already on this year's log`);
  }
}

export async function createOshaCase(
  ctx: AppContext,
  orgId: string,
  userId: string,
  f: OshaCaseFields,
): Promise<OshaCaseDto> {
  await checkProject(ctx, orgId, f.projectId);
  const rows = await yearCases(ctx, orgId, yearOf(f.occurredOn));
  if (rows.length >= MAX_OSHA_CASES_PER_YEAR) {
    throw badRequest(`A year's log holds up to ${MAX_OSHA_CASES_PER_YEAR} cases`);
  }
  const caseNumber = blank(f.caseNumber) ?? nextCaseNumber(rows);
  assertNumberFree(rows, caseNumber);
  const values = {
    id: newId("osha"),
    orgId,
    projectId: f.projectId ?? null,
    caseNumber,
    employeeName: f.employeeName,
    jobTitle: blank(f.jobTitle),
    occurredOn: f.occurredOn,
    location: blank(f.location),
    description: f.description,
    outcome: f.outcome,
    daysAway: f.daysAway ?? 0,
    daysRestricted: f.daysRestricted ?? 0,
    caseType: f.caseType,
    privacyReason: f.privacyReason ?? null,
    createdBy: userId,
  };
  checkCase(values);
  await ctx.db.insert(oshaCases).values(values);
  const row = await getCase(ctx, orgId, values.id);
  const names = await projectNames(ctx, orgId);
  return caseDto(row, row.projectId ? (names.get(row.projectId) ?? null) : null);
}

export async function updateOshaCase(
  ctx: AppContext,
  orgId: string,
  id: string,
  patch: Partial<OshaCaseFields>,
): Promise<OshaCaseDto> {
  const row = await getCase(ctx, orgId, id);
  if (patch.projectId !== undefined) await checkProject(ctx, orgId, patch.projectId);
  const next: CaseRow = {
    ...row,
    ...(patch.projectId !== undefined ? { projectId: patch.projectId ?? null } : {}),
    ...(patch.employeeName !== undefined ? { employeeName: patch.employeeName } : {}),
    ...(patch.jobTitle !== undefined ? { jobTitle: blank(patch.jobTitle) } : {}),
    ...(patch.occurredOn !== undefined ? { occurredOn: patch.occurredOn } : {}),
    ...(patch.location !== undefined ? { location: blank(patch.location) } : {}),
    ...(patch.description !== undefined ? { description: patch.description } : {}),
    ...(patch.outcome !== undefined ? { outcome: patch.outcome } : {}),
    ...(patch.daysAway !== undefined ? { daysAway: patch.daysAway } : {}),
    ...(patch.daysRestricted !== undefined ? { daysRestricted: patch.daysRestricted } : {}),
    ...(patch.caseType !== undefined ? { caseType: patch.caseType } : {}),
    ...(patch.privacyReason !== undefined ? { privacyReason: patch.privacyReason ?? null } : {}),
  };
  if (patch.caseNumber !== undefined && blank(patch.caseNumber))
    next.caseNumber = patch.caseNumber as string;
  checkCase(next);
  if (next.caseNumber !== row.caseNumber || yearOf(next.occurredOn) !== yearOf(row.occurredOn)) {
    const rows = await yearCases(ctx, orgId, yearOf(next.occurredOn));
    if (yearOf(next.occurredOn) !== yearOf(row.occurredOn) && patch.caseNumber === undefined) {
      next.caseNumber = nextCaseNumber(rows);
    }
    assertNumberFree(rows, next.caseNumber, id);
  }
  const { id: _id, orgId: _org, createdAt: _c, createdBy: _b, updatedAt: _u, ...set } = next;
  await ctx.db
    .update(oshaCases)
    .set(set)
    .where(and(eq(oshaCases.id, id), eq(oshaCases.orgId, orgId)));
  const saved = await getCase(ctx, orgId, id);
  const names = await projectNames(ctx, orgId);
  return caseDto(saved, saved.projectId ? (names.get(saved.projectId) ?? null) : null);
}

export async function deleteOshaCase(ctx: AppContext, orgId: string, id: string): Promise<void> {
  await getCase(ctx, orgId, id);
  await ctx.db.delete(oshaCases).where(and(eq(oshaCases.id, id), eq(oshaCases.orgId, orgId)));
}

export type OshaYearFields = Omit<OshaYearDto, "year">;

export async function saveOshaYear(
  ctx: AppContext,
  orgId: string,
  year: number,
  f: Partial<OshaYearFields>,
): Promise<OshaYearDto> {
  const parts = {
    street: blank(f.establishmentStreet?.trim()),
    city: blank(f.establishmentCity?.trim()),
    state: blank(f.establishmentState?.trim().toUpperCase()),
    zip: blank(f.establishmentZip?.trim()),
  };
  // The 300A prints one address line: the parts joined when any is typed, else the line as typed.
  const anyPart = Object.values(parts).some(Boolean);
  const set = {
    establishmentName: blank(f.establishmentName),
    establishmentAddress: anyPart ? joinAddress(parts) : blank(f.establishmentAddress),
    establishmentStreet: parts.street,
    establishmentCity: parts.city,
    establishmentState: parts.state,
    establishmentZip: parts.zip,
    naics: blank(f.naics),
    peakEmployees: f.peakEmployees ?? null,
    averageEmployees: f.averageEmployees ?? null,
    hoursWorked: f.hoursWorked ?? null,
    certifiedBy: blank(f.certifiedBy),
    certifiedTitle: blank(f.certifiedTitle),
    certifiedOn: f.certifiedOn ?? null,
  };
  if (
    set.peakEmployees != null &&
    set.averageEmployees != null &&
    set.averageEmployees > set.peakEmployees
  ) {
    throw badRequest("The annual average cannot be more than the most employees at any one time");
  }
  if (set.certifiedOn && set.certifiedOn < `${year + 1}-01-01`) {
    throw badRequest(
      `The summary is certified at the end of the year: a date in ${year + 1} or later`,
    );
  }
  await ctx.db
    .insert(oshaYears)
    .values({ orgId, year, ...set })
    .onConflictDoUpdate({
      target: [oshaYears.orgId, oshaYears.year],
      set: { ...set, updatedAt: new Date() },
    });
  const row = await ctx.db
    .select()
    .from(oshaYears)
    .where(and(eq(oshaYears.orgId, orgId), eq(oshaYears.year, year)))
    .get();
  return yearDto(year, row);
}

export const OSHA_300_CSV_HEADER = [
  "Case no.",
  "Employee's name",
  "Job title",
  "Date of injury or onset of illness",
  "Where the event occurred",
  "Injury or illness, parts of the body affected, and what caused it",
  "Death",
  "Days away from work",
  "Job transfer or restriction",
  "Other recordable cases",
  "Away from work (days)",
  "On job transfer or restriction (days)",
  "Injury or illness type",
] as const;

/**
 * The year's log as a CSV with the 300's columns, privacy cases without the name. It is the log's
 * content, not OSHA's form: print or copy it onto the 300, or keep it as an equivalent form
 * (§ 1904.29(b)(4)).
 */
export async function oshaLogCsv(ctx: AppContext, orgId: string, year: number): Promise<string> {
  const rows = await yearCases(ctx, orgId, year);
  const mark = (on: boolean) => (on ? "X" : "");
  const lines = [OSHA_300_CSV_HEADER.map(csvCell).join(",")];
  for (const r of rows) {
    lines.push(
      [
        r.caseNumber,
        logName(r),
        r.jobTitle,
        r.occurredOn,
        r.location,
        r.description,
        mark(r.outcome === "death"),
        mark(r.outcome === "days_away"),
        mark(r.outcome === "job_transfer"),
        mark(r.outcome === "other_recordable"),
        r.daysAway,
        r.daysRestricted,
        OSHA_CASE_TYPE_LABELS[r.caseType],
      ]
        .map(csvCell)
        .join(","),
    );
  }
  return `${lines.join("\r\n")}\r\n`;
}
