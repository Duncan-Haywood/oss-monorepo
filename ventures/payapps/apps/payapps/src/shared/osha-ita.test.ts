import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ITA_300A_COLUMNS,
  ITA_QUOTES,
  type ItaEstablishment,
  itaCell,
  itaCsv,
  itaProblems,
  itaRow,
  itaSize,
  joinAddress,
} from "./osha-ita";
import { type OshaCaseInput, summarise } from "./osha-log";

const source = readFileSync(
  new URL("../../docs/sources/osha-ita-300a-csv-dictionary.txt", import.meta.url),
  "utf8",
);

const est = (over: Partial<ItaEstablishment> = {}): ItaEstablishment => ({
  year: 2026,
  establishmentName: "Test Mechanical, field crews",
  ein: "12-3456789",
  companyName: "Test Mechanical LLC",
  street: "12 Shop Rd",
  city: "Springfield",
  state: "IL",
  zip: "02704",
  naics: "238220",
  peakEmployees: 31,
  averageEmployees: 24,
  hoursWorked: 49_920,
  ...over,
});

type C = Pick<OshaCaseInput, "occurredOn" | "outcome" | "daysAway" | "daysRestricted" | "caseType">;
const k = (over: Partial<C> = {}): C => ({
  occurredOn: "2026-03-10",
  outcome: "other_recordable",
  daysAway: 0,
  daysRestricted: 0,
  caseType: "injury",
  ...over,
});
const sum = (...cases: C[]) => summarise(2026, cases);
const blocking = (e: ItaEstablishment, cases: C[] = []) =>
  itaProblems(e, sum(...cases)).filter((p) => p.blocking);

describe("the data dictionary", () => {
  it("has every quoted phrase, word for word", () => {
    for (const [key, quote] of Object.entries(ITA_QUOTES)) {
      expect(source.includes(quote), key).toBe(true);
    }
  });
  it("lists exactly the columns PayApps writes, in its order", () => {
    // Each element is the first word of its table row: a lower-case name at the line's start.
    const table = source.slice(source.indexOf("Establishment and Summary Data Dictionary"));
    const names = [...table.matchAll(/^ {0,2}([a-z][a-z_]+[a-z]) {2,}/gm)].map((m) => m[1]);
    expect(names).toEqual([...ITA_300A_COLUMNS]);
  });
});

describe("the size class", () => {
  it("follows the dictionary's four bands", () => {
    expect([1, 19, 20, 99, 100, 249, 250, 4000].map(itaSize)).toEqual([1, 1, 21, 21, 22, 22, 3, 3]);
  });
});

describe("the row", () => {
  it("carries the facts and the 300A totals in the dictionary's columns", () => {
    const s = sum(
      k({ outcome: "days_away", daysAway: 12, caseType: "injury" }),
      k({ outcome: "job_transfer", daysRestricted: 5, caseType: "skin_disorder" }),
      k({ outcome: "other_recordable", caseType: "hearing_loss" }),
      k({ occurredOn: "2025-12-30", outcome: "death" }),
    );
    const r = itaRow(est(), s);
    expect(Object.keys(r)).toEqual([...ITA_300A_COLUMNS]);
    expect(r).toMatchObject({
      ein_number: "123456789",
      zip: "02704",
      size: "21",
      year_filing_for: "2026",
      no_injuries_illnesses: "1",
      total_deaths: "0",
      total_dafw_cases: "1",
      total_djtr_cases: "1",
      total_other_cases: "1",
      total_dafw_days: "12",
      total_djtr_days: "5",
      total_injuries: "1",
      total_skin_disorders: "1",
      total_hearing_loss: "1",
      total_other_illnesses: "0",
      establishment_type: "",
    });
    // M1-M6 equal G-J (the first of OSHA's additional checks).
    const types = [
      "total_injuries",
      "total_skin_disorders",
      "total_respiratory_conditions",
      "total_poisonings",
      "total_hearing_loss",
      "total_other_illnesses",
    ] as const;
    const cases = [
      "total_deaths",
      "total_dafw_cases",
      "total_djtr_cases",
      "total_other_cases",
    ] as const;
    const add = (ks: readonly (keyof typeof r)[]) => ks.reduce((t, c) => t + Number(r[c]), 0);
    expect(add(types)).toBe(add(cases));
    expect(itaProblems(est(), s)).toEqual([]);
  });

  it("says 2 and writes zeros for a year without cases", () => {
    const r = itaRow(est(), sum());
    expect(r.no_injuries_illnesses).toBe("2");
    expect(r.total_deaths).toBe("0");
    expect(r.total_dafw_days).toBe("0");
  });

  it("says 1 for a year with a single case", () => {
    expect(itaRow(est(), sum(k())).no_injuries_illnesses).toBe("1");
  });

  it("is quoted where it holds a comma or a quote, and has no decimals or line breaks", () => {
    const csv = itaCsv([itaRow(est({ establishmentName: 'Shop "A", yard\n2' }), sum())]);
    const [header, row, end] = csv.split("\r\n");
    expect(header).toBe(ITA_300A_COLUMNS.join(","));
    expect(row?.startsWith('"Shop ""A"", yard 2",123456789,Test Mechanical LLC,')).toBe(true);
    expect(end).toBe("");
    expect(row).not.toMatch(/\d\.\d/);
    expect(itaCell("1, 2, 3 Street")).toBe('"1, 2, 3 Street"');
  });
});

