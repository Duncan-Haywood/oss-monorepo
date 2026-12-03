// Free CMMC identification and authentication template (.xlsx), built with the site (nothing committed):
// the records a small shop keeps for the Level 2 half of the Identification and Authentication family of
// NIST SP 800-171 Rev. 2, requirements 3.5.3 to 3.5.11 (IA.L2-3.5.3 to IA.L2-3.5.11): multifactor
// authentication, replay resistance, identifier reuse and inactivity, and the password rules. 3.5.1 and
// 3.5.2 (identify and authenticate users and devices) are Level 1 too and live in the user access list
// (access-list.mjs); this file links there instead of repeating them.
//
// Three sheets the shop fills in:
// - "Settings": the values SP 800-171A asks to be defined or specified (identifier reuse period,
//   inactivity period, password complexity and change of characters, generations remembered), with
//   defaults that are ours, said so on the sheet and the page. The other two sheets read them.
// - "Accounts": one row per account on a system in scope, privileged or not, local or network sign-in,
//   MFA on each, whether the network sign-in resists replay, and the last sign-in, with a worked-out
//   Check (privileged without MFA, network sign-in without MFA, an account idle past the Settings period).
// - "Systems": one row per system that signs people in (or the system whose sign-in it uses), with the
//   password and identifier settings it enforces, checked against Settings.
// A Summary counts the gaps, and the Read me maps each of the 19 SP 800-171A objectives for 3.5.3-3.5.11
// (from apps/cmmc's official-text.json, so the wording cannot drift) to the place that shows it.
//
// The checks are our reading of what a self-assessment looks for, not a rule: SP 800-171 sets no
// columns and leaves every period, length and count to the organization.
//
// There is no app import for this file (the workspace keeps it as evidence on 3.5.3-3.5.11, hashed on
// arrival); test/authentication.test.mjs recalculates it in LibreOffice.
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { ACCESS_LIST_PATH } from "./access-list.mjs";
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { FIPS_PATH } from "./fips.mjs";
import { MFA_PATH } from "./mfa.mjs";
import { POAM_PATH, poamVerdict } from "./poam-rules.mjs";
import { SHORT_NAME } from "./site.mjs";
import { PARTIAL, REQUIREMENTS } from "./sprs.mjs";

export const AUTH_PATH = "/cmmc-identification-authentication-template";
export const AUTH_FILE = "cmmc-identification-authentication-template.xlsx";
export const SETTINGS_SHEET = "Settings";
export const ACCOUNTS_SHEET = "Accounts";
export const SYSTEMS_SHEET = "Systems";
export const ACCOUNT_ROWS = 400;
export const SYSTEM_ROWS = 100;
export const FIRST = 2;
export const LAST_ACCOUNT = FIRST + ACCOUNT_ROWS - 1;
export const LAST_SYSTEM = FIRST + SYSTEM_ROWS - 1;
export const NIST_IDS = [
  "3.5.3",
  "3.5.4",
  "3.5.5",
  "3.5.6",
  "3.5.7",
  "3.5.8",
  "3.5.9",
  "3.5.10",
  "3.5.11",
];

export const YES_NO = ["Yes", "No"];
export const ACCOUNT_STATUSES = ["Active", "Disabled"];
export const MFA_METHODS = [
  "Authenticator app code",
  "Authenticator app push",
  "Hardware key or smart card",
  "Text or call code",
  "Email code",
  "Other",
  "None",
];
export const TEMP_PASSWORDS = ["Yes", "No", "No temporary passwords"];
export const KNOWN = ["Yes", "No", "Don't know"];
export const INACTIVE = ["Automatically", "By review", "No"];

/**
 * The Settings sheet, row by row from row 2: SP 800-171A's "defined" and "specified" values. Every
 * default is ours (`ours: true` is printed in the About column), set for a small shop to change.
 */
