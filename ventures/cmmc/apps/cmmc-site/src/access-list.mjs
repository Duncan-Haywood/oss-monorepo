// Free CMMC user access list template (.xlsx), built with the site (nothing committed): the record a
// small shop keeps for the four CMMC Level 1 requirements about who and what may reach its computers:
// AC.L1-b.1.i and AC.L1-b.1.ii (FAR 52.204-21(b)(1)(i) and (ii): access limited to authorized users,
// processes and devices, and to the transactions and functions they are permitted), and IA.L1-b.1.v and
// IA.L1-b.1.vi ((b)(1)(v) and (vi): users, processes and devices identified, and authenticated before
// access). At Level 2 these are NIST SP 800-171 3.1.1, 3.1.2, 3.5.1 and 3.5.2.
//
// Three record sheets:
// - "Accounts": one row per login on a system (a person's, a shared one, or a service account a
//   process runs as), with a worked-out Check naming the first thing an assessor would ask about
//   (still active but no longer needed, no role, a role the Roles sheet does not define, no sign-in
//   check, a shared login nobody is named on, a review due).
// - "Devices": every computer, phone, server and machine allowed to connect, how it is verified and
//   a worked-out Check.
// - "Roles": the types of transactions and functions each role may perform (3.1.2's "defined"). The
//   Accounts sheet's Role column picks from this sheet, and its Check flags a role not defined here.
// A Summary counts what is open, and the Read me maps each of the fourteen SP 800-171A assessment
// objectives (taken from level1Requirements(), which reads apps/cmmc's official-text.json and reads
// FCI for CUI, so the wording cannot drift) to the sheet that shows it.
//
// The checks are our reading of what a self-assessment looks for, not a rule: neither FAR 52.204-21 nor
// SP 800-171 sets the columns or how often to review access. The yearly review is the template's
// default (REVIEW_MONTHS), stated as ours on the page.
//
// There is no app import for this file (the workspace keeps it as evidence on the four requirements,
// hashed on arrival); test/access-list.test.mjs recalculates it in LibreOffice.
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { level1Requirements } from "./level1-requirements.mjs";
import { SHORT_NAME } from "./site.mjs";

export const ACCESS_LIST_PATH = "/cmmc-user-access-list-template";
export const ACCESS_LIST_FILE = "cmmc-user-access-list-template.xlsx";
export const ACCOUNT_SHEET = "Accounts";
export const DEVICE_SHEET = "Devices";
export const ROLE_SHEET = "Roles";
export const ACCOUNT_ROWS = 400;
export const DEVICE_ROWS = 200;
export const ROLE_ROWS = 20;
export const FIRST = 2;
export const LAST_ACCOUNT = FIRST + ACCOUNT_ROWS - 1;
export const LAST_DEVICE = FIRST + DEVICE_ROWS - 1;
export const LAST_ROLE = FIRST + ROLE_ROWS - 1;
/** The template's default for reviewing each account and device: once a year (ours, not a rule). */
export const REVIEW_MONTHS = 12;
/** The Level 1 requirements this file is evidence for. */
export const REQUIREMENTS = ["AC.L1-b.1.i", "AC.L1-b.1.ii", "IA.L1-b.1.v", "IA.L1-b.1.vi"];
/** The same four at Level 2 (NIST SP 800-171), whose requirement pages link this template. */
export const NIST_IDS = ["3.1.1", "3.1.2", "3.5.1", "3.5.2"];

export const YES_NO = ["Yes", "No"];
export const ACCOUNT_KINDS = ["Employee", "Contractor", "Shared login", "Service or process"];
export const SIGN_INS = ["Password", "Password and MFA", "Key or certificate", "None"];
export const DEVICE_TYPES = [
  "Laptop",
  "Desktop",
  "Phone or tablet",
  "Server",
  "Network device",
  "Shop-floor PC or machine",
  "Printer or scanner",
  "Other",
];
export const OWNERS = ["Company", "Personal", "Customer or vendor"];
export const VERIFIED_BY = [
  "Domain or device management",
  "Network password or key",
  "Certificate",
  "Not checked",
];
/** Role names the Roles sheet starts with; the shop renames, deletes or adds to them. */
export const STARTER_ROLES = ["Standard user", "Administrator", "Read only", "Service account"];

