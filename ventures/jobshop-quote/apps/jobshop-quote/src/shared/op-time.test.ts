// Time clock per operation: every figure below is worked by hand in the comment beside it.
import { describe, expect, it } from "vitest";
import {
  averagedClockedCycles,
  averagedJobs,
  type ClockedCycle,
  type ClockedJob,
  clockedCount,
  clockedCycle,
  entryMinutes,
  hoursText,
  type OpTimeEntry,
  type OpTimeLine,
  opTimeSummary,
  overPercent,
  withClockedCycles,
} from "./op-time";

const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 1, 14, 0); // 2026-12-01 14:00 UTC
const op = (label: string, setupMinutes: number, cycle: number | null) => ({
  machineId: "mill",
  label,
  setupMinutes,
  cycleMinutesPerPart: cycle,
});
// Bracket: 10 parts started. Op 10: 60 + 8 x 10 = 140 min. Op 20: 30 + 3 x 10 = 60 min.
// Op 30 (deburr): blank cycle time, so no quoted figure.
const bracket: OpTimeLine = {
  id: "l1",
  partNumber: "BRKT-1",
  operations: [op("Mill side 1", 60, 8), op("Mill side 2", 30, 3), op("Deburr", 0, null)],
  starts: 10,
};
// Spacer: quantity not known (several breaks, none saved), so nothing is quoted.
const spacer: OpTimeLine = {
  id: "l2",
  partNumber: "SPCR-2",
  operations: [op("Turn", 45, 2)],
  starts: null,
};
let seq = 0;
const entry = (lineId: string, o: number, from: number, to: number | null): OpTimeEntry => ({
  id: `e${++seq}`,
  lineId,
  op: o,
  userId: "u1",
  userName: "Sam",
  startedAt: T0 + from * MIN,
  endedAt: to === null ? null : T0 + to * MIN,
});

describe("op time", () => {
  it("lists every operation with its quoted minutes, clocked or not", () => {
    const s = opTimeSummary([bracket, spacer], [], T0);
    expect(s.rows.map((r) => [r.partNumber, r.op, r.quotedMinutes, r.actualMinutes])).toEqual([
      ["BRKT-1", 1, 140, 0],
      ["BRKT-1", 2, 60, 0],
      ["BRKT-1", 3, null, 0],
      ["SPCR-2", 1, null, 0],
    ]);
    expect(s.overPercent).toBeNull();
    expect(s.quotedMinutes).toBe(0);
  });

  it("adds closed stretches and counts a running clock up to now", () => {
    const now = T0 + 300 * MIN;
    const s = opTimeSummary(
      [bracket, spacer],
      [
        // Op 10: 0-90 and 120-200 = 90 + 80 = 170 min against 140 quoted: +21% (170/140 = 1.214).
        entry("l1", 1, 0, 90),
        entry("l1", 1, 120, 200),
        // Op 20: running since minute 255, now is 300: 45 min against 60 quoted: -25%.
        entry("l1", 2, 255, null),
        // Spacer: 30 min clocked, nothing quoted.
        entry("l2", 1, 200, 230),
      ],
      now,
    );
    const [op10, op20, op30, turn] = s.rows;
    expect(op10).toMatchObject({ actualMinutes: 170, overPercent: 21, entries: 2, running: 0 });
    expect(op20).toMatchObject({ actualMinutes: 45, overPercent: -25, entries: 1, running: 1 });
    expect(op30).toMatchObject({ actualMinutes: 0, overPercent: null, entries: 0 });
    expect(turn).toMatchObject({ actualMinutes: 30, quotedMinutes: null, overPercent: null });
    // Total over operations both quoted and clocked: (170 + 45) / (140 + 60) = 215 / 200: +8%.
    // The spacer's 30 min (nothing quoted) is left out, so it cannot skew the comparison.
    expect(s.actualMinutes).toBe(215);
    expect(s.quotedMinutes).toBe(200);
    expect(s.overPercent).toBe(8);
    expect(s.longRunning).toBe(0);
  });

  it("sets aside stretches on an operation the estimate no longer has", () => {
    // Op 4 of the bracket and a deleted line: neither is in the table.
    const s = opTimeSummary([bracket], [entry("l1", 4, 0, 10), entry("gone", 1, 0, 10)], T0);
    expect(s.orphanEntries).toBe(2);
    expect(s.rows.every((r) => r.actualMinutes === 0)).toBe(true);
  });

  it("flags a clock running more than 12 hours", () => {
    // Started 13 h before now: flagged; another started 11 h before: not.
    const now = T0 + 13 * 60 * MIN;
    const s = opTimeSummary(
      [bracket],
      [entry("l1", 1, 0, null), entry("l1", 2, 2 * 60, null)],
      now,
    );
    expect(s.longRunning).toBe(1);
    expect(s.rows[0]?.actualMinutes).toBe(780);
  });

  it("never counts negative time", () => {
    // A stretch whose end is before its start (a device clock off) is 0, not negative.
    expect(entryMinutes({ startedAt: T0, endedAt: T0 - 5 * MIN }, T0)).toBe(0);
    // A running clock whose start is after "now" (the same) is 0.
    expect(entryMinutes({ startedAt: T0 + MIN, endedAt: null }, T0)).toBe(0);
  });

  it("reads percent over only with both figures", () => {
    expect(overPercent(150, 100)).toBe(50);
    expect(overPercent(100, 100)).toBe(0);
    expect(overPercent(0, 100)).toBeNull();
    expect(overPercent(50, null)).toBeNull();
    expect(overPercent(50, 0)).toBeNull();
  });

  it("writes hours and minutes", () => {
    expect(hoursText(0)).toBe("0 min");
    expect(hoursText(45)).toBe("45 min");
    expect(hoursText(59.6)).toBe("1 h");
    expect(hoursText(125)).toBe("2 h 05 min");
    expect(hoursText(180)).toBe("3 h");
  });
});

