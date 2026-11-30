// Free CMMC audit log review template (.xlsx), built with the site (nothing committed): the records a
// small shop keeps for the Audit and Accountability family of NIST SP 800-171 Rev. 2, requirements
// 3.3.1 to 3.3.9, AU.L2-3.3.1 to AU.L2-3.3.9 at CMMC Level 2 (Level 1 has no audit logging requirement).
//
// Two record sheets and a Settings sheet:
// - "Log sources": one row per system or service that writes audit records (the PCs' Windows Security
//   log, the Microsoft 365 or Google Workspace audit log, the firewall, the NAS, the ERP), with the event
//   types it logs (3.3.1[a]), what each record holds (3.3.1[b], 3.3.2[a]), whether records name the user
//   (3.3.2), how long they are kept (3.3.1[e]/[f]), where, whether they are protected from change and
//   deletion (3.3.8), whether its clock is synced to the Settings time source (3.3.7), whether it alerts
//   when logging fails (3.3.4), who may change its logging (3.3.9) and when its event types were last
//   reviewed (3.3.3), with a worked-out Check naming the first gap.
// - "Reviews": one row per log review, event types review or test of the logging-failure alert: who,
//   which sources, the period covered, the report or search used (3.3.6), what was found and what was
//   done (3.3.5), with a Check.
// - "Settings": what SP 800-171A asks the shop to define or specify: the retention (3.3.1[e]), when
//   event types are reviewed (3.3.3[a]), who is alerted and for which failures (3.3.4[a]/[b]), the review
//   and reporting process (3.3.5[a]), the authoritative time source (3.3.7[b]) and the subset of
//   privileged users who manage logging (3.3.9[a]). The numbers are our defaults, not a rule.
// A Summary counts what is open, and the Read me maps each of the 29 SP 800-171A objectives for
// 3.3.1-3.3.9 (taken from apps/cmmc's official-text.json, so the wording cannot drift) to the place in
// the file that shows it.
//
// The one DFARS line quoted (252.204-7012(e), keeping monitoring data 90 days after an incident report)
// is in QUOTES and checked word for word against fixtures/dfars/dfars-252.204-7012.txt by
// test/audit-log.test.mjs. There is no app import for this file (the workspace keeps it as evidence on
// 3.3.1-3.3.9, hashed on arrival); the test recalculates it in LibreOffice.
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { IR_PLAN_PATH } from "./incident-plan.mjs";
import { POAM_PATH, poamVerdict } from "./poam-rules.mjs";
import { SHORT_NAME } from "./site.mjs";
import { REQUIREMENTS } from "./sprs.mjs";

export const AUDIT_LOG_PATH = "/cmmc-audit-log-review-template";
export const AUDIT_LOG_FILE = "cmmc-audit-log-review-template.xlsx";
export const SOURCE_SHEET = "Log sources";
export const REVIEW_SHEET = "Reviews";
export const SETTINGS_SHEET = "Settings";
export const SOURCE_ROWS = 100;
export const REVIEW_ROWS = 500;
export const FIRST = 2;
export const LAST_SOURCE = FIRST + SOURCE_ROWS - 1;
export const LAST_REVIEW = FIRST + REVIEW_ROWS - 1;
export const NIST_IDS = [
  "3.3.1",
  "3.3.2",
  "3.3.3",
  "3.3.4",
  "3.3.5",
  "3.3.6",
  "3.3.7",
  "3.3.8",
  "3.3.9",
];

/** Quotations, checked word for word against fixtures/dfars/dfars-252.204-7012.txt. */
export const QUOTES = {
  preserve:
    "preserve and protect images of all known affected information systems identified in paragraph (c)(1)(i) of this clause and all relevant monitoring/packet capture data for at least 90 days from the submission of the cyber incident report",
};

/** The template's defaults (ours, not a rule): the user changes them on the Settings sheet. */
export const DEFAULTS = {
  logReviewDays: 7,
  eventReviewMonths: 12,
  retainDays: 365,
  alertTestMonths: 12,
};

export const YES_NO = ["Yes", "No"];
export const SOURCE_TYPES = [
  "Computers (operating system)",
  "Server",
  "Email and cloud office suite",
  "Firewall or router",
  "File server or NAS",
  "Business software (ERP, CAM, PDM)",
  "Remote access or VPN",
  "Other",
];
export const REVIEW_KINDS = ["Log review", "Event types review", "Alert test"];

const letter = (i) => String.fromCharCode(65 + i);

// ---- Settings (fixed cells) ----