const letter = (i) => String.fromCharCode(65 + i);

/** Accounts columns. `check`: worked out. `roles`: a list read from the Roles sheet. */
export const ACCOUNT_COLUMNS = [
  {
    key: "who",
    header: "Person or process",
    width: 22,
    about:
      "The person who uses the login, or for a service account the program that runs as it (the backup software, the scanner's scan-to-folder, the ERP's sync).",
  },
  {
    key: "system",
    header: "System",
    width: 20,
    about:
      "Where the login works: the office PC's Windows sign-in, Microsoft 365, the file server, the ERP, the CAM workstation, the Wi-Fi.",
  },
  {
    key: "username",
    header: "Username",
    width: 18,
    about: "The account name or email address. Never the password.",
  },
  {
    key: "kind",
    header: "Kind",
    width: 14,
    list: ACCOUNT_KINDS,
    about:
      "Employee, Contractor (an outside IT provider counts), Shared login (one login several people use), or Service or process.",
  },
  {
    key: "role",
    header: "Role",
    width: 16,
    roles: true,
    about:
      "What the account may do, picked from the Roles sheet, where each role's allowed and refused functions are written down.",
  },
  {
    key: "approvedBy",
    header: "Approved by",
    width: 16,
    about: "Who agreed the account should exist: the owner, the office manager, the IT provider.",
  },
  {
    key: "granted",
    header: "Granted on",
    width: 12,
    date: true,
    about: "The date the account was created or the access given.",
  },
  {
    key: "signIn",
    header: "Sign-in check",
    width: 15,
    list: SIGN_INS,
    about:
      "How the system checks it is really this user or process: a password, a password and MFA, a key or certificate, or None.",
  },
  {
    key: "needed",
    header: "Still needed",
    width: 10,
    list: YES_NO,
    about: "No as soon as the person leaves, changes job, or the program is retired.",
  },
  {
    key: "disabled",
    header: "Disabled on",
    width: 12,
    date: true,
    about: "The date the account was switched off or deleted. Keep the row: it shows the removal.",
  },
  {
    key: "reviewed",
    header: "Last reviewed",
    width: 12,
    date: true,
    about: `The last date someone confirmed the account is still needed and its role is right. The sheet asks again after ${REVIEW_MONTHS} months (our default; set your own in your policy).`,
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first gap on the row, Disabled, or In order.",
  },
  {
    key: "notes",
    header: "Notes",
    width: 28,
    wrap: true,
    about: "Anything else. For a shared login, the people who use it.",
  },
];

/** Devices columns. */
export const DEVICE_COLUMNS = [
  {
    key: "device",
    header: "Device",
    width: 20,
    about:
      "A name you can find it by: the front office PC, Mill 3 controller PC, the owner's phone.",
  },
  { key: "type", header: "Type", width: 16, list: DEVICE_TYPES, about: "What kind of device." },
  {
    key: "tag",
    header: "Serial or asset tag",
    width: 16,
    about: "The serial number, the computer name or your own asset tag.",
  },
  {
    key: "user",
    header: "Used by",
    width: 18,
    about: "The person who uses it, or the shared use (the inspection room, the shop floor).",
  },
  {
    key: "owner",
    header: "Owned by",
    width: 14,
    list: OWNERS,
    about: "Company, Personal (a phone that reads company email), or a customer's or vendor's.",
  },
  {
    key: "verifiedBy",
    header: "How it is verified",
    width: 18,
    list: VERIFIED_BY,
    about:
      "How your systems know it is this device before it connects: joined to the domain or a device management service, the network's password or key, a certificate, or Not checked.",
  },
  {
    key: "approvedBy",
    header: "Approved by",
    width: 16,
    about: "Who agreed the device may connect.",
  },
  {
    key: "inUse",
    header: "Still in use",
    width: 10,
    list: YES_NO,
    about: "No once it is retired, sold, lost or returned.",
  },
  {
    key: "removed",
    header: "Access removed on",
    width: 12,
    date: true,
    about: "The date it was taken off the network, the domain or the device management service.",
  },
  {
    key: "reviewed",
    header: "Last reviewed",
    width: 12,
    date: true,
    about: `The last date someone confirmed it is still in use and allowed. The sheet asks again after ${REVIEW_MONTHS} months.`,
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first gap on the row, Removed, or In order.",
  },
  {
    key: "notes",
    header: "Notes",
    width: 28,
    wrap: true,
    about:
      "Anything else. For a personal device, the rule it follows (screen lock, company email app only).",
  },
];

