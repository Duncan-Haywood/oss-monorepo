import { describe, expect, it } from "vitest";
import type { ClockedCycle } from "./op-time";
import { routingClockedProposal, withRoutingClocked } from "./routing-clocked";

const op = (machineId: string, label: string, setupMinutes: number, cycle: number | null) => ({
  machineId,
  label,
  setupMinutes,
  cycleMinutesPerPart: cycle,
});
const ran = (c: number): ClockedCycle => ({ cycleMinutesPerPart: c, clockedMinutes: 1, starts: 1 });

describe("routingClockedProposal", () => {
  it("matches in order by machine and label, and proposes only real changes", () => {
    const routing = [op("mill", "Op 1", 60, 8), op("mill", "Op 2", 30, 3), op("saw", "", 5, 1)];
    // The line added a deburr on the bench between the two mill ops and dropped the saw.
    const line = [
      op("mill", " op  1 ", 60, 8),
      op("bench", "deburr", 0, 2),
      op("mill", "OP 2", 30, 3),
    ];
    const p = routingClockedProposal(routing, line, [ran(7.8), ran(2.5), ran(3)]);
    expect(p.changes).toBe(1);
    expect(p.rows.map((r) => [r.op, r.lineOp, r.clockedCycle, r.skip])).toEqual([
      [1, 1, 7.8, null],
      [2, 3, null, "same"],
      [3, null, null, "no-match"],
    ]);
  });

  it("never matches backwards, so two ops on one machine pair in order", () => {
    const routing = [op("mill", "", 10, 5), op("mill", "", 10, 6)];
    const line = [op("mill", "", 10, 5), op("mill", "", 10, 6)];
    const p = routingClockedProposal(routing, line, [ran(4), ran(9)]);
    expect(p.rows.map((r) => [r.lineOp, r.clockedCycle])).toEqual([
      [1, 4],
      [2, 9],
    ]);
    // A routing longer than the line: the extra op finds nothing after the last match.
    const q = routingClockedProposal([...routing, op("mill", "", 10, 7)], line, [ran(4), ran(9)]);
    expect(q.rows[2]?.skip).toBe("no-match");
  });

  it("says why a matched op has no figure, in the clock's own words", () => {
    const p = routingClockedProposal(
      [op("mill", "", 60, 8), op("lathe", "", 20, 2)],
      [op("mill", "", 60, 8), op("lathe", "", 20, 2)],
      [{ cycleMinutesPerPart: null, gap: "running" }],
    );
    expect(p.changes).toBe(0);
    expect(p.rows.map((r) => [r.skip, r.reason])).toEqual([
      ["no-clocked", "a clock is still running"],
      ["no-clocked", "not clocked"],
    ]);
  });

  it("fills a routing's blank cycle time", () => {
    const p = routingClockedProposal(
      [op("mill", "", 60, null)],
      [op("mill", "", 60, 8)],
      [ran(6.25)],
    );
    expect(p.rows[0]).toMatchObject({ routingCycle: null, clockedCycle: 6.25, skip: null });
  });
});

describe("withRoutingClocked", () => {
  it("changes only the proposed cycle times and never the caller's array", () => {
    const routing = [op("mill", "a", 60, 8), op("saw", "b", 5, 1)];
    const before = structuredClone(routing);
    const p = routingClockedProposal(routing, [op("mill", "a", 0, 0)], [ran(7.8)]);
    expect(withRoutingClocked(routing, p)).toEqual([
      op("mill", "a", 60, 7.8),
      op("saw", "b", 5, 1),
    ]);
    expect(routing).toEqual(before);
  });
});