/** Settings rows: [key, label, default, number?]. Row n+2 holds entry n; the value is in column B. */
export const SETTINGS_ROWS = [
  ["logReviewDays", "Review the audit logs every (days)", DEFAULTS.logReviewDays, true],
  [
    "eventReviewMonths",
    "Review the event types each source logs every (months)",
    DEFAULTS.eventReviewMonths,
    true,
  ],
  ["retainDays", "Keep audit records for at least (days)", DEFAULTS.retainDays, true],
  [
    "alertTestMonths",
    "Test that a logging failure raises an alert every (months)",
    DEFAULTS.alertTestMonths,
    true,
  ],
  [
    "timeSource",
    "Authoritative time source every clock syncs to",
    "time.nist.gov (NIST Internet Time Service), through the domain controller or each device's own time setting",
    false,
  ],
  ["alertTo", "Who is alerted when audit logging fails (names or roles)", "", false],
  [
    "alertTypes",
    "Logging failures that raise an alert",
    "Logging turned off or stopped; log storage full; no records received from a source for a day",
    false,
  ],
  [
    "process",
    "How reviews are done and reported (who looks, at what, together, and where findings go)",
    "",
    false,
  ],
  ["managers", "Who may change audit logging settings (a few named administrators)", "", false],
];
const NUMERIC = SETTINGS_ROWS.filter((r) => r[3]).length;
export const SET = Object.fromEntries(
  SETTINGS_ROWS.map(([k], i) => [k, `'${SETTINGS_SHEET}'!$B$${i + 2}`]),
);
const TEXT_SETTINGS = `'${SETTINGS_SHEET}'!$B$${NUMERIC + 2}:$B$${SETTINGS_ROWS.length + 1}`;

function settingsSheet() {
  const rows = [
    row(1, [cell("A1", "Settings: what you define for audit logging", S.title)]),
    ...SETTINGS_ROWS.map(([, label, v, num], i) =>
      row(i + 2, [
        cell(`A${i + 2}`, label, S.bold),
        cell(`B${i + 2}`, v, num ? S.input : S.inputWrap),
      ]),
    ),
  ];
  const n = SETTINGS_ROWS.length + 3;
  rows.push(
    row(n, [
      cell(
        `A${n}`,
        "NIST SP 800-171A asks you to define how long audit records are kept, when logged event types are reviewed, who is alerted and for which logging failures, how reviews are done and reported, the authoritative time source, and which privileged users manage audit logging. These cells are where you do, and every Check and the Summary follow the numbers. The numbers and wording filled in are our defaults, not a rule: SP 800-171 sets no retention period or review interval. Put the same answers in your audit and accountability policy, and fill in the blank ones.",
        S.note,
      ),
    ]),
  );
  return sheetXml(
    rows,
    `<col min="1" max="1" width="62" customWidth="1"/><col min="2" max="2" width="70" customWidth="1"/>`,
    "",
    {
      validation: `<dataValidations count="1"><dataValidation type="whole" operator="greaterThan" allowBlank="0" showErrorMessage="1" errorTitle="Number" error="Enter a whole number greater than 0." sqref="B2:B${NUMERIC + 1}"><formula1>0</formula1></dataValidation></dataValidations>`,
    },
  );
}

// ---- columns ----

/** Log sources columns. `check`: worked out. */
export const SOURCE_COLUMNS = [
  {
    key: "source",
    header: "Log source",
    width: 24,
    about:
      "A system or service that writes audit records, by a name you can find it by: office PCs (Windows Security log), Microsoft 365 audit log, the firewall, the NAS, the ERP.",
  },
  {
    key: "type",
    header: "Type",
    width: 20,
    list: SOURCE_TYPES,
    about: "What kind of source it is.",
  },
  {
    key: "events",
    header: "Events logged",
    width: 32,
    wrap: true,
    about:
      "The event types it records (3.3.1[a]): sign-ins and failed sign-ins, account and permission changes, files with CUI opened, changed or deleted, admin actions, logging turned off, firewall blocks, VPN connections.",
  },
  {
    key: "content",
    header: "Each record holds",
    width: 26,
    wrap: true,
    about:
      "What every record contains (3.3.1[b], 3.3.2[a]): usually the date and time, the user account, the device or address, what happened and whether it succeeded.",
  },
  {
    key: "user",
    header: "Records name the user",
    width: 12,
    list: YES_NO,
    about:
      "Yes when each record names the individual user account, so an action traces to one person (3.3.2). Shared logins fail this.",
  },
  {
    key: "keep",
    header: "Kept for (days)",
    width: 10,
    number: true,
    about:
      "How many days of records the source (or the place it sends them) keeps before overwriting or deleting. The Check compares it with the Settings retention.",
  },
  {
    key: "stored",
    header: "Stored in",
    width: 22,
    about:
      "Where the records are kept: on the device, the provider's audit console, a log server or a syslog box, the IT provider's monitoring service.",
  },
  {
    key: "protected",
    header: "Protected from change and deletion",
    width: 14,
    list: YES_NO,
    about:
      "Yes when ordinary users cannot read, change or delete the records or the logging tools (3.3.8): the log is readable only by its administrators, or copied somewhere they cannot alter.",
  },
  {
    key: "clock",
    header: "Clock synced to the time source",
    width: 14,
    list: YES_NO,
    about:
      "Yes when its clock syncs to the authoritative time source on the Settings sheet, so time stamps from different sources line up (3.3.7).",
  },
  {
    key: "alert",
    header: "Alerts if logging fails",
    width: 12,
    list: YES_NO,
    about:
      "Yes when the people on the Settings sheet are told if this source stops logging, fills its storage or stops sending records (3.3.4).",
  },
  {
    key: "managers",
    header: "Who can change its logging",
    width: 22,
    about:
      "The named administrators who can turn logging on or off or change what it records (3.3.9). Keep it to a few, and the same people as on the Settings sheet.",
  },
  {
    key: "reviewed",
    header: "Event types last reviewed",
    width: 12,
    date: true,
    about:
      "The date someone last checked that the events it logs are still the right ones (3.3.3). The Check flags one older than the Settings interval.",
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first gap on the row, or In order.",
  },
  {
    key: "notes",
    header: "Notes",
    width: 28,
    wrap: true,
    about:
      "Anything else: a machine controller that keeps no log and how it is covered instead, the setting or policy name that turns auditing on.",
  },
];