describe("clocked cycle time for the next quote", () => {
  const row = (actualMinutes: number, running = 0, entries = 1) => ({
    actualMinutes,
    running,
    entries,
  });

  it("is (clocked - quoted setup) / parts started on a finished operation", () => {
    // Op 10: 60 min setup, 25 parts started, 4 h 15 min clocked: (255 - 60) / 25 = 7.8 min a part.
    expect(clockedCycle({ setupMinutes: 60 }, row(255), 25, true)).toEqual({
      cycleMinutesPerPart: 7.8,
      clockedMinutes: 255,
      starts: 25,
    });
    // Two decimals: (100 - 0) / 3 = 33.333... -> 33.33.
    expect(clockedCycle({ setupMinutes: 0 }, row(100), 3, true).cycleMinutesPerPart).toBe(33.33);
  });

  it("names why there is none", () => {
    const gap = (c: ClockedCycle) => (c.cycleMinutesPerPart === null ? c.gap : null);
    expect(gap(clockedCycle({ setupMinutes: 60 }, undefined, 25, true))).toBe("not-clocked");
    expect(gap(clockedCycle({ setupMinutes: 60 }, row(0, 0, 0), 25, true))).toBe("not-clocked");
    // A clock still running wins over "not done": the figure is still growing.
    expect(gap(clockedCycle({ setupMinutes: 60 }, row(255, 1), 25, false))).toBe("running");
    expect(gap(clockedCycle({ setupMinutes: 60 }, row(255), 25, false))).toBe("not-done");
    expect(gap(clockedCycle({ setupMinutes: 60 }, row(255), null, true))).toBe("no-quantity");
    // A blank setup: the clocked minutes cannot be split into setup and run.
    expect(gap(clockedCycle({ setupMinutes: null }, row(255), 25, true))).toBe("no-setup");
    // 50 min clocked against a 60 min setup: no positive cycle time to take.
    expect(gap(clockedCycle({ setupMinutes: 60 }, row(50), 25, true))).toBe("under-setup");
    expect(gap(clockedCycle({ setupMinutes: 60 }, row(60), 25, true))).toBe("under-setup");
  });

  it("replaces only the operations with a clocked figure, on a copy", () => {
    const inputs = {
      quantities: [10],
      operations: [
        { machineId: "m1", setupMinutes: 60, cycleMinutesPerPart: 8 },
        { machineId: "m2", setupMinutes: 30, cycleMinutesPerPart: 3 },
        { machineId: "m3", setupMinutes: 15, cycleMinutesPerPart: null },
      ],
    };
    const cycles: (ClockedCycle | null)[] = [
      { cycleMinutesPerPart: 7.8, clockedMinutes: 255, starts: 25 },
      { cycleMinutesPerPart: null, gap: "not-done" },
    ];
    const out = withClockedCycles(inputs, cycles);
    expect(out.operations.map((o) => o.cycleMinutesPerPart)).toEqual([7.8, 3, null]);
    expect(inputs.operations[0]?.cycleMinutesPerPart).toBe(8);
    expect(clockedCount(cycles)).toBe(1);
    expect(clockedCount([null])).toBe(0);
  });
});

