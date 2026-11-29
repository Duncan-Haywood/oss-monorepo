// Free CMMC incident response plan template (.xlsx), built with the site (nothing committed): the
// plan and test record a small shop keeps for NIST SP 800-171 Rev. 2 3.6.1 (an operational
// incident-handling capability with preparation, detection, analysis, containment, recovery and user
// response), 3.6.2's objectives [c] and [d] (who outside and inside the company is told) and 3.6.3
// (test the capability), with the DFARS 252.204-7012 reporting duties a CUI shop plans around.
//
// The fields are the workspace's own (apps/cmmc/src/shared/incident-response.ts, the Incident
// response tab): the lead and deputy, the DIBNet reporter, the medium assurance certificate holder
// and its expiry, internal officials, external authorities, contacts, a procedure per phase, the test
// interval and the approval. The phase labels, objective letters and hints are copied from that
// file, and test/incident-plan.test.mjs fails if one differs by a character. "Gaps that stop
// approval" counts what the workspace's approvalProblems() counts.
//
// Every DFARS quotation on the page is in QUOTES and is checked word for word against the clause
// text saved in fixtures/dfars/dfars-252.204-7012.txt (hash pinned in test/dfars-clauses.test.mjs).
// NIST SP 800-171 sets no test interval: 12 months is the template's default (as in the workspace),
// and every text that names it says so. The procedures are the shop's own words; nothing here
// writes them. There is no app import for this file: the plan is typed into the Incident response
// tab, or the workbook kept as evidence on 3.6.1. test/incident-plan.test.mjs recalculates it in
// LibreOffice.
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { GUIDES, SHORT_NAME } from "./site.mjs";

export const IR_PLAN_PATH = "/cmmc-incident-response-plan-template";
export const IR_PLAN_FILE = "cmmc-incident-response-plan-template.xlsx";
export const PLAN_SHEET = "Plan";
export const CONTACT_SHEET = "Contacts";
export const TEST_SHEET = "Tests";
export const NIST_IDS = ["3.6.1", "3.6.2", "3.6.3"];
export const CONTACT_ROWS = 30;
export const TEST_ROWS = 100;
export const FIRST = 2;
export const LAST_CONTACT = FIRST + CONTACT_ROWS - 1;
export const LAST_TEST = FIRST + TEST_ROWS - 1;
/** The template's default test interval in months (the workspace's too): ours, not NIST's. */
export const DEFAULT_TEST_INTERVAL = 12;
/** Amber this many days before the certificate expires (the workspace's IR_DUE_SOON_DAYS). */
export const DUE_SOON_DAYS = 60;

/** The six activities 3.6.1 names, copied from apps/cmmc/src/shared/incident-response.ts IR_PHASES. */
export const PHASES = [
  {
    key: "preparation",
    label: "Preparation",
    objective: "3.6.1[b]",
    hint: "What is ready before an incident: the people on this plan, the DIBNet certificate, logging that is on, backups that restore, a copy of this plan off the system.",
  },
  {
    key: "detection",
    label: "Detection",
    objective: "3.6.1[c]",
    hint: "How an incident gets noticed and to whom it is reported first: alerts, antivirus, the MSP's monitoring, a user who calls.",
  },
  {
    key: "analysis",
    label: "Analysis",
    objective: "3.6.1[d]",
    hint: "Who decides whether it is an incident, what it touched, and whether CUI or covered defense information was on those systems (which starts the 72-hour clock).",
  },
  {
    key: "containment",
    label: "Containment",
    objective: "3.6.1[e]",
    hint: "How affected machines and accounts are cut off without destroying evidence; images and packet captures kept (7012(e)).",
  },
  {
    key: "recovery",
    label: "Recovery",
    objective: "3.6.1[f]",
    hint: "Restore from known-good backups, reset credentials, confirm it is clean, and record lessons learned.",
  },
  {
    key: "user_response",
    label: "User response",
    objective: "3.6.1[g]",
    hint: "What staff do when they see something: who to call, what not to touch, and how they are told what happened.",
  },
];

/** Test kinds, the workspace's IR_TEST_KIND_LABEL values in its order. */
export const TEST_KINDS = [
  "Tabletop exercise",
  "Checklist walkthrough",
  "Simulation (a staged event on real systems)",
  "A real incident reviewed as a test",
];

/** The workspace's defaultExternalAuthorities("sub"), prefilled for the shop to edit. */
export const DEFAULT_EXTERNAL = [
  "DoD, through the cyber incident report at https://dibnet.dod.mil, within 72 hours of discovering a cyber incident that affects covered defense information (DFARS 252.204-7012(c)).",
  "As a subcontractor: the prime contractor (or next higher-tier subcontractor), given the DoD incident report number as soon as practicable (7012(m)(2)(ii)).",
].join("\n");