/** Roles columns. */
export const ROLE_COLUMNS = [
  {
    key: "role",
    header: "Role",
    width: 18,
    about: "The name the Accounts sheet picks. Rename the starter roles or add your own.",
  },
  {
    key: "may",
    header: "What it may do",
    width: 40,
    wrap: true,
    about:
      "The transactions and functions the role is allowed: read and edit job files, print travelers, approve purchase orders.",
  },
  {
    key: "mayNot",
    header: "What it may not do",
    width: 40,
    wrap: true,
    about:
      "What it is kept from: install software, change other accounts, open the payroll folder.",
  },
  {
    key: "systems",
    header: "Systems",
    width: 24,
    wrap: true,
    about: "Where the role applies.",
  },
  {
    key: "check",
    header: "Check",
    width: 26,
    check: true,
    about: "Worked out: Defined once the allowed functions are written down.",
  },
];

const colMap = (cols) => Object.fromEntries(cols.map((c, i) => [c.key, letter(i)]));
export const ACOL = colMap(ACCOUNT_COLUMNS);
export const DCOL = colMap(DEVICE_COLUMNS);
export const RCOL = colMap(ROLE_COLUMNS);
const ROLE_RANGE = `${ROLE_SHEET}!$${RCOL.role}$${FIRST}:$${RCOL.role}$${LAST_ROLE}`;

export const ACCOUNT_TEXT = {
  noWho: "Name the person or process",
  noSystem: "Name the system",
  disabled: "Disabled",
  notNeeded: "No longer needed: disable it",
  noKind: "Choose a kind",
  noRole: "Choose a role",
  roleUndefined: "Role not on the Roles sheet",
  noSignIn: "Say how it signs in",
  none: "No sign-in check: set a password",
  sharedUnnamed: "Shared login: name its users in Notes",
  noApproval: "Say who approved it",
  never: "Never reviewed",
  due: "Review due",
  inOrder: "In order",
};
export const DEVICE_TEXT = {
  noType: "Choose a type",
  removed: "Removed",
  notInUse: "Not in use: remove its access",
  noUser: "Name who uses it",
  noVerify: "Say how it is verified",
  notChecked: "Not verified before it connects",
  noApproval: "Say who approved it",
  personal: "Personal device: note its rule in Notes",
  never: "Never reviewed",
  due: "Review due",
  inOrder: "In order",
};
export const ROLE_TEXT = { undescribed: "Say what this role may do", defined: "Defined" };

function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

const chain = (pairs, last) =>
  pairs.reduceRight((acc, [cond, text]) => `IF(${cond},"${text}",${acc})`, `"${last}"`);

const reviewPairs = (c, text) => [
  [`NOT(ISNUMBER(${c("reviewed")}))`, text.never],
  [`EDATE(${c("reviewed")},${REVIEW_MONTHS})<=TODAY()`, text.due],
];

