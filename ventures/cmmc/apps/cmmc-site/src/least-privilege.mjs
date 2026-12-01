// Free CMMC least privilege and separation of duties template (.xlsx), built with the site (nothing
// committed): the records a small shop keeps for four Level 2 Access Control requirements of NIST SP
// 800-171 Rev. 2 that the Level 1 user access list (access-list.mjs) does not reach:
// 3.1.4 (separate the duties of individuals), 3.1.5 (least privilege, including for security functions
// and privileged accounts), 3.1.6 (non-privileged accounts for nonsecurity functions) and 3.1.7 (stop
// non-privileged users running privileged functions, and log the privileged functions that run).
// At CMMC Level 2 these are AC.L2-3.1.4 to AC.L2-3.1.7.
//
// Three sheets the shop fills in:
// - "Functions": the privileged functions (security and other) and the nonsecurity functions, as
//   SP 800-171A asks them "identified" and "defined", who may perform each privileged one and whether
//   its execution reaches an audit log, with a worked-out Check.
// - "Duties": each pair of duties that must not sit with one person, who does each and whether their
//   access keeps them apart, with a worked-out Check (the same person on both sides, access that lets
//   one person do both).
// - "Accounts": one row per account, privileged or standard, with why a privileged one needs its
//   access and who approved it, whether it is used for everyday work, whether its person has a
//   standard account too, whether a standard account is blocked from admin functions, and the last
//   review, with a worked-out Check.
// A Summary counts what is open, and the Read me maps each of the 13 SP 800-171A objectives for
// 3.1.4-3.1.7 (from apps/cmmc's official-text.json, so the wording cannot drift) to the place that shows it.
//
// The checks are our reading of what a self-assessment looks for, not a rule: SP 800-171 sets no
// columns, names no duties that must be separated and sets no review period. The yearly account review
// (REVIEW_DAYS) is the template's default, stated as ours on the sheet and the page.
//
// There is no app import for this file (the workspace keeps it as evidence on 3.1.4-3.1.7, hashed on
// arrival); test/least-privilege.test.mjs recalculates it in LibreOffice.
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { ACCESS_LIST_PATH } from "./access-list.mjs";
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { AUDIT_LOG_PATH } from "./audit-log.mjs";
import { AUTH_PATH } from "./authentication.mjs";
import { POAM_PATH, poamVerdict } from "./poam-rules.mjs";
import { SHORT_NAME } from "./site.mjs";
import { REQUIREMENTS } from "./sprs.mjs";

export const LP_PATH = "/cmmc-least-privilege-template";
export const LP_FILE = "cmmc-least-privilege-separation-of-duties-template.xlsx";
export const FUNCTIONS_SHEET = "Functions";
export const DUTIES_SHEET = "Duties";
export const ACCOUNTS_SHEET = "Accounts";
export const FUNCTION_ROWS = 150;
export const DUTY_ROWS = 60;
export const ACCOUNT_ROWS = 400;
export const FIRST = 2;
export const LAST_FUNCTION = FIRST + FUNCTION_ROWS - 1;
export const LAST_DUTY = FIRST + DUTY_ROWS - 1;
export const LAST_ACCOUNT = FIRST + ACCOUNT_ROWS - 1;
export const NIST_IDS = ["3.1.4", "3.1.5", "3.1.6", "3.1.7"];
/** Days after an account's last review before the sheet calls it overdue: our default, not a rule. */
export const REVIEW_DAYS = 365;

export const YES_NO = ["Yes", "No"];
export const KNOWN = ["Yes", "No", "Don't know"];
export const FUNCTION_KINDS = ["Privileged: security", "Privileged: other", "Nonsecurity"];
export const STANDARD = ["Yes", "No", "Service account, nobody signs in"];

const letter = (i) => String.fromCharCode(65 + i);

