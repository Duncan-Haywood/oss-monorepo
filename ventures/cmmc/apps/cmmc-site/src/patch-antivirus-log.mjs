// Free CMMC patch and antivirus log template (.xlsx), built with the site (nothing committed): the record a
// small shop keeps for the four CMMC Level 1 System and Information Integrity requirements:
// SI.L1-b.1.xii (FAR 52.204-21(b)(1)(xii): identify, report and correct flaws in a timely manner),
// SI.L1-b.1.xiii ((b)(1)(xiii): malicious code protection at appropriate locations), SI.L1-b.1.xiv
// ((b)(1)(xiv): update it when new releases are available) and SI.L1-b.1.xv ((b)(1)(xv): periodic scans
// and real-time scans of files from external sources). At Level 2 these are NIST SP 800-171 3.14.1,
// 3.14.2, 3.14.4 and 3.14.5. Since 2026-12-03 it also covers the one Level 2 System and Information
// Integrity requirement about watching the outside world: 3.14.3 (monitor system security alerts and
// advisories and take action in response), which has no Level 1 counterpart.
//
// Four record sheets and a Settings sheet:
// - "Flaws": one row per flaw or missing update (a vendor patch, an advisory, a scan finding), with the
//   date it was released, identified, reported and corrected, a worked-out Fix by (identified + the
//   Settings window for its severity) and a Check (past its fix-by date, not reported, identified,
//   reported or corrected later than the Settings time frames).
// - "Protection": every device and location that has, or should have, malicious code protection
//   (computers, servers, email, cloud file storage, the gateway), with real-time scanning, automatic
//   updates, when the definitions last updated and the last full scan, and a Check.
// - "Alerts" (3.14.3): one row per security alert or advisory received (a CISA advisory, a vendor's security
//   bulletin, a note from the IT provider or the prime), whether it applies, the response chosen from a fixed
//   list (the response actions 3.14.3[a] asks to be identified), a worked-out Act by (received + the Settings
//   days) and a Check. An alert that needs a patch goes on to the Flaws sheet as well.
// - "Sources" (3.14.3[b]): where alerts come from and how each is watched (a subscription, checked by hand,
//   passed on by the IT provider), with the last check or alert, and a Check that flags one read by hand and
//   not checked within the Settings days, or a subscription gone quiet.
// - "Settings": the time frames SP 800-171A asks the shop to specify (3.14.1[a], [c], [e]) and the scan
//   frequency it asks to be defined (3.14.5[a]). The numbers are our defaults, not a rule; the fix
//   windows are the same defaults as the risk assessment template's (risk-assessment.mjs DEFAULTS).
// A Summary counts what is open, and the Read me maps each of the twelve SP 800-171A objectives (taken
// from level1Requirements(), which reads apps/cmmc's official-text.json and reads FCI for CUI) to the
// sheet that shows it.
//
// No app import (the workspace keeps the file as evidence on the four requirements, hashed on arrival);
// test/patch-antivirus-log.test.mjs recalculates it in LibreOffice.
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { level1Requirements } from "./level1-requirements.mjs";
import { level2Requirements } from "./level2-requirements.mjs";
import { DEFAULTS as RISK_DEFAULTS, SEVERITIES } from "./risk-assessment.mjs";
import { SHORT_NAME } from "./site.mjs";

export const PATCH_LOG_PATH = "/cmmc-patch-and-antivirus-log-template";
export const PATCH_LOG_FILE = "cmmc-patch-and-antivirus-log-template.xlsx";
export const FLAW_SHEET = "Flaws";
export const PROTECTION_SHEET = "Protection";
export const ALERT_SHEET = "Alerts";
export const SOURCE_SHEET = "Sources";
export const SETTINGS_SHEET = "Settings";
export const FLAW_ROWS = 500;
export const PROTECTION_ROWS = 200;
export const FIRST = 2;
export const LAST_FLAW = FIRST + FLAW_ROWS - 1;
export const LAST_PROTECTION = FIRST + PROTECTION_ROWS - 1;
export const ALERT_ROWS = 300;
export const SOURCE_ROWS = 50;
export const LAST_ALERT = FIRST + ALERT_ROWS - 1;
export const LAST_SOURCE = FIRST + SOURCE_ROWS - 1;
/** The Level 1 requirements this file is evidence for. */
export const REQUIREMENTS = ["SI.L1-b.1.xii", "SI.L1-b.1.xiii", "SI.L1-b.1.xiv", "SI.L1-b.1.xv"];
/** Their Level 2 counterparts. */
export const NIST_IDS = ["3.14.1", "3.14.2", "3.14.4", "3.14.5"];
/** Level 2 only (no FAR 52.204-21 counterpart): security alerts and advisories, the Alerts and Sources sheets. */
export const ALERT_IDS = ["3.14.3"];
/** Every Level 2 requirement this file is evidence for. */
export const TEMPLATE_IDS = [...NIST_IDS, ...ALERT_IDS].sort((a, b) =>
  a.localeCompare(b, "en", { numeric: true }),
);

/** The template's defaults (ours, not a rule): the user changes them on the Settings sheet. */
export const DEFAULTS = {
  identifyDays: 14,
  reportDays: 3,
  fixDays: RISK_DEFAULTS.fixDays,
  scanDays: 7,
  definitionDays: 3,
  actDays: 7,
  sourceCheckDays: 7,
  quietDays: 60,
};

export { SEVERITIES };
export const YES_NO = ["Yes", "No"];
export const FLAW_SOURCES = [
  "Vendor update or advisory",
  "Automatic update notice",
  "Vulnerability scan",
  "IT provider",
  "Other",
];
export const FIXES = [
  "Update installed",
  "Upgraded to a supported version",
  "Setting changed",
  "Removed or retired",
  "Other (see Notes)",
];
export const LOCATION_TYPES = [
  "Laptop",
  "Desktop",
  "Server",
  "Shop-floor PC",
  "Phone or tablet",
  "Email",
  "Cloud file storage",
  "Web or network gateway",
  "Other",
];
/** Locations that scan what passes through them rather than a disk: no full-scan checks. */
export const PASS_THROUGH = ["Email", "Cloud file storage", "Web or network gateway"];
export const APPLIES = ["Yes", "No", "Not sure"];
export const ALERT_SOURCES = [
  "CISA advisory or KEV list",
  "Vendor security bulletin",
  "IT provider",
  "Customer or prime",
  "Industry group or news",
  "Other",
];
/** The response actions 3.14.3[a] asks to be identified: the Response column offers only these. */
export const RESPONSES = [
  "Patch or update (also on Flaws)",
  "Change a setting or block it",
  "Watch for signs of it",
  "Warn staff",
  "Pass to the IT provider",
  "Other (see Notes)",
];
export const SOURCE_HOW = [
  "Subscribed (email or feed)",
  "Checked by hand",
  "Passed on by IT provider",
];
export const BY_HAND = "Checked by hand";
/** What to type in Protection when a device cannot run any. */
export const NONE = "None";