export function accountFormula(r) {
  const c = (k) => `${ACOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const body = chain(
    [
      [blank("who"), ACCOUNT_TEXT.noWho],
      [blank("system"), ACCOUNT_TEXT.noSystem],
      [`ISNUMBER(${c("disabled")})`, ACCOUNT_TEXT.disabled],
      [`${c("needed")}="No"`, ACCOUNT_TEXT.notNeeded],
      [blank("kind"), ACCOUNT_TEXT.noKind],
      [blank("role"), ACCOUNT_TEXT.noRole],
      [`COUNTIF(${ROLE_RANGE},${c("role")})=0`, ACCOUNT_TEXT.roleUndefined],
      [blank("signIn"), ACCOUNT_TEXT.noSignIn],
      [`${c("signIn")}="${SIGN_INS[3]}"`, ACCOUNT_TEXT.none],
      [`AND(${c("kind")}="${ACCOUNT_KINDS[2]}",${blank("notes")})`, ACCOUNT_TEXT.sharedUnnamed],
      [blank("approvedBy"), ACCOUNT_TEXT.noApproval],
      ...reviewPairs(c, ACCOUNT_TEXT),
    ],
    ACCOUNT_TEXT.inOrder,
  );
  return `IF(AND(${blank("who")},${blank("system")},${blank("username")}),"",${body})`;
}

export function deviceFormula(r) {
  const c = (k) => `${DCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const body = chain(
    [
      [blank("type"), DEVICE_TEXT.noType],
      [`ISNUMBER(${c("removed")})`, DEVICE_TEXT.removed],
      [`${c("inUse")}="No"`, DEVICE_TEXT.notInUse],
      [blank("user"), DEVICE_TEXT.noUser],
      [blank("verifiedBy"), DEVICE_TEXT.noVerify],
      [`${c("verifiedBy")}="${VERIFIED_BY[3]}"`, DEVICE_TEXT.notChecked],
      [blank("approvedBy"), DEVICE_TEXT.noApproval],
      [`AND(${c("owner")}="${OWNERS[1]}",${blank("notes")})`, DEVICE_TEXT.personal],
      ...reviewPairs(c, DEVICE_TEXT),
    ],
    DEVICE_TEXT.inOrder,
  );
  return `IF(AND(${blank("device")},${blank("tag")}),"",${body})`;
}

export function roleFormula(r) {
  const c = (k) => `${RCOL[k]}${r}`;
  return `IF(TRIM(${c("role")})="","",IF(TRIM(${c("may")})="","${ROLE_TEXT.undescribed}","${ROLE_TEXT.defined}"))`;
}

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
}
function roleValidation(sqref) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="0" sqref="${sqref}"><formula1>${xml(ROLE_RANGE)}</formula1></dataValidation>`;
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
    ...columns.flatMap((c, i) => (c.roles ? [roleValidation(span(i))] : [])),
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
    `<pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/>`,
    {
      autoFilter: `A1:${letter(columns.length - 1)}${last}`,
      validation: v.length
        ? `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`
        : "",
    },
  );
}

// ---- Summary ----

const ar = (k) => `'${ACCOUNT_SHEET}'!$${ACOL[k]}$${FIRST}:$${ACOL[k]}$${LAST_ACCOUNT}`;
const dr = (k) => `'${DEVICE_SHEET}'!$${DCOL[k]}$${FIRST}:$${DCOL[k]}$${LAST_DEVICE}`;
const rr = (k) => `'${ROLE_SHEET}'!$${RCOL[k]}$${FIRST}:$${RCOL[k]}$${LAST_ROLE}`;

/** Summary lines: [label, value or formula, style]. Row numbers are fixed (SUMMARY). */
export function summaryLines() {
  const a = (t) => `COUNTIF(${ar("check")},"${t}")`;
  const d = (t) => `COUNTIF(${dr("check")},"${t}")`;
  return [
    ["User access list: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Accounts on the list", { f: `COUNTIF(${ar("check")},"?*")` }, S.int],
    ["Active (not disabled)", { f: `B3-${a(ACCOUNT_TEXT.disabled)}` }, S.int],
    ["In order", { f: a(ACCOUNT_TEXT.inOrder) }, S.int],
    ["Active but no longer needed", { f: a(ACCOUNT_TEXT.notNeeded) }, S.int],
    [
      "No role, or a role the Roles sheet does not define",
      { f: `${a(ACCOUNT_TEXT.noRole)}+${a(ACCOUNT_TEXT.roleUndefined)}` },
      S.int,
    ],
    [
      "No sign-in check, or none stated",
      { f: `${a(ACCOUNT_TEXT.none)}+${a(ACCOUNT_TEXT.noSignIn)}` },
      S.int,
    ],
    ["Shared logins with no users named", { f: a(ACCOUNT_TEXT.sharedUnnamed) }, S.int],
    [
      "Accounts due for a review or never reviewed",
      { f: `${a(ACCOUNT_TEXT.due)}+${a(ACCOUNT_TEXT.never)}` },
      S.int,
    ],
    ["Devices on the list", { f: `COUNTIF(${dr("check")},"?*")` }, S.int],
    ["Devices not verified before they connect", { f: d(DEVICE_TEXT.notChecked) }, S.int],
    ["Devices no longer in use but still connected", { f: d(DEVICE_TEXT.notInUse) }, S.int],
    [
      "Devices due for a review or never reviewed",
      { f: `${d(DEVICE_TEXT.due)}+${d(DEVICE_TEXT.never)}` },
      S.int,
    ],
    ["Roles defined", { f: `COUNTIF(${rr("check")},"${ROLE_TEXT.defined}")` }, S.int],
    [
      "What an assessor would ask about first",
      {
        f: `IF(B3+B11=0,"Both lists are empty: list every login and every device that connects",IF(B6>0,"Accounts still active for people or programs that no longer need them",IF(B8>0,"Accounts with no sign-in check",IF(B12>0,"Devices that connect without being verified",IF(B13>0,"Devices no longer in use that can still connect",IF(B7>0,"Accounts with no defined role",IF(B9>0,"Shared logins with nobody named",IF(B11=0,"No devices listed: add every computer, phone and machine that connects",IF(B10+B14>0,"Accounts or devices due for a review","Nothing open today")))))))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      `Evidence for CMMC Level 1 requirements ${REQUIREMENTS.join(", ")} (FAR 52.204-21(b)(1)(i), (ii), (v) and (vi)) and NIST SP 800-171 3.1.1, 3.1.2, 3.5.1 and 3.5.2 at Level 2. The checks are our reading of what a self-assessment looks for; FAR 52.204-21 and SP 800-171 set no columns or review interval. General information, not legal advice or a certification. Not affiliated with DoD or NIST.`,
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  today: "B2",
  accounts: "B3",
  active: "B4",
  inOrder: "B5",
  notNeeded: "B6",
  noRole: "B7",
  noSignIn: "B8",
  shared: "B9",
  accountDue: "B10",
  devices: "B11",
  notChecked: "B12",
  notInUse: "B13",
  deviceDue: "B14",
  roles: "B15",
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
    `<col min="1" max="1" width="52" customWidth="1"/><col min="2" max="2" width="80" customWidth="1"/>`,
    "",
    {},
  );
}

