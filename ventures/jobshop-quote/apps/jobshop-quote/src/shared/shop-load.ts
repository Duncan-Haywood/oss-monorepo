// Shop load and lead time: the open jobs (won quotes not yet shipped) put on the shop's machines in
// due-date order, so an estimator can see how far each machine is booked and type a lead time on a
// new quote from the shop's own backlog instead of from memory.
//
// The model, kept small on purpose and printed on the page:
// - Time is counted in working days, Monday to Friday, from the start of the shop's today, skipping
//   the days the shop lists as closed (its holidays, a shutdown week). When the shop has saved the
//   time its first shift starts, the hours of today already past are gone: a machine that runs 8
//   hours a day, with the shift starting at 7:00, has 4 left at 11:00 and none after 15:00, so work
//   planned now starts from there, not from this morning. Overtime and second shifts are
//   not known; a machine's capacity is the hours a day the shop typed for it on the shop load page. A machine without one is not planned: a job that needs it is listed as
//   "can't plan" with the reason, never given a guessed capacity.
// - Jobs go in by due date (earliest first; no due date last), then by the day they were won. Each
//   part's operations run in the estimate's order: an operation starts when its machine is free and
//   the part's previous operation is done (a whole batch moves between operations; no overlap).
//   Different parts of one job run independently. This is earliest-due-date list scheduling, a
//   standard dispatching rule, not an optimum.
// - A machine sits idle while a part waits for its previous operation elsewhere. A later job's
//   operation that fits whole in such an idle stretch, and is ready by then, runs there instead of
//   queueing at the end (backfilling, as a dispatcher runs what is ready). Nothing already placed
//   moves, so no job due earlier finishes later for it; a batch is never split across two gaps.
// - Work done on an open job is what the shop records on its Job card: per part, how many of its
//   operations are finished, in the estimate's order (the traveler's Op 10, 20, 30 signed off). A
//   finished operation takes no machine time; the part's next one can start today. An operation
//   not yet marked done counts its quoted minutes less the minutes the floor clocked on it (the
//   time clock on the traveler's QR page), so a job part-way through an operation books only what
//   is left. One clocked past its quoted time counts nothing left and is flagged (the machine is
//   still on it, for how long the plan cannot know). A job with nothing recorded counts in full
//   until it is marked shipped.
// - An operation with a clock running now is on its machine now: it goes on that machine first,
//   ahead of jobs due earlier, because the floor finishes the batch in the machine before setting
//   up the next one (no job is pulled off a machine mid-run). Only a part's next operation counts
//   (every one before it marked done); a clock left running on a later one is not read as the
//   machine being busy, since the part's earlier work is not signed off.
// - Finishing steps and outside services carry no time in the estimate and are left out; the page
//   says to add their days.
// - A new quote's lead time is the date its machine work would finish if it were won today and put
//   behind every open job (it takes no one's place: it may use a machine's idle stretch, never a
//   placed job's time).
import { type CostInputs, startsFor } from "./costing";

export interface LoadMachine {
  id: string;
  name: string;
  /** Hours a day the machine runs (the rate card's "Hours per day"); null: not planned. */
  hoursPerDay: number | null;
  active: boolean;
}

export interface LoadLine {
  partNumber: string;
  /** Parts started (the quantity ordered plus the line's expected fallout). */
  starts: number;
  operations: ReadonlyArray<CostInputs["operations"][number]>;
  /** Leading operations already done (0 to operations.length; more is read as all). */
  doneOps?: number;
  /**
   * Minutes clocked on each operation (1-based, Op 10 is 1), running clocks counted to now. Only
   * operations not marked done use it: their quoted minutes less these are what is left.
   */
  clockedMinutes?: Readonly<Record<number, number>>;
  /**
   * Operations (1-based) with a clock running now. The part's next operation, when it is one of
   * these, is placed first on its machine (it is in the machine now).
   */
  runningOps?: ReadonlyArray<number>;
}

