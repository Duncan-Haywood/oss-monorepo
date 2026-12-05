// OSHA injury and illness records (29 CFR part 1904): the 300 Log a contractor keeps, the 300A
// annual summary it posts and, at 20 or more employees, files with OSHA, and who has to do either.
// Pure: the worker stores what the user typed (osha_cases, osha_years) and computes the rest on read.
//
// Every rule below is quoted from part 1904 as read 2026-12-01 from the eCFR
// (docs/sources/29-cfr-1904-excerpts.txt; src/shared/osha-log.test.ts checks each quote is in it).
// Whether a case is recordable and work-related at all (§§ 1904.4 to 1904.7) is the employer's
// judgment: PayApps records the cases the user enters and never decides recordability.
//
// - The outcome column is the most serious one. § 1904.7(b)(4) checks job transfer or restriction
//   only "When an injury or illness involves restricted work or job transfer but does not involve
//   death or days away from work", so a death outranks days away, which outrank a transfer, which
//   outranks other recordable cases.
// - Days are calendar days, counted from the day after the injury (§ 1904.7(b)(3)(i), (iv)), and may be
//   capped: "entering 180 in the total days away column will be considered adequate" (§ 1904.7(b)(3)(vii)).
//   A case counts in the year it happened, even when its days run into the next (§ 1904.7(b)(3)(ix)).
// - Privacy concern cases are exactly § 1904.29(b)(7)'s six kinds ("this is a complete list",
//   (b)(8)); the log shows "privacy case" in place of the name ((b)(6)). The last kind, an employee's
//   request, covers "Other illnesses" only, so an injury cannot be made one on request.
// - Injury or illness type: the six type columns of OSHA's Form 300 (column M: injury, skin disorder,
//   respiratory condition, poisoning, hearing loss, all other illnesses). Part 1904 names the forms
//   (§ 1904.29(a)) but not these columns' list; § 1904.10 and § 1904.11 send hearing loss and
//   tuberculosis to their own columns.
// - Who keeps records: more than ten employees at any time in the last calendar year (§ 1904.1(a)),
//   unless partially exempt by industry (§ 1904.2); construction (NAICS 23) is not on that list.
//   Short-term job sites (under a year) may share one log (§ 1904.30(b)(1)), which is how this one
//   log is meant: one per company, every job on it.
// - Electronic filing, by March 2 of the next year (§ 1904.41(c)): the 300A at 20-249 employees in an
//   appendix A industry (all of NAICS 23) or at 250 or more ((a)(1)); the 300 and 301 at 100 or more
//   in an appendix B industry, where construction has only 2381, foundation, structure and building
//   exterior contractors ((a)(2)). "Employees" is the establishment's count at any time in the year
//   the form covers. PayApps does not file anything with OSHA.
// - The 300A: column totals (zeros when there were no cases), the year, company, establishment and
//   address, the annual average employees and total hours worked (§ 1904.32(b)(2)), certified by a
//   company executive ((b)(3)), posted from February 1 until April 30 ((b)(6)); every record is kept
//   five years after the year ends (§ 1904.33(a)).

export const OSHA_OUTCOMES = ["death", "days_away", "job_transfer", "other_recordable"] as const;
export type OshaOutcome = (typeof OSHA_OUTCOMES)[number];

export const OSHA_OUTCOME_LABELS: Record<OshaOutcome, string> = {
  death: "Death",
  days_away: "Days away from work",
  job_transfer: "Job transfer or restriction",
  other_recordable: "Other recordable case",
};

export const OSHA_CASE_TYPES = [
  "injury",
  "skin_disorder",
  "respiratory",
  "poisoning",
  "hearing_loss",
  "other_illness",
] as const;
export type OshaCaseType = (typeof OSHA_CASE_TYPES)[number];

export const OSHA_CASE_TYPE_LABELS: Record<OshaCaseType, string> = {
  injury: "Injury",
  skin_disorder: "Skin disorder",
  respiratory: "Respiratory condition",
  poisoning: "Poisoning",
  hearing_loss: "Hearing loss",
  other_illness: "All other illnesses",
};

/** § 1904.29(b)(7)(i)-(vi), in order. */
export const OSHA_PRIVACY_REASONS = [
  "intimate_body_part",
  "sexual_assault",
  "mental_illness",
  "hiv_hepatitis_tb",
  "contaminated_sharps",
  "illness_on_request",
] as const;
export type OshaPrivacyReason = (typeof OSHA_PRIVACY_REASONS)[number];