// ---- Read me ----

/** The four Level 1 requirements, with their FAR text and FCI-read objectives. */
export function requirements() {
  const all = level1Requirements();
  return REQUIREMENTS.map((id) => {
    const r = all.find((x) => x.id === id);
    if (!r) throw new Error(`level1Requirements() has no ${id}`);
    return r;
  });
}

/** Every SP 800-171A objective of the four, in order: { reqId, id: "3.1.1[a]", text }. */
export function objectives() {
  return requirements().flatMap((r) => r.objectives.map((o) => ({ reqId: r.id, ...o })));
}

/** Which sheet shows each objective, in objectives() order. */
export const WHERE = [
  // 3.1.1
  "Accounts: every Employee and Contractor login, by person and system.",
  "Accounts: every Service or process login, named by the program that runs as it.",
  "Devices: every computer, phone, server and machine allowed to connect.",
  "Accounts: Still needed, Disabled on and the yearly review keep the list to people who are authorized now.",
  "Accounts: service accounts approved, and disabled when the program is retired.",
  "Devices: How it is verified, Still in use and Access removed on.",
  // 3.1.2
  "Roles: what each role may and may not do, on which systems.",
  "Accounts: each login's Role, picked from the Roles sheet (the Check flags one it does not define).",
  // 3.5.1
  "Accounts: each user by name and username (a shared login lists its users in Notes).",
  "Accounts: each process by the program and its username.",
  "Devices: each device by name and serial or asset tag.",
  // 3.5.2
  "Accounts: the Sign-in check of each user's login (None is flagged).",
  "Accounts: the Sign-in check of each service account (a password, key or certificate).",
  "Devices: How it is verified (Not checked is flagged).",
];