const letter = (i) => String.fromCharCode(65 + i);

// ---- Settings (fixed cells, read by every formula) ----

/** Settings rows: [key, label, default]. Row n+2 holds entry n; the value is in column B. */
export const SETTINGS_ROWS = [
  [
    "identifyDays",
    "Identify a flaw within (days of the vendor releasing its fix or advisory)",
    DEFAULTS.identifyDays,
  ],
  [
    "reportDays",
    "Report a flaw to whoever corrects it within (days of identifying it)",
    DEFAULTS.reportDays,
  ],
  ...SEVERITIES.map((s) => [
    `fix${s}`,
    `Correct a ${s} flaw within (days of identifying it)`,
    DEFAULTS.fixDays[s],
  ]),
  ["scanDays", "Run a full malicious code scan every (days)", DEFAULTS.scanDays],
  [
    "definitionDays",
    "Malicious code definitions are out of date after (days)",
    DEFAULTS.definitionDays,
  ],
  [
    "actDays",
    "Act on a security alert that applies within (days of receiving it)",
    DEFAULTS.actDays,
  ],
  [
    "sourceCheckDays",
    "Check an alert source you read by hand at least every (days)",
    DEFAULTS.sourceCheckDays,
  ],
  [
    "quietDays",
    "A subscribed alert source has gone quiet after (days with nothing received)",
    DEFAULTS.quietDays,
  ],
];
export const SET = Object.fromEntries(
  SETTINGS_ROWS.map(([k], i) => [k, `'${SETTINGS_SHEET}'!$B$${i + 2}`]),
);

function settingsSheet() {
  const rows = [
    row(1, [cell("A1", "Settings: your specified time frames and scan frequency", S.title)]),
    ...SETTINGS_ROWS.map(([, label, v], i) =>
      row(i + 2, [cell(`A${i + 2}`, label, S.bold), cell(`B${i + 2}`, v, S.input)]),
    ),
  ];
  const n = SETTINGS_ROWS.length + 3;
  rows.push(
    row(n, [
      cell(
        `A${n}`,
        "NIST SP 800-171A asks you to specify the time within which flaws are identified, reported and corrected, and to define how often you scan for malicious code; these cells are where you do, and every Check and the Summary follow them. The numbers filled in are our defaults, not a rule: FAR 52.204-21 says only 'in a timely manner', and SP 800-171 and 800-171A set no number of days. The three alert rows (3.14.3, Level 2) are our defaults too: 3.14.3 asks that alerts are monitored and acted on, with no number of days. Put the same numbers in your patching and malicious code policy.",
        S.note,
      ),
    ]),
  );
  return sheetXml(
    rows,
    `<col min="1" max="1" width="70" customWidth="1"/><col min="2" max="2" width="14" customWidth="1"/>`,
    "",
    {
      validation: `<dataValidations count="1"><dataValidation type="whole" operator="greaterThan" allowBlank="0" showErrorMessage="1" errorTitle="Number" error="Enter a whole number greater than 0." sqref="B2:B${SETTINGS_ROWS.length + 1}"><formula1>0</formula1></dataValidation></dataValidations>`,
    },
  );
}

// ---- columns ----

/** Flaws columns. `calc`: worked out; `check`: the row's Check. */
export const FLAW_COLUMNS = [
  {
    key: "flaw",
    header: "Flaw or update",
    width: 28,
    about:
      "What needs fixing: the update's name or number (Windows cumulative update, the CAM software's new release), the advisory, or the scan finding.",
  },
  {
    key: "system",
    header: "Systems affected",
    width: 22,
    about:
      "Which computers, servers, network devices or programs it affects: all office PCs, the file server, the firewall, the ERP.",
  },
  {
    key: "source",
    header: "Found through",
    width: 18,
    list: FLAW_SOURCES,
    about:
      "How you learned of it: the vendor's update or advisory, an automatic update notice, a vulnerability scan, your IT provider, or Other.",
  },
  {
    key: "severity",
    header: "Severity",
    width: 10,
    list: SEVERITIES,
    about:
      "Critical, High, Medium or Low: the vendor's or the scanner's rating, raised if the system holds contract information or faces the internet. It picks the fix window on the Settings sheet.",
  },
  {
    key: "released",
    header: "Released on",
    width: 12,
    date: true,
    about:
      "The date the vendor published the fix or advisory, if you know it. The Check compares it with the date you identified the flaw.",
  },
  {
    key: "identified",
    header: "Identified on",
    width: 12,
    date: true,
    about: "The date you or your IT provider learned it applies to your systems.",
  },
  {
    key: "reportedTo",
    header: "Reported to",
    width: 16,
    about:
      "Who was told so it gets fixed: the owner, the IT provider, the software vendor. Write 'Fixed it myself' when the person who found it corrected it.",
  },
  {
    key: "reported",
    header: "Reported on",
    width: 12,
    date: true,
    about: "The date they were told (the date identified when you fixed it yourself).",
  },
  {
    key: "corrected",
    header: "Corrected on",
    width: 12,
    date: true,
    about:
      "The date the update was installed on every affected system, or the fix was otherwise made.",
  },
  {
    key: "how",
    header: "How corrected",
    width: 18,
    list: FIXES,
    about:
      "Update installed, upgraded to a supported version, a setting changed, the system removed or retired, or Other with a note.",
  },
  {
    key: "fixBy",
    header: "Fix by",
    width: 12,
    date: true,
    calc: true,
    about: "Worked out: the date identified plus the Settings window for its severity.",
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about:
      "Worked out: the first gap on the row, Corrected in time, or Open, within its time frame.",
  },
  {
    key: "notes",
    header: "Notes",
    width: 28,
    wrap: true,
    about:
      "Anything else: a system that could not take the update and what was done instead, the ticket number from the IT provider.",
  },
];