/** Functions columns. `check`: worked out. */
export const FUNCTION_COLUMNS = [
  {
    key: "function",
    header: "Function",
    width: 36,
    wrap: true,
    about:
      "What someone can do on a system, in your words: create or delete accounts, change permissions, change audit settings, install software, change the firewall rules; or, for a nonsecurity function, read email, browse the web, run CAD/CAM, enter time.",
  },
  {
    key: "system",
    header: "System",
    width: 22,
    about: "Where it is done: Microsoft 365, the domain, each PC, the NAS, the firewall, the ERP.",
  },
  {
    key: "kind",
    header: "Kind",
    width: 20,
    list: FUNCTION_KINDS,
    about:
      "Privileged: security for a function that changes how the system is protected (accounts, permissions, audit settings, the firewall, encryption keys: 3.1.5's security functions); Privileged: other for any other function that needs an admin account (installing software, changing settings); Nonsecurity for everyday work, done from a standard account (3.1.6).",
  },
  {
    key: "who",
    header: "Who may perform it",
    width: 26,
    wrap: true,
    about:
      "For a privileged function, the roles or named people allowed to (3.1.5, 3.1.7). Leave it blank for a nonsecurity function.",
  },
  {
    key: "logged",
    header: "Captured in audit logs",
    width: 13,
    list: KNOWN,
    about:
      "For a privileged function, Yes when each time it runs lands in an audit log (3.1.7). Don't know until someone checks the log.",
  },
  {
    key: "logWhere",
    header: "Which log",
    width: 24,
    wrap: true,
    about:
      "The log it lands in: the Microsoft 365 audit log, the Windows Security log, the firewall's log.",
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first gap on the row, or In order.",
  },
  { key: "notes", header: "Notes", width: 28, wrap: true, about: "Anything else." },
];

/** Duties columns. */
export const DUTY_COLUMNS = [
  {
    key: "duty",
    header: "Duty",
    width: 30,
    wrap: true,
    about:
      "A duty that must not sit with the same person as another (3.1.4): adding vendors, granting access, changing the audit settings, receiving CUI shipments.",
  },
  {
    key: "other",
    header: "Kept apart from",
    width: 30,
    wrap: true,
    about:
      "The duty it is kept apart from: approving vendor payments, approving access, reviewing the audit logs, checking the shipment in.",
  },
  {
    key: "person",
    header: "Who does the duty",
    width: 20,
    about: "The person (or role held by one person) responsible for the duty.",
  },
  {
    key: "otherPerson",
    header: "Who does the other",
    width: 20,
    about: "The person responsible for the duty it is kept apart from.",
  },
  {
    key: "access",
    header: "Access keeps them apart",
    width: 13,
    list: YES_NO,
    about:
      "Yes when the system access each person has lets them do only their own side: the person who adds vendors cannot also approve payments in the accounting system (3.1.4's third objective).",
  },
  {
    key: "covering",
    header: "If one person does both, the check that covers it",
    width: 34,
    wrap: true,
    about:
      "When the shop is too small to split a pair, the check you rely on instead, such as the owner reviewing the log of that person's changes each month. Our reading: an assessor decides whether that meets 3.1.4; the sheet only notes it is written down.",
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first gap on the row, or In order.",
  },
  { key: "notes", header: "Notes", width: 28, wrap: true, about: "Anything else." },
];