export const READ_ME = [
  "User access list: how to use it",
  `Evidence for four CMMC Level 1 requirements about who and what may reach the computers that hold contract information: ${REQUIREMENTS.join(", ")} (FAR 52.204-21(b)(1)(i), (ii), (v) and (vi)), which are NIST SP 800-171 3.1.1, 3.1.2, 3.5.1 and 3.5.2 at Level 2. Shaded cells are yours; the Check columns are worked out as you type.`,
  "Accounts: one row per login on each system, including the outside IT provider's, the shared shop-floor login and every service account a program runs as. Record the username, never the password. The Check column names the first gap: an account still active for someone who no longer needs it, no role or a role the Roles sheet does not define, no sign-in check, a shared login with nobody named, no approval, or a review due.",
  "Devices: every laptop, desktop, phone, server, network device and shop-floor PC allowed to connect, with how your systems verify it before it connects. Its Check flags a device not verified, one no longer in use that still connects, and a review due.",
  "Roles: write down what each role may and may not do. That is the 'defined' part of 3.1.2; the Accounts sheet then shows each login limited to one of them.",
  `How often to review the lists is yours to set in your access control policy: FAR 52.204-21 and SP 800-171 name no interval. The sheet asks after ${REVIEW_MONTHS} months (our default, not a rule), and at once when someone leaves.`,
  "Level 1 does not require multi-factor authentication: a password is a sign-in check. MFA is NIST SP 800-171 3.5.3, a Level 2 requirement.",
  `Moving to ${SHORT_NAME}: attach this file as evidence on the four requirements (the free Level 1 plan includes evidence storage). Every file is hashed with SHA-256 as it arrives.`,
  "General information, not legal advice or a certification. Not affiliated with DoD or NIST. Free template from https://marisstella.app/cmmc/cmmc-user-access-list-template",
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
        "What an assessment checks (NIST SP 800-171A objectives, read for FCI) and where this file shows it",
        S.bold,
      ),
    ]),
  );
  objectives().forEach((o, i) => {
    at += 1;
    rows.push(row(at, [cell(`A${at}`, `${o.reqId}, ${o.id}: ${o.text} ${WHERE[i]}`, S.wrap)]));
  });
  for (const [name, columns] of [
    [ACCOUNT_SHEET, ACCOUNT_COLUMNS],
    [DEVICE_SHEET, DEVICE_COLUMNS],
    [ROLE_SHEET, ROLE_COLUMNS],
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

export const SHEETS = [ACCOUNT_SHEET, DEVICE_SHEET, ROLE_SHEET, "Summary", "Read me"];
const filterName = (i, sheet, cols, last) =>
  `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${xml(`'${sheet}'!$A$1:$${letter(cols.length - 1)}$${last}`)}</definedName>`;
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames>${filterName(0, ACCOUNT_SHEET, ACCOUNT_COLUMNS, LAST_ACCOUNT)}${filterName(1, DEVICE_SHEET, DEVICE_COLUMNS, LAST_DEVICE)}${filterName(2, ROLE_SHEET, ROLE_COLUMNS, LAST_ROLE)}</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `accounts`, `devices` and `roles` (tests): rows keyed by column keys (dates as
 * Excel day numbers); `roles` replaces the starter roles. `cached` (default true) writes an empty cached
 * result in every formula cell; tests pass false so LibreOffice calculates every cell. The published
 * template is blank apart from the starter role names.
 */
export function buildAccessListWorkbook({
  accounts = [],
  devices = [],
  roles = STARTER_ROLES.map((role) => ({ role })),
  cached = true,
} = {}) {
  if (accounts.length > ACCOUNT_ROWS) throw new Error(`at most ${ACCOUNT_ROWS} accounts`);
  if (devices.length > DEVICE_ROWS) throw new Error(`at most ${DEVICE_ROWS} devices`);
  if (roles.length > ROLE_ROWS) throw new Error(`at most ${ROLE_ROWS} roles`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    [
      "xl/worksheets/sheet1.xml",
      recordSheet(ACCOUNT_COLUMNS, ACCOUNT_ROWS, accounts, accountFormula, cached),
    ],
    [
      "xl/worksheets/sheet2.xml",
      recordSheet(DEVICE_COLUMNS, DEVICE_ROWS, devices, deviceFormula, cached),
    ],
    ["xl/worksheets/sheet3.xml", recordSheet(ROLE_COLUMNS, ROLE_ROWS, roles, roleFormula, cached)],
    ["xl/worksheets/sheet4.xml", summarySheet()],
    ["xl/worksheets/sheet5.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/** "AC.L1-b.1.i" -> "/ac-l1-b-1-i" */
const reqPath = (id) => `/${id.toLowerCase().replaceAll(".", "-")}`;

/**
 * @param {{ cite: (id: string, text?: string) => string, statusBox: () => string,
 *   sourcesList: (ids: string[]) => string, cta: string }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function accessListPage({ cite, statusBox, sourcesList, cta }) {
  const reqs = requirements();
  const obj = objectives();
  const faq = [
    {
      q: "Does CMMC Level 1 require a list of authorized users?",
      a: `It asks for what a list shows. ${reqs[0].id} (FAR 52.204-21(b)(1)(i)) limits access to authorized users, processes acting on their behalf and devices, and its assessment objectives start with those users, processes and devices being identified. ${reqs[2].id} ((b)(1)(v)) asks you to identify them too. The rule names no form; a spreadsheet of accounts and devices, an export from Microsoft 365 or your domain, or both, is the usual evidence.`,
    },
    {
      q: "Does CMMC Level 1 require multi-factor authentication?",
      a: `No. ${reqs[3].id} ((b)(1)(vi)) asks that users, processes and devices are authenticated or verified before they get access, and a password does that. Multi-factor authentication is NIST SP 800-171 3.5.3, a Level 2 requirement. It is still worth turning on, especially for email and remote access.`,
    },
    {
      q: "Are shared logins allowed at Level 1?",
      a: "FAR 52.204-21 does not ban them. Our reading: a shared shop-floor login makes it hard to show users are identified, so name who uses it, and expect an assessor to ask. At Level 2, SP 800-171 3.3.2 asks that actions can be traced to individual users, which a shared login cannot do without help.",
    },
    {
      q: "What is a process acting on behalf of a user?",
      a: "A program that signs in by itself: the backup software, the scanner's scan-to-folder account, an ERP or accounting sync, a script that copies CAM files to the machines. Each runs as an account, and that account belongs on the list with the program named.",
    },
    {
      q: "What counts as 'transactions and functions'?",
      a: `${reqs[1].id} ((b)(1)(ii)) limits each user to the transactions and functions they are permitted. In a small shop that is usually two or three roles: standard users who cannot install software or change other accounts, administrators who can, and maybe read-only access to job files. The Roles sheet is where you write them down.`,
    },
    {
      q: "How often should I review user access?",
      a: `FAR 52.204-21 and SP 800-171 set no interval. The sheet asks after ${REVIEW_MONTHS} months (our default, not a rule), and every account should be disabled the day its person leaves. Choose your own interval in your access control policy and keep to it.`,
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, TODAY, EDATE, COUNTIF) and drop-down lists, so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: ACCESS_LIST_PATH,
    kind: "faq",
    title: `Free CMMC user access list template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free CMMC Level 1 user access list in Excel: accounts, service accounts, devices and roles for AC.L1-b.1.i/ii and IA.L1-b.1.v/vi, with a check on each row.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free CMMC user access list template</h1>
<p class="lead">A list of every login, service account and device that can reach your computers, and the roles that limit
what each may do, in Excel: the record four CMMC Level 1 requirements ask for. They are
${reqs.map((r) => `<a href="${reqPath(r.id)}">${r.id}</a>`).join(", ")}
(${cite("far-52-204-21", "FAR 52.204-21(b)(1)(i), (ii), (v) and (vi)")}), the same as NIST SP 800-171
<a href="/ac-l2-3-1-1">3.1.1</a>, <a href="/ac-l2-3-1-2">3.1.2</a>, <a href="/ia-l2-3-5-1">3.5.1</a> and
<a href="/ia-l2-3-5-2">3.5.2</a> at Level 2. No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${ACCESS_LIST_FILE}" download>Download the user access list (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
${statusBox()}
<h2>The four requirements</h2>
<table>
<thead><tr><th>Requirement</th><th>FAR 52.204-21</th><th>Says</th></tr></thead>
<tbody>
${reqs.map((r) => `<tr><td><a href="${reqPath(r.id)}">${r.id}</a></td><td>${r.farRef}</td><td>${xml(r.text)}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>What is in it</h2>
<ul>
  <li><strong>Accounts:</strong> ${ACCOUNT_ROWS} rows, one per login on each system: the person or program, the system, the
  username (never the password), the kind (employee, contractor, shared login, service account), the role, who approved it,
  how it signs in, whether it is still needed, when it was disabled and when it was last reviewed. A <em>Check</em> column
  names the first gap or says In order.</li>
  <li><strong>Devices:</strong> ${DEVICE_ROWS} rows for every laptop, desktop, phone, server, network device and shop-floor PC
  allowed to connect: who uses it, who owns it, how it is verified before it connects, and whether it is still in use. Its
  <em>Check</em> flags devices nobody verifies, devices retired but still connected and reviews due.</li>
  <li><strong>Roles:</strong> what each role may and may not do. The Accounts sheet's Role column picks from it, and flags
  a role it does not define.</li>
  <li><strong>Summary:</strong> active accounts, accounts no longer needed, logins with no sign-in check, unverified
  devices, reviews due, and the first thing an assessor would ask about.</li>
  <li><strong>Read me:</strong> each assessment objective and where the file shows it, then every column.</li>
</ul>
<h2>What a self-assessment checks</h2>
<p>The ${obj.length} assessment objectives for these requirements in ${cite("nist-800-171a", "NIST SP 800-171A")} (read
for FCI at Level 1), and where this file answers each:</p>
<table>
<thead><tr><th>Objective</th><th>Says</th><th>Where it shows</th></tr></thead>
<tbody>
${obj.map((o, i) => `<tr><td>${o.id}</td><td>${xml(o.text.charAt(0).toUpperCase() + o.text.slice(1))}</td><td>${xml(WHERE[i])}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>What a small shop usually gets wrong</h2>
<p>Our reading, not a rule:</p>
<ul>
  <li><strong>Accounts of people who left.</strong> The former programmer's Microsoft 365 login, still licensed and still
  able to read job files. Disable it the day they go and keep the row.</li>
  <li><strong>Forgotten service accounts.</strong> The scanner's scan-to-folder login with a password nobody remembers
  setting, the old backup software's account. They are users too.</li>
  <li><strong>Everyone an administrator.</strong> A role list with one entry says nothing about limiting functions.</li>
  <li><strong>The outside IT provider.</strong> Their remote access account is an account on your system and belongs on the
  list, approved and reviewed like the rest.</li>
  <li><strong>Machines on the shop network.</strong> The controller PCs and the CMM computer connect too; list them on the
  Devices sheet even if nobody signs in to them.</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} tracks the 15 Level 1 requirements free, with the evidence attached to each: attach this workbook to the four
requirements above and it is hashed with SHA-256 as it arrives (the <a href="/cmmc-artifact-hashing">artifact hash list</a>),
beside the SSP and the pass or fail result. Handling CUI? The free <a href="/cmmc-asset-inventory-template">asset inventory
template</a> keeps the Level 2 scoping list.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not legal advice or a certification. FAR 52.204-21, 32 CFR part 170 and your contract
govern. Not affiliated with DoD or NIST.</p>
${sourcesList(["far-52-204-21", "nist-800-171a", "nist-800-171r2"])}
${cta}`,
  };
}