/** Protection columns. */
export const PROTECTION_COLUMNS = [
  {
    key: "location",
    header: "Device or location",
    width: 22,
    about:
      "A name you can find it by: the front office PC, the file server, Microsoft 365 email, the CAM workstation, the firewall.",
  },
  {
    key: "type",
    header: "Type",
    width: 18,
    list: LOCATION_TYPES,
    about: `What it is. ${PASS_THROUGH.join(", ")} scan what passes through them, so the full-scan columns do not apply to them.`,
  },
  {
    key: "product",
    header: "Protection",
    width: 22,
    about: `The antivirus or endpoint protection product, or the service's own filtering (Microsoft Defender Antivirus, the email provider's malware filter). Type ${NONE} for a device that cannot run any, and say why in Notes.`,
  },
  {
    key: "realtime",
    header: "Real-time scanning on",
    width: 12,
    list: YES_NO,
    about: "Yes when files are scanned as they are downloaded, opened or run.",
  },
  {
    key: "autoUpdate",
    header: "Updates automatically",
    width: 12,
    list: YES_NO,
    about: "Yes when the product installs new definitions and new versions by itself.",
  },
  {
    key: "updated",
    header: "Definitions last updated",
    width: 13,
    date: true,
    about:
      "The date shown in the product for its last definition (signature) update. The Check flags one older than the Settings days.",
  },
  {
    key: "scheduled",
    header: "Scheduled full scan",
    width: 12,
    list: YES_NO,
    about: "Yes when a full scan is set to run on a schedule.",
  },
  {
    key: "lastScan",
    header: "Last full scan",
    width: 12,
    date: true,
    about:
      "The date of the last completed full scan. The Check flags one older than the Settings interval.",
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
      "Anything else. For a machine controller that cannot run antivirus: why, and how it is kept apart (its own network, no internet, USB sticks scanned first).",
  },
];

/** Alerts columns (3.14.3). */
export const ALERT_COLUMNS = [
  {
    key: "alert",
    header: "Alert or advisory",
    width: 30,
    about:
      "What it says, in a few words, with its number if it has one: the CISA advisory, the firewall maker's security bulletin, the IT provider's warning about a phishing wave.",
  },
  {
    key: "source",
    header: "From",
    width: 18,
    list: ALERT_SOURCES,
    about:
      "Where it came from: a CISA advisory or the Known Exploited Vulnerabilities list, a vendor's security bulletin, your IT provider, a customer or prime, an industry group or the news.",
  },
  {
    key: "received",
    header: "Received on",
    width: 12,
    date: true,
    about: "The date it reached you or you read it.",
  },
  {
    key: "applies",
    header: "Applies to us",
    width: 10,
    list: APPLIES,
    about:
      "Yes, No or Not sure. No closes the row: say why in Notes if it is not obvious. Not sure is treated as Yes until you find out.",
  },
  {
    key: "systems",
    header: "Systems affected",
    width: 20,
    about: "Which of your computers, devices, programs or services it is about.",
  },
  {
    key: "response",
    header: "Response",
    width: 22,
    list: RESPONSES,
    about: `What you decided to do, from your list of response actions: ${RESPONSES.join("; ")}. A patch or update also goes on the Flaws sheet, where its fix-by date is tracked.`,
  },
  {
    key: "actBy",
    header: "Act by",
    width: 12,
    date: true,
    calc: true,
    about: "Worked out: the date received plus the Settings days, unless it does not apply.",
  },
  {
    key: "done",
    header: "Action taken on",
    width: 12,
    date: true,
    about:
      "The date the response was carried out (for a patch, the date it went on the Flaws sheet).",
  },
  {
    key: "by",
    header: "Done by",
    width: 14,
    about: "Who did it: the owner, the office manager, the IT provider.",
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about:
      "Worked out: the first gap on the row, Acted on in time, Does not apply, or Open, within its time frame.",
  },
  {
    key: "notes",
    header: "Notes",
    width: 28,
    wrap: true,
    about: "Anything else: why it does not apply, the ticket number, what was blocked.",
  },
];

/** Sources columns (3.14.3[b]). */
export const SOURCE_COLUMNS = [
  {
    key: "source",
    header: "Alert source",
    width: 28,
    about:
      "Where security alerts and advisories come from: CISA's advisories or its Known Exploited Vulnerabilities list, each vendor whose products you run (the firewall, Microsoft, the CAM and ERP software), your IT provider, your prime's supplier notices.",
  },
  {
    key: "covers",
    header: "Covers",
    width: 24,
    about: "Which of your systems or products it tells you about.",
  },
  {
    key: "how",
    header: "How it reaches you",
    width: 18,
    list: SOURCE_HOW,
    about: `${SOURCE_HOW.join(", ")}. A source ${BY_HAND.toLowerCase()} has to be looked at on a schedule; the Check holds it to the Settings days.`,
  },
  {
    key: "who",
    header: "Watched by",
    width: 16,
    about: "Who reads it and logs what applies on the Alerts sheet.",
  },
  {
    key: "last",
    header: "Last checked or alert received",
    width: 14,
    date: true,
    about:
      "The date you last looked at it, or the date of the last alert from it. A subscription with nothing for a long time may have stopped arriving.",
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first gap on the row, or Being watched.",
  },
  {
    key: "notes",
    header: "Notes",
    width: 28,
    wrap: true,
    about: "Anything else: the address the emails go to, the page you check.",
  },
];

const colMap = (cols) => Object.fromEntries(cols.map((c, i) => [c.key, letter(i)]));
export const FCOL = colMap(FLAW_COLUMNS);
export const PCOL = colMap(PROTECTION_COLUMNS);
export const ACOL = colMap(ALERT_COLUMNS);
export const SCOL = colMap(SOURCE_COLUMNS);

export const FLAW_TEXT = {
  noFlaw: "Name the flaw or update",
  noSystem: "Name the systems affected",
  noSeverity: "Choose a severity",
  noIdentified: "Enter the date identified",
  noHow: "Say how it was corrected",
  overdue: "Past its fix-by date: correct it",
  notReported: "Not reported: say who was told and when",
  identifiedLate: "Identified late",
  reportedLate: "Reported late",
  correctedLate: "Corrected late",
  corrected: "Corrected in time",
  open: "Open, within its time frame",
};
export const PROTECTION_TEXT = {
  noLocation: "Name the device or location",
  noType: "Choose a type",
  noProduct: `Name the protection, or ${NONE}`,
  noneUnexplained: "No protection: say why in Notes",
  noneExplained: "No protection (reason in Notes)",
  noRealtime: "Say if real-time scanning is on",
  realtimeOff: "Real-time scanning off",
  noUpdated: "Enter when definitions last updated",
  stale: "Definitions out of date",
  noAuto: "Say if it updates automatically",
  manual: "Updates not automatic",
  noScan: "No full scan recorded",
  scanDue: "Full scan overdue",
  unscheduled: "No scheduled full scan",
  inOrder: "In order",
};