export interface LoadJob {
  id: string;
  label: string;
  customer: string;
  /** YYYY-MM-DD the shop owes the parts; null when none was saved. */
  dueOn: string | null;
  /** YYYY-MM-DD the quote was won (ties in due date go to the earlier win). */
  wonOn: string;
  lines: LoadLine[];
  /** Reasons the job cannot be planned found before scheduling (a quantity not saved). */
  problems?: string[];
}

export interface PlannedJob {
  id: string;
  label: string;
  customer: string;
  dueOn: string | null;
  /** The day the job's machine work would finish; null when it can't be planned. */
  finishOn: string | null;
  /** Working days from the start of today to the end of that day (1 = done today). */
  workingDays: number | null;
  /** Machine hours the job still needs (setup plus run on the starts, operations not done). */
  hours: number;
  /** Hours clocked on operations not yet marked done, taken off `hours` (up to each one's quote). */
  clockedHours: number;
  /** Operations not marked done whose clocked time has reached their quoted time. */
  opsPastQuote: number;
  /** Operations with a clock running now, placed first on their machines. */
  opsOnMachineNow: number;
  /** Operations recorded done, and the job's operations in all (every part). */
  opsDone: number;
  opsTotal: number;
  /** Every operation is done: nothing left on the machines (finishOn is null, workingDays 0). */
  machineWorkDone: boolean;
  /** True when finishOn is after dueOn. */
  late: boolean;
  /** Why it was not planned (empty when it was). */
  problems: string[];
}

export interface MachineLoad {
  id: string;
  name: string;
  hoursPerDay: number | null;
  /** Hours of open work on the machine from the planned jobs. */
  hours: number;
  /** Working days until the machine is free (fractional); 0 when idle. */
  bookedDays: number;
  /** The last day it has work; null when idle or not planned. */
  bookedUntil: string | null;
  /** Jobs with work on it. */
  jobs: number;
  /**
   * Machine hours left idle before `bookedUntil`: stretches where every part due on it is still
   * waiting for an operation elsewhere and no later job's operation fits. Room for a rush job.
   */
  idleHours: number;
}

export interface ShopLoad {
  /** The day counting starts from (today, or the next working day when the shop is closed today). */
  startOn: string;
  /**
   * Hours of today's shift already past, taken off each machine's day before anything is placed;
   * 0 with no shift start saved, before it, or when the shop is closed today.
   */
  hoursGone: number;
  jobs: PlannedJob[];
  machines: MachineLoad[];
}

export interface LeadTime {
  quantity: number;
  /** Machine hours this quantity needs. */
  hours: number;
  finishOn: string | null;
  workingDays: number | null;
  problems: string[];
}

const EPS = 1e-9;
/**
 * The furthest plan the load board makes, in working days (about ten years). Beyond it a date is a
 * typo (a cycle in seconds typed as minutes, a quantity with extra zeros), and counting day by day
 * to it would hang the page: the schema allows a line billions of working days long.
 */
export const MAX_PLAN_WORKING_DAYS = 2_600;
export const PAST_HORIZON =
  "more than 10 years of machine work: check the quantities, cycle times and machine hours";
const pastHorizon = (end: number) => !(end <= MAX_PLAN_WORKING_DAYS);
const round2 = (n: number) => Math.round(n * 100) / 100;

function parseDay(day: string): Date {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d));
}