/** DFARS 252.204-7012 quotations, each found word for word in the saved clause text (tests). */
export const QUOTES = {
  rapid: "Rapidly report means within 72 hours of discovery of any cyber incident.",
  incident:
    "Cyber incident means actions taken through the use of computer networks that result in a compromise or an actual or potentially adverse effect on an information system and/or the information residing therein.",
  review:
    "Conduct a review for evidence of compromise of covered defense information, including, but not limited to, identifying compromised computers, servers, specific data, and user accounts.",
  report: "Rapidly report cyber incidents to DoD at https://dibnet.dod.mil.",
  certificate:
    "the Contractor or subcontractor shall have or acquire a DoD-approved medium assurance certificate to report cyber incidents.",
  malware:
    "submit the malicious software to DoD Cyber Crime Center (DC3) in accordance with instructions provided by DC3 or the Contracting Officer. Do not send the malicious software to the Contracting Officer.",
  media:
    "preserve and protect images of all known affected information systems identified in paragraph (c)(1)(i) of this clause and all relevant monitoring/packet capture data for at least 90 days from the submission of the cyber incident report",
  forensic:
    "Upon request by DoD, the Contractor shall provide DoD with access to additional information or equipment that is necessary to conduct a forensic analysis.",
  sub: "Provide the incident report number, automatically assigned by DoD, to the prime Contractor (or next higher-tier subcontractor) as soon as practicable",
};

const letter = (i) => String.fromCharCode(65 + i);

// ---- Plan sheet: one row per field, then one per phase ----

/**
 * Plan rows. `need`: "required" stops approval when blank (the workspace's approvalProblems);
 * "named" is flagged but does not stop approval; "date", "interval", "approvedOn", "approvedBy" have
 * their own checks.
 */
export const FIELDS = [
  { key: "company", label: "Company", need: "optional", about: "Your company's name." },
  {
    key: "lead",
    label: "Incident response lead",
    need: "required",
    about:
      "The person (or role) who runs the response and makes the calls. Usually the owner or the CUI program lead.",
  },
  {
    key: "deputy",
    label: "Deputy",
    need: "optional",
    about:
      "Who leads when the lead is away. Optional, but an incident on the lead's holiday is common.",
  },
  {
    key: "dibnetReporter",
    label: "Files the report at dibnet.dod.mil",
    need: "required",
    about:
      "The person who submits the DoD cyber incident report within 72 hours of discovery (DFARS 252.204-7012(c)).",
  },
  {
    key: "certificateHolder",
    label: "Holds the medium assurance certificate",
    need: "named",
    about:
      "DIBNet needs a DoD-approved medium assurance certificate to file (7012(c)(3)); getting one takes days, so it is ready before an incident.",
  },
  {
    key: "certificateExpires",
    label: "Certificate expires on",
    need: "date",
    about: `The date the certificate runs out. The Check turns amber ${DUE_SOON_DAYS} days before.`,
  },
  {
    key: "internalOfficials",
    label: "Officials inside the company who are told (3.6.2[d])",
    need: "required",
    about:
      "Who inside the company hears about an incident and when: the owner, the general manager, the CUI program lead.",
  },
  {
    key: "externalAuthorities",
    label: "Authorities outside the company who are told (3.6.2[c])",
    need: "required",
    about:
      "Who outside is told: DoD through DIBNet, the prime (as a sub), your cyber insurer, your MSP, law enforcement. Prefilled with what 7012 itself names; edit it.",
  },
  {
    key: "testInterval",
    label: "Test the plan every (months)",
    need: "interval",
    about: `How often you test it (3.6.3). NIST SP 800-171 sets no interval; ${DEFAULT_TEST_INTERVAL} months is our default. A whole number from 1 to 36.`,
  },
  {
    key: "approvedOn",
    label: "Approved on",
    need: "approvedOn",
    about: "The date the plan was approved. Blank while it is a draft.",
  },
  {
    key: "approvedBy",
    label: "Approved by",
    need: "approvedBy",
    about: "Who approved it: the senior official or owner.",
  },
];
export const PLAN_HEADERS = ["Item", "Your answer", "Check", "What goes here"];
export const PROCEDURES_HEADING_ROW = FIRST + FIELDS.length + 1;
/** Row of each field and phase on the Plan sheet. */
export const PLAN_ROW = Object.fromEntries([
  ...FIELDS.map((f, i) => [f.key, FIRST + i]),
  ...PHASES.map((p, i) => [p.key, PROCEDURES_HEADING_ROW + 1 + i]),
]);
const P = (key) => `B${PLAN_ROW[key]}`;

export const PLAN_TEXT = {
  required: "Required before approval",
  named: "Name who holds it",
  optional: "Optional",
  noExpiry: "Enter the expiry when known",
  expired: "Expired: renew before you need to report",
  expiresSoon: `Expires within ${DUE_SOON_DAYS} days`,
  badInterval: "A whole number of months from 1 to 36",
  draft: "Draft: not approved yet",
  futureApproval: "The approval date is in the future",
  noApprover: "Say who approved the plan",
  noProcedure: "Write this procedure (required before approval)",
  ok: "In order",
};