export const ALERT_TEXT = {
  noAlert: "Name the alert",
  noSource: "Say where it came from",
  noReceived: "Enter the date received",
  noApplies: "Say if it applies to you",
  notApplicable: "Does not apply",
  noResponse: "Choose the response",
  overdue: "Past its act-by date: act on it",
  late: "Acted on late",
  done: "Acted on in time",
  open: "Open, within its time frame",
};
export const SOURCE_TEXT = {
  noSource: "Name the source",
  noHow: "Say how it reaches you",
  noWho: "Say who watches it",
  noLast: "Enter when last checked",
  overdue: "Check overdue",
  quiet: "Gone quiet: check it still arrives",
  watched: "Being watched",
};

function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

const chain = (pairs, last) =>
  pairs.reduceRight((acc, [cond, text]) => `IF(${cond},"${text}",${acc})`, `"${last}"`);

export function fixByFormula(r) {
  const c = (k) => `${FCOL[k]}${r}`;
  const win = SEVERITIES.slice(0, -1).reduceRight(
    (acc, s) => `IF(${c("severity")}="${s}",${SET[`fix${s}`]},${acc})`,
    SET[`fix${SEVERITIES.at(-1)}`],
  );
  return `IF(OR(NOT(ISNUMBER(${c("identified")})),TRIM(${c("severity")})=""),"",${c("identified")}+${win})`;
}

export function flawFormula(r) {
  const c = (k) => `${FCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const num = (k) => `ISNUMBER(${c(k)})`;
  const body = chain(
    [
      [blank("flaw"), FLAW_TEXT.noFlaw],
      [blank("system"), FLAW_TEXT.noSystem],
      [blank("severity"), FLAW_TEXT.noSeverity],
      [`NOT(${num("identified")})`, FLAW_TEXT.noIdentified],
      [`AND(${num("corrected")},${blank("how")})`, FLAW_TEXT.noHow],
      [`AND(NOT(${num("corrected")}),TODAY()>${c("fixBy")})`, FLAW_TEXT.overdue],
      [
        `AND(NOT(${num("reported")}),TODAY()-${c("identified")}>${SET.reportDays})`,
        FLAW_TEXT.notReported,
      ],
      [
        `AND(${num("released")},${c("identified")}-${c("released")}>${SET.identifyDays})`,
        FLAW_TEXT.identifiedLate,
      ],
      [
        `AND(${num("reported")},${c("reported")}-${c("identified")}>${SET.reportDays})`,
        FLAW_TEXT.reportedLate,
      ],
      [`AND(${num("corrected")},${c("corrected")}>${c("fixBy")})`, FLAW_TEXT.correctedLate],
      [num("corrected"), FLAW_TEXT.corrected],
    ],
    FLAW_TEXT.open,
  );
  return `IF(AND(${blank("flaw")},${blank("system")}),"",${body})`;
}

export function protectionFormula(r) {
  const c = (k) => `${PCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const scanned = `AND(${PASS_THROUGH.map((t) => `${c("type")}<>"${t}"`).join(",")})`;
  const body = chain(
    [
      [blank("location"), PROTECTION_TEXT.noLocation],
      [blank("type"), PROTECTION_TEXT.noType],
      [blank("product"), PROTECTION_TEXT.noProduct],
      [`AND(TRIM(${c("product")})="${NONE}",${blank("notes")})`, PROTECTION_TEXT.noneUnexplained],
      [`TRIM(${c("product")})="${NONE}"`, PROTECTION_TEXT.noneExplained],
      [blank("realtime"), PROTECTION_TEXT.noRealtime],
      [`${c("realtime")}="No"`, PROTECTION_TEXT.realtimeOff],
      [`NOT(ISNUMBER(${c("updated")}))`, PROTECTION_TEXT.noUpdated],
      [`TODAY()-${c("updated")}>${SET.definitionDays}`, PROTECTION_TEXT.stale],
      [blank("autoUpdate"), PROTECTION_TEXT.noAuto],
      [`${c("autoUpdate")}="No"`, PROTECTION_TEXT.manual],
      [`AND(${scanned},NOT(ISNUMBER(${c("lastScan")})))`, PROTECTION_TEXT.noScan],
      [`AND(${scanned},TODAY()-${c("lastScan")}>${SET.scanDays})`, PROTECTION_TEXT.scanDue],
      [`AND(${scanned},${c("scheduled")}<>"Yes")`, PROTECTION_TEXT.unscheduled],
    ],
    PROTECTION_TEXT.inOrder,
  );
  return `IF(AND(${blank("location")},${blank("product")}),"",${body})`;
}

export function actByFormula(r) {
  const c = (k) => `${ACOL[k]}${r}`;
  return `IF(OR(NOT(ISNUMBER(${c("received")})),${c("applies")}="No"),"",${c("received")}+${SET.actDays})`;
}

export function alertFormula(r) {
  const c = (k) => `${ACOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const num = (k) => `ISNUMBER(${c(k)})`;
  const body = chain(
    [
      [blank("alert"), ALERT_TEXT.noAlert],
      [blank("source"), ALERT_TEXT.noSource],
      [`NOT(${num("received")})`, ALERT_TEXT.noReceived],
      [blank("applies"), ALERT_TEXT.noApplies],
      [`${c("applies")}="No"`, ALERT_TEXT.notApplicable],
      [blank("response"), ALERT_TEXT.noResponse],
      [`AND(NOT(${num("done")}),TODAY()>${c("actBy")})`, ALERT_TEXT.overdue],
      [`AND(${num("done")},${c("done")}>${c("actBy")})`, ALERT_TEXT.late],
      [num("done"), ALERT_TEXT.done],
    ],
    ALERT_TEXT.open,
  );
  return `IF(AND(${blank("alert")},${blank("source")}),"",${body})`;
}

export function sourceFormula(r) {
  const c = (k) => `${SCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const body = chain(
    [
      [blank("source"), SOURCE_TEXT.noSource],
      [blank("how"), SOURCE_TEXT.noHow],
      [blank("who"), SOURCE_TEXT.noWho],
      [`NOT(ISNUMBER(${c("last")}))`, SOURCE_TEXT.noLast],
      [
        `AND(${c("how")}="${BY_HAND}",TODAY()-${c("last")}>${SET.sourceCheckDays})`,
        SOURCE_TEXT.overdue,
      ],
      [`AND(${c("how")}<>"${BY_HAND}",TODAY()-${c("last")}>${SET.quietDays})`, SOURCE_TEXT.quiet],
    ],
    SOURCE_TEXT.watched,
  );
  return `IF(AND(${blank("source")},${blank("covers")}),"",${body})`;
}

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
}

/** `formulas`: column key -> (row) => formula, for every calc and check column. */
function recordSheet(columns, count, rowsIn, formulas, cached) {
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
          if (col.check || col.calc)
            return fcell(ref, formulas[col.key](r), col.date ? S.date : S.wrap, cached);
          const style = col.date ? S.inputDate : col.wrap ? S.inputWrap : S.input;
          return cell(ref, own[col.key] ?? "", style);
        }),
      ),
    );
  }
  const span = (i) => `${letter(i)}${FIRST}:${letter(i)}${last}`;
  const dates = columns
    .map((c, i) => (c.date && !c.calc ? span(i) : null))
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
    `<pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/>`,
    {
      autoFilter: `A1:${letter(columns.length - 1)}${last}`,
      validation: `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`,
    },
  );
}

