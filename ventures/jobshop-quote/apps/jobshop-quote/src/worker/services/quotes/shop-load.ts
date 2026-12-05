// Shop load and lead time (src/shared/shop-load.ts for the model). Open jobs are the shop's won
// quotes that are not marked shipped: those won in the last OPEN_WON_DAYS days, plus any older one
// the shop saved a due date for (so a win from last year nobody marked shipped does not book the
// machines forever). Quantities follow the traveler: the one saved for the job, else the break the
// customer accepted online, else the line's only break. Minutes clocked on an operation not yet
// marked done come off its quoted minutes (shared/shop-load.ts). Everything is scoped by orgId.
import type { AddClosedDaysInput, ClosedDayDto, JobOpsDoneInput, ShopJobInput } from "@shared/api";
import { startsFor } from "@shared/costing";
import { entryMinutes } from "@shared/op-time";
import { quoteLabel } from "@shared/quote-label";
import {
  type ClosedDays,
  firstWorkingDay,
  type LoadJob,
  type LoadMachine,
  leadTimes,
  leadTimeText,
  MAX_CLOSED_DAYS,
  MAX_EXTRA_DAYS,
  orderLeadTime,
  shiftHoursGone,
  shopLoad,
} from "@shared/shop-load";
import { shopDay, zonedMinutesOfDay } from "@shared/time-zone";
import { isValidOrderQuantity, planQuantities } from "@shared/traveler";
import { and, asc, eq, isNull } from "drizzle-orm";
import type { AppContext } from "../../context";
import {
  machineCapacity,
  machines,
  opTimeEntries,
  quoteJobs,
  quoteLines,
  quoteResponses,
  quotes,
  shopClosedDays,
} from "../../db/schema";
import { badRequest, conflict, notFound } from "../../lib/errors";
import { getSettings, updateSettings } from "../ratecard";
import { getQuote } from "./index";

/** A won quote with no saved job counts as open for this many days after the win. */
export const OPEN_WON_DAYS = 90;
const DAY_MS = 86_400_000;

async function loadMachines(ctx: AppContext, orgId: string): Promise<LoadMachine[]> {
  const rows = await ctx.db
    .select({
      id: machines.id,
      name: machines.name,
      active: machines.active,
      hoursPerDay: machineCapacity.hoursPerDay,
    })
    .from(machines)
    .leftJoin(
      machineCapacity,
      and(eq(machineCapacity.machineId, machines.id), eq(machineCapacity.orgId, orgId)),
    )
    .where(eq(machines.orgId, orgId))
    .orderBy(asc(machines.name))
    .all();
  return rows.map((r) => ({ ...r, hoursPerDay: r.hoursPerDay ?? null }));
}

/** The shop's closed days, oldest first. */
export async function listClosedDays(ctx: AppContext, orgId: string): Promise<ClosedDayDto[]> {
  return ctx.db
    .select({ day: shopClosedDays.day, name: shopClosedDays.name })
    .from(shopClosedDays)
    .where(eq(shopClosedDays.orgId, orgId))
    .orderBy(asc(shopClosedDays.day))
    .all();
}

const asSet = (days: ReadonlyArray<ClosedDayDto>): ClosedDays => new Set(days.map((d) => d.day));

/**
 * POST /shop-load/closed-days: adds days. A day already listed keeps its name (adding the federal
 * list twice changes nothing) and a day twice in one request is added once; refused as a whole
 * past the cap.
 */
