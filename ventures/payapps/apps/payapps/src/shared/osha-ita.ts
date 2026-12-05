// The 300A summary as the CSV that OSHA's Injury Tracking Application (ITA) takes by file upload, for
// a contractor that files electronically by March 2 (§ 1904.41; who files is `coverage` in
// osha-log.ts). Pure: the page builds the file in the browser, because the file needs the company's
// EIN and PayApps never keeps an EIN (the W-9 rule in schemas.ts); the EIN is typed, used and dropped.
//
// Every column and check below is OSHA's "Injury Tracking Application File Upload Data Dictionary:
// Establishment and Form 300A", read 2026-12-01 (docs/sources/osha-ita-300a-csv-dictionary.txt;
// src/shared/osha-ita.test.ts checks each quote is in it, and the column list against its table):
//
// - A header row with the column names, then one row per establishment. PayApps keeps one log per
//   company (osha-log.ts, § 1904.30(b)(1)), so the file has one row.
// - Values with a comma or a quote are quoted, quotes doubled. No decimals in a number field.
// - "Must" checks make OSHA reject the row (`blocking`); "should" checks are warnings OSHA flags but
//   a true figure can break (a company of 30,000 is real). Both are shown before the download.
// - size is the peak headcount's class (1, 21, 22, 3); no_injuries_illnesses is 1 with cases, 2
//   without; establishment_type (optional) is left blank, since PayApps does not ask whether a
//   company is a state or local government; change_reason (optional) is blank.
// - The cross-field checks: M1-M6 equal G-J (true by construction here, one type per case), days
//   away go with days-away cases both ways and are at least as many, transfer cases need transfer
//   days, and transfer days need a days-away or transfer case. A death with days away typed breaks
//   the second, so it is shown as a problem rather than sent for OSHA to reject.

import type { OshaSummary } from "./osha-log";

/** The data dictionary's elements, in its order. */
export const ITA_300A_COLUMNS = [
  "establishment_name",
  "ein_number",
  "company_name",
  "street_address",
  "city",
  "state",
  "zip",
  "naics_code",
  "industry_description",
  "size",
  "establishment_type",
  "year_filing_for",
  "annual_average_employees",
  "total_hours_worked",
  "no_injuries_illnesses",
  "total_deaths",
  "total_dafw_cases",
  "total_djtr_cases",
  "total_other_cases",
  "total_dafw_days",
  "total_djtr_days",
  "total_injuries",
  "total_skin_disorders",
  "total_respiratory_conditions",
  "total_poisonings",
  "total_hearing_loss",
  "total_other_illnesses",
  "change_reason",
] as const;
export type ItaColumn = (typeof ITA_300A_COLUMNS)[number];

/** Each phrase is in the data dictionary word for word (checked by the test). */
export const ITA_QUOTES = {
  header: "The first row of the Establishment and Summary file must be a header row",
  oneRow: "information for a single establishment.",
  uniqueName: "establishment MUST have a unique name.",
  einDashes: "Should not include dashes",
  poBox: "Should not contain a PO Box address",
  stateCode: "Enter the two character postal code for the U.S.",
  zip: "Must be a five or nine digit number",
  naics: "Must be a number and be 6 digits in length",
  size1: "Enter 1 if the establishment has < 20 employees",
  size21: "Enter 21 if the establishment has 20-99 employees",
  size22: "Enter 22 if the establishment has 100-249",
  size3: "Enter 3 if the establishment has 250+ employees",
  year: "Must be a four digit number",
  averageAboveZero: "Must be > 0",
  averageBelow: "Should be < 25,000",
  hoursPerEmployeeMax: "annual_average_employees must be < 8760",
  hoursPerEmployeeMin: "annual_average_employees should be > 500",
  hadCases: "Enter 1 if the establishment had injuries or",
  noCases: "Enter 2 if the establishment did not have injuries",
  wholeNumbers: "Only enter whole numbers.",
  leadingZeros: "it will strip the zeros again",
  quoteCommas: "is surrounded by quotes.",
  averageAboveCases:
    "The Annual Average Number of Employees should be greater than the total number of cases (Field G-J).",
  daysAwayNeedDays:
    "If there are cases with days away from work (Form 300A Field H), there must be days away from work (Form 300A Field K).",
  daysNeedDaysAwayCases:
    "If there are days away from work (Form 300A Field K), there must be cases with days away from work (Form 300A Field H).",
  daysAtLeastCases:
    "Days away from work (Form 300A Field K) must be equal to or greater than cases with days away from work (Form 300A Field H).",
  transferNeedsDays:
    "If there are cases with job transfer or restriction (Form 300A Field I), there must be days with job transfer or restriction (Form 300A Field",
} as const;

