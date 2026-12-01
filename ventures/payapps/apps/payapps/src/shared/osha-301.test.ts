// The OSHA 301 rules: every quote, label and prompt is OSHA's own text (docs/sources/osha-form-301.txt),
// the form's 18 numbered fields are all carried, and the problems, blanks and PII warnings follow the
// form's notes.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ampm,
  blankOsha301,
  OSHA_301_LABELS,
  OSHA_301_PROMPTS,
  OSHA_301_QUOTES,
  OSHA_301_SECTIONS,
  type Osha301Case,
  type Osha301Fields,
  osha301Missing,
  osha301Problems,
  piiWarnings,
} from "./osha-301";

const source = readFileSync(
  new URL("../../docs/sources/osha-form-301.txt", import.meta.url),
  "utf8",
)
  .replace(/\s+/g, " ")
  .replace(/[“”]/g, '"');
const inSource = (q: string) => source.includes(q.replace(/\s+/g, " ").replace(/[“”]/g, '"'));

const kase = (over: Partial<Osha301Case> = {}): Osha301Case => ({
  caseNumber: "3",
  employeeName: "Sam Rivera",
  occurredOn: "2026-03-10",
  outcome: "days_away",
  privacyReason: null,
  ...over,
});

const complete = (over: Partial<Osha301Fields> = {}): Osha301Fields => ({
  ...blankOsha301(),
  employeeStreet: "4 Oak Ave",
  employeeCity: "Springfield",
  employeeState: "IL",
  employeeZip: "62701",
  dateOfBirth: "1990-06-01",
  dateHired: "2021-04-12",
  sex: "male",
  physicianName: "Dr. A. Chen",
  treatedAwayFromWorksite: true,
  facilityName: "Springfield Urgent Care",
  facilityStreet: "100 Main St",
  facilityCity: "Springfield",
  facilityState: "IL",
  facilityZip: "62701",
  emergencyRoom: false,
  hospitalizedOvernight: false,
  timeBeganWork: "07:00",
  timeOfEvent: "10:15",
  activityBefore: "Carrying a bundle of conduit up a stepladder",
  whatHappened: "The ladder shifted and the worker twisted to catch the bundle",
  injuryOrIllness: "Strained lower back",
  objectOrSubstance: "Conduit bundle",
  completedBy: "Dana Owner",
  completedTitle: "President",
  completedPhone: "555-0100",
  completedOn: "2026-03-12",
  ...over,
});

describe("OSHA 301 text", () => {
  it("quotes OSHA's form and part 1904 word for word", () => {
    for (const [k, q] of Object.entries(OSHA_301_QUOTES)) expect(inSource(q), k).toBe(true);
    for (const [k, q] of Object.entries(OSHA_301_PROMPTS))
      expect(inSource(q), `prompt ${k}`).toBe(true);
    for (const t of Object.values(OSHA_301_SECTIONS)) expect(inSource(t), t).toBe(true);
  });

  it("carries all eighteen numbered fields with the form's labels", () => {
    expect(Object.keys(OSHA_301_LABELS).map(Number)).toEqual(
      Array.from({ length: 18 }, (_, i) => i + 1),
    );
    for (const [n, label] of Object.entries(OSHA_301_LABELS)) {
      if (n === "5") {
        expect(inSource("Male") && inSource("Female")).toBe(true);
        continue;
      }
      // The form capitalises "What Happened?"; the label keeps the sentence case.
      const printed = n === "15" ? "What Happened?" : label;
      expect(inSource(`${n}) ${printed}`) || inSource(`${n})* ${printed}`), `field ${n}`).toBe(
        true,
      );
    }
  });
});

