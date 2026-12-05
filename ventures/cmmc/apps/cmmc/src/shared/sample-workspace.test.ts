import { describe, expect, it } from "vitest";
import { IMPLEMENTATION_STATUSES } from "./controls/scoring";
import {
  isSampleMetadata,
  SAMPLE_ORG_METADATA,
  SAMPLE_PROFILE,
  SAMPLE_RECORDS,
  sampleCoversLevel1,
} from "./sample-workspace";

describe("sample workspace data", () => {
  it("has one record per Level 1 requirement and nothing else", () => {
    expect(sampleCoversLevel1()).toBe(true);
    expect(sampleCoversLevel1(SAMPLE_RECORDS.slice(1))).toBe(false);
    const extra = {
      status: "implemented" as const,
      statement: "",
      notes: "",
      controlId: "AC.L2-3.1.1",
    };
    expect(sampleCoversLevel1([...SAMPLE_RECORDS, extra])).toBe(false);
  });

  it("leaves work to do, so the dashboard shows gaps", () => {
    const count = (s: string) => SAMPLE_RECORDS.filter((r) => r.status === s).length;
    expect(count("implemented")).toBe(11);
    expect(count("partially_implemented")).toBe(2);
    expect(count("not_implemented")).toBe(1);
    expect(count("not_assessed")).toBe(1);
    for (const r of SAMPLE_RECORDS) expect(IMPLEMENTATION_STATUSES).toContain(r.status);
    // An implemented requirement always says how; an unassessed one says nothing yet.
    for (const r of SAMPLE_RECORDS.filter((x) => x.status === "implemented"))
      expect(r.statement.length).toBeGreaterThan(20);
  });

  it("says it is made up wherever a document prints it", () => {
    expect(SAMPLE_PROFILE.targetLevel).toBe(1);
    expect(SAMPLE_PROFILE.systemName).toMatch(/^SAMPLE/);
    expect(SAMPLE_PROFILE.legalName).toMatch(/\(sample\)/);
    expect(SAMPLE_PROFILE.systemDescription).toMatch(/^SAMPLE DATA, not a real company/);
  });

  it("reads the marker from organization.metadata", () => {
    expect(isSampleMetadata(SAMPLE_ORG_METADATA)).toBe(true);
    expect(isSampleMetadata(null)).toBe(false);
    expect(isSampleMetadata("")).toBe(false);
    expect(isSampleMetadata("not json")).toBe(false);
    expect(isSampleMetadata('{"sample":"true"}')).toBe(false);
    expect(isSampleMetadata('{"other":1}')).toBe(false);
  });
});
