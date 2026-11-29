// Create the signed-in user's sample shop (src/shared/sample-shop.ts): a separate shop, never the
// seller's own books, so made-up figures can never reach a real Schedule C. Its files go through the
// real importers (the sourcing sheet first, so the eBay sales link to their items by SKU), and the
// shop's plan is the ordinary Free plan: the sample is one platform and a handful of orders a month,
// so it fits, and no limit is lifted for it (lifting one would let real data ride on the sample flag).
import {
  isSampleMetadata,
  SAMPLE_METADATA,
  SAMPLE_SHOP_NAME,
  sampleShop,
} from "@shared/sample-shop";
import { eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { expense, member, mileageTrip, organization } from "../../db/schema";
import { newId } from "../../lib/ids";
import { importInventorySheet } from "../importers/inventory-store";
import { importReport } from "../importers/store";

export interface SampleShopResult {
  orgId: string;
  /** False when the user already had a sample shop (it is returned, not made again). */
  created: boolean;
  year: number;
}

/** The sample shop this user is a member of, if any. */
export async function findSampleShop(ctx: AppContext, userId: string): Promise<string | null> {
  const rows = await ctx.db
    .select({ id: organization.id, metadata: organization.metadata })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(eq(member.userId, userId));
  return rows.find((r) => isSampleMetadata(r.metadata))?.id ?? null;
}

export async function createSampleShop(ctx: AppContext, userId: string): Promise<SampleShopResult> {
  const s = sampleShop(ctx.now());
  const existing = await findSampleShop(ctx, userId);
  if (existing) return { orgId: existing, created: false, year: s.year };

  const orgId = newId("org");
  await ctx.db.batch([
    ctx.db
      .insert(organization)
      .values({ id: orgId, name: SAMPLE_SHOP_NAME, slug: orgId, metadata: SAMPLE_METADATA }),
    ctx.db
      .insert(member)
      .values({ id: newId("mem"), organizationId: orgId, userId, role: "owner" }),
  ]);
  try {
    await importInventorySheet(ctx, orgId, s.sourcingSheet, false);
    await importReport(
      ctx,
      orgId,
      userId,
      "ebay_transaction_report",
      "sample-ebay-transaction-report.csv",
      s.ebayReport,
    );
    await ctx.db.insert(expense).values(
      s.expenses.map((e) => ({
        id: newId("exp"),
        orgId,
        date: e.date,
        category: e.category,
        amountCents: e.amountCents,
        vendor: e.vendor,
        memo: e.memo,
      })),
    );
    await ctx.db
      .insert(mileageTrip)
      .values(s.trips.map((t) => ({ id: newId("mil"), orgId, ...t })));
  } catch (e) {
    // Half a sample is worse than none: the shop and every row in it go (ON DELETE CASCADE).
    await ctx.db.delete(organization).where(eq(organization.id, orgId));
    throw e;
  }
  return { orgId, created: true, year: s.year };
}
