// Free CMMC remote access and wireless template (.xlsx), built with the site (nothing committed): the
// record a small shop keeps for the remote access and wireless requirements of NIST SP 800-171 Rev. 2
// (AC.L2-3.1.12 to AC.L2-3.1.17 at CMMC Level 2) and the split tunneling requirement SC.L2-3.13.7.
// Level 1 has none of them.
//
// Two record sheets:
// - "Remote access": one row per way into the systems from outside (the office VPN, a remote desktop
//   gateway, the IT provider's remote support tool, the machine builder's support line, webmail and
//   cloud sign-in), including the ones the shop blocks: its type, whether it is permitted, who may use
//   it, the access control point it passes, the encryption and whether its module is FIPS-validated,
//   MFA, how sessions are controlled and monitored, split tunneling, and admin work allowed over it
//   and who authorized it, with a worked-out Check.
// - "Wireless": one row per Wi-Fi network: where its access points are, who uses it, whether it reaches
//   the CUI systems, who authorized it and when, its authentication and encryption, the last change of
//   a shared password, with a Check.
// A Summary counts what is open, and the Read me maps each of the 17 SP 800-171A objectives for the
// seven requirements (taken from apps/cmmc's official-text.json, so the wording cannot drift) to the
// sheet that shows it.
//
// The checks are our reading of what a self-assessment looks for, not a rule: SP 800-171 sets no
// columns or review interval. The yearly review is the template's default (REVIEW_MONTHS), stated as
// ours. Remote maintenance sessions are logged one by one in the maintenance log (3.7.5,
// maintenance-log.mjs); this file lists the ways in, not each session.
//
// No app import beyond the official text (the workspace keeps the file as evidence on the AC
// requirements, hashed on arrival); test/remote-access.test.mjs recalculates it in LibreOffice.
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { AUTH_PATH } from "./authentication.mjs";
import { BOUNDARY_PATH } from "./boundary-register.mjs";
import { CNC_PATH } from "./cnc-machines.mjs";
import { FIPS_PATH } from "./fips.mjs";
import { MAINTENANCE_PATH } from "./maintenance-log.mjs";
import { MFA_PATH } from "./mfa.mjs";
import { poamVerdict } from "./poam-rules.mjs";
import { SHORT_NAME } from "./site.mjs";
import { REQUIREMENTS } from "./sprs.mjs";

export const REMOTE_PATH = "/cmmc-remote-access-wireless-template";
export const REMOTE_FILE = "cmmc-remote-access-wireless-template.xlsx";
export const REMOTE_SHEET = "Remote access";
export const WIFI_SHEET = "Wireless";
export const REMOTE_ROWS = 60;
export const WIFI_ROWS = 40;
export const FIRST = 2;
export const LAST_REMOTE = FIRST + REMOTE_ROWS - 1;
export const LAST_WIFI = FIRST + WIFI_ROWS - 1;
/** The template's default for reviewing each row: once a year (ours, not a rule). */
export const REVIEW_MONTHS = 12;
/** The requirements this file is evidence for. */
export const NIST_IDS = ["3.1.12", "3.1.13", "3.1.14", "3.1.15", "3.1.16", "3.1.17", "3.13.7"];

export const YES_NO = ["Yes", "No"];
export const YES_NO_NA = ["Yes", "No", "Not applicable"];
export const FIPS_ANSWERS = ["Yes", "No", "Not sure"];
export const TYPES = [
  "VPN",
  "Remote desktop or gateway",
  "Remote support tool",
  "Web or cloud sign-in",
  "Vendor modem or direct line",
  "Other",
];
export const USERS = ["Staff", "Guests", "Machines or devices", "Other"];
export const AUTHS = [
  "WPA3-Enterprise (802.1X)",
  "WPA2-Enterprise (802.1X)",
  "WPA3-Personal (shared password)",
  "WPA2-Personal (shared password)",
  "Open or captive portal",
  "Not known",
];
export const ENCS = ["WPA3 (AES)", "WPA2 (AES-CCMP)", "WPA or TKIP", "WEP", "None", "Not known"];
/** Authentication a network that reaches the CUI systems should not have. */
export const NO_AUTH = ["Open or captive portal", "Not known"];
/** Encryption a network that reaches the CUI systems should not have. */
export const WEAK_ENC = ["WPA or TKIP", "WEP", "None", "Not known"];

