// Time clock per operation: the minutes the floor actually spent on each operation of a won job,
// beside the minutes the estimate planned for it (setup + cycle x parts started, the same figure
// shop load books). A machinist starts the clock from the traveler's QR code page and stops it
// when the operation (or the shift) ends; starting another operation stops the one running, as a
// punch clock does. The comparison is what an estimator needs to correct the next quote's cycle
// times: "Op 20 quoted 3.0 h, took 4.2 h, +40%".
//
// Pure arithmetic, no I/O, so the worker and the page agree and the tests can work it by hand.
import type { CostInputs } from "./costing";
import { sameRevision } from "./repeat-parts";
import { operationMinutes } from "./shop-load";

/** One clocked stretch on one operation. `endedAt` null: the clock is still running. */
export interface OpTimeEntry {
  id: string;
  lineId: string;
  /** 1-based operation in the estimate's order (Op 10 is 1). */
  op: number;
  userId: string | null;
  userName: string | null;
  /** Epoch ms. */
  startedAt: number;
  endedAt: number | null;
}

export interface OpTimeLine {
  id: string;
  partNumber: string;
  operations: ReadonlyArray<CostInputs["operations"][number]>;
  /** Parts started (the quantity ordered plus expected fallout); null when the quantity is unknown. */
  starts: number | null;
}

export interface OpTimeRow {
  lineId: string;
  partNumber: string;
  op: number;
  label: string;
  machineId: string;
  /** Planned minutes (setup + cycle x starts); null when the cycle time or quantity is unknown. */
  quotedMinutes: number | null;
  /** Clocked minutes, running clocks counted up to now. */
  actualMinutes: number;
  /** actual / quoted - 1, rounded to a whole percent; null without both figures. */
  overPercent: number | null;
  entries: number;
  running: number;
}

export interface OpTimeSummary {
  rows: OpTimeRow[];
  /** Over the rows that have both figures (so a blank cycle time does not skew the total). */
  quotedMinutes: number;
  actualMinutes: number;
  overPercent: number | null;
  /** Entries whose line or operation the estimate no longer has (an edited quote). */
  orphanEntries: number;
  /** Running clocks started more than LONG_RUNNING_HOURS ago: probably forgotten. */
  longRunning: number;
}

/** A clock running longer than this is flagged as probably left on. */
export const LONG_RUNNING_HOURS = 12;
/** Clocked stretches kept per job: far beyond a real job, a guard against a runaway client. */
export const MAX_OP_TIME_ENTRIES = 2_000;

const MIN = 60_000;

/** Minutes in one entry, a running one counted to `now`; never negative. */
export function entryMinutes(e: Pick<OpTimeEntry, "startedAt" | "endedAt">, now: number): number {
  const end = e.endedAt ?? now;
  return Math.max(0, end - e.startedAt) / MIN;
}

export function overPercent(actual: number, quoted: number | null): number | null {
  if (quoted === null || quoted <= 0 || actual <= 0) return null;
  // (actual - quoted) x 100 / quoted, not (actual / quoted - 1) x 100: 215 / 200 - 1 is 0.07499... in
  // floating point and would round a true 7.5% down.
  return Math.round(((actual - quoted) * 100) / quoted);
}

/**
 * One row per operation of every line (in the estimate's order), whether or not anyone clocked it,
 * so an operation nobody timed shows as 0 beside its quoted minutes.
 */