export const OSHA_PRIVACY_REASON_LABELS: Record<OshaPrivacyReason, string> = {
  intimate_body_part: "An injury or illness to an intimate body part or the reproductive system",
  sexual_assault: "An injury or illness resulting from a sexual assault",
  mental_illness: "Mental illness",
  hiv_hepatitis_tb: "HIV infection, hepatitis, or tuberculosis",
  contaminated_sharps:
    "A needlestick or cut from a sharp object contaminated with another person's blood or other potentially infectious material",
  illness_on_request: "Another illness, where the employee asks that their name not be entered",
};

/** What the log prints in the name column for a privacy concern case (§ 1904.29(b)(6)). */
export const PRIVACY_CASE_NAME = "Privacy case";

/** § 1904.7(b)(3)(vii): 180 entered for a longer count "will be considered adequate". */
export const OSHA_DAY_CAP = 180;
/** § 1904.29(b)(3): entered "within seven (7) calendar days of receiving information". */
export const OSHA_RECORD_WITHIN_DAYS = 7;

export const OSHA_QUOTES = {
  restrictedOnlyWithout:
    "When an injury or illness involves restricted work or job transfer but does not involve death or days away from work",
  dayCap: "entering 180 in the total days away column will be considered adequate",
  countFromNextDay:
    "you begin counting days away on the day after the injury occurred or the illness began",
  calendarDays:
    "You must count the number of calendar days the employee was unable to work as a result of the injury or illness, regardless of whether or not the employee was scheduled to work on those day(s).",
  sevenDays:
    "within seven (7) calendar days of receiving information that a recordable injury or illness has occurred",
  privacyName: "enter “privacy case” in the space normally used for the employee's name",
  privacyComplete:
    "this is a complete list of all injuries and illnesses considered privacy concern cases",
  otherIllnessesOnRequest:
    "Other illnesses, if the employee voluntarily requests that his or her name not be entered on the log",
  smallCompany:
    "If your company had 10 or fewer employees at all times during the last calendar year, you do not need to keep OSHA injury and illness records",
  shortTermSites:
    "You may keep one OSHA 300 Log that covers all of your short-term establishments.",
  summaryContents:
    "Enter the calendar year covered, the company's name, establishment name, establishment address, annual average number of employees covered by the OSHA 300 Log, and the total hours worked by all employees covered by the OSHA 300 Log.",
  zeros: "if you had no recordable cases, enter zeros for each column total",
  certify: "A company executive must certify",
  posting:
    "You must post the summary no later than February 1 of the year following the year covered by the records and keep the posting in place until April 30.",
  retention: "for five (5) years following the end of the calendar year that these records cover",
  fatality:
    "Within eight (8) hours after the death of any employee as a result of a work-related incident",
  severe:
    "Within twenty-four (24) hours after the in-patient hospitalization of one or more employees or an employee's amputation or an employee's loss of an eye",
  submit300A:
    "If your establishment had 20-249 employees at any time during the previous calendar year",
  submit300A250:
    "If your establishment had 250 or more employees at any time during the previous calendar year",
  submitByMarch2: "by March 2 of the year after the calendar year covered by the form(s)",
  appendixAConstruction: "23 Construction.",
  appendixB2381: "2381 Foundation, Structure, and Building Exterior Contractors.",
} as const;

export interface OshaCaseInput {
  caseNumber: string;
  employeeName: string;
  jobTitle: string | null;
  /** YYYY-MM-DD. */
  occurredOn: string;
  /** Where the event occurred (the job, or a place on it). */
  location: string | null;
  /** The injury or illness, the parts of the body affected, and what caused it. */
  description: string;
  outcome: OshaOutcome;
  daysAway: number;
  daysRestricted: number;
  caseType: OshaCaseType;
  privacyReason: OshaPrivacyReason | null;
}

export interface OshaCaseProblem {
  field: "outcome" | "daysAway" | "daysRestricted" | "privacyReason";
  message: string;
}

/**
 * What is inconsistent in a case as typed. Day counts above 180 are refused by the schema; here the
 * outcome is checked against the counts (the most serious outcome wins), and an "on request"
 * privacy case against the case type.
 */