/** Accounts columns. */
export const ACCOUNT_COLUMNS = [
  { key: "system", header: "System", width: 22, about: "The system the account is on." },
  { key: "account", header: "Account", width: 22, about: "The user name or sign-in." },
  {
    key: "person",
    header: "Person",
    width: 20,
    about: "Who signs in with it; for a service account, the person responsible for it.",
  },
  {
    key: "privileged",
    header: "Privileged",
    width: 10,
    list: YES_NO,
    about:
      "Yes when the account can run any function marked Privileged on the Functions sheet: an administrator, a global or domain admin, the firewall login, the IT provider's admin account (3.1.5).",
  },
  {
    key: "functions",
    header: "Privileged functions it may use",
    width: 30,
    wrap: true,
    about:
      "For a privileged account, which privileged functions it needs, ideally no more (3.1.5).",
  },
  {
    key: "why",
    header: "Why it needs them",
    width: 30,
    wrap: true,
    about:
      "For a privileged account, the reason this person needs that access to do their job: the least-privilege authorization an assessor asks to see (3.1.5).",
  },
  {
    key: "approvedBy",
    header: "Approver",
    width: 18,
    about: "For a privileged account, who authorized the access.",
  },
  {
    key: "daily",
    header: "Used for email, web or everyday work",
    width: 14,
    list: YES_NO,
    about:
      "For a privileged account, Yes when someone reads email, browses the web or does ordinary work signed in with it. 3.1.6 asks that nonsecurity functions are done from a non-privileged account.",
  },
  {
    key: "standard",
    header: "Person also has a standard account",
    width: 16,
    list: STANDARD,
    about:
      "For a privileged account, Yes when its person has a separate non-privileged account for everyday work (3.1.6). Service account, nobody signs in for an account a program runs as.",
  },
  {
    key: "blocked",
    header: "Blocked from admin functions",
    width: 13,
    list: KNOWN,
    about:
      "For a standard account, Yes when it cannot run privileged functions: it is not a local administrator, cannot install software or change security settings (3.1.7). Don't know until someone tries or checks the group membership.",
  },
  {
    key: "reviewed",
    header: "Last reviewed",
    width: 13,
    date: true,
    about: `The date someone last confirmed the account still needs its access. The sheet calls a review overdue after ${REVIEW_DAYS} days: our default, not a rule.`,
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first gap on the row, or In order.",
  },
  { key: "notes", header: "Notes", width: 28, wrap: true, about: "Anything else." },
];

const colMap = (cols) => Object.fromEntries(cols.map((c, i) => [c.key, letter(i)]));
export const FCOL = colMap(FUNCTION_COLUMNS);
export const DCOL = colMap(DUTY_COLUMNS);
export const ACOL = colMap(ACCOUNT_COLUMNS);

export const FUNCTION_TEXT = {
  noSystem: "Name the system",
  noKind: "Choose a kind",
  nonsecurity: "Nonsecurity: use a standard account",
  noWho: "Say who may perform it",
  noLogged: "Say whether it is logged",
  notLogged: "Not captured in audit logs",
  logUnknown: "Find out whether it is logged",
  inOrder: "In order",
};
export const DUTY_TEXT = {
  noOther: "Name the duty it is kept apart from",
  noPeople: "Name who does each duty",
  same: "One person does both, no covering check",
  sameCovered: "One person does both, covering check written",
  noAccess: "Say whether access keeps them apart",
  access: "Access lets one person do both",
  inOrder: "In order",
};
export const ACCOUNT_TEXT = {
  noPrivileged: "Say whether it is privileged",
  noFunctions: "Say which privileged functions it may use",
  noWhy: "Say why it needs privileged access",
  noApproved: "Name who approved it",
  noDaily: "Say whether it is used for everyday work",
  daily: "Admin account used for everyday work",
  noStandard: "Say whether the person has a standard account",
  standard: "No standard account for everyday work",
  noBlocked: "Say whether it is blocked from admin functions",
  blocked: "Standard account can run admin functions",
  blockedUnknown: "Find out whether it can run admin functions",
  noReview: "Enter the last review",
  overdue: "Review overdue",
  inOrder: "In order",
};

function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

const chain = (pairs, last) =>
  pairs.reduceRight((acc, [cond, text]) => `IF(${cond},${text},${acc})`, last);
const q = (t) => `"${t}"`;

