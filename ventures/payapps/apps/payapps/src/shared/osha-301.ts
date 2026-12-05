// OSHA Form 301, the Injury and Illness Incident Report, kept as an equivalent form for each case on
// the company's 300 Log (src/shared/osha-log.ts). Pure: the worker stores what the user typed
// (osha_incident_reports) and computes what is missing, what is inconsistent and what to warn about.
//
// The form's fields, numbers and wording are OSHA's Form 301 (Rev. 04/2004) as printed in OSHA's
// recordkeeping forms package; the rules are quoted from 29 CFR part 1904. Both were read 2026-12-01
// and kept in docs/sources/osha-form-301.txt; src/shared/osha-301.test.ts checks each quote is there.
//
// - Every recordable case on the 300 Log gets a 301 or an equivalent form (§ 1904.29(b)(2)), within
//   seven calendar days (§ 1904.29(b)(3)). An equivalent form "has the same information, is as
//   readable and understandable, and is completed using the same instructions" ((b)(4)); a computer
//   may keep the records "if the computer can produce equivalent forms when they are needed" ((b)(5)).
//   So this module carries all eighteen numbered fields and the "Completed by" block, and the PDF
//   prints them under the form's own numbers and section titles.
// - Fields 1, 10 and 11 (full name, case number, date) are the case's own; they are never typed twice.
// - Fields 14 to 17 carry the form's note: no personally identifiable information about the workers
//   involved ("no names, phone numbers, or Social Security numbers"). `piiWarnings` flags the
//   employee's name, a phone number or an SSN typed there; it warns, it does not refuse.
// - Field 17 "If this question does not apply to the incident, leave it blank"; field 7 applies only
//   "If treatment was given away from the worksite"; field 18 only "If the employee died". None of the
//   three counts as missing when it does not apply.
// - A privacy concern case may be described with discretion on the 301 too (§ 1904.29(b)(9)).
// - Copies (§ 1904.35(b)(2)(v)): the employee, a former employee or their personal representative gets
//   the whole report by the end of the next business day; an authorized employee representative gets
//   only the section "Tell us about the case", within 7 calendar days. The form's own heading for that
//   section is "Information about the case" (fields 10 to 18), so the representative's copy is those.
// - The 301 need not be updated later (§ 1904.33(b)(3)), and is kept five years after the year ends
//   (§ 1904.33(a), quoted in osha-log.ts).

/** The quotes this module relies on, each checked against docs/sources/osha-form-301.txt. */
export const OSHA_301_QUOTES = {
  everyCase:
    "You must complete an OSHA 301 Incident Report form, or an equivalent form, for each recordable injury or illness entered on the OSHA 300 Log.",
  equivalent:
    "An equivalent form is one that has the same information, is as readable and understandable, and is completed using the same instructions as the OSHA form it replaces.",
  computer: "if the computer can produce equivalent forms when they are needed",
  allTheInformation:
    "To be considered an equivalent form, any substitute must contain all the information asked for on this form.",
  noPii:
    "Please do not include any personally identifiable information (PII) pertaining to worker(s) involved in the incident (e.g., no names, phone numbers, or Social Security numbers).",
  field17Blank: "If this question does not apply to the incident, leave it blank.",
  privacyDiscretion:
    "you may use discretion in describing the injury or illness on both the OSHA 300 and 301 forms",
  employeeCopy: "by the end of the next business day",
  representativeCopy:
    "You are only required to give the authorized employee representative information from the OSHA 301 Incident Report section titled “Tell us about the case.”",
  representativeWithin: "within 7 calendar days",
  noUpdate: "No, you are not required to update the OSHA 301 Incident Reports",
  confidential:
    "This form contains information relating to employee health and must be used in a manner that protects the confidentiality of employees to the extent possible while the information is being used for occupational safety and health purposes.",
} as const;

/** The form's labels, word for word (Rev. 04/2004), keyed by field number. */
export const OSHA_301_LABELS = {
  1: "Full name",
  2: "Street",
  3: "Date of birth",
  4: "Date hired",
  5: "Male / Female",
  6: "Name of physician or other health care professional",
  7: "If treatment was given away from the worksite, where was it given?",
  8: "Was employee treated in an emergency room?",
  9: "Was employee hospitalized overnight as an in-patient?",
  10: "Case number from the Log",
  11: "Date of injury or illness",
  12: "Time employee began work",
  13: "Time of event",
  14: "What was the employee doing just before the incident occurred?",
  15: "What happened?",
  16: "What was the injury or illness?",
  17: "What object or substance directly harmed the employee?",
  18: "If the employee died, when did death occur?",
} as const;