/** The Check formula for one Plan row. */
export function planFormula(key) {
  const f = FIELDS.find((x) => x.key === key);
  const b = P(key);
  const blank = `TRIM(${b})=""`;
  const ok = `"${PLAN_TEXT.ok}"`;
  if (!f) return `IF(${blank},"${PLAN_TEXT.noProcedure}",${ok})`; // a phase
  switch (f.need) {
    case "required":
      return `IF(${blank},"${PLAN_TEXT.required}",${ok})`;
    case "named":
      return `IF(${blank},"${PLAN_TEXT.named}",${ok})`;
    case "optional":
      return `IF(${blank},"${PLAN_TEXT.optional}",${ok})`;
    case "date":
      return `IF(NOT(ISNUMBER(${b})),"${PLAN_TEXT.noExpiry}",IF(${b}<TODAY(),"${PLAN_TEXT.expired}",IF(${b}<=TODAY()+${DUE_SOON_DAYS},"${PLAN_TEXT.expiresSoon}",${ok})))`;
    case "interval":
      return `IF(AND(ISNUMBER(${b}),${b}=INT(${b}),${b}>=1,${b}<=36),${ok},"${PLAN_TEXT.badInterval}")`;
    case "approvedOn":
      return `IF(NOT(ISNUMBER(${b})),"${PLAN_TEXT.draft}",IF(${b}>TODAY(),"${PLAN_TEXT.futureApproval}",${ok}))`;
    case "approvedBy":
      return `IF(AND(ISNUMBER(${P("approvedOn")}),${blank}),"${PLAN_TEXT.noApprover}",IF(${blank},"${PLAN_TEXT.optional}",${ok}))`;
    default:
      throw new Error(`no check for ${f.need}`);
  }
}

/** Keys whose blank stops approval, in the workspace's approvalProblems() order. */
export const APPROVAL_KEYS = [
  ...FIELDS.filter((f) => f.need === "required").map((f) => f.key),
  ...PHASES.map((p) => p.key),
];

function planSheet(values) {
  const v = {
    testInterval: DEFAULT_TEST_INTERVAL,
    externalAuthorities: DEFAULT_EXTERNAL,
    ...values,
  };
  const rows = [
    row(
      1,
      PLAN_HEADERS.map((h, i) => cell(`${letter(i)}1`, h, S.head)),
    ),
  ];
  const line = (r, label, key, about) => {
    const isDate = key === "certificateExpires" || key === "approvedOn";
    const isInt = key === "testInterval";
    return row(r, [
      cell(`A${r}`, label, S.bold),
      cell(`B${r}`, v[key] ?? "", isDate ? S.inputDate : isInt ? S.input : S.inputWrap),
      cell(`C${r}`, { f: planFormula(key) }, S.wrap),
      cell(`D${r}`, about, S.wrap),
    ]);
  };
  for (const f of FIELDS) rows.push(line(PLAN_ROW[f.key], f.label, f.key, f.about));
  const h = PROCEDURES_HEADING_ROW;
  rows.push(
    row(h, [
      cell(`A${h}`, "Procedures (3.6.1): your own steps for each activity", S.bold),
      cell(`B${h}`, "Your procedure", S.head),
      cell(`C${h}`, "Check", S.head),
      cell(`D${h}`, "What goes here", S.head),
    ]),
  );
  for (const p of PHASES)
    rows.push(line(PLAN_ROW[p.key], `${p.label} (${p.objective})`, p.key, p.hint));
  const intervalRef = P("testInterval");
  const dates = `${P("certificateExpires")} ${P("approvedOn")}`;
  const validation = `<dataValidations count="2"><dataValidation type="whole" operator="between" allowBlank="1" showErrorMessage="1" errorTitle="Test interval" error="A whole number of months from 1 to 36." sqref="${intervalRef}"><formula1>1</formula1><formula2>36</formula2></dataValidation><dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Date" error="Enter a date, such as 2026-03-15." sqref="${dates}"><formula1>1</formula1></dataValidation></dataValidations>`;
  return sheetXml(
    rows,
    `<col min="1" max="1" width="40" customWidth="1"/><col min="2" max="2" width="60" customWidth="1"/><col min="3" max="3" width="30" customWidth="1"/><col min="4" max="4" width="70" customWidth="1"/>`,
    `<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>`,
    { validation },
  );
}

// ---- Contacts and Tests: one record per row ----

