// Editing a kept takeoff plan in the suite (src/client/lib/plan-edit.ts): the form reads the plan,
// only moved values are written back (in inches), everything the form does not show is carried
// through, each change is listed in words, and a length that does not read is refused by name.
// The edited plan re-runs through the takeoff into a different material list.
import { describe, expect, it } from "vitest";
import { editedFileName } from "../../src/client/components/kept-takeoff-plan";
import { applyPlanForm, newOpening, type PlanForm, planForm } from "../../src/client/lib/plan-edit";
import { materialListFromPlan } from "../../src/client/vendor/takeoff/planlist.mjs";

const PLAN = JSON.stringify({
  studSpacing: 16,
  notes: "lot 12, rev A",
  walls: [
    {
      id: "Front",
      length: "40'",
      stud: "2x6",
      corner: true,
      openings: [
        { kind: "window", label: "Living", offset: 48, width: 72, height: 60, header: "2x10" },
        { kind: "door", label: "Entry", offset: 204, width: 38, height: 82.5, header: "2x8" },
      ],
    },
    { id: "Left", length: 288, openings: [] },
  ],
});

const form = () => {
  const f = planForm(PLAN);
  if (!f.ok) throw new Error(f.error);
  return f.form;
};
const at = <T>(list: T[], i: number): T => {
  const v = list[i];
  if (v === undefined) throw new Error(`no item ${i}`);
  return v;
};
const wall = (f: PlanForm, i: number) => at(f.walls, i);

describe("planForm", () => {
  it("shows lengths as feet-inches and keeps the file's own text", () => {
    const f = form();
    expect(f.studSpacing).toBe("1' 4\"");
    expect(f.studLength).toBe("7' 8-5/8\"");
    expect(f.walls.map((w) => [w.id, w.length, w.openings.length])).toEqual([
      ["Front", "40'", 2],
      ["Left", "24' 0\"", 0],
    ]);
    expect(f.walls[0]?.openings[1]).toMatchObject({
      kind: "door",
      label: "Entry",
      width: "3' 2\"",
    });
  });
  it("refuses text that is not a plan", () => {
    expect(planForm("nope")).toEqual({ ok: false, error: "The kept plan is not JSON." });
    expect(planForm("{}").ok).toBe(false);
  });
});

describe("applyPlanForm", () => {
  it("leaves an untouched plan as it was, with no changes", () => {
    const r = applyPlanForm(PLAN, form());
    expect(r.ok && r.changes).toEqual([]);
    expect(r.ok && JSON.parse(r.text)).toEqual(JSON.parse(PLAN));
  });

  it("writes only what moved, carries the rest, and lists each change", () => {
    const f = form();
    const front = wall(f, 0);
    front.length = "44' 6\"";
    at(front.openings, 0).width = "96";
    front.openings.splice(1, 1); // the entry door comes out
    wall(f, 1).openings.push({ ...newOpening("window"), label: "Bed 2", offset: "8'" });
    f.walls.push({ id: "Garage", length: "20'", openings: [] });
    const r = applyPlanForm(PLAN, f);
    if (!r.ok) throw new Error(r.errors.join(" "));
    const out = JSON.parse(r.text);
    expect(out.notes).toBe("lot 12, rev A");
    expect(out.walls[0]).toMatchObject({ id: "Front", length: 534, stud: "2x6", corner: true });
    expect(out.walls[0].openings).toEqual([
      { kind: "window", label: "Living", offset: 48, width: 96, height: 60, header: "2x10" },
    ]);
    expect(out.walls[1].openings).toEqual([
      // a 36" window takes the header of the narrowest opening at least that wide (the 38" door)
      { kind: "window", label: "Bed 2", offset: 96, width: 36, height: 48, header: "2x8" },
    ]);
    // a new wall frames with the first wall's stud
    expect(out.walls[2]).toEqual({
      id: "Garage",
      stud: "2x6",
      tees: [],
      openings: [],
      length: 240,
    });
    expect(r.changes).toEqual([
      "Front wall 40' 0\" to 44' 6\"",
      'Front: window "Living" width 6\' 0" to 8\' 0"',
      'Front: door "Entry" removed',
      'Left: window "Bed 2" added, 3\' 0" x 4\' 0" at 8\' 0" (2x8 header)',
      "Garage wall added, 20' 0\"",
    ]);
  });

  it("lists a removed wall and a stud spacing change", () => {
    const f = form();
    f.walls.splice(1, 1);
    f.studSpacing = "24";
    const r = applyPlanForm(PLAN, f);
    expect(r.ok && r.changes).toEqual(["Stud spacing 1' 4\" to 2' 0\"", "Left wall removed"]);
    expect(r.ok && JSON.parse(r.text).studSpacing).toBe(24);
  });

  it("refuses a length that does not read, an empty name and a repeated one", () => {
    const f = form();
    wall(f, 0).length = "forty";
    wall(f, 1).id = "Front";
    f.walls.push({ id: " ", length: "10'", openings: [] });
    const r = applyPlanForm(PLAN, f);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.errors).toEqual([
      'Front, length: "forty" is not a length.',
      'Two walls are named "Front".',
      "A wall has no name.",
    ]);
  });

  it("gives a plan the takeoff re-runs into a different material list", () => {
    const f = form();
    wall(f, 1).length = "32'";
    wall(f, 1).openings.push({ ...newOpening("window"), offset: "10'" });
    const r = applyPlanForm(PLAN, f);
    if (!r.ok) throw new Error(r.errors.join(" "));
    const before = materialListFromPlan(PLAN);
    const after = materialListFromPlan(r.text);
    expect(before.ok && after.ok).toBe(true);
    expect(after.totals.boards).toBeGreaterThan(before.totals.boards);
  });
});

it("names an edited plan once", () => {
  expect(editedFileName("lot-12.json")).toBe("lot-12 (edited).json");
  expect(editedFileName("lot-12 (edited).json")).toBe("lot-12 (edited).json");
});