/** Postal codes ITA takes: the states, DC and the territories ("U.S. State or Territory"). */
export const ITA_STATE_CODES: ReadonlySet<string> = new Set(
  (
    "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ " +
    "NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY PR GU VI AS MP"
  ).split(" "),
);

export interface ItaEstablishment {
  year: number;
  establishmentName: string | null;
  /** Typed for the download only; never stored. */
  ein: string | null;
  companyName: string | null;
  street: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  naics: string | null;
  peakEmployees: number | null;
  averageEmployees: number | null;
  hoursWorked: number | null;
}

export interface ItaProblem {
  field: ItaColumn;
  message: string;
  /** true: OSHA rejects the row ("must"); false: a warning ("should"). */
  blocking: boolean;
}

const digits = (v: string | null | undefined) => (v ?? "").replace(/[\s-]/g, "");
const text = (v: string | null | undefined) => (v ?? "").replace(/\s+/g, " ").trim();
const PO_BOX = /\b(p\.?\s*o\.?\s*box|post\s+office\s+box)\b/i;

/** size: the class of the most employees at any one time in the year. */
export function itaSize(peak: number): 1 | 21 | 22 | 3 {
  if (peak < 20) return 1;
  if (peak < 100) return 21;
  if (peak < 250) return 22;
  return 3;
}

const caseCount = (s: OshaSummary) => s.deaths + s.daysAwayCases + s.transferCases + s.otherCases;

/** Everything the row breaks, OSHA's rejections first. Empty: the file will load. */
export function itaProblems(e: ItaEstablishment, s: OshaSummary): ItaProblem[] {
  const out: ItaProblem[] = [];
  const must = (field: ItaColumn, message: string) => out.push({ field, message, blocking: true });
  const should = (field: ItaColumn, message: string) =>
    out.push({ field, message, blocking: false });
  const textField = (field: ItaColumn, v: string | null, label: string, required: boolean) => {
    const t = text(v);
    if (!t && required) must(field, `Enter ${label}`);
    else if (t.length > 100)
      must(
        field,
        `${label[0]?.toUpperCase()}${label.slice(1)} is longer than OSHA's 100 characters`,
      );
  };

  textField("establishment_name", e.establishmentName, "the establishment's name", true);
  const ein = digits(e.ein);
  if (!ein) must("ein_number", "Enter the company's EIN (nine digits; it is not saved)");
  else if (!/^\d{9}$/.test(ein)) must("ein_number", "An EIN is nine digits");
  textField("company_name", e.companyName, "the company name", false);
  textField("street_address", e.street, "the establishment's street address", true);
  if (PO_BOX.test(text(e.street)))
    must(
      "street_address",
      "OSHA wants the street address where the work is run from, not a PO box",
    );
  textField("city", e.city, "the city", true);
  const st = text(e.state).toUpperCase();
  if (!st) must("state", "Enter the state");
  else if (!ITA_STATE_CODES.has(st)) must("state", "The state is a two-letter postal code");
  const zip = digits(e.zip);
  if (!zip) must("zip", "Enter the ZIP code");
  else if (!/^(\d{5}|\d{9})$/.test(zip)) must("zip", "A ZIP code is five or nine digits");
  const naics = digits(e.naics);
  if (!naics) must("naics_code", "Enter the NAICS code");
  else if (!/^\d{6}$/.test(naics))
    must("naics_code", "OSHA's upload takes a six-digit NAICS code (e.g. 238220, not 2382)");
  if (e.peakEmployees == null || e.peakEmployees < 1)
    must("size", "Enter the most employees at any one time (it sets the size class)");
  if (!/^\d{4}$/.test(String(e.year))) must("year_filing_for", "The year is four digits");

  const avg = e.averageEmployees;
  const hours = e.hoursWorked;
  if (avg == null || avg <= 0)
    must("annual_average_employees", "Enter the annual average number of employees (more than 0)");
  else if (avg >= 25_000)
    should("annual_average_employees", "OSHA expects an annual average below 25,000; check it");
  if (hours == null || hours <= 0)
    must("total_hours_worked", "Enter the total hours worked (more than 0)");
  if (avg != null && avg > 0 && hours != null && hours > 0) {
    const per = hours / avg;
    if (per >= 8760)
      must(
        "total_hours_worked",
        "Hours worked per average employee must be under 8,760 (the hours in a year)",
      );
    else if (per <= 500)
      should(
        "total_hours_worked",
        "Under 500 hours per average employee: OSHA will ask; check the hours and the average",
      );
  }
  if (avg != null && avg > 0 && caseCount(s) > 0 && avg <= caseCount(s))
    should(
      "annual_average_employees",
      "OSHA expects more employees on average than cases on the log",
    );

  if (s.daysAwayCases > 0 && s.daysAway === 0)
    must("total_dafw_days", "Days-away cases need their days away");
  if (s.daysAway > 0 && s.daysAwayCases === 0)
    must(
      "total_dafw_days",
      "Days away are entered but no case is checked days away: a death with days away is the usual cause; enter 0 days on the death or check the case days away",
    );
  if (s.daysAwayCases > 0 && s.daysAway < s.daysAwayCases)
    must("total_dafw_days", "Days away must be at least the number of days-away cases");
  if (s.transferCases > 0 && s.daysRestricted === 0)
    must("total_djtr_days", "Transfer or restriction cases need their days");
  if (s.daysRestricted > 0 && s.daysAwayCases === 0 && s.transferCases === 0)
    must(
      "total_djtr_days",
      "Days of transfer or restriction need a days-away or transfer case: enter 0 days on the death or change its outcome",
    );
  return out;
}