export const SETTINGS = [
  {
    key: "reuseMonths",
    label: "Identifier reuse period (months)",
    value: 24,
    nistId: "3.5.5",
    about:
      "How long a user name or other identifier stays retired before it may be given to someone else. 24 months is our default, not a rule.",
  },
  {
    key: "inactiveDays",
    label: "Inactivity before an account is disabled (days)",
    value: 90,
    nistId: "3.5.6",
    about:
      "An account not signed in to for this many days is disabled. The Accounts sheet flags an active account idle longer. 90 days is our default, not a rule.",
  },
  {
    key: "minLength",
    label: "Minimum password length",
    value: 12,
    nistId: "3.5.7",
    about:
      "The shortest password a system may accept. The Systems sheet flags a system set lower. 12 characters is our default, not a rule.",
  },
  {
    key: "complexity",
    label: "Password complexity rule",
    value:
      "At least the minimum length, using letters and numbers or symbols; not the user name, the company name or a word on its own",
    nistId: "3.5.7",
    about:
      "What a new password must contain, in your words. The wording is our default, not a rule.",
  },
  {
    key: "change",
    label: "Change of characters in a new password",
    value: "A new password may not be an old one with only a number or one character changed",
    nistId: "3.5.7",
    about:
      "How different a new password must be from the old one, in your words. The wording is our default, not a rule.",
  },
  {
    key: "generations",
    label: "Password generations remembered",
    value: 24,
    nistId: "3.5.8",
    about:
      "How many earlier passwords a user may not reuse. The Systems sheet flags a system that remembers fewer. 24 is our default, not a rule.",
  },
  {
    key: "methods",
    label: "MFA methods allowed",
    value: "Authenticator app (code or push) or hardware key",
    nistId: "3.5.3",
    about: "The second factors you accept, in your words. The wording is our default, not a rule.",
  },
  {
    key: "approvedBy",
    label: "Approved by",
    value: "",
    about: "The person who set these values.",
  },
  {
    key: "approvedOn",
    label: "Approved on",
    value: "",
    date: true,
    about: "The date they were set or last reviewed.",
  },
];
const setRow = (key) => FIRST + SETTINGS.findIndex((s) => s.key === key);
/** Absolute reference to a Settings value, for formulas on the other sheets. */
export const setting = (key) => `'${SETTINGS_SHEET}'!$B$${setRow(key)}`;

const letter = (i) => String.fromCharCode(65 + i);

/** Accounts columns. `check`: worked out. */
export const ACCOUNT_COLUMNS = [
  {
    key: "system",
    header: "System",
    width: 22,
    about:
      "Where the account signs in: Microsoft 365 or Google Workspace, the Windows domain or a PC, the file server or NAS, the firewall, the CAD/CAM licence portal, a machine controller that holds CUI. Use the names on the Systems sheet.",
  },
  { key: "account", header: "Account", width: 20, about: "The user name or sign-in address." },
  {
    key: "person",
    header: "Person",
    width: 18,
    about: "Who uses it, or the process or service it runs for.",
  },
  {
    key: "privileged",
    header: "Privileged",
    width: 10,
    list: YES_NO,
    about:
      "Yes for an account that can change the system's settings, security or other users: administrator, domain admin, global admin, root, the firewall's admin login (3.5.3 asks for privileged accounts to be identified).",
  },
  {
    key: "local",
    header: "Local sign-in",
    width: 10,
    list: YES_NO,
    about: "Yes when someone signs in to this account at the machine itself, not over a network.",
  },
  {
    key: "network",
    header: "Network sign-in",
    width: 10,
    list: YES_NO,
    about:
      "Yes when someone signs in to this account over a network: a cloud service, remote desktop, VPN, a web admin page, a file share.",
  },
  {
    key: "mfaLocal",
    header: "MFA on local sign-in",
    width: 11,
    list: YES_NO,
    about:
      "Privileged accounts with a local sign-in only: Yes when signing in at the machine needs a second factor too (3.5.3).",
  },
  {
    key: "mfaNetwork",
    header: "MFA on network sign-in",
    width: 11,
    list: YES_NO,
    about:
      "Accounts with a network sign-in, privileged or not: Yes when the sign-in needs a second factor (3.5.3).",
  },
  {
    key: "method",
    header: "MFA method",
    width: 18,
    list: MFA_METHODS,
    about: "The second factor used. Compare it with the MFA methods allowed on the Settings sheet.",
  },
  {
    key: "replay",
    header: "Replay-resistant",
    width: 11,
    list: YES_NO,
    about:
      "Accounts with a network sign-in: Yes when a recorded sign-in cannot simply be played back to get in, for example because each sign-in uses a one-time code or a challenge answered by a key (3.5.4). Check the system's documentation; say why in Notes.",
  },
  {
    key: "status",
    header: "Status",
    width: 10,
    list: ACCOUNT_STATUSES,
    about: "Active, or Disabled (left, no longer needed, or idle past the Settings period).",
  },
  {
    key: "lastSignIn",
    header: "Last sign-in",
    width: 12,
    date: true,
    about:
      "Active accounts: the last sign-in date from the system's own report. The Check flags one older than the inactivity period on the Settings sheet (3.5.6).",
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first gap on the row, In order, or Disabled.",
  },
  { key: "notes", header: "Notes", width: 28, wrap: true, about: "Anything else." },
];

