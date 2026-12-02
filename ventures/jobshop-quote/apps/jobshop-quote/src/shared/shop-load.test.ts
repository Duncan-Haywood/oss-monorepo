import { describe, expect, it } from "vitest";
import { emptyCostInputs } from "./costing";
import {
  addWorkingDays,
  book,
  closedBetween,
  earliestSlot,
  finishDay,
  firstWorkingDay,
  idleDays,
  type LeadTime,
  type LoadJob,
  type LoadMachine,
  leadTimes,
  leadTimeText,
  MAX_PLAN_WORKING_DAYS,
  normalShiftStart,
  orderLeadTime,
  PAST_HORIZON,
  shiftHoursGone,
  shopLoad,
  weeksAro,
} from "./shop-load";
import { zonedMinutesOfDay } from "./time-zone";

// 2026-11-30 is a Monday.
const MON = "2026-11-30";
const mill: LoadMachine = { id: "mill", name: "Haas VF-2", hoursPerDay: 8, active: true };
const lathe: LoadMachine = { id: "lathe", name: "Lathe", hoursPerDay: 16, active: true };
const op = (machineId: string, setupMinutes: number, cycle: number | null) => ({
  machineId,
  label: "",
  setupMinutes,
  cycleMinutesPerPart: cycle,
});

const job = (id: string, dueOn: string | null, lines: LoadJob["lines"], wonOn = "2026-11-20") => ({
  id,
  label: id,
  customer: "Acme",
  dueOn,
  wonOn,
  lines,
});

describe("working days", () => {
  it("starts on the next weekday and skips weekends", () => {
    expect(firstWorkingDay("2026-11-28")).toBe(MON); // Saturday
    expect(firstWorkingDay(MON)).toBe(MON);
    expect(addWorkingDays(MON, 4)).toBe("2026-12-04"); // Friday
    expect(addWorkingDays(MON, 5)).toBe("2026-12-07"); // next Monday
  });

  it("work ending exactly at a day's close finishes that day", () => {
    expect(finishDay(MON, 1)).toEqual({ day: MON, workingDays: 1 });
    expect(finishDay(MON, 1.01)).toEqual({ day: "2026-12-01", workingDays: 2 });
    expect(finishDay(MON, 0)).toEqual({ day: MON, workingDays: 1 });
  });
});

describe("shopLoad", () => {
  it("puts jobs on a machine by due date and flags a late one", () => {
    // A: 60 min setup + 100 × 4.2 min = 480 min = 8 h = 1 mill day, due Wednesday.
    // B: 120 + 50 × 9.6 = 600 min = 10 h = 1.25 days. Both are due Tuesday; B was won first.
    const a = job(
      "A",
      "2026-12-01",
      [{ partNumber: "A-1", starts: 100, operations: [op("mill", 60, 4.2)] }],
      "2026-11-21",
    );
    const b = job("B", "2026-12-01", [
      { partNumber: "B-1", starts: 50, operations: [op("mill", 120, 9.6)] },
    ]);
    const load = shopLoad([a, b], [mill], MON);
    expect(load.jobs.map((j) => j.id)).toEqual(["B", "A"]);
    // B ends at 1.25 days → day 2, Tuesday, on time. A ends at 2.25 → day 3, Wednesday, late.
    expect(load.jobs[0]).toMatchObject({
      finishOn: "2026-12-01",
      workingDays: 2,
      late: false,
      hours: 10,
    });
    expect(load.jobs[1]).toMatchObject({
      finishOn: "2026-12-02",
      workingDays: 3,
      late: true,
      hours: 8,
    });
    expect(load.machines[0]).toMatchObject({
      hours: 18,
      bookedDays: 2.25,
      bookedUntil: "2026-12-02",
      jobs: 2,
    });
  });

  it("waits for the part's previous operation and uses each machine's own hours", () => {
    // Lathe first: 16 h on a 16 h/day lathe = 1 day. Then the mill: 4 h on 8 h/day = 0.5 day,
    // starting when the lathe is done (1.0), so it ends at 1.5 → Tuesday.
    const j = job("J", null, [
      { partNumber: "P", starts: 10, operations: [op("lathe", 0, 96), op("mill", 0, 24)] },
    ]);
    const load = shopLoad([j], [mill, lathe], MON);
    expect(load.jobs[0]).toMatchObject({ finishOn: "2026-12-01", workingDays: 2 });
    const byId = Object.fromEntries(load.machines.map((m) => [m.id, m]));
    expect(byId.lathe).toMatchObject({ hours: 16, bookedDays: 1 });
    expect(byId.mill).toMatchObject({ hours: 4, bookedDays: 1.5 });
  });

  it("runs a job's parts independently", () => {
    const j = job("J", null, [
      { partNumber: "P1", starts: 1, operations: [op("mill", 480, 0)] },
      { partNumber: "P2", starts: 1, operations: [op("lathe", 480, 0)] },
    ]);
    // Mill: 8 h = 1 day; lathe: 8 h on 16 h/day = 0.5 day; both from 0. Job ends at 1.0.
    expect(shopLoad([j], [mill, lathe], MON).jobs[0]).toMatchObject({ workingDays: 1 });
  });

  it("never guesses: no hours per day, a blank cycle or a saved problem leaves the job off the plan", () => {
    const noHours = { ...mill, hoursPerDay: null };
    const j1 = job("J1", null, [{ partNumber: "P", starts: 1, operations: [op("mill", 60, 1)] }]);
    const j2 = job("J2", null, [
      { partNumber: "Q", starts: 1, operations: [op("lathe", 60, null)] },
    ]);
    const j3 = { ...job("J3", null, []), problems: ["Q-1003: enter the quantity ordered"] };
    const load = shopLoad([j1, j2, j3], [noHours, lathe], MON);
    expect(load.jobs.find((j) => j.id === "J1")?.problems).toEqual([
      "Haas VF-2: set its hours per day",
    ]);
    expect(load.jobs.find((j) => j.id === "J2")?.problems).toEqual([
      "Q: an operation with no cycle time",
    ]);
    expect(load.jobs.find((j) => j.id === "J3")?.finishOn).toBeNull();
    // Nothing unplanned takes capacity.
    expect(load.machines.every((m) => m.hours === 0 && m.bookedUntil === null)).toBe(true);
  });

  it("names a machine gone from the rate card", () => {
    const j = job("J", null, [{ partNumber: "P", starts: 1, operations: [op("gone", 0, 1)] }]);
    expect(shopLoad([j], [mill], MON).jobs[0]?.problems).toEqual([
      "P: a machine no longer on the rate card",
    ]);
  });
});

