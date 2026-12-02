// A takeoff plan kept on an estimate re-runs in the browser (src/client/lib/takeoff-plan.ts) through
// the copied takeoff modules: the lines are the ones the estimate import reads from the takeoff's
// own material list CSV, and a revised plan (a longer wall) shows up as changed lines when compared
// with the bid (src/shared/takeoff-revision.ts).
import type { EstimateLineInput } from "@shared/estimate";
import { readEstimatePaste } from "@shared/estimate-import";
import { compareTakeoff } from "@shared/takeoff-revision";
import { describe, expect, it } from "vitest";
import { linesFromTakeoffPlan, planProblem } from "../../src/client/lib/takeoff-plan";
import { materialListFromPlan } from "../../src/client/vendor/takeoff/planlist.mjs";

// A small invented house: four walls, a door and two windows, 2x4 studs at 16 in.
const plan = {
  studSpacing: 16,
  walls: [
    {
      id: "Front",
      length: 360,
      openings: [
        { kind: "door", offset: 60, width: 38, height: 82.5, header: "2x10" },
        { kind: "window", offset: 200, width: 48, height: 48, header: "2x8" },
      ],
    },
    {
      id: "Back",
      length: 360,
      openings: [{ kind: "window", offset: 120, width: 36, height: 36, header: "2x8" }],
    },
    { id: "Left", length: 288, openings: [] },
    { id: "Right", length: 288, openings: [] },
  ],
};
const options = { defaultBidItem: "Framing", defaultCategory: "material" as const };
const asLines = (r: Awaited<ReturnType<typeof linesFromTakeoffPlan>>["result"]) => {
  if (!r.ok) throw new Error(r.error);
  return r.lines as EstimateLineInput[];
};

describe("re-running a kept takeoff plan", () => {
  it("gives the lines the takeoff's exported CSV gives", async () => {
    const { result } = await linesFromTakeoffPlan(JSON.stringify(plan), options);
    const lines = asLines(result);
    const m = materialListFromPlan(plan);
    expect(m.ok).toBe(true);
    const fromCsv = readEstimatePaste(m.csv, options);
    expect(fromCsv.ok && fromCsv.lines).toEqual(lines);
    expect(lines.length).toBeGreaterThan(3);
    // the takeoff's sections are the bid items; the members cut from the boards are not bought
    expect(new Set(lines.map((l) => l.bidItem))).toEqual(new Set(["Framing lumber"]));
    expect(lines.every((l) => l.category === "material")).toBe(true);
    const boards = m.rows.filter((r) => r.section === "Framing lumber");
    expect(lines.map((l) => l.quantityMilli)).toEqual(boards.map((r) => r.qty * 1000));
  });

  it("a revised plan moves the lines against the bid", async () => {
    const bid = asLines((await linesFromTakeoffPlan(JSON.stringify(plan), options)).result).map(
      (l) => ({ ...l, unitCostMicros: 5_000_000 }),
    );
    const longer = structuredClone(plan);
    for (const w of longer.walls) if (w.id === "Left" || w.id === "Right") w.length = 384;
    const revised = asLines((await linesFromTakeoffPlan(JSON.stringify(longer), options)).result);
    const rev = compareTakeoff(bid, revised, {
      markupBps: { labor: 0, material: 0, equipment: 0, subcontract: 0, other: 0 },
      materialTaxBps: 0,
    });
    expect(rev.changes.length).toBeGreaterThan(0);
    expect(rev.costDeltaCents).toBeGreaterThan(0);
    // the same plan again: nothing moved
    const same = compareTakeoff(bid, bid, {
      markupBps: { labor: 0, material: 0, equipment: 0, subcontract: 0, other: 0 },
      materialTaxBps: 0,
    });
    expect(same.changes).toEqual([]);
  });

  it("says why a plan the takeoff refuses gives no lines", async () => {
    const bad = {
      walls: [
        {
          id: "Front",
          length: 24,
          openings: [{ kind: "door", offset: 0, width: 400, height: 80 }],
        },
      ],
    };
    const { result } = await linesFromTakeoffPlan(JSON.stringify(bad), options);
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toMatch(/^The takeoff refused the kept plan: /);
  });

  it("checks a file before it is kept", () => {
    expect(planProblem(JSON.stringify(plan))).toBeNull();
    expect(planProblem("{nope")).toMatch(/not a plan JSON/);
    expect(planProblem("[]")).toMatch(/no "walls" list/);
    expect(planProblem(JSON.stringify({ walls: [], pad: "x".repeat(600 * 1024) }))).toMatch(
      /512 KB/,
    );
  });
});