/** The form's prompts under fields 14 to 17, with OSHA's examples, for the page. */
export const OSHA_301_PROMPTS = {
  14: "Describe the activity, as well as the tools, equipment, or material the employee was using. Be specific. Examples: “climbing a ladder while carrying roofing materials”; “spraying chlorine from hand sprayer”; “daily computer key-entry.”",
  15: "Tell us how the injury occurred. Examples: “When ladder slipped on wet floor, worker fell 20 feet”; “Worker was sprayed with chlorine when gasket broke during replacement”; “Worker developed soreness in wrist over time.”",
  16: "Tell us the part of the body that was affected and how it was affected. Examples: “strained back”; “chemical burn, hand”; “carpal tunnel syndrome.”",
  17: "Examples: “concrete floor”; “chlorine”; “radial arm saw.” If this question does not apply to the incident, leave it blank.",
} as const;

export const OSHA_301_SECTIONS = {
  employee: "Information about the employee",
  physician: "Information about the physician or other health care professional",
  case: "Information about the case",
} as const;

export const OSHA_301_SEX = ["male", "female"] as const;
export type Osha301Sex = (typeof OSHA_301_SEX)[number];

/** What the user types on the 301 (fields 1, 10 and 11 come from the case). */
export interface Osha301Fields {
  employeeStreet: string | null;
  employeeCity: string | null;
  employeeState: string | null;
  employeeZip: string | null;
  /** YYYY-MM-DD. */
  dateOfBirth: string | null;
  dateHired: string | null;
  sex: Osha301Sex | null;
  physicianName: string | null;
  facilityName: string | null;
  facilityStreet: string | null;
  facilityCity: string | null;
  facilityState: string | null;
  facilityZip: string | null;
  /** Field 7 applies: treatment was given away from the worksite. */
  treatedAwayFromWorksite: boolean | null;
  emergencyRoom: boolean | null;
  hospitalizedOvernight: boolean | null;
  /** "HH:MM", 24-hour; printed as 7:00 AM. */
  timeBeganWork: string | null;
  timeOfEvent: string | null;
  timeCannotBeDetermined: boolean;
  activityBefore: string | null;
  whatHappened: string | null;
  injuryOrIllness: string | null;
  objectOrSubstance: string | null;
  dateOfDeath: string | null;
  completedBy: string | null;
  completedTitle: string | null;
  completedPhone: string | null;
  completedOn: string | null;
}

export const OSHA_301_TEXT_FIELDS = [
  "employeeStreet",
  "employeeCity",
  "employeeState",
  "employeeZip",
  "physicianName",
  "facilityName",
  "facilityStreet",
  "facilityCity",
  "facilityState",
  "facilityZip",
  "activityBefore",
  "whatHappened",
  "injuryOrIllness",
  "objectOrSubstance",
  "completedBy",
  "completedTitle",
  "completedPhone",
] as const satisfies readonly (keyof Osha301Fields)[];

export function blankOsha301(): Osha301Fields {
  return {
    employeeStreet: null,
    employeeCity: null,
    employeeState: null,
    employeeZip: null,
    dateOfBirth: null,
    dateHired: null,
    sex: null,
    physicianName: null,
    facilityName: null,
    facilityStreet: null,
    facilityCity: null,
    facilityState: null,
    facilityZip: null,
    treatedAwayFromWorksite: null,
    emergencyRoom: null,
    hospitalizedOvernight: null,
    timeBeganWork: null,
    timeOfEvent: null,
    timeCannotBeDetermined: false,
    activityBefore: null,
    whatHappened: null,
    injuryOrIllness: null,
    objectOrSubstance: null,
    dateOfDeath: null,
    completedBy: null,
    completedTitle: null,
    completedPhone: null,
    completedOn: null,
  };
}

/** What the 301 reads from the case on the log. */
export interface Osha301Case {
  caseNumber: string;
  employeeName: string;
  occurredOn: string;
  outcome: "death" | "days_away" | "job_transfer" | "other_recordable";
  privacyReason: string | null;
}

export interface Osha301Problem {
  field: keyof Osha301Fields;
  message: string;
}

const isTime = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

/** What is inconsistent as typed; the worker refuses a save with any of these. */
export function osha301Problems(c: Osha301Case, f: Osha301Fields): Osha301Problem[] {
  const out: Osha301Problem[] = [];
  for (const k of ["timeBeganWork", "timeOfEvent"] as const) {
    const v = f[k];
    if (v && !isTime(v)) out.push({ field: k, message: "Enter a time as HH:MM (00:00 to 23:59)" });
  }
  if (f.timeOfEvent && f.timeCannotBeDetermined) {
    out.push({
      field: "timeOfEvent",
      message: "Enter the time of the event or check that it cannot be determined, not both",
    });
  }
  if (f.dateOfBirth && f.dateOfBirth >= c.occurredOn) {
    out.push({ field: "dateOfBirth", message: "The date of birth must be before the injury" });
  }
  if (f.dateHired && f.dateHired > c.occurredOn) {
    out.push({
      field: "dateHired",
      message: "The date hired is after the date of injury or illness; check both",
    });
  }
  if (f.dateHired && f.dateOfBirth && f.dateHired <= f.dateOfBirth) {
    out.push({ field: "dateHired", message: "The date hired must be after the date of birth" });
  }
  if (f.dateOfDeath && c.outcome !== "death") {
    out.push({
      field: "dateOfDeath",
      message:
        "A date of death goes with a case checked as a death on the log; change the case first",
    });
  }
  if (f.dateOfDeath && f.dateOfDeath < c.occurredOn) {
    out.push({
      field: "dateOfDeath",
      message: "The date of death cannot be before the injury or illness",
    });
  }
  if (f.completedOn && f.completedOn < c.occurredOn) {
    out.push({
      field: "completedOn",
      message: "The report is completed on or after the date of injury or illness",
    });
  }
  return out;
}