export const CONTACT_COLUMNS = [
  {
    key: "role",
    header: "Role",
    width: 24,
    about:
      "MSP, cyber insurer's breach line, outside counsel, the prime's security contact, FBI field office.",
  },
  { key: "name", header: "Name", width: 24, about: "The person or company." },
  {
    key: "how",
    header: "Phone or email",
    width: 28,
    about:
      "How to reach them out of hours, written as you would dial it. Keep a printed copy: email may be down.",
  },
  {
    key: "check",
    header: "Check",
    width: 22,
    check: true,
    about: "Worked out: In order, or the gap.",
  },
  {
    key: "notes",
    header: "Notes",
    width: 30,
    wrap: true,
    about: "Policy or contract numbers, hours.",
  },
];
export const CONTACT_TEXT = {
  noName: "Give a role or a name",
  noHow: "Add a phone or email",
  ok: "In order",
};

export const TEST_COLUMNS = [
  { key: "heldOn", header: "Held on", width: 12, date: true, about: "The day the test was held." },
  {
    key: "kind",
    header: "Kind",
    width: 22,
    list: TEST_KINDS,
    about:
      "Tabletop exercise, checklist walkthrough, simulation, or a real incident reviewed as a test.",
  },
  {
    key: "scenario",
    header: "Scenario",
    width: 30,
    wrap: true,
    about:
      'What was rehearsed: "ransomware on the CAM PC on a Friday night", "a phished email account that held CUI drawings".',
  },
  { key: "participants", header: "Participants", width: 24, wrap: true, about: "Who took part." },
  {
    key: "phases",
    header: "Phases exercised",
    width: 24,
    wrap: true,
    about:
      "Which of the six activities it exercised: preparation, detection, analysis, containment, recovery, user response.",
  },
  {
    key: "findings",
    header: "Findings",
    width: 32,
    wrap: true,
    about:
      "What went well and what did not: the certificate had expired, nobody knew the MSP's after-hours number.",
  },
  {
    key: "actions",
    header: "Actions",
    width: 30,
    wrap: true,
    about: "What will change because of it. Blank if nothing.",
  },
  { key: "owner", header: "Action owner", width: 16, about: "Who does the actions." },
  { key: "due", header: "Actions due", width: 12, date: true, about: "When they are due." },
  {
    key: "done",
    header: "Actions done on",
    width: 12,
    date: true,
    about: "The date the last action was done.",
  },
  {
    key: "check",
    header: "Check",
    width: 30,
    check: true,
    about: "Worked out: Complete, or the gap.",
  },
  { key: "notes", header: "Notes", width: 26, wrap: true, about: "Anything else." },
];
export const TEST_TEXT = {
  noDate: "Enter the date held",
  future: "Record a test once it has been held",
  noKind: "Pick the kind of test",
  noScenario: "Say what scenario was tested",
  noFindings: "Write what went well and what did not",
  overdue: "Actions overdue",
  open: "Actions open",
  complete: "Complete",
};

const colMap = (cols) => Object.fromEntries(cols.map((c, i) => [c.key, letter(i)]));
export const CCOL = colMap(CONTACT_COLUMNS);
export const TCOL = colMap(TEST_COLUMNS);

const chain = (pairs, last) =>
  pairs.reduceRight((acc, [cond, text]) => `IF(${cond},"${text}",${acc})`, `"${last}"`);

export function contactFormula(r) {
  const c = (k) => `${CCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const body = chain(
    [
      [`AND(${blank("role")},${blank("name")})`, CONTACT_TEXT.noName],
      [blank("how"), CONTACT_TEXT.noHow],
    ],
    CONTACT_TEXT.ok,
  );
  return `IF(AND(${blank("role")},${blank("name")},${blank("how")}),"",${body})`;
}

export function testFormula(r) {
  const c = (k) => `${TCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const open = `AND(NOT(${blank("actions")}),NOT(ISNUMBER(${c("done")})))`;
  const body = chain(
    [
      [`NOT(ISNUMBER(${c("heldOn")}))`, TEST_TEXT.noDate],
      [`${c("heldOn")}>TODAY()`, TEST_TEXT.future],
      [blank("kind"), TEST_TEXT.noKind],
      [blank("scenario"), TEST_TEXT.noScenario],
      [blank("findings"), TEST_TEXT.noFindings],
      [`AND(${open},ISNUMBER(${c("due")}),${c("due")}<TODAY())`, TEST_TEXT.overdue],
      [open, TEST_TEXT.open],
    ],
    TEST_TEXT.complete,
  );
  return `IF(AND(${blank("heldOn")},${blank("scenario")},${blank("findings")}),"",${body})`;
}

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
}

function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