const letter = (i) => String.fromCharCode(65 + i);

/** Remote access columns. `check`: worked out. */
export const REMOTE_COLUMNS = [
  {
    key: "method",
    header: "Way in",
    width: 22,
    about:
      "Each way someone or something reaches the systems from outside, by the name people use: Office VPN, Remote desktop gateway, IT provider's remote support tool, Machine builder support line, Microsoft 365 sign-in. List the ones you block too.",
  },
  {
    key: "type",
    header: "Type",
    width: 18,
    list: TYPES,
    about: `${TYPES.join(", ")}. The second assessment objective of 3.1.12 is that the types of permitted remote access are identified.`,
  },
  {
    key: "permitted",
    header: "Permitted",
    width: 11,
    list: YES_NO,
    about:
      "Yes when it is allowed. No when it is blocked: say in Notes how (a firewall rule, the tool uninstalled, the modem unplugged). A blocked row needs nothing else.",
  },
  {
    key: "users",
    header: "Who may use it",
    width: 20,
    wrap: true,
    about:
      "The people or group allowed to use it: Owner and office manager, Engineering, the IT provider's technicians, the machine builder's service desk.",
  },
  {
    key: "route",
    header: "Access control point",
    width: 22,
    wrap: true,
    about:
      "3.1.14: the managed point every session passes, such as the firewall, the VPN appliance, the remote desktop gateway or the cloud provider's conditional access. A way in that goes around it (a remote support tool installed straight on a PC, a modem on a machine) has no control point until you route it through one.",
  },
  {
    key: "crypto",
    header: "Encryption",
    width: 20,
    wrap: true,
    about:
      "3.1.13: how the session is encrypted: the VPN's protocol and cipher, TLS for a gateway or web sign-in, the remote support tool's own encryption. Name the product and version so the module can be looked up.",
  },
  {
    key: "fips",
    header: "FIPS-validated",
    width: 11,
    list: FIPS_ANSWERS,
    about:
      "Whether the encryption runs in a FIPS-validated cryptographic module (SC.L2-3.13.11 asks for FIPS-validated cryptography where it protects CUI). Put the certificate number in Notes. Not sure: look the product up on NIST's validated modules list.",
  },
  {
    key: "mfa",
    header: "MFA (3.5.3)",
    width: 10,
    list: YES_NO,
    about:
      "Whether signing in through it takes a second factor. IA.L2-3.5.3 asks for multifactor authentication for network access to every account, and remote access is network access.",
  },
  {
    key: "control",
    header: "How sessions are controlled",
    width: 24,
    wrap: true,
    about:
      "3.1.12: what limits a session: off until someone turns it on for one job, allowed hours, an idle time-out, which systems it can reach once connected.",
  },
  {
    key: "monitor",
    header: "How sessions are monitored",
    width: 24,
    wrap: true,
    about:
      "3.1.12: where sessions are recorded and who looks at them: the VPN's connection log reviewed with the other audit logs, the remote support tool's session report, someone watching the screen during a vendor session.",
  },
  {
    key: "split",
    header: "Split tunneling blocked (3.13.7)",
    width: 13,
    list: YES_NO_NA,
    about:
      "3.13.7: Yes when a device connected through it cannot reach the internet or another network at the same time by another route (the VPN sends all traffic through the tunnel). Not applicable for a way in that is not a network tunnel, such as webmail or a remote support tool's screen session.",
  },
  {
    key: "privileged",
    header: "Admin work allowed",
    width: 11,
    list: YES_NO,
    about:
      "3.1.15: Yes when administrator commands may be run through it (changing accounts, firewall rules or settings) or security information read through it (logs, the firewall's settings, the account list).",
  },
  {
    key: "privAuth",
    header: "Admin work authorized (what, by whom, when)",
    width: 28,
    wrap: true,
    about:
      "3.1.15: which admin commands and which security information are allowed remotely, who authorized it and when: IT provider may manage accounts and the firewall; the owner signed off 2026-03-01.",
  },
  {
    key: "reviewed",
    header: "Last reviewed",
    width: 12,
    date: true,
    about: `The last date someone confirmed the row is still true. The sheet asks again after ${REVIEW_MONTHS} months (our default; set your own).`,
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first gap on the row, Not permitted, or In order.",
  },
  { key: "notes", header: "Notes", width: 26, wrap: true, about: "Anything else." },
];