function fmtDay(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Weekdays the shop is closed (YYYY-MM-DD): its holidays and shutdowns. Weekends always are. */
export type ClosedDays = ReadonlySet<string>;
export const NO_CLOSED_DAYS: ClosedDays = new Set<string>();
/** Most closed days a shop lists (a few years of holidays plus a shutdown week or two). */
export const MAX_CLOSED_DAYS = 200;

/** "07:00" or "6:30": when the shop's first shift starts, 24-hour clock, in the shop's time zone. */
export const SHIFT_START_RE = /^([01]?\d|2[0-3]):([0-5]\d)$/;

/** "6:30" -> "06:30"; null when it is not a time of day. */
export function normalShiftStart(raw: string): string | null {
  const m = SHIFT_START_RE.exec(raw.trim());
  if (!m) return null;
  return `${(m[1] as string).padStart(2, "0")}:${m[2]}`;
}

/**
 * Hours of today's shift already past at `nowMinutes` (minutes since the shop's midnight), given the
 * saved shift start; 0 with none saved (the plan then counts today in full, as before) or before it.
 */
export function shiftHoursGone(shiftStart: string | null | undefined, nowMinutes: number): number {
  if (!shiftStart || !Number.isFinite(nowMinutes)) return 0;
  const start = normalShiftStart(shiftStart);
  if (start === null) return 0;
  const [h, m] = start.split(":").map(Number) as [number, number];
  return Math.max(0, nowMinutes - (h * 60 + m)) / 60;
}

/**
 * The part of today's working day a machine has already lost, in working days (0 to 1): the hours
 * gone over its hours a day, capped at the whole day. Not planned machines lose nothing.
 */
export function dayGone(m: LoadMachine, hoursGone: number): number {
  if (m.hoursPerDay === null || !(hoursGone > 0)) return 0;
  return Math.min(1, hoursGone / m.hoursPerDay);
}

const isWeekend = (d: Date) => d.getUTCDay() === 0 || d.getUTCDay() === 6;
const isOff = (d: Date, closed: ClosedDays) => isWeekend(d) || closed.has(fmtDay(d));

/** Today when the shop works it, else the next day it does. */
export function firstWorkingDay(today: string, closed: ClosedDays = NO_CLOSED_DAYS): string {
  const d = parseDay(today);
  while (isOff(d, closed)) d.setUTCDate(d.getUTCDate() + 1);
  return fmtDay(d);
}

/** The working day `index` working days after `start` (index 0 is start itself, a working day). */
export function addWorkingDays(
  start: string,
  index: number,
  closed: ClosedDays = NO_CLOSED_DAYS,
): string {
  const d = parseDay(start);
  let left = index;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (!isOff(d, closed)) left -= 1;
  }
  return fmtDay(d);
}

/**
 * The day work ending at `end` working days after the start of `start` finishes on. Work that ends
 * exactly at the close of day k finishes on day k (1.0 → the start day), not the next morning.
 */
export function finishDay(
  start: string,
  end: number,
  closed: ClosedDays = NO_CLOSED_DAYS,
): { day: string; workingDays: number } {
  const days = Math.max(1, Math.ceil(end - EPS));
  return { day: addWorkingDays(start, days - 1, closed), workingDays: days };
}

/** The closed weekdays from `from` to `to`, both included, in date order. */
export function closedBetween(from: string, to: string, closed: ClosedDays): string[] {
  return [...closed].filter((d) => d >= from && d <= to && !isWeekend(parseDay(d))).sort();
}

/**
 * Calendar weeks from the start of `startOn` to the end of `endOn` ("N weeks ARO"). With no closed
 * days this is the working days over 5, rounded up; a holiday in between can add a week, as it
 * does on the calendar the customer reads the promise against.
 */
export function weeksAro(startOn: string, endOn: string): number {
  const span = (parseDay(endOn).getTime() - parseDay(startOn).getTime()) / 86_400_000 + 1;
  return Math.max(1, Math.ceil(span / 7));
}

const weeksText = (weeks: number) => `${weeks} week${weeks === 1 ? "" : "s"} ARO`;

/** Machine minutes for one operation on `starts` parts; null when the setup or cycle time is blank. */
export function operationMinutes(
  op: CostInputs["operations"][number],
  starts: number,
): number | null {
  if (op.cycleMinutesPerPart === null || op.setupMinutes === null) return null;
  return op.setupMinutes + op.cycleMinutesPerPart * starts;
}

