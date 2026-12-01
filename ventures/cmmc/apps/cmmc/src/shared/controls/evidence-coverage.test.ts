import { describe, expect, it } from "vitest";
import {
  type ControlState,
  evidenceCoverage,
  LEVEL1_REQUIREMENTS,
  LEVEL2_REQUIREMENTS,
} from "./index";

const st = (status: ControlState["status"]): ControlState => ({ status });

describe("evidenceCoverage", () => {
  it("lists implemented Level 2 requirements with nothing attached, in library order", () => {
    const states = new Map<string, ControlState>([
      ["AC.L2-3.1.2", st("implemented")],
      ["AC.L2-3.1.1", st("implemented")],
      ["AC.L2-3.1.3", st("implemented")],
      ["AC.L2-3.1.4", st("not_applicable")],
      ["AC.L2-3.1.5", st("partially_implemented")],
    ]);
    const counts = new Map([["AC.L2-3.1.3", 2]]);
    const c = evidenceCoverage(2, states, counts);
    expect(c.implemented).toBe(3);
    expect(c.withEvidence).toBe(1);
    expect(c.withoutEvidence).toEqual([
      { id: "AC.L2-3.1.1", nistId: "3.1.1" },
      { id: "AC.L2-3.1.2", nistId: "3.1.2" },
    ]);
    // 1 of 3 = 33.3 -> 33
    expect(c.percentWithEvidence).toBe(33);
  });

  it("is empty with a null percent before anything is implemented", () => {
    const c = evidenceCoverage(2, new Map(), new Map([["AC.L2-3.1.1", 1]]));
    expect(c).toEqual({
      implemented: 0,
      withEvidence: 0,
      withoutEvidence: [],
      percentWithEvidence: null,
      objectivesWithoutEvidence: [],
      objectivesMetWithoutEvidence: 0,
    });
  });

  it("counts a file on the Level 1 requirement mapped to the same NIST number for Level 2", () => {
    const l1 = LEVEL1_REQUIREMENTS.find((r) => r.nistIds.includes("3.1.1"));
    expect(l1).toBeDefined();
    const states = new Map([["AC.L2-3.1.1", st("implemented")]]);
    const c = evidenceCoverage(2, states, new Map([[l1?.id ?? "", 1]]));
    expect(c.withoutEvidence).toEqual([]);
    expect(c.percentWithEvidence).toBe(100);
  });

  it("checks Level 1 by its own ids, and a zero count is no evidence", () => {
    const first = LEVEL1_REQUIREMENTS[0];
    const second = LEVEL1_REQUIREMENTS[1];
    if (!first || !second) throw new Error("library empty");
    const states = new Map([
      [first.id, st("implemented")],
      [second.id, st("implemented")],
    ]);
    const c = evidenceCoverage(
      1,
      states,
      new Map([
        [first.id, 1],
        [second.id, 0],
      ]),
    );
    expect(c.withoutEvidence).toEqual([{ id: second.id, nistId: second.id }]);
    // A Level 2 file does not count for Level 1: the Level 1 SSP lists its own requirements.
    const l2 = evidenceCoverage(1, states, new Map([[LEVEL2_REQUIREMENTS[0]?.id ?? "", 1]]));
    expect(l2.withEvidence).toBe(0);
  });

  it("covers every requirement once at each level when all are implemented with no files", () => {
    const all = (ids: string[]) => new Map(ids.map((id) => [id, st("implemented")]));
    expect(
      evidenceCoverage(2, all(LEVEL2_REQUIREMENTS.map((r) => r.id)), new Map()).withoutEvidence,
    ).toHaveLength(110);
    expect(
      evidenceCoverage(1, all(LEVEL1_REQUIREMENTS.map((r) => r.id)), new Map()).withoutEvidence,
    ).toHaveLength(15);
  });

  describe("objectives marked met with nothing behind them", () => {
    const met = (status: ControlState["status"], results: Record<string, "met" | "not_met">) => ({
      status,
      objectiveResults: results,
    });

    it("lists met objectives no tagged file names when nothing backs the whole requirement", () => {
      const states = new Map<string, ControlState>([
        [
          "AC.L2-3.1.1",
          met("implemented", {
            "3.1.1[a]": "met",
            "3.1.1[b]": "met",
            "3.1.1[c]": "not_met",
            "3.1.1[d]": "met",
          }),
        ],
      ]);
      const counts = new Map([["AC.L2-3.1.1", 1]]);
      const backing = new Map([["AC.L2-3.1.1", { whole: 0, tagged: ["3.1.1[a]", "3.1.1[c]"] }]]);
      const c = evidenceCoverage(2, states, counts, backing);
      expect(c.withoutEvidence).toEqual([]);
      expect(c.objectivesWithoutEvidence).toEqual([
        { id: "AC.L2-3.1.1", nistId: "3.1.1", objectiveIds: ["3.1.1[b]", "3.1.1[d]"] },
      ]);
      expect(c.objectivesMetWithoutEvidence).toBe(2);
    });

    it("is satisfied by anything that backs the whole requirement", () => {
      const states = new Map<string, ControlState>([
        ["AC.L2-3.1.1", met("implemented", { "3.1.1[a]": "met" })],
      ]);
      const backing = new Map([["AC.L2-3.1.1", { whole: 1, tagged: [] }]]);
      const c = evidenceCoverage(2, states, new Map([["AC.L2-3.1.1", 1]]), backing);
      expect(c.objectivesWithoutEvidence).toEqual([]);
    });

    it("does not list a requirement twice, and skips not applicable", () => {
      const states = new Map<string, ControlState>([
        ["AC.L2-3.1.1", met("implemented", { "3.1.1[a]": "met" })],
        ["AC.L2-3.1.2", met("not_applicable", { "3.1.2[a]": "met" })],
        ["AC.L2-3.1.3", met("partially_implemented", { "3.1.3[a]": "met" })],
      ]);
      const c = evidenceCoverage(2, states, new Map(), new Map());
      expect(c.withoutEvidence.map((r) => r.id)).toEqual(["AC.L2-3.1.1"]);
      // Partially implemented is not in the requirement-level list, so its met objective shows here.
      expect(c.objectivesWithoutEvidence).toEqual([
        { id: "AC.L2-3.1.3", nistId: "3.1.3", objectiveIds: ["3.1.3[a]"] },
      ]);
    });

    it("counts a Level 1 file mapped to the same NIST number, whole or tagged", () => {
      const l1 = LEVEL1_REQUIREMENTS.find((r) => r.nistIds.includes("3.1.1"));
      if (!l1) throw new Error("no Level 1 requirement for 3.1.1");
      const states = new Map<string, ControlState>([
        ["AC.L2-3.1.1", met("implemented", { "3.1.1[a]": "met", "3.1.1[b]": "met" })],
      ]);
      const counts = new Map([[l1.id, 1]]);
      const tagged = evidenceCoverage(
        2,
        states,
        counts,
        new Map([[l1.id, { whole: 0, tagged: ["3.1.1[a]"] }]]),
      );
      expect(tagged.objectivesWithoutEvidence[0]?.objectiveIds).toEqual(["3.1.1[b]"]);
      const whole = evidenceCoverage(
        2,
        states,
        counts,
        new Map([[l1.id, { whole: 1, tagged: [] }]]),
      );
      expect(whole.objectivesWithoutEvidence).toEqual([]);
    });

    it("works for Level 1 requirements on their own results", () => {
      const l1 = LEVEL1_REQUIREMENTS[0];
      if (!l1) throw new Error("no Level 1 requirements");
      const first = l1.objectives[0]?.id ?? "";
      const states = new Map<string, ControlState>([
        [l1.id, met("implemented", { [first]: "met" })],
      ]);
      const c = evidenceCoverage(
        1,
        states,
        new Map([[l1.id, 1]]),
        new Map([[l1.id, { whole: 0, tagged: [] }]]),
      );
      expect(c.objectivesWithoutEvidence).toEqual([
        { id: l1.id, nistId: l1.id, objectiveIds: [first] },
      ]);
    });
  });
});