describe("leadTimes", () => {
  it("plans each quantity break behind every open job", () => {
    // Backlog: 2 mill days. The quote: 60 min setup + 4 min/part, at 3% fallout.
    const backlog = job("B", "2026-12-15", [
      { partNumber: "B", starts: 1, operations: [op("mill", 960, 0)] },
    ]);
    const inputs = {
      ...emptyCostInputs([10, 200]),
      falloutBps: 300,
      operations: [op("mill", 60, 4)],
    };
    const [small, big] = leadTimes(inputs, "NEW-1", [backlog], [mill], MON);
    // 10 → 11 starts: 60 + 44 = 104 min = 1.73 h → ends at 2.217 → day 3, Wednesday.
    expect(small).toMatchObject({
      quantity: 10,
      hours: 1.73,
      finishOn: "2026-12-02",
      workingDays: 3,
    });
    // 200 → 207 starts: 60 + 828 = 888 min = 14.8 h = 1.85 days → ends 3.85 → day 4, Thursday.
    expect(big).toMatchObject({ quantity: 200, finishOn: "2026-12-03", workingDays: 4 });
    expect(leadTimeText(big as LeadTime, MON)).toBe("1 week ARO");
    // The backlog's own plan is not moved by asking.
    expect(shopLoad([backlog], [mill], MON).machines[0]?.bookedDays).toBe(2);
  });

  it("says why a quote can't be given a date", () => {
    const inputs = { ...emptyCostInputs([5]), operations: [op("mill", 30, null)] };
    const [lt] = leadTimes(inputs, "NEW-2", [], [mill], MON);
    expect(lt).toMatchObject({
      finishOn: null,
      problems: ["NEW-2: an operation with no cycle time"],
    });
    expect(leadTimeText(lt as LeadTime, MON)).toBeNull();
  });
});

describe("orderLeadTime", () => {
  const part = (partNumber: string, quantities: number[], ops: ReturnType<typeof op>[]) => ({
    partNumber,
    inputs: { ...emptyCostInputs(quantities), operations: ops },
  });

  it("queues the quote's parts behind each other on a shared machine, at each part's largest break", () => {
    // Backlog: 1 mill day. Part A: 480 min at its largest break; part B: 480 min. Each alone would
    // be done day 2; together on the one mill, day 3 (Wednesday).
    const backlog = job("B", "2026-12-15", [
      { partNumber: "B", starts: 1, operations: [op("mill", 480, 0)] },
    ]);
    const a = part("A", [10, 40], [op("mill", 0, 12)]); // 40 x 12 = 480 min
    const b = part("B-2", [80], [op("mill", 0, 6)]); // 80 x 6 = 480 min
    const alone = leadTimes(a.inputs, "A", [backlog], [mill], MON);
    expect(alone[1]).toMatchObject({ quantity: 40, workingDays: 2 });
    const order = orderLeadTime([a, b], [backlog], [mill], MON, 0);
    expect(order).toMatchObject({
      quantities: [
        { partNumber: "A", quantity: 40 },
        { partNumber: "B-2", quantity: 80 },
      ],
      hours: 16,
      machineDoneOn: "2026-12-02",
      machineDays: 3,
      totalDays: 3,
      shipOn: "2026-12-02",
      text: "1 week ARO",
      problems: [],
    });
  });

  it("adds the estimator's days for finishing and shipping over the weekend", () => {
    const a = part("A", [40], [op("mill", 0, 12)]); // one mill day: done Monday
    const order = orderLeadTime([a], [], [mill], MON, 7);
    // Monday + 7 working days = Wednesday of the next week; 8 working days = 2 weeks.
    expect(order).toMatchObject({
      machineDoneOn: MON,
      machineDays: 1,
      extraDays: 7,
      totalDays: 8,
      shipOn: "2026-12-09",
      text: "2 weeks ARO",
    });
  });

  it("parts on different machines run side by side", () => {
    const a = part("A", [40], [op("mill", 0, 12)]); // 1 mill day
    const b = part("B", [80], [op("lathe", 0, 12)]); // 16 h on a 16 h lathe: 1 day
    expect(orderLeadTime([a, b], [], [mill, lathe], MON, 0).machineDays).toBe(1);
  });

  it("never guesses: any part that can't be planned leaves the order without a date", () => {
    const a = part("A", [40], [op("mill", 0, 12)]);
    const blank = part("NEW-2", [5], [op("mill", 30, null)]);
    const noHours = part("C", [5], [op("saw", 5, 1)]);
    const saw: LoadMachine = { id: "saw", name: "Saw", hoursPerDay: null, active: true };
    const order = orderLeadTime([a, blank, noHours], [], [mill, saw], MON, 3);
    expect(order).toMatchObject({ machineDoneOn: null, shipOn: null, text: null });
    expect(order.problems).toEqual([
      "NEW-2: an operation with no cycle time",
      "Saw: set its hours per day",
    ]);
    expect(orderLeadTime([], [], [mill], MON, 0).problems).toEqual(["the quote has no parts"]);
  });

  it("refuses extra days that are not a whole number from 0 to 60", () => {
    const a = part("A", [40], [op("mill", 0, 12)]);
    for (const bad of [-1, 1.5, 61, Number.NaN])
      expect(() => orderLeadTime([a], [], [mill], MON, bad)).toThrow(RangeError);
  });
});