export async function addClosedDays(ctx: AppContext, orgId: string, input: AddClosedDaysInput) {
  const existing = await listClosedDays(ctx, orgId);
  const taken = new Set(existing.map((d) => d.day));
  const fresh = new Map<string, string>();
  for (const d of input.days) if (!taken.has(d.day) && !fresh.has(d.day)) fresh.set(d.day, d.name);
  if (existing.length + fresh.size > MAX_CLOSED_DAYS)
    throw badRequest(`A shop lists up to ${MAX_CLOSED_DAYS} closed days: delete past ones first`);
  const rows = [...fresh].map(([day, name]) => ({ orgId, day, name }));
  // D1 binds at most 100 values per statement: 4 columns a row, so 20 rows a statement.
  const statements = [];
  for (let i = 0; i < rows.length; i += 20)
    statements.push(
      ctx.db
        .insert(shopClosedDays)
        .values(rows.slice(i, i + 20))
        // Two admins adding the same day at once: the second keeps the first's row.
        .onConflictDoNothing(),
    );
  const [head, ...tail] = statements;
  if (head) await ctx.db.batch([head, ...tail]);
  return { closedDays: await listClosedDays(ctx, orgId) };
}

/** DELETE /shop-load/closed-days/:day. */
export async function deleteClosedDay(ctx: AppContext, orgId: string, day: string) {
  const row = await ctx.db
    .select({ day: shopClosedDays.day })
    .from(shopClosedDays)
    .where(and(eq(shopClosedDays.orgId, orgId), eq(shopClosedDays.day, day)))
    .get();
  if (!row) throw notFound("Closed day");
  await ctx.db
    .delete(shopClosedDays)
    .where(and(eq(shopClosedDays.orgId, orgId), eq(shopClosedDays.day, day)));
  return { closedDays: await listClosedDays(ctx, orgId) };
}

/** Hours of today's shift already past on the shop's clock (0 with no shift start saved). */
function hoursGoneNow(
  ctx: AppContext,
  settings: { shiftStart: string | null; timeZone: string | null },
) {
  return shiftHoursGone(
    settings.shiftStart,
    zonedMinutesOfDay(ctx.now().getTime(), settings.timeZone),
  );
}

/** PUT /shop-load/shift-start: when the first shift starts ("07:00"); null counts today in full. */
export async function setShiftStart(ctx: AppContext, orgId: string, shiftStart: string | null) {
  const s = await updateSettings(ctx, orgId, { shiftStart });
  ctx.logger.info("shop_load.shift_start_changed", { orgId, set: s.shiftStart !== null });
  return { shiftStart: s.shiftStart };
}

