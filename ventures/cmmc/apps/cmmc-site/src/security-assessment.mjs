// Free CMMC security assessment and continuous monitoring template (.xlsx), built with the site
// (nothing committed): the records a small shop keeps for two 5-point Level 2 Security Assessment
// requirements of NIST SP 800-171 Rev. 2 that no other free template here reaches:
// 3.12.1 (periodically assess the security controls to determine if they are effective) and 3.12.3
// (monitor the security controls on an ongoing basis). At CMMC Level 2 these are CA.L2-3.12.1 and
// CA.L2-3.12.3. 3.12.2 (the plan of action) is the POA&M template's; 3.12.4 (the SSP) is the SSP
// template's. This file points findings at the POA&M rather than keeping a second one.
//
// Three sheets the shop fills in:
// - "Schedule": the 14 requirement families, prefilled with their requirement count and the points
//   they carry in the SPRS score, and the shop's own assessment frequency for each (3.12.1's first
//   objective: "the frequency ... is defined"). The Check looks in the Assessments sheet for a complete
//   assessment of that family (or of All families) within the frequency.
// - "Assessments": one row per assessment done (3.12.1's second objective): date, family, which
//   requirements, the SP 800-171A method (examine, interview, test), who assessed, the result, what was
//   found and the POA&M item a finding went on, with a worked-out Check.
// - "Monitoring": the ongoing activities (3.12.3): what is watched, which requirements it shows are
//   still working, how often, who does it, when it was last done, the last result and the follow-up,
//   with a worked-out Check.
// A Summary counts what is open, and the Read me maps the 3 SP 800-171A objectives (from apps/cmmc's
// official-text.json, so the wording cannot drift) to the place that shows each, then lists
// monitoring activities a small shop commonly runs (ours, as suggestions).
//
// The checks are our reading of what a self-assessment looks for, not a rule: SP 800-171 sets no
// frequency for 3.12.1 or 3.12.3 and no columns. SUGGESTED_DAYS (a yearly assessment of each family)
// is offered as our default in the column note and on the page; the sheet itself leaves the frequency
// blank, since defining it is the shop's job. 32 CFR 170.16 asks for a Level 2 self-assessment every
// three years and an affirmation every year; neither is the 3.12.1 frequency.
//
// There is no app import for this file (the workspace keeps it as evidence on 3.12.1 and 3.12.3,
// hashed on arrival); test/security-assessment.test.mjs recalculates it in LibreOffice.
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { AUDIT_LOG_PATH } from "./audit-log.mjs";
import { PATCH_LOG_PATH } from "./patch-antivirus-log.mjs";
import { POAM_PATH, poamVerdict } from "./poam-rules.mjs";
import { TEMPLATE_PATH as POAM_TEMPLATE_PATH } from "./poam-template.mjs";
import { RISK_PATH } from "./risk-assessment.mjs";
import { SHORT_NAME } from "./site.mjs";
import { FAMILIES, REQUIREMENTS } from "./sprs.mjs";
import { SSP_PATH } from "./ssp-template.mjs";

export const CA_PATH = "/cmmc-continuous-monitoring-template";
export const CA_FILE = "cmmc-security-assessment-continuous-monitoring-template.xlsx";
export const SCHEDULE_SHEET = "Schedule";
export const ASSESSMENT_SHEET = "Assessments";
export const MONITORING_SHEET = "Monitoring";
export const ASSESSMENT_ROWS = 300;
export const MONITORING_ROWS = 100;
export const FIRST = 2;
export const LAST_SCHEDULE = FIRST + FAMILIES.length - 1;
export const LAST_ASSESSMENT = FIRST + ASSESSMENT_ROWS - 1;
export const LAST_MONITORING = FIRST + MONITORING_ROWS - 1;
export const NIST_IDS = ["3.12.1", "3.12.3"];
/** Our suggested assessment frequency (days), offered in the notes; never written into the sheet. */
export const SUGGESTED_DAYS = 365;
/** The Family value that counts as an assessment of every family. */
export const ALL = "All";

export const FAMILY_CODES = FAMILIES.map(([, code]) => code);
export const METHODS = ["Examine", "Interview", "Test", "Examine and interview", "All three"];
export const RESULTS = ["Effective", "Partly effective", "Not effective"];
export const LAST_RESULTS = ["No issues", "Issues found"];

const letter = (i) => String.fromCharCode(65 + i);