// ---- Summary ----

const fr = (k) => `'${FLAW_SHEET}'!$${FCOL[k]}$${FIRST}:$${FCOL[k]}$${LAST_FLAW}`;
const pr = (k) => `'${PROTECTION_SHEET}'!$${PCOL[k]}$${FIRST}:$${PCOL[k]}$${LAST_PROTECTION}`;
const ar = (k) => `'${ALERT_SHEET}'!$${ACOL[k]}$${FIRST}:$${ACOL[k]}$${LAST_ALERT}`;
const sr = (k) => `'${SOURCE_SHEET}'!$${SCOL[k]}$${FIRST}:$${SCOL[k]}$${LAST_SOURCE}`;

/** Summary lines: [label, value or formula, style]. Row numbers are fixed (SUMMARY). */
export function summaryLines() {
  const f = (t) => `COUNTIF(${fr("check")},"${t}")`;
  const p = (t) => `COUNTIF(${pr("check")},"${t}")`;
  const a = (t) => `COUNTIF(${ar("check")},"${t}")`;
  const so = (t) => `COUNTIF(${sr("check")},"${t}")`;
  return [
    ["Patch and antivirus log: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Flaws on the log", { f: `COUNTIF(${fr("check")},"?*")` }, S.int],
    ["Past their fix-by date", { f: f(FLAW_TEXT.overdue) }, S.int],
    ["Not reported to anyone yet", { f: f(FLAW_TEXT.notReported) }, S.int],
    ["Open, within their time frame", { f: f(FLAW_TEXT.open) }, S.int],
    ["Corrected in time", { f: f(FLAW_TEXT.corrected) }, S.int],
    [
      "Identified, reported or corrected later than the Settings time frames",
      {
        f: `${f(FLAW_TEXT.identifiedLate)}+${f(FLAW_TEXT.reportedLate)}+${f(FLAW_TEXT.correctedLate)}`,
      },
      S.int,
    ],
    [
      "Rows missing a detail (flaw, systems, severity, date identified, how corrected)",
      {
        f: [
          FLAW_TEXT.noFlaw,
          FLAW_TEXT.noSystem,
          FLAW_TEXT.noSeverity,
          FLAW_TEXT.noIdentified,
          FLAW_TEXT.noHow,
        ]
          .map(f)
          .join("+"),
      },
      S.int,
    ],
    ["Devices and locations on the Protection sheet", { f: `COUNTIF(${pr("check")},"?*")` }, S.int],
    ["In order", { f: p(PROTECTION_TEXT.inOrder) }, S.int],
    [
      "With no protection",
      { f: `${p(PROTECTION_TEXT.noneUnexplained)}+${p(PROTECTION_TEXT.noneExplained)}` },
      S.int,
    ],
    ["Real-time scanning off", { f: p(PROTECTION_TEXT.realtimeOff) }, S.int],
    [
      "Definitions out of date or not recorded",
      { f: `${p(PROTECTION_TEXT.stale)}+${p(PROTECTION_TEXT.noUpdated)}` },
      S.int,
    ],
    [
      "Full scans overdue, not recorded or not scheduled",
      {
        f: `${p(PROTECTION_TEXT.scanDue)}+${p(PROTECTION_TEXT.noScan)}+${p(PROTECTION_TEXT.unscheduled)}`,
      },
      S.int,
    ],
    ["Alert sources listed (3.14.3, Level 2)", { f: `COUNTIF(${sr("check")},"?*")` }, S.int],
    [
      "Alert sources overdue for a check, gone quiet or missing a detail",
      {
        f: `COUNTIF(${sr("check")},"?*")-${so(SOURCE_TEXT.watched)}`,
      },
      S.int,
    ],
    ["Alerts on the log", { f: `COUNTIF(${ar("check")},"?*")` }, S.int],
    ["Alerts past their act-by date", { f: a(ALERT_TEXT.overdue) }, S.int],
    [
      "Alerts missing a detail (alert, from, date received, applies, response)",
      {
        f: [
          ALERT_TEXT.noAlert,
          ALERT_TEXT.noSource,
          ALERT_TEXT.noReceived,
          ALERT_TEXT.noApplies,
          ALERT_TEXT.noResponse,
        ]
          .map(a)
          .join("+"),
      },
      S.int,
    ],
    [
      "What an assessor would ask about first",
      {
        f: `IF(B10=0,"No devices listed: add every computer, server and the email and file services, with their protection",IF(B4>0,"Flaws past their fix-by date",IF(B5>0,"Flaws nobody has been told about",IF(B13>0,"Devices with real-time scanning off",IF(B14>0,"Malicious code definitions out of date",IF(B12>0,"Devices with no malicious code protection",IF(B15>0,"Full scans overdue or not scheduled",IF(B3=0,"No flaws logged: record each update and advisory as it comes in",IF(B8>0,"Past flaws handled later than your time frames",IF(B16=0,"Level 2: no security alert sources listed (3.14.3)",IF(B19>0,"Level 2: security alerts past their act-by date",IF(B17>0,"Level 2: alert sources not being checked","Nothing open today"))))))))))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      `Evidence for CMMC Level 1 requirements ${REQUIREMENTS.join(", ")} (FAR 52.204-21(b)(1)(xii) to (xv)) and NIST SP 800-171 ${TEMPLATE_IDS.join(", ")} at Level 2 (${ALERT_IDS.join(", ")}, security alerts, is Level 2 only). The time frames and scan frequency are our defaults, set on the Settings sheet; FAR 52.204-21 says 'in a timely manner' and SP 800-171 sets no number of days. General information, not legal advice or a certification. Not affiliated with DoD or NIST.`,
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  today: "B2",
  flaws: "B3",
  overdue: "B4",
  notReported: "B5",
  open: "B6",
  corrected: "B7",
  late: "B8",
  missing: "B9",
  locations: "B10",
  inOrder: "B11",
  none: "B12",
  realtimeOff: "B13",
  stale: "B14",
  scans: "B15",
  sources: "B16",
  sourcesDue: "B17",
  alerts: "B18",
  alertsOverdue: "B19",
  alertsMissing: "B20",
  verdict: "B21",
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

/** The four Level 1 requirements, with their FAR text and FCI-read objectives. */
export function requirements() {
  const all = level1Requirements();
  return REQUIREMENTS.map((id) => {
    const r = all.find((x) => x.id === id);
    if (!r) throw new Error(`level1Requirements() has no ${id}`);
    return r;
  });
}

/** Every SP 800-171A objective of the four, in order: { reqId, id: "3.14.1[a]", text }. */
export function objectives() {
  return requirements().flatMap((r) => r.objectives.map((o) => ({ reqId: r.id, ...o })));
}

/** Which sheet shows each objective, in objectives() order. */
export const WHERE = [
  // 3.14.1
  "Settings: the days within which a flaw is identified after the vendor releases its fix or advisory.",
  "Flaws: Released on and Identified on; the Check flags a flaw identified later than the Settings days.",
  "Settings: the days within which a flaw is reported to whoever corrects it.",
  "Flaws: Reported to and Reported on; the Check flags a flaw not reported, or reported late.",
  "Settings: the days within which a flaw is corrected, by severity.",
  "Flaws: Corrected on against the worked-out Fix by; the Check flags a flaw past it, or corrected late.",
  // 3.14.2
  "Protection: every computer, server, phone and shop-floor PC, and the email, cloud file storage and gateway, by type.",
  "Protection: the product at each and whether real-time scanning is on (None is flagged).",
  // 3.14.4
  "Protection: Updates automatically and Definitions last updated; the Check flags definitions older than the Settings days.",
  // 3.14.5
  "Settings: how often a full scan runs.",
  "Protection: Scheduled full scan and Last full scan; the Check flags a scan older than the Settings interval.",
  "Protection: Real-time scanning on, which scans files as they are downloaded, opened or run.",
];

/** The Level 2 only requirement (3.14.3) with its official text and three objectives. */
export function alertRequirement() {
  const r = level2Requirements().find((x) => x.nistId === ALERT_IDS[0]);
  if (!r) throw new Error(`level2Requirements() has no ${ALERT_IDS[0]}`);
  return r;
}

/** Where each 3.14.3 objective shows, in official order ([a] response actions identified, [b] monitored, [c] taken). */
export const WHERE_ALERTS = [
  `Alerts: the Response column offers only your list of response actions (${RESPONSES.length}, listed in the Read me); edit the list in the drop-down if yours differ.`,
  "Sources: every place alerts come from, how each reaches you, who watches it and when it was last checked; the Check flags a source not checked within the Settings days or gone quiet. Alerts: each one received, with its date.",
  "Alerts: Response, Action taken on and Done by against the worked-out Act by; the Check flags an alert past it, or acted on late.",
];

export const READ_ME = [
  "Patch and antivirus log: how to use it",
  `Evidence for the four CMMC Level 1 System and Information Integrity requirements: ${REQUIREMENTS.join(", ")} (FAR 52.204-21(b)(1)(xii) to (xv)), which are NIST SP 800-171 ${NIST_IDS.join(", ")} at Level 2. Shaded cells are yours; the Fix by and Check columns are worked out as you type.`,
  "Settings: first set your own time frames for identifying, reporting and correcting flaws, and how often a full scan runs. SP 800-171A asks for these to be specified; the numbers filled in are our defaults, not a rule. FAR 52.204-21 says only 'in a timely manner'.",
  "Flaws: one row per update, advisory or scan finding that applies to your systems: the monthly Windows updates, a firewall firmware advisory, a new release of the CAM or ERP software that fixes a security hole. Fix by is the date identified plus the window for its severity. The Check names the first gap: past its fix-by date, nobody told, or identified, reported or corrected later than your time frames.",
  `Alerts and Sources (Level 2, NIST SP 800-171 ${ALERT_IDS.join(", ")}): list where security alerts and advisories come from on Sources (CISA, each vendor whose products you run, the IT provider, your prime) and how each is watched. Log every alert on Alerts with whether it applies and the response from the list: ${RESPONSES.join("; ")}. Act by is the date received plus the Settings days. An alert that needs a patch goes on the Flaws sheet too, where its fix-by date takes over.`,
  `Protection: every device and location that has, or should have, malicious code protection, including the email service and cloud file storage. Record the product, whether real-time scanning is on, whether it updates by itself, when its definitions last updated and the last full scan. Type ${NONE} for a machine controller that cannot run any and say in Notes why and how it is kept apart.`,
  "A machine's antivirus built into the operating system counts if it is on, scanning in real time and updating; the rule names no product.",
  `Moving to ${SHORT_NAME}: attach this file as evidence on the four requirements (the free Level 1 plan includes evidence storage). Every file is hashed with SHA-256 as it arrives.`,
  "General information, not legal advice or a certification. Not affiliated with DoD or NIST. Free template from https://marisstella.app/cmmc/cmmc-patch-and-antivirus-log-template",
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
  const ar = alertRequirement();
  at += 1;
  rows.push(
    row(at, [cell(`A${at}`, `Level 2 only, ${ar.code} (${ar.nistId}): ${ar.text}`, S.bold)]),
  );
  ar.objectives.forEach((o, i) => {
    at += 1;
    rows.push(row(at, [cell(`A${at}`, `${o.id}: ${o.text} ${WHERE_ALERTS[i]}`, S.wrap)]));
  });
  for (const [name, columns] of [
    [FLAW_SHEET, FLAW_COLUMNS],
    [PROTECTION_SHEET, PROTECTION_COLUMNS],
    [ALERT_SHEET, ALERT_COLUMNS],
    [SOURCE_SHEET, SOURCE_COLUMNS],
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

export const SHEETS = [
  FLAW_SHEET,
  PROTECTION_SHEET,
  ALERT_SHEET,
  SOURCE_SHEET,
  SETTINGS_SHEET,
  "Summary",
  "Read me",
];
const filterName = (i, sheet, cols, last) =>
  `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${xml(`'${sheet}'!$A$1:$${letter(cols.length - 1)}$${last}`)}</definedName>`;
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames>${filterName(0, FLAW_SHEET, FLAW_COLUMNS, LAST_FLAW)}${filterName(1, PROTECTION_SHEET, PROTECTION_COLUMNS, LAST_PROTECTION)}${filterName(2, ALERT_SHEET, ALERT_COLUMNS, LAST_ALERT)}${filterName(3, SOURCE_SHEET, SOURCE_COLUMNS, LAST_SOURCE)}</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `flaws` and `protection` (tests): rows keyed by column keys (dates as Excel day
 * numbers). `cached` (default true) writes an empty cached result in every formula cell; tests pass false
 * so LibreOffice calculates every cell. `alerts` and `sources` likewise. The published template is blank apart from the Settings defaults.
 */
export function buildPatchLogWorkbook({
  flaws = [],
  protection = [],
  alerts = [],
  sources = [],
  cached = true,
} = {}) {
  if (flaws.length > FLAW_ROWS) throw new Error(`at most ${FLAW_ROWS} flaws`);
  if (protection.length > PROTECTION_ROWS)
    throw new Error(`at most ${PROTECTION_ROWS} protection rows`);
  if (alerts.length > ALERT_ROWS) throw new Error(`at most ${ALERT_ROWS} alerts`);
  if (sources.length > SOURCE_ROWS) throw new Error(`at most ${SOURCE_ROWS} sources`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    [
      "xl/worksheets/sheet1.xml",
      recordSheet(
        FLAW_COLUMNS,
        FLAW_ROWS,
        flaws,
        { fixBy: fixByFormula, check: flawFormula },
        cached,
      ),
    ],
    [
      "xl/worksheets/sheet2.xml",
      recordSheet(
        PROTECTION_COLUMNS,
        PROTECTION_ROWS,
        protection,
        { check: protectionFormula },
        cached,
      ),
    ],
    [
      "xl/worksheets/sheet3.xml",
      recordSheet(
        ALERT_COLUMNS,
        ALERT_ROWS,
        alerts,
        { actBy: actByFormula, check: alertFormula },
        cached,
      ),
    ],
    [
      "xl/worksheets/sheet4.xml",
      recordSheet(SOURCE_COLUMNS, SOURCE_ROWS, sources, { check: sourceFormula }, cached),
    ],
    ["xl/worksheets/sheet5.xml", settingsSheet()],
    ["xl/worksheets/sheet6.xml", summarySheet()],
    ["xl/worksheets/sheet7.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/** "SI.L1-b.1.xii" -> "/si-l1-b-1-xii" */
const reqPath = (id) => `/${id.toLowerCase().replaceAll(".", "-")}`;
/** "3.14.1" -> "/si-l2-3-14-1" */
const l2Path = (n) => `/si-l2-${n.replaceAll(".", "-")}`;

/**
 * @param {{ cite: (id: string, text?: string) => string, statusBox: () => string,
 *   sourcesList: (ids: string[]) => string, cta: string }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function patchLogPage({ cite, statusBox, sourcesList, cta }) {
  const reqs = requirements();
  const obj = objectives();
  const al = alertRequirement();
  const fix = SEVERITIES.map((s) => `${s} ${DEFAULTS.fixDays[s]}`).join(", ");
  const faq = [
    {
      q: "How fast does CMMC Level 1 say patches must be installed?",
      a: `It sets no number of days. ${reqs[0].id} (FAR 52.204-21(b)(1)(xii)) says flaws are identified, reported and corrected "in a timely manner", and the NIST SP 800-171A objectives ask that you specify the time for each and then meet it. So you choose the time frames, write them down, and keep to them. The template starts with ours (identify within ${DEFAULTS.identifyDays} days, report within ${DEFAULTS.reportDays}, correct by severity: ${fix} days), which you change on its Settings sheet.`,
    },
    {
      q: "Is the antivirus built into Windows enough for CMMC Level 1?",
      a: `The requirements name no product. ${reqs[1].id} asks for protection at the locations you designate, ${reqs[2].id} that it is updated when new releases come out, and ${reqs[3].id} that it scans periodically and scans files in real time as they are downloaded, opened or run. Our reading: built-in antivirus that is on, updating and scanning does that. What an assessor looks for is the evidence that it is, which is what the Protection sheet records.`,
    },
    {
      q: "What about CNC controls and shop-floor PCs that cannot run antivirus?",
      a: `List them anyway, with ${NONE} as the protection and the reason in Notes. Our reading, not a rule: an assessor will ask how such a machine is protected another way, for example on its own network with no internet access and USB sticks scanned on another computer first. Write down what you do.`,
    },
    {
      q: "Do I have to run vulnerability scans for Level 1?",
      a: `No. Vulnerability scanning is NIST SP 800-171 3.11.2, a Level 2 requirement (the free <a href="/cmmc-risk-assessment-template">risk assessment template</a> logs scans and findings). At Level 1, ${reqs[3].id}'s "periodic scans" are malicious code scans: the full scan your antivirus runs on a schedule. Flaws still have to be identified, which for a small shop usually means the vendors' update notices and your IT provider.`,
    },
    {
      q: "What does NIST SP 800-171 3.14.3 (security alerts and advisories) ask for?",
      a: `It is a Level 2 requirement with no Level 1 counterpart: "${xml(al.text)}" Its three SP 800-171A objectives ask that the response actions are identified, that alerts and advisories are monitored, and that actions are taken. The Sources sheet shows the monitoring (where alerts come from, how each reaches you, who watches it and when it was last checked), the Response list is your identified response actions, and the Alerts sheet records each alert and what was done. The ${DEFAULTS.actDays}-day act-by window and the ${DEFAULTS.sourceCheckDays}-day check of a source read by hand are our defaults, not a rule.`,
    },
    {
      q: "Where do security alerts for a small shop come from?",
      a: "Usually from a few places: CISA's advisories and its Known Exploited Vulnerabilities list, the security bulletins of the vendors whose products you run (the firewall, Microsoft, the CAM and ERP software), your IT provider, and notices a prime passes down. List each on the Sources sheet. Which ones you watch is your call; an assessor checks that you watch the ones that cover your systems and act on what applies.",
    },
    {
      q: "Do I have to log every Windows update?",
      a: "The rule asks you to show flaws are identified, reported and corrected within your time frames, not to keep a particular log. A row per monthly update cycle per kind of system is usually enough to show it, with the update console's own report (Windows Update for Business, your IT provider's patch report) attached as further evidence.",
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, TODAY, COUNTIF, ISNUMBER) and drop-down lists, so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: PATCH_LOG_PATH,
    kind: "faq",
    title: `Free CMMC patch, antivirus and security alert log (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free CMMC patch, antivirus and security alert log in Excel for SI.L1-b.1.xii to xv and 3.14.3: flaws with fix-by dates, protection, scans and alerts, checked.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free CMMC patch and antivirus log template</h1>
<p class="lead">Every update and security flaw with the date it was found, reported and fixed, and every computer and service
with its malicious code protection, in Excel: the record the four CMMC Level 1 System and Information Integrity requirements
ask for. They are ${reqs.map((r) => `<a href="${reqPath(r.id)}">${r.id}</a>`).join(", ")}
(${cite("far-52-204-21", "FAR 52.204-21(b)(1)(xii) to (xv)")}), the same as NIST SP 800-171
${NIST_IDS.map((n) => `<a href="${l2Path(n)}">${n}</a>`).join(", ")} at Level 2. For Level 2 it also keeps the security alerts
and advisories you watch and what you did about each, for <a href="${l2Path(al.nistId)}">${al.nistId}</a>. No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${PATCH_LOG_FILE}" download>Download the patch and antivirus log (.xlsx)</a>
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
  <li><strong>Settings:</strong> your time frames for identifying, reporting and correcting a flaw (correcting by severity),
  how often a full scan runs and when definitions count as out of date. SP 800-171A asks for the time frames to be
  specified; the filled-in numbers are our defaults, not a rule.</li>
  <li><strong>Flaws:</strong> ${FLAW_ROWS} rows, one per update, advisory or scan finding: the systems it affects, how you
  found it, its severity, the dates it was released, identified, reported and corrected, and how. A worked-out
  <em>Fix by</em> date, and a <em>Check</em> that flags a flaw past it, one nobody was told about, and one handled later
  than your time frames.</li>
  <li><strong>Protection:</strong> ${PROTECTION_ROWS} rows for every computer, server, phone and shop-floor PC, and the
  email service, cloud file storage and gateway: the product, real-time scanning, automatic updates, when definitions last
  updated and the last full scan. Its <em>Check</em> flags real-time scanning off, stale definitions, overdue or
  unscheduled scans and devices with no protection.</li>
  <li><strong>Alerts</strong> (Level 2, ${al.nistId}): ${ALERT_ROWS} rows, one per security alert or advisory received:
  where it came from, whether it applies, the response from your list, a worked-out <em>Act by</em> date, when it was
  done and by whom. Its <em>Check</em> flags an alert past its act-by date, acted on late, or missing a detail.</li>
  <li><strong>Sources</strong> (Level 2, ${al.nistId}): where alerts come from (CISA, your vendors, the IT provider, your
  prime), how each reaches you and who watches it, and a <em>Check</em> that flags a source read by hand and not checked
  on time, or a subscription that has gone quiet.</li>
  <li><strong>Summary:</strong> flaws past due, flaws not reported, devices out of date, alerts past due, and the first
  thing an assessor would ask about.</li>
  <li><strong>Read me:</strong> each assessment objective and where the file shows it, then every column.</li>
</ul>
<h2>What a self-assessment checks</h2>
<p>The ${obj.length} assessment objectives for these requirements in ${cite("nist-800-171a", "NIST SP 800-171A")} (read
for FCI at Level 1), and where this file answers each. Half of 3.14.1's six are about time frames being
<em>specified</em>, which is why the file starts with a Settings sheet:</p>
<table>
<thead><tr><th>Objective</th><th>Says</th><th>Where it shows</th></tr></thead>
<tbody>
${obj.map((o, i) => `<tr><td>${o.id}</td><td>${xml(o.text.charAt(0).toUpperCase() + o.text.slice(1))}</td><td>${xml(WHERE[i])}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>Level 2: security alerts and advisories (${al.nistId})</h2>
<p><a href="${l2Path(al.nistId)}">${al.code}</a> says: "${xml(al.text)}" It has no Level 1 counterpart, so a Level 1
shop can leave the Alerts and Sources sheets empty. Its ${al.objectives.length} objectives and where this file answers
each:</p>
<table>
<thead><tr><th>Objective</th><th>Says</th><th>Where it shows</th></tr></thead>
<tbody>
${al.objectives.map((o, i) => `<tr><td>${o.id}</td><td>${xml(o.text.charAt(0).toUpperCase() + o.text.slice(1))}</td><td>${xml(WHERE_ALERTS[i])}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>What a small shop usually misses</h2>
<p>Our reading, not a rule:</p>
<ul>
  <li><strong>No written time frames.</strong> Updates get installed, but nobody wrote down how fast they should be, so
  there is nothing to show "within the specified time frame" against.</li>
  <li><strong>Everything but Windows.</strong> The firewall's firmware, the CAM and ERP software, the PDF reader and the
  NAS all have security updates too. Each kind gets a row when one comes out.</li>
  <li><strong>Email and file storage left off.</strong> 3.14.2 asks for protection at designated locations; the email
  service's malware filter and the cloud storage's scanning are locations too.</li>
  <li><strong>The machines on the shop floor.</strong> The controller PCs and the CMM computer, often on old operating
  systems. List them, and say how each is protected or kept apart.</li>
  <li><strong>A scan nobody checks.</strong> A scheduled scan that has been failing for months. Copy the last completed
  scan's date from the product into the sheet when you review it.</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} tracks the 15 Level 1 requirements free, with the evidence attached to each: attach this workbook to the four
requirements above and it is hashed with SHA-256 as it arrives (the <a href="/cmmc-artifact-hashing">artifact hash list</a>),
beside the SSP and the pass or fail result. Handling CUI? The free <a href="/cmmc-risk-assessment-template">risk assessment
template</a> adds the Level 2 vulnerability scans.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not legal advice or a certification. FAR 52.204-21, 32 CFR part 170 and your contract
govern. Not affiliated with DoD or NIST.</p>
${sourcesList(["far-52-204-21", "nist-800-171a", "nist-800-171r2"])}
${cta}`,
  };
}