/** How many of a line's leading operations are done, clamped to the operations it has. */
export function doneCount(line: LoadLine): number {
  const n = line.doneOps ?? 0;
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(Math.floor(n), line.operations.length);
}

/** The operations still to run, in order. */
export function remainingOps(line: LoadLine): LoadLine["operations"] {
  return line.operations.slice(doneCount(line));
}

/** Clocked minutes on operation `index` (0-based); 0 when none or not a positive number. */
function clockedOn(line: LoadLine, index: number): number {
  const m = line.clockedMinutes?.[index + 1];
  return typeof m === "number" && Number.isFinite(m) && m > 0 ? m : 0;
}

export interface OpLeft {
  op: LoadLine["operations"][number];
  /** Quoted minutes less clocked minutes, never below 0; null when the cycle time is blank. */
  minutes: number | null;
  /** Clocked minutes credited (at most the quoted minutes). */
  clocked: number;
  /** Clocked time has reached the quoted time while the operation is not marked done. */
  pastQuote: boolean;
}

/** The operations still to run, in order, each with the minutes left on it. */
export function workLeft(line: LoadLine): OpLeft[] {
  const done = doneCount(line);
  return line.operations.slice(done).map((op, i) => {
    const quoted = operationMinutes(op, line.starts);
    const clocked = clockedOn(line, done + i);
    if (quoted === null) return { op, minutes: null, clocked: 0, pastQuote: false };
    const credited = Math.min(clocked, quoted);
    return {
      op,
      minutes: quoted - credited,
      clocked: credited,
      pastQuote: clocked > 0 && clocked >= quoted,
    };
  });
}

/**
 * The problems that keep a set of lines off the plan: blank cycle times, machines with no hours.
 * Only operations still to run are checked: a finished one needs no machine or cycle time.
 */
function lineProblems(
  lines: ReadonlyArray<LoadLine>,
  machines: Map<string, LoadMachine>,
): string[] {
  const out: string[] = [];
  for (const line of lines) {
    if (line.operations.length === 0) out.push(`${line.partNumber}: no machine operations`);
    for (const op of remainingOps(line)) {
      const m = machines.get(op.machineId);
      if (!m) out.push(`${line.partNumber}: a machine no longer on the rate card`);
      else if (m.hoursPerDay === null) out.push(`${m.name}: set its hours per day`);
      if (op.cycleMinutesPerPart === null)
        out.push(`${line.partNumber}: an operation with no cycle time`);
    }
  }
  return [...new Set(out)];
}

function jobHours(lines: ReadonlyArray<LoadLine>): number {
  let min = 0;
  for (const line of lines) for (const w of workLeft(line)) min += w.minutes ?? 0;
  return min / 60;
}

function clockedTotals(lines: ReadonlyArray<LoadLine>) {
  let min = 0;
  let pastQuote = 0;
  for (const line of lines)
    for (const w of workLeft(line)) {
      min += w.clocked;
      if (w.pastQuote) pastQuote++;
    }
  return { clockedHours: round2(min / 60), opsPastQuote: pastQuote };
}

/** Earliest due date first, no due date last, then the earlier win, then id (stable). */
export function jobOrder(a: LoadJob, b: LoadJob): number {
  if (a.dueOn !== b.dueOn) {
    if (a.dueOn === null) return 1;
    if (b.dueOn === null) return -1;
    return a.dueOn < b.dueOn ? -1 : 1;
  }
  if (a.wonOn !== b.wonOn) return a.wonOn < b.wonOn ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * The part's next operation when a clock is running on it now (every operation before it is marked
 * done); null otherwise. A running clock on a later operation is not read as the machine being busy.
 */
export function onMachineNow(line: LoadLine): number | null {
  const done = doneCount(line);
  if (done >= line.operations.length) return null;
  return line.runningOps?.includes(done + 1) ? done : null;
}

