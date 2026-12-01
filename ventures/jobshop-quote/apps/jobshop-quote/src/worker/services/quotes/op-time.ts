// Time clock per operation (src/shared/op-time.ts for the arithmetic). A machinist starts the clock
// on an operation from the traveler's QR code page and stops it when done; starting another stops
// the one running, so a user has one running clock in a shop at a time. The job card sets each
// operation's clocked time beside its quoted time, so the estimator sees which cycle times were
// optimistic. Everything is scoped by orgId; quantities follow the traveler (shop-load.ts's rule).
import type { OpTimeClockInput } from "@shared/api";
import { startsFor } from "@shared/costing";
import {
  type ClockedCycle,
  clockedCycle,
  MAX_OP_TIME_ENTRIES,
  type OpTimeEntry,
  opTimeSummary,
} from "@shared/op-time";
import { planQuantities } from "@shared/traveler";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import type { AppContext } from "../../context";
import { opTimeEntries, quoteResponses, user } from "../../db/schema";
import { badRequest, conflict, notFound } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { getQuote } from "./index";
import { getQuoteJob } from "./shop-load";

async function listEntries(ctx: AppContext, orgId: string, quoteId: string) {
  const rows = await ctx.db
    .select({
      id: opTimeEntries.id,
      lineId: opTimeEntries.lineId,
      op: opTimeEntries.op,
      userId: opTimeEntries.userId,
      userName: user.name,
      startedAt: opTimeEntries.startedAt,
      endedAt: opTimeEntries.endedAt,
    })
    .from(opTimeEntries)
    .leftJoin(user, eq(user.id, opTimeEntries.userId))
    .where(and(eq(opTimeEntries.orgId, orgId), eq(opTimeEntries.quoteId, quoteId)))
    .orderBy(desc(opTimeEntries.startedAt))
    .all();
  return rows.map(
    (r): OpTimeEntry => ({
      ...r,
      userName: r.userName ?? null,
      startedAt: r.startedAt.getTime(),
      endedAt: r.endedAt ? r.endedAt.getTime() : null,
    }),
  );
}

/** The caller's running clock anywhere in the shop, if any. */
async function runningFor(ctx: AppContext, orgId: string, userId: string) {
  return ctx.db
    .select({
      id: opTimeEntries.id,
      quoteId: opTimeEntries.quoteId,
      lineId: opTimeEntries.lineId,
      op: opTimeEntries.op,
      startedAt: opTimeEntries.startedAt,
    })
    .from(opTimeEntries)
    .where(
      and(
        eq(opTimeEntries.orgId, orgId),
        eq(opTimeEntries.userId, userId),
        isNull(opTimeEntries.endedAt),
      ),
    )
    .all();
}

/** The job's clocked stretches and each operation's clocked minutes beside its quoted minutes. */
async function jobSummary(ctx: AppContext, orgId: string, quoteId: string) {
  const [q, job] = await Promise.all([
    getQuote(ctx, orgId, quoteId),
    getQuoteJob(ctx, orgId, quoteId),
  ]);
  const accepted = await ctx.db
    .select({ choices: quoteResponses.choices })
    .from(quoteResponses)
    .where(
      and(
        eq(quoteResponses.orgId, orgId),
        eq(quoteResponses.quoteId, quoteId),
        eq(quoteResponses.decision, "accepted"),
      ),
    )
    .get();
  const { plan } = planQuantities(q.lines, job.quantities, accepted?.choices ?? null);
  const starts = new Map(
    plan.map((p) => [p.line.id, startsFor(p.quantity, p.line.inputs.falloutBps)]),
  );
  const entries = await listEntries(ctx, orgId, quoteId);
  const now = ctx.now().getTime();
  const summary = opTimeSummary(
    q.lines.map((l) => ({
      id: l.id,
      partNumber: l.partNumber,
      operations: l.inputs.operations,
      starts: starts.get(l.id) ?? null,
    })),
    entries,
    now,
  );
  return { q, job, starts, entries, now, summary };
}

/**
 * The cycle time each operation of each line of a won job actually ran at (shared/op-time.ts,
 * `clockedCycle`), by line id, in the operations' order. Empty for a quote that is not won: only
 * a won job is clocked. The part history and "Use clocked cycle times" read it.
 */
export async function clockedCycles(
  ctx: AppContext,
  orgId: string,
  quoteId: string,
): Promise<Map<string, ClockedCycle[]>> {
  const out = new Map<string, ClockedCycle[]>();
  const { q, job, starts, summary } = await jobSummary(ctx, orgId, quoteId);
  if (q.status !== "won") return out;
  for (const l of q.lines) {
    const done = Math.min(job.opsDone[l.id] ?? 0, l.inputs.operations.length);
    out.set(
      l.id,
      l.inputs.operations.map((o, i) =>
        clockedCycle(
          o,
          summary.rows.find((r) => r.lineId === l.id && r.op === i + 1),
          starts.get(l.id) ?? null,
          i < done,
        ),
      ),
    );
  }
  return out;
}