/** Reviews columns. */
export const REVIEW_COLUMNS = [
  {
    key: "date",
    header: "Reviewed on",
    width: 12,
    date: true,
    about: "The date of the review or test.",
  },
  {
    key: "kind",
    header: "Kind",
    width: 18,
    list: REVIEW_KINDS,
    about:
      "Log review: reading the records for unusual activity (3.3.5). Event types review: checking what each source logs (3.3.3). Alert test: turning logging off or filling storage to see the alert arrive (3.3.4).",
  },
  {
    key: "by",
    header: "Done by",
    width: 18,
    about: "Who did it: the owner, the office manager, the IT provider's technician.",
  },
  {
    key: "sources",
    header: "Sources looked at",
    width: 26,
    wrap: true,
    about:
      "Which log sources, by their names on the Log sources sheet. A log review reads them together for the same period, which is what 3.3.5's correlating means for a small shop.",
  },
  {
    key: "from",
    header: "Period from",
    width: 12,
    date: true,
    about: "For a log review: the first day of records looked at.",
  },
  {
    key: "to",
    header: "Period to",
    width: 12,
    date: true,
    about: "For a log review: the last day of records looked at.",
  },
  {
    key: "report",
    header: "Report or search used",
    width: 24,
    about:
      "For a log review: the saved search, filter or report that pulled the records (3.3.6): the audit log search in the provider's console, a saved Event Viewer view, the IT provider's weekly report.",
  },
  {
    key: "found",
    header: "Anything found",
    width: 11,
    list: YES_NO,
    about:
      "Yes when the review turned up something unusual, the event types were changed, or the alert test failed.",
  },
  {
    key: "what",
    header: "What was found",
    width: 28,
    wrap: true,
    about:
      "What it was: failed sign-ins from abroad, a file share opened at 3 a.m., a source that stopped logging, an event type added.",
  },
  {
    key: "action",
    header: "What was done",
    width: 28,
    wrap: true,
    about:
      "What happened next: checked with the user, password reset, reported to the incident response lead, logging turned back on, the setting changed.",
  },
  {
    key: "check",
    header: "Check",
    width: 32,
    check: true,
    about: "Worked out: the first gap on the row, or Complete.",
  },
  {
    key: "notes",
    header: "Notes",
    width: 28,
    wrap: true,
    about: "Anything else: the incident number, where the exported report is saved.",
  },
];

const colMap = (cols) => Object.fromEntries(cols.map((c, i) => [c.key, letter(i)]));
export const SCOL = colMap(SOURCE_COLUMNS);
export const RCOL = colMap(REVIEW_COLUMNS);

export const SOURCE_TEXT = {
  noSource: "Name the log source",
  noType: "Choose a type",
  noEvents: "List the events it logs",
  noContent: "Say what each record holds",
  noUser: "Say whether records name the user",
  userNo: "Records do not name the user",
  noKeep: "Enter how many days it is kept",
  short: "Kept shorter than your retention",
  noStored: "Say where the records are stored",
  noProtected: "Say whether the records are protected",
  unprotected: "Not protected from change or deletion",
  noClock: "Say whether its clock is synced",
  clockNo: "Clock not synced to your time source",
  noAlert: "Say whether it alerts if logging fails",
  alertNo: "No alert if logging fails",
  noManagers: "Name who can change its logging",
  noReview: "Event types never reviewed",
  reviewDue: "Event types review due",
  inOrder: "In order",
};
export const REVIEW_TEXT = {
  noDate: "Enter the date",
  noKind: "Choose the kind of review",
  noBy: "Name who did it",
  noSources: "Name the sources looked at",
  noPeriod: "Enter the period covered",
  noReport: "Name the report or search used",
  noFound: "Say whether anything was found",
  noWhat: "Say what was found",
  noAction: "Found something: say what was done",
  complete: "Complete",
};