/** Systems columns. */
export const SYSTEM_COLUMNS = [
  {
    key: "system",
    header: "System",
    width: 22,
    about: "A system people sign in to, named as on the Accounts sheet.",
  },
  {
    key: "via",
    header: "Sign-in through",
    width: 20,
    about:
      "Blank when the system keeps its own passwords. When it signs people in through another system (single sign-on through Microsoft 365, or domain accounts on a PC), name that system: its row then holds the password settings and this row's other columns stay blank.",
  },
  {
    key: "minLength",
    header: "Minimum length",
    width: 10,
    about: "The shortest password the system accepts, from its password policy.",
  },
  {
    key: "complexity",
    header: "Complexity enforced",
    width: 11,
    list: YES_NO,
    about:
      "Yes when the system refuses a new password that breaks the complexity rule on Settings (3.5.7).",
  },
  {
    key: "change",
    header: "Change of characters enforced",
    width: 12,
    list: YES_NO,
    about:
      "Yes when the system refuses a new password that differs too little from the old one, as Settings defines (3.5.7).",
  },
  {
    key: "generations",
    header: "Generations remembered",
    width: 11,
    about: "How many earlier passwords the system refuses to take back (3.5.8).",
  },
  {
    key: "temporary",
    header: "Temporary password changed at first sign-in",
    width: 14,
    list: TEMP_PASSWORDS,
    about:
      "Yes when a temporary password (a new account, a reset) must be changed to a permanent one at the first sign-in (3.5.9). No temporary passwords when the system never issues them.",
  },
  {
    key: "stored",
    header: "Stored protected",
    width: 11,
    list: KNOWN,
    about:
      "Yes when the system keeps passwords only hashed or encrypted, never readable (3.5.10). Don't know until the vendor or IT provider confirms it.",
  },
  {
    key: "transit",
    header: "Sent encrypted",
    width: 11,
    list: KNOWN,
    about:
      "Yes when passwords travel only over an encrypted connection: HTTPS, an encrypted remote desktop or VPN, never plain HTTP, Telnet or FTP (3.5.10).",
  },
  {
    key: "obscured",
    header: "Hidden as typed",
    width: 10,
    list: YES_NO,
    about: "Yes when the sign-in screen shows dots or nothing instead of the password (3.5.11).",
  },
  {
    key: "noReuse",
    header: "Identifiers not reused",
    width: 11,
    list: YES_NO,
    about:
      "Yes when a retired user name is not given to anyone else within the reuse period on Settings, whether the system prevents it or your account process does (3.5.5).",
  },
  {
    key: "inactive",
    header: "Idle accounts disabled",
    width: 13,
    list: INACTIVE,
    about:
      "Automatically when the system disables accounts idle past the Settings period; By review when someone checks the last sign-in dates and disables them by hand; No otherwise (3.5.6).",
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first gap on the row, In order, or the system it signs in through.",
  },
  { key: "notes", header: "Notes", width: 28, wrap: true, about: "Anything else." },
];

const colMap = (cols) => Object.fromEntries(cols.map((c, i) => [c.key, letter(i)]));
export const ACOL = colMap(ACCOUNT_COLUMNS);
export const SCOL = colMap(SYSTEM_COLUMNS);

export const ACCOUNT_TEXT = {
  noPrivileged: "Say whether it is privileged",
  noStatus: "Choose a status",
  disabled: "Disabled",
  noSignIn: "Say how it signs in",
  noMfaLocal: "Say whether local sign-in uses MFA",
  privLocal: "Privileged local sign-in without MFA",
  noMfaNetwork: "Say whether network sign-in uses MFA",
  privNetwork: "Privileged network sign-in without MFA",
  network: "Network sign-in without MFA",
  noReplay: "Say whether the sign-in resists replay",
  replay: "Network sign-in not replay-resistant",
  noLast: "Enter the last sign-in",
  idle: "Idle past the inactivity period: disable it",
  inOrder: "In order",
};
export const SYSTEM_TEXT = {
  viaMissing: "Sign-in system not on this sheet",
  via: "Signs in through another system",
  noLength: "Enter the minimum length",
  short: "Minimum length below Settings",
  noComplexity: "Say whether complexity is enforced",
  complexity: "Complexity not enforced",
  noChange: "Say whether change of characters is enforced",
  change: "Change of characters not enforced",
  noGenerations: "Enter the generations remembered",
  generations: "Remembers fewer passwords than Settings",
  noTemporary: "Say how temporary passwords work",
  temporary: "Temporary passwords not changed at first sign-in",
  noStored: "Say how passwords are stored",
  stored: "Passwords stored readable",
  storedUnknown: "Find out how passwords are stored",
  noTransit: "Say how passwords are sent",
  transit: "Passwords sent unencrypted",
  transitUnknown: "Find out how passwords are sent",
  noObscured: "Say whether passwords are hidden as typed",
  obscured: "Passwords shown as typed",
  noReuse: "Say whether identifiers are reused",
  reuse: "Identifiers may be reused",
  noInactive: "Say how idle accounts are disabled",
  inactive: "Idle accounts never disabled",
  inOrder: "In order",
};

function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

const chain = (pairs, last) =>
  pairs.reduceRight((acc, [cond, text]) => `IF(${cond},${text},${acc})`, last);