/** Schedule columns. `fixed`: prefilled from sprs.mjs, not for the shop to edit. */
export const SCHEDULE_COLUMNS = [
  {
    key: "family",
    header: "Family",
    width: 9,
    fixed: true,
    about: "The family's two-letter code.",
  },
  {
    key: "name",
    header: "Family name",
    width: 34,
    fixed: true,
    about: "The NIST SP 800-171 Rev. 2 family name.",
  },
  {
    key: "count",
    header: "Requirements",
    width: 13,
    fixed: true,
    about: "How many of the 110 requirements are in the family.",
  },
  {
    key: "points",
    header: "Points at stake",
    width: 13,
    fixed: true,
    about:
      "The points the family's requirements carry in the SPRS score (DoD Assessment Methodology): what the score loses if none of them is met.",
  },
  {
    key: "days",
    header: "Assess every (days)",
    width: 14,
    about: `How often you assess the family's controls, in days: the frequency 3.12.1 asks you to define. SP 800-171 sets none. ${SUGGESTED_DAYS} (once a year) is our suggestion, not a rule; a family that changes often or failed last time may deserve less.`,
  },
  {
    key: "who",
    header: "Who assesses",
    width: 22,
    about:
      "The person or role who does the assessment: the owner, the IT lead, an outside consultant. Someone other than the person who runs the control sees more.",
  },
  {
    key: "check",
    header: "Check",
    width: 30,
    check: true,
    about: `Worked out from the Assessments sheet: whether a complete assessment of this family, or of ${ALL} families, falls within the frequency.`,
  },
  { key: "notes", header: "Notes", width: 28, wrap: true, about: "Anything else." },
];

/** Assessments columns. */
export const ASSESSMENT_COLUMNS = [
  {
    key: "date",
    header: "Date",
    width: 12,
    date: true,
    about: "The day the assessment was finished.",
  },
  {
    key: "family",
    header: "Family",
    width: 9,
    list: [ALL, ...FAMILY_CODES],
    about: `The family assessed, or ${ALL} for a full self-assessment of the 110 requirements. One row per family keeps the Schedule exact when you assess a few families at a time.`,
  },
  {
    key: "requirements",
    header: "Requirements covered",
    width: 24,
    wrap: true,
    about:
      "Which requirements were assessed, such as 3.1.1 to 3.1.22, or All. Leave a requirement out when it was not looked at.",
  },
  {
    key: "method",
    header: "Method",
    width: 16,
    list: METHODS,
    about:
      "How it was assessed, in the three methods of NIST SP 800-171A: Examine (read the policy, the settings, the logs), Interview (ask the people who run it), Test (try it: sign in without MFA, plug in a USB stick).",
  },
  {
    key: "assessor",
    header: "Assessor",
    width: 18,
    about: "Who did the assessment.",
  },
  {
    key: "result",
    header: "Result",
    width: 15,
    list: RESULTS,
    about:
      "Effective when every requirement covered was working as the SSP describes; Partly effective or Not effective when something was not.",
  },
  {
    key: "findings",
    header: "What was found",
    width: 34,
    wrap: true,
    about:
      "For a result short of Effective, what was not working: the requirement and what you saw. These are the deficiencies 3.12.2 asks a plan of action to correct.",
  },
  {
    key: "poam",
    header: "POA&M item",
    width: 14,
    about:
      "The POA&M item the finding went on, or a note that it was fixed on the spot. The POA&M itself lives in the free POA&M template or the workspace.",
  },
  {
    key: "check",
    header: "Check",
    width: 30,
    check: true,
    about: "Worked out: the first gap on the row, or Complete.",
  },
  { key: "notes", header: "Notes", width: 28, wrap: true, about: "Anything else." },
];

/** Monitoring columns. */
export const MONITORING_COLUMNS = [
  {
    key: "activity",
    header: "Activity",
    width: 34,
    wrap: true,
    about:
      "Something done on a schedule that shows a control is still working: read the audit log, check every PC is patched, check the antivirus console, pull the MFA sign-in report, review who has admin rights, test a backup restore.",
  },
  {
    key: "requirements",
    header: "Requirements it watches",
    width: 22,
    wrap: true,
    about:
      "The requirements the activity shows are still working, such as 3.3.5 or 3.14.1 to 3.14.5.",
  },
  {
    key: "days",
    header: "Every (days)",
    width: 10,
    about: "How often it is done, in days: 7 for weekly, 30 for monthly, 90 for quarterly.",
  },
  { key: "owner", header: "Owner", width: 18, about: "Who does it." },
  {
    key: "last",
    header: "Last done",
    width: 12,
    date: true,
    about:
      "The day it was last done. The sheet calls it overdue once more days than Every have passed.",
  },
  {
    key: "lastResult",
    header: "Last result",
    width: 14,
    list: LAST_RESULTS,
    about: "What the last run showed.",
  },
  {
    key: "followUp",
    header: "Follow-up",
    width: 32,
    wrap: true,
    about:
      "When issues were found, what was done about them: fixed (how), or the POA&M item they went on.",
  },
  {
    key: "check",
    header: "Check",
    width: 30,
    check: true,
    about: "Worked out: the first gap on the row, or In order.",
  },
  { key: "notes", header: "Notes", width: 28, wrap: true, about: "Anything else." },
];