describe("planning horizon", () => {
  // The schema's largest line: 1,000,000 parts × 100,000 min on a machine run 0.5 h a day is about
  // 3.3 billion working days. Counting to it day by day hung the page for minutes (red team,
  // 2026-12-01); past ten years the plan says why instead of giving a date.
  const slow: LoadMachine = { id: "slow", name: "Manual mill", hoursPerDay: 0.5, active: true };
  const huge = [op("slow", 0, 100_000)];

  it("refuses a date past the horizon for a quote, quickly", () => {
    const t = Date.now();
    const inputs = { ...emptyCostInputs([1_000_000]), operations: huge };
    const [lt] = leadTimes(inputs, "TYPO-1", [], [slow], MON);
    expect(lt).toMatchObject({ finishOn: null, workingDays: null, problems: [PAST_HORIZON] });
    const order = orderLeadTime([{ partNumber: "TYPO-1", inputs }], [], [slow], MON, 5);
    expect(order).toMatchObject({ machineDoneOn: null, shipOn: null, text: null });
    expect(order.problems).toEqual([PAST_HORIZON]);
    expect(Date.now() - t).toBeLessThan(1000);
  });

  it("keeps a typo job off the machines so later jobs still get dates", () => {
    const typo = job("T", "2026-12-01", [
      { partNumber: "T-1", starts: 1_000_000, operations: huge },
    ]);
    const next = job("N", "2026-12-15", [
      { partNumber: "N-1", starts: 1, operations: [op("slow", 30, 0)] },
    ]);
    const load = shopLoad([typo, next], [slow], MON);
    expect(load.jobs[0]).toMatchObject({ id: "T", finishOn: null, problems: [PAST_HORIZON] });
    expect(load.jobs[1]).toMatchObject({ id: "N", finishOn: MON, workingDays: 1, problems: [] });
    expect(load.machines[0]).toMatchObject({ bookedDays: 1, hours: 0.5 });
  });

  it("still dates work right up to the horizon", () => {
    // 2,600 days × 8 h on the mill, exactly at the horizon: planned, not refused.
    const inputs = {
      ...emptyCostInputs([1]),
      operations: [op("mill", MAX_PLAN_WORKING_DAYS * 480, 0)],
    };
    const [lt] = leadTimes(inputs, "BIG", [], [mill], MON);
    expect(lt).toMatchObject({ workingDays: MAX_PLAN_WORKING_DAYS, problems: [] });
    expect(lt?.finishOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe("days the shop is closed", () => {
  // 2026: Thanksgiving Thu 11-26, the day after 11-27; Christmas Fri 12-25; New Year Fri 2027-01-01.
  const winter = new Set(["2026-11-26", "2026-11-27", "2026-12-24", "2026-12-25", "2027-01-01"]);

  it("skips them like a weekend when counting working days", () => {
    expect(firstWorkingDay("2026-11-26", winter)).toBe(MON); // Thu holiday, Fri, weekend → Mon
    expect(addWorkingDays("2026-12-21", 3, winter)).toBe("2026-12-28"); // Mon + 3 past Thu, Fri
    expect(finishDay("2026-12-21", 4.5, winter)).toEqual({ day: "2026-12-29", workingDays: 5 });
    // A weekend day in the list changes nothing.
    expect(addWorkingDays(MON, 5, new Set(["2026-12-05"]))).toBe("2026-12-07");
  });

  it("lists the closed weekdays a promise spans", () => {
    expect(closedBetween("2026-12-21", "2027-01-04", winter)).toEqual([
      "2026-12-24",
      "2026-12-25",
      "2027-01-01",
    ]);
    expect(closedBetween(MON, "2026-12-04", winter)).toEqual([]);
    // Both ends are included: a promise that lands on a closed day counts it.
    expect(closedBetween("2026-12-24", "2026-12-25", winter)).toEqual(["2026-12-24", "2026-12-25"]);
  });

  it("weeks ARO equal working days over 5 when nothing is closed, from any start", () => {
    for (const start of ["2026-11-30", "2026-12-02", "2026-12-04"])
      for (let w = 1; w <= 40; w += 1)
        expect(weeksAro(start, addWorkingDays(start, w - 1))).toBe(Math.ceil(w / 5));
  });

  it("moves a machine's booked day and a quote's ship date past the holidays", () => {
    // Monday 2026-12-21: three mill days of backlog would be done Wednesday; with the 24th and 25th
    // closed, the order behind it (one more day) runs Monday the 28th.
    const today = "2026-12-21";
    const backlog = job("B", "2027-01-15", [
      { partNumber: "B", starts: 1, operations: [op("mill", 3 * 480, 0)] },
    ]);
    expect(shopLoad([backlog], [mill], today, winter).machines[0]?.bookedUntil).toBe("2026-12-23");
    const a = {
      partNumber: "A",
      inputs: { ...emptyCostInputs([40]), operations: [op("mill", 0, 12)] },
    };
    const plain = orderLeadTime([a], [backlog], [mill], today, 5);
    expect(plain).toMatchObject({ machineDoneOn: "2026-12-24", shipOn: "2026-12-31" });
    expect(plain.closedDays).toEqual([]);
    const closed = orderLeadTime([a], [backlog], [mill], today, 5, winter);
    expect(closed).toMatchObject({
      machineDoneOn: "2026-12-28",
      machineDays: 4,
      totalDays: 9,
      shipOn: "2027-01-05",
      text: "3 weeks ARO",
      closedDays: ["2026-12-24", "2026-12-25", "2027-01-01"],
    });
    // Without the holidays the same 9 working days would read 2 weeks.
    expect(plain.text).toBe("2 weeks ARO");
    const [lt] = leadTimes(a.inputs, "A", [backlog], [mill], today, winter);
    expect(lt?.finishOn).toBe("2026-12-28");
  });
});

describe("operations done", () => {
  // 8 h on the mill (60 + 100 x 4.2 min), then 8 h on the 16 h/day lathe (0 + 100 x 4.8 min).
  const twoOps = (doneOps?: number): LoadJob["lines"][number] => ({
    partNumber: "BRK-1",
    starts: 100,
    operations: [op("mill", 60, 4.2), op("lathe", 0, 4.8)],
    doneOps,
  });

  it("plans only the operations not done, and the next one can start today", () => {
    const full = shopLoad([job("J1", null, [twoOps()])], [mill, lathe], MON);
    // Mill day 1 (0 to 1), then the lathe's 8 h is half a lathe day: 1 to 1.5, done on day 2.
    expect(full.jobs[0]).toMatchObject({ hours: 16, workingDays: 2, opsDone: 0, opsTotal: 2 });
    const milled = shopLoad([job("J1", null, [twoOps(1)])], [mill, lathe], MON);
    expect(milled.jobs[0]).toMatchObject({
      hours: 8,
      workingDays: 1,
      finishOn: MON,
      opsDone: 1,
      opsTotal: 2,
      machineWorkDone: false,
    });
    // The mill is free: nothing of this job is booked on it.
    expect(milled.machines.find((m) => m.id === "mill")).toMatchObject({ hours: 0, jobs: 0 });
    expect(milled.machines.find((m) => m.id === "lathe")).toMatchObject({ hours: 8, jobs: 1 });
  });

  it("a job with every operation done takes no machine time and is not late", () => {
    const load = shopLoad(
      [job("DONE", "2026-11-01", [twoOps(2)]), job("NEXT", null, [twoOps()])],
      [mill, lathe],
      MON,
    );
    expect(load.jobs[0]).toMatchObject({
      id: "DONE",
      machineWorkDone: true,
      finishOn: null,
      workingDays: 0,
      hours: 0,
      late: false,
      problems: [],
    });
    // The next job runs as if the finished one were not there.
    expect(load.jobs[1]).toMatchObject({ id: "NEXT", workingDays: 2 });
  });

  it("a done count past the operations reads as all, a negative one as none", () => {
    expect(shopLoad([job("J", null, [twoOps(9)])], [mill, lathe], MON).jobs[0]).toMatchObject({
      machineWorkDone: true,
      opsDone: 2,
    });
    expect(shopLoad([job("J", null, [twoOps(-1)])], [mill, lathe], MON).jobs[0]).toMatchObject({
      hours: 16,
      opsDone: 0,
    });
  });

  it("a finished operation's blank cycle time or missing machine no longer blocks the plan", () => {
    const line: LoadJob["lines"][number] = {
      partNumber: "P",
      starts: 10,
      operations: [op("gone", 0, null), op("lathe", 0, 48)],
      doneOps: 1,
    };
    const load = shopLoad([job("J", null, [line])], [lathe], MON);
    // 10 x 48 min = 8 h on the 16 h lathe: half a day.
    expect(load.jobs[0]).toMatchObject({ problems: [], hours: 8, workingDays: 1 });
    // Not done, the same operation still stops the plan.
    const blocked = shopLoad([job("J", null, [{ ...line, doneOps: 0 }])], [lathe], MON);
    expect(blocked.jobs[0]?.problems).toEqual([
      "P: a machine no longer on the rate card",
      "P: an operation with no cycle time",
    ]);
  });

  it("a new quote's lead time moves up once the backlog's operations are done", () => {
    const inputs = {
      ...emptyCostInputs(),
      quantities: [100],
      operations: [op("mill", 60, 4.2)],
    };
    const behind = (doneOps?: number) =>
      leadTimes(inputs, "NEW", [job("J1", null, [twoOps(doneOps)])], [mill, lathe], MON)[0];
    expect(behind()?.workingDays).toBe(2);
    expect(behind(1)?.workingDays).toBe(1);
  });
});

describe("time clocked on operations under way", () => {
  // Op 1: 8 h on the mill (60 + 100 x 4.2 min); op 2: 8 h on the 16 h/day lathe (100 x 4.8 min).
  const line = (
    clockedMinutes?: Record<number, number>,
    doneOps = 0,
  ): LoadJob["lines"][number] => ({
    partNumber: "BRK-1",
    starts: 100,
    operations: [op("mill", 60, 4.2), op("lathe", 0, 4.8)],
    doneOps,
    clockedMinutes,
  });

  it("books an operation's quoted time less the time clocked on it", () => {
    // 6 h of the mill's 8 h clocked: 2 h left (a quarter mill day), then the lathe's half day.
    const load = shopLoad([job("J", null, [line({ 1: 360 })])], [mill, lathe], MON);
    expect(load.jobs[0]).toMatchObject({
      hours: 10,
      clockedHours: 6,
      opsPastQuote: 0,
      workingDays: 1,
      finishOn: MON,
    });
    expect(load.machines.find((m) => m.id === "mill")).toMatchObject({
      hours: 2,
      bookedDays: 0.25,
      jobs: 1,
    });
    // Nothing clocked: the whole quote, as before.
    expect(shopLoad([job("J", null, [line()])], [mill, lathe], MON).jobs[0]).toMatchObject({
      hours: 16,
      clockedHours: 0,
      workingDays: 2,
    });
  });

  it("an operation clocked past its quote counts nothing left and is flagged", () => {
    // 9 h clocked on an 8 h operation: no mill time left, only the lathe's 8 h.
    const load = shopLoad([job("J", null, [line({ 1: 540 })])], [mill, lathe], MON);
    expect(load.jobs[0]).toMatchObject({ hours: 8, clockedHours: 8, opsPastQuote: 1 });
    expect(load.machines.find((m) => m.id === "mill")).toMatchObject({ hours: 0, jobs: 1 });
  });

  it("ignores time on operations already marked done, and odd figures", () => {
    // Op 1 done: its clocked time changes nothing; op 2 has 2 h of its 8 h clocked.
    const done = shopLoad([job("J", null, [line({ 1: 480, 2: 120 }, 1)])], [mill, lathe], MON);
    expect(done.jobs[0]).toMatchObject({ hours: 6, clockedHours: 2, opsPastQuote: 0 });
    const odd = shopLoad(
      [job("J", null, [line({ 1: -30, 2: Number.NaN, 7: 600 })])],
      [mill, lathe],
      MON,
    );
    expect(odd.jobs[0]).toMatchObject({ hours: 16, clockedHours: 0 });
  });

  it("a blank cycle time is still a problem, clocked or not", () => {
    const blank: LoadJob["lines"][number] = {
      partNumber: "P",
      starts: 10,
      operations: [op("lathe", 0, null)],
      clockedMinutes: { 1: 30 },
    };
    const load = shopLoad([job("J", null, [blank])], [lathe], MON);
    expect(load.jobs[0]?.problems).toEqual(["P: an operation with no cycle time"]);
    expect(load.jobs[0]).toMatchObject({ clockedHours: 0 });
  });

  it("a new quote's lead time moves up as the backlog's clocked time grows", () => {
    const inputs = { ...emptyCostInputs(), quantities: [100], operations: [op("mill", 60, 4.2)] };
    const behind = (clocked?: Record<number, number>) =>
      leadTimes(inputs, "NEW", [job("J1", null, [line(clocked)])], [mill, lathe], MON)[0];
    expect(behind()?.workingDays).toBe(2);
    // The job's 8 h mill op, then the new one's 8 h: done on day 2. 4 h clocked: 0.5 to 1.5, still
    // day 2. All 8 h clocked: the new one runs 0 to 1, day 1.
    expect(behind({ 1: 240 })?.workingDays).toBe(2);
    expect(behind({ 1: 480 })?.workingDays).toBe(1);
  });
});

describe("an operation in the machine now goes on it first", () => {
  // Op 1: 8 h on the mill (60 + 100 x 4.2 min); op 2: 8 h on the 16 h/day lathe (100 x 4.8 min).
  const line = (over: Partial<LoadJob["lines"][number]> = {}): LoadJob["lines"][number] => ({
    partNumber: "BRK-1",
    starts: 100,
    operations: [op("mill", 60, 4.2), op("lathe", 0, 4.8)],
    ...over,
  });
  const WED = "2026-12-02";

  it("a running clock on the next operation puts it ahead of a job due earlier", () => {
    const early = job("J1", "2026-12-02", [line()]);
    // Due later, but 2 h into its 8 h mill op with the clock running: 6 h left, in the mill now.
    const running = job("J2", "2026-12-10", [
      line({ clockedMinutes: { 1: 120 }, runningOps: [1] }),
    ]);
    const load = shopLoad([early, running], [mill, lathe], MON);
    // J2's mill 0 to 0.75, then J1's mill 0.75 to 1.75 and lathe to 2.25: day 3.
    expect(load.jobs.find((j) => j.id === "J1")).toMatchObject({
      finishOn: WED,
      workingDays: 3,
      opsOnMachineNow: 0,
    });
    // J2's lathe op is ready at 0.75 and the lathe is idle until J1's op at 1.75, so it runs in
    // that gap: 0.75 to 1.25, day 2 (it takes nothing from J1).
    expect(load.jobs.find((j) => j.id === "J2")).toMatchObject({
      finishOn: "2026-12-01",
      workingDays: 2,
      opsOnMachineNow: 1,
      hours: 14,
    });
    expect(load.machines.find((m) => m.id === "mill")).toMatchObject({
      hours: 14,
      bookedDays: 1.75,
      jobs: 2,
    });
    // The same clock stopped: due-date order as before (J1 first, done on day 2).
    const stopped = shopLoad(
      [early, job("J2", "2026-12-10", [line({ clockedMinutes: { 1: 120 } })])],
      [mill, lathe],
      MON,
    );
    expect(stopped.jobs.find((j) => j.id === "J1")).toMatchObject({ workingDays: 2 });
    expect(stopped.jobs.find((j) => j.id === "J2")).toMatchObject({ opsOnMachineNow: 0 });
  });

  it("only the part's next operation counts as in the machine", () => {
    const early = job("J1", "2026-12-02", [line()]);
    // A clock on op 2 while op 1 is not marked done: not read as the lathe being busy.
    const skipped = job("J2", "2026-12-10", [line({ runningOps: [2] })]);
    const load = shopLoad([early, skipped], [mill, lathe], MON);
    expect(load.jobs.find((j) => j.id === "J2")).toMatchObject({ opsOnMachineNow: 0 });
    expect(load.jobs.find((j) => j.id === "J1")).toMatchObject({ workingDays: 2 });
    // Op 1 marked done and the clock on op 2: that one is in the lathe now.
    const onLathe = job("J2", "2026-12-10", [line({ doneOps: 1, runningOps: [2] })]);
    const lathed = shopLoad([early, onLathe], [mill, lathe], MON);
    expect(lathed.jobs.find((j) => j.id === "J2")).toMatchObject({
      opsOnMachineNow: 1,
      workingDays: 1,
    });
    // J1's lathe op waits for J2's: mill 0 to 1, lathe 1 to 1.5 (the lathe was free at 0.5).
    expect(lathed.jobs.find((j) => j.id === "J1")).toMatchObject({ workingDays: 2 });
    // Every operation done: nothing in the machine, whatever the clock says.
    const done = job("J3", null, [line({ doneOps: 2, runningOps: [2] })]);
    expect(shopLoad([done], [mill, lathe], MON).jobs[0]).toMatchObject({
      opsOnMachineNow: 0,
      machineWorkDone: true,
    });
  });

  it("a job that can't be planned holds no machine", () => {
    const noHours: LoadMachine = { ...mill, hoursPerDay: null };
    const load = shopLoad([job("J2", null, [line({ runningOps: [1] })])], [noHours, lathe], MON);
    expect(load.jobs[0]).toMatchObject({ opsOnMachineNow: 0, finishOn: null });
  });

  it("two jobs in the same machine go on it in due-date order", () => {
    const a = job("A", "2026-12-20", [line({ clockedMinutes: { 1: 240 }, runningOps: [1] })]);
    const b = job("B", "2026-12-05", [line({ clockedMinutes: { 1: 360 }, runningOps: [1] })]);
    const load = shopLoad([a, b], [mill, lathe], MON);
    // B (due first) 0 to 0.25, A 0.25 to 0.75; both lathes after: B 0.25 to 0.75, A 0.75 to 1.25.
    expect(load.jobs.find((j) => j.id === "B")).toMatchObject({ workingDays: 1 });
    expect(load.jobs.find((j) => j.id === "A")).toMatchObject({ workingDays: 2 });
    expect(load.machines.find((m) => m.id === "mill")).toMatchObject({ bookedDays: 0.75 });
  });

  it("a new quote's lead time waits for what is in the machine", () => {
    const inputs = { ...emptyCostInputs(), quantities: [100], operations: [op("mill", 60, 4.2)] };
    const lt = leadTimes(
      inputs,
      "NEW",
      [job("J", null, [line({ runningOps: [1] })])],
      [mill, lathe],
      MON,
    )[0];
    expect(lt?.workingDays).toBe(2);
  });
});

describe("idle stretches on a machine are filled", () => {
  // Mill 8 h/day, lathe 16 h/day (as above).
  it("finds the first idle stretch long enough, else the end", () => {
    const runs: Array<[number, number]> = [
      [0, 1],
      [1.5, 2],
      [3, 4],
    ];
    expect(earliestSlot(runs, 0, 0.5)).toBe(1); // 1 to 1.5 fits exactly
    expect(earliestSlot(runs, 0, 0.6)).toBe(2); // the 2 to 3 stretch
    expect(earliestSlot(runs, 2.5, 0.6)).toBe(4); // ready too late for that one
    expect(earliestSlot(runs, 0, 2)).toBe(4);
    expect(earliestSlot([], 0.3, 1)).toBe(0.3);
    expect(idleDays(runs)).toBeCloseTo(1.5);
    expect(idleDays([[0.5, 1]])).toBeCloseTo(0.5);
  });

  it("books runs in order and ignores a zero-length one", () => {
    const t = new Map<string, Array<[number, number]>>();
    book(t, "m", 2, 3);
    book(t, "m", 0, 1);
    book(t, "m", 1, 1);
    expect(t.get("m")).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });

  // J1 (due first): 16 h on the lathe (1 day), then 8 h on the mill (1 day): the mill idles day 1.
  const j1 = job("J1", "2026-12-02", [
    { partNumber: "SHAFT", starts: 100, operations: [op("lathe", 0, 9.6), op("mill", 60, 4.2)] },
  ]);
  // J2 (due later): 4 h on the mill alone (0.5 day).
  const j2 = job("J2", "2026-12-10", [
    { partNumber: "PLATE", starts: 100, operations: [op("mill", 0, 2.4)] },
  ]);

  it("a later job's operation runs while the machine waits for an earlier job's part", () => {
    const load = shopLoad([j1, j2], [mill, lathe], MON);
    // J2's mill op fits 0 to 0.5 while J1's shaft is on the lathe; J1's mill op still 1 to 2.
    expect(load.jobs.find((j) => j.id === "J2")).toMatchObject({ workingDays: 1, finishOn: MON });
    expect(load.jobs.find((j) => j.id === "J1")).toMatchObject({ workingDays: 2 });
    expect(load.machines.find((m) => m.id === "mill")).toMatchObject({
      hours: 12,
      bookedDays: 2,
      idleHours: 4,
    });
  });

  it("no job due earlier finishes later for a fill", () => {
    const alone = shopLoad([j1], [mill, lathe], MON).jobs[0];
    const both = shopLoad([j1, j2], [mill, lathe], MON).jobs.find((j) => j.id === "J1");
    expect(both?.finishOn).toBe(alone?.finishOn);
  });

  it("an operation too long for the idle stretch waits for the end, never splits", () => {
    // 12 h on the mill (1.5 days) does not fit the 1-day stretch: after J1, 2 to 3.5, day 4.
    const long = job("J3", "2026-12-10", [
      { partNumber: "BASE", starts: 100, operations: [op("mill", 0, 7.2)] },
    ]);
    const load = shopLoad([j1, long], [mill, lathe], MON);
    expect(load.jobs.find((j) => j.id === "J3")).toMatchObject({ workingDays: 4 });
    expect(load.machines.find((m) => m.id === "mill")).toMatchObject({ idleHours: 8 });
  });

  it("a part not ready by the idle stretch does not use it", () => {
    // J4's mill op follows 1.5 lathe days of its own, queued behind J1's lathe op (lathe 1 to 2.5):
    // ready at 2.5, after the mill's stretch, so it runs after J1's mill op: 2.5 to 3, day 3.
    const late = job("J4", "2026-12-10", [
      {
        partNumber: "PIN",
        starts: 100,
        operations: [op("lathe", 0, 14.4), op("mill", 0, 2.4)],
      },
    ]);
    const load = shopLoad([j1, late], [mill, lathe], MON);
    expect(load.jobs.find((j) => j.id === "J4")).toMatchObject({ workingDays: 3 });
  });

  it("the hours of today already past are not an idle stretch", () => {
    // At 11:00 (4 h gone on every machine): J1's lathe 0.25 to 1.25, its mill 1.25 to 2.25; the
    // mill's gone half day is not idle, so J2's 4 h go 0.5 to 1 and the mill idles 1 to 1.25 (2 h).
    const load = shopLoad([j1, j2], [mill, lathe], MON, undefined, 4);
    expect(load.jobs.find((j) => j.id === "J2")).toMatchObject({ workingDays: 1, finishOn: MON });
    expect(load.jobs.find((j) => j.id === "J1")).toMatchObject({ workingDays: 3 });
    expect(load.machines.find((m) => m.id === "mill")).toMatchObject({
      hours: 12,
      bookedDays: 1.75,
      idleHours: 2,
    });
  });

  it("a new quote's lead time uses the idle stretch", () => {
    const inputs = { ...emptyCostInputs(), quantities: [100], operations: [op("mill", 0, 2.4)] };
    // Behind J1 alone the mill is idle on day 1, so a 4 h job is done on Monday.
    expect(leadTimes(inputs, "NEW", [j1], [mill, lathe], MON)[0]).toMatchObject({
      workingDays: 1,
      finishOn: MON,
    });
    const order = orderLeadTime([{ partNumber: "NEW", inputs }], [j1], [mill, lathe], MON, 0);
    expect(order).toMatchObject({ machineDays: 1, machineDoneOn: MON });
  });
});

describe("the hours of today already past (shift start)", () => {
  it("reads the shift start against the shop's clock", () => {
    expect(shiftHoursGone("07:00", 11 * 60)).toBe(4);
    expect(shiftHoursGone("6:30", 7 * 60)).toBe(0.5);
    expect(shiftHoursGone("07:00", 6 * 60)).toBe(0); // before the shift
    expect(shiftHoursGone(null, 11 * 60)).toBe(0); // not set: today in full, as before
    expect(shiftHoursGone("7am", 11 * 60)).toBe(0);
    expect(shiftHoursGone("24:00", 11 * 60)).toBe(0);
    expect(normalShiftStart(" 6:30 ")).toBe("06:30");
    expect(normalShiftStart("06:60")).toBeNull();
  });

  it("reads the wall clock in the shop's time zone", () => {
    const at = Date.parse("2026-12-01T15:30:00Z");
    expect(zonedMinutesOfDay(at, "America/Chicago")).toBe(9 * 60 + 30); // CST, UTC-6
    expect(zonedMinutesOfDay(at, null)).toBe(15 * 60 + 30);
    expect(zonedMinutesOfDay(Date.parse("2026-12-01T06:05:00Z"), "UTC")).toBe(6 * 60 + 5);
  });

  // 8 h on the mill: 60 + 105 × 4 = 480 min.
  const eight = (id: string, dueOn: string | null = "2026-12-04") =>
    job(id, dueOn, [{ partNumber: `${id}-1`, starts: 105, operations: [op("mill", 60, 4)] }]);

  it("starts work planned now after the hours already past, per machine", () => {
    const before = shopLoad([eight("A")], [mill, lathe], MON);
    expect(before.jobs[0]).toMatchObject({ finishOn: MON, workingDays: 1 });
    expect(before.hoursGone).toBe(0);
    // 4 h of an 8 h mill day gone at 11:00: half the day; the 8 h job ends at 1.5 days, Tuesday.
    const at11 = shopLoad([eight("A")], [mill, lathe], MON, undefined, 4);
    expect(at11.hoursGone).toBe(4);
    expect(at11.jobs[0]).toMatchObject({ finishOn: "2026-12-01", workingDays: 2 });
    const m = at11.machines.find((x) => x.id === "mill");
    // Booked days are the work on it from now, not the hours already past.
    expect(m).toMatchObject({ hours: 8, bookedDays: 1, bookedUntil: "2026-12-01" });
    // The lathe has no work: still free, though a quarter of its 16 h day is gone.
    expect(at11.machines.find((x) => x.id === "lathe")).toMatchObject({
      bookedDays: 0,
      bookedUntil: null,
    });
  });

  it("a machine that runs longer keeps part of today", () => {
    // 12 h on the 16 h lathe at 11:00 with a 7:00 start: 4 h gone, 12 h left, done today.
    const lj = job("L", null, [
      { partNumber: "L-1", starts: 100, operations: [op("lathe", 120, 6)] },
    ]);
    expect(shopLoad([lj], [lathe], MON, undefined, 4).jobs[0]).toMatchObject({
      finishOn: MON,
      workingDays: 1,
    });
    expect(shopLoad([lj], [lathe], MON, undefined, 5).jobs[0]).toMatchObject({
      finishOn: "2026-12-01",
    });
  });

  it("after the shift has ended, nothing is left today", () => {
    const one = job("S", null, [
      { partNumber: "S-1", starts: 1, operations: [op("mill", 30, 30)] },
    ]);
    // 1 h job, 1 h of the 8 h day left at 7 h gone: done today; past the shift, tomorrow.
    expect(shopLoad([one], [mill], MON, undefined, 7).jobs[0]?.finishOn).toBe(MON);
    expect(shopLoad([one], [mill], MON, undefined, 10).jobs[0]).toMatchObject({
      finishOn: "2026-12-01",
      workingDays: 2,
    });
  });

  it("on a day the shop is closed the plan starts at the next working day's start", () => {
    const sat = shopLoad([eight("A")], [mill], "2026-11-28", undefined, 4);
    expect(sat.hoursGone).toBe(0);
    expect(sat.jobs[0]).toMatchObject({ finishOn: MON, workingDays: 1 });
    const holiday = shopLoad([eight("A")], [mill], MON, new Set([MON]), 4);
    expect(holiday.jobs[0]).toMatchObject({ finishOn: "2026-12-01", workingDays: 1 });
  });

  it("an operation in the machine now starts from now too", () => {
    const running = job("R", "2026-12-10", [
      {
        partNumber: "R-1",
        starts: 105,
        operations: [op("mill", 60, 4)],
        clockedMinutes: { 1: 120 },
        runningOps: [1],
      },
    ]);
    // 6 h left on it, from 11:00 (half the mill day gone): ends at 1.25 days.
    const load = shopLoad([running, eight("A", "2026-12-01")], [mill], MON, undefined, 4);
    expect(load.jobs.find((j) => j.id === "R")).toMatchObject({ finishOn: "2026-12-01" });
    // A queues behind it: 1.25 + 1 = 2.25 days, Wednesday.
    expect(load.jobs.find((j) => j.id === "A")).toMatchObject({ finishOn: "2026-12-02" });
  });

  it("moves a new quote's lead time and the whole order's", () => {
    const inputs = {
      ...emptyCostInputs(),
      quantities: [105],
      operations: [op("mill", 60, 4)],
    };
    expect(leadTimes(inputs, "Q-1", [], [mill], MON)[0]?.finishOn).toBe(MON);
    expect(leadTimes(inputs, "Q-1", [], [mill], MON, undefined, 4)[0]?.finishOn).toBe("2026-12-01");
    const parts = [{ partNumber: "Q-1", inputs }];
    expect(orderLeadTime(parts, [], [mill], MON, 0)?.machineDoneOn).toBe(MON);
    expect(orderLeadTime(parts, [], [mill], MON, 0, undefined, 4)?.machineDoneOn).toBe(
      "2026-12-01",
    );
  });
});