const q = (t) => `"${t}"`;

export function accountFormula(r) {
  const c = (k) => `${ACOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const T = ACCOUNT_TEXT;
  const priv = `${c("privileged")}="Yes"`;
  const local = `${c("local")}="Yes"`;
  const net = `${c("network")}="Yes"`;
  const body = chain(
    [
      [blank("privileged"), q(T.noPrivileged)],
      [blank("status"), q(T.noStatus)],
      [`${c("status")}="Disabled"`, q(T.disabled)],
      [`AND(NOT(${local}),NOT(${net}))`, q(T.noSignIn)],
      [`AND(${priv},${local},${blank("mfaLocal")})`, q(T.noMfaLocal)],
      [`AND(${priv},${local},${c("mfaLocal")}="No")`, q(T.privLocal)],
      [`AND(${net},${blank("mfaNetwork")})`, q(T.noMfaNetwork)],
      [`AND(${net},${c("mfaNetwork")}="No")`, `IF(${priv},${q(T.privNetwork)},${q(T.network)})`],
      [`AND(${net},${blank("replay")})`, q(T.noReplay)],
      [`AND(${net},${c("replay")}="No")`, q(T.replay)],
      [`NOT(ISNUMBER(${c("lastSignIn")}))`, q(T.noLast)],
      [`TODAY()-${c("lastSignIn")}>${setting("inactiveDays")}`, q(T.idle)],
    ],
    q(T.inOrder),
  );
  return `IF(AND(${blank("system")},${blank("account")}),"",${body})`;
}

export function systemFormula(r) {
  const c = (k) => `${SCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const T = SYSTEM_TEXT;
  const names = `$${SCOL.system}$${FIRST}:$${SCOL.system}$${LAST_SYSTEM}`;
  const yesNo = (k, none, no) => [
    [blank(k), q(none)],
    [`${c(k)}="No"`, q(no)],
  ];
  const body = chain(
    [
      [
        `NOT(${blank("via")})`,
        `IF(COUNTIF(${names},${c("via")})=0,${q(T.viaMissing)},${q(T.via)})`,
      ],
      [`NOT(ISNUMBER(${c("minLength")}))`, q(T.noLength)],
      [`${c("minLength")}<${setting("minLength")}`, q(T.short)],
      ...yesNo("complexity", T.noComplexity, T.complexity),
      ...yesNo("change", T.noChange, T.change),
      [`NOT(ISNUMBER(${c("generations")}))`, q(T.noGenerations)],
      [`${c("generations")}<${setting("generations")}`, q(T.generations)],
      ...yesNo("temporary", T.noTemporary, T.temporary),
      ...yesNo("stored", T.noStored, T.stored),
      [`${c("stored")}="Don't know"`, q(T.storedUnknown)],
      ...yesNo("transit", T.noTransit, T.transit),
      [`${c("transit")}="Don't know"`, q(T.transitUnknown)],
      ...yesNo("obscured", T.noObscured, T.obscured),
      ...yesNo("noReuse", T.noReuse, T.reuse),
      ...yesNo("inactive", T.noInactive, T.inactive),
    ],
    q(T.inOrder),
  );
  return `IF(${blank("system")},"",${body})`;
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
    `<pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/>`,
    {
      autoFilter: `A1:${letter(columns.length - 1)}${last}`,
      validation: `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`,
    },
  );
}

/** The Settings sheet. `values` (tests): overrides keyed by SETTINGS key. */
function settingsSheet(values = {}) {
  const rows = [
    row(1, [
      cell("A1", "Setting", S.head),
      cell("B1", "Value", S.head),
      cell("C1", "About", S.head),
    ]),
    ...SETTINGS.map((s, i) => {
      const r = FIRST + i;
      const v = Object.hasOwn(values, s.key) ? values[s.key] : s.value;
      const style = s.date ? S.inputDate : typeof v === "number" ? S.input : S.inputWrap;
      return row(r, [
        cell(`A${r}`, s.label, S.bold),
        cell(`B${r}`, v, style),
        cell(`C${r}`, `${s.about}${s.nistId ? ` (${s.nistId})` : ""}`, S.wrap),
      ]);
    }),
  ];
  return sheetXml(
    rows,
    `<col min="1" max="1" width="44" customWidth="1"/><col min="2" max="2" width="50" customWidth="1"/><col min="3" max="3" width="90" customWidth="1"/>`,
    "",
    {},
  );
}

// ---- Summary ----

const ar = (k) => `'${ACCOUNTS_SHEET}'!$${ACOL[k]}$${FIRST}:$${ACOL[k]}$${LAST_ACCOUNT}`;
const sr = (k) => `'${SYSTEMS_SHEET}'!$${SCOL[k]}$${FIRST}:$${SCOL[k]}$${LAST_SYSTEM}`;

