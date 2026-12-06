// The seller's California 540-ES figures on the estimated-tax page, saved per shop and tax year beside the
// federal ones (estimate-settings.ts), for the same owner and admins: whether they live in California all
// year, California AGI and itemized deductions when they differ, exemptions, last year's California tax and
// AGI, state withholding and the 540-ES payments sent. Dollars at the API, integer cents in D1. Every query
// filters by orgId.
import { and, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { caEstimateSettings } from "../../db/schema";

/** As the page and the API carry them: dollars, null where the page's box is empty. */
export interface CaEstimateSettings {
  resident: boolean;
  caAgi: number | null;
  itemized: number | null;
  dependents: number;
  extraPersonal: number;
  priorYearTax: number | null;
  priorYearAgi: number | null;
  withholding: number;
  /** 540-ES payments sent toward April, June, September and January. */
  paid: [number, number, number, number];
  updatedAt?: string;
}

const toCents = (d: number) => Math.round(d * 100);
const toDollars = (c: number) => c / 100;
const opt = <T, U>(v: T | null, f: (x: T) => U): U | null => (v == null ? null : f(v));

export async function getCaEstimateSettings(
  ctx: AppContext,
  orgId: string,
  year: number,
): Promise<CaEstimateSettings | null> {
  const [row] = await ctx.db
    .select()
    .from(caEstimateSettings)
    .where(and(eq(caEstimateSettings.orgId, orgId), eq(caEstimateSettings.year, year)));
  if (!row) return null;
  return {
    resident: row.resident,
    caAgi: opt(row.caAgiCents, toDollars),
    itemized: opt(row.itemizedCents, toDollars),
    dependents: row.dependents,
    extraPersonal: row.extraPersonal,
    priorYearTax: opt(row.priorYearTaxCents, toDollars),
    priorYearAgi: opt(row.priorYearAgiCents, toDollars),
    withholding: toDollars(row.withholdingCents),
    paid: [
      toDollars(row.paidQ1Cents),
      toDollars(row.paidQ2Cents),
      toDollars(row.paidQ3Cents),
      toDollars(row.paidQ4Cents),
    ],
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function putCaEstimateSettings(
  ctx: AppContext,
  orgId: string,
  year: number,
  s: CaEstimateSettings,
): Promise<void> {
  const values = {
    resident: s.resident,
    caAgiCents: opt(s.caAgi, toCents),
    itemizedCents: opt(s.itemized, toCents),
    dependents: s.dependents,
    extraPersonal: s.extraPersonal,
    priorYearTaxCents: opt(s.priorYearTax, toCents),
    priorYearAgiCents: opt(s.priorYearAgi, toCents),
    withholdingCents: toCents(s.withholding),
    paidQ1Cents: toCents(s.paid[0]),
    paidQ2Cents: toCents(s.paid[1]),
    paidQ3Cents: toCents(s.paid[2]),
    paidQ4Cents: toCents(s.paid[3]),
  };
  await ctx.db
    .insert(caEstimateSettings)
    .values({ orgId, year, ...values })
    .onConflictDoUpdate({
      target: [caEstimateSettings.orgId, caEstimateSettings.year],
      set: { ...values, updatedAt: new Date() },
    });
}

/** Removes the year's California figures; false when there were none. */
export async function deleteCaEstimateSettings(ctx: AppContext, orgId: string, year: number) {
  const res = await ctx.db
    .delete(caEstimateSettings)
    .where(and(eq(caEstimateSettings.orgId, orgId), eq(caEstimateSettings.year, year)))
    .returning({ year: caEstimateSettings.year });
  return res.length > 0;
}
