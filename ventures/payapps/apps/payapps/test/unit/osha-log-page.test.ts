// The OSHA log page's form: what it sends and what it refuses before the API sees it.
import { describe, expect, it } from "vitest";
import { blankCase, readCaseForm } from "../../src/client/pages/osha-log";

const filled = {
  ...blankCase,
  employeeName: " Sam Rivera ",
  occurredOn: "2026-03-10",
  description: "Laceration, left palm, from a utility knife",
};

describe("readCaseForm", () => {
  it("sends trimmed text, whole days and nulls for blanks", () => {
    const r = readCaseForm({ ...filled, outcome: "days_away", daysAway: "6", daysRestricted: "" });
    expect(r).toEqual({
      body: {
        employeeName: "Sam Rivera",
        jobTitle: null,
        occurredOn: "2026-03-10",
        projectId: null,
        location: null,
        description: "Laceration, left palm, from a utility knife",
        outcome: "days_away",
        daysAway: 6,
        daysRestricted: 0,
        caseType: "injury",
        privacyReason: null,
      },
    });
  });
  it("refuses a missing name, date or description, part days and more than 180", () => {
    expect("problem" in readCaseForm({ ...filled, employeeName: " " })).toBe(true);
    expect("problem" in readCaseForm({ ...filled, occurredOn: "" })).toBe(true);
    expect("problem" in readCaseForm({ ...filled, description: "" })).toBe(true);
    expect("problem" in readCaseForm({ ...filled, daysAway: "2.5" })).toBe(true);
    expect(readCaseForm({ ...filled, daysRestricted: "181" })).toEqual({
      problem: "Enter 180 for a longer count: OSHA accepts the cap.",
    });
  });
});