/**
 * Where each operation already on a machine was put (keyed by the line, then the 0-based
 * operation): the end of its run, in working days from the start of the plan.
 */
type Pinned = Map<LoadLine, Map<number, number>>;

/**
 * Each machine's booked runs, [start, end) in working days from the start of the plan, in order
 * and not overlapping. The idle stretches between them are what a later operation can fill.
 */
export type Timeline = Map<string, Array<[number, number]>>;

/** The end of a machine's last run: when it is free for good (0 when idle). */
export function freeAt(timeline: Timeline, machineId: string): number {
  const runs = timeline.get(machineId);
  return runs && runs.length > 0 ? (runs[runs.length - 1] as [number, number])[1] : 0;
}

/**
 * The earliest start, at or after `ready`, where a run `length` long fits on the machine without
 * overlapping a booked one: the first idle stretch long enough, else the end of the last run.
 */
export function earliestSlot(
  runs: ReadonlyArray<readonly [number, number]>,
  ready: number,
  length: number,
): number {
  let t = ready;
  for (const [s, e] of runs) {
    if (e <= t + EPS) continue;
    if (s >= t + length - EPS) break;
    t = Math.max(t, e);
  }
  return t;
}

/** Book [start, end) on the machine, keeping its runs in order. A zero-length run books nothing. */
export function book(timeline: Timeline, machineId: string, start: number, end: number): void {
  if (end - start <= EPS) return;
  const runs = timeline.get(machineId) ?? [];
  let i = runs.length;
  while (i > 0 && (runs[i - 1] as [number, number])[0] > start) i--;
  runs.splice(i, 0, [start, end]);
  timeline.set(machineId, runs);
}

/** Working days a machine stands idle between the start of the plan and the end of its last run. */
export function idleDays(runs: ReadonlyArray<readonly [number, number]>): number {
  let idle = 0;
  let t = 0;
  for (const [st, e] of runs) {
    if (st > t + EPS) idle += st - t;
    t = Math.max(t, e);
  }
  return idle;
}

function cloneTimeline(timeline: Timeline): Timeline {
  return new Map(
    [...timeline].map(([k, runs]) => [k, runs.map((r) => [r[0], r[1]] as [number, number])]),
  );
}

/** Put a job's lines on the machines (mutating `free`); returns the finish in working days. */
function place(
  lines: ReadonlyArray<LoadLine>,
  machines: Map<string, LoadMachine>,
  free: Timeline,
  hoursOn?: Map<string, number>,
  pinned?: Pinned,
): number {
  let jobEnd = 0;
  for (const line of lines) {
    let prev = 0;
    const done = doneCount(line);
    const pins = pinned?.get(line);
    for (const [i, { op, minutes }] of workLeft(line).entries()) {
      const pinEnd = pins?.get(done + i);
      if (pinEnd !== undefined) {
        // Already on the machine (and its hours counted) before the due-date order began.
        prev = pinEnd;
        continue;
      }
      const m = machines.get(op.machineId) as LoadMachine;
      const hours = (minutes ?? 0) / 60;
      const length = hours / (m.hoursPerDay as number);
      const start = earliestSlot(free.get(m.id) ?? [], prev, length);
      const end = start + length;
      book(free, m.id, start, end);
      if (hoursOn) hoursOn.set(m.id, (hoursOn.get(m.id) ?? 0) + hours);
      prev = end;
    }
    jobEnd = Math.max(jobEnd, prev);
  }
  return jobEnd;
}

function machineMap(machines: ReadonlyArray<LoadMachine>): Map<string, LoadMachine> {
  // A machine with 0 or a negative figure is treated as not planned (the schema refuses them).
  return new Map(
    machines.map((m) => [
      m.id,
      { ...m, hoursPerDay: m.hoursPerDay !== null && m.hoursPerDay > 0 ? m.hoursPerDay : null },
    ]),
  );
}