export function caseProblems(c: OshaCaseInput): OshaCaseProblem[] {
  const out: OshaCaseProblem[] = [];
  if (c.daysAway > 0 && (c.outcome === "job_transfer" || c.outcome === "other_recordable")) {
    out.push({
      field: "outcome",
      message:
        "A case with days away from work is checked as days away (or death), not as a transfer or other case",
    });
  }
  if (c.outcome === "days_away" && c.daysAway < 1) {
    out.push({
      field: "daysAway",
      message:
        "Enter the days away (counted from the day after the injury; an estimate while the employee is still out)",
    });
  }
  if (c.outcome === "job_transfer" && c.daysRestricted < 1) {
    out.push({
      field: "daysRestricted",
      message: "Enter the days of job transfer or restriction (an estimate while it lasts)",
    });
  }
  if (c.daysRestricted > 0 && c.outcome === "other_recordable") {
    out.push({
      field: "outcome",
      message:
        "A case with days of job transfer or restriction is checked as a transfer, not as an other case",
    });
  }
  if (c.privacyReason === "illness_on_request" && c.caseType === "injury") {
    out.push({
      field: "privacyReason",
      message:
        "An employee's request makes a privacy case of an illness only; for an injury, pick one of the listed kinds or leave it off",
    });
  }
  return out;
}

/** The name column: "Privacy case" for a privacy concern case, else the employee's name. */
export function logName(c: Pick<OshaCaseInput, "employeeName" | "privacyReason">): string {
  return c.privacyReason ? PRIVACY_CASE_NAME : c.employeeName;
}

export function capDays(n: number): number {
  return Math.max(0, Math.min(OSHA_DAY_CAP, Math.trunc(n)));
}

/** Calendar days away so far: from the day after the injury to the day before the return, capped. */
export function daysAwaySoFar(occurredOn: string, returnedOn: string): number {
  return capDays(dayDiff(occurredOn, returnedOn) - 1);
}

/** The last day to enter a case on the log: seven calendar days after the employer learned of it. */
export function recordBy(learnedOn: string): string {
  return addDays(learnedOn, OSHA_RECORD_WITHIN_DAYS);
}

export interface OshaSummary {
  year: number;
  cases: number;
  deaths: number;
  daysAwayCases: number;
  transferCases: number;
  otherCases: number;
  daysAway: number;
  daysRestricted: number;
  byType: Record<OshaCaseType, number>;
}

/** The 300A's column totals for one year's cases (zeros when there were none). */
export function summarise(
  year: number,
  cases: readonly Pick<
    OshaCaseInput,
    "occurredOn" | "outcome" | "daysAway" | "daysRestricted" | "caseType"
  >[],
): OshaSummary {
  const byType = Object.fromEntries(OSHA_CASE_TYPES.map((t) => [t, 0])) as Record<
    OshaCaseType,
    number
  >;
  const s: OshaSummary = {
    year,
    cases: 0,
    deaths: 0,
    daysAwayCases: 0,
    transferCases: 0,
    otherCases: 0,
    daysAway: 0,
    daysRestricted: 0,
    byType,
  };
  for (const c of cases) {
    if (yearOf(c.occurredOn) !== year) continue;
    s.cases++;
    if (c.outcome === "death") s.deaths++;
    else if (c.outcome === "days_away") s.daysAwayCases++;
    else if (c.outcome === "job_transfer") s.transferCases++;
    else s.otherCases++;
    s.daysAway += capDays(c.daysAway);
    s.daysRestricted += capDays(c.daysRestricted);
    s.byType[c.caseType]++;
  }
  return s;
}

export interface OshaDates {
  /** Post the 300A no later than this day... */
  postBy: string;
  /** ...and keep it up until this day. */
  postUntil: string;
  /** File electronically by this day, when filing applies. */
  submitBy: string;
  /** Keep the log, the privacy case list, the 300A and the 301s through this day. */
  keepUntil: string;
}

export function yearDates(year: number): OshaDates {
  return {
    postBy: `${year + 1}-02-01`,
    postUntil: `${year + 1}-04-30`,
    submitBy: `${year + 1}-03-02`,
    keepUntil: `${year + 5}-12-31`,
  };
}