/** Wireless columns. */
export const WIFI_COLUMNS = [
  {
    key: "network",
    header: "Network name",
    width: 20,
    about: "The Wi-Fi network's name (SSID): Office, Shop-Guest, Machines.",
  },
  {
    key: "where",
    header: "Access points",
    width: 22,
    wrap: true,
    about:
      "3.1.16: where its access points are and what they are: Office ceiling AP, Shop floor AP by the CMM, the router's built-in Wi-Fi.",
  },
  { key: "users", header: "Used by", width: 14, list: USERS, about: `${USERS.join(", ")}.` },
  {
    key: "cui",
    header: "Reaches CUI systems",
    width: 12,
    list: YES_NO,
    about:
      "Yes when a device on it can reach the computers, servers or shares that hold CUI. A guest network kept apart from them says No.",
  },
  {
    key: "authorizer",
    header: "Who authorized it",
    width: 16,
    about: "Who approved the network before it was turned on.",
  },
  {
    key: "authorized",
    header: "Authorized on",
    width: 12,
    date: true,
    about:
      "3.1.16 asks for wireless access to be authorized before connections are allowed: the date of that approval.",
  },
  {
    key: "auth",
    header: "Authentication",
    width: 22,
    list: AUTHS,
    about: `3.1.17: ${AUTHS.join(", ")}.`,
  },
  {
    key: "enc",
    header: "Encryption",
    width: 16,
    list: ENCS,
    about: `3.1.17: ${ENCS.join(", ")}.`,
  },
  {
    key: "keyChanged",
    header: "Shared password last changed",
    width: 13,
    date: true,
    about:
      "For a network with a shared password: the date it was last changed. Change it when someone who knew it leaves.",
  },
  {
    key: "reviewed",
    header: "Last reviewed",
    width: 12,
    date: true,
    about: `The last date someone confirmed the row is still true. The sheet asks again after ${REVIEW_MONTHS} months (our default).`,
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first gap on the row, or Authorized.",
  },
  { key: "notes", header: "Notes", width: 24, wrap: true, about: "Anything else." },
];

const colMap = (cols) => Object.fromEntries(cols.map((c, i) => [c.key, letter(i)]));
export const RCOL = colMap(REMOTE_COLUMNS);
export const WCOL = colMap(WIFI_COLUMNS);

export const REMOTE_TEXT = {
  noType: "Say what type of remote access it is",
  noPermitted: "Say whether it is permitted",
  blocked: "Not permitted",
  noUsers: "Name who may use it",
  noRoute: "Name the access control point it passes",
  noCrypto: "Say how sessions are encrypted",
  notFips: "Encryption is not FIPS-validated",
  fipsUnsure: "Look up the FIPS certificate",
  noMfa: "Turn on MFA",
  mfaUnsaid: "Say whether MFA is on",
  noControl: "Say how sessions are controlled",
  noMonitor: "Say how sessions are monitored",
  split: "Split tunneling is not blocked",
  splitUnsaid: "Say whether split tunneling is blocked",
  privUnsaid: "Say whether admin work is allowed over it",
  privNoAuth: "Admin work allowed: say what, and who authorized it",
  noReview: "Never reviewed",
  reviewDue: "Review due",
  inOrder: "In order",
};
export const WIFI_TEXT = {
  noCui: "Say whether it reaches CUI systems",
  noWhere: "List its access points",
  noAuthorizer: "Name who authorized it",
  noDate: "Enter the date authorized",
  noAuth: "Say how users authenticate",
  noEnc: "Say how it is encrypted",
  open: "Reaches CUI systems without authentication",
  weak: "Reaches CUI systems with weak or no encryption",
  noKeyDate: "Shared password: date its last change",
  noReview: "Never reviewed",
  reviewDue: "Review due",
  authorized: "Authorized",
};

function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

const chain = (pairs, last) =>
  pairs.reduceRight((acc, [cond, text]) => `IF(${cond},"${text}",${acc})`, `"${last}"`);
const anyOf = (ref, list) => `OR(${list.map((v) => `${ref}="${v}"`).join(",")})`;