describe("the checks", () => {
  it("block what OSHA rejects", () => {
    const fields = (e: ItaEstablishment) => blocking(e).map((p) => p.field);
    expect(fields(est({ ein: "" }))).toEqual(["ein_number"]);
    expect(fields(est({ ein: "12345678" }))).toEqual(["ein_number"]);
    expect(fields(est({ street: "PO Box 12" }))).toEqual(["street_address"]);
    expect(fields(est({ street: "P.O. Box 12" }))).toEqual(["street_address"]);
    expect(fields(est({ state: "XX" }))).toEqual(["state"]);
    expect(fields(est({ state: "PR" }))).toEqual([]);
    expect(fields(est({ zip: "0270" }))).toEqual(["zip"]);
    expect(fields(est({ zip: "02704-1234" }))).toEqual([]);
    expect(fields(est({ naics: "2382" }))).toEqual(["naics_code"]);
    expect(fields(est({ peakEmployees: null }))).toEqual(["size"]);
    expect(fields(est({ averageEmployees: 0 }))).toEqual(["annual_average_employees"]);
    expect(fields(est({ hoursWorked: null }))).toEqual(["total_hours_worked"]);
    expect(fields(est({ hoursWorked: 24 * 8760 }))).toEqual(["total_hours_worked"]);
    expect(fields(est({ establishmentName: "x".repeat(101) }))).toEqual(["establishment_name"]);
    expect(fields(est({ city: " " }))).toEqual(["city"]);
  });

  it("warn on what OSHA questions, without blocking", () => {
    const warn = (e: ItaEstablishment, cases: C[] = []) =>
      itaProblems(e, sum(...cases))
        .filter((p) => !p.blocking)
        .map((p) => p.field);
    expect(warn(est({ hoursWorked: 24 * 400 }))).toEqual(["total_hours_worked"]);
    expect(
      warn(est({ peakEmployees: 30_000, averageEmployees: 26_000, hoursWorked: 52_000_000 })),
    ).toEqual(["annual_average_employees"]);
    expect(
      warn(est({ averageEmployees: 2, peakEmployees: 3, hoursWorked: 4000 }), [k(), k()]),
    ).toEqual(["annual_average_employees"]);
    // The edges: an average of exactly 25,000 is questioned, 24,999 is not; one hour worked is
    // still checked per employee (and is far under 500).
    const big = { peakEmployees: 30_000, hoursWorked: 50_000_000 };
    expect(warn(est({ ...big, averageEmployees: 25_000 }))).toEqual(["annual_average_employees"]);
    expect(warn(est({ ...big, averageEmployees: 24_999 }))).toEqual([]);
    expect(warn(est({ averageEmployees: 1, peakEmployees: 1, hoursWorked: 1 }))).toEqual([
      "total_hours_worked",
    ]);
  });

  it("catch days without a matching case (a death with days typed)", () => {
    expect(blocking(est(), [k({ outcome: "death", daysAway: 3 })]).map((p) => p.field)).toEqual([
      "total_dafw_days",
    ]);
    expect(
      blocking(est(), [k({ outcome: "death", daysRestricted: 3 })]).map((p) => p.field),
    ).toEqual(["total_djtr_days"]);
    expect(blocking(est(), [k({ outcome: "days_away", daysAway: 2, daysRestricted: 4 })])).toEqual(
      [],
    );
  });
});

describe("the address line", () => {
  it("joins the parts as the 300A prints them", () => {
    expect(
      joinAddress({ street: "12 Shop Rd", city: "Springfield", state: "il", zip: "62704" }),
    ).toBe("12 Shop Rd, Springfield, IL 62704");
    expect(joinAddress({ street: null, city: null, state: null, zip: null })).toBeNull();
  });
});