describe("clocked cycle time averaged over won jobs", () => {
  const ok = (clockedMinutes: number, starts: number, setup: number): ClockedCycle => ({
    cycleMinutesPerPart: Math.round(((clockedMinutes - setup) * 100) / starts) / 100,
    clockedMinutes,
    starts,
  });
  const gap: ClockedCycle = { cycleMinutesPerPart: null, gap: "not-done" };
  const routing = [
    { machineId: "mill", setupMinutes: 60 },
    { machineId: "lathe", setupMinutes: 30 },
  ];
  const job = (
    lineId: string,
    cycles: (ClockedCycle | null)[],
    revision: string | null = "B",
    operations = routing,
  ): ClockedJob => ({ lineId, revision, operations, cycles });
  const target = { revision: "B", operations: [{ machineId: "mill" }, { machineId: "lathe" }] };

  it("pools run minutes over parts started, so the bigger job weighs more", () => {
    // Job 1: mill 255 min for 25 parts, setup 60: 195 min of run. Job 2: 660 min for 100, setup
    // 60: 600 min. Pooled: (195 + 600) / 125 = 6.36 min a part (a plain mean of 7.8 and 6.0
    // would say 6.9). Lathe clocked on job 1 only: (100 - 30) / 25 = 2.8.
    const a = averagedClockedCycles(target, [
      job("j1", [ok(255, 25, 60), ok(100, 25, 30)]),
      job("j2", [ok(660, 100, 60), gap]),
    ]);
    expect(a).toEqual([
      { cycleMinutesPerPart: 6.36, jobs: 2, starts: 125 },
      { cycleMinutesPerPart: 2.8, jobs: 1, starts: 25 },
    ]);
    expect(averagedJobs(a)).toBe(2);
  });

  it("pools only the same step on the same machine", () => {
    // Job 2 ran Op 10 on the lathe: a different process, left out of Op 10.
    const moved = [
      { machineId: "lathe", setupMinutes: 60 },
      { machineId: "lathe", setupMinutes: 30 },
    ];
    const a = averagedClockedCycles(target, [
      job("j1", [ok(255, 25, 60), null]),
      job("j2", [ok(660, 100, 60), null], "B", moved),
    ]);
    expect(a[0]).toEqual({ cycleMinutesPerPart: 7.8, jobs: 1, starts: 25 });
    expect(a[1]).toBeNull();
  });

  it("leaves out another revision, keeps a blank one", () => {
    // Rev A is a different drawing; a job with no revision may be the same part.
    const a = averagedClockedCycles(target, [
      job("j1", [ok(255, 25, 60), null], "A"),
      job("j2", [ok(660, 100, 60), null], null),
    ]);
    expect(a[0]).toEqual({ cycleMinutesPerPart: 6, jobs: 1, starts: 100 });
  });

  it("takes the newest MAX_AVERAGED_JOBS jobs that have a clocked operation", () => {
    // An unclocked job does not use up a place. Jobs 1-5 run 7 min a part (setup 60, 10 parts:
    // 130 min); job 6 ran 20 and is the oldest, so it is left out.
    const seven = ok(130, 10, 60);
    const jobs = [
      job("unclocked", [gap, gap]),
      ...["j1", "j2", "j3", "j4", "j5"].map((id) => job(id, [seven, null])),
      job("j6", [ok(260, 10, 60), null]),
    ];
    expect(averagedClockedCycles(target, jobs)[0]).toEqual({
      cycleMinutesPerPart: 7,
      jobs: 5,
      starts: 50,
    });
  });

  it("has nothing to offer when no job clocked the step", () => {
    const a = averagedClockedCycles(target, [job("j1", [gap, null])]);
    expect(a).toEqual([null, null]);
    expect(averagedJobs(a)).toBe(0);
    expect(clockedCount(a)).toBe(0);
    // A copy with no figures changes nothing.
    const inputs = { operations: [{ cycleMinutesPerPart: 8 }, { cycleMinutesPerPart: 3 }] };
    expect(withClockedCycles(inputs, a)).toEqual(inputs);
  });
});
