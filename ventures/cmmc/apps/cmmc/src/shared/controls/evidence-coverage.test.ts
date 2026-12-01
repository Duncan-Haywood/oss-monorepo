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
});
