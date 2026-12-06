import { readFileSync } from "node:fs";
import type { OshaLogDto } from "@shared/api/types";
import { coverage, summarise, yearDates } from "@shared/osha-log";
import { describe, expect, it } from "vitest";
import {
  industryDescription,
  OSHA_300A_CERTIFICATION,
  osha300aFileName,
  osha300aPdf,
} from "./osha-300a-pdf";
import { toPdfText } from "./pdf";

const decode = (b: Uint8Array) => new TextDecoder().decode(b);

const settings = {
  year: 2026,
  establishmentName: "Lakeside Electric, field crews",
  establishmentAddress: "12 Shop Rd, Springfield, IL 62701",
  establishmentStreet: "12 Shop Rd",
  establishmentCity: "Springfield",
  establishmentState: "IL",
  establishmentZip: "62701",
  naics: "238210",
  peakEmployees: 31,
  averageEmployees: 24,
  hoursWorked: 49_920,
  certifiedBy: "Dana Owner",
  certifiedTitle: "President",
  certifiedOn: "2027-01-15",
};

function log(over: Partial<OshaLogDto> = {}): OshaLogDto {
  const cases = [
    {
      occurredOn: "2026-03-10",
      outcome: "other_recordable",
      daysAway: 0,
      daysRestricted: 0,
      caseType: "injury",
    },
    {
      occurredOn: "2026-05-02",
      outcome: "days_away",
      daysAway: 6,
      daysRestricted: 10,
      caseType: "injury",
    },
    {
      occurredOn: "2026-07-14",
      outcome: "job_transfer",
      daysAway: 0,
      daysRestricted: 9,
      caseType: "hearing_loss",
    },
  ] as const;
  return {
    year: 2026,
    years: [2026],
    companyName: "Lakeside Electric LLC",
    companyPhone: "(555) 010-0142",
    cases: [],
    summary: summarise(2026, cases),
    settings,
    coverage: coverage({ naics: "238210", peakEmployees: 31, peakEmployeesYearBefore: 28 }),
    dates: yearDates(2026),
    missing: [],
    today: "2027-01-20",
    ...over,
  };
}

describe("osha300aPdf", () => {
  it("one landscape page with the log's totals under their column letters", () => {
    const pdf = decode(osha300aPdf(log()));
    expect(pdf).toContain("/Count 1");
    expect(pdf).toContain("/MediaBox [0 0 792 612]");
    expect(pdf).toContain("(Summary of Work-Related Injuries and Illnesses)");
    expect(pdf).toContain("(2026)");
    for (const col of ["G", "H", "I", "J", "K", "L", "M1", "M6"])
      expect(pdf).toContain(`(\\(${col}\\))`);
    // H, I, J = 1 each; K = 6; L = 19; M1 injuries = 2, M5 hearing loss = 1.
    expect(pdf).toContain("(19)");
    expect(pdf).toContain("(6)");
    expect(pdf).toContain("(2)");
    expect(pdf).toContain("(49,920)");
    expect(pdf).toContain("(24)");
  });

  it("prints the establishment, the industry from the code, and the certification", () => {
    const pdf = decode(osha300aPdf(log()));
    expect(pdf).toContain("(Lakeside Electric, field crews)");
    expect(pdf).toContain("(Specialty Trade Contractors)");
    expect(pdf).toContain("(238210)");
    expect(pdf).toContain("(Dana Owner)");
    expect(pdf).toContain("(2027-01-15)");
    expect(pdf).toContain("I certify that I have examined the OSHA 300 Log");
    expect(pdf).toContain("Feb");
    expect(pdf).toContain("April 30, 2027");
    expect(pdf).toContain("through 2031-12-31");
    expect(pdf).not.toContain("DRAFT");
  });

  it("prints the saved company phone in the certification row, and a blank line without one", () => {
    const pdf = decode(osha300aPdf(log()));
    expect(pdf).toContain("(Phone) Tj");
    expect(pdf).toContain("(\\(555\\) 010-0142)");
    const none = decode(osha300aPdf(log({ companyPhone: null })));
    expect(none).toContain("(Phone) Tj");
    expect(none).not.toContain("010-0142");
  });

  it("is a draft, naming what is missing, until it can be certified", () => {
    const pdf = decode(
      osha300aPdf(
        log({
          missing: [
            "the total hours worked by all employees",
            "the company executive's certification",
          ],
        }),
      ),
    );
    expect(pdf).toContain("DRAFT - not ready to post");
    expect(pdf).toContain("total hours worked");
  });

  it("prints zeros, not blanks, for a year with no cases, and never a name", () => {
    const pdf = decode(osha300aPdf(log({ summary: summarise(2026, []) })));
    expect(pdf.match(/\(0\) Tj/g)?.length).toBe(12);
    expect(pdf).not.toContain("Sam Rivera");
  });

  it("the certification is § 1904.32(b)(3)'s, in the first person", () => {
    // "certify that he or she has examined the OSHA 300 Log and that he or she reasonably believes,
    // based on his or her knowledge of the process by which the information was recorded, that the
    // annual summary is correct and complete."
    expect(OSHA_300A_CERTIFICATION).toContain(
      "based on my knowledge of the process by which the information was recorded",
    );
    expect(toPdfText(OSHA_300A_CERTIFICATION)).toBe(OSHA_300A_CERTIFICATION);
  });

  it("rests on part 1904 as read: equivalent forms, posting, the executive", () => {
    const source = readFileSync(
      new URL("../../../../docs/sources/29-cfr-1904-excerpts.txt", import.meta.url),
      "utf8",
    ).replace(/\s+/g, " ");
    for (const quote of [
      "You must use OSHA 300, 300-A, and 301 forms, or equivalent forms",
      "An equivalent form is one that has the same information, is as readable and understandable, and is completed using the same instructions as the OSHA form it replaces.",
      "is not altered, defaced or covered by other material",
      "The immediate supervisor of the highest ranking company official working at the establishment",
      "based on his or her knowledge of the process by which the information was recorded, that the annual summary is correct and complete",
    ]) {
      expect(source).toContain(quote);
    }
  });

  it("names the file and the industry", () => {
    expect(osha300aFileName(2026)).toBe("osha-300a-2026.pdf");
    expect(industryDescription("238220")).toBe("Specialty Trade Contractors");
    expect(industryDescription("2362")).toBe("Construction of Buildings");
    expect(industryDescription("237310")).toBe("Heavy and Civil Engineering Construction");
    expect(industryDescription("23")).toBe("Construction");
    expect(industryDescription("332710")).toBe("");
    expect(industryDescription(null)).toBe("");
    expect(industryDescription("23A")).toBe("");
  });
});
