import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  capDays,
  caseProblems,
  coverage,
  daysAwaySoFar,
  logName,
  OSHA_PRIVACY_REASONS,
  OSHA_QUOTES,
  type OshaCaseInput,
  PRIVACY_CASE_NAME,
  recordBy,
  summarise,
  yearDates,
} from "./osha-log";

const source = readFileSync(
  new URL("../../docs/sources/29-cfr-1904-excerpts.txt", import.meta.url),
  "utf8",
);

const c = (over: Partial<OshaCaseInput> = {}): OshaCaseInput => ({
  caseNumber: "1",
  employeeName: "Pat Example",
  jobTitle: "Carpenter",
  occurredOn: "2026-03-10",
  location: "Elm St job, 2nd floor deck",
  description: "Laceration, left hand, from a circular saw",
  outcome: "other_recordable",
  daysAway: 0,
  daysRestricted: 0,
  caseType: "injury",
  privacyReason: null,
  ...over,
});

describe("the quotes", () => {
  it("are each in the eCFR snapshot of part 1904, word for word", () => {
    for (const [key, quote] of Object.entries(OSHA_QUOTES)) {
      expect(source.includes(quote), key).toBe(true);
    }
  });
  it("list six privacy concern kinds, as § 1904.29(b)(7) does", () => {
    const b7 = source.slice(
      source.indexOf("[§ 1904.29(b)(7)]"),
      source.indexOf("[§ 1904.29(b)(8)]"),
    );
    expect(b7.match(/\((?:i|ii|iii|iv|v|vi)\) /g)).toHaveLength(OSHA_PRIVACY_REASONS.length);
  });
});

describe("caseProblems", () => {
  it("accepts a consistent case of each outcome", () => {
    expect(caseProblems(c())).toEqual([]);
    expect(caseProblems(c({ outcome: "days_away", daysAway: 4, daysRestricted: 10 }))).toEqual([]);
    expect(caseProblems(c({ outcome: "job_transfer", daysRestricted: 3 }))).toEqual([]);
    expect(caseProblems(c({ outcome: "death" }))).toEqual([]);
  });
  it("puts a case with days away above a transfer or an other case", () => {
    expect(
      caseProblems(c({ outcome: "job_transfer", daysAway: 2, daysRestricted: 3 })).map(
        (p) => p.field,
      ),
    ).toEqual(["outcome"]);
    expect(caseProblems(c({ daysAway: 1 })).map((p) => p.field)).toEqual(["outcome"]);
  });
  it("asks for the days a days-away or transfer case needs", () => {
    expect(caseProblems(c({ outcome: "days_away" })).map((p) => p.field)).toEqual(["daysAway"]);
    expect(caseProblems(c({ outcome: "job_transfer" })).map((p) => p.field)).toEqual([
      "daysRestricted",
    ]);
    // One day is enough for either.
    expect(caseProblems(c({ outcome: "days_away", daysAway: 1 }))).toEqual([]);
    expect(caseProblems(c({ outcome: "job_transfer", daysRestricted: 1 }))).toEqual([]);
  });
  it("puts a case with restricted days above an other case", () => {
    expect(caseProblems(c({ daysRestricted: 2 })).map((p) => p.field)).toEqual(["outcome"]);
    expect(caseProblems(c({ daysRestricted: 1 })).map((p) => p.field)).toEqual(["outcome"]);
  });
  it("lets an employee's request make a privacy case of an illness only", () => {
    expect(caseProblems(c({ privacyReason: "illness_on_request" })).map((p) => p.field)).toEqual([
      "privacyReason",
    ]);
    expect(
      caseProblems(c({ privacyReason: "illness_on_request", caseType: "respiratory" })),
    ).toEqual([]);
    expect(caseProblems(c({ privacyReason: "contaminated_sharps" }))).toEqual([]);
  });
});

describe("logName", () => {
  it("prints the name, or Privacy case for a privacy concern case", () => {
    expect(logName(c())).toBe("Pat Example");
    expect(logName(c({ privacyReason: "mental_illness" }))).toBe(PRIVACY_CASE_NAME);
  });
});

describe("day counts", () => {
  it("count calendar days from the day after the injury to the day before the return", () => {
    // Hurt on a Friday, back on Monday: Saturday and Sunday are days away.
    expect(daysAwaySoFar("2026-03-13", "2026-03-16")).toBe(2);
    expect(daysAwaySoFar("2026-03-13", "2026-03-14")).toBe(0);
    // Across a leap day.
    expect(daysAwaySoFar("2028-02-27", "2028-03-02")).toBe(3);
  });
  it("cap at 180", () => {
    expect(daysAwaySoFar("2026-01-01", "2026-12-31")).toBe(180);
    expect(capDays(181)).toBe(180);
    expect(capDays(-3)).toBe(0);
    expect(capDays(4.7)).toBe(4);
  });
  it("give seven calendar days to enter a case", () => {
    expect(recordBy("2026-12-28")).toBe("2027-01-04");
  });
});