/** The open jobs, ready for the scheduler. */
async function loadOpenJobs(ctx: AppContext, orgId: string, timeZone: string | null) {
  const won = await ctx.db
    .select({
      id: quotes.id,
      quoteNumber: quotes.quoteNumber,
      revNumber: quotes.revNumber,
      workOrderNumber: quotes.workOrderNumber,
      customer: quotes.customerCompany,
      decidedAt: quotes.decidedAt,
      updatedAt: quotes.updatedAt,
      dueOn: quoteJobs.dueOn,
      quantities: quoteJobs.quantities,
      shippedOn: quoteJobs.shippedOn,
      opsDone: quoteJobs.opsDone,
      hasJob: quoteJobs.quoteId,
    })
    .from(quotes)
    .leftJoin(quoteJobs, and(eq(quoteJobs.quoteId, quotes.id), eq(quoteJobs.orgId, orgId)))
    .where(and(eq(quotes.orgId, orgId), eq(quotes.status, "won")))
    .all();
  const cutoff = ctx.now().getTime() - OPEN_WON_DAYS * DAY_MS;
  const open = won.filter((q) => {
    if (q.shippedOn) return false;
    if (q.dueOn) return true;
    const at = (q.decidedAt ?? q.updatedAt).getTime();
    return at >= cutoff;
  });
  if (open.length === 0) return [];
  const openIds = new Set(open.map((q) => q.id));

  const lines = await ctx.db
    .select({
      id: quoteLines.id,
      quoteId: quoteLines.quoteId,
      partNumber: quoteLines.partNumber,
      inputs: quoteLines.inputs,
    })
    .from(quoteLines)
    .innerJoin(quotes, eq(quotes.id, quoteLines.quoteId))
    .where(and(eq(quoteLines.orgId, orgId), eq(quotes.orgId, orgId), eq(quotes.status, "won")))
    .orderBy(asc(quoteLines.position), asc(quoteLines.createdAt))
    .all();
  const responses = await ctx.db
    .select({
      quoteId: quoteResponses.quoteId,
      decision: quoteResponses.decision,
      choices: quoteResponses.choices,
    })
    .from(quoteResponses)
    .innerJoin(quotes, eq(quotes.id, quoteResponses.quoteId))
    .where(and(eq(quoteResponses.orgId, orgId), eq(quotes.orgId, orgId), eq(quotes.status, "won")))
    .all();

  // Clocked stretches on open jobs (shipped ones are left out in SQL, the age cut-off here), summed
  // per part and operation; a running clock counts up to now, as the job card shows it.
  const clocks = await ctx.db
    .select({
      quoteId: opTimeEntries.quoteId,
      lineId: opTimeEntries.lineId,
      op: opTimeEntries.op,
      startedAt: opTimeEntries.startedAt,
      endedAt: opTimeEntries.endedAt,
    })
    .from(opTimeEntries)
    .innerJoin(quotes, eq(quotes.id, opTimeEntries.quoteId))
    .leftJoin(quoteJobs, and(eq(quoteJobs.quoteId, quotes.id), eq(quoteJobs.orgId, orgId)))
    .where(
      and(
        eq(opTimeEntries.orgId, orgId),
        eq(quotes.orgId, orgId),
        eq(quotes.status, "won"),
        isNull(quoteJobs.shippedOn),
      ),
    )
    .all();
  const nowMs = ctx.now().getTime();
  const clockedBy = new Map<string, Record<number, number>>();
  // Operations with a clock running now, per part: the one in the machine goes on it first.
  const runningBy = new Map<string, Set<number>>();
  for (const c of clocks) {
    if (!openIds.has(c.quoteId)) continue;
    if (!c.endedAt) {
      const set = runningBy.get(c.lineId) ?? new Set<number>();
      set.add(c.op);
      runningBy.set(c.lineId, set);
    }
    const ops = clockedBy.get(c.lineId) ?? {};
    const minutes = entryMinutes(
      { startedAt: c.startedAt.getTime(), endedAt: c.endedAt ? c.endedAt.getTime() : null },
      nowMs,
    );
    ops[c.op] = (ops[c.op] ?? 0) + minutes;
    clockedBy.set(c.lineId, ops);
  }

  const linesBy = new Map<string, typeof lines>();
  for (const l of lines) {
    if (!openIds.has(l.quoteId)) continue;
    const list = linesBy.get(l.quoteId) ?? [];
    list.push(l);
    linesBy.set(l.quoteId, list);
  }
  const acceptedBy = new Map(
    responses.filter((r) => r.decision === "accepted").map((r) => [r.quoteId, r.choices]),
  );

  return open.map((q): LoadJob => {
    const qLines = linesBy.get(q.id) ?? [];
    const { plan, missing } = planQuantities(
      qLines,
      q.quantities ?? {},
      acceptedBy.get(q.id) ?? null,
    );
    const problems = missing.map((p) => `${p}: save the quantity ordered`);
    if (qLines.length === 0) problems.push("No parts on this quote");
    return {
      id: q.id,
      // The floor knows a job by its work order number; the quote stays beside it.
      label: q.workOrderNumber
        ? `WO ${q.workOrderNumber} · ${quoteLabel(q.quoteNumber, q.revNumber)}`
        : quoteLabel(q.quoteNumber, q.revNumber),
      customer: q.customer,
      dueOn: q.dueOn ?? null,
      wonOn: shopDay(q.decidedAt ?? q.updatedAt, timeZone),
      lines: plan.map((p) => ({
        partNumber: p.line.partNumber,
        starts: startsFor(p.quantity, p.line.inputs.falloutBps),
        operations: p.line.inputs.operations,
        doneOps: q.opsDone?.[p.line.id] ?? 0,
        clockedMinutes: clockedBy.get(p.line.id) ?? {},
        runningOps: [...(runningBy.get(p.line.id) ?? [])],
      })),
      problems,
    };
  });
}

