// The getting-started checklist (src/shared/getting-started.ts holds the rules): counts and a few
// single rows per shop, every query filtered by the tenant's org and bounded (no per-id IN lists, so
// D1's 100-parameter cap never applies). Read-only, computed on each request.
import type { QuoteStatus } from "@shared/enums";
import { type GettingStartedQuote, gettingStarted } from "@shared/getting-started";
import { and, asc, count, desc, eq, inArray, isNull, or, type SQL } from "drizzle-orm";
import type { AppContext } from "../context";
import { finishingOps, machines, materials, qboConnections, quotes, rfqs } from "../db/schema";
import { usage } from "./billing";

const OUT_OF_SHOP: QuoteStatus[] = ["sent", "won", "lost", "expired", "superseded"];

const rfqTitle = (r: { subject: string | null; customerCompany: string | null }) =>
  r.subject?.trim() || r.customerCompany?.trim() || "An RFQ";

export async function shopGettingStarted(ctx: AppContext, orgId: string) {
  const db = ctx.db;

  const realRfq = and(eq(rfqs.orgId, orgId), eq(rfqs.isSample, false));
  const firstRfq = (where: SQL | undefined, newest = false) =>
    db
      .select({ id: rfqs.id, subject: rfqs.subject, customerCompany: rfqs.customerCompany })
      .from(rfqs)
      .where(where)
      .orderBy(newest ? desc(rfqs.createdAt) : asc(rfqs.createdAt), asc(rfqs.id))
      .limit(1)
      .get();

  // A real quote: made by hand (no RFQ) or from an RFQ that is not the sample.
  const firstQuote = (status?: QuoteStatus[]) =>
    db
      .select({
        id: quotes.id,
        quoteNumber: quotes.quoteNumber,
        revNumber: quotes.revNumber,
        status: quotes.status,
      })
      .from(quotes)
      .leftJoin(rfqs, and(eq(rfqs.id, quotes.rfqId), eq(rfqs.orgId, orgId)))
      .where(
        and(
          eq(quotes.orgId, orgId),
          or(isNull(rfqs.id), eq(rfqs.isSample, false)),
          status ? inArray(quotes.status, status) : undefined,
        ),
      )
      .orderBy(asc(quotes.createdAt), asc(quotes.id))
      .limit(1)
      .get();

  const [
    machineCount,
    materialCount,
    finishingCount,
    sample,
    rfq,
    unquoted,
    quote,
    draft,
    sent,
    awaiting,
    decided,
    used,
    qbo,
  ] = await Promise.all([
    db
      .select({ n: count() })
      .from(machines)
      // Rows still on a sample rate (shared/sample-rate-card.ts) are not the shop's card yet.
      .where(
        and(eq(machines.orgId, orgId), eq(machines.active, true), eq(machines.isSample, false)),
      )
      .get(),
    db
      .select({ n: count() })
      .from(materials)
      // Rows still on a sample rate (shared/sample-rate-card.ts) are not the shop's card yet.
      .where(
        and(eq(materials.orgId, orgId), eq(materials.active, true), eq(materials.isSample, false)),
      )
      .get(),
    db
      .select({ n: count() })
      .from(finishingOps)
      // Rows still on a sample rate (shared/sample-rate-card.ts) are not the shop's card yet.
      .where(
        and(
          eq(finishingOps.orgId, orgId),
          eq(finishingOps.active, true),
          eq(finishingOps.isSample, false),
        ),
      )
      .get(),
    db
      .select({ id: rfqs.id })
      .from(rfqs)
      .where(and(eq(rfqs.orgId, orgId), eq(rfqs.isSample, true)))
      .limit(1)
      .get(),
    firstRfq(realRfq),
    firstRfq(and(realRfq, inArray(rfqs.status, ["new", "extracted"])), true),
    firstQuote(),
    firstQuote(["draft"]),
    firstQuote(OUT_OF_SHOP),
    firstQuote(["sent"]),
    firstQuote(["won", "lost"]),
    usage(ctx, orgId),
    db
      .select({ orgId: qboConnections.orgId })
      .from(qboConnections)
      .where(eq(qboConnections.orgId, orgId))
      .get(),
  ]);

  const q = (row: GettingStartedQuote | undefined) => row ?? null;
  return gettingStarted({
    machineCount: machineCount?.n ?? 0,
    materialCount: materialCount?.n ?? 0,
    finishingCount: finishingCount?.n ?? 0,
    hasSample: Boolean(sample),
    firstRfq: rfq ? { id: rfq.id, title: rfqTitle(rfq) } : null,
    unquotedRfq: unquoted ? { id: unquoted.id, title: rfqTitle(unquoted) } : null,
    firstQuote: q(quote),
    draftQuote: q(draft),
    firstSent: q(sent),
    awaiting: q(awaiting),
    firstDecided: q(decided),
    memberCount: used.members,
    pendingInvitationCount: used.pendingInvitations,
    quickbooks: qbo ? "connected" : ctx.qbo ? "available" : "unavailable",
  });
}