describe("summarise", () => {
  it("totals zeros for a year with no cases", () => {
    const s = summarise(2026, []);
    expect([
      s.cases,
      s.deaths,
      s.daysAwayCases,
      s.transferCases,
      s.otherCases,
      s.daysAway,
      s.daysRestricted,
    ]).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(Object.values(s.byType)).toEqual([0, 0, 0, 0, 0, 0]);
  });
  it("counts each case once in its own year, by outcome and type, with capped days", () => {
    const s = summarise(2026, [
      c(),
      c({ outcome: "days_away", daysAway: 200, daysRestricted: 5 }),
      c({ outcome: "job_transfer", daysRestricted: 12, caseType: "hearing_loss" }),
      c({ outcome: "death", caseType: "poisoning" }),
      // A December injury whose days run into the next year counts in the year it happened.
      c({ occurredOn: "2026-12-30", outcome: "days_away", daysAway: 9 }),
      c({ occurredOn: "2025-12-30", outcome: "days_away", daysAway: 9 }),
    ]);
    expect(s).toMatchObject({
      cases: 5,
      deaths: 1,
      daysAwayCases: 2,
      transferCases: 1,
      otherCases: 1,
      daysAway: 180 + 9,
      daysRestricted: 5 + 12,
    });
    expect(s.byType).toMatchObject({ injury: 3, hearing_loss: 1, poisoning: 1, skin_disorder: 0 });
  });
});

describe("yearDates", () => {
  it("posts February 1 to April 30, files by March 2, keeps five years after the year", () => {
    expect(yearDates(2026)).toEqual({
      postBy: "2027-02-01",
      postUntil: "2027-04-30",
      submitBy: "2027-03-02",
      keepUntil: "2031-12-31",
    });
  });
});

describe("coverage", () => {
  const cov = (naics: string | null, peak: number | null, before: number | null = null) =>
    coverage({ naics, peakEmployees: peak, peakEmployeesYearBefore: before });
  it("requires the log after a year with more than ten employees at any time", () => {
    expect(cov(null, null, 11).mustKeep).toBe(true);
    expect(cov(null, null, 10).mustKeep).toBe(false);
    expect(cov(null, null, null).mustKeep).toBeNull();
  });
  it("files the 300A from 20 employees in construction, and the 300 and 301 from 100 in 2381 only", () => {
    expect(cov("238210", 19)).toMatchObject({ file300A: false, file300And301: false });
    expect(cov("238210", 20)).toMatchObject({ file300A: true, file300And301: false });
    expect(cov("238210", 150)).toMatchObject({ file300A: true, file300And301: false });
    expect(cov("238130", 99)).toMatchObject({ file300A: true, file300And301: false });
    expect(cov("238130", 100)).toMatchObject({ file300A: true, file300And301: true });
    expect(cov("236115", 300)).toMatchObject({ file300A: true, file300And301: false });
  });
  it("files nothing when last year's headcount means the log is not required (§ 1904.41 covers records you must keep)", () => {
    // Grew from 8 to 25 employees this year: no log is required for this year, so nothing is filed.
    expect(cov("238210", 25, 8)).toMatchObject({
      mustKeep: false,
      file300A: false,
      file300And301: false,
    });
    expect(cov("238130", 120, 10)).toMatchObject({ file300A: false, file300And301: false });
    expect(cov("332710", 300, 10)).toMatchObject({ file300A: false, file300And301: false });
    expect(cov("238210", 25, 8).reasons.join(" ")).toMatch(/nothing to file/);
    expect(cov(null, null, 10)).toMatchObject({ file300A: false, file300And301: false });
    // Required, or not known: the headcount rules decide as before.
    expect(cov("238210", 25, 11)).toMatchObject({ mustKeep: true, file300A: true });
    expect(cov("238210", 25, null)).toMatchObject({ mustKeep: null, file300A: true });
  });
  it("does not guess outside construction, except the 250-employee rule", () => {
    expect(cov("332710", 50)).toMatchObject({ file300A: null, file300And301: null });
    expect(cov("332710", 250)).toMatchObject({ file300A: true, file300And301: null });
    expect(cov(null, 50)).toMatchObject({ file300A: null, file300And301: null });
  });
});
