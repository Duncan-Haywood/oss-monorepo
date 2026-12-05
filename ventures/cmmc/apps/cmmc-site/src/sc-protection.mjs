// Free CMMC system and communications protection template (.xlsx), built with the site (nothing
// committed): the record a small shop keeps for the SC family of NIST SP 800-171 Rev. 2 that the
// external systems and boundary template (3.13.1, 3.13.5) does not cover: 3.13.2-3.13.4 and
// 3.13.6-3.13.16, the encryption, firewall, VPN, session, key, webcam, mobile code and VoIP
// requirements.
//
// Sheets:
// - "Settings": the values SP 800-171A asks to be defined (the network session inactivity period for
//   3.13.9[a]) and how often each row is looked at again; both defaults are ours.
// - "Encryption": one row per place CUI is sent or stored (email, file share, VPN, laptop disks,
//   backups): in transit or at rest, its protection (3.13.8, 3.13.16), the mechanism, whether it is
//   FIPS-validated with the CMVP certificate (3.13.11) and who holds and manages the keys (3.13.10).
// - "Network": one row per firewall, VPN, Wi-Fi or remote access tool: inbound and outbound defaults
//   and where the exceptions are listed (3.13.6), split tunneling (3.13.7), idle timeout and session
//   end (3.13.9) and session authenticity (3.13.15).
// - "Collaborative devices": webcams, speakerphones and room displays, with the in-use indicator and
//   remote activation blocked (3.13.12).
// - "Practices": one prefilled row each for 3.13.2, 3.13.3, 3.13.4, 3.13.13 and 3.13.14, the
//   requirements a shop answers with a written practice rather than a list.
// - "Summary" counts what is open; "Read me" maps the 31 SP 800-171A objectives (taken from
//   apps/cmmc's official-text.json, so the wording cannot drift) to the sheet that shows each.
//
// Every Check is a plain formula; there is no app import (the workspace keeps the file as evidence,
// hashed on arrival). test/sc-protection.test.mjs recalculates it in LibreOffice.
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { FIPS_PATH } from "./fips.mjs";
import { requirementEntries } from "./requirement-pages.mjs";
import { SHORT_NAME } from "./site.mjs";

export const SC_PATH = "/cmmc-system-communications-protection-template";
export const SC_FILE = "cmmc-system-communications-protection-template.xlsx";
export const SETTINGS_SHEET = "Settings";
export const CRYPTO_SHEET = "Encryption";
export const NET_SHEET = "Network";
export const COLLAB_SHEET = "Collaborative devices";
export const PRACTICE_SHEET = "Practices";
export const CRYPTO_ROWS = 150;
export const NET_ROWS = 100;
export const COLLAB_ROWS = 100;
export const FIRST = 2;
export const CRYPTO_LAST = FIRST + CRYPTO_ROWS - 1;
export const NET_LAST = FIRST + NET_ROWS - 1;
export const COLLAB_LAST = FIRST + COLLAB_ROWS - 1;
/** The Level 2 requirements this file is evidence for (3.13.1 and 3.13.5: the boundary template). */
export const NIST_IDS = [
  "3.13.2",
  "3.13.3",
  "3.13.4",
  "3.13.6",
  "3.13.7",
  "3.13.8",
  "3.13.9",
  "3.13.10",
  "3.13.11",
  "3.13.12",
  "3.13.13",
  "3.13.14",
  "3.13.15",
  "3.13.16",
];