export interface OshaCoverageInput {
  /** Six-digit (or shorter) NAICS code; null when not typed. */
  naics: string | null;
  /** The most employees at any one time in the year the log covers. */
  peakEmployees: number | null;
  /** The same for the year before, which decides whether this year's log must be kept. */
  peakEmployeesYearBefore: number | null;
}

export interface OshaCoverage {
  /** true: § 1904.1 requires the log this year; false: a company of ten or fewer; null: not known. */
  mustKeep: boolean | null;
  /** File the 300A electronically by March 2 next year; null when the count or code is missing. */
  file300A: boolean | null;
  /** File the 300 and 301 data electronically too; null when the count or code is missing. */
  file300And301: boolean | null;
  /** Why, in a sentence each, for the page. */
  reasons: string[];
}

const isConstruction = (naics: string | null) => !!naics && /^23\d*$/.test(naics.trim());
const isAppendixB2381 = (naics: string | null) => !!naics && /^2381\d*$/.test(naics.trim());

/**
 * Who keeps and who files, for a contractor. Only construction codes are encoded: for any other code
 * the filing answers are null (the page sends the user to part 1904's appendices).
 */
export function coverage(i: OshaCoverageInput): OshaCoverage {
  const reasons: string[] = [];
  let mustKeep: boolean | null = null;
  if (i.peakEmployeesYearBefore != null) {
    mustKeep = i.peakEmployeesYearBefore > 10;
    reasons.push(
      mustKeep
        ? "More than ten employees at some time last year: the log is required this year (§ 1904.1(a)(2))."
        : "Ten or fewer employees at all times last year: the log is not required unless OSHA or BLS asks in writing (§ 1904.1(a)(1)). Deaths, in-patient hospitalizations, amputations and losses of an eye must still be reported (§ 1904.39).",
    );
  }
  if (mustKeep === false) {
    // § 1904.41 asks for information "that you are required to keep under this part": with no log
    // required this year, there is nothing to file, whatever this year's headcount.
    reasons.push(
      "With no log required this year, there is nothing to file electronically (§ 1904.41 covers the records you must keep), unless OSHA asks in writing.",
    );
    return { mustKeep, file300A: false, file300And301: false, reasons };
  }
  if (i.peakEmployees == null || !i.naics?.trim()) {
    reasons.push(
      "Enter the year's peak headcount and your NAICS code to see whether electronic filing applies.",
    );
    return { mustKeep, file300A: null, file300And301: null, reasons };
  }
  const n = i.peakEmployees;
  if (!isConstruction(i.naics)) {
    if (n >= 250) {
      reasons.push(
        "250 or more employees: the 300A is filed electronically whatever the industry, when the records are required (§ 1904.41(a)(1)(ii)).",
      );
      return { mustKeep, file300A: true, file300And301: null, reasons };
    }
    reasons.push(
      "PayApps encodes the filing lists for construction (NAICS 23) only; check appendices A and B to subpart E of part 1904 for your code.",
    );
    return { mustKeep, file300A: null, file300And301: null, reasons };
  }
  const file300A = n >= 20;
  const file300And301 = n >= 100 && isAppendixB2381(i.naics);
  if (n >= 250)
    reasons.push("250 or more employees: file the 300A electronically (§ 1904.41(a)(1)(ii)).");
  else if (file300A)
    reasons.push(
      "20 to 249 employees in construction (appendix A, NAICS 23): file the 300A electronically (§ 1904.41(a)(1)(i)).",
    );
  else reasons.push("Fewer than 20 employees: no electronic filing, unless OSHA asks.");
  if (file300And301)
    reasons.push(
      "100 or more employees in NAICS 2381 (appendix B): file the 300 log and 301 reports electronically as well (§ 1904.41(a)(2)).",
    );
  else if (n >= 100)
    reasons.push(
      "Appendix B lists only 2381 among construction codes, so the 300 and 301 are not filed electronically.",
    );
  return { mustKeep, file300A, file300And301, reasons };
}

// ---- dates --------------------------------------------------------------------------------------

function toUtc(d: string): number {
  const [y, m, day] = d.split("-").map(Number);
  return Date.UTC(y as number, (m as number) - 1, day as number);
}
function dayDiff(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / 86_400_000);
}
function addDays(d: string, n: number): string {
  return new Date(toUtc(d) + n * 86_400_000).toISOString().slice(0, 10);
}
export function yearOf(d: string): number {
  return Number(d.slice(0, 4));
}