function recordSheet(columns, count, rowsIn, formula, cached) {
  const last = FIRST + count - 1;
  const rows = [
    row(
      1,
      columns.map((c, i) => cell(`${letter(i)}1`, c.header, S.head)),
    ),
  ];
  for (let n = 0; n < count; n++) {
    const r = FIRST + n;
    const own = rowsIn[n] ?? {};
    rows.push(
      row(
        r,
        columns.map((col, i) => {
          const ref = `${letter(i)}${r}`;
          if (col.check) return fcell(ref, formula(r), S.wrap, cached);
          const style = col.date ? S.inputDate : col.wrap ? S.inputWrap : S.input;
          return cell(ref, own[col.key] ?? "", style);
        }),
      ),
    );
  }
  const span = (i) => `${letter(i)}${FIRST}:${letter(i)}${last}`;
  const dates = columns
    .map((c, i) => (c.date ? span(i) : null))
    .filter(Boolean)
    .join(" ");
  const v = [
    ...columns.flatMap((c, i) => (c.list ? [listValidation(c.list, span(i), c.header)] : [])),
    ...(dates
      ? [
          `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Date" error="Enter a date, such as 2026-03-15." sqref="${dates}"><formula1>1</formula1></dataValidation>`,
        ]
      : []),
  ];
  const cols = columns
    .map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`)
    .join("");
  return sheetXml(
    rows,
    cols,
    `<pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/>`,
    {
      autoFilter: `A1:${letter(columns.length - 1)}${last}`,
      validation: v.length
        ? `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`
        : "",
    },
  );
}

// ---- Summary ----

const tr = (k) => `'${TEST_SHEET}'!$${TCOL[k]}$${FIRST}:$${TCOL[k]}$${LAST_TEST}`;
const cr = (k) => `'${CONTACT_SHEET}'!$${CCOL[k]}$${FIRST}:$${CCOL[k]}$${LAST_CONTACT}`;
const plan = (key) => `'${PLAN_SHEET}'!$B$${PLAN_ROW[key]}`;
const planCheck = (key) => `'${PLAN_SHEET}'!$C$${PLAN_ROW[key]}`;

export const SUMMARY = {
  today: "B2",
  gaps: "B3",
  approved: "B4",
  tests: "B5",
  lastTest: "B6",
  nextTest: "B7",
  open: "B8",
  overdue: "B9",
  contacts: "B10",
  certificate: "B11",
  verdict: "B12",
};

/** Summary lines: [label, value or formula, style], in SUMMARY's row order. */
export function summaryLines() {
  const t = (x) => `COUNTIF(${tr("check")},"${x}")`;
  const gaps = APPROVAL_KEYS.map((k) => `IF(TRIM(${plan(k)})="",1,0)`).join("+");
  const held = tr("heldOn");
  return [
    ["Incident response plan: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Gaps that stop approval", { f: gaps }, S.int],
    [
      "Plan approved on",
      { f: `IF(ISNUMBER(${plan("approvedOn")}),${plan("approvedOn")},"Not approved")` },
      S.date,
    ],
    ["Tests recorded", { f: `COUNTIF(${tr("check")},"?*")` }, S.int],
    [
      "Last test held",
      {
        f: `IF(COUNTIFS(${held},"<="&TODAY())=0,"Never",_xlfn.MAXIFS(${held},${held},"<="&TODAY()))`,
      },
      S.date,
    ],
    [
      "Next test due",
      {
        f: `IF(${planCheck("testInterval")}<>"${PLAN_TEXT.ok}","Set the test interval on the Plan sheet",IF(ISNUMBER(B6),EDATE(B6,${plan("testInterval")}),"Test the plan now (3.6.3)"))`,
      },
      S.date,
    ],
    ["Tests with actions open", { f: `${t(TEST_TEXT.open)}+${t(TEST_TEXT.overdue)}` }, S.int],
    ["Tests with actions overdue", { f: t(TEST_TEXT.overdue) }, S.int],
    ["Contacts listed", { f: `COUNTIF(${cr("check")},"${CONTACT_TEXT.ok}")` }, S.int],
    ["Medium assurance certificate", { f: `${planCheck("certificateExpires")}` }, S.text],
    [
      "What an assessor would ask about first",
      {
        f: `IF(B3>0,B3&" gaps stop approval: see the Check column on the Plan sheet",IF(NOT(ISNUMBER(B6)),"The plan has never been tested (3.6.3)",IF(AND(ISNUMBER(B7),B7<=TODAY()),"A test is due (3.6.3)",IF(NOT(ISNUMBER(B4)),"Approve the plan: enter the date and who approved it",IF(B9>0,"Test actions are overdue",IF(${planCheck("certificateExpires")}="${PLAN_TEXT.expired}","The medium assurance certificate has expired","Nothing open today"))))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      `Evidence for NIST SP 800-171 ${NIST_IDS.join(", ")} (CMMC Level 2, IR family) and the planning DFARS 252.204-7012 reporting needs. NIST SP 800-171 sets no test interval: ${DEFAULT_TEST_INTERVAL} months is our default, not a rule. General information, not legal advice or a certification. Not affiliated with DoD or NIST.`,
      "",
      S.note,
    ],
  ];
}