const colMap = (cols) => Object.fromEntries(cols.map((c, i) => [c.key, letter(i)]));
export const SCOL = colMap(SCHEDULE_COLUMNS);
export const ACOL = colMap(ASSESSMENT_COLUMNS);
export const MCOL = colMap(MONITORING_COLUMNS);

export const SCHEDULE_TEXT = {
  noDays: "Set how often, in days",
  never: "Never assessed",
  overdue: "Assessment overdue",
  inOrder: "In order",
};
export const ASSESSMENT_TEXT = {
  noDate: "Enter the date",
  future: "Date is in the future",
  noFamily: "Choose a family",
  noMethod: "Say how it was assessed",
  noAssessor: "Name the assessor",
  noResult: "Record the result",
  noFindings: "Describe what was found",
  noPoam: "Put the finding on the POA&M",
  complete: "Complete",
};
export const MONITORING_TEXT = {
  noRequirements: "Say which requirements it watches",
  noDays: "Set how often, in days",
  noOwner: "Name the owner",
  noLast: "Enter when it was last done",
  overdue: "Overdue",
  noResult: "Record the last result",
  noFollowUp: "Record the follow-up",
  inOrder: "In order",
};

function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

const chain = (pairs, last) =>
  pairs.reduceRight((acc, [cond, text]) => `IF(${cond},${text},${acc})`, last);
const q = (t) => `"${t}"`;

const ar = (k) => `'${ASSESSMENT_SHEET}'!$${ACOL[k]}$${FIRST}:$${ACOL[k]}$${LAST_ASSESSMENT}`;
const mr = (k) => `'${MONITORING_SHEET}'!$${MCOL[k]}$${FIRST}:$${MCOL[k]}$${LAST_MONITORING}`;
const sr = (k) => `'${SCHEDULE_SHEET}'!$${SCOL[k]}$${FIRST}:$${SCOL[k]}$${LAST_SCHEDULE}`;

/** Complete assessments of `family` (a cell) or of All, optionally on or after `since` (a formula). */
function completed(family, since) {
  const when = since ? `,${ar("date")},">="&(${since})` : "";
  const of = (fam) =>
    `COUNTIFS(${ar("family")},${fam},${ar("check")},"${ASSESSMENT_TEXT.complete}"${when})`;
  return `(${of(family)}+${of(q(ALL))})`;
}

export function scheduleFormula(r) {
  const c = (k) => `${SCOL[k]}${r}`;
  const T = SCHEDULE_TEXT;
  return chain(
    [
      [`OR(NOT(ISNUMBER(${c("days")})),N(${c("days")})<=0)`, q(T.noDays)],
      [`${completed(c("family"))}=0`, q(T.never)],
      [`${completed(c("family"), `TODAY()-${c("days")}`)}=0`, q(T.overdue)],
    ],
    q(T.inOrder),
  );
}

export function assessmentFormula(r) {
  const c = (k) => `${ACOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const T = ASSESSMENT_TEXT;
  const body = chain(
    [
      [`NOT(ISNUMBER(${c("date")}))`, q(T.noDate)],
      [`${c("date")}>TODAY()`, q(T.future)],
      [blank("family"), q(T.noFamily)],
      [blank("method"), q(T.noMethod)],
      [blank("assessor"), q(T.noAssessor)],
      [blank("result"), q(T.noResult)],
      [`AND(${c("result")}<>"Effective",${blank("findings")})`, q(T.noFindings)],
      [`AND(${c("result")}<>"Effective",${blank("poam")})`, q(T.noPoam)],
    ],
    q(T.complete),
  );
  return `IF(AND(TRIM(${c("date")}&"")="",${blank("family")},${blank("requirements")}),"",${body})`;
}

export function monitoringFormula(r) {
  const c = (k) => `${MCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const T = MONITORING_TEXT;
  const body = chain(
    [
      [blank("requirements"), q(T.noRequirements)],
      [`OR(NOT(ISNUMBER(${c("days")})),N(${c("days")})<=0)`, q(T.noDays)],
      [blank("owner"), q(T.noOwner)],
      [`NOT(ISNUMBER(${c("last")}))`, q(T.noLast)],
      [`TODAY()-${c("last")}>${c("days")}`, q(T.overdue)],
      [blank("lastResult"), q(T.noResult)],
      [`AND(${c("lastResult")}="Issues found",${blank("followUp")})`, q(T.noFollowUp)],
    ],
    q(T.inOrder),
  );
  return `IF(${blank("activity")},"",${body})`;
}

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
}
const daysValidation = (sqref) =>
  `<dataValidation type="whole" operator="between" allowBlank="1" showErrorMessage="1" errorTitle="Days" error="Enter a whole number of days, such as 30 or 365." sqref="${sqref}"><formula1>1</formula1><formula2>3650</formula2></dataValidation>`;