/**
 * GET /quotes/:id/job/op-time: every clocked stretch on the job (newest first), each operation's
 * clocked minutes beside its quoted minutes, and the caller's own running clock (on any job).
 */
export async function getOpTime(ctx: AppContext, orgId: string, userId: string, quoteId: string) {
  const { entries, now, summary } = await jobSummary(ctx, orgId, quoteId);
  const mine = (await runningFor(ctx, orgId, userId))[0];
  return {
    now,
    entries,
    summary,
    myRunning: mine
      ? { ...mine, startedAt: mine.startedAt.getTime(), thisJob: mine.quoteId === quoteId }
      : null,
  };
}

/**
 * POST /quotes/:id/job/op-time: start or stop the caller's clock on one operation. Start stops the
 * caller's running clock elsewhere (one at a time, as a punch clock); starting the operation already
 * running changes nothing. Stop needs the caller's clock running on that operation.
 */
export async function clockOpTime(
  ctx: AppContext,
  orgId: string,
  userId: string,
  quoteId: string,
  input: OpTimeClockInput,
) {
  const [q, job] = await Promise.all([
    getQuote(ctx, orgId, quoteId),
    getQuoteJob(ctx, orgId, quoteId),
  ]);
  const line = q.lines.find((l) => l.id === input.lineId);
  if (!line) throw badRequest("That part is not on this quote");
  const total = line.inputs.operations.length;
  if (input.op > total)
    throw badRequest(
      `${line.partNumber} has ${total} operation${total === 1 ? "" : "s"}: reprint the traveler`,
    );
  const now = ctx.now();
  const running = await runningFor(ctx, orgId, userId);
  const here = running.find(
    (r) => r.quoteId === quoteId && r.lineId === input.lineId && r.op === input.op,
  );

  if (input.action === "stop") {
    if (!here)
      throw conflict(`Your clock is not running on Op ${input.op * 10} of ${line.partNumber}`);
    await ctx.db
      .update(opTimeEntries)
      .set({ endedAt: now })
      .where(and(eq(opTimeEntries.orgId, orgId), eq(opTimeEntries.id, here.id)));
    return getOpTime(ctx, orgId, userId, quoteId);
  }

  if (q.status !== "won") throw conflict("The clock runs on a won quote: record the win first");
  if (job.shippedOn)
    throw conflict(`This job shipped ${job.shippedOn}: clear the shipped day to clock it`);
  if (here) return getOpTime(ctx, orgId, userId, quoteId);
  const counted = await ctx.db
    .select({ n: count() })
    .from(opTimeEntries)
    .where(and(eq(opTimeEntries.orgId, orgId), eq(opTimeEntries.quoteId, quoteId)))
    .get();
  if ((counted?.n ?? 0) >= MAX_OP_TIME_ENTRIES)
    throw badRequest(`A job keeps up to ${MAX_OP_TIME_ENTRIES} clocked stretches`);
  const stops = running.map((r) =>
    ctx.db
      .update(opTimeEntries)
      .set({ endedAt: now })
      .where(and(eq(opTimeEntries.orgId, orgId), eq(opTimeEntries.id, r.id))),
  );
  const insert = ctx.db.insert(opTimeEntries).values({
    id: newId("otm"),
    orgId,
    quoteId,
    lineId: input.lineId,
    op: input.op,
    userId,
    startedAt: now,
    endedAt: null,
  });
  await ctx.db.batch([insert, ...stops]);
  return getOpTime(ctx, orgId, userId, quoteId);
}

/**
 * DELETE /quotes/:id/job/op-time/:entryId: removes one stretch (a clock started by mistake, or left
 * running overnight). Estimators and up, any member's entry: the office corrects the floor's record.
 */
export async function deleteOpTimeEntry(
  ctx: AppContext,
  orgId: string,
  userId: string,
  quoteId: string,
  entryId: string,
) {
  await getQuote(ctx, orgId, quoteId);
  const row = await ctx.db
    .select({ id: opTimeEntries.id })
    .from(opTimeEntries)
    .where(
      and(
        eq(opTimeEntries.orgId, orgId),
        eq(opTimeEntries.quoteId, quoteId),
        eq(opTimeEntries.id, entryId),
      ),
    )
    .get();
  if (!row) throw notFound("Clocked time");
  await ctx.db
    .delete(opTimeEntries)
    .where(and(eq(opTimeEntries.orgId, orgId), eq(opTimeEntries.id, entryId)));
  return getOpTime(ctx, orgId, userId, quoteId);
}
