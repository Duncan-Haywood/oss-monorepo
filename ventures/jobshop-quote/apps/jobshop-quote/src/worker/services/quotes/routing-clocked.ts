// Clocked cycle times back into a saved routing (src/shared/routing-clocked.ts for the matching).
// The won job's card lists, for each line built from a saved routing, what the time clock would
// change in that routing; an estimator saves it, and the next part of the family starts from what
// the floor really ran. Everything is scoped by orgId: the routing and the quote must both be this
// shop's, and the line must record the routing (a line can only name routings it was built from).
import type { RoutingClockedInput } from "@shared/api";
import {
  type RoutingClockedDto,
  type RoutingClockedItem,
  routingClockedProposal,
  withRoutingClocked,
} from "@shared/routing-clocked";
import type { RoutingDto } from "@shared/routings";
import { and, eq, inArray } from "drizzle-orm";
import type { AppContext } from "../../context";
import { routings } from "../../db/schema";
import { badRequest, conflict } from "../../lib/errors";
import { updateRouting } from "../routings";
import { getQuote } from "./index";
import { clockedCycles } from "./op-time";

/**
 * GET /quotes/:id/job/routing-clocked: one item per (line, recorded routing that still exists), in
 * the quote's line order and the line's record order. Empty for a quote that is not won.
 */
export async function getRoutingClocked(
  ctx: AppContext,
  orgId: string,
  quoteId: string,
): Promise<RoutingClockedDto> {
  const q = await getQuote(ctx, orgId, quoteId);
  if (q.status !== "won") return { items: [] };
  const ids = [...new Set(q.lines.flatMap((l) => l.routingIds ?? []))];
  if (ids.length === 0) return { items: [] };
  const [rows, cycles] = await Promise.all([
    ctx.db
      .select()
      .from(routings)
      .where(and(eq(routings.orgId, orgId), inArray(routings.id, ids)))
      .all(),
    clockedCycles(ctx, orgId, quoteId),
  ]);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const items: RoutingClockedItem[] = [];
  for (const l of q.lines) {
    for (const id of new Set(l.routingIds ?? [])) {
      const r = byId.get(id);
      if (!r) continue; // deleted since the line was built
      const p = routingClockedProposal(r.operations, l.inputs.operations, cycles.get(l.id) ?? []);
      items.push({
        lineId: l.id,
        partNumber: l.partNumber,
        routingId: r.id,
        routingName: r.name,
        routingUpdatedAt: r.updatedAt.toISOString(),
        rows: p.rows,
        changes: p.changes,
      });
    }
  }
  return { items };
}

/**
 * POST /quotes/:id/job/routing-clocked: saves the job's clocked cycle times into one routing the line
 * was built from. 400 when the line is not on the quote or does not record that routing; 409 when the
 * quote is not won, nothing would change, or the routing was edited since the card loaded.
 */
export async function saveRoutingClocked(
  ctx: AppContext,
  orgId: string,
  quoteId: string,
  input: RoutingClockedInput,
): Promise<RoutingDto> {
  const q = await getQuote(ctx, orgId, quoteId);
  const line = q.lines.find((l) => l.id === input.lineId);
  if (!line) throw badRequest("That part is not on this quote");
  if (!(line.routingIds ?? []).includes(input.routingId))
    throw badRequest(`${line.partNumber} was not built from that routing`);
  if (q.status !== "won")
    throw conflict("Clocked times come from a won job: record the win and clock it first");
  const r = await ctx.db
    .select()
    .from(routings)
    .where(and(eq(routings.orgId, orgId), eq(routings.id, input.routingId)))
    .get();
  if (!r) throw badRequest("That routing has been deleted");
  const cycles = (await clockedCycles(ctx, orgId, quoteId)).get(line.id) ?? [];
  const p = routingClockedProposal(r.operations, line.inputs.operations, cycles);
  if (p.changes === 0)
    throw conflict(`No finished, clocked operation would change the routing "${r.name}"`);
  return updateRouting(ctx, orgId, r.id, {
    operations: withRoutingClocked(r.operations, p),
    ifUpdatedAt: input.ifUpdatedAt,
  });
}