const dateValidation = (sqref) =>
  `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Date" error="Enter a date, such as 2026-03-15." sqref="${sqref}"><formula1>1</formula1></dataValidation>`;

/** The 14 families with their requirement count and points, from sprs.mjs. */
export function familyRows() {
  return FAMILIES.map(([, code, name]) => {
    const reqs = REQUIREMENTS.filter((r) => r.family === code);
    return {
      family: code,
      name,
      count: reqs.length,
      points: reqs.reduce((s, r) => s + r.weight, 0),
    };
  });
}

function recordSheet(columns, count, rowsIn, formula, cached, fixedRows = []) {
  const last = FIRST + count - 1;
  const rows = [
    row(
      1,
      columns.map((c, i) => cell(`${letter(i)}1`, c.header, S.head)),
    ),
  ];
  for (let n = 0; n < count; n++) {
    const r = FIRST + n;
    const own = { ...(fixedRows[n] ?? {}), ...(rowsIn[n] ?? {}) };
    rows.push(
      row(
        r,
        columns.map((col, i) => {
          const ref = `${letter(i)}${r}`;
          if (col.check) return fcell(ref, formula(r), S.wrap, cached);
          if (col.fixed)
            return cell(ref, own[col.key] ?? "", typeof own[col.key] === "number" ? S.int : S.text);
          const style = col.date ? S.inputDate : col.wrap ? S.inputWrap : S.input;
          return cell(ref, own[col.key] ?? "", style);
        }),
      ),
    );
  }
  const span = (key) => {
    const i = columns.findIndex((c) => c.key === key);
    return `${letter(i)}${FIRST}:${letter(i)}${last}`;
  };
  const v = columns.flatMap((c) => (c.list ? [listValidation(c.list, span(c.key), c.header)] : []));
  const dates = columns.filter((c) => c.date).map((c) => span(c.key));
  if (dates.length) v.push(dateValidation(dates.join(" ")));
  if (columns.some((c) => c.key === "days")) v.push(daysValidation(span("days")));
  const cols = columns
    .map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`)
    .join("");
  return sheetXml(
    rows,
    cols,
    `<pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/>`,
    {
      autoFilter: `A1:${letter(columns.length - 1)}${last}`,
      validation: `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`,
    },
  );
}

// ---- Summary ----

/** Summary lines: [label, value or formula, style]. Row numbers are fixed (SUMMARY). */
export function summaryLines() {
  const s = (t) => `COUNTIF(${sr("check")},"${t}")`;
  const a = (t) => `COUNTIF(${ar("check")},"${t}")`;
  const m = (t) => `COUNTIF(${mr("check")},"${t}")`;
  const S_ = SCHEDULE_TEXT;
  const A = ASSESSMENT_TEXT;
  const M = MONITORING_TEXT;
  const missing = [ar("check"), mr("check")]
    .flatMap((range) =>
      ["Say*", "Name*", "Enter*", "Choose*", "Record*", "Describe*", "Set*"].map(
        (p) => `COUNTIF(${range},"${p}")`,
      ),
    )
    .join("+");
  return [
    ["Security assessment and continuous monitoring: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Families with no frequency set", { f: s(S_.noDays) }, S.int],
    ["Families never assessed", { f: s(S_.never) }, S.int],
    ["Families whose assessment is overdue", { f: s(S_.overdue) }, S.int],
    ["Families assessed within their frequency", { f: s(S_.inOrder) }, S.int],
    [
      "Points carried by families not in order",
      { f: `SUMIF(${sr("check")},"<>${S_.inOrder}",${sr("points")})` },
      S.int,
    ],
    ["Assessments logged", { f: `COUNTIF(${ar("check")},"?*")` }, S.int],
    [
      "Assessments short of Effective",
      { f: `COUNTIF(${ar("result")},"Partly effective")+COUNTIF(${ar("result")},"Not effective")` },
      S.int,
    ],
    ["Findings not on the POA&M", { f: a(A.noPoam) }, S.int],
    ["Assessments dated in the future", { f: a(A.future) }, S.int],
    ["Monitoring activities listed", { f: `COUNTIF(${mr("check")},"?*")` }, S.int],
    ["Monitoring activities overdue", { f: m(M.overdue) }, S.int],
    ["Issues found with no follow-up", { f: m(M.noFollowUp) }, S.int],
    ["Rows with an answer missing", { f: missing }, S.int],
    [
      "What an assessor would ask about first",
      {
        f: `IF(B3=${FAMILIES.length},"No frequency set: decide how often each family is assessed (3.12.1)",IF(B12=0,"No monitoring activities listed: write down what is checked on a schedule (3.12.3)",IF(B8=0,"No assessments logged: assess the controls and record each one (3.12.1)",IF(B10>0,"Findings not on the POA&M",IF(B4>0,"Families never assessed",IF(B5>0,"Families whose assessment is overdue",IF(B13>0,"Monitoring activities overdue",IF(B14>0,"Issues found with no follow-up",IF(B3>0,"Families with no frequency set",IF(B11>0,"Assessments dated in the future",IF(B15>0,"Rows with an answer missing","Nothing open today")))))))))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      `Evidence for NIST SP 800-171 ${NIST_IDS.join(" and ")} (CA.L2-3.12.1 and CA.L2-3.12.3 at CMMC Level 2). The checks are our reading of what a self-assessment looks for; SP 800-171 sets no frequency for either requirement and no columns (a ${SUGGESTED_DAYS}-day assessment cycle is our suggestion, not a rule). General information, not legal advice or a certification. Not affiliated with DoD or NIST.`,
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  today: "B2",
  noDays: "B3",
  never: "B4",
  overdue: "B5",
  inOrder: "B6",
  points: "B7",
  assessments: "B8",
  shortOf: "B9",
  noPoam: "B10",
  future: "B11",
  activities: "B12",
  activitiesOverdue: "B13",
  noFollowUp: "B14",
  missing: "B15",
  verdict: "B16",
};

function summarySheet() {
  const rows = summaryLines().map(([label, value, style], i) =>
    row(i + 1, [
      cell(`A${i + 1}`, label, i === 0 ? S.title : style === S.note ? S.note : S.bold),
      cell(`B${i + 1}`, value, style === S.note || i === 0 ? S.text : style),
    ]),
  );
  return sheetXml(
    rows,
    `<col min="1" max="1" width="60" customWidth="1"/><col min="2" max="2" width="80" customWidth="1"/>`,
    "",
    {},
  );
}

// ---- Read me ----

/** The SP 800-171A objectives for 3.12.1 and 3.12.3, from apps/cmmc's extracted official text. */
export function objectives() {
  return NIST_IDS.flatMap((id) => {
    const req = official.level2.find((x) => x.nistId === id);
    if (!req) throw new Error(`official-text.json has no ${id}`);
    return req.objectives.map((o) => ({ nistId: id, text: o }));
  });
}

/** Which sheet shows each objective, in objectives() order. */
export const WHERE = [
  `${SCHEDULE_SHEET}: Assess every (days), for each family.`,
  `${ASSESSMENT_SHEET}: one row per assessment with its result, checked against the frequency on the ${SCHEDULE_SHEET} sheet.`,
  `${MONITORING_SHEET}: each activity with its frequency, last run, result and follow-up.`,
];

/** Monitoring activities a small shop commonly runs: our suggestions, with the requirements each watches. */
export const SUGGESTED_ACTIVITIES = [
  ["Read the audit log alerts and sign-in report", "7", "3.3.1, 3.3.5, 3.1.8"],
  ["Check every PC and server shows this month's patches", "30", "3.14.1, 3.11.2"],
  [
    "Check the antivirus console: every device reporting, definitions current",
    "7",
    "3.14.2, 3.14.4, 3.14.5",
  ],
  ["Pull the MFA registration report: every account enrolled", "30", "3.5.3"],
  ["Review who has admin rights and who has left", "90", "3.1.5, 3.1.6, 3.9.2"],
  ["Run a vulnerability scan", "90", "3.11.2"],
  ["Compare the firewall rules with the baseline", "90", "3.4.1, 3.4.2, 3.13.1, 3.13.6"],
  ["Restore one file from backup", "90", "3.8.9"],
  ["Walk the shop: doors, visitor log, screens locked", "30", "3.10.1 to 3.10.5"],
];

export const READ_ME = [
  "Security assessment and continuous monitoring: how to use it",
  `Evidence for two 5-point Level 2 requirements of the Security Assessment family of NIST SP 800-171 Rev. 2: ${NIST_IDS.join(" and ")} (CA.L2-3.12.1 and CA.L2-3.12.3 at CMMC Level 2). 3.12.1 asks that you assess your controls on a frequency you define; 3.12.3 asks that you watch them in between. Shaded cells are yours; the Check columns are worked out as you type.`,
  `${SCHEDULE_SHEET}: start here. The 14 families are listed with their requirement count and the points they carry in the SPRS score. Set how often you assess each one, in days. SP 800-171 sets no frequency: ${SUGGESTED_DAYS} (once a year) is our suggestion, not a rule. The Check looks for a complete assessment of that family, or of ${ALL} families, within the frequency.`,
  `${ASSESSMENT_SHEET}: one row each time a family (or ${ALL}) is assessed. Record the method in SP 800-171A's terms: examine (read the setting, policy or log), interview (ask whoever runs it), test (try it). A result short of Effective needs what was found and the POA&M item it went on: 3.12.2 asks for a plan of action for each deficiency, kept in the free POA&M template (https://marisstella.app/cmmc${POAM_TEMPLATE_PATH}) or the workspace.`,
  `${MONITORING_SHEET}: the checks run on a schedule between assessments, each with the requirements it watches, how often, who, when last done and what it showed. An activity is overdue once more days than its frequency have passed since it was last done.`,
  "Activities a small shop commonly runs (our suggestions, change the days to suit): " +
    SUGGESTED_ACTIVITIES.map(([a, d, ids]) => `${a}, every ${d} days (${ids})`).join("; ") +
    ".",
  `This is not the CMMC self-assessment itself: 32 CFR 170.16 asks for a Level 2 self-assessment of all 110 requirements every three years and an affirmation in SPRS every year. A full self-assessment counts here as a row with Family ${ALL}. The yearly log reviews and tests themselves live in the free audit log review template (https://marisstella.app/cmmc${AUDIT_LOG_PATH}), the patch and antivirus log (https://marisstella.app/cmmc${PATCH_LOG_PATH}) and the risk assessment template (https://marisstella.app/cmmc${RISK_PATH}).`,
  `Moving to ${SHORT_NAME}: attach this file as evidence on 3.12.1 and 3.12.3 (the Level 2 plan keeps evidence on each requirement). Every file is hashed with SHA-256 as it arrives.`,
  `General information, not legal advice or a certification. Not affiliated with DoD or NIST. Free template from https://marisstella.app/cmmc${CA_PATH}`,
];

function readMeSheet() {
  const rows = READ_ME.map((t, i) =>
    row(i + 1, [cell(`A${i + 1}`, t, i === 0 ? S.title : S.wrap)]),
  );
  let at = READ_ME.length + 2;
  rows.push(
    row(at, [
      cell(
        `A${at}`,
        "What an assessment checks (NIST SP 800-171A objectives) and where this file shows it",
        S.bold,
      ),
    ]),
  );
  objectives().forEach((o, i) => {
    at += 1;
    rows.push(row(at, [cell(`A${at}`, `${o.nistId}: ${o.text} ${WHERE[i]}`, S.wrap)]));
  });
  for (const [name, columns] of [
    [SCHEDULE_SHEET, SCHEDULE_COLUMNS],
    [ASSESSMENT_SHEET, ASSESSMENT_COLUMNS],
    [MONITORING_SHEET, MONITORING_COLUMNS],
  ]) {
    at += 2;
    rows.push(row(at, [cell(`A${at}`, `Columns of the ${name} sheet`, S.bold)]));
    for (const c of columns) {
      at += 1;
      rows.push(row(at, [cell(`A${at}`, `${c.header}: ${c.about}`, S.wrap)]));
    }
  }
  return sheetXml(rows, `<col min="1" max="1" width="140" customWidth="1"/>`, "", {});
}

export const SHEETS = [SCHEDULE_SHEET, ASSESSMENT_SHEET, MONITORING_SHEET, "Summary", "Read me"];
const FILTERED = [
  [SCHEDULE_SHEET, SCHEDULE_COLUMNS, LAST_SCHEDULE],
  [ASSESSMENT_SHEET, ASSESSMENT_COLUMNS, LAST_ASSESSMENT],
  [MONITORING_SHEET, MONITORING_COLUMNS, LAST_MONITORING],
];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames>${FILTERED.map(([name, cols, last], i) => `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${xml(`'${name}'!$A$1:$${letter(cols.length - 1)}$${last}`)}</definedName>`).join("")}</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `schedule` (tests): per-family overrides in family order (days, who);
 * `assessments`, `monitoring`: rows keyed by column keys (dates as Excel day numbers). `cached`
 * (default true) writes an empty cached result in every formula cell; tests pass false so LibreOffice
 * calculates every cell. The published template has the 14 families and no other rows.
 */
export function buildSecurityAssessmentWorkbook({
  schedule = [],
  assessments = [],
  monitoring = [],
  cached = true,
} = {}) {
  if (schedule.length > FAMILIES.length) throw new Error(`at most ${FAMILIES.length} families`);
  if (assessments.length > ASSESSMENT_ROWS)
    throw new Error(`at most ${ASSESSMENT_ROWS} assessments`);
  if (monitoring.length > MONITORING_ROWS) throw new Error(`at most ${MONITORING_ROWS} activities`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    [
      "xl/worksheets/sheet1.xml",
      recordSheet(
        SCHEDULE_COLUMNS,
        FAMILIES.length,
        schedule,
        scheduleFormula,
        cached,
        familyRows(),
      ),
    ],
    [
      "xl/worksheets/sheet2.xml",
      recordSheet(ASSESSMENT_COLUMNS, ASSESSMENT_ROWS, assessments, assessmentFormula, cached),
    ],
    [
      "xl/worksheets/sheet3.xml",
      recordSheet(MONITORING_COLUMNS, MONITORING_ROWS, monitoring, monitoringFormula, cached),
    ],
    ["xl/worksheets/sheet4.xml", summarySheet()],
    ["xl/worksheets/sheet5.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/** The two requirements with their score weight and POA&M verdict, from sprs.mjs/poam-rules.mjs. */
export function caRequirements() {
  return NIST_IDS.map((id) => {
    const r = REQUIREMENTS.find((x) => x.nistId === id);
    if (!r) throw new Error(`sprs.mjs has no ${id}`);
    const o = official.level2.find((x) => x.nistId === id);
    return {
      ...r,
      kind: o?.kind,
      poam: poamVerdict(r),
      path: `/${r.code.toLowerCase().replaceAll(".", "-")}`,
    };
  });
}

/**
 * @param {{ cite: (id: string, text?: string) => string, statusBox: () => string,
 *   sourcesList: (ids: string[]) => string, cta: string }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function securityAssessmentPage({ cite, statusBox, sourcesList, cta }) {
  const obj = objectives();
  const reqs = caRequirements();
  const total = reqs.reduce((s, r) => s + r.weight, 0);
  const verdict = { yes: "Yes", no: "No", never: "Never", partial: "In part" };
  const text = (id) => official.level2.find((x) => x.nistId === id).text;
  const link = (id) => {
    const r = reqs.find((x) => x.nistId === id);
    return `<a href="${r?.path}">${id}</a>`;
  };
  const fams = familyRows();
  const faq = [
    {
      q: "How often does CMMC require a security control assessment?",
      a: `3.12.1 reads: "${xml(text("3.12.1"))}" It sets no frequency; SP 800-171A's first objective is that you define one, and its second that you keep to it. A yearly assessment of every family is our suggestion, not a rule. Separately, 32 CFR 170.16 asks for a Level 2 self-assessment of all 110 requirements every three years and an affirmation in SPRS every year: those are CMMC's own clock, not the 3.12.1 frequency, though a full self-assessment counts toward both.`,
    },
    {
      q: "What is continuous monitoring for a small shop?",
      a: `3.12.3 reads: "${xml(text("3.12.3"))}" In a shop of ten people it is a short list of checks someone does on a schedule: read the audit log alerts each week, check each month that every PC took its patches and every account has MFA, review admin rights each quarter. The Monitoring sheet keeps each one with its frequency, owner, last run and what it showed, and flags the overdue ones. It does not need a security operations center.`,
    },
    {
      q: "What is the difference between 3.12.1 and 3.12.3?",
      a: "3.12.1 is the periodic look at whether the controls work: someone examines the settings, asks the people and tests a few, family by family, and writes down the result. 3.12.3 is the watching in between: the routine checks that would show a control has stopped working before the next assessment. An assessor asks for a record of both.",
    },
    {
      q: "What happens to what an assessment finds?",
      a: `It goes on the plan of action, which is 3.12.2. The Assessments sheet asks for what was found and the POA&amp;M item it went on for any result short of Effective; the POA&amp;M itself lives in the free <a href="${POAM_TEMPLATE_PATH}">POA&amp;M template</a> or the workspace. Under 32 CFR 170.21 only some requirements may sit open on a POA&amp;M at assessment time: the <a href="${POAM_PATH}">POA&amp;M rules page</a> lists all 110.`,
    },
    {
      q: "Can 3.12.1 and 3.12.3 go on a POA&M?",
      a: `No. They are worth ${total} points together in the SPRS score (${reqs.map((r) => `${r.nistId} is ${r.weight}`).join(", ")}), and 32 CFR 170.21 lets only 1-point requirements (and a few named exceptions) sit open on a Level 2 POA&amp;M. So both have to be met before the assessment, which means at least one recorded assessment and a monitoring list in use.`,
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, AND, OR, TRIM, TODAY, COUNTIF, COUNTIFS, SUMIF) and drop-down lists, so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: CA_PATH,
    kind: "faq",
    title: `Free CMMC security assessment and continuous monitoring template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free CMMC continuous monitoring template for NIST 800-171 3.12.1 and 3.12.3: assessment schedule per family, assessment log, monitoring checks.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free CMMC security assessment and continuous monitoring template</h1>
<p class="lead">An assessment schedule for the 14 families, a log of each assessment and a list of the checks you run
in between, in Excel, for a small defense shop: the records for two Level 2 Security Assessment requirements of
${cite("nist-800-171r2", "NIST SP 800-171")}, ${NIST_IDS.map(link).join(" and ")} (CA.L2-3.12.1 and CA.L2-3.12.3).
Together they are worth ${total} points in the SPRS score, and neither may wait on a POA&amp;M. No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${CA_FILE}" download>Download the security assessment and continuous monitoring template (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
${statusBox()}
<h2>What is in it</h2>
<ul>
  <li><strong>Schedule:</strong> the ${fams.length} families, each with its requirement count and the points it carries
  (${fams
    .slice()
    .sort((a, b) => b.points - a.points)
    .slice(0, 3)
    .map((f) => `${f.name} ${f.points}`)
    .join(", ")}, and so on), how often you assess it and who does. The <em>Check</em> looks in the
  Assessments sheet and says Never assessed, Assessment overdue or In order.</li>
  <li><strong>Assessments:</strong> ${ASSESSMENT_ROWS} rows, one per assessment: the date, the family (or ${ALL}), the
  requirements covered, the method (examine, interview, test), the assessor, the result, what was found and the
  POA&amp;M item it went on.</li>
  <li><strong>Monitoring:</strong> ${MONITORING_ROWS} rows, one per check run on a schedule: what it is, which
  requirements it watches, how often, who, when it was last done, what it showed and the follow-up. The Check flags
  an overdue check and issues found with no follow-up.</li>
  <li><strong>Summary:</strong> the counts, the points carried by families not in order, and the first thing an
  assessor would ask about.</li>
  <li><strong>Read me:</strong> each assessment objective and where the file shows it, ${SUGGESTED_ACTIVITIES.length}
  monitoring checks a small shop commonly runs (our suggestions), then every column.</li>
</ul>
<h2>What a self-assessment checks</h2>
<p>The ${obj.length} assessment objectives for these requirements in ${cite("nist-800-171a", "NIST SP 800-171A")}, and
where this file answers each:</p>
<table>
<thead><tr><th>Requirement</th><th>Objective</th><th>Where it shows</th></tr></thead>
<tbody>
${obj.map((o, i) => `<tr><td>${o.nistId}</td><td>${xml(o.text.charAt(0).toUpperCase() + o.text.slice(1))}</td><td>${xml(WHERE[i])}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>How they count in the score</h2>
<table>
<thead><tr><th>Requirement</th><th>Kind</th><th>Points if not met</th><th>May sit on a POA&amp;M</th></tr></thead>
<tbody>
${reqs.map((r) => `<tr><td><a href="${r.path}">${r.code}</a></td><td>${r.kind}</td><td>${r.weight}</td><td>${verdict[r.poam.status]}: ${xml(r.poam.why)}</td></tr>`).join("\n")}
</tbody>
</table>
<p>Points from the DoD Assessment Methodology as the free <a href="/sprs-score-calculator">SPRS score calculator</a> uses
them; the POA&amp;M column follows ${cite("cfr-170-21", "32 CFR 170.21")}.</p>
<h2>Monitoring checks a small shop commonly runs</h2>
<p>Our suggestions, not a list SP 800-171 sets. Change the days to suit the shop:</p>
<table>
<thead><tr><th>Check</th><th>Every (days)</th><th>Requirements it watches</th></tr></thead>
<tbody>
${SUGGESTED_ACTIVITIES.map(([a, d, ids]) => `<tr><td>${xml(a)}</td><td>${d}</td><td>${ids}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>What a small shop usually gets wrong</h2>
<p>Our reading, not a rule:</p>
<ul>
  <li><strong>No frequency written down.</strong> The first objective of 3.12.1 is that the frequency is defined. A
  shop that did a self-assessment last year but never said how often it assesses has not answered it.</li>
  <li><strong>The SPRS self-assessment is the only assessment.</strong> It counts, but if it is the only one, a family
  can go three years unchecked. A family a year, or the weakest ones twice a year, keeps the record current.</li>
  <li><strong>"We monitor" with nothing to show.</strong> 3.12.3 is met by checks someone actually runs. A list with
  an owner, a frequency and a last-run date is what an assessor can examine; good intentions are not.</li>
  <li><strong>Findings that go nowhere.</strong> A result short of Effective with no POA&amp;M item leaves 3.12.2 open
  too. The Assessments sheet will not call such a row complete.</li>
  <li><strong>The MSP's reports nobody reads.</strong> An IT provider's monthly patch and antivirus report is a
  monitoring activity only when someone in the shop reads it and records what it showed.</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} tracks the 110 Level 2 requirements with the evidence on each: attach this workbook to 3.12.1 and
3.12.3 and it is hashed with SHA-256 as it arrives (the <a href="/cmmc-artifact-hashing">artifact hash list</a>). The
workspace also keeps each SPRS affirmation and reminds the affirming official before the next annual affirmation and
the next three-yearly self-assessment fall due. Findings go on its POA&amp;M, and the SSP (start from the free
<a href="${SSP_PATH}">SSP template</a>) and the SPRS score update with them. The log reviews themselves fit the free
<a href="${AUDIT_LOG_PATH}">audit log review template</a>; patches and antivirus the free
<a href="${PATCH_LOG_PATH}">patch and antivirus log</a>; scans the free <a href="${RISK_PATH}">risk assessment
template</a>.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not legal advice or a certification. 32 CFR part 170, the DFARS clauses in your
contract and NIST SP 800-171 govern. Not affiliated with DoD or NIST.</p>
${sourcesList(["nist-800-171r2", "nist-800-171a", "cfr-170-21", "dod-methodology"])}
${cta}`,
  };
}