describe("osha301Problems", () => {
  it("accepts a complete, consistent report", () => {
    expect(osha301Problems(kase(), complete())).toEqual([]);
  });

  it("refuses a bad time, and a time with 'cannot be determined'", () => {
    expect(osha301Problems(kase(), complete({ timeBeganWork: "7:00" }))[0]?.field).toBe(
      "timeBeganWork",
    );
    expect(osha301Problems(kase(), complete({ timeOfEvent: "24:00" }))[0]?.field).toBe(
      "timeOfEvent",
    );
    expect(
      osha301Problems(kase(), complete({ timeCannotBeDetermined: true })).map((p) => p.field),
    ).toEqual(["timeOfEvent"]);
    expect(
      osha301Problems(kase(), complete({ timeOfEvent: null, timeCannotBeDetermined: true })),
    ).toEqual([]);
  });

  it("checks the dates against each other and the injury", () => {
    expect(osha301Problems(kase(), complete({ dateOfBirth: "2026-03-10" }))[0]?.field).toBe(
      "dateOfBirth",
    );
    expect(osha301Problems(kase(), complete({ dateHired: "2026-03-11" }))[0]?.field).toBe(
      "dateHired",
    );
    // Hired the day of the injury is fine (a first-day injury).
    expect(osha301Problems(kase(), complete({ dateHired: "2026-03-10" }))).toEqual([]);
    expect(
      osha301Problems(kase(), complete({ dateOfBirth: "2000-01-01", dateHired: "1999-01-01" }))[0]
        ?.field,
    ).toBe("dateHired");
    expect(osha301Problems(kase(), complete({ completedOn: "2026-03-09" }))[0]?.field).toBe(
      "completedOn",
    );
  });

  it("keeps a date of death to a case checked as a death, on or after the injury", () => {
    expect(osha301Problems(kase(), complete({ dateOfDeath: "2026-03-20" }))[0]?.field).toBe(
      "dateOfDeath",
    );
    const death = kase({ outcome: "death" });
    expect(osha301Problems(death, complete({ dateOfDeath: "2026-03-20" }))).toEqual([]);
    expect(osha301Problems(death, complete({ dateOfDeath: "2026-03-01" }))[0]?.field).toBe(
      "dateOfDeath",
    );
  });
});

describe("osha301Missing", () => {
  it("lists every applicable blank of a new report, by number", () => {
    const missing = osha301Missing(kase(), blankOsha301());
    expect(missing).toEqual([
      "2) Street, city, state and ZIP",
      "3) Date of birth",
      "4) Date hired",
      "5) Male / Female",
      "6) Name of physician or other health care professional",
      "7) Whether treatment was given away from the worksite",
      "8) Was employee treated in an emergency room?",
      "9) Was employee hospitalized overnight as an in-patient?",
      "12) Time employee began work",
      "13) Time of event",
      "14) What was the employee doing just before the incident occurred?",
      "15) What happened?",
      "16) What was the injury or illness?",
      "Completed by, title, phone and date",
    ]);
  });

  it("does not ask for what does not apply: 7 on site, 17 ever, 18 without a death", () => {
    expect(osha301Missing(kase(), complete())).toEqual([]);
    expect(
      osha301Missing(
        kase(),
        complete({ treatedAwayFromWorksite: false, facilityName: null, objectOrSubstance: null }),
      ),
    ).toEqual([]);
    expect(osha301Missing(kase(), complete({ facilityZip: null }))).toEqual([
      "7) The facility, street, city, state and ZIP",
    ]);
    expect(osha301Missing(kase({ outcome: "death" }), complete())).toEqual(["18) Date of death"]);
    expect(
      osha301Missing(kase(), complete({ timeOfEvent: null, timeCannotBeDetermined: true })),
    ).toEqual([]);
  });
});

describe("piiWarnings", () => {
  it("flags the employee's name, a phone number or an SSN in fields 14 to 17", () => {
    expect(piiWarnings(kase(), complete())).toEqual([]);
    const w = piiWarnings(
      kase(),
      complete({
        activityBefore: "Rivera was carrying conduit",
        whatHappened: "Foreman called 555-867-5309",
        injuryOrIllness: "Back strain, SSN 123-45-6789 on file",
        objectOrSubstance: "sam's own ladder",
      }),
    );
    expect(w).toEqual([
      expect.stringMatching(/^Field 14 has the employee's name;/),
      expect.stringMatching(/^Field 15 has a phone number;/),
      expect.stringMatching(/^Field 16 has a Social Security number;/),
      expect.stringMatching(/^Field 17 has the employee's name;/),
    ]);
  });

  it("matches whole words only, and skips initials and suffixes", () => {
    // "Sam" inside "same" or "Samples" is not the name.
    expect(
      piiWarnings(kase(), complete({ whatHappened: "Same ladder as the Samples crew used" })),
    ).toEqual([]);
    expect(
      piiWarnings(
        kase({ employeeName: "J. R. Lee Jr" }),
        complete({ whatHappened: "Jr crew; J slipped" }),
      ),
    ).toEqual([]);
    expect(
      piiWarnings(
        kase({ employeeName: "José Núñez" }),
        complete({ whatHappened: "Núñez slipped" }),
      ),
    ).toHaveLength(1);
  });
});

describe("ampm", () => {
  it("prints HH:MM with AM or PM as the form asks", () => {
    expect(ampm("00:05")).toBe("12:05 AM");
    expect(ampm("07:00")).toBe("7:00 AM");
    expect(ampm("12:00")).toBe("12:00 PM");
    expect(ampm("23:59")).toBe("11:59 PM");
    expect(ampm(null)).toBe("");
    expect(ampm("7")).toBe("");
  });
});