export function functionFormula(r) {
  const c = (k) => `${FCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const T = FUNCTION_TEXT;
  const body = chain(
    [
      [blank("system"), q(T.noSystem)],
      [blank("kind"), q(T.noKind)],
      [`${c("kind")}="Nonsecurity"`, q(T.nonsecurity)],
      [blank("who"), q(T.noWho)],
      [blank("logged"), q(T.noLogged)],
      [`${c("logged")}="No"`, q(T.notLogged)],
      [`${c("logged")}="Don't know"`, q(T.logUnknown)],
    ],
    q(T.inOrder),
  );
  return `IF(${blank("function")},"",${body})`;
}

export function dutyFormula(r) {
  const c = (k) => `${DCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const T = DUTY_TEXT;
  const body = chain(
    [
      [blank("other"), q(T.noOther)],
      [`OR(${blank("person")},${blank("otherPerson")})`, q(T.noPeople)],
      [
        `UPPER(TRIM(${c("person")}))=UPPER(TRIM(${c("otherPerson")}))`,
        `IF(${blank("covering")},${q(T.same)},${q(T.sameCovered)})`,
      ],
      [blank("access"), q(T.noAccess)],
      [`${c("access")}="No"`, q(T.access)],
    ],
    q(T.inOrder),
  );
  return `IF(${blank("duty")},"",${body})`;
}

export function accountFormula(r) {
  const c = (k) => `${ACOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const T = ACCOUNT_TEXT;
  const privileged = chain(
    [
      [blank("functions"), q(T.noFunctions)],
      [blank("why"), q(T.noWhy)],
      [blank("approvedBy"), q(T.noApproved)],
      [blank("daily"), q(T.noDaily)],
      [`${c("daily")}="Yes"`, q(T.daily)],
      [blank("standard"), q(T.noStandard)],
      [`${c("standard")}="No"`, q(T.standard)],
    ],
    '""',
  );
  const standard = chain(
    [
      [blank("blocked"), q(T.noBlocked)],
      [`${c("blocked")}="No"`, q(T.blocked)],
      [`${c("blocked")}="Don't know"`, q(T.blockedUnknown)],
    ],
    '""',
  );
  const review = chain(
    [
      [`NOT(ISNUMBER(${c("reviewed")}))`, q(T.noReview)],
      [`TODAY()-${c("reviewed")}>${REVIEW_DAYS}`, q(T.overdue)],
    ],
    q(T.inOrder),
  );
  const body = `IF(${blank("privileged")},${q(T.noPrivileged)},IF(${c("privileged")}="Yes",IF(${privileged}<>"",${privileged},${review}),IF(${standard}<>"",${standard},${review})))`;
  return `IF(AND(${blank("system")},${blank("account")}),"",${body})`;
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
  const dates = columns
    .map((c, i) => (c.date ? span(i) : null))
    .filter(Boolean)
    .join(" ");
  const v = [
    ...columns.flatMap((c, i) => (c.list ? [listValidation(c.list, span(i), c.header)] : [])),
  ];
  if (dates)
    v.push(
      `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Date" error="Enter a date, such as 2026-03-15." sqref="${dates}"><formula1>1</formula1></dataValidation>`,
    );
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

const fr = (k) => `'${FUNCTIONS_SHEET}'!$${FCOL[k]}$${FIRST}:$${FCOL[k]}$${LAST_FUNCTION}`;
const dr = (k) => `'${DUTIES_SHEET}'!$${DCOL[k]}$${FIRST}:$${DCOL[k]}$${LAST_DUTY}`;
const ar = (k) => `'${ACCOUNTS_SHEET}'!$${ACOL[k]}$${FIRST}:$${ACOL[k]}$${LAST_ACCOUNT}`;

/** Summary lines: [label, value or formula, style]. Row numbers are fixed (SUMMARY). */
export function summaryLines() {
  const f = (t) => `COUNTIF(${fr("check")},"${t}")`;
  const d = (t) => `COUNTIF(${dr("check")},"${t}")`;
  const a = (t) => `COUNTIF(${ar("check")},"${t}")`;
  const F = FUNCTION_TEXT;
  const D = DUTY_TEXT;
  const A = ACCOUNT_TEXT;
  const missing = [fr("check"), dr("check"), ar("check")]
    .flatMap((range) =>
      ["Say*", "Name*", "Enter*", "Choose*"].map((p) => `COUNTIF(${range},"${p}")`),
    )
    .join("+");
  return [
    ["Least privilege and separation of duties: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Functions listed", { f: `COUNTIF(${fr("check")},"?*")` }, S.int],
    ["Privileged functions listed", { f: `COUNTIF(${fr("kind")},"Privileged*")` }, S.int],
    [
      "Privileged functions not captured in audit logs, or not known",
      { f: `${f(F.notLogged)}+${f(F.logUnknown)}` },
      S.int,
    ],
    ["Duty pairs listed", { f: `COUNTIF(${dr("check")},"?*")` }, S.int],
    ["Duty pairs one person does, no covering check", { f: d(D.same) }, S.int],
    ["Duty pairs one person does, covering check written", { f: d(D.sameCovered) }, S.int],
    ["Duty pairs whose access lets one person do both", { f: d(D.access) }, S.int],
    ["Accounts listed", { f: `COUNTIF(${ar("check")},"?*")` }, S.int],
    ["Privileged accounts", { f: `COUNTIF(${ar("privileged")},"Yes")` }, S.int],
    ["Admin accounts used for everyday work", { f: a(A.daily) }, S.int],
    ["Privileged users with no standard account", { f: a(A.standard) }, S.int],
    [
      "Standard accounts that can run admin functions, or not known",
      { f: `${a(A.blocked)}+${a(A.blockedUnknown)}` },
      S.int,
    ],
    ["Accounts whose review is overdue", { f: a(A.overdue) }, S.int],
    ["Rows with an answer missing", { f: missing }, S.int],
    [
      "What an assessor would ask about first",
      {
        f: `IF(B3+B6+B10=0,"All three sheets are empty: list your privileged functions, the duties you keep apart and every account",IF(B12>0,"Admin accounts used for everyday work",IF(B14>0,"Standard accounts that can run admin functions, or not known",IF(B5>0,"Privileged functions not captured in audit logs, or not known",IF(B4=0,"No privileged functions listed: define them on the Functions sheet",IF(B10=0,"No accounts listed: list every account on the systems in scope",IF(B6=0,"No duties listed: define the duties that must not sit with one person",IF(B9>0,"Access that lets one person do both sides of a duty pair",IF(B7>0,"Duties one person does with no covering check written down",IF(B13>0,"Privileged users with no standard account for everyday work",IF(B15>0,"Account reviews overdue",IF(B16>0,"Rows with an answer missing","Nothing open today"))))))))))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      `Evidence for NIST SP 800-171 ${NIST_IDS.join(", ")} (AC.L2-3.1.4 to AC.L2-3.1.7 at CMMC Level 2). The checks are our reading of what a self-assessment looks for; SP 800-171 sets no columns, names no duties to separate and sets no review period (the ${REVIEW_DAYS}-day review is our default, not a rule). General information, not legal advice or a certification. Not affiliated with DoD or NIST.`,
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  today: "B2",
  functions: "B3",
  privilegedFunctions: "B4",
  notLogged: "B5",
  duties: "B6",
  same: "B7",
  sameCovered: "B8",
  access: "B9",
  accounts: "B10",
  privileged: "B11",
  daily: "B12",
  noStandard: "B13",
  notBlocked: "B14",
  overdue: "B15",
  missing: "B16",
  verdict: "B17",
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

/** The SP 800-171A objectives for 3.1.4-3.1.7, from apps/cmmc's extracted official text. */
export function objectives() {
  return NIST_IDS.flatMap((id) => {
    const req = official.level2.find((x) => x.nistId === id);
    if (!req) throw new Error(`official-text.json has no ${id}`);
    return req.objectives.map((o) => ({ nistId: id, text: o }));
  });
}

/** Which sheet shows each objective, in objectives() order. */
export const WHERE = [
  `${DUTIES_SHEET}: Duty and Kept apart from.`,
  `${DUTIES_SHEET}: Who does the duty and Who does the other, checked for the same person.`,
  `${DUTIES_SHEET}: Access keeps them apart.`,
  `${ACCOUNTS_SHEET}: the Privileged column.`,
  `${ACCOUNTS_SHEET}: Privileged functions it may use, Why it needs them and Approver.`,
  `${FUNCTIONS_SHEET}: rows of kind Privileged: security.`,
  `${FUNCTIONS_SHEET}: Who may perform it, on each Privileged: security row.`,
  `${FUNCTIONS_SHEET}: rows of kind Nonsecurity.`,
  `${ACCOUNTS_SHEET}: Used for email, web or everyday work, and Person also has a standard account.`,
  `${FUNCTIONS_SHEET}: rows of kind Privileged (security and other).`,
  `${ACCOUNTS_SHEET}: rows with Privileged set to No.`,
  `${ACCOUNTS_SHEET}: Blocked from admin functions, on each standard account.`,
  `${FUNCTIONS_SHEET}: Captured in audit logs and Which log, on each privileged function.`,
];

export const READ_ME = [
  "Least privilege and separation of duties: how to use it",
  `Evidence for four Level 2 requirements of the Access Control family of NIST SP 800-171 Rev. 2, ${NIST_IDS.join(", ")} (AC.L2-3.1.4 to AC.L2-3.1.7 at CMMC Level 2): separation of duties, least privilege, non-privileged accounts for everyday work, and privileged functions blocked for standard users and logged. 3.1.1 and 3.1.2 (who may sign in and what they may do) are Level 1 requirements too: keep them in the free user access list (https://marisstella.app/cmmc${ACCESS_LIST_PATH}). Shaded cells are yours; the Check columns are worked out as you type.`,
  `${FUNCTIONS_SHEET}: start here. SP 800-171A asks that security functions and nonsecurity functions are identified and that privileged functions are defined. List what can be done on each system: creating accounts, changing permissions, changing audit settings, installing software, changing the firewall (privileged), and email, the web, CAD/CAM and the ERP (nonsecurity). The Check asks who may perform each privileged function and whether it lands in an audit log.`,
  `${DUTIES_SHEET}: SP 800-171 names no duties that must be separated; you define them. Common pairs in a small shop: adding a vendor and approving its payment, granting access and approving it, administering a system and reviewing its audit log. The Check flags the same person on both sides and access that lets one person do both. When the shop is too small to split a pair, write down the check you rely on instead; whether that is enough is for the assessor, not this sheet.`,
  `${ACCOUNTS_SHEET}: one row per account on a system in scope, standard and privileged, your own staff, the IT provider's and service accounts. A privileged account needs its functions, the reason and who approved it; it should not be used for email or the web, and its person should have a standard account for that. A standard account should be blocked from admin functions. Each account is reviewed: the sheet calls a review overdue after ${REVIEW_DAYS} days, our default, not a rule.`,
  `3.1.7 also asks that privileged functions are captured in audit logs: keep the log sources and their reviews in the free audit log review template (https://marisstella.app/cmmc${AUDIT_LOG_PATH}). MFA on privileged accounts is 3.5.3, in the free identification and authentication template (https://marisstella.app/cmmc${AUTH_PATH}).`,
  `Moving to ${SHORT_NAME}: attach this file as evidence on 3.1.4 to 3.1.7 (the Level 2 plan keeps evidence on each requirement). Every file is hashed with SHA-256 as it arrives.`,
  `General information, not legal advice or a certification. Not affiliated with DoD or NIST. Free template from https://marisstella.app/cmmc${LP_PATH}`,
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
    [FUNCTIONS_SHEET, FUNCTION_COLUMNS],
    [DUTIES_SHEET, DUTY_COLUMNS],
    [ACCOUNTS_SHEET, ACCOUNT_COLUMNS],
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

export const SHEETS = [FUNCTIONS_SHEET, DUTIES_SHEET, ACCOUNTS_SHEET, "Summary", "Read me"];
const FILTERED = [
  [FUNCTIONS_SHEET, FUNCTION_COLUMNS, LAST_FUNCTION],
  [DUTIES_SHEET, DUTY_COLUMNS, LAST_DUTY],
  [ACCOUNTS_SHEET, ACCOUNT_COLUMNS, LAST_ACCOUNT],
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
 * The workbook as bytes. `functions`, `duties`, `accounts` (tests): rows keyed by column keys (dates as
 * Excel day numbers). `cached` (default true) writes an empty cached result in every formula cell;
 * tests pass false so LibreOffice calculates every cell. The published template has no rows.
 */
export function buildLeastPrivilegeWorkbook({
  functions = [],
  duties = [],
  accounts = [],
  cached = true,
} = {}) {
  if (functions.length > FUNCTION_ROWS) throw new Error(`at most ${FUNCTION_ROWS} functions`);
  if (duties.length > DUTY_ROWS) throw new Error(`at most ${DUTY_ROWS} duty pairs`);
  if (accounts.length > ACCOUNT_ROWS) throw new Error(`at most ${ACCOUNT_ROWS} accounts`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    [
      "xl/worksheets/sheet1.xml",
      recordSheet(FUNCTION_COLUMNS, FUNCTION_ROWS, functions, functionFormula, cached),
    ],
    ["xl/worksheets/sheet2.xml", recordSheet(DUTY_COLUMNS, DUTY_ROWS, duties, dutyFormula, cached)],
    [
      "xl/worksheets/sheet3.xml",
      recordSheet(ACCOUNT_COLUMNS, ACCOUNT_ROWS, accounts, accountFormula, cached),
    ],
    ["xl/worksheets/sheet4.xml", summarySheet()],
    ["xl/worksheets/sheet5.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/** The four requirements with their score weight and POA&M verdict, from sprs.mjs/poam-rules.mjs. */
export function lpRequirements() {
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
export function leastPrivilegePage({ cite, statusBox, sourcesList, cta }) {
  const obj = objectives();
  const reqs = lpRequirements();
  const total = reqs.reduce((s, r) => s + r.weight, 0);
  const onPoam = reqs.filter((r) => r.poam.status === "yes").map((r) => r.nistId);
  const mustMeet = reqs.filter((r) => r.poam.status !== "yes").map((r) => r.nistId);
  const verdict = { yes: "Yes", no: "No", never: "Never", partial: "In part" };
  const text = (id) => official.level2.find((x) => x.nistId === id).text;
  const link = (id) => {
    const r = reqs.find((x) => x.nistId === id);
    return `<a href="${r?.path}">${id}</a>`;
  };
  const lp = reqs.find((r) => r.nistId === "3.1.5");
  const faq = [
    {
      q: "What does least privilege mean for CMMC?",
      a: `Requirement 3.1.5 reads: "${xml(text("3.1.5"))}" In a small shop that means each person gets the access their job needs and no more, admin rights go only to the people who administer, and each privileged account has a reason and someone who approved it. SP 800-171A checks that privileged accounts and security functions are identified and that access to both is authorized on that principle.`,
    },
    {
      q: "Do admins need a separate account for email?",
      a: `Our reading of 3.1.6 ("${xml(text("3.1.6"))}"): yes. Someone who administers Microsoft 365 or the domain signs in with a standard account to read email and browse the web, and uses the admin account only for admin work, so a phishing link opened in everyday work does not run with admin rights. The Accounts sheet flags a privileged account used for everyday work and a privileged user with no standard account.`,
    },
    {
      q: "Can a shop with three people separate duties?",
      a: `3.1.4 reads: "${xml(text("3.1.4"))}" SP 800-171 does not say which duties; you define them. Where a pair cannot be split because one person does both, the sheet records the check you rely on instead, such as the owner reviewing that person's changes each month. Whether that satisfies 3.1.4 is the assessor's call: the sheet only shows it is written down. 3.1.4 is worth ${reqs.find((r) => r.nistId === "3.1.4").weight} point in the SPRS score.`,
    },
    {
      q: "Should users be local administrators on their PCs?",
      a: `Not under 3.1.7, which asks that non-privileged users are prevented from executing privileged functions, such as installing software or changing security settings. A machinist's or estimator's Windows account that is in the local Administrators group can do both, so it is not a standard account in the sheet's sense. The Accounts sheet asks whether each standard account is blocked from admin functions and keeps asking until someone checks.`,
    },
    {
      q: "Where do privileged functions have to be logged?",
      a: `3.1.7 also asks that "the execution of privileged functions is captured in audit logs." The Functions sheet records, for each privileged function, whether it lands in a log and which one (the Microsoft 365 or Google Workspace audit log, the Windows Security log, the firewall's log). Keeping and reviewing those logs is the Audit and Accountability family, in the free <a href="${AUDIT_LOG_PATH}">audit log review template</a>.`,
    },
    {
      q: "Can these go on a POA&M?",
      a: `The four are worth ${total} points together in the SPRS score: ${reqs.map((r) => `${r.nistId} is ${r.weight}`).join(", ")}. Under 32 CFR 170.21 only 1-point requirements (and a few named exceptions) may sit open on a Level 2 POA&amp;M, so ${onPoam.join(", ")} can, and ${mustMeet.join(" and ")} must be met before the assessment. The <a href="${POAM_PATH}">POA&amp;M rules page</a> lists all 110.`,
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, AND, OR, UPPER, TRIM, TODAY, COUNTIF), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: LP_PATH,
    kind: "faq",
    title: `Free CMMC least privilege and separation of duties template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free CMMC least privilege template for NIST 800-171 3.1.4-3.1.7: separation of duties, privileged accounts, admin rights, privileged function logging.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free CMMC least privilege and separation of duties template</h1>
<p class="lead">A list of privileged functions, the duties you keep apart and every account, in Excel, for a small
defense shop: the records for four Level 2 Access Control requirements of ${cite("nist-800-171r2", "NIST SP 800-171")},
${NIST_IDS.map(link).join(", ")} (AC.L2-3.1.4 to AC.L2-3.1.7). Who has admin rights and why, who reads email signed in
as an admin, which standard accounts can still install software, and which privileged actions never reach a log. No
sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${LP_FILE}" download>Download the least privilege and separation of duties template (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
${statusBox()}
<h2>What is in it</h2>
<ul>
  <li><strong>Functions:</strong> ${FUNCTION_ROWS} rows: what can be done on each system, marked privileged
  (security or other) or nonsecurity, who may perform each privileged one, and whether it is captured in an audit log
  and which one. A <em>Check</em> column names the first gap.</li>
  <li><strong>Duties:</strong> ${DUTY_ROWS} rows, one per pair of duties that must not sit with one person, who does
  each side, whether their system access keeps them apart, and the covering check when one person has to do both.</li>
  <li><strong>Accounts:</strong> ${ACCOUNT_ROWS} rows, one per account: privileged or standard, which privileged
  functions it may use, why and who approved it, whether it is used for email or the web, whether its person has a
  standard account, whether a standard account is blocked from admin functions, and the last review. The Check
  flags an admin account used for everyday work, a standard account that can run admin functions and a review more
  than ${REVIEW_DAYS} days old (our default, not a rule).</li>
  <li><strong>Summary:</strong> the counts, and the first thing an assessor would ask about.</li>
  <li><strong>Read me:</strong> each assessment objective and where the file shows it, then every column.</li>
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
them; the POA&amp;M column follows ${cite("cfr-170-21", "32 CFR 170.21")}. Least privilege (3.1.5) is worth ${lp.weight}
points, so it has to be met, not planned.</p>
<h2>What a small shop usually gets wrong</h2>
<p>Our reading, not a rule:</p>
<ul>
  <li><strong>Everyone is a local administrator.</strong> PCs set up years ago often put every user in the local
  Administrators group so they could install a CAM post-processor or a printer driver. Those accounts can run
  privileged functions, which 3.1.7 asks to prevent.</li>
  <li><strong>The owner's everyday account is the global admin.</strong> Email and the web from an admin account is
  what 3.1.6 asks you to stop; a second, standard account for the owner fixes it.</li>
  <li><strong>The IT provider's accounts nobody lists.</strong> The MSP's admin logins are privileged accounts in
  scope: list them, why they need the access and who approved it.</li>
  <li><strong>Separation of duties with no duties named.</strong> SP 800-171A's first objective for 3.1.4 is that the
  duties requiring separation are defined. A sheet with the pairs written down, even where one person covers both,
  answers it; an empty one does not.</li>
  <li><strong>Admin actions nobody can see.</strong> Turning on the Microsoft 365 or Google Workspace audit log
  captures most cloud admin actions; local admin actions on PCs need the Windows Security log kept.</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} tracks the 110 Level 2 requirements with the evidence on each: attach this workbook to 3.1.4 to 3.1.7 and
it is hashed with SHA-256 as it arrives (the <a href="/cmmc-artifact-hashing">artifact hash list</a>). A requirement you
have not met yet goes on the POA&amp;M, and the SSP and the SPRS score update with it. MFA on the privileged accounts is
3.5.3, in the free <a href="${AUTH_PATH}">identification and authentication template</a>; who may sign in at all is
3.1.1 and 3.1.2, in the free <a href="${ACCESS_LIST_PATH}">user access list</a>.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not legal advice or a certification. 32 CFR part 170, the DFARS clauses in your
contract and NIST SP 800-171 govern. Not affiliated with DoD or NIST.</p>
${sourcesList(["nist-800-171r2", "nist-800-171a", "cfr-170-21", "dod-methodology"])}
${cta}`,
  };
}
