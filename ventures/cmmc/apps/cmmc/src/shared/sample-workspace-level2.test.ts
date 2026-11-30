import { describe, expect, it } from "vitest";
import {
  CONDITIONAL_MIN_SCORE,
  type ControlState,
  conditionalReadiness,
  controlById,
  poamEligibility,
  scoreLevel2,
} from "./controls";
import {
  isSampleMetadata,
  SAMPLE_ORG_METADATA,
  SAMPLE_ORG_METADATA_LEVEL2,
  sampleLevelOf,
} from "./sample-workspace";
import {
  SAMPLE_POAM_LEVEL2,
  SAMPLE_PROFILE_LEVEL2,
  SAMPLE_RECORDS_LEVEL2,
  sampleCoversLevel2,
} from "./sample-workspace-level2";

const states = new Map<string, ControlState>(
  SAMPLE_RECORDS_LEVEL2.map((r) => [
    r.controlId,
    { status: r.status, partialCredit: r.partialCredit ?? null },
  ]),
);

describe("Level 2 sample workspace data", () => {
  it("has one record per Level 2 requirement and nothing else", () => {
    expect(SAMPLE_RECORDS_LEVEL2).toHaveLength(110);
    expect(sampleCoversLevel2()).toBe(true);
    expect(sampleCoversLevel2(SAMPLE_RECORDS_LEVEL2.slice(1))).toBe(false);
  });

  it("scores 98, the figure the banner states, with the reduced 3.13.11 deduction", () => {
    const score = scoreLevel2(states);
    expect(score.score).toBe(98);
    expect(score.score).toBeGreaterThanOrEqual(CONDITIONAL_MIN_SCORE);
    const fips = SAMPLE_RECORDS_LEVEL2.find((r) => r.controlId === "SC.L2-3.13.11");
    expect(fips?.partialCredit).toBe("encryption_not_fips");
  });

  it("is kept from a Conditional status only by the 5-point 3.11.2", () => {
    const ready = conditionalReadiness(states);
    expect(ready.meetsPoamRules).toBe(false);
    expect(ready.blockers.map((b) => b.nistId)).toEqual(["3.11.2"]);
    const fixed = new Map(states);
    fixed.set("RA.L2-3.11.2", { status: "implemented" });
    expect(conditionalReadiness(fixed).meetsPoamRules).toBe(true);
  });

  it("says how every implemented requirement is met, and why every gap is open", () => {
    for (const r of SAMPLE_RECORDS_LEVEL2) {
      if (r.status === "implemented") expect(r.statement.length, r.controlId).toBeGreaterThan(20);
      else expect(r.notes, r.controlId).toMatch(/^Sample: /);
    }
  });

  it("has a POA&M item for every open gap, each judged by 32 CFR 170.21", () => {
    const open = SAMPLE_RECORDS_LEVEL2.filter(
      (r) => r.status === "not_implemented" || r.status === "partially_implemented",
    ).map((r) => r.controlId);
    expect(SAMPLE_POAM_LEVEL2.map((p) => p.controlId).sort()).toEqual([...open].sort());
    const eligible = SAMPLE_POAM_LEVEL2.filter((p) => {
      const nist = controlById(p.controlId)?.nistIds[0] ?? "";
      return poamEligibility(nist, states.get(p.controlId)).eligible;
    }).map((p) => p.controlId);
    expect(eligible).not.toContain("RA.L2-3.11.2");
    expect(eligible).toHaveLength(SAMPLE_POAM_LEVEL2.length - 1);
    for (const p of SAMPLE_POAM_LEVEL2) expect(p.dueInDays).toBeGreaterThan(0);
  });

  it("says it is made up wherever a document prints it, and names no product", () => {
    expect(SAMPLE_PROFILE_LEVEL2.targetLevel).toBe(2);
    expect(SAMPLE_PROFILE_LEVEL2.systemName).toMatch(/^SAMPLE/);
    expect(SAMPLE_PROFILE_LEVEL2.legalName).toMatch(/\(sample\)/);
    expect(SAMPLE_PROFILE_LEVEL2.systemDescription).toMatch(/^SAMPLE DATA, not a real company/);
    const all = JSON.stringify([SAMPLE_PROFILE_LEVEL2, SAMPLE_RECORDS_LEVEL2, SAMPLE_POAM_LEVEL2]);
    expect(all).not.toMatch(/Microsoft|BitLocker|Defender|Google|Intune|Windows/);
  });

  it("marks the Level 2 sample so every sample check still matches", () => {
    expect(isSampleMetadata(SAMPLE_ORG_METADATA_LEVEL2)).toBe(true);
    expect(SAMPLE_ORG_METADATA_LEVEL2).toContain('"sample":true');
    expect(sampleLevelOf(SAMPLE_ORG_METADATA_LEVEL2)).toBe(2);
    expect(sampleLevelOf(SAMPLE_ORG_METADATA)).toBe(1);
    expect(sampleLevelOf(null)).toBeNull();
    expect(sampleLevelOf('{"level":2}')).toBeNull();
  });
});
