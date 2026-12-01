// The company's subs and suppliers (/api/orgs/:orgId/vendors): every spelling saved on its jobs'
// purchase orders and subcontracts, cost entries and sub certificates, grouped by company
// (src/shared/vendor-spellings.ts), and the merge that rewrites two spellings of one company as one.
// Lower-tier waivers keep the party name they were requested under: a waiver is a record of what was
// sent and signed, and the waiver list already matches parties on `vendorKey`.
import type { VendorDirectoryDto, VendorMergeResultDto } from "@shared/api/types";
import {
  planMerge,
  tidyName,
  type VendorSpellingUse,
  vendorGroups,
} from "@shared/vendor-spellings";
import { and, count, eq, inArray, max, sum } from "drizzle-orm";
import type { AppContext } from "../../context";
import { chunks } from "../../db/in-chunks";
import { jobCostCommitments, jobCostEntries, subCertificates } from "../../db/schema";
import { badRequest } from "../../lib/errors";
import { orgPlan } from "../billing";

/** Distinct spellings read per table (far above any small company's vendor list). */
export const VENDOR_SPELLING_LIMIT = 2000;

export async function vendorDirectory(ctx: AppContext, orgId: string): Promise<VendorDirectoryDto> {
  const [commitments, costs, certificates, { plan }] = await Promise.all([
    ctx.db
      .select({
        vendor: jobCostCommitments.vendor,
        n: count(),
        cents: sum(jobCostCommitments.amountCents),
        latest: max(jobCostCommitments.committedOn),
      })
      .from(jobCostCommitments)
      .where(eq(jobCostCommitments.orgId, orgId))
      .groupBy(jobCostCommitments.vendor)
      .limit(VENDOR_SPELLING_LIMIT),
    ctx.db
      .select({
        vendor: jobCostEntries.vendor,
        n: count(),
        latest: max(jobCostEntries.incurredOn),
      })
      .from(jobCostEntries)
      .where(eq(jobCostEntries.orgId, orgId))
      .groupBy(jobCostEntries.vendor)
      .limit(VENDOR_SPELLING_LIMIT),
    ctx.db
      .select({ vendor: subCertificates.vendor, n: count() })
      .from(subCertificates)
      .where(eq(subCertificates.orgId, orgId))
      .groupBy(subCertificates.vendor)
      .limit(VENDOR_SPELLING_LIMIT),
    orgPlan(ctx, orgId),
  ]);
  const blank = { commitments: 0, costs: 0, certificates: 0, committedCents: 0, latest: null };
  const rows: VendorSpellingUse[] = [
    ...commitments.map((r) => ({
      ...blank,
      name: r.vendor,
      commitments: r.n,
      committedCents: Number(r.cents ?? 0),
      latest: r.latest ?? null,
    })),
    ...costs
      .filter((r) => r.vendor != null)
      .map((r) => ({ ...blank, name: r.vendor ?? "", costs: r.n, latest: r.latest ?? null })),
    ...certificates.map((r) => ({ ...blank, name: r.vendor, certificates: r.n })),
  ];
  const groups = vendorGroups(rows);
  return {
    groups,
    duplicates: groups.filter((g) => g.spellings.length > 1).length,
    canEdit: plan.jobCosting,
  };
}

/**
 * The saved values (as stored, so a name saved with a double space is found too) whose tidy form is
 * one of `names`, across the three tables a merge rewrites.
 */
async function storedSpellings(
  ctx: AppContext,
  orgId: string,
  names: readonly string[],
): Promise<string[]> {
  const want = new Set(names);
  const raw = new Set<string>();
  for (const table of [jobCostCommitments, jobCostEntries, subCertificates] as const) {
    const rows = await ctx.db
      .selectDistinct({ vendor: table.vendor })
      .from(table)
      .where(eq(table.orgId, orgId))
      .limit(VENDOR_SPELLING_LIMIT);
    for (const r of rows) if (r.vendor != null && want.has(tidyName(r.vendor))) raw.add(r.vendor);
  }
  return [...raw];
}

/**
 * Rewrites every saved spelling in `from` as `into`, on the company's commitments, cost entries and
 * sub certificates, in one batch. Only names and `updatedAt` change: no amount, date or link moves.
 */
export async function mergeVendorSpellings(
  ctx: AppContext,
  orgId: string,
  input: { from: string[]; into: string; sameCompany?: boolean },
): Promise<VendorMergeResultDto> {
  const plan = planMerge(input.from, input.into, input.sameCompany === true);
  if ("error" in plan) throw badRequest(plan.error);
  const stored = await storedSpellings(ctx, orgId, plan.from);
  if (stored.length === 0) throw badRequest("None of those spellings is saved on your jobs");
  const now = ctx.now();
  const counts = { commitments: 0, costs: 0, certificates: 0 };
  // Count first (D1's batch does not report changed rows per statement through Drizzle).
  for (const slice of chunks(stored)) {
    const [c, e, s] = await Promise.all([
      ctx.db
        .select({ n: count() })
        .from(jobCostCommitments)
        .where(and(eq(jobCostCommitments.orgId, orgId), inArray(jobCostCommitments.vendor, slice)))
        .get(),
      ctx.db
        .select({ n: count() })
        .from(jobCostEntries)
        .where(and(eq(jobCostEntries.orgId, orgId), inArray(jobCostEntries.vendor, slice)))
        .get(),
      ctx.db
        .select({ n: count() })
        .from(subCertificates)
        .where(and(eq(subCertificates.orgId, orgId), inArray(subCertificates.vendor, slice)))
        .get(),
    ]);
    counts.commitments += c?.n ?? 0;
    counts.costs += e?.n ?? 0;
    counts.certificates += s?.n ?? 0;
  }
  const statements = chunks(stored).flatMap((slice) => [
    ctx.db
      .update(jobCostCommitments)
      .set({ vendor: plan.into, updatedAt: now })
      .where(and(eq(jobCostCommitments.orgId, orgId), inArray(jobCostCommitments.vendor, slice))),
    ctx.db
      .update(jobCostEntries)
      .set({ vendor: plan.into, updatedAt: now })
      .where(and(eq(jobCostEntries.orgId, orgId), inArray(jobCostEntries.vendor, slice))),
    ctx.db
      .update(subCertificates)
      .set({ vendor: plan.into, updatedAt: now })
      .where(and(eq(subCertificates.orgId, orgId), inArray(subCertificates.vendor, slice))),
  ]);
  const [first, ...rest] = statements;
  if (first) await ctx.db.batch([first, ...rest]);
  return { into: plan.into, merged: [...new Set(stored.map(tidyName))], ...counts };
}