/** GET /shop-load: the open jobs on the machines and each machine's booked days. */
export async function getShopLoad(ctx: AppContext, orgId: string) {
  const settings = await getSettings(ctx, orgId);
  const [ms, jobs, closedDays] = await Promise.all([
    loadMachines(ctx, orgId),
    loadOpenJobs(ctx, orgId, settings.timeZone),
    listClosedDays(ctx, orgId),
  ]);
  const today = shopDay(ctx.now(), settings.timeZone);
  return {
    today,
    openWonDays: OPEN_WON_DAYS,
    closedDays,
    maxClosedDays: MAX_CLOSED_DAYS,
    shiftStart: settings.shiftStart,
    ...shopLoad(jobs, ms, today, asSet(closedDays), hoursGoneNow(ctx, settings)),
  };
}

/** The `extra` query value: working days added for finishing, outside services and shipping. */
export function parseExtraDays(raw: string | undefined): number {
  if (raw === undefined || raw === "") return 0;
  const n = /^\d{1,3}$/.test(raw) ? Number(raw) : Number.NaN;
  if (!Number.isInteger(n) || n > MAX_EXTRA_DAYS)
    throw badRequest(`extra must be a whole number of working days from 0 to ${MAX_EXTRA_DAYS}`);
  return n;
}

/**
 * GET /quotes/:id/lead-time?extra=N: per line and quantity break, when its machine work would
 * finish; and the whole quote as one order (every part at its largest break, placed together)
 * with N working days added, as the text for the quote's lead time field.
 */
export async function getQuoteLeadTime(
  ctx: AppContext,
  orgId: string,
  quoteId: string,
  extraDays = 0,
) {
  const q = await getQuote(ctx, orgId, quoteId);
  const settings = await getSettings(ctx, orgId);
  const [ms, jobs, closedDays] = await Promise.all([
    loadMachines(ctx, orgId),
    loadOpenJobs(ctx, orgId, settings.timeZone),
    listClosedDays(ctx, orgId),
  ]);
  const closed = asSet(closedDays);
  const today = shopDay(ctx.now(), settings.timeZone);
  const startOn = firstWorkingDay(today, closed);
  const hoursGone = hoursGoneNow(ctx, settings);
  // A won quote is already in the backlog; plan it against the other jobs only.
  const others = jobs.filter((j) => j.id !== quoteId);
  const lines = q.lines.map((l) => {
    const times = leadTimes(l.inputs, l.partNumber, others, ms, today, closed, hoursGone);
    return {
      lineId: l.id,
      partNumber: l.partNumber,
      breaks: times.map((t) => ({ ...t, text: leadTimeText(t, startOn) })),
    };
  });
  const order = orderLeadTime(
    q.lines.map((l) => ({ partNumber: l.partNumber, inputs: l.inputs })),
    others,
    ms,
    today,
    extraDays,
    closed,
    hoursGone,
  );
  return { today, openJobs: others.length, lines, order };
}

/** GET /quotes/:id/job: the saved job for a won quote (empty when none yet). */
export async function getQuoteJob(ctx: AppContext, orgId: string, quoteId: string) {
  await getQuote(ctx, orgId, quoteId);
  const row = await ctx.db
    .select()
    .from(quoteJobs)
    .where(and(eq(quoteJobs.orgId, orgId), eq(quoteJobs.quoteId, quoteId)))
    .get();
  return {
    dueOn: row?.dueOn ?? null,
    quantities: row?.quantities ?? {},
    shippedOn: row?.shippedOn ?? null,
    opsDone: row?.opsDone ?? {},
  };
}