interface Scheduled {
  load: ShopLoad;
  closed: ClosedDays;
  free: Timeline;
  machines: Map<string, LoadMachine>;
}

function schedule(
  jobs: ReadonlyArray<LoadJob>,
  machineRows: ReadonlyArray<LoadMachine>,
  today: string,
  closed: ClosedDays,
  hoursGoneToday = 0,
): Scheduled {
  const startOn = firstWorkingDay(today, closed);
  const machines = machineMap(machineRows);
  const free: Timeline = new Map();
  // The hours of today already past are gone on every machine; on a day the shop is closed the
  // plan starts at the next working day's start, so nothing is gone. They are booked as the
  // machine's first run, so no operation is placed in them, nor counted as idle.
  const hoursGone = startOn === today && hoursGoneToday > 0 ? hoursGoneToday : 0;
  const origin = new Map<string, number>();
  for (const m of machines.values()) {
    const gone = dayGone(m, hoursGone);
    if (gone > 0) {
      origin.set(m.id, gone);
      book(free, m.id, 0, gone);
    }
  }
  const hoursOn = new Map<string, number>();
  const jobsOn = new Map<string, Set<string>>();
  const planned: PlannedJob[] = [];
  const ordered = [...jobs].sort(jobOrder);
  const problemsOf = new Map(
    ordered.map((job) => [job, [...(job.problems ?? []), ...lineProblems(job.lines, machines)]]),
  );
  // Operations in a machine now go on it first, in due-date order among themselves.
  const pinned: Pinned = new Map();
  const pinnedCount = new Map<LoadJob, number>();
  for (const job of ordered) {
    if ((problemsOf.get(job) ?? []).length > 0) continue;
    for (const line of job.lines) {
      const index = onMachineNow(line);
      if (index === null) continue;
      const left = workLeft(line)[0] as OpLeft;
      const m = machines.get(left.op.machineId) as LoadMachine;
      const hours = (left.minutes ?? 0) / 60;
      const start = freeAt(free, m.id);
      const end = start + hours / (m.hoursPerDay as number);
      if (pastHorizon(end)) continue;
      book(free, m.id, start, end);
      hoursOn.set(m.id, (hoursOn.get(m.id) ?? 0) + hours);
      const set = jobsOn.get(m.id) ?? new Set<string>();
      set.add(job.id);
      jobsOn.set(m.id, set);
      pinned.set(line, new Map([[index, end]]));
      pinnedCount.set(job, (pinnedCount.get(job) ?? 0) + 1);
    }
  }
  for (const job of ordered) {
    const problems = problemsOf.get(job) ?? [];
    const hours = round2(jobHours(job.lines));
    const opsTotal = job.lines.reduce((n, l) => n + l.operations.length, 0);
    const opsDone = job.lines.reduce((n, l) => n + doneCount(l), 0);
    const counts = {
      hours,
      opsDone,
      opsTotal,
      ...clockedTotals(job.lines),
      opsOnMachineNow: pinnedCount.get(job) ?? 0,
    };
    if (problems.length > 0) {
      planned.push({
        id: job.id,
        label: job.label,
        customer: job.customer,
        dueOn: job.dueOn,
        finishOn: null,
        workingDays: null,
        ...counts,
        machineWorkDone: false,
        late: false,
        problems,
      });
      continue;
    }
    if (opsTotal > 0 && opsDone === opsTotal) {
      planned.push({
        id: job.id,
        label: job.label,
        customer: job.customer,
        dueOn: job.dueOn,
        finishOn: null,
        workingDays: 0,
        ...counts,
        machineWorkDone: true,
        late: false,
        problems: [],
      });
      continue;
    }
    const trial = cloneTimeline(free);
    const hoursBefore = new Map(hoursOn);
    const end = place(job.lines, machines, trial, hoursOn, pinned);
    if (pastHorizon(end)) {
      // Leave this job off the machines so one typo does not push every later job off the plan.
      for (const [k, v] of hoursBefore) hoursOn.set(k, v);
      for (const k of hoursOn.keys()) if (!hoursBefore.has(k)) hoursOn.delete(k);
      planned.push({
        id: job.id,
        label: job.label,
        customer: job.customer,
        dueOn: job.dueOn,
        finishOn: null,
        workingDays: null,
        ...counts,
        machineWorkDone: false,
        late: false,
        problems: [PAST_HORIZON],
      });
      continue;
    }
    for (const [k, runs] of trial) free.set(k, runs);
    for (const line of job.lines)
      for (const op of remainingOps(line)) {
        const set = jobsOn.get(op.machineId) ?? new Set<string>();
        set.add(job.id);
        jobsOn.set(op.machineId, set);
      }
    const { day, workingDays } = finishDay(startOn, end, closed);
    planned.push({
      id: job.id,
      label: job.label,
      customer: job.customer,
      dueOn: job.dueOn,
      finishOn: day,
      workingDays,
      ...counts,
      machineWorkDone: false,
      late: job.dueOn !== null && day > job.dueOn,
      problems: [],
    });
  }
  const machineLoads: MachineLoad[] = [...machines.values()]
    .filter((m) => m.active || (hoursOn.get(m.id) ?? 0) > 0)
    .map((m) => {
      const end = freeAt(free, m.id);
      const booked = end - (origin.get(m.id) ?? 0);
      return {
        id: m.id,
        name: m.name,
        hoursPerDay: m.hoursPerDay,
        hours: round2(hoursOn.get(m.id) ?? 0),
        bookedDays: round2(booked),
        bookedUntil: booked > EPS ? finishDay(startOn, end, closed).day : null,
        jobs: jobsOn.get(m.id)?.size ?? 0,
        idleHours:
          m.hoursPerDay === null ? 0 : round2(idleDays(free.get(m.id) ?? []) * m.hoursPerDay),
      };
    });
  return {
    load: { startOn, hoursGone: round2(hoursGone), jobs: planned, machines: machineLoads },
    closed,
    free,
    machines,
  };
}

