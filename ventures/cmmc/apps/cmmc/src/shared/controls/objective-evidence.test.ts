import { describe, expect, it } from "vitest";
import { LEVEL2_BY_ID, normaliseObjectiveIds, objectiveEvidence } from "./index";

const ac311 = LEVEL2_BY_ID.get("AC.L2-3.1.1")?.objectives ?? [];

describe("objectiveEvidence", () => {
  it("has the requirement's SP 800-171A objectives to tag", () => {
    expect(ac311.map((o) => o.id)).toEqual([
      "3.1.1[a]",
      "3.1.1[b]",
      "3.1.1[c]",
      "3.1.1[d]",
      "3.1.1[e]",
      "3.1.1[f]",
    ]);
  });

  it("lets an untagged file back every objective", () => {
    const out = objectiveEvidence(ac311, { "3.1.1[a]": "met", "3.1.1[d]": "met" }, [
      { id: "policy", objectiveIds: null },
    ]);
    expect(out.metWithoutEvidence).toEqual([]);
    expect(out.rows[0]).toEqual({
      objectiveId: "3.1.1[a]",
      taggedFileIds: [],
      wholeRequirementFileIds: ["policy"],
      metWithoutEvidence: false,
    });
  });

  it("lists objectives marked met that no tagged file backs, in library order", () => {
    const out = objectiveEvidence(
      ac311,
      { "3.1.1[d]": "met", "3.1.1[a]": "met", "3.1.1[b]": "met", "3.1.1[c]": "not_met" },
      [
        { id: "user-list", objectiveIds: ["3.1.1[a]"] },
        { id: "ad-export", objectiveIds: ["3.1.1[a]", "3.1.1[d]"] },
      ],
    );
    expect(out.metWithoutEvidence).toEqual(["3.1.1[b]"]);
    expect(out.rows[0]?.taggedFileIds).toEqual(["user-list", "ad-export"]);
    expect(out.rows[3]?.taggedFileIds).toEqual(["ad-export"]);
    // Not met and unanswered objectives are not flagged: there is nothing to back yet.
    expect(out.rows[2]?.metWithoutEvidence).toBe(false);
    expect(out.rows[4]?.metWithoutEvidence).toBe(false);
  });

  it("flags every met objective when the requirement has no file", () => {
    const out = objectiveEvidence(ac311, { "3.1.1[e]": "met", "3.1.1[f]": "not_applicable" }, []);
    expect(out.metWithoutEvidence).toEqual(["3.1.1[e]"]);
    expect(objectiveEvidence(ac311, null, []).metWithoutEvidence).toEqual([]);
  });

  it("treats an empty tag list as the whole requirement", () => {
    const out = objectiveEvidence(ac311, { "3.1.1[b]": "met" }, [{ id: "f", objectiveIds: [] }]);
    expect(out.metWithoutEvidence).toEqual([]);
  });
});

describe("normaliseObjectiveIds", () => {
  it("returns known ids in library order without duplicates", () => {
    expect(normaliseObjectiveIds(ac311, ["3.1.1[c]", "3.1.1[a]", "3.1.1[c]"])).toEqual({
      ids: ["3.1.1[a]", "3.1.1[c]"],
      unknown: [],
    });
  });

  it("reports ids from another requirement or made up", () => {
    expect(normaliseObjectiveIds(ac311, ["3.1.2[a]", "3.1.1[a]", "x"]).unknown).toEqual([
      "3.1.2[a]",
      "x",
    ]);
  });
});