const has = (v: string | null | undefined) => !!v?.trim();

/**
 * The form's fields still blank, by number and label ("2) Street, city, state and ZIP"). Fields that
 * do not apply (7 without treatment away from the worksite, 17 when nothing harmed the employee, 18
 * without a death) are not listed; field 17 never is, since the form says to leave it blank.
 */
export function osha301Missing(c: Osha301Case, f: Osha301Fields): string[] {
  const out: string[] = [];
  if (
    !has(f.employeeStreet) ||
    !has(f.employeeCity) ||
    !has(f.employeeState) ||
    !has(f.employeeZip)
  )
    out.push("2) Street, city, state and ZIP");
  if (!f.dateOfBirth) out.push(`3) ${OSHA_301_LABELS[3]}`);
  if (!f.dateHired) out.push(`4) ${OSHA_301_LABELS[4]}`);
  if (!f.sex) out.push(`5) ${OSHA_301_LABELS[5]}`);
  if (!has(f.physicianName)) out.push(`6) ${OSHA_301_LABELS[6]}`);
  if (f.treatedAwayFromWorksite == null)
    out.push("7) Whether treatment was given away from the worksite");
  else if (
    f.treatedAwayFromWorksite &&
    (!has(f.facilityName) ||
      !has(f.facilityStreet) ||
      !has(f.facilityCity) ||
      !has(f.facilityState) ||
      !has(f.facilityZip))
  )
    out.push("7) The facility, street, city, state and ZIP");
  if (f.emergencyRoom == null) out.push(`8) ${OSHA_301_LABELS[8]}`);
  if (f.hospitalizedOvernight == null) out.push(`9) ${OSHA_301_LABELS[9]}`);
  if (!f.timeBeganWork) out.push(`12) ${OSHA_301_LABELS[12]}`);
  if (!f.timeOfEvent && !f.timeCannotBeDetermined) out.push(`13) ${OSHA_301_LABELS[13]}`);
  if (!has(f.activityBefore)) out.push(`14) ${OSHA_301_LABELS[14]}`);
  if (!has(f.whatHappened)) out.push(`15) ${OSHA_301_LABELS[15]}`);
  if (!has(f.injuryOrIllness)) out.push(`16) ${OSHA_301_LABELS[16]}`);
  if (c.outcome === "death" && !f.dateOfDeath) out.push("18) Date of death");
  if (!has(f.completedBy) || !has(f.completedTitle) || !has(f.completedPhone) || !f.completedOn)
    out.push("Completed by, title, phone and date");
  return out;
}

const PHONE = /(?:\+?1[\s.-]?)?\(?\b\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/;
const SSN = /\b\d{3}-\d{2}-\d{4}\b/;

/** Words of the employee's name long enough to flag (initials and "Jr" are not). */
function nameWords(name: string): string[] {
  return name
    .split(/[\s,.'-]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !/^(jr|sr|iii)$/i.test(w));
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Fields 14 to 17 ask for no names, phone numbers or Social Security numbers. One warning per field
 * that holds the employee's name (any word of it, whole word, any case), a phone number or an SSN.
 * SSN is checked first so a "123-45-6789" is not also called a phone number.
 */
export function piiWarnings(c: Pick<Osha301Case, "employeeName">, f: Osha301Fields): string[] {
  const out: string[] = [];
  const words = nameWords(c.employeeName);
  const fields = [
    [14, f.activityBefore],
    [15, f.whatHappened],
    [16, f.injuryOrIllness],
    [17, f.objectOrSubstance],
  ] as const;
  for (const [n, v] of fields) {
    if (!v) continue;
    const found: string[] = [];
    if (words.some((w) => new RegExp(`(^|[^\\p{L}])${escapeRe(w)}($|[^\\p{L}])`, "iu").test(v)))
      found.push("the employee's name");
    if (SSN.test(v)) found.push("a Social Security number");
    else if (PHONE.test(v)) found.push("a phone number");
    if (found.length)
      out.push(
        `Field ${n} has ${found.join(" and ")}; OSHA asks for no names, phone numbers or Social Security numbers in fields 14 to 17.`,
      );
  }
  return out;
}

/** "07:05" -> "7:05 AM", "13:30" -> "1:30 PM", as the form's HH:MM with AM or PM. */
export function ampm(t: string | null): string {
  if (!t || !isTime(t)) return "";
  const [h, m] = t.split(":").map(Number) as [number, number];
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** Which copy: the whole report, or the case section only for an authorized employee representative. */
export const OSHA_301_COPIES = ["full", "representative"] as const;
export type Osha301Copy = (typeof OSHA_301_COPIES)[number];