/** Settings, row by row from row 2. Both numbers are our defaults, printed as such. */
export const SETTINGS = [
  {
    key: "idleMinutes",
    label: "Network session inactivity period (minutes)",
    value: 15,
    nistId: "3.13.9",
    about:
      "A VPN or remote access session idle this long is ended. The Network sheet flags a VPN or remote access tool set longer, or not set. 15 minutes is our default, not a rule.",
  },
  {
    key: "reviewMonths",
    label: "Look at each row again every (months)",
    value: 12,
    about:
      "A row not reviewed in this many months is flagged on every sheet. 12 months is our default, not a rule: SP 800-171 sets no review frequency for these requirements.",
  },
  { key: "approvedBy", label: "Approved by", value: "", about: "The person who set these values." },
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

export const KINDS = ["In transit", "At rest"];
export const YES_NO_UNKNOWN = ["Yes", "No", "Not known"];
export const PROTECTION = ["Encryption", "Physical safeguard", "None", "Not known"];
export const FIPS = ["Yes", "No", "Not known", "Not applicable"];
export const NET_KINDS = ["Firewall or router", "VPN", "Wi-Fi", "Remote access tool", "Other"];
export const DEFAULTS = ["Deny all", "Allow all", "Not known", "Not applicable"];
export const SPLIT = ["Off", "On", "Not known", "Not applicable"];
export const ENDS = ["Yes", "No", "Not known", "Not applicable"];
export const AUTHENTICITY = [
  "Certificate-validated",
  "Not validated",
  "Not known",
  "Not applicable",
];
export const INDICATOR = ["Light", "On-screen", "Light and on-screen", "None", "Not known"];
export const REMOTE = ["Blocked", "Allowed", "Not known"];

const letter = (i) => String.fromCharCode(65 + i);
const REVIEWED = {
  key: "reviewed",
  header: "Last reviewed on",
  width: 12,
  date: true,
  about: "The last date someone confirmed the row is still true.",
};
const CHECK = {
  key: "check",
  header: "Check",
  width: 36,
  check: true,
  about: "Worked out: the first gap on the row, or Complete.",
};
const NOTES = { key: "notes", header: "Notes", width: 24, wrap: true, about: "Anything else." };

/** Encryption columns. */
export const CRYPTO_COLUMNS = [
  {
    key: "id",
    header: "ID",
    width: 8,
    about: "A number you give the row (T-01 for in transit, R-01 for at rest).",
  },
  {
    key: "what",
    header: "Where CUI is sent or stored",
    width: 28,
    wrap: true,
    about:
      "Email with customers, the file share, the VPN, laptop disks, the server's disks, backups, the cloud drive, the customer's portal, a USB stick to the heat treater.",
  },
  {
    key: "kind",
    header: "In transit or at rest",
    width: 12,
    list: KINDS,
    about: "In transit (3.13.8) or At rest (3.13.16). A system that does both gets two rows.",
  },
  {
    key: "cui",
    header: "Holds CUI",
    width: 10,
    list: YES_NO_UNKNOWN,
    about:
      "Yes when CUI is sent or stored there. Treat Not known as Yes. Rows with No ask nothing more than a review date.",
  },
  {
    key: "protection",
    header: "Protection",
    width: 16,
    list: PROTECTION,
    nist: "3.13.8, 3.13.16",
    about:
      "Encryption; Physical safeguard (3.13.8's alternative for transmission, such as a cable that never leaves a locked room; at rest, a locked room with the server); None; or Not known.",
  },
  {
    key: "mechanism",
    header: "Mechanism or safeguard",
    width: 26,
    wrap: true,
    about:
      "TLS 1.2 or later on the mail service, IPsec VPN, BitLocker with AES, encrypted backups, or the physical safeguard in words.",
  },
  {
    key: "fips",
    header: "FIPS-validated",
    width: 12,
    list: FIPS,
    nist: "3.13.11",
    about:
      "Yes when the cryptographic module holds a CMVP certificate for the version in use; No; Not known; Not applicable for a physical safeguard.",
  },
  {
    key: "cert",
    header: "CMVP certificate",
    width: 12,
    about: "The certificate number from NIST's CMVP list, when FIPS-validated is Yes.",
  },
  {
    key: "keys",
    header: "Keys held and managed by",
    width: 22,
    wrap: true,
    nist: "3.13.10",
    about:
      "Who creates, holds and renews the keys or certificates: the mail service, the IT provider, the owner for the VPN certificate.",
  },
  {
    key: "keyStore",
    header: "Where keys or recovery keys are kept",
    width: 24,
    wrap: true,
    nist: "3.13.10",
    about:
      "The TPM and recovery keys in the directory, the firewall's certificate store, the password manager vault. Never the key itself.",
  },
  REVIEWED,
  CHECK,
  NOTES,
];

/** Network columns. */
export const NET_COLUMNS = [
  { key: "id", header: "ID", width: 8, about: "A number you give it (FW-1, VPN-1, WIFI-1)." },
  {
    key: "device",
    header: "Device or service",
    width: 24,
    wrap: true,
    about:
      "The firewall's make and model, the VPN service, the guest Wi-Fi, the remote support tool.",
  },
  {
    key: "kind",
    header: "Kind",
    width: 16,
    list: NET_KINDS,
    about:
      "Firewall or router, VPN, Wi-Fi, Remote access tool or Other. Session checks apply to VPN and Remote access tool rows.",
  },
  {
    key: "inbound",
    header: "Default for inbound traffic",
    width: 14,
    list: DEFAULTS,
    nist: "3.13.6",
    about:
      "Deny all (allow by exception), Allow all, Not known, or Not applicable for a tool that filters nothing.",
  },
  {
    key: "outbound",
    header: "Default for outbound traffic",
    width: 14,
    list: DEFAULTS,
    nist: "3.13.6",
    about:
      "The same for traffic leaving the shop. Allow all is flagged: restrict it or write why in the Notes (our reading).",
  },
  {
    key: "rules",
    header: "Exceptions listed in",
    width: 24,
    wrap: true,
    nist: "3.13.6",
    about:
      "Where the allowed traffic is written down: the exported rule list, the baseline document.",
  },
  {
    key: "split",
    header: "Split tunneling",
    width: 12,
    list: SPLIT,
    nist: "3.13.7",
    about:
      "For a VPN: Off when every connection goes through the tunnel while it is up. Not applicable otherwise.",
  },
  {
    key: "idle",
    header: "Idle timeout (minutes)",
    width: 10,
    nist: "3.13.9",
    about:
      "How long an idle VPN or remote access session lasts before it is ended. Compared with Settings.",
  },
  {
    key: "ends",
    header: "Connection ends with the session",
    width: 12,
    list: ENDS,
    nist: "3.13.9",
    about: "Yes when closing the session drops the network connection rather than leaving it open.",
  },
  {
    key: "auth",
    header: "Session authenticity",
    width: 16,
    list: AUTHENTICITY,
    nist: "3.13.15",
    about:
      "Certificate-validated when both ends are checked by certificate (TLS or IKE) so a session cannot be hijacked or spoofed; Not validated; Not known; Not applicable.",
  },
  REVIEWED,
  CHECK,
  NOTES,
];

/** Collaborative devices columns. */
export const COLLAB_COLUMNS = [
  { key: "id", header: "ID", width: 8, about: "A number you give it (CAM-1, MIC-2)." },
  {
    key: "device",
    header: "Device",
    width: 24,
    wrap: true,
    about:
      "Each webcam, built-in laptop camera and microphone, conference speakerphone, room display or camera that can join a call.",
  },
  {
    key: "where",
    header: "Where",
    width: 18,
    about: "The office, conference room or machine it is at.",
  },
  {
    key: "indicator",
    header: "In-use indicator",
    width: 14,
    list: INDICATOR,
    nist: "3.13.12",
    about:
      "How people present can tell it is on: a light, an on-screen sign, both, None or Not known.",
  },
  {
    key: "remote",
    header: "Remote activation",
    width: 12,
    list: REMOTE,
    nist: "3.13.12",
    about: "Blocked when no one away from the device can turn it on; Allowed; Not known.",
  },
  {
    key: "how",
    header: "How it is blocked",
    width: 26,
    wrap: true,
    about:
      "The setting, policy or physical cover that stops remote activation (auto-answer off, cover, unplugged).",
  },
  REVIEWED,
  CHECK,
  NOTES,
];

/** Practices: prefilled rows for the requirements answered by a written practice. */
export const PRACTICES = [
  {
    nistId: "3.13.2",
    topic: "Security in the design of the network and systems",
    prompt:
      "The principles your systems are built to (CUI kept in one place, least functionality, layered protection) and how a new system or change is checked against them. If you write no software, say so for the software development part.",
  },
  {
    nistId: "3.13.3",
    topic: "User functions separated from system management",
    prompt:
      "Which functions are everyday use and which are management (admin consoles, firewall settings), and how they are kept apart: separate admin accounts, admin consoles not reachable from user accounts.",
  },
  {
    nistId: "3.13.4",
    topic: "No information left in shared resources",
    prompt:
      "How CUI does not pass between users through shared resources: shared PCs, printers and scanners holding jobs, shared folders, temporary files. Which settings clear them.",
  },
  {
    nistId: "3.13.13",
    topic: "Mobile code controlled and monitored",
    prompt:
      "What mobile code you allow (Office macros, scripts in PDFs and web pages, Java) and how it is controlled (macros from the internet blocked, signed macros only), and how its use is monitored (antivirus or endpoint alerts, browser management).",
  },
  {
    nistId: "3.13.14",
    topic: "VoIP controlled and monitored",
    prompt:
      "The phone system and softphones, who administers them, how accounts are protected and calls kept off CUI networks, and what is monitored (call logs, admin sign-ins).",
  },
];

export const PRACTICE_COLUMNS = [
  { key: "nistId", header: "Requirement", width: 12, fixed: true, about: "Prefilled." },
  { key: "topic", header: "Topic", width: 28, fixed: true, about: "Prefilled." },
  {
    key: "prompt",
    header: "What to write",
    width: 50,
    fixed: true,
    about: "Prefilled: our prompt.",
  },
  {
    key: "how",
    header: "How we do it",
    width: 50,
    wrap: true,
    about: "Your practice, in your own words, as it is done today.",
  },
  {
    key: "evidence",
    header: "Evidence and where it is",
    width: 30,
    wrap: true,
    about: "The screenshot, setting export, policy or log that shows it, and where it is kept.",
  },
  { key: "owner", header: "Owner", width: 16, about: "The person who keeps it true." },
  REVIEWED,
  CHECK,
  NOTES,
];

export const CCOL = Object.fromEntries(CRYPTO_COLUMNS.map((c, i) => [c.key, letter(i)]));
export const NCOL = Object.fromEntries(NET_COLUMNS.map((c, i) => [c.key, letter(i)]));
export const KCOL = Object.fromEntries(COLLAB_COLUMNS.map((c, i) => [c.key, letter(i)]));
export const PCOL = Object.fromEntries(PRACTICE_COLUMNS.map((c, i) => [c.key, letter(i)]));
export const PRACTICE_LAST = FIRST + PRACTICES.length - 1;

export const TEXT = {
  noId: "Enter the ID",
  notReviewed: "Not reviewed within the Settings period",
  // encryption
  noWhat: "Name where CUI is sent or stored",
  noKind: "Choose In transit or At rest",
  noCui: "Choose whether it holds CUI",
  noProtection: "Record its protection",
  bareTransit: "CUI sent with no protection (3.13.8)",
  bareRest: "CUI stored with no protection (3.13.16)",
  noMechanism: "Name the mechanism or safeguard",
  noFips: "Record whether it is FIPS-validated (3.13.11)",
  notFips: "Encryption is not FIPS-validated (3.13.11)",
  noCert: "Enter the CMVP certificate number",
  noKeys: "Name who manages the keys and where they are kept (3.13.10)",
  // network
  noDevice: "Name the device or service",
  noNetKind: "Choose the kind",
  noInbound: "Record the default for inbound traffic (3.13.6)",
  inAllow: "Inbound allowed by default: deny all, allow by exception (3.13.6)",
  noOutbound: "Record the default for outbound traffic (3.13.6)",
  outAllow: "Outbound allowed by default: restrict it or write why (3.13.6)",
  noRules: "Name where the allowed exceptions are listed (3.13.6)",
  split: "Split tunneling not recorded as off (3.13.7)",
  idle: "Idle timeout missing or longer than Settings (3.13.9)",
  noEnd: "Connection not recorded as ending with the session (3.13.9)",
  noAuth: "Session authenticity not certificate-validated (3.13.15)",
  // collaborative devices
  noCollab: "Name the device",
  noWhere: "Name where it is",
  noIndicator: "Record its in-use indicator",
  indicatorNone: "No sign when it is in use (3.13.12)",
  noRemote: "Record whether remote activation is blocked",
  remoteAllowed: "Remote activation allowed (3.13.12)",
  noHow: "Name how remote activation is blocked",
  // practices
  pNoHow: "Write how you do it",
  pNoEvidence: "Name the evidence and where it is",
  pNoOwner: "Name who owns it",
  complete: "Complete",
};

function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

const chain = (pairs, last) =>
  pairs.reduceRight((acc, [cond, text]) => `IF(${cond},"${text}",${acc})`, `"${last}"`);

const staleOf = (ref) =>
  `OR(NOT(ISNUMBER(${ref})),${ref}<EDATE(TODAY(),-${setting("reviewMonths")}))`;

/** The Encryption row's Check. */
export function cryptoFormula(r) {
  const c = (k) => `${CCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const enc = (cond) => `AND(${c("protection")}="Encryption",${cond})`;
  const body = chain(
    [
      [blank("id"), TEXT.noId],
      [blank("what"), TEXT.noWhat],
      [blank("kind"), TEXT.noKind],
      [blank("cui"), TEXT.noCui],
      [`AND(${c("cui")}="No",${staleOf(c("reviewed"))})`, TEXT.notReviewed],
      [`${c("cui")}="No"`, TEXT.complete],
      [`OR(${blank("protection")},${c("protection")}="Not known")`, TEXT.noProtection],
      [`AND(${c("protection")}="None",${c("kind")}="In transit")`, TEXT.bareTransit],
      [`${c("protection")}="None"`, TEXT.bareRest],
      [blank("mechanism"), TEXT.noMechanism],
      [
        enc(`OR(${blank("fips")},${c("fips")}="Not known",${c("fips")}="Not applicable")`),
        TEXT.noFips,
      ],
      [enc(`${c("fips")}="No"`), TEXT.notFips],
      [enc(blank("cert")), TEXT.noCert],
      [enc(`OR(${blank("keys")},${blank("keyStore")})`), TEXT.noKeys],
      [staleOf(c("reviewed")), TEXT.notReviewed],
    ],
    TEXT.complete,
  );
  const empty = ["id", "what", "mechanism"].map(blank).join(",");
  return `IF(AND(${empty}),"",${body})`;
}

/** The Network row's Check. */
export function netFormula(r) {
  const c = (k) => `${NCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const unset = (k) => `OR(${blank(k)},${c(k)}="Not known")`;
  const session = (cond) => `AND(OR(${c("kind")}="VPN",${c("kind")}="Remote access tool"),${cond})`;
  const body = chain(
    [
      [blank("id"), TEXT.noId],
      [blank("device"), TEXT.noDevice],
      [blank("kind"), TEXT.noNetKind],
      [unset("inbound"), TEXT.noInbound],
      [`${c("inbound")}="Allow all"`, TEXT.inAllow],
      [unset("outbound"), TEXT.noOutbound],
      [`AND(${c("outbound")}="Allow all",${blank("notes")})`, TEXT.outAllow],
      [
        `AND(OR(${c("inbound")}="Deny all",${c("outbound")}="Deny all"),${blank("rules")})`,
        TEXT.noRules,
      ],
      [`AND(${c("kind")}="VPN",${c("split")}<>"Off")`, TEXT.split],
      [
        session(`OR(NOT(ISNUMBER(${c("idle")})),${c("idle")}>${setting("idleMinutes")})`),
        TEXT.idle,
      ],
      [session(`${c("ends")}<>"Yes"`), TEXT.noEnd],
      [session(`${c("auth")}<>"Certificate-validated"`), TEXT.noAuth],
      [staleOf(c("reviewed")), TEXT.notReviewed],
    ],
    TEXT.complete,
  );
  const empty = ["id", "device", "kind"].map(blank).join(",");
  return `IF(AND(${empty}),"",${body})`;
}

/** The Collaborative devices row's Check. */
export function collabFormula(r) {
  const c = (k) => `${KCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const body = chain(
    [
      [blank("id"), TEXT.noId],
      [blank("device"), TEXT.noCollab],
      [blank("where"), TEXT.noWhere],
      [`OR(${blank("indicator")},${c("indicator")}="Not known")`, TEXT.noIndicator],
      [`${c("indicator")}="None"`, TEXT.indicatorNone],
      [`OR(${blank("remote")},${c("remote")}="Not known")`, TEXT.noRemote],
      [`${c("remote")}="Allowed"`, TEXT.remoteAllowed],
      [blank("how"), TEXT.noHow],
      [staleOf(c("reviewed")), TEXT.notReviewed],
    ],
    TEXT.complete,
  );
  const empty = ["id", "device", "where"].map(blank).join(",");
  return `IF(AND(${empty}),"",${body})`;
}

/** The Practices row's Check (rows are prefilled, so never blank). */
export function practiceFormula(r) {
  const c = (k) => `${PCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  return chain(
    [
      [blank("how"), TEXT.pNoHow],
      [blank("evidence"), TEXT.pNoEvidence],
      [blank("owner"), TEXT.pNoOwner],
      [staleOf(c("reviewed")), TEXT.notReviewed],
    ],
    TEXT.complete,
  );
}

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
}

/** A sheet of rows. `fixed` rows (Practices) prefill the `fixed` columns from `prefill`. */
function logSheet(columns, formula, count, rowsIn, cached, { numbers = [], prefill = null } = {}) {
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
          if (col.fixed && prefill) return cell(ref, prefill[n][col.key], S.wrap);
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
  const counts = columns
    .map((c, i) => (numbers.includes(c.key) ? span(i) : null))
    .filter(Boolean)
    .join(" ");
  const v = [
    ...columns.flatMap((c, i) => (c.list ? [listValidation(c.list, span(i), c.header)] : [])),
    `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Date" error="Enter a date, such as 2026-03-15." sqref="${dates}"><formula1>1</formula1></dataValidation>`,
    ...(counts
      ? [
          `<dataValidation type="whole" operator="greaterThanOrEqual" allowBlank="1" showErrorMessage="1" errorTitle="Minutes" error="Enter a whole number of minutes." sqref="${counts}"><formula1>0</formula1></dataValidation>`,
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
    `<col min="1" max="1" width="44" customWidth="1"/><col min="2" max="2" width="24" customWidth="1"/><col min="3" max="3" width="100" customWidth="1"/>`,
    "",
    {},
  );
}

// ---- Summary ----

const range = (sheet, col, last) => `'${sheet}'!$${col}$${FIRST}:$${col}$${last}`;
const cr = (k) => range(CRYPTO_SHEET, CCOL[k], CRYPTO_LAST);
const nr = (k) => range(NET_SHEET, NCOL[k], NET_LAST);
const kr = (k) => range(COLLAB_SHEET, KCOL[k], COLLAB_LAST);
const pr = (k) => range(PRACTICE_SHEET, PCOL[k], PRACTICE_LAST);

/** Summary lines: { key, label, value, style }. Addresses come from their order (SUMMARY). */
function lines() {
  const cn = (...t) => t.map((x) => `COUNTIF(${cr("check")},"${x}")`).join("+");
  const nn = (...t) => t.map((x) => `COUNTIF(${nr("check")},"${x}")`).join("+");
  const kn = (...t) => t.map((x) => `COUNTIF(${kr("check")},"${x}")`).join("+");
  const pn = (...t) => t.map((x) => `COUNTIF(${pr("check")},"${x}")`).join("+");
  const listed = (rng) => `COUNTIF(${rng},"?*")`;
  const T = TEXT;
  return [
    {
      key: "title",
      label: "System and communications protection: summary",
      value: "",
      style: S.title,
    },
    { key: "today", label: "Today", value: { f: "TODAY()" }, style: S.date },
    {
      key: "crypto",
      label: "Encryption rows listed",
      value: { f: listed(cr("check")) },
      style: S.int,
    },
    {
      key: "cui",
      label: "Holding CUI (or not known)",
      value: {
        f: `COUNTIFS(${cr("cui")},"Yes",${cr("check")},"?*")+COUNTIFS(${cr("cui")},"Not known",${cr("check")},"?*")`,
      },
      style: S.int,
    },
    {
      key: "bare",
      label: "CUI sent or stored with no protection (3.13.8, 3.13.16)",
      value: { f: cn(T.bareTransit, T.bareRest) },
      style: S.int,
    },
    {
      key: "notFips",
      label: "Encryption that is not FIPS-validated (3.13.11)",
      value: { f: cn(T.notFips) },
      style: S.int,
    },
    {
      key: "keys",
      label: "Keys with no manager or place recorded (3.13.10)",
      value: { f: cn(T.noKeys) },
      style: S.int,
    },
    {
      key: "net",
      label: "Network devices listed",
      value: { f: listed(nr("check")) },
      style: S.int,
    },
    {
      key: "inAllow",
      label: "Inbound traffic allowed by default (3.13.6)",
      value: { f: nn(T.inAllow) },
      style: S.int,
    },
    {
      key: "outAllow",
      label: "Outbound allowed by default with no reason written (3.13.6)",
      value: { f: nn(T.outAllow) },
      style: S.int,
    },
    {
      key: "split",
      label: "VPNs with split tunneling not off (3.13.7)",
      value: { f: nn(T.split) },
      style: S.int,
    },
    {
      key: "session",
      label: "Session timeout or end gaps (3.13.9)",
      value: { f: nn(T.idle, T.noEnd) },
      style: S.int,
    },
    {
      key: "auth",
      label: "Sessions not certificate-validated (3.13.15)",
      value: { f: nn(T.noAuth) },
      style: S.int,
    },
    {
      key: "collab",
      label: "Collaborative devices listed",
      value: { f: listed(kr("check")) },
      style: S.int,
    },
    {
      key: "remote",
      label: "Remote activation allowed or no in-use sign (3.13.12)",
      value: { f: kn(T.remoteAllowed, T.indicatorNone) },
      style: S.int,
    },
    {
      key: "practicesDone",
      label: `Practices complete (of ${PRACTICES.length})`,
      value: { f: pn(T.complete) },
      style: S.int,
    },
    {
      key: "practicesOpen",
      label: "Practices not yet written",
      value: { f: pn(T.pNoHow) },
      style: S.int,
    },
    {
      key: "stale",
      label: "Rows not reviewed within the Settings period",
      value: {
        f: `${cn(T.notReviewed)}+${nn(T.notReviewed)}+${kn(T.notReviewed)}+${pn(T.notReviewed)}`,
      },
      style: S.int,
    },
    {
      key: "other",
      label: "Other gaps (a missing detail on a row)",
      value: {
        f: [
          cn(
            T.noId,
            T.noWhat,
            T.noKind,
            T.noCui,
            T.noProtection,
            T.noMechanism,
            T.noFips,
            T.noCert,
          ),
          nn(T.noId, T.noDevice, T.noNetKind, T.noInbound, T.noOutbound, T.noRules),
          kn(T.noId, T.noCollab, T.noWhere, T.noIndicator, T.noRemote, T.noHow),
          pn(T.pNoEvidence, T.pNoOwner),
        ].join("+"),
      },
      style: S.int,
    },
    {
      key: "settings",
      label: "Settings approved",
      value: { f: `IF(TRIM(${setting("approvedBy")})="","No","Yes")` },
      style: S.text,
    },
    { key: "verdict", label: "What an assessor would ask about first", value: null, style: S.bold },
    { key: "gap", label: "", value: "", style: S.text },
    {
      key: "note",
      label: `Evidence for NIST SP 800-171 ${NIST_IDS.join(", ")} at CMMC Level 2 (3.13.1 and 3.13.5 are in the external systems and boundary template). The inactivity period, the review period and flagging outbound allow-all are our defaults, not a rule; SP 800-171 sets no form, frequency or retention period. General information, not legal advice or a certification. Not affiliated with DoD or NIST.`,
      value: "",
      style: S.note,
    },
  ];
}

/** Summary cell of each line, by key ("B3"). */
export const SUMMARY = Object.fromEntries(lines().map((l, i) => [l.key, `B${i + 1}`]));

function verdictFormula() {
  const s = SUMMARY;
  const steps = [
    [
      `${s.crypto}+${s.net}+${s.collab}=0`,
      "Nothing listed yet: start with where CUI is sent and stored, and the firewall",
    ],
    [`${s.bare}>0`, "CUI sent or stored with no protection"],
    [`${s.inAllow}>0`, "A firewall that allows inbound traffic by default"],
    [`${s.notFips}>0`, "Encryption of CUI that is not FIPS-validated"],
    [`${s.split}>0`, "A VPN with split tunneling not turned off"],
    [
      `${s.practicesOpen}>0`,
      "Practices not yet written (design, admin separation, shared resources, mobile code, VoIP)",
    ],
    [
      `${s.remote}>0`,
      "Cameras or microphones that can be turned on remotely or show no sign of use",
    ],
    [
      `${s.session}+${s.auth}>0`,
      "VPN or remote access sessions that do not time out, end or validate",
    ],
    [`${s.keys}+${s.outAllow}+${s.other}>0`, "Rows missing a detail"],
    [`${s.stale}>0`, "Rows nobody has reviewed in a while"],
    [`${s.settings}="No"`, "Settings not approved yet"],
  ];
  return steps.reduceRight((acc, [c, t]) => `IF(${c},"${t}",${acc})`, `"Nothing open today"`);
}

/** Summary lines as [label, value or formula, style] (tests read the labels). */
export function summaryLines() {
  return lines().map((l) => [
    l.label,
    l.key === "verdict" ? { f: verdictFormula() } : l.value,
    l.style,
  ]);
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
    `<col min="1" max="1" width="64" customWidth="1"/><col min="2" max="2" width="70" customWidth="1"/>`,
    "",
    {},
  );
}

// ---- Read me ----

/** The SP 800-171A objectives for NIST_IDS, from apps/cmmc's extracted official text. */
export function objectives() {
  return NIST_IDS.flatMap((id) => {
    const req = official.level2.find((x) => x.nistId === id);
    if (!req) throw new Error(`official-text.json has no ${id}`);
    return req.objectives.map((o) => ({ nistId: id, text: o }));
  });
}

const P = (id) => `Practices: the ${id} row`;
/** Which sheet shows each objective, in objectives() order. */
export const WHERE = [
  `${P("3.13.2")}, the architectural designs you name.`,
  `${P("3.13.2")}, the software development techniques you name, or that you write no software.`,
  `${P("3.13.2")}, the engineering principles you name.`,
  `${P("3.13.2")}, how a new system or change is checked against those designs.`,
  `${P("3.13.2")}, how software you write follows those techniques.`,
  `${P("3.13.2")}, how a new system or change is checked against those principles.`,
  `${P("3.13.3")}, the everyday functions you name.`,
  `${P("3.13.3")}, the management functions you name.`,
  `${P("3.13.3")}, how the two are kept apart, with its evidence.`,
  `${P("3.13.4")}, the settings that clear shared resources, with their evidence.`,
  "Network: Default for inbound and outbound traffic Deny all on each firewall row.",
  "Network: Exceptions listed in, on each row that denies by default.",
  "Network: Split tunneling Off on every VPN row.",
  "Encryption: the Mechanism on each In transit row protected by Encryption.",
  "Encryption: the safeguard on each In transit row protected by a Physical safeguard.",
  "Encryption: Protection on every In transit row that holds CUI.",
  "Settings: the network session inactivity period.",
  "Network: Connection ends with the session, Yes on every VPN and remote access row.",
  "Network: Idle timeout at or under the Settings period on every VPN and remote access row.",
  "Encryption: Keys held and managed by, on every row protected by Encryption.",
  "Encryption: Where keys or recovery keys are kept, and Last reviewed on, on every row protected by Encryption.",
  "Encryption: FIPS-validated Yes and the CMVP certificate on every Encryption row that holds CUI.",
  "Collaborative devices: one row per camera, microphone and room device.",
  "Collaborative devices: In-use indicator on every row.",
  "Collaborative devices: Remote activation Blocked, and how, on every row.",
  `${P("3.13.13")}, how mobile code is controlled.`,
  `${P("3.13.13")}, how its use is monitored.`,
  `${P("3.13.14")}, how VoIP is controlled.`,
  `${P("3.13.14")}, how its use is monitored.`,
  "Network: Session authenticity Certificate-validated on every VPN and remote access row.",
  "Encryption: Protection on every At rest row that holds CUI.",
];

export const READ_ME = [
  "System and communications protection: how to use it",
  `Evidence for the CMMC Level 2 system and communications protection requirements NIST SP 800-171 ${NIST_IDS.join(", ")}. The other two in the family, 3.13.1 and 3.13.5 (boundaries and public subnetworks), are in the free external systems and boundary template. Shaded cells are yours; the Check columns are worked out as you type.`,
  "Settings: the network session inactivity period (3.13.9 asks you to define one) and how often each row is looked at again. Change the numbers; every Check follows.",
  "Encryption: one row per place CUI is sent or stored, in transit or at rest. Record its protection, the mechanism, whether it is FIPS-validated with the certificate number, and who manages the keys and where they are kept.",
  "Network: one row per firewall or router, VPN, Wi-Fi and remote access tool. Record the default for inbound and outbound traffic and where the allowed exceptions are listed, split tunneling for a VPN, and for VPN and remote access the idle timeout, whether the connection ends with the session, and whether sessions are certificate-validated.",
  "Collaborative devices: every webcam, built-in camera and microphone, speakerphone and room display, how people present can tell it is on, and that it cannot be turned on remotely.",
  "Practices: five prefilled rows for the requirements answered by a written practice (3.13.2, 3.13.3, 3.13.4, 3.13.13, 3.13.14). Write how you do it, the evidence and its owner.",
  `FIPS: 3.13.11 asks that cryptography protecting CUI be FIPS-validated. Encryption marked No or Not known is flagged. More on reading a CMVP certificate: https://marisstella.app/cmmc${FIPS_PATH}`,
  "Our reading, not a rule: outbound traffic allowed by default is flagged unless the Notes say why; the inactivity period and the review period are our defaults. Change them in your policy.",
  "How long to keep this file is yours to set in your policy: SP 800-171 names no period.",
  `Moving to ${SHORT_NAME}: attach this file as evidence on the SC requirements. Every file is hashed with SHA-256 as it arrives.`,
  `General information, not legal advice or a certification. Not affiliated with DoD or NIST. Free template from https://marisstella.app/cmmc${SC_PATH}`,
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
  for (const [sheet, columns] of [
    [CRYPTO_SHEET, CRYPTO_COLUMNS],
    [NET_SHEET, NET_COLUMNS],
    [COLLAB_SHEET, COLLAB_COLUMNS],
    [PRACTICE_SHEET, PRACTICE_COLUMNS],
  ]) {
    at += 2;
    rows.push(row(at, [cell(`A${at}`, `Columns of the ${sheet} sheet`, S.bold)]));
    for (const c of columns) {
      at += 1;
      rows.push(row(at, [cell(`A${at}`, `${c.header}: ${c.about}`, S.wrap)]));
    }
  }
  return sheetXml(rows, `<col min="1" max="1" width="140" customWidth="1"/>`, "", {});
}

export const SHEETS = [
  SETTINGS_SHEET,
  CRYPTO_SHEET,
  NET_SHEET,
  COLLAB_SHEET,
  PRACTICE_SHEET,
  "Summary",
  "Read me",
];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const filterName = (i, sheet, columns, last) =>
  `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${xml(`'${sheet}'!$A$1:$${letter(columns.length - 1)}$${last}`)}</definedName>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="1"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames>${filterName(1, CRYPTO_SHEET, CRYPTO_COLUMNS, CRYPTO_LAST)}${filterName(2, NET_SHEET, NET_COLUMNS, NET_LAST)}${filterName(3, COLLAB_SHEET, COLLAB_COLUMNS, COLLAB_LAST)}${filterName(4, PRACTICE_SHEET, PRACTICE_COLUMNS, PRACTICE_LAST)}</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `crypto`, `network`, `collab` (tests): rows keyed by column keys (dates as
 * Excel day numbers); `practices`: inputs for the prefilled rows, in PRACTICES order; `settings`:
 * Settings values keyed by SETTINGS key. `cached` (default true) writes an empty cached result in
 * every Check cell; tests pass false so LibreOffice calculates every cell. The published file is blank.
 */
export function buildScWorkbook({
  crypto = [],
  network = [],
  collab = [],
  practices = [],
  settings = {},
  cached = true,
} = {}) {
  if (crypto.length > CRYPTO_ROWS) throw new Error(`at most ${CRYPTO_ROWS} encryption rows`);
  if (network.length > NET_ROWS) throw new Error(`at most ${NET_ROWS} network rows`);
  if (collab.length > COLLAB_ROWS) throw new Error(`at most ${COLLAB_ROWS} collaborative devices`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", settingsSheet(settings)],
    [
      "xl/worksheets/sheet2.xml",
      logSheet(CRYPTO_COLUMNS, cryptoFormula, CRYPTO_ROWS, crypto, cached),
    ],
    [
      "xl/worksheets/sheet3.xml",
      logSheet(NET_COLUMNS, netFormula, NET_ROWS, network, cached, { numbers: ["idle"] }),
    ],
    [
      "xl/worksheets/sheet4.xml",
      logSheet(COLLAB_COLUMNS, collabFormula, COLLAB_ROWS, collab, cached),
    ],
    [
      "xl/worksheets/sheet5.xml",
      logSheet(PRACTICE_COLUMNS, practiceFormula, PRACTICES.length, practices, cached, {
        prefill: PRACTICES,
      }),
    ],
    ["xl/worksheets/sheet6.xml", summarySheet()],
    ["xl/worksheets/sheet7.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/**
 * @param {{ cite: (id: string, text?: string) => string, statusBox: () => string,
 *   sourcesList: (ids: string[]) => string, cta: string }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function scProtectionPage({ cite, statusBox, sourcesList, cta }) {
  const obj = objectives();
  const byId = new Map(requirementEntries().map((r) => [r.nistId, r]));
  const reqs = NIST_IDS.map((id) => byId.get(id));
  const points = reqs.reduce((a, r) => a + r.weight, 0);
  const notPoam = reqs.filter((r) => r.poam.status !== "yes");
  const faq = [
    {
      q: "Does CMMC require a deny-all firewall?",
      a: "3.13.6 asks that network traffic is denied by default and allowed by exception, and it is worth 5 points that cannot sit on a POA&amp;M. Many small business firewalls deny unsolicited inbound traffic out of the box; the evidence is that default plus a written list of what is allowed. Outbound is where shops usually allow everything: the template flags it and lets you write why in the Notes, because SP 800-171A's objectives do not split inbound from outbound and how strictly an assessor reads outbound is not settled by the text.",
    },
    {
      q: "What is split tunneling and do we have to turn it off?",
      a: "Split tunneling is a VPN set so that some traffic goes through the tunnel to the shop while the laptop also reaches the internet directly. 3.13.7 asks that remote devices are prevented from doing both at once, so on a VPN that reaches CUI it is turned off (full tunnel). It is a 1-point requirement.",
    },
    {
      q: "Is TLS email encryption enough for CUI?",
      a: `3.13.8 asks for cryptographic mechanisms against disclosure of CUI in transit, and 3.13.11 that the cryptography be FIPS-validated. TLS between mail servers protects the hop it covers, so record which service sends CUI, whether its module is FIPS-validated and the certificate number. See <a href="${FIPS_PATH}">FIPS-validated encryption for CMMC</a> for how to read a certificate. We do not name a service as meeting the rule.`,
    },
    {
      q: "Do webcams count for CMMC?",
      a: "Yes. 3.13.12 asks that collaborative computing devices, such as cameras, microphones and conference room systems, cannot be turned on remotely and show people present that they are in use. A laptop camera with a light that cannot be bypassed, and auto-answer turned off on room systems, are the usual answers.",
    },
    {
      q: "What is mobile code?",
      a: "Code that travels to a computer and runs there: Office macros, scripts in PDFs and web pages, Java. 3.13.13 asks that its use is controlled and monitored, which for a small shop usually means blocking macros from the internet, allowing only signed ones, and letting the antivirus or endpoint tool alert on scripts.",
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, COUNTIF, COUNTIFS, EDATE), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: SC_PATH,
    kind: "faq",
    title: `Free CMMC system and communications protection template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free CMMC SC template: encryption in transit and at rest, FIPS, keys, firewall deny-all, split tunneling, session timeouts and webcams for NIST 800-171 3.13.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free CMMC system and communications protection template</h1>
<p class="lead">Where CUI is sent and stored and how it is encrypted, the firewall's defaults, the VPN's split
tunneling and timeouts, the webcams, and the written practices for the rest, in Excel: the record for ${reqs.length}
of the 16 system and communications protection (SC) requirements in ${cite("nist-800-171r2", "NIST SP 800-171 Rev. 2")}.
No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${SC_FILE}" download>Download the SC template (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
${statusBox()}
<p>Together these ${reqs.length} requirements are worth ${points} points of the SPRS score, and ${notPoam.length} of
them (${notPoam.map((r) => r.nistId).join(", ")}) cannot be left open on a POA&amp;M. The other two SC requirements,
3.13.1 (boundaries) and 3.13.5 (public subnetworks), are in the free
<a href="/cmmc-external-systems-boundary-template">external systems and boundary template</a>.</p>
<h2>What is in it</h2>
<ul>
  <li><strong>Settings:</strong> the network session inactivity period 3.13.9 asks you to define (${SETTINGS[0].value}
  minutes, our default) and how often every row is looked at again (${SETTINGS[1].value} months, ours).</li>
  <li><strong>Encryption:</strong> ${CRYPTO_ROWS} rows, one per place CUI is sent or stored: in transit or at rest, its
  protection (encryption or a physical safeguard), the mechanism, whether it is FIPS-validated and the CMVP certificate,
  and who manages the keys and where they are kept.</li>
  <li><strong>Network:</strong> ${NET_ROWS} rows, one per firewall, VPN, Wi-Fi or remote access tool: the inbound and
  outbound defaults and where the exceptions are listed, split tunneling, idle timeout, whether the connection ends with
  the session, and certificate-validated sessions.</li>
  <li><strong>Collaborative devices:</strong> ${COLLAB_ROWS} rows for webcams, microphones, speakerphones and room
  displays, with the in-use sign and remote activation blocked.</li>
  <li><strong>Practices:</strong> one prefilled row each for ${PRACTICES.map((p) => p.nistId).join(", ")}, with a prompt
  for what to write, the evidence and its owner.</li>
  <li><strong>Summary</strong> and <strong>Read me:</strong> what is open and the first thing an assessor would ask about;
  each of the ${obj.length} assessment objectives and where the file shows it, then every column.</li>
</ul>
<h2>Checks on each row</h2>
<p><strong>CUI sent or stored with no protection</strong> (3.13.8, 3.13.16), <strong>encryption that is not
FIPS-validated</strong> or has no certificate number (3.13.11), <strong>keys with no manager</strong> (3.13.10),
<strong>inbound traffic allowed by default</strong> or no list of exceptions (3.13.6), a <strong>VPN with split
tunneling</strong> not recorded as off (3.13.7), an <strong>idle timeout longer than your setting</strong> or a
connection that outlives the session (3.13.9), <strong>sessions not certificate-validated</strong> (3.13.15), and a
<strong>camera or microphone that can be turned on remotely</strong> or shows no sign of use (3.13.12).</p>
<p>Three are our reading, not a rule: outbound traffic allowed by default is flagged until the Notes say why; the
inactivity period is ${SETTINGS[0].value} minutes; and a row not reviewed in ${SETTINGS[1].value} months is flagged.
Change both numbers on the Settings sheet.</p>
<h2>The requirements it covers</h2>
<table>
<thead><tr><th>Requirement</th><th>What it asks</th><th>Points</th><th>On a POA&amp;M?</th></tr></thead>
<tbody>
${reqs.map((r) => `<tr><td><a href="${r.path}">${r.code}</a></td><td>${xml(r.text)}</td><td>${r.weight}</td><td>${r.poam.status === "yes" ? "Yes" : "No"}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>What a self-assessment checks</h2>
<p>The assessment objectives in ${cite("nist-800-171a", "NIST SP 800-171A")}, and where this file answers each:</p>
<table>
<thead><tr><th>Requirement</th><th>Objective</th><th>Where it shows</th></tr></thead>
<tbody>
${obj.map((o, i) => `<tr><td>${o.nistId}</td><td>${xml(o.text.charAt(0).toUpperCase() + o.text.slice(1))}</td><td>${xml(WHERE[i])}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>What a small shop usually misses</h2>
<p>Our reading, not a rule:</p>
<ul>
  <li><strong>Backups.</strong> The server's disks are encrypted, the backup drive in the owner's truck is not. Backups
  get their own at rest row.</li>
  <li><strong>"Encrypted" is not "FIPS-validated".</strong> Most tools encrypt; 3.13.11 asks for a validated module.
  Write the certificate number down while you are looking.</li>
  <li><strong>The remote support tool.</strong> The machine builder's or IT provider's remote tool is a session into the
  shop too: it gets a Network row with its timeout and how sessions are validated.</li>
  <li><strong>The conference room.</strong> A room system with auto-answer on can be joined from outside. Turn
  auto-answer off and record it.</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} tracks the 110 Level 2 requirements with the evidence attached to each: attach this workbook to the
SC requirements and it is hashed with SHA-256 as it arrives (the <a href="/cmmc-artifact-hashing">artifact hash
list</a>), beside the SSP and the score. Phones and tablets go on the free
<a href="/cmmc-mobile-device-policy-template">mobile device register</a>; baselines and allowed ports on the free
<a href="/cmmc-configuration-management-template">configuration management template</a>.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not legal advice or a certification. 32 CFR part 170, DFARS 252.204-7012 and your
contract govern. Not affiliated with DoD or NIST.</p>
${sourcesList(["nist-800-171r2", "nist-800-171a", "nist-cmvp"])}
${cta}`,
  };
}
