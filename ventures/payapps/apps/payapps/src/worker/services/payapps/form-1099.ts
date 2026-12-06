// The year-end 1099-NEC worksheet (/api/orgs/:orgId/vendors/1099?year=YYYY): the company's costs
// incurred in that calendar year on every job, summed by vendor spelling and category, then grouped
// by company with the year's threshold (src/shared/form-1099.ts). Every member reads; no data is
// written. Every query filters by org.
import type { Form1099Dto } from "@shared/api/types";
import {
  type Form1099Sum,
  form1099DefaultYear,
  form1099Sheet,
  form1099Years,
} from "@shared/form-1099";
import { and, count, eq, gte, isNull, lte, min, sum } from "drizzle-orm";
import type { AppContext } from "../../context";
import { jobCostEntries } from "../../db/schema";
import { badRequest } from "../../lib/errors";
import { isoDay } from "./cash";
import { VENDOR_SPELLING_LIMIT } from "./vendors";

export async function form1099(
  ctx: AppContext,
  orgId: string,
  yearParam: string | undefined,
): Promise<Form1099Dto> {
  const today = isoDay(ctx.now());
  const [first] = await ctx.db
    .select({ first: min(jobCostEntries.incurredOn) })
    .from(jobCostEntries)
    .where(eq(jobCostEntries.orgId, orgId));
  const years = form1099Years(today, first?.first ?? null);
  let year = form1099DefaultYear(today);
  if (yearParam !== undefined && yearParam !== "") {
    year = /^\d{4}$/.test(yearParam) ? Number(yearParam) : Number.NaN;
    if (!years.includes(year)) {
      throw badRequest(`year must be between ${years[years.length - 1]} and ${years[0]}`);
    }
  } else if (!years.includes(year)) {
    // January of a company's first year: last year has no costs to show.
    year = years[0] ?? year;
  }
  const inYear = and(
    eq(jobCostEntries.orgId, orgId),
    gte(jobCostEntries.incurredOn, `${year}-01-01`),
    lte(jobCostEntries.incurredOn, `${year}-12-31`),
  );
  const [rows, unnamed] = await Promise.all([
    ctx.db
      .select({
        vendor: jobCostEntries.vendor,
        category: jobCostEntries.category,
        projectId: jobCostEntries.projectId,
        n: count(),
        cents: sum(jobCostEntries.amountCents),
      })
      .from(jobCostEntries)
      .where(inYear)
      .groupBy(jobCostEntries.vendor, jobCostEntries.category, jobCostEntries.projectId)
      .limit(VENDOR_SPELLING_LIMIT * 10),
    ctx.db
      .select({ cents: sum(jobCostEntries.amountCents) })
      .from(jobCostEntries)
      .where(
        and(inYear, eq(jobCostEntries.category, "subcontract"), isNull(jobCostEntries.vendor)),
      ),
  ]);
  const byVendor = new Map<string, Form1099Sum>();
  let unnamedCents = Number(unnamed[0]?.cents ?? 0);
  for (const r of rows) {
    const cents = Number(r.cents ?? 0);
    const vendor = r.vendor?.trim() ?? "";
    if (!vendor) {
      // A blank (not null) vendor is unnamed too.
      if (r.vendor != null && r.category === "subcontract") unnamedCents += cents;
      continue;
    }
    let s = byVendor.get(vendor);
    if (!s) {
      s = { vendor, subcontractCents: 0, otherCents: 0, costs: 0, projectIds: [] };
      byVendor.set(vendor, s);
    }
    if (r.category === "subcontract") s.subcontractCents += cents;
    else s.otherCents += cents;
    s.costs += r.n;
    if (!s.projectIds.includes(r.projectId)) s.projectIds.push(r.projectId);
  }
  return { ...form1099Sheet(year, [...byVendor.values()], unnamedCents), years, today };
}