function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

const chain = (pairs, last) =>
  pairs.reduceRight((acc, [cond, text]) => `IF(${cond},"${text}",${acc})`, `"${last}"`);

/** A Yes/No column: blank gives `ask`, "No" gives `no`. */
const yesNo = (c, ask, no) => [
  [`TRIM(${c})=""`, ask],
  [`${c}="No"`, no],
];

export function sourceFormula(r) {
  const c = (k) => `${SCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const T = SOURCE_TEXT;
  const body = chain(
    [
      [blank("source"), T.noSource],
      [blank("type"), T.noType],
      [blank("events"), T.noEvents],
      [blank("content"), T.noContent],
      ...yesNo(c("user"), T.noUser, T.userNo),
      [`NOT(ISNUMBER(${c("keep")}))`, T.noKeep],
      [`${c("keep")}<${SET.retainDays}`, T.short],
      [blank("stored"), T.noStored],
      ...yesNo(c("protected"), T.noProtected, T.unprotected),
      ...yesNo(c("clock"), T.noClock, T.clockNo),
      ...yesNo(c("alert"), T.noAlert, T.alertNo),
      [blank("managers"), T.noManagers],
      [`NOT(ISNUMBER(${c("reviewed")}))`, T.noReview],
      [`EDATE(${c("reviewed")},${SET.eventReviewMonths})<=TODAY()`, T.reviewDue],
    ],
    T.inOrder,
  );
  return `IF(AND(${blank("source")},${blank("events")}),"",${body})`;
}

export function reviewFormula(r) {
  const c = (k) => `${RCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const logReview = `${c("kind")}="${REVIEW_KINDS[0]}"`;
  const T = REVIEW_TEXT;
  const body = chain(
    [
      [`NOT(ISNUMBER(${c("date")}))`, T.noDate],
      [blank("kind"), T.noKind],
      [blank("by"), T.noBy],
      [blank("sources"), T.noSources],
      [`AND(${logReview},OR(NOT(ISNUMBER(${c("from")})),NOT(ISNUMBER(${c("to")}))))`, T.noPeriod],
      [`AND(${logReview},${blank("report")})`, T.noReport],
      [blank("found"), T.noFound],
      [`AND(${c("found")}="Yes",${blank("what")})`, T.noWhat],
      [`AND(${c("found")}="Yes",${blank("action")})`, T.noAction],
    ],
    T.complete,
  );
  return `IF(AND(NOT(ISNUMBER(${c("date")})),${blank("kind")},${blank("by")},${blank("sources")}),"",${body})`;
}

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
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
  const of = (pred) =>
    columns
      .map((c, i) => (pred(c) ? span(i) : null))
      .filter(Boolean)
      .join(" ");
  const dates = of((c) => c.date);
  const numbers = of((c) => c.number);
  const v = [
    ...columns.flatMap((c, i) => (c.list ? [listValidation(c.list, span(i), c.header)] : [])),
    `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Date" error="Enter a date, such as 2026-03-15." sqref="${dates}"><formula1>1</formula1></dataValidation>`,
    ...(numbers
      ? [
          `<dataValidation type="whole" operator="greaterThanOrEqual" allowBlank="1" showErrorMessage="1" errorTitle="Days" error="Enter a whole number of days." sqref="${numbers}"><formula1>0</formula1></dataValidation>`,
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
      validation: `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`,
    },
  );
}

// ---- Summary ----

const sr = (k) => `'${SOURCE_SHEET}'!$${SCOL[k]}$${FIRST}:$${SCOL[k]}$${LAST_SOURCE}`;
const rr = (k) => `'${REVIEW_SHEET}'!$${RCOL[k]}$${FIRST}:$${RCOL[k]}$${LAST_REVIEW}`;

/** Complete reviews of one kind dated on or after `since` (a formula). */
const recent = (kind, since) =>
  `COUNTIFS(${rr("kind")},"${kind}",${rr("check")},"${REVIEW_TEXT.complete}",${rr("date")},">="&(${since}))`;

/** Summary lines: [label, value or formula, style]. Row numbers are fixed (SUMMARY). */
export function summaryLines() {
  const s = (t) => `COUNTIF(${sr("check")},"${t}")`;
  const r = (t) => `COUNTIF(${rr("check")},"${t}")`;
  const T = SOURCE_TEXT;
  const missingSource = [
    T.noSource,
    T.noType,
    T.noEvents,
    T.noContent,
    T.noUser,
    T.noKeep,
    T.noStored,
    T.noProtected,
    T.noClock,
    T.noAlert,
    T.noManagers,
  ];
  const R = REVIEW_TEXT;
  const missingReview = [
    R.noDate,
    R.noKind,
    R.noBy,
    R.noSources,
    R.noPeriod,
    R.noReport,
    R.noFound,
    R.noWhat,
  ];
  return [
    ["Audit log review: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Log sources listed", { f: `COUNTIF(${sr("check")},"?*")` }, S.int],
    ["In order", { f: s(T.inOrder) }, S.int],
    ["Records that do not name the user", { f: s(T.userNo) }, S.int],
    ["Kept shorter than your retention", { f: s(T.short) }, S.int],
    ["Not protected from change or deletion", { f: s(T.unprotected) }, S.int],
    ["Clocks not synced to your time source", { f: s(T.clockNo) }, S.int],
    ["No alert if logging fails", { f: s(T.alertNo) }, S.int],
    ["Event types review due or never done", { f: `${s(T.reviewDue)}+${s(T.noReview)}` }, S.int],
    ["Log sources missing a detail", { f: missingSource.map(s).join("+") }, S.int],
    [
      "Log reviews within your review interval",
      { f: recent(REVIEW_KINDS[0], `TODAY()-${SET.logReviewDays}`) },
      S.int,
    ],
    [
      "Event types reviews within your interval",
      { f: recent(REVIEW_KINDS[1], `EDATE(TODAY(),-${SET.eventReviewMonths})`) },
      S.int,
    ],
    [
      "Alert tests within your interval",
      { f: recent(REVIEW_KINDS[2], `EDATE(TODAY(),-${SET.alertTestMonths})`) },
      S.int,
    ],
    ["Findings with nothing done about them", { f: r(R.noAction) }, S.int],
    ["Reviews missing a detail", { f: missingReview.map(r).join("+") }, S.int],
    ["Settings left blank", { f: `SUMPRODUCT(--(LEN(TRIM(${TEXT_SETTINGS}))=0))` }, S.int],
    [
      "What an assessor would ask about first",
      {
        f: `IF(B3=0,"No log sources listed: add every system and service that keeps audit records",IF(B5>0,"Audit records that do not trace actions to a user",IF(B7>0,"Audit logs that ordinary users could change or delete",IF(B15>0,"Something found in a review with nothing done about it",IF(B12=0,"No log review within your review interval",IF(B6>0,"Audit records kept shorter than your retention",IF(B9>0,"No alert when audit logging fails",IF(B8>0,"Clocks not synced to your time source",IF(B17>0,"Settings left blank: who is alerted, the review process, who manages logging",IF(B10+B13=0,"Event types not reviewed within your interval",IF(B14=0,"No alert test within your interval",IF(B11+B16>0,"Rows missing a detail","Nothing open today"))))))))))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      `Evidence for NIST SP 800-171 ${NIST_IDS.join(", ")} (AU.L2-3.3.1 to AU.L2-3.3.9 at CMMC Level 2). The checks are our reading of what a self-assessment looks for; SP 800-171 sets no columns, retention period or review interval, and the Settings numbers are our defaults, not a rule. General information, not legal advice or a certification. Not affiliated with DoD or NIST.`,
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  today: "B2",
  sources: "B3",
  inOrder: "B4",
  userNo: "B5",
  short: "B6",
  unprotected: "B7",
  clockNo: "B8",
  alertNo: "B9",
  eventReviewDue: "B10",
  sourceMissing: "B11",
  logReviews: "B12",
  eventReviews: "B13",
  alertTests: "B14",
  noAction: "B15",
  reviewMissing: "B16",
  settingsBlank: "B17",
  verdict: "B18",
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
    `<col min="1" max="1" width="52" customWidth="1"/><col min="2" max="2" width="80" customWidth="1"/>`,
    "",
    {},
  );
}

// ---- Read me ----

/** The SP 800-171A objectives for 3.3.1-3.3.9, from apps/cmmc's extracted official text. */
export function objectives() {
  return NIST_IDS.flatMap((id) => {
    const req = official.level2.find((x) => x.nistId === id);
    if (!req) throw new Error(`official-text.json has no ${id}`);
    return req.objectives.map((o) => ({ nistId: id, text: o }));
  });
}

/** Which part of the file shows each objective, in objectives() order. */
export const WHERE = [
  // 3.3.1
  `${SOURCE_SHEET}: Events logged, per source.`,
  `${SOURCE_SHEET}: Each record holds, per source.`,
  `${SOURCE_SHEET}: every source that writes records; a log review's report shows they exist.`,
  `${REVIEW_SHEET}: log reviews read the records; Each record holds says what they should contain.`,
  `${SETTINGS_SHEET}: Keep audit records for at least (days).`,
  `${SOURCE_SHEET}: Kept for (days); the Check flags a source kept shorter than the Settings retention.`,
  // 3.3.2
  `${SOURCE_SHEET}: Each record holds names the user account.`,
  `${SOURCE_SHEET}: Records name the user; the Check flags No.`,
  // 3.3.3
  `${SETTINGS_SHEET}: Review the event types every (months).`,
  `${REVIEW_SHEET}: Event types reviews; ${SOURCE_SHEET}: Event types last reviewed, with the Check flagging one overdue.`,
  `${REVIEW_SHEET}: an Event types review that changed something says what in What was found and What was done.`,
  // 3.3.4
  `${SETTINGS_SHEET}: Who is alerted when audit logging fails.`,
  `${SETTINGS_SHEET}: Logging failures that raise an alert.`,
  `${SOURCE_SHEET}: Alerts if logging fails; ${REVIEW_SHEET}: Alert tests.`,
  // 3.3.5
  `${SETTINGS_SHEET}: How reviews are done and reported.`,
  `${REVIEW_SHEET}: log reviews name every source read together for the same period, what was found and what was done.`,
  // 3.3.6
  `${REVIEW_SHEET}: Report or search used, for each log review.`,
  `${REVIEW_SHEET}: Report or search used; keep the exported report with the row.`,
  // 3.3.7
  `${SOURCE_SHEET}: each source's records carry time stamps from its own clock.`,
  `${SETTINGS_SHEET}: Authoritative time source.`,
  `${SOURCE_SHEET}: Clock synced to the time source; the Check flags No.`,
  // 3.3.8
  `${SOURCE_SHEET}: Stored in, and Protected from change and deletion (access).`,
  `${SOURCE_SHEET}: Protected from change and deletion (modification).`,
  `${SOURCE_SHEET}: Protected from change and deletion (deletion).`,
  `${SOURCE_SHEET}: Protected from change and deletion, for the logging tools too (access).`,
  `${SOURCE_SHEET}: Protected from change and deletion, for the logging tools too (modification).`,
  `${SOURCE_SHEET}: Protected from change and deletion, for the logging tools too (deletion).`,
  // 3.3.9
  `${SETTINGS_SHEET}: Who may change audit logging settings.`,
  `${SOURCE_SHEET}: Who can change its logging, per source, matching the Settings list.`,
];

export const READ_ME = [
  "Audit log review: how to use it",
  `Evidence for the Audit and Accountability family of NIST SP 800-171 Rev. 2, requirements ${NIST_IDS.join(", ")} (AU.L2-3.3.1 to AU.L2-3.3.9 at CMMC Level 2). Level 1 has no audit logging requirement. Shaded cells are yours; the Check columns are worked out as you type.`,
  `${SETTINGS_SHEET}: first set how long records are kept, how often logs and event types are reviewed and the alert tested, the time source, who is alerted and for what, how reviews are done and who manages logging. SP 800-171A asks for each of these to be defined; the numbers filled in are our defaults, not a rule.`,
  `${SOURCE_SHEET}: one row per system or service that keeps audit records: the PCs (Windows Security log), the email and cloud office suite's audit log, the firewall, the file server or NAS, the VPN, the ERP. The Check names the first gap: records that do not name the user, kept shorter than your retention, not protected, a clock not synced, no alert if logging fails, or event types not reviewed in time.`,
  `${REVIEW_SHEET}: one row each time someone reads the logs, reviews what is logged, or tests the logging-failure alert. A log review names the sources read together, the period, the report or search used, and what was found and done. The Summary counts the reviews within your intervals.`,
  "Something suspicious in a review is a possible incident: follow your incident response plan, and if it involves covered defense information, DFARS 252.204-7012 asks for a report to DoD within 72 hours and for relevant monitoring data to be kept at least 90 days from that report.",
  `Moving to ${SHORT_NAME}: attach this file as evidence on 3.3.1 to 3.3.9 (the Level 2 plan keeps evidence on each requirement). Every file is hashed with SHA-256 as it arrives.`,
  "General information, not legal advice or a certification. Not affiliated with DoD or NIST. Free template from https://marisstella.app/cmmc/cmmc-audit-log-review-template",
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
    [SOURCE_SHEET, SOURCE_COLUMNS],
    [REVIEW_SHEET, REVIEW_COLUMNS],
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

export const SHEETS = [SOURCE_SHEET, REVIEW_SHEET, SETTINGS_SHEET, "Summary", "Read me"];
const filterName = (i, sheet, cols, last) =>
  `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${xml(`'${sheet}'!$A$1:$${letter(cols.length - 1)}$${last}`)}</definedName>`;
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames>${filterName(0, SOURCE_SHEET, SOURCE_COLUMNS, LAST_SOURCE)}${filterName(1, REVIEW_SHEET, REVIEW_COLUMNS, LAST_REVIEW)}</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `sources` and `reviews` (tests): rows keyed by column keys (dates as Excel day
 * numbers). `cached` (default true) writes an empty cached result in every formula cell; tests pass
 * false so LibreOffice calculates every cell. The published template is blank apart from the Settings
 * defaults.
 */
export function buildAuditLogWorkbook({ sources = [], reviews = [], cached = true } = {}) {
  if (sources.length > SOURCE_ROWS) throw new Error(`at most ${SOURCE_ROWS} sources`);
  if (reviews.length > REVIEW_ROWS) throw new Error(`at most ${REVIEW_ROWS} reviews`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    [
      "xl/worksheets/sheet1.xml",
      recordSheet(SOURCE_COLUMNS, SOURCE_ROWS, sources, sourceFormula, cached),
    ],
    [
      "xl/worksheets/sheet2.xml",
      recordSheet(REVIEW_COLUMNS, REVIEW_ROWS, reviews, reviewFormula, cached),
    ],
    ["xl/worksheets/sheet3.xml", settingsSheet()],
    ["xl/worksheets/sheet4.xml", summarySheet()],
    ["xl/worksheets/sheet5.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/** The nine requirements with their score weight and POA&M verdict, from sprs.mjs/poam-rules.mjs. */
export function auRequirements() {
  return NIST_IDS.map((id) => {
    const r = REQUIREMENTS.find((x) => x.nistId === id);
    if (!r) throw new Error(`sprs.mjs has no ${id}`);
    const o = official.level2.find((x) => x.nistId === id);
    return {
      ...r,
      kind: o?.kind,
      text: o?.text,
      poam: poamVerdict(r),
      path: `/${r.code.toLowerCase().replaceAll(".", "-")}`,
    };
  });
}

const quote = (id) => {
  if (!Object.hasOwn(QUOTES, id)) throw new Error(`no quote ${id}`);
  return `<q data-quote="${id}">${xml(QUOTES[id])}</q>`;
};

/**
 * @param {{ cite: (id: string, text?: string) => string, statusBox: () => string,
 *   sourcesList: (ids: string[]) => string, cta: string }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function auditLogPage({ cite, statusBox, sourcesList, cta }) {
  const obj = objectives();
  const reqs = auRequirements();
  const total = reqs.reduce((s, r) => s + r.weight, 0);
  const onPoam = reqs.filter((r) => r.poam.status === "yes").map((r) => r.nistId);
  const mustMeet = reqs.filter((r) => r.poam.status !== "yes").map((r) => r.nistId);
  const verdict = { yes: "Yes", no: "No", never: "Never", partial: "In part" };
  const faq = [
    {
      q: "Does CMMC Level 2 require audit log reviews?",
      a: `Yes. NIST SP 800-171 3.3.5 asks that audit record review, analysis and reporting are correlated for investigation and response, and its SP 800-171A objectives ask that the process is defined and then followed. 3.3.3 asks separately that the event types being logged are reviewed and updated. SP 800-171 names no form and no interval; a dated record of each review, with what was looked at and what was found, is the usual way a small shop shows both. Level 1 (FAR 52.204-21) has no audit logging requirement.`,
    },
    {
      q: "How long do audit logs have to be kept for CMMC?",
      a: `NIST SP 800-171 sets no period: 3.3.1 asks that you define the retention and keep records as defined. The template starts at ${DEFAULTS.retainDays} days, which is our default, not a rule. One fixed number does apply after an incident: DFARS 252.204-7012(e) asks a contractor to ${quote("preserve")}. A log that overwrites itself after a week cannot meet that, so many shops keep at least a year.`,
    },
    {
      q: "How often should audit logs be reviewed?",
      a: `As often as your own process says: SP 800-171A asks that the process is defined, not that it runs on a set day. The template starts with a log review every ${DEFAULTS.logReviewDays} days, the event types reviewed every ${DEFAULTS.eventReviewMonths} months and the logging-failure alert tested every ${DEFAULTS.alertTestMonths} months, all our defaults on its Settings sheet. Pick a pace you will keep: an assessor compares the record with what your policy says.`,
    },
    {
      q: "Which logs does a small machine shop need?",
      a: "Our reading, not a rule: whatever records who did what on the systems that hold or reach CUI. Usually the PCs' Windows Security log (sign-ins, account changes, file access on CUI folders), the email and cloud office suite's audit log, the firewall and VPN, the file server or NAS, and the ERP or PDM if it keeps drawings. Your asset inventory decides what is in scope, and each of those gets a row on the Log sources sheet.",
    },
    {
      q: "Do I need a SIEM?",
      a: "No product is named in the requirements. 3.3.5 asks that reviews are correlated and 3.3.6 that records can be reduced and reported on demand; for a small shop, reading the sources together for the same period with the consoles' own search and export features can do that. A SIEM or the IT provider's monitoring service does it with less effort as the number of sources grows.",
    },
    {
      q: "Can these go on a POA&M?",
      a: `The nine are worth ${total} points together in the SPRS score: ${reqs.map((r) => `${r.nistId} is ${r.weight}`).join(", ")}. Under 32 CFR 170.21 only 1-point requirements (and a few named exceptions) may sit open on a Level 2 POA&M, so ${onPoam.join(", ")} can, and ${mustMeet.join(", ")} must be met before the assessment. The <a href="${POAM_PATH}">POA&amp;M rules page</a> lists all 110.`,
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, TODAY, EDATE, COUNTIF, COUNTIFS, SUMPRODUCT) and drop-down lists, so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: AUDIT_LOG_PATH,
    kind: "faq",
    title: `Free CMMC audit log review template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free CMMC audit log review template in Excel for NIST 800-171 3.3.1-3.3.9: log sources, retention, time sync, alerts and a dated record of each review.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free CMMC audit log review template</h1>
<p class="lead">A list of every system that keeps audit records and a dated record of each log review, in Excel: the
records for the Audit and Accountability family of ${cite("nist-800-171r2", "NIST SP 800-171")}, requirements
${reqs.map((r) => `<a href="${r.path}">${r.nistId}</a>`).join(", ")} (AU.L2-3.3.1 to AU.L2-3.3.9 at CMMC Level 2). The
PCs, the Microsoft 365 or Google Workspace audit log, the firewall, the NAS: one row each, and one row each time someone
reads them. No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${AUDIT_LOG_FILE}" download>Download the audit log review template (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
${statusBox()}
<h2>What is in it</h2>
<ul>
  <li><strong>Settings:</strong> what SP 800-171A asks you to define: how long records are kept, how often logs and event
  types are reviewed and the failure alert tested, the authoritative time source, who is alerted and for which failures,
  how reviews are done and reported, and the few administrators who manage logging. The filled-in numbers are our
  defaults, not a rule.</li>
  <li><strong>Log sources:</strong> ${SOURCE_ROWS} rows, one per system or service: the events it logs, what each record
  holds, whether records name the user, how many days are kept and where, whether they are protected from change and
  deletion, whether its clock is synced, whether it alerts when logging fails, who can change its logging and when its event
  types were last reviewed. A <em>Check</em> names the first gap or says In order.</li>
  <li><strong>Reviews:</strong> ${REVIEW_ROWS} rows, one per log review, event types review or alert test: who, which
  sources together, the period, the report or search used, what was found and what was done. Its <em>Check</em> flags a
  finding with nothing done about it.</li>
  <li><strong>Summary:</strong> sources out of order, log reviews, event types reviews and alert tests within your
  intervals, blank settings, and the first thing an assessor would ask about.</li>
  <li><strong>Read me:</strong> each assessment objective and where the file shows it, then every column.</li>
</ul>
<h2>The nine requirements</h2>
<table>
<thead><tr><th>Requirement</th><th>Says</th></tr></thead>
<tbody>
${reqs.map((r) => `<tr><td><a href="${r.path}">${r.code}</a></td><td>${xml(r.text ?? "")}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>What a self-assessment checks</h2>
<p>The ${obj.length} assessment objectives for these requirements in ${cite("nist-800-171a", "NIST SP 800-171A")}, and
where this file answers each. ${WHERE.filter((w) => w.startsWith(`${SETTINGS_SHEET}:`)).length} of them are answered on the Settings sheet, where you
define what SP 800-171A asks you to:</p>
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
<h2>What a small shop usually gets wrong</h2>
<p>Our reading, not a rule:</p>
<ul>
  <li><strong>Logs nobody reads.</strong> Auditing is on, but there is no record of anyone looking. 3.3.5 is worth 5
  points and cannot sit on a POA&amp;M; a dated row per review, with what was found, is the evidence.</li>
  <li><strong>The shared shop-floor login.</strong> Records that say "shop" instead of a person fail 3.3.2, also worth
  more than 1 point.</li>
  <li><strong>The default log size.</strong> A Windows Security log left at its default size can overwrite itself in days.
  Check how many days each source really keeps against your retention.</li>
  <li><strong>The cloud audit log left at its plan's default.</strong> Email and file-sharing audit logs are kept for
  however long the provider's plan says unless you change it. Write down the real number.</li>
  <li><strong>Everyone is an administrator.</strong> If every user can clear the event log, the logs are neither protected
  (3.3.8) nor managed by a subset of privileged users (3.3.9).</li>
</ul>
<h2>When a review finds something</h2>
<p>An unusual sign-in or a file share opened at night may be an incident. Follow your
<a href="${IR_PLAN_PATH}">incident response plan</a>. If covered defense information may be involved,
${cite("dfars-7012", "DFARS 252.204-7012")} asks for a report to DoD within 72 hours of discovery, and paragraph (e) asks you to
${quote("preserve")}: another reason not to let logs roll over in a week.</p>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} tracks the 110 Level 2 requirements with the evidence on each: attach this workbook to 3.3.1 to 3.3.9 and
it is hashed with SHA-256 as it arrives (the <a href="/cmmc-artifact-hashing">artifact hash list</a>). A requirement you
have not met yet goes on the POA&amp;M, and the SSP and the SPRS score update with it.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not legal advice or a certification. 32 CFR part 170, the DFARS clauses in your
contract and NIST SP 800-171 govern. Not affiliated with DoD or NIST.</p>
${sourcesList(["nist-800-171r2", "nist-800-171a", "cfr-170-21", "dod-methodology", "dfars-7012"])}
${cta}`,
  };
}