/** PUT /quotes/:id/job: due date, quantities ordered, shipped day and operations done. */
export async function saveQuoteJob(
  ctx: AppContext,
  orgId: string,
  userId: string,
  quoteId: string,
  input: ShopJobInput,
) {
  const q = await getQuote(ctx, orgId, quoteId);
  if (q.status !== "won") throw conflict("A job is saved for a won quote: record the win first");
  for (const [lineId, n] of Object.entries(input.quantities)) {
    if (!q.lines.some((l) => l.id === lineId))
      throw badRequest("A quantity names a line not on this quote");
    if (!isValidOrderQuantity(n))
      throw badRequest("Each quantity must be a whole number from 1 to 1,000,000");
  }
  const opsDone: Record<string, number> = {};
  for (const [lineId, n] of Object.entries(input.opsDone)) {
    const line = q.lines.find((l) => l.id === lineId);
    if (!line) throw badRequest("Operations done names a line not on this quote");
    const total = line.inputs.operations.length;
    if (!Number.isInteger(n) || n < 0 || n > total)
      throw badRequest(
        `${line.partNumber} has ${total} operation${total === 1 ? "" : "s"}: operations done must be 0 to ${total}`,
      );
    // 0 is the default: not stored, so the row lists only parts under way.
    if (n > 0) opsDone[lineId] = n;
  }
  const values = {
    dueOn: input.dueOn,
    quantities: input.quantities,
    shippedOn: input.shippedOn,
    opsDone,
    updatedBy: userId,
  };
  await ctx.db
    .insert(quoteJobs)
    .values({ quoteId, orgId, ...values })
    .onConflictDoUpdate({ target: quoteJobs.quoteId, set: { ...values, updatedAt: new Date() } });
  return getQuoteJob(ctx, orgId, quoteId);
}

/**
 * PUT /quotes/:id/job/ops-done: set one part's operations done and keep everything else the job has
 * saved (due date, quantities, shipped day, other parts), so a phone scanning the traveler on the
 * floor never undoes an edit made in the office meanwhile. Same checks as saveQuoteJob.
 */
export async function setJobOpsDone(
  ctx: AppContext,
  orgId: string,
  userId: string,
  quoteId: string,
  input: JobOpsDoneInput,
) {
  const [q, job] = await Promise.all([
    getQuote(ctx, orgId, quoteId),
    getQuoteJob(ctx, orgId, quoteId),
  ]);
  // Other parts keep their counts; one saved above its estimate's operations is read as all
  // (getQuoteJob's rule), so it is kept as all rather than refused.
  const opsDone: Record<string, number> = {};
  for (const [lineId, n] of Object.entries(job.opsDone)) {
    const line = q.lines.find((l) => l.id === lineId);
    if (line) opsDone[lineId] = Math.min(n, line.inputs.operations.length);
  }
  opsDone[input.lineId] = input.opsDone;
  return saveQuoteJob(ctx, orgId, userId, quoteId, {
    dueOn: job.dueOn,
    quantities: job.quantities,
    shippedOn: job.shippedOn,
    opsDone,
  });
}

/** PUT /shop-load/machines/:machineId: the machine's hours a day (null clears it). */
export async function setMachineHours(
  ctx: AppContext,
  orgId: string,
  machineId: string,
  hoursPerDay: number | null,
) {
  const m = await ctx.db
    .select({ id: machines.id })
    .from(machines)
    .where(and(eq(machines.orgId, orgId), eq(machines.id, machineId)))
    .get();
  if (!m) throw notFound("Machine");
  if (hoursPerDay === null) {
    await ctx.db
      .delete(machineCapacity)
      .where(and(eq(machineCapacity.orgId, orgId), eq(machineCapacity.machineId, machineId)));
  } else {
    await ctx.db
      .insert(machineCapacity)
      .values({ orgId, machineId, hoursPerDay })
      .onConflictDoUpdate({
        target: [machineCapacity.orgId, machineCapacity.machineId],
        set: { hoursPerDay, updatedAt: new Date() },
      });
  }
  return { machineId, hoursPerDay };
}