function summarySheet() {
  const rows = summaryLines().map(([label, value, style], i) =>
    row(i + 1, [
      cell(`A${i + 1}`, label, i === 0 ? S.title : style === S.note ? S.note : S.bold),
      cell(`B${i + 1}`, value, style === S.note || i === 0 ? S.text : style),
    ]),
  );
  return sheetXml(
    rows,
    `<col min="1" max="1" width="44" customWidth="1"/><col min="2" max="2" width="70" customWidth="1"/>`,
    "",
    {},
  );
}

// ---- Read me ----

/** The SP 800-171A objectives for 3.6.1-3.6.3, from apps/cmmc's extracted official text. */
export function objectives() {
  return NIST_IDS.flatMap((id) => {
    const req = official.level2.find((x) => x.nistId === id);
    if (!req) throw new Error(`official-text.json has no ${id}`);
    return req.objectives.map((o, i) => ({
      nistId: id,
      letter: String.fromCharCode(97 + i),
      text: o,
    }));
  });
}

const REGISTER =
  "Not this file: an incident register, a dated record of each incident (the workspace's Incidents tab keeps one, with the 72-hour and 90-day clocks).";
const NOTIFIED = "Not this file: the incident register's record that each one was told, and when.";
/** Where each objective shows, in objectives() order. */
export const WHERE = [
  "Plan: the lead, the reporter and the six procedures, approved and dated.",
  "Plan: the Preparation procedure.",
  "Plan: the Detection procedure.",
  "Plan: the Analysis procedure.",
  "Plan: the Containment procedure.",
  "Plan: the Recovery procedure.",
  "Plan: the User response procedure.",
  REGISTER,
  REGISTER,
  "Plan: Authorities outside the company who are told, and the Contacts sheet.",
  "Plan: Officials inside the company who are told.",
  NOTIFIED,
  NOTIFIED,
  "Tests: each test held, with its findings and actions; the Summary's next test date.",
];