/** The row's values, in ITA_300A_COLUMNS order. Call it only when no problem blocks. */
export function itaRow(e: ItaEstablishment, s: OshaSummary): Record<ItaColumn, string> {
  const n = (v: number | null) => (v == null ? "" : String(Math.trunc(v)));
  return {
    establishment_name: text(e.establishmentName),
    ein_number: digits(e.ein),
    company_name: text(e.companyName),
    street_address: text(e.street),
    city: text(e.city),
    state: text(e.state).toUpperCase(),
    zip: digits(e.zip),
    naics_code: digits(e.naics),
    industry_description: "",
    size: e.peakEmployees == null ? "" : String(itaSize(e.peakEmployees)),
    establishment_type: "",
    year_filing_for: String(e.year),
    annual_average_employees: n(e.averageEmployees),
    total_hours_worked: n(e.hoursWorked),
    no_injuries_illnesses: caseCount(s) > 0 ? "1" : "2",
    total_deaths: String(s.deaths),
    total_dafw_cases: String(s.daysAwayCases),
    total_djtr_cases: String(s.transferCases),
    total_other_cases: String(s.otherCases),
    total_dafw_days: String(s.daysAway),
    total_djtr_days: String(s.daysRestricted),
    total_injuries: String(s.byType.injury),
    total_skin_disorders: String(s.byType.skin_disorder),
    total_respiratory_conditions: String(s.byType.respiratory),
    total_poisonings: String(s.byType.poisoning),
    total_hearing_loss: String(s.byType.hearing_loss),
    total_other_illnesses: String(s.byType.other_illness),
    change_reason: "",
  };
}

// csv-safe: importer-only. OSHA's ITA batch upload stores text as typed, so no apostrophe (csv-safe.ts).
/** A value quoted when it holds a comma, a quote or a line break, quotes doubled (the dictionary's rule). */
export function itaCell(v: string): string {
  return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/** The upload file: the header row, then one row per establishment. */
export function itaCsv(rows: readonly Record<ItaColumn, string>[]): string {
  const lines = [ITA_300A_COLUMNS.join(",")];
  for (const r of rows) lines.push(ITA_300A_COLUMNS.map((c) => itaCell(r[c])).join(","));
  return `${lines.join("\r\n")}\r\n`;
}

/** The year's address parts as the one line the 300A prints. */
export function joinAddress(p: {
  street: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
}): string | null {
  const tail = [text(p.state).toUpperCase(), text(p.zip)].filter(Boolean).join(" ");
  const line = [text(p.street), text(p.city), tail].filter(Boolean).join(", ");
  return line || null;
}