/** The open jobs on the machines, in due-date order, with each machine's booked days. */
export function shopLoad(
  jobs: ReadonlyArray<LoadJob>,
  machines: ReadonlyArray<LoadMachine>,
  today: string,
  closed: ClosedDays = NO_CLOSED_DAYS,
  hoursGone = 0,
): ShopLoad {
  return schedule(jobs, machines, today, closed, hoursGone).load;
}

/**
 * When a quote's machine work would finish, per quantity break, if won today and put behind every
 * open job. Each break is planned on its own (they are alternatives, not one order).
 */
export function leadTimes(
  inputs: CostInputs,
  partNumber: string,
  jobs: ReadonlyArray<LoadJob>,
  machineRows: ReadonlyArray<LoadMachine>,
  today: string,
  closed: ClosedDays = NO_CLOSED_DAYS,
  hoursGone = 0,
): LeadTime[] {
  const base = schedule(jobs, machineRows, today, closed, hoursGone);
  return inputs.quantities.map((quantity) => {
    const line: LoadLine = {
      partNumber,
      starts: startsFor(quantity, inputs.falloutBps),
      operations: inputs.operations,
    };
    const problems = lineProblems([line], base.machines);
    const hours = round2(jobHours([line]));
    if (problems.length > 0)
      return { quantity, hours, finishOn: null, workingDays: null, problems };
    const end = place([line], base.machines, cloneTimeline(base.free));
    if (pastHorizon(end))
      return { quantity, hours, finishOn: null, workingDays: null, problems: [PAST_HORIZON] };
    const { day, workingDays } = finishDay(base.load.startOn, end, closed);
    return { quantity, hours, finishOn: day, workingDays, problems: [] };
  });
}

