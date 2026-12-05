// The work order number on a won quote (shared/work-order.ts says what it is). Assigned when the
// shop records the win or the customer accepts online; kept when the quote already has one, so a
// number printed on a traveler stays with its job. A typed number taken by another job is refused
// with that job's quote named; two wins at once that pick the same next number meet the unique
// index, and the loser takes the one after. The shop's series (prefix and number to count from,
// shop settings) decides which numbers count and where the count starts.

import { quoteLabel } from "@shared/quote-label";
import { MAX_COUNTED_DIGITS, nextWorkOrder, type WorkOrderSeries } from "@shared/work-order";
import { and, eq, isNull, ne, sql } from "drizzle-orm";
import type { AppContext } from "../../context";
import { quotes, shopSettings } from "../../db/schema";
import { conflict, notFound } from "../../lib/errors";

const ATTEMPTS = 5;

/** The shop's work order series; the default when it has set none. */
export async function workOrderSeries(ctx: AppContext, orgId: string): Promise<WorkOrderSeries> {
  const row = await ctx.db
    .select({ prefix: shopSettings.workOrderPrefix, start: shopSettings.workOrderStart })
    .from(shopSettings)
    .where(eq(shopSettings.orgId, orgId))
    .get();
  return { prefix: row?.prefix ?? null, start: row?.start ?? null };
}

/**
 * The digits after `prefix` on the shop's highest work order that is the prefix and only digits
 * after it (as written, leading zeros kept), or null. The prefix compares case for case.
 */
async function highestInSeries(
  ctx: AppContext,
  orgId: string,
  prefix: string,
): Promise<string | null> {
  const from = prefix.length + 1;
  const digits = sql`substr(${quotes.workOrderNumber}, ${from})`;
  const row = await ctx.db
    .select({ digits: sql<string>`${digits}` })
    .from(quotes)
    .where(
      and(
        eq(quotes.orgId, orgId),
        sql`substr(${quotes.workOrderNumber}, 1, ${prefix.length}) = ${prefix}`,
        sql`${digits} <> '' and ${digits} not glob '*[^0-9]*'`,
        sql`length(${digits}) <= ${MAX_COUNTED_DIGITS}`,
      ),
    )
    .orderBy(sql`cast(${digits} as integer) desc`, sql`length(${digits}) desc`)
    .limit(1)
    .get();
  return row?.digits ?? null;
}

/**
 * The number the shop's next won job would get under `series` (the saved series, or one typed on
 * the rate card and not saved yet), without giving it to anything. The rate card shows it beside
 * the series fields; a win between the preview and the save can still move it on by one.
 */
export async function previewWorkOrder(
  ctx: AppContext,
  orgId: string,
  series: WorkOrderSeries,
): Promise<string> {
  return nextWorkOrder(await highestInSeries(ctx, orgId, series.prefix ?? ""), series);
}

async function holder(ctx: AppContext, orgId: string, quoteId: string, wo: string) {
  return ctx.db
    .select({ quoteNumber: quotes.quoteNumber, revNumber: quotes.revNumber })
    .from(quotes)
    .where(and(eq(quotes.orgId, orgId), eq(quotes.workOrderNumber, wo), ne(quotes.id, quoteId)))
    .get();
}

/**
 * Give quote `quoteId` its work order number: `typed` (already normalized and checked by
 * `workOrderInput`) replaces the quote's own; null keeps the quote's, or gives it the next one.
 * Returns the number the quote has.
 */
export async function assignWorkOrder(
  ctx: AppContext,
  orgId: string,
  quoteId: string,
  typed: string | null,
): Promise<string> {
  if (typed !== null) {
    const taken = await holder(ctx, orgId, quoteId, typed);
    if (taken) {
      throw conflict(
        `Work order ${typed} is already on ${quoteLabel(taken.quoteNumber, taken.revNumber)}`,
      );
    }
    try {
      await ctx.db
        .update(quotes)
        .set({ workOrderNumber: typed })
        .where(and(eq(quotes.id, quoteId), eq(quotes.orgId, orgId)));
    } catch (e) {
      if (await holder(ctx, orgId, quoteId, typed)) {
        throw conflict(`Work order ${typed} was just given to another job; type another`);
      }
      throw e;
    }
    return typed;
  }
  for (let attempt = 1; ; attempt++) {
    const own = await ctx.db
      .select({ wo: quotes.workOrderNumber })
      .from(quotes)
      .where(and(eq(quotes.id, quoteId), eq(quotes.orgId, orgId)))
      .get();
    if (!own) throw notFound("Quote");
    if (own.wo) return own.wo;
    const series = await workOrderSeries(ctx, orgId);
    const next = nextWorkOrder(await highestInSeries(ctx, orgId, series.prefix ?? ""), series);
    try {
      await ctx.db
        .update(quotes)
        .set({ workOrderNumber: next })
        .where(
          and(eq(quotes.id, quoteId), eq(quotes.orgId, orgId), isNull(quotes.workOrderNumber)),
        );
    } catch (e) {
      // Another win took `next` between the read and the write: read again.
      if (attempt >= ATTEMPTS) throw e;
    }
    // Loop once more to read what the quote now has (ours, or a number set meanwhile).
  }
}