/** Summary lines: [label, value or formula, style]. Row numbers are fixed (SUMMARY). */
export function summaryLines() {
  const a = (t) => `COUNTIF(${ar("check")},"${t}")`;
  const s = (t) => `COUNTIF(${sr("check")},"${t}")`;
  const T = ACCOUNT_TEXT;
  const U = SYSTEM_TEXT;
  const plus = (...xs) => xs.join("+");
  return [
    ["Identification and authentication: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Accounts listed", { f: `COUNTIF(${ar("check")},"?*")` }, S.int],
    [
      "Active privileged accounts",
      { f: `COUNTIFS(${ar("privileged")},"Yes",${ar("status")},"Active")` },
      S.int,
    ],
    ["Privileged accounts without MFA", { f: plus(a(T.privLocal), a(T.privNetwork)) }, S.int],
    ["Other accounts with a network sign-in without MFA", { f: a(T.network) }, S.int],
    ["Network sign-ins not replay-resistant", { f: a(T.replay) }, S.int],
    ["Accounts idle past the inactivity period", { f: a(T.idle) }, S.int],
    ["Systems listed", { f: `COUNTIF(${sr("check")},"?*")` }, S.int],
    [
      "Systems whose password rules fall short of Settings",
      {
        f: plus(
          s(U.short),
          s(U.complexity),
          s(U.change),
          s(U.generations),
          s(U.temporary),
          s(U.obscured),
        ),
      },
      S.int,
    ],
    [
      "Systems storing or sending passwords unprotected, or not known",
      {
        f: plus(s(U.stored), s(U.storedUnknown), s(U.transit), s(U.transitUnknown)),
      },
      S.int,
    ],
    [
      "Systems that may reuse identifiers or never disable idle accounts",
      { f: plus(s(U.reuse), s(U.inactive)) },
      S.int,
    ],
    [
      "Rows with an answer missing",
      {
        f: `COUNTIF(${ar("check")},"Say*")+COUNTIF(${ar("check")},"Enter*")+COUNTIF(${ar("check")},"Choose*")+COUNTIF(${sr("check")},"Say*")+COUNTIF(${sr("check")},"Enter*")+${s(U.viaMissing)}`,
      },
      S.int,
    ],
    [
      "What an assessor would ask about first",
      {
        f: `IF(B3+B9=0,"Both sheets are empty: list every account and every system people sign in to",IF(B5>0,"Privileged accounts without multifactor authentication",IF(B6>0,"Network sign-ins without multifactor authentication",IF(B11>0,"Passwords stored or sent without protection, or not known",IF(B3=0,"No accounts listed: list every account on the systems in scope",IF(B9=0,"No systems listed: add each system's password settings",IF(B7>0,"Network sign-ins that do not resist replay",IF(B10>0,"Password rules weaker than your settings",IF(B12>0,"Identifiers that may be reused or idle accounts never disabled",IF(B8>0,"Accounts idle past the inactivity period",IF(B13>0,"Rows with an answer missing",IF(OR(TRIM('${SETTINGS_SHEET}'!B${setRow("approvedBy")})="",NOT(ISNUMBER('${SETTINGS_SHEET}'!B${setRow("approvedOn")}))),"Settings not approved: name who set them and when","Nothing open today"))))))))))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      `Evidence for NIST SP 800-171 ${NIST_IDS.join(", ")} (IA.L2-3.5.3 to IA.L2-3.5.11 at CMMC Level 2). The checks are our reading of what a self-assessment looks for; SP 800-171 sets no columns and leaves every period, length and count to you. General information, not legal advice or a certification. Not affiliated with DoD or NIST.`,
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  today: "B2",
  accounts: "B3",
  privileged: "B4",
  privNoMfa: "B5",
  netNoMfa: "B6",
  replay: "B7",
  idle: "B8",
  systems: "B9",
  weak: "B10",
  unprotected: "B11",
  reuse: "B12",
  missing: "B13",
  verdict: "B14",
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

/** The SP 800-171A objectives for 3.5.3-3.5.11, from apps/cmmc's extracted official text. */
export function objectives() {
  return NIST_IDS.flatMap((id) => {
    const req = official.level2.find((x) => x.nistId === id);
    if (!req) throw new Error(`official-text.json has no ${id}`);
    return req.objectives.map((o) => ({ nistId: id, text: o }));
  });
}

/** Which sheet shows each objective, in objectives() order. */
export const WHERE = [
  `${ACCOUNTS_SHEET}: the Privileged column.`,
  `${ACCOUNTS_SHEET}: MFA on local sign-in for privileged accounts with a local sign-in.`,
  `${ACCOUNTS_SHEET}: MFA on network sign-in for privileged accounts.`,
  `${ACCOUNTS_SHEET}: MFA on network sign-in for every other account with a network sign-in.`,
  `${ACCOUNTS_SHEET}: Replay-resistant for every network sign-in, with the MFA method.`,
  `${SETTINGS_SHEET}: Identifier reuse period.`,
  `${SYSTEMS_SHEET}: Identifiers not reused.`,
  `${SETTINGS_SHEET}: Inactivity before an account is disabled.`,
  `${SYSTEMS_SHEET}: Idle accounts disabled; ${ACCOUNTS_SHEET}: Last sign-in, checked against the period.`,
  `${SETTINGS_SHEET}: Minimum password length and Password complexity rule.`,
  `${SETTINGS_SHEET}: Change of characters in a new password.`,
  `${SYSTEMS_SHEET}: Minimum length (checked against Settings) and Complexity enforced.`,
  `${SYSTEMS_SHEET}: Change of characters enforced.`,
  `${SETTINGS_SHEET}: Password generations remembered.`,
  `${SYSTEMS_SHEET}: Generations remembered, checked against Settings.`,
  `${SYSTEMS_SHEET}: Temporary password changed at first sign-in.`,
  `${SYSTEMS_SHEET}: Stored protected.`,
  `${SYSTEMS_SHEET}: Sent encrypted.`,
  `${SYSTEMS_SHEET}: Hidden as typed.`,
];

export const READ_ME = [
  "Identification and authentication: how to use it",
  `Evidence for the Level 2 requirements of the Identification and Authentication family of NIST SP 800-171 Rev. 2, ${NIST_IDS.join(", ")} (IA.L2-3.5.3 to IA.L2-3.5.11 at CMMC Level 2). 3.5.1 and 3.5.2 (identify and authenticate users and devices) are Level 1 requirements too: keep them in the free user access list (https://marisstella.app/cmmc${ACCESS_LIST_PATH}). Shaded cells are yours; the Check columns are worked out as you type.`,
  `${SETTINGS_SHEET}: start here. SP 800-171A asks you to define the identifier reuse period, the inactivity period, the password complexity and change of characters, and to specify how many password generations are remembered. Every value filled in is our default, not a rule: change it to what your systems enforce and your policy says, and name who approved it.`,
  `${ACCOUNTS_SHEET}: one row per account on a system in scope, your own staff, the IT provider's admin accounts, service accounts and the built-in administrator. The Check names the first gap: a privileged account without MFA on a local or network sign-in, any network sign-in without MFA, a network sign-in that does not resist replay, an active account idle longer than the inactivity period.`,
  `${SYSTEMS_SHEET}: one row per system that signs people in. A system that signs in through another (single sign-on) names it and leaves its password columns blank. The Check compares minimum length and generations remembered with ${SETTINGS_SHEET} and flags complexity or change of characters not enforced, temporary passwords not changed at first sign-in, passwords stored or sent unprotected (or not known), passwords shown as typed, identifiers that may be reused and idle accounts never disabled.`,
  `Stored protected and Sent encrypted (3.5.10) are about how the system handles passwords; where the protection is encryption, 3.13.11 also asks for FIPS-validated cryptography (https://marisstella.app/cmmc${FIPS_PATH}).`,
  `Moving to ${SHORT_NAME}: attach this file as evidence on 3.5.3 to 3.5.11 (the Level 2 plan keeps evidence on each requirement). Every file is hashed with SHA-256 as it arrives.`,
  "General information, not legal advice or a certification. Not affiliated with DoD or NIST. Free template from https://marisstella.app/cmmc/cmmc-identification-authentication-template",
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
    [ACCOUNTS_SHEET, ACCOUNT_COLUMNS],
    [SYSTEMS_SHEET, SYSTEM_COLUMNS],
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

export const SHEETS = [SETTINGS_SHEET, ACCOUNTS_SHEET, SYSTEMS_SHEET, "Summary", "Read me"];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="1" hidden="1">${xml(`'${ACCOUNTS_SHEET}'!$A$1:$${letter(ACCOUNT_COLUMNS.length - 1)}$${LAST_ACCOUNT}`)}</definedName><definedName name="_xlnm._FilterDatabase" localSheetId="2" hidden="1">${xml(`'${SYSTEMS_SHEET}'!$A$1:$${letter(SYSTEM_COLUMNS.length - 1)}$${LAST_SYSTEM}`)}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `accounts`, `systems` (tests): rows keyed by column keys (dates as Excel day
 * numbers); `settings`: Settings values keyed by SETTINGS key. `cached` (default true) writes an empty
 * cached result in every formula cell; tests pass false so LibreOffice calculates every cell. The
 * published template has no accounts or systems and the default Settings.
 */
export function buildAuthWorkbook({
  accounts = [],
  systems = [],
  settings = {},
  cached = true,
} = {}) {
  if (accounts.length > ACCOUNT_ROWS) throw new Error(`at most ${ACCOUNT_ROWS} accounts`);
  if (systems.length > SYSTEM_ROWS) throw new Error(`at most ${SYSTEM_ROWS} systems`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", settingsSheet(settings)],
    [
      "xl/worksheets/sheet2.xml",
      recordSheet(ACCOUNT_COLUMNS, ACCOUNT_ROWS, accounts, accountFormula, cached),
    ],
    [
      "xl/worksheets/sheet3.xml",
      recordSheet(SYSTEM_COLUMNS, SYSTEM_ROWS, systems, systemFormula, cached),
    ],
    ["xl/worksheets/sheet4.xml", summarySheet()],
    ["xl/worksheets/sheet5.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/** The nine requirements with their score weight and POA&M verdict, from sprs.mjs/poam-rules.mjs. */
export function iaRequirements() {
  return NIST_IDS.map((id) => {
    const r = REQUIREMENTS.find((x) => x.nistId === id);
    if (!r) throw new Error(`sprs.mjs has no ${id}`);
    const o = official.level2.find((x) => x.nistId === id);
    return {
      ...r,
      kind: o?.kind,
      poam: poamVerdict(r),
      partial: Object.hasOwn(PARTIAL, id) ? PARTIAL[id] : null,
      path: `/${r.code.toLowerCase().replaceAll(".", "-")}`,
    };
  });
}

/**
 * @param {{ cite: (id: string, text?: string) => string, statusBox: () => string,
 *   sourcesList: (ids: string[]) => string, cta: string }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function authPage({ cite, statusBox, sourcesList, cta }) {
  const obj = objectives();
  const reqs = iaRequirements();
  const total = reqs.reduce((s, r) => s + r.weight, 0);
  const onPoam = reqs.filter((r) => r.poam.status === "yes").map((r) => r.nistId);
  const mustMeet = reqs.filter((r) => r.poam.status !== "yes").map((r) => r.nistId);
  const verdict = { yes: "Yes", no: "No", never: "Never", partial: "In part" };
  const text = (id) => official.level2.find((x) => x.nistId === id).text;
  const link = (id) => {
    const r = reqs.find((x) => x.nistId === id);
    return `<a href="${r?.path}">${id}</a>`;
  };
  const mfa = reqs.find((r) => r.nistId === "3.5.3");
  const faq = [
    {
      q: "Does CMMC require MFA for every user?",
      a: `At Level 2, requirement 3.5.3 reads: "${xml(text("3.5.3"))}" So every account that signs in over a network needs a second factor, and privileged (administrator) accounts need one at the machine too. A shop clerk's account that only signs in at a PC in the office is the one case 3.5.3 leaves out. Level 1 (FAR 52.204-21) asks only that users are identified and authenticated, which the free <a href="${ACCESS_LIST_PATH}">user access list</a> covers.`,
    },
    {
      q: "What if only some users have MFA?",
      a: `3.5.3 is worth ${mfa.weight} points in the SPRS score. The DoD Assessment Methodology gives partial credit, ${PARTIAL["3.5.3"] ? `3 points instead of ${mfa.weight}, for this case: ${xml(PARTIAL["3.5.3"])}` : "in some cases"}. The free <a href="/sprs-score-calculator">SPRS score calculator</a> applies it.`,
    },
    {
      q: "What counts as a privileged account?",
      a: "Our reading: any account that can change a system's settings, its security or other users' accounts. In a small shop that is usually the Microsoft 365 or Google Workspace admins, the domain or local Administrator on each PC, the NAS and firewall admin logins, and the IT provider's own admin accounts. List them all with Privileged set to Yes, including the ones nobody signs in to day to day.",
    },
    {
      q: "Which settings do I have to choose?",
      a: "SP 800-171A asks you to define the period before an identifier may be reused (3.5.5), the period of inactivity before an identifier is disabled (3.5.6), the password complexity and change of characters (3.5.7), and to specify how many password generations may not be reused (3.5.8). SP 800-171 sets none of the numbers. The Settings sheet fills in our defaults (24 months, 90 days, 12 characters, 24 generations) for you to change; then the other sheets check your systems against them.",
    },
    {
      q: "How do I show passwords are stored and sent protected?",
      a: `3.5.10 asks that only cryptographically protected passwords are stored and sent. For a cloud service or a product, the vendor's documentation or your IT provider usually answers it; record Don't know until someone confirms, and the sheet keeps asking. Watch for old admin pages on plain HTTP, Telnet or FTP on network gear and machines. Where the protection is encryption, the <a href="${FIPS_PATH}">FIPS-validated encryption page</a> covers what 3.13.11 adds.`,
    },
    {
      q: "Can these go on a POA&M?",
      a: `The nine are worth ${total} points together in the SPRS score: ${reqs.map((r) => `${r.nistId} is ${r.weight}`).join(", ")}. Under 32 CFR 170.21 only 1-point requirements (and a few named exceptions) may sit open on a Level 2 POA&amp;M, so ${onPoam.join(", ")} can, and ${mustMeet.join(" and ")} must be met before the assessment. The <a href="${POAM_PATH}">POA&amp;M rules page</a> lists all 110.`,
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, AND, TODAY, COUNTIF, COUNTIFS), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: AUTH_PATH,
    kind: "faq",
    title: `Free CMMC MFA and password policy template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free CMMC identification and authentication template for NIST 800-171 3.5.3-3.5.11: MFA per account, password rules per system, idle accounts.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free CMMC MFA and password policy template</h1>
<p class="lead">An account list, a system list and a page of settings for a small defense shop, in Excel: the records
for the Level 2 Identification and Authentication requirements of ${cite("nist-800-171r2", "NIST SP 800-171")},
${NIST_IDS.map(link).join(", ")} (IA.L2-3.5.3 to IA.L2-3.5.11). Which accounts have MFA, which systems enforce your
password rules, which accounts sat idle too long. No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${AUTH_FILE}" download>Download the identification and authentication template (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
${statusBox()}
<h2>What is in it</h2>
<ul>
  <li><strong>Settings:</strong> the values SP 800-171A asks you to define: identifier reuse period, inactivity
  period, minimum length and complexity, change of characters, password generations remembered, and the MFA methods
  you accept. Filled in with our defaults for you to change, with who approved them.</li>
  <li><strong>Accounts:</strong> ${ACCOUNT_ROWS} rows, one per account: system, user, privileged or not, local or
  network sign-in, MFA on each, the MFA method, whether the network sign-in resists replay, status and last sign-in.
  A <em>Check</em> column names the first gap: a privileged account without MFA, a network sign-in without MFA, an
  active account idle past your inactivity period.</li>
  <li><strong>Systems:</strong> ${SYSTEM_ROWS} rows, one per system that signs people in, or the system it signs in
  through: minimum length and generations remembered checked against Settings, complexity and change of characters
  enforced, temporary passwords changed at first sign-in, passwords stored and sent protected, hidden as typed,
  identifiers not reused, idle accounts disabled.</li>
  <li><strong>Summary:</strong> privileged accounts and network sign-ins without MFA, idle accounts, systems short of
  your settings, and the first thing an assessor would ask about.</li>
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
${reqs.map((r) => `<tr><td><a href="${r.path}">${r.code}</a></td><td>${r.kind}</td><td>${r.weight}${r.partial ? " (3 on partial credit)" : ""}</td><td>${verdict[r.poam.status]}: ${xml(r.poam.why)}</td></tr>`).join("\n")}
</tbody>
</table>
<p>Points from the DoD Assessment Methodology as the free <a href="/sprs-score-calculator">SPRS score calculator</a> uses
them; the POA&amp;M column follows ${cite("cfr-170-21", "32 CFR 170.21")}.</p>
<h2>What a small shop usually gets wrong</h2>
<p>Not sure which accounts need MFA? <a href="${MFA_PATH}">CMMC MFA requirements</a> reads local, network and privileged access in NIST's words and sorts nine shop sign-ins.</p>
<p>Our reading, not a rule:</p>
<ul>
  <li><strong>MFA on email but not on the admin accounts.</strong> The global admin, the firewall login and the IT
  provider's own accounts are privileged, and 3.5.3 asks for MFA on them first.</li>
  <li><strong>The local Administrator on every PC.</strong> A privileged account signed in to at the machine needs MFA
  there too, or it should be disabled and admin work done through an account that has it.</li>
  <li><strong>Accounts of people who left.</strong> The last sign-in report finds them; 3.5.6 asks that idle
  identifiers are disabled after the period you set.</li>
  <li><strong>Settings nobody wrote down.</strong> A password policy that exists only in the system's console leaves
  the "defined" objectives of 3.5.5 to 3.5.8 with nothing to show.</li>
  <li><strong>Old network gear and machines.</strong> A switch or controller with a web page on plain HTTP or a Telnet
  login sends the password readable (3.5.10).</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} tracks the 110 Level 2 requirements with the evidence on each: attach this workbook to 3.5.3 to 3.5.11 and
it is hashed with SHA-256 as it arrives (the <a href="/cmmc-artifact-hashing">artifact hash list</a>). A requirement you
have not met yet goes on the POA&amp;M, and the SSP and the SPRS score update with it.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not legal advice or a certification. 32 CFR part 170, the DFARS clauses in your
contract and NIST SP 800-171 govern. Not affiliated with DoD or NIST.</p>
${sourcesList(["nist-800-171r2", "nist-800-171a", "cfr-170-21", "dod-methodology"])}
${cta}`,
  };
}