export function remoteFormula(r) {
  const c = (k) => `${RCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const body = chain(
    [
      [blank("type"), REMOTE_TEXT.noType],
      [blank("permitted"), REMOTE_TEXT.noPermitted],
      [`${c("permitted")}="No"`, REMOTE_TEXT.blocked],
      [blank("users"), REMOTE_TEXT.noUsers],
      [blank("route"), REMOTE_TEXT.noRoute],
      [blank("crypto"), REMOTE_TEXT.noCrypto],
      [`${c("fips")}="No"`, REMOTE_TEXT.notFips],
      [`${c("fips")}<>"Yes"`, REMOTE_TEXT.fipsUnsure],
      [`${c("mfa")}="No"`, REMOTE_TEXT.noMfa],
      [blank("mfa"), REMOTE_TEXT.mfaUnsaid],
      [blank("control"), REMOTE_TEXT.noControl],
      [blank("monitor"), REMOTE_TEXT.noMonitor],
      [`${c("split")}="No"`, REMOTE_TEXT.split],
      [blank("split"), REMOTE_TEXT.splitUnsaid],
      [blank("privileged"), REMOTE_TEXT.privUnsaid],
      [`AND(${c("privileged")}="Yes",${blank("privAuth")})`, REMOTE_TEXT.privNoAuth],
      [`NOT(ISNUMBER(${c("reviewed")}))`, REMOTE_TEXT.noReview],
      [`EDATE(${c("reviewed")},${REVIEW_MONTHS})<=TODAY()`, REMOTE_TEXT.reviewDue],
    ],
    REMOTE_TEXT.inOrder,
  );
  return `IF(TRIM(${c("method")})="","",${body})`;
}

export function wifiFormula(r) {
  const c = (k) => `${WCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const cui = `${c("cui")}="Yes"`;
  const body = chain(
    [
      [blank("cui"), WIFI_TEXT.noCui],
      [blank("where"), WIFI_TEXT.noWhere],
      [blank("authorizer"), WIFI_TEXT.noAuthorizer],
      [`NOT(ISNUMBER(${c("authorized")}))`, WIFI_TEXT.noDate],
      [blank("auth"), WIFI_TEXT.noAuth],
      [blank("enc"), WIFI_TEXT.noEnc],
      [`AND(${cui},${anyOf(c("auth"), NO_AUTH)})`, WIFI_TEXT.open],
      [`AND(${cui},${anyOf(c("enc"), WEAK_ENC)})`, WIFI_TEXT.weak],
      [
        `AND(${cui},ISNUMBER(SEARCH("shared password",${c("auth")})),NOT(ISNUMBER(${c("keyChanged")})))`,
        WIFI_TEXT.noKeyDate,
      ],
      [`NOT(ISNUMBER(${c("reviewed")}))`, WIFI_TEXT.noReview],
      [`EDATE(${c("reviewed")},${REVIEW_MONTHS})<=TODAY()`, WIFI_TEXT.reviewDue],
    ],
    WIFI_TEXT.authorized,
  );
  return `IF(TRIM(${c("network")})="","",${body})`;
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
    `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Date" error="Enter a date, such as 2026-03-15." sqref="${dates}"><formula1>1</formula1></dataValidation>`,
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

const rr = (k) => `'${REMOTE_SHEET}'!$${RCOL[k]}$${FIRST}:$${RCOL[k]}$${LAST_REMOTE}`;
const wr = (k) => `'${WIFI_SHEET}'!$${WCOL[k]}$${FIRST}:$${WCOL[k]}$${LAST_WIFI}`;

/** Summary lines: [label, value or formula, style]. Row numbers are fixed (SUMMARY). */
export function summaryLines() {
  const a = (t) => `COUNTIF(${rr("check")},"${t}")`;
  const w = (t) => `COUNTIF(${wr("check")},"${t}")`;
  return [
    ["Remote access and wireless: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Ways in listed", { f: `COUNTIF(${rr("check")},"?*")` }, S.int],
    ["Permitted", { f: `COUNTIF(${rr("permitted")},"Yes")` }, S.int],
    [
      "Permitted with no access control point or no encryption",
      { f: `${a(REMOTE_TEXT.noRoute)}+${a(REMOTE_TEXT.noCrypto)}` },
      S.int,
    ],
    [
      "Encryption not FIPS-validated or not looked up",
      { f: `${a(REMOTE_TEXT.notFips)}+${a(REMOTE_TEXT.fipsUnsure)}` },
      S.int,
    ],
    ["No MFA", { f: a(REMOTE_TEXT.noMfa) }, S.int],
    ["Split tunneling not blocked", { f: a(REMOTE_TEXT.split) }, S.int],
    [
      "Other gaps (who, type, control, monitoring, admin work, unanswered)",
      {
        f: [
          "noType",
          "noPermitted",
          "noUsers",
          "mfaUnsaid",
          "noControl",
          "noMonitor",
          "splitUnsaid",
          "privUnsaid",
          "privNoAuth",
        ]
          .map((k) => a(REMOTE_TEXT[k]))
          .join("+"),
      },
      S.int,
    ],
    [
      "Remote access reviews due or never done",
      { f: `${a(REMOTE_TEXT.reviewDue)}+${a(REMOTE_TEXT.noReview)}` },
      S.int,
    ],
    ["Wireless networks listed", { f: `COUNTIF(${wr("check")},"?*")` }, S.int],
    ["Reaching CUI systems", { f: `COUNTIF(${wr("cui")},"Yes")` }, S.int],
    [
      "Reaching CUI systems open or weakly encrypted",
      { f: `${w(WIFI_TEXT.open)}+${w(WIFI_TEXT.weak)}` },
      S.int,
    ],
    [
      "Not authorized, or missing access points, authentication or encryption",
      {
        f: ["noCui", "noWhere", "noAuthorizer", "noDate", "noAuth", "noEnc", "noKeyDate"]
          .map((k) => w(WIFI_TEXT[k]))
          .join("+"),
      },
      S.int,
    ],
    [
      "Wireless reviews due or never done",
      { f: `${w(WIFI_TEXT.reviewDue)}+${w(WIFI_TEXT.noReview)}` },
      S.int,
    ],
    [
      "What an assessor would ask about first",
      {
        f: `IF(B3+B11=0,"Both sheets are empty: list every way in and every Wi-Fi network",IF(B13>0,"A Wi-Fi network reaching CUI systems is open or weakly encrypted",IF(B5>0,"A permitted way in with no access control point or encryption",IF(B7>0,"A permitted way in without MFA",IF(B14>0,"A Wi-Fi network not authorized or not described",IF(B9>0,"Ways in with gaps: who, control, monitoring or admin work",IF(B6+B8>0,"Encryption to confirm as FIPS-validated, or split tunneling to block",IF(B10+B15>0,"A review is due","Nothing open today"))))))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      `Evidence for NIST SP 800-171 ${NIST_IDS.join(", ")} (AC.L2-3.1.12 to AC.L2-3.1.17 and SC.L2-3.13.7 at CMMC Level 2). The checks are our reading of what a self-assessment looks for; SP 800-171 sets no columns or review interval. General information, not legal advice or a certification. Not affiliated with DoD or NIST.`,
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  today: "B2",
  ways: "B3",
  permitted: "B4",
  noRouteCrypto: "B5",
  fips: "B6",
  noMfa: "B7",
  split: "B8",
  otherGaps: "B9",
  remoteReview: "B10",
  networks: "B11",
  cui: "B12",
  weakWifi: "B13",
  wifiGaps: "B14",
  wifiReview: "B15",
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
    `<col min="1" max="1" width="64" customWidth="1"/><col min="2" max="2" width="80" customWidth="1"/>`,
    "",
    {},
  );
}

// ---- Read me ----

/** The SP 800-171A objectives for the seven requirements, from apps/cmmc's extracted official text. */
export function objectives() {
  return NIST_IDS.flatMap((id) => {
    const req = official.level2.find((x) => x.nistId === id);
    if (!req) throw new Error(`official-text.json has no ${id}`);
    return req.objectives.map((o) => ({ nistId: id, text: o }));
  });
}

/** Which sheet shows each objective, in objectives() order. */
export const WHERE = [
  "Remote access: one row per way in with Permitted, the blocked ones included.",
  "Remote access: Type.",
  "Remote access: Who may use it and How sessions are controlled.",
  "Remote access: How sessions are monitored.",
  "Remote access: Encryption names the mechanism, and FIPS-validated says whether its module is.",
  "Remote access: Encryption and FIPS-validated filled for every permitted way in; the certificate number in Notes.",
  "Remote access: Access control point names the firewall, VPN or gateway.",
  "Remote access: the Check flags a permitted way in with no access control point.",
  "Remote access: Admin work allowed, and Admin work authorized naming the commands.",
  "Remote access: Admin work authorized naming the security information (logs, firewall settings, account lists).",
  "Remote access: Admin work authorized says who authorized it and when.",
  "Remote access: Admin work authorized says who authorized it and when.",
  "Wireless: one row per network with its Access points.",
  "Wireless: Who authorized it and Authorized on, dated before the network was turned on.",
  "Wireless: Authentication; the Check flags a network reaching CUI systems with none.",
  "Wireless: Encryption; the Check flags WEP, TKIP or none on a network reaching CUI systems.",
  "Remote access: Split tunneling blocked.",
];

export const READ_ME = [
  "Remote access and wireless: how to use it",
  `Evidence for NIST SP 800-171 Rev. 2 requirements ${NIST_IDS.slice(0, 6).join(", ")} (AC.L2-3.1.12 to AC.L2-3.1.17 at CMMC Level 2: monitor and control remote access, encrypt it, route it through managed access control points, authorize admin work over it, authorize wireless access before allowing it, and protect wireless with authentication and encryption) and 3.13.7 (SC.L2-3.13.7, no split tunneling). Level 1 has none of them. Shaded cells are yours; the Check columns are worked out as you type.`,
  "Remote access: one row per way in from outside, the ones you block included: the VPN, a remote desktop gateway, the IT provider's remote support tool, the machine builder's support line, webmail and cloud sign-in. The Check names the first gap: no access control point, no encryption, encryption not FIPS-validated or not looked up, no MFA, no word on how sessions are controlled or monitored, split tunneling, and admin work allowed with nobody named as authorizing it.",
  `Wireless: one row per Wi-Fi network. A guest network kept apart from the CUI systems says No under Reaches CUI systems, and the Check then does not ask for strong authentication or encryption on it. A network that reaches them is flagged when it is open or uses WEP, TKIP or no encryption, and when its shared password has no date of last change.`,
  `Each remote session by an IT provider or machine builder is logged one by one in the maintenance log (3.7.5); this file lists the ways in, not each session. How often to review the rows is yours to set: SP 800-171 names no interval, and ${REVIEW_MONTHS} months is our default, not a rule.`,
  `Moving to ${SHORT_NAME}: attach this file as evidence on AC.L2-3.1.12 and the others it covers (the Level 2 plan). Every file is hashed with SHA-256 as it arrives.`,
  "General information, not legal advice or a certification. Not affiliated with DoD or NIST. Free template from https://marisstella.app/cmmc/cmmc-remote-access-wireless-template",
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
    [REMOTE_SHEET, REMOTE_COLUMNS],
    [WIFI_SHEET, WIFI_COLUMNS],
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

export const SHEETS = [REMOTE_SHEET, WIFI_SHEET, "Summary", "Read me"];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${xml(`'${REMOTE_SHEET}'!$A$1:$${letter(REMOTE_COLUMNS.length - 1)}$${LAST_REMOTE}`)}</definedName><definedName name="_xlnm._FilterDatabase" localSheetId="1" hidden="1">${xml(`'${WIFI_SHEET}'!$A$1:$${letter(WIFI_COLUMNS.length - 1)}$${LAST_WIFI}`)}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `ways` and `networks` (tests): rows keyed by column keys (dates as Excel day
 * numbers). `cached` (default true) writes an empty cached result in every formula cell; tests pass
 * false so LibreOffice calculates every cell. The published template is blank.
 */
export function buildRemoteAccessWorkbook({ ways = [], networks = [], cached = true } = {}) {
  if (ways.length > REMOTE_ROWS) throw new Error(`at most ${REMOTE_ROWS} ways in`);
  if (networks.length > WIFI_ROWS) throw new Error(`at most ${WIFI_ROWS} networks`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    [
      "xl/worksheets/sheet1.xml",
      recordSheet(REMOTE_COLUMNS, REMOTE_ROWS, ways, remoteFormula, cached),
    ],
    [
      "xl/worksheets/sheet2.xml",
      recordSheet(WIFI_COLUMNS, WIFI_ROWS, networks, wifiFormula, cached),
    ],
    ["xl/worksheets/sheet3.xml", summarySheet()],
    ["xl/worksheets/sheet4.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/** Points and POA&M verdict for each requirement the file covers, from the scoring data. */
export function scoring() {
  return NIST_IDS.map((id) => {
    const r = REQUIREMENTS.find((x) => x.nistId === id);
    if (!r) throw new Error(`no scoring for ${id}`);
    return { ...r, poam: poamVerdict(r) };
  });
}

/**
 * @param {{ cite: (id: string, text?: string) => string, statusBox: () => string,
 *   sourcesList: (ids: string[]) => string, cta: string }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function remoteAccessPage({ cite, statusBox, sourcesList, cta }) {
  const obj = objectives();
  const pts = scoring();
  const total = pts.reduce((s, r) => s + r.weight, 0);
  const link = (r) => `<a href="/${r.code.toLowerCase().replaceAll(".", "-")}">${r.code}</a>`;
  const faq = [
    {
      q: "What counts as remote access for CMMC?",
      a: "Any way into the systems that hold CUI from outside the shop's own network: a VPN, a remote desktop gateway, a remote support tool the IT provider installed, the machine builder's support connection, and signing in to email or cloud storage from home. List each, the ones you block included: the first assessment objective of 3.1.12 is that remote access sessions are permitted, and the second that the permitted types are identified.",
    },
    {
      q: "Does remote access need FIPS-validated encryption?",
      a: `3.1.13 asks for cryptographic mechanisms to protect remote sessions, and SC.L2-3.13.11 asks for FIPS-validated cryptography where it protects CUI. Our reading is that a VPN or gateway carrying CUI should run in a FIPS-validated module; the <a href="${FIPS_PATH}">FIPS-validated encryption page</a> explains how to look a product up and what it costs in the score when the encryption is not validated.`,
    },
    {
      q: "What is split tunneling, and why does 3.13.7 forbid it?",
      a: "With split tunneling, a laptop connected to the office VPN sends some traffic through the tunnel and the rest straight to the internet at the same time, so the laptop bridges the office network and an outside one. 3.13.7 asks for that to be prevented. Check the VPN's setting for sending all traffic through the tunnel; the column says Not applicable for a way in that is not a network tunnel, such as webmail.",
    },
    {
      q: "Is guest Wi-Fi in scope?",
      a: "A guest network that cannot reach the CUI systems is not wireless access to them. List it anyway with Reaches CUI systems set to No, so the separation is written down; the Check then asks only that it was authorized and reviewed. A network that does reach them is flagged when it is open or uses WEP, TKIP or no encryption.",
    },
    {
      q: "Where do the IT provider's remote sessions go?",
      a: `The way in (their remote support tool, who may use it, MFA, how sessions are watched) is a row here. Each session they run for maintenance is logged in the free <a href="${MAINTENANCE_PATH}">maintenance log template</a>, which covers 3.7.5's MFA for remote maintenance and closing the session afterwards.`,
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, OR, AND, TODAY, EDATE, SEARCH, COUNTIF), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: REMOTE_PATH,
    kind: "faq",
    title: `CMMC remote access and Wi-Fi template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free CMMC remote access and Wi-Fi register in Excel for NIST 800-171 3.1.12 to 3.1.17 and 3.13.7: every way in, its encryption, MFA, and split tunneling.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free CMMC remote access and wireless template</h1>
<p class="lead">Every way into your systems from outside and every Wi-Fi network, in Excel: who may use each, the
access control point it passes, its encryption and MFA, split tunneling, and who authorized admin work over it. It is
the record for NIST SP 800-171 ${pts.slice(0, 6).map(link).join(", ")} and ${link(pts[6])} at CMMC Level 2
(${cite("nist-800-171r2", "SP 800-171 Rev. 2")}). No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${REMOTE_FILE}" download>Download the remote access and wireless template (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
${statusBox()}
<h2>What is in it</h2>
<ul>
  <li><strong>Remote access:</strong> ${REMOTE_ROWS} rows, one per way in (VPN, remote desktop gateway, remote support
  tool, web or cloud sign-in, a vendor's modem), the blocked ones included: who may use it, the access control point it
  passes, the encryption and whether its module is FIPS-validated, MFA, how sessions are controlled and monitored, split
  tunneling, and admin work allowed over it with who authorized it. A <em>Check</em> column names the first gap.</li>
  <li><strong>Wireless:</strong> ${WIFI_ROWS} rows, one per Wi-Fi network: its access points, who uses it, whether it
  reaches the CUI systems, who authorized it and when, its authentication and encryption, and the last change of a
  shared password. Its <em>Check</em> flags a network reaching the CUI systems that is open or uses WEP, TKIP or no
  encryption.</li>
  <li><strong>Summary:</strong> ways in without a control point, encryption or MFA, split tunneling, weak Wi-Fi, reviews
  due, and the first thing an assessor would ask about.</li>
  <li><strong>Read me:</strong> each assessment objective and where the file shows it, then every column.</li>
</ul>
<h2>What a self-assessment checks</h2>
<p>The ${obj.length} assessment objectives in ${cite("nist-800-171a", "NIST SP 800-171A")} for these seven requirements,
and where this file answers each:</p>
<table>
<thead><tr><th>Requirement</th><th>Objective</th><th>Where it shows</th></tr></thead>
<tbody>
${obj.map((o, i) => `<tr><td>${o.nistId}</td><td>${xml(o.text.charAt(0).toUpperCase() + o.text.slice(1))}</td><td>${xml(WHERE[i])}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>What they are worth in the score</h2>
<p>Points subtracted from 110 when a requirement is not met, under the ${cite("dod-methodology", "DoD Assessment Methodology")}
that ${cite("cfr-170-24", "32 CFR 170.24")} adopts, and whether it may wait on a POA&amp;M
(${cite("cfr-170-21", "32 CFR 170.21")}). Together they are worth ${total} points.</p>
<table>
<thead><tr><th>Requirement</th><th>What it asks</th><th>Points</th><th>On a POA&amp;M?</th></tr></thead>
<tbody>
${pts.map((r) => `<tr><td>${link(r)}</td><td>${xml(r.text)}</td><td>${r.weight}</td><td>${xml(r.poam.why)}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>What a small shop usually gets wrong</h2>
<p>Our reading, not a rule:</p>
<ul>
  <li><strong>The remote support tool nobody listed.</strong> The IT provider installed a remote support agent on every
  PC, so there is a way in that does not pass the firewall's VPN at all. It belongs on the list with its own MFA and
  session report, or it goes.</li>
  <li><strong>The machine builder's line left on.</strong> A modem or VPN on a CNC control for the builder's service desk,
  always connected. Keep it off until a session is booked, and log the session (see <a href="${CNC_PATH}">CNC machines
  and CMMC</a>).</li>
  <li><strong>One Wi-Fi network for everyone.</strong> Guests, phones and the CUI file server on the same network with
  the same password. A separate guest network that cannot reach the CUI systems takes most of the Wi-Fi rows out of
  play.</li>
  <li><strong>A shared Wi-Fi password that never changes.</strong> Everyone who ever worked there still knows it. Change
  it when someone leaves and date it, or move to 802.1X sign-in with each person's own account.</li>
</ul>
<h2>Related templates</h2>
<p>Which sign-ins need a second factor, VPN and remote support included, is on <a href="${MFA_PATH}">CMMC MFA requirements</a>.</p>
<p>MFA and password rules for every account are in the free <a href="${AUTH_PATH}">identification and authentication
template</a>, the network boundary and outside systems in the free <a href="${BOUNDARY_PATH}">external systems and
boundary template</a>, and each remote maintenance session in the free <a href="${MAINTENANCE_PATH}">maintenance log
template</a>.</p>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} tracks all 110 Level 2 requirements with the evidence attached to each: attach this workbook to
AC.L2-3.1.12 and link it to the others it covers, and it is hashed with SHA-256 as it arrives (the
<a href="/cmmc-artifact-hashing">artifact hash list</a>), beside the SSP and the SPRS score.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not legal advice or a certification. DFARS 252.204-7012, 32 CFR part 170 and your
contract govern. Not affiliated with DoD or NIST.</p>
${sourcesList(["nist-800-171r2", "nist-800-171a", "dod-methodology", "cfr-170-24", "cfr-170-21"])}
${cta}`,
  };
}