/** "3 weeks ARO": the calendar weeks from `startOn` (the plan's first day) to the break's finish. */
export function leadTimeText(lt: LeadTime, startOn: string): string | null {
  if (lt.finishOn === null) return null;
  return weeksText(weeksAro(startOn, lt.finishOn));
}

/** Most extra working days an estimator may add for finishing, outside services and shipping. */
export const MAX_EXTRA_DAYS = 60;

export interface OrderPart {
  partNumber: string;
  inputs: CostInputs;
}

export interface OrderLeadTime {
  /** Per part, the quantity planned: its largest break (the longest of its alternatives). */
  quantities: { partNumber: string; quantity: number }[];
  hours: number;
  /** The day the whole order's machine work would finish; null when it can't be planned. */
  machineDoneOn: string | null;
  /** Working days to that day, then with the extra days added. */
  machineDays: number | null;
  extraDays: number;
  totalDays: number | null;
  /** The day after the extra days (finishing, outside services, shipping); null when unplanned. */
  shipOn: string | null;
  /** "N weeks ARO" for the quote's lead time field; null when it can't be planned. */
  text: string | null;
  /** The shop's closed weekdays from today to `shipOn`, skipped by the count. */
  closedDays: string[];
  problems: string[];
}

/**
 * The whole quote as one order, if won today and put behind every open job: every part at its
 * largest quantity break, all placed together (so parts that share a machine queue behind each
 * other, which the per-part `leadTimes` cannot show), then `extraDays` working days the estimator
 * adds for what the estimate carries no time for. Taking the largest break means the date holds
 * whichever break the customer picks; a smaller order can only finish sooner.
 */
export function orderLeadTime(
  parts: ReadonlyArray<OrderPart>,
  jobs: ReadonlyArray<LoadJob>,
  machineRows: ReadonlyArray<LoadMachine>,
  today: string,
  extraDays: number,
  closed: ClosedDays = NO_CLOSED_DAYS,
  hoursGone = 0,
): OrderLeadTime {
  if (!Number.isInteger(extraDays) || extraDays < 0 || extraDays > MAX_EXTRA_DAYS)
    throw new RangeError(`extra days must be a whole number from 0 to ${MAX_EXTRA_DAYS}`);
  const base = schedule(jobs, machineRows, today, closed, hoursGone);
  const quantities: OrderLeadTime["quantities"] = [];
  const lines: LoadLine[] = [];
  const problems: string[] = [];
  for (const p of parts) {
    if (p.inputs.quantities.length === 0) {
      problems.push(`${p.partNumber}: no quantity`);
      continue;
    }
    const quantity = Math.max(...p.inputs.quantities);
    quantities.push({ partNumber: p.partNumber, quantity });
    lines.push({
      partNumber: p.partNumber,
      starts: startsFor(quantity, p.inputs.falloutBps),
      operations: p.inputs.operations,
    });
  }
  if (parts.length === 0) problems.push("the quote has no parts");
  problems.push(...lineProblems(lines, base.machines));
  const hours = round2(jobHours(lines));
  const none = {
    quantities,
    hours,
    machineDoneOn: null,
    machineDays: null,
    extraDays,
    totalDays: null,
    shipOn: null,
    text: null,
    closedDays: [],
  };
  if (problems.length > 0) return { ...none, problems: [...new Set(problems)] };
  const end = place(lines, base.machines, cloneTimeline(base.free));
  if (pastHorizon(end)) return { ...none, problems: [PAST_HORIZON] };
  const { day, workingDays } = finishDay(base.load.startOn, end, closed);
  const totalDays = workingDays + extraDays;
  const shipOn = addWorkingDays(day, extraDays, closed);
  return {
    quantities,
    hours,
    machineDoneOn: day,
    machineDays: workingDays,
    extraDays,
    totalDays,
    shipOn,
    text: weeksText(weeksAro(base.load.startOn, shipOn)),
    closedDays: closedBetween(today, shipOn, closed),
    problems: [],
  };
}