export function opTimeSummary(
  lines: ReadonlyArray<OpTimeLine>,
  entries: ReadonlyArray<OpTimeEntry>,
  now: number,
): OpTimeSummary {
  const rows: OpTimeRow[] = [];
  const index = new Map<string, OpTimeRow>();
  for (const l of lines) {
    l.operations.forEach((o, i) => {
      const quoted = l.starts === null ? null : operationMinutes(o, l.starts);
      const row: OpTimeRow = {
        lineId: l.id,
        partNumber: l.partNumber,
        op: i + 1,
        label: o.label,
        machineId: o.machineId,
        quotedMinutes: quoted,
        actualMinutes: 0,
        overPercent: null,
        entries: 0,
        running: 0,
      };
      rows.push(row);
      index.set(`${l.id}#${i + 1}`, row);
    });
  }
  let orphanEntries = 0;
  let longRunning = 0;
  for (const e of entries) {
    if (e.endedAt === null && now - e.startedAt > LONG_RUNNING_HOURS * 60 * MIN) longRunning++;
    const row = index.get(`${e.lineId}#${e.op}`);
    if (!row) {
      orphanEntries++;
      continue;
    }
    row.actualMinutes += entryMinutes(e, now);
    row.entries++;
    if (e.endedAt === null) row.running++;
  }
  let quotedMinutes = 0;
  let actualMinutes = 0;
  for (const r of rows) {
    r.actualMinutes = round1(r.actualMinutes);
    r.overPercent = overPercent(r.actualMinutes, r.quotedMinutes);
    // The total compares like with like: operations both quoted and clocked.
    if (r.quotedMinutes !== null && r.actualMinutes > 0) {
      quotedMinutes += r.quotedMinutes;
      actualMinutes += r.actualMinutes;
    }
  }
  quotedMinutes = round1(quotedMinutes);
  actualMinutes = round1(actualMinutes);
  return {
    rows,
    quotedMinutes,
    actualMinutes,
    overPercent: overPercent(actualMinutes, quotedMinutes),
    orphanEntries,
    longRunning,
  };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** "2 h 05 min", "45 min", "0 min": the floor reads hours and minutes, not decimals. */
export function hoursText(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r === 0 ? `${h} h` : `${h} h ${String(r).padStart(2, "0")} min`;
}

// ---- The clocked cycle time, for the next quote of the same part -------------------------------
//
// An operation's clocked minutes cover its setup and every part started, so the cycle time the floor
// actually ran is (clocked - quoted setup) / parts started. The quoted setup is kept: one job's
// clock cannot tell a long setup from slow cycles, and the setup is the smaller, steadier figure.
// Only a finished operation counts (marked done on the traveler, no clock still running on it), so
// a half-run job never halves the next quote's cycle time.

/** Why an operation has no clocked cycle time to reuse. */
export type ClockedCycleGap =
  | "not-done"
  | "running"
  | "not-clocked"
  | "no-quantity"
  | "no-setup"
  | "under-setup";

export type ClockedCycle =
  | { cycleMinutesPerPart: number; clockedMinutes: number; starts: number }
  | { cycleMinutesPerPart: null; gap: ClockedCycleGap };

/** The words the quote page shows for a gap. */
export const CLOCKED_GAP_TEXT: Record<ClockedCycleGap, string> = {
  "not-done": "not marked done",
  running: "a clock is still running",
  "not-clocked": "not clocked",
  "no-quantity": "no quantity ordered saved",
  "no-setup": "no setup quoted to take out of it",
  "under-setup": "clocked less than its quoted setup",
};

/**
 * The cycle time one operation ran at, or why there is none. `row` is that operation's row from
 * `opTimeSummary` (undefined: the summary has no such operation), `starts` the parts started and
 * `done` whether the traveler marks it done. Minutes per part to two decimals (0.01 min is under a
 * second, finer than a clock read by hand).
 */
export function clockedCycle(
  op: { setupMinutes: number | null },
  row: Pick<OpTimeRow, "actualMinutes" | "running" | "entries"> | undefined,
  starts: number | null,
  done: boolean,
): ClockedCycle {
  if (!row || row.entries === 0 || row.actualMinutes <= 0)
    return { cycleMinutesPerPart: null, gap: "not-clocked" };
  if (row.running > 0) return { cycleMinutesPerPart: null, gap: "running" };
  if (!done) return { cycleMinutesPerPart: null, gap: "not-done" };
  if (starts === null || starts <= 0) return { cycleMinutesPerPart: null, gap: "no-quantity" };
  // A blank setup (not entered) cannot be told apart from the run time in the clocked minutes.
  if (op.setupMinutes === null) return { cycleMinutesPerPart: null, gap: "no-setup" };
  const cycle = Math.round(((row.actualMinutes - op.setupMinutes) * 100) / starts) / 100;
  if (cycle <= 0) return { cycleMinutesPerPart: null, gap: "under-setup" };
  return { cycleMinutesPerPart: cycle, clockedMinutes: row.actualMinutes, starts };
}

/**
 * A line's cost inputs with each operation's cycle time replaced by its clocked one where there is
 * one; every other operation, and everything else on the line, as it was. `cycles` is in the
 * operations' order. A copy: the caller's inputs are never changed.
 */
export function withClockedCycles<
  T extends { operations: ReadonlyArray<{ cycleMinutesPerPart: number | null }> },
>(inputs: T, cycles: ReadonlyArray<{ cycleMinutesPerPart: number | null } | null>): T {
  const out = structuredClone(inputs) as T & {
    operations: { cycleMinutesPerPart: number | null }[];
  };
  out.operations.forEach((o, i) => {
    const c = cycles[i];
    if (c && c.cycleMinutesPerPart !== null) o.cycleMinutesPerPart = c.cycleMinutesPerPart;
  });
  return out;
}

/** How many of these operations have a clocked cycle time. */
export function clockedCount(
  cycles: ReadonlyArray<{ cycleMinutesPerPart: number | null } | null>,
): number {
  return cycles.filter((c) => c !== null && c.cycleMinutesPerPart !== null).length;
}

// ---- The clocked cycle time averaged over several won jobs of the part --------------------------
//
// One job's clock is one sample: a machinist who forgot to stop the clock over lunch, or a first run
// with a new fixture, moves it a long way. A part the shop runs every month has several clocked jobs,
// and the next quote should start from all of them. The average pools the run time: the sum of each
// job's (clocked - its quoted setup) over the sum of its parts started, so a 200-part job counts for
// more than a 10-part one, as it does on the floor. Each job's own quoted setup comes out of its own
// clock (setups differ job to job).
//
// An operation is pooled only with the same step of another job: the same position in the routing
// on the same machine. A routing that moved an operation to another machine is a different process,
// and its cycle time says nothing about this one. A job at another revision (both lines carry one and
// they differ) is left out: the drawing may have changed.

/** Won jobs pooled into an average, newest first: recent enough to reflect today's process. */
export const MAX_AVERAGED_JOBS = 5;

/** One won, clocked job of the part: its line's revision and routing, and `clockedCycle` per op. */
export interface ClockedJob {
  lineId: string;
  revision: string | null;
  operations: ReadonlyArray<{ machineId: string; setupMinutes: number | null }>;
  cycles: ReadonlyArray<ClockedCycle | null>;
}

/** The pooled cycle time of one operation, the jobs it pooled and their parts started. */
export type ClockedAverage = { cycleMinutesPerPart: number; jobs: number; starts: number } | null;

/**
 * Per operation of `target` (in its order), the cycle time averaged over the jobs that ran the same
 * step with a clocked figure, or null when none did. `jobs` newest first; only the newest
 * MAX_AVERAGED_JOBS at a matching revision with any clocked operation are pooled. Pure.
 */
export function averagedClockedCycles(
  target: {
    revision: string | null;
    operations: ReadonlyArray<{ machineId: string }>;
  },
  jobs: ReadonlyArray<ClockedJob>,
): ClockedAverage[] {
  const pool = jobs
    .filter(
      (j) => sameRevision(j.revision, target.revision) !== false && clockedCount(j.cycles) > 0,
    )
    .slice(0, MAX_AVERAGED_JOBS);
  return target.operations.map((op, i) => {
    let run = 0;
    let starts = 0;
    let n = 0;
    for (const j of pool) {
      const jo = j.operations[i];
      const c = j.cycles[i];
      if (!jo || jo.machineId !== op.machineId || !c || c.cycleMinutesPerPart === null) continue;
      // clockedCycle only gives a figure when the setup is entered and under the clocked minutes.
      run += c.clockedMinutes - (jo.setupMinutes ?? 0);
      starts += c.starts;
      n++;
    }
    if (n === 0 || starts <= 0) return null;
    const cycle = Math.round((run * 100) / starts) / 100;
    return cycle > 0 ? { cycleMinutesPerPart: cycle, jobs: n, starts } : null;
  });
}

/** The most jobs any one operation's average pooled (0: no operation has one). */
export function averagedJobs(averages: ReadonlyArray<ClockedAverage>): number {
  return averages.reduce((m, a) => Math.max(m, a?.jobs ?? 0), 0);
}