export const READ_ME = [
  "Incident response plan: how to use it",
  "The plan and test record for NIST SP 800-171 3.6.1 (an operational incident-handling capability with preparation, detection, analysis, containment, recovery and user response), 3.6.2 (who inside and outside the company is told) and 3.6.3 (test the capability), with the DFARS 252.204-7012 reporting duties a shop holding covered defense information plans around. Shaded cells are yours; the Check columns are worked out as you type.",
  "Plan: name the lead, who files at dibnet.dod.mil and who holds the medium assurance certificate, list who inside and outside is told, then write your own procedure for each of the six activities. The hints say what each one covers; the words are yours. The Summary counts the gaps that stop approval: the lead, the DIBNet reporter, both lists and all six procedures.",
  "Contacts: everyone you would call, with an out-of-hours number. Print the plan and this list: during ransomware the file server and email may be the first things gone.",
  `Tests: one row per test (a tabletop exercise is enough for most small shops). The Summary works out the next test from the last one and the interval on the Plan sheet. NIST SP 800-171 sets no interval; ${DEFAULT_TEST_INTERVAL} months is our default, not a rule.`,
  `Moving to ${SHORT_NAME}: the Incident response tab has the same fields, on every plan, the free one included. Type the plan in once, or attach this workbook as evidence on 3.6.1 (hashed with SHA-256 as it arrives). The workspace also keeps the incident register, puts the certificate's expiry and the next test date in your calendar, and writes the plan into the SSP's 3.6.x lines.`,
  "General information, not legal advice or a certification. Your contract and DFARS 252.204-7012 govern what you report and when. Not affiliated with DoD or NIST. Free template from https://marisstella.app/cmmc/cmmc-incident-response-plan-template",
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
    rows.push(row(at, [cell(`A${at}`, `${o.nistId}[${o.letter}]: ${o.text} ${WHERE[i]}`, S.wrap)]));
  });
  for (const [name, columns] of [
    [CONTACT_SHEET, CONTACT_COLUMNS],
    [TEST_SHEET, TEST_COLUMNS],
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

export const SHEETS = [PLAN_SHEET, CONTACT_SHEET, TEST_SHEET, "Summary", "Read me"];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="1" hidden="1">${xml(`'${CONTACT_SHEET}'!$A$1:$${letter(CONTACT_COLUMNS.length - 1)}$${LAST_CONTACT}`)}</definedName><definedName name="_xlnm._FilterDatabase" localSheetId="2" hidden="1">${xml(`'${TEST_SHEET}'!$A$1:$${letter(TEST_COLUMNS.length - 1)}$${LAST_TEST}`)}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `plan` (tests): Plan answers keyed by field or phase key (dates as Excel day
 * numbers); `contacts` and `tests`: rows keyed by column keys. `cached` (default true) writes an empty
 * cached result in every record Check; tests pass false so LibreOffice calculates every cell. The
 * published template is blank apart from the test interval and the external authorities.
 */
export function buildIncidentPlanWorkbook({
  plan = {},
  contacts = [],
  tests = [],
  cached = true,
} = {}) {
  if (contacts.length > CONTACT_ROWS) throw new Error(`at most ${CONTACT_ROWS} contacts`);
  if (tests.length > TEST_ROWS) throw new Error(`at most ${TEST_ROWS} tests`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", planSheet(plan)],
    [
      "xl/worksheets/sheet2.xml",
      recordSheet(CONTACT_COLUMNS, CONTACT_ROWS, contacts, contactFormula, cached),
    ],
    ["xl/worksheets/sheet3.xml", recordSheet(TEST_COLUMNS, TEST_ROWS, tests, testFormula, cached)],
    ["xl/worksheets/sheet4.xml", summarySheet()],
    ["xl/worksheets/sheet5.xml", readMeSheet()],
  ]);
}

// ---- the page ----

const q = (id) => {
  if (!Object.hasOwn(QUOTES, id)) throw new Error(`no quote ${id}`);
  return `<q data-quote="${id}">${xml(QUOTES[id])}</q>`;
};

/** The 7012 steps after discovery, for the page's table: [step, when, quote id, paragraph]. */
export const STEPS = [
  ["Review what was touched", "Right away", "review", "(c)(1)(i)"],
  ["Report to DoD on DIBNet", "Within 72 hours of discovery", "report", "(a), (c)(1)(ii)"],
  ["Have the certificate to file", "Before any incident", "certificate", "(c)(3)"],
  ["Send malware to DC3, not the contracting officer", "When you isolate it", "malware", "(d)"],
  ["Keep images and packet captures", "At least 90 days after the report", "media", "(e)"],
  ["Give DoD access for forensics", "When DoD asks", "forensic", "(f)"],
  ["Give the prime the report number", "As soon as practicable", "sub", "(m)(2)(ii)"],
];

/**
 * @param {{ cite: (id: string, text?: string) => string, statusBox: () => string,
 *   sourcesList: (ids: string[]) => string, cta: string }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function incidentPlanPage({ cite, statusBox, sourcesList, cta }) {
  const obj = objectives();
  const faq = [
    {
      q: "Does CMMC require an incident response plan?",
      a: "At Level 2, yes in substance: NIST SP 800-171 3.6.1 asks for an operational incident-handling capability covering preparation, detection, analysis, containment, recovery and user response, 3.6.2 for incidents to be tracked and reported to identified officials and authorities, and 3.6.3 for the capability to be tested. A written plan is how a small shop shows the first and the officials and authorities of the second. Level 1 has no incident response requirement.",
    },
    {
      q: "How fast do I have to report a cyber incident to DoD?",
      a: "Under DFARS 252.204-7012, within 72 hours of discovering a cyber incident that affects a covered contractor information system or the covered defense information on it, through dibnet.dod.mil, after reviewing for evidence of compromise. A subcontractor also gives the prime (or next higher tier) the report number DoD assigns, as soon as practicable.",
    },
    {
      q: "What is the medium assurance certificate and why does the plan name a holder?",
      a: "DIBNet only takes a report from someone with a DoD-approved medium assurance certificate (7012(c)(3)); public.cyber.mil/eca explains how to get one. It is bought from an approved vendor and takes time to issue, so the plan names who holds it and when it expires, and gets it before the 72 hours start.",
    },
    {
      q: "How often do I have to test the incident response plan?",
      a: `NIST SP 800-171 Rev. 2 sets no interval for 3.6.3. The template asks every ${DEFAULT_TEST_INTERVAL} months, our default; set your own and keep to it. A tabletop exercise, an hour walking a ransomware or phished-account scenario through the plan with findings and actions written down, is the usual test for a small shop.`,
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, TODAY, EDATE, MAXIFS, COUNTIF), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: IR_PLAN_PATH,
    kind: "faq",
    title: `Free CMMC incident response plan template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free CMMC incident response plan template for NIST 800-171 3.6.1-3.6.3: six procedures, DIBNet reporter, DFARS 7012 72-hour duties and a tabletop test log.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free CMMC incident response plan template</h1>
<p class="lead">The incident response plan and test record a small defense shop shows an assessor for NIST SP 800-171
<a href="/ir-l2-3-6-1">3.6.1</a>, <a href="/ir-l2-3-6-2">3.6.2</a> and <a href="/ir-l2-3-6-3">3.6.3</a> (CMMC Level 2),
built around the reporting ${cite("dfars-7012", "DFARS 252.204-7012")} asks of a shop that holds covered defense
information: who leads, who files on DIBNet within 72 hours, who holds the certificate to file, who is told, your own
procedure for each of the six activities 3.6.1 names, and a dated record of each test. No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${IR_PLAN_FILE}" download>Download the incident response plan (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
${statusBox()}
<h2>What is in it</h2>
<ul>
  <li><strong>Plan:</strong> the lead and deputy, who files at dibnet.dod.mil, who holds the medium assurance certificate and
  when it expires, the officials inside the company who are told (3.6.2[d]), the authorities outside who are told (3.6.2[c],
  prefilled with what 7012 names), the test interval and the approval, then one procedure per activity. A <em>Check</em>
  column names each gap.</li>
  <li><strong>Contacts:</strong> ${CONTACT_ROWS} rows for the MSP, the cyber insurer's breach line, outside counsel, the prime's
  security contact, with an out-of-hours number.</li>
  <li><strong>Tests:</strong> ${TEST_ROWS} rows, one per test: date, kind (tabletop, walkthrough, simulation, or a real incident
  reviewed as a test), scenario, participants, phases exercised, findings, actions and when they were done.</li>
  <li><strong>Summary:</strong> gaps that stop approval, the last and next test, actions open or overdue, the certificate, and
  the first thing an assessor would ask about.</li>
  <li><strong>Read me:</strong> each assessment objective and where the file shows it (and the four it does not: those are the
  incident register's), then every column.</li>
</ul>
<h2>The six procedures 3.6.1 asks for</h2>
<p>Each one is an assessment objective for 3.6.1 in ${cite("nist-800-171a", "NIST SP 800-171A")}. The words are yours; the
template says what each covers:</p>
<div class="table-wrap"><table>
<thead><tr><th>Activity</th><th>Objective</th><th>What goes in it</th></tr></thead>
<tbody>
${PHASES.map((p) => `<tr><td>${p.label}</td><td>${p.objective}</td><td>${xml(p.hint)}</td></tr>`).join("\n")}
</tbody>
</table></div>
<h2>What DFARS 252.204-7012 asks once an incident is found</h2>
<p>The plan exists for these hours. In the clause's own words (a cyber incident is defined as ${q("incident")} and ${q("rapid")}):</p>
<div class="table-wrap"><table>
<thead><tr><th>Step</th><th>When</th><th>7012</th><th>In its words</th></tr></thead>
<tbody>
${STEPS.map(([step, when, id, para]) => `<tr><td>${step}</td><td>${when}</td><td>${para}</td><td>${q(id)}</td></tr>`).join("\n")}
</tbody>
</table></div>
<p class="muted">Quoted word for word from the clause text on eCFR. 7012 applies where your contract carries it and covered
defense information is on your systems; the <a href="/dfars-cybersecurity-clauses">DFARS clauses page</a> sorts which clauses
do what. In an incident now? The free
<a href="${GUIDES.url}dfars-7012-incident-reporting.html">DFARS 7012 incident reporting checklist</a> works out the 72-hour
and 90-day dates from when you found it and when you filed.</p>
<h2>What a self-assessment checks</h2>
<p>The ${obj.length} assessment objectives for 3.6.1 to 3.6.3, and where this file answers each. Four belong to the incident
register, not the plan:</p>
<div class="table-wrap"><table>
<thead><tr><th>Objective</th><th>Determine if</th><th>Where it shows</th></tr></thead>
<tbody>
${obj.map((o, i) => `<tr><td>${o.nistId}[${o.letter}]</td><td>${xml(o.text)}</td><td>${xml(WHERE[i])}</td></tr>`).join("\n")}
</tbody>
</table></div>
<h2>What a small shop usually gets wrong</h2>
<p>Our reading, not a rule:</p>
<ul>
  <li><strong>No certificate until the day it is needed.</strong> The 72 hours run while the certificate is ordered. Name the
  holder and the expiry now.</li>
  <li><strong>The plan lives on the server that gets encrypted.</strong> Keep a printed copy, with the contacts' phone numbers.</li>
  <li><strong>Wiping before imaging.</strong> Rebuilding the CAM PC first destroys what 7012(e) says to keep for 90 days.
  Containment says how to cut a machine off without erasing it.</li>
  <li><strong>The MSP is the plan.</strong> An MSP's runbook covers their part. Who decides it is an incident, who files on
  DIBNet and who tells the prime are still your names.</li>
  <li><strong>Never tested.</strong> 3.6.3 has one objective, and an untested plan fails it. An hour's tabletop, with findings
  and actions written down, is a test.</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME}'s Incident response tab has these fields, on every plan, the free one included: the plan, approval, and each
test with its findings and actions. It puts the certificate's expiry and the next test date in your calendar, writes the plan
into the SSP's 3.6.x lines, and keeps the incident register beside it with the 72-hour and 90-day clocks. There is no import
for this workbook: type the plan in, or attach the file as evidence on 3.6.1, hashed with SHA-256 as it arrives.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not legal advice or a certification. Your contract and DFARS 252.204-7012 govern what you
report and when. Not affiliated with DoD or NIST.</p>
${sourcesList(["dfars-7012", "nist-800-171r2", "nist-800-171a"])}
${cta}`,
  };
}
