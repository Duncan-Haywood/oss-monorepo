// Free CMMC configuration management template (.xlsx), built with the site (nothing committed): the
// records a small shop keeps for the Configuration Management family of NIST SP 800-171 Rev. 2,
// requirements 3.4.1 to 3.4.9, CM.L2-3.4.1 to CM.L2-3.4.9 at CMMC Level 2 (Level 1 has no
// configuration management requirement).
//
// Three record sheets and a Settings sheet:
// - "Baselines": one row per kind of system in scope (office PC, CAM workstation, file server,
//   firewall, machine controller): its operating system or firmware, the software on it, where its
//   security settings are written, the ports, protocols and services it needs and what is turned off,
//   how the settings are enforced, when the systems were last checked against it, and who approved it
//   (3.4.1, 3.4.2, 3.4.6, 3.4.7).
// - "Change log": one row per change, requested, analyzed for security impact, approved or
//   disapproved, made and folded back into the baseline (3.4.3, 3.4.4), with a Check that catches a
//   change made before it was approved or before its impact was analyzed.
// - "Software": the allow-list or deny-list (3.4.8), who approved each entry, and its review.
// - "Settings": the choices SP 800-171A asks the shop to define: allow-list or deny-list, who may
//   install software and how installs are monitored (3.4.9), who may make changes and the physical
//   restriction on them (3.4.5), and the review interval (12 months, our default).
// A Summary counts what is open, and the Read me maps each of the 44 SP 800-171A assessment objectives
// for 3.4.1-3.4.9 (taken from apps/cmmc's official-text.json, so the wording cannot drift) to the
// sheet that shows it. The inventory half of 3.4.1 is the asset inventory template (asset-inventory.mjs).
//
// The checks are our reading of what a self-assessment looks for, not a rule: SP 800-171 sets no
// columns, settings standard or review interval. There is no app import for this file (the workspace
// keeps it as evidence on 3.4.1-3.4.9, hashed on arrival); test/config-management.test.mjs
// recalculates it in LibreOffice.
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { ASSET_PATH } from "./asset-inventory.mjs";
import { POAM_PATH, poamVerdict } from "./poam-rules.mjs";
import { SHORT_NAME } from "./site.mjs";
import { REQUIREMENTS } from "./sprs.mjs";

export const CM_PATH = "/cmmc-configuration-management-template";
export const CM_FILE = "cmmc-configuration-management-template.xlsx";
export const BASELINE_SHEET = "Baselines";
export const CHANGE_SHEET = "Change log";
export const SOFTWARE_SHEET = "Software";
export const SETTINGS_SHEET = "Settings";
export const BASELINE_ROWS = 60;
export const CHANGE_ROWS = 500;
export const SOFTWARE_ROWS = 300;
export const FIRST = 2;
export const LAST_BASELINE = FIRST + BASELINE_ROWS - 1;
export const LAST_CHANGE = FIRST + CHANGE_ROWS - 1;
export const LAST_SOFTWARE = FIRST + SOFTWARE_ROWS - 1;
/** The template's default for reviewing baselines and the software list: once a year (ours, not a rule). */
export const REVIEW_MONTHS = 12;
export const NIST_IDS = [
  "3.4.1",
  "3.4.2",
  "3.4.3",
  "3.4.4",
  "3.4.5",
  "3.4.6",
  "3.4.7",
  "3.4.8",
  "3.4.9",
];

export const DECISIONS = ["Approved", "Disapproved", "Pending"];
export const BASELINE_UPDATED = ["Yes", "No", "Not needed"];
export const SOFTWARE_LISTS = ["Allowed", "Denied"];
// No commas: an Excel list validation splits on them.
export const POLICIES = ["Allow-list (permit by exception)", "Deny-list (deny by exception)"];
export const INSTALLERS = ["Administrators only", "Users from the allowed list", "Any user"];

const letter = (i) => String.fromCharCode(65 + i);

// ---- Settings (fixed cells, read by the Checks and the Summary) ----

/** Settings rows: [key, label, default, kind]. Row n+2 holds entry n; the value is in column B. */
export const SETTINGS_ROWS = [
  [
    "reviewMonths",
    "Review baselines and the software list every (months)",
    REVIEW_MONTHS,
    "months",
  ],
  ["policy", "Software policy (3.4.8): allow-list or deny-list", "", "policy"],
  ["installers", "Who may install software (3.4.9)", "", "installers"],
  ["monitoring", "How software installs are monitored (3.4.9)", "", "text"],
  ["logical", "Who may make changes to systems: accounts and roles (3.4.5, logical)", "", "text"],
  ["physical", "Where and how changes may be made in person (3.4.5, physical)", "", "text"],
  ["restrictionsBy", "Change restrictions: who approved them", "", "text"],
  ["restrictionsOn", "Change restrictions: date approved", "", "date"],
];
export const SET = Object.fromEntries(
  SETTINGS_ROWS.map(([k], i) => [k, `'${SETTINGS_SHEET}'!$B$${i + 2}`]),
);
const setRow = (k) => SETTINGS_ROWS.findIndex(([x]) => x === k) + 2;

function settingsSheet(values = {}) {
  const rows = [
    row(1, [cell("A1", "Settings: what you define for configuration management", S.title)]),
    ...SETTINGS_ROWS.map(([k, label, v, kind], i) =>
      row(i + 2, [
        cell(`A${i + 2}`, label, S.bold),
        cell(
          `B${i + 2}`,
          values[k] ?? v,
          kind === "date" ? S.inputDate : kind === "text" ? S.inputWrap : S.input,
        ),
      ]),
    ),
  ];
  const n = SETTINGS_ROWS.length + 3;
  rows.push(
    row(n, [
      cell(
        `A${n}`,
        `SP 800-171A asks you to specify whether you use an allow-list or a deny-list, to establish a policy for software users install, and to define, document and approve the physical and logical restrictions on changes. These cells are where you write them; the Summary checks they are filled in. The ${REVIEW_MONTHS}-month review is our default, not a rule: NIST SP 800-171 and 800-171A set no interval. Put the same choices in your configuration management policy.`,
        S.note,
      ),
    ]),
  );
  const v = [
    `<dataValidation type="whole" operator="greaterThan" allowBlank="0" showErrorMessage="1" errorTitle="Number" error="Enter a whole number of months greater than 0." sqref="B${setRow("reviewMonths")}"><formula1>0</formula1></dataValidation>`,
    listValidation(POLICIES, `B${setRow("policy")}`, "Software policy"),
    listValidation(INSTALLERS, `B${setRow("installers")}`, "Who may install"),
    `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Date" error="Enter a date, such as 2026-03-15." sqref="B${setRow("restrictionsOn")}"><formula1>1</formula1></dataValidation>`,
  ];
  return sheetXml(
    rows,
    `<col min="1" max="1" width="66" customWidth="1"/><col min="2" max="2" width="60" customWidth="1"/>`,
    "",
    { validation: `<dataValidations count="${v.length}">${v.join("")}</dataValidations>` },
  );
}

// ---- columns ----

/** Baselines columns. `check`: worked out. */
export const BASELINE_COLUMNS = [
  {
    key: "type",
    header: "System type",
    width: 20,
    about:
      "One kind of system that is set up the same way: Office PC, CAM workstation, File server, Firewall, Wi-Fi, CNC controller.",
  },
  {
    key: "appliesTo",
    header: "Applies to",
    width: 20,
    wrap: true,
    about: "The assets it covers, by the names or tags in your asset inventory.",
  },
  {
    key: "os",
    header: "Operating system and version",
    width: 20,
    about: "Such as Windows 11 Pro 24H2, or the network device's operating system and version.",
  },
  {
    key: "firmware",
    header: "Firmware",
    width: 16,
    about: "BIOS, controller or device firmware version, where it matters.",
  },
  {
    key: "software",
    header: "Software included",
    width: 26,
    wrap: true,
    about:
      "The software installed on every system of this type, with versions where you track them.",
  },
  {
    key: "standard",
    header: "Settings source",
    width: 18,
    about:
      "What the security settings follow: a CIS Benchmark, a DISA STIG, the vendor's hardening guide, Microsoft's security baseline, or your own list.",
  },
  {
    key: "settingsDoc",
    header: "Settings written in",
    width: 22,
    about:
      "Where the settings are written down: a document name, a Group Policy or Intune profile name, a saved device configuration.",
  },
  {
    key: "essential",
    header: "Ports, protocols and services needed",
    width: 26,
    wrap: true,
    about:
      "What this kind of system needs to do its job (3.4.6, 3.4.7), such as HTTPS out, SMB to the file server only, RDP off.",
  },
  {
    key: "disabled",
    header: "Turned off or blocked",
    width: 26,
    wrap: true,
    about:
      "Nonessential programs, functions, ports, protocols and services that are removed, disabled or blocked (3.4.7), such as Bluetooth, guest accounts, SMBv1, unused USB ports.",
  },
  {
    key: "enforced",
    header: "How enforced",
    width: 20,
    about:
      "How the settings are kept in place (3.4.2): Group Policy, Intune, the firewall's rules, or set by hand and checked.",
  },
  {
    key: "verified",
    header: "Systems last checked",
    width: 12,
    date: true,
    about:
      "The last date the systems were compared with this baseline (a compliance report, a scan or a spot check), showing the settings are enforced.",
  },
  { key: "approvedBy", header: "Approved by", width: 16, about: "Who approved this baseline." },
  {
    key: "approvedOn",
    header: "Approved on",
    width: 12,
    date: true,
    about: "The date it was approved.",
  },
  {
    key: "reviewed",
    header: "Last reviewed",
    width: 12,
    date: true,
    about:
      "The last date the baseline itself was reviewed and brought up to date. The sheet asks again after the Settings interval.",
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first gap on the row, or In order.",
  },
  { key: "notes", header: "Notes", width: 26, wrap: true, about: "Anything else." },
];

/** Change log columns. */
export const CHANGE_COLUMNS = [
  {
    key: "requested",
    header: "Requested on",
    width: 12,
    date: true,
    about: "The day the change was asked for.",
  },
  {
    key: "system",
    header: "System",
    width: 20,
    about:
      "The system or system type changed, by its name in the inventory or the Baselines sheet.",
  },
  {
    key: "change",
    header: "Change",
    width: 28,
    wrap: true,
    about:
      "What changes: new software, an update outside the normal patch cycle, a firewall rule, a new device, a setting.",
  },
  { key: "requestedBy", header: "Requested by", width: 16, about: "Who asked for it." },
  {
    key: "impact",
    header: "Security impact",
    width: 30,
    wrap: true,
    about:
      "What the change could affect before it is made (3.4.4): does it open a port, touch CUI, add an account, weaken a setting in the baseline? 'None found' is an answer.",
  },
  {
    key: "impactOn",
    header: "Impact analyzed on",
    width: 12,
    date: true,
    about: "The date the security impact was looked at. It must not be after Made on.",
  },
  {
    key: "decision",
    header: "Decision",
    width: 12,
    list: DECISIONS,
    about: "Approved, Disapproved, or Pending while it waits (3.4.3).",
  },
  { key: "decidedBy", header: "Decided by", width: 16, about: "Who approved or disapproved it." },
  {
    key: "decidedOn",
    header: "Decided on",
    width: 12,
    date: true,
    about: "The date of the decision.",
  },
  {
    key: "madeBy",
    header: "Made by",
    width: 16,
    about: `Who made the change: someone the Settings sheet allows to make changes (3.4.5).`,
  },
  {
    key: "madeOn",
    header: "Made on",
    width: 12,
    date: true,
    about: "The date the change was made.",
  },
  {
    key: "baseline",
    header: "Baseline updated",
    width: 12,
    list: BASELINE_UPDATED,
    about:
      "Yes when the Baselines sheet (and the settings document) now matches the change; Not needed when the change does not alter the baseline.",
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first gap on the row, or Complete.",
  },
  {
    key: "notes",
    header: "Notes",
    width: 26,
    wrap: true,
    about: "Anything else, such as how it was tested or the ticket number.",
  },
];

/** Software columns. */
export const SOFTWARE_COLUMNS = [
  { key: "name", header: "Software", width: 24, about: "The program, app or browser extension." },
  { key: "publisher", header: "Publisher", width: 18, about: "Who makes it." },
  { key: "purpose", header: "Used for", width: 22, wrap: true, about: "Why the shop needs it." },
  {
    key: "systems",
    header: "Systems",
    width: 20,
    about: "The system types it is allowed (or denied) on, by their names on the Baselines sheet.",
  },
  {
    key: "list",
    header: "List",
    width: 10,
    list: SOFTWARE_LISTS,
    about:
      "Allowed (on an allow-list, the only software that may run) or Denied (on a deny-list, software that may not run).",
  },
  { key: "approvedBy", header: "Approved by", width: 16, about: "Who put it on the list." },
  {
    key: "approvedOn",
    header: "Approved on",
    width: 12,
    date: true,
    about: "The date it was put on the list.",
  },
  {
    key: "reviewed",
    header: "Last reviewed",
    width: 12,
    date: true,
    about:
      "The last date someone checked it is still needed and still trusted. The sheet asks again after the Settings interval.",
  },
  {
    key: "check",
    header: "Check",
    width: 26,
    check: true,
    about: "Worked out: the first gap on the row, or In order.",
  },
  {
    key: "notes",
    header: "Notes",
    width: 26,
    wrap: true,
    about: "Anything else, such as the version or how it is blocked.",
  },
];

const colMap = (cols) => Object.fromEntries(cols.map((c, i) => [c.key, letter(i)]));
export const BCOL = colMap(BASELINE_COLUMNS);
export const CCOL = colMap(CHANGE_COLUMNS);
export const WCOL = colMap(SOFTWARE_COLUMNS);

export const BASELINE_TEXT = {
  noType: "Name the system type",
  noOs: "Record the operating system or firmware",
  noSettings: "Say where the security settings are written",
  noEssential: "List the ports, protocols and services needed",
  noDisabled: "List what is turned off or blocked",
  noEnforced: "Say how the settings are enforced",
  noApprover: "Name who approved it",
  noDate: "Enter the date approved",
  noReview: "Never reviewed",
  reviewDue: "Review due",
  noVerified: "Never checked against the systems",
  verifyDue: "Check the systems against it again",
  inOrder: "In order",
};
export const CHANGE_TEXT = {
  noDate: "Enter the date requested",
  noSystem: "Name the system",
  noChange: "Describe the change",
  noDecision: "Record the decision",
  madePending: "Made before a decision",
  pending: "Waiting for a decision",
  madeDisapproved: "Disapproved but made: undo it or approve it",
  disapproved: "Disapproved",
  noDecider: "Name who approved it",
  noDecidedOn: "Enter the date approved",
  noImpact: "Analyze the security impact first",
  madeBeforeApproval: "Made before it was approved",
  impactAfter: "Impact analyzed after the change was made",
  notMade: "Approved, not made yet",
  noMadeBy: "Name who made the change",
  noBaseline: "Say whether the baseline was updated",
  updateBaseline: "Update the baseline",
  complete: "Complete",
};
export const SOFTWARE_TEXT = {
  noList: "Choose allowed or denied",
  noApprover: "Name who approved it",
  noDate: "Enter the date approved",
  noReview: "Never reviewed",
  reviewDue: "Review due",
  inOrder: "In order",
};

function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

const chain = (pairs, last) =>
  pairs.reduceRight((acc, [cond, text]) => `IF(${cond},"${text}",${acc})`, `"${last}"`);

export function baselineFormula(r) {
  const c = (k) => `${BCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const due = (k) => `EDATE(${c(k)},${SET.reviewMonths})<=TODAY()`;
  const body = chain(
    [
      [blank("type"), BASELINE_TEXT.noType],
      [`AND(${blank("os")},${blank("firmware")})`, BASELINE_TEXT.noOs],
      [`AND(${blank("standard")},${blank("settingsDoc")})`, BASELINE_TEXT.noSettings],
      [blank("essential"), BASELINE_TEXT.noEssential],
      [blank("disabled"), BASELINE_TEXT.noDisabled],
      [blank("enforced"), BASELINE_TEXT.noEnforced],
      [blank("approvedBy"), BASELINE_TEXT.noApprover],
      [`NOT(ISNUMBER(${c("approvedOn")}))`, BASELINE_TEXT.noDate],
      [`NOT(ISNUMBER(${c("reviewed")}))`, BASELINE_TEXT.noReview],
      [due("reviewed"), BASELINE_TEXT.reviewDue],
      [`NOT(ISNUMBER(${c("verified")}))`, BASELINE_TEXT.noVerified],
      [due("verified"), BASELINE_TEXT.verifyDue],
    ],
    BASELINE_TEXT.inOrder,
  );
  return `IF(AND(${blank("type")},${blank("appliesTo")}),"",${body})`;
}

export function changeFormula(r) {
  const c = (k) => `${CCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const num = (k) => `ISNUMBER(${c(k)})`;
  const is = (v) => `${c("decision")}="${v}"`;
  const [approved, disapproved, pending] = DECISIONS;
  const body = chain(
    [
      [`NOT(${num("requested")})`, CHANGE_TEXT.noDate],
      [blank("system"), CHANGE_TEXT.noSystem],
      [blank("change"), CHANGE_TEXT.noChange],
      [blank("decision"), CHANGE_TEXT.noDecision],
      [`AND(${is(pending)},${num("madeOn")})`, CHANGE_TEXT.madePending],
      [is(pending), CHANGE_TEXT.pending],
      [`AND(${is(disapproved)},${num("madeOn")})`, CHANGE_TEXT.madeDisapproved],
      [is(disapproved), CHANGE_TEXT.disapproved],
      // From here the decision is Approved (the list allows nothing else).
      [`NOT(${is(approved)})`, CHANGE_TEXT.noDecision],
      [blank("decidedBy"), CHANGE_TEXT.noDecider],
      [`NOT(${num("decidedOn")})`, CHANGE_TEXT.noDecidedOn],
      [`OR(${blank("impact")},NOT(${num("impactOn")}))`, CHANGE_TEXT.noImpact],
      [`AND(${num("madeOn")},${c("madeOn")}<${c("decidedOn")})`, CHANGE_TEXT.madeBeforeApproval],
      [`AND(${num("madeOn")},${c("impactOn")}>${c("madeOn")})`, CHANGE_TEXT.impactAfter],
      [`NOT(${num("madeOn")})`, CHANGE_TEXT.notMade],
      [blank("madeBy"), CHANGE_TEXT.noMadeBy],
      [blank("baseline"), CHANGE_TEXT.noBaseline],
      [`${c("baseline")}="No"`, CHANGE_TEXT.updateBaseline],
    ],
    CHANGE_TEXT.complete,
  );
  return `IF(AND(${blank("system")},${blank("change")}),"",${body})`;
}

export function softwareFormula(r) {
  const c = (k) => `${WCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const allowed = `${c("list")}="${SOFTWARE_LISTS[0]}"`;
  const body = chain(
    [
      [blank("list"), SOFTWARE_TEXT.noList],
      [blank("approvedBy"), SOFTWARE_TEXT.noApprover],
      [`NOT(ISNUMBER(${c("approvedOn")}))`, SOFTWARE_TEXT.noDate],
      [`AND(${allowed},NOT(ISNUMBER(${c("reviewed")})))`, SOFTWARE_TEXT.noReview],
      [
        `AND(${allowed},EDATE(${c("reviewed")},${SET.reviewMonths})<=TODAY())`,
        SOFTWARE_TEXT.reviewDue,
      ],
    ],
    SOFTWARE_TEXT.inOrder,
  );
  return `IF(${blank("name")},"",${body})`;
}

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join("; ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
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
    `<pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/>`,
    {
      autoFilter: `A1:${letter(columns.length - 1)}${last}`,
      validation: `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`,
    },
  );
}

// ---- Summary ----

const br = (k) => `'${BASELINE_SHEET}'!$${BCOL[k]}$${FIRST}:$${BCOL[k]}$${LAST_BASELINE}`;
const cr = (k) => `'${CHANGE_SHEET}'!$${CCOL[k]}$${FIRST}:$${CCOL[k]}$${LAST_CHANGE}`;
const wr = (k) => `'${SOFTWARE_SHEET}'!$${WCOL[k]}$${FIRST}:$${WCOL[k]}$${LAST_SOFTWARE}`;
const sum = (range, texts) => texts.map((t) => `COUNTIF(${range},"${t}")`).join("+");
const setBlank = (k) => `TRIM(${SET[k]})=""`;

/** Summary lines: [label, value or formula, style]. Row numbers are fixed (SUMMARY). */
export function summaryLines() {
  const b = (...t) => ({ f: sum(br("check"), t) });
  const c = (...t) => ({ f: sum(cr("check"), t) });
  const w = (...t) => ({ f: sum(wr("check"), t) });
  const T = BASELINE_TEXT;
  const C = CHANGE_TEXT;
  return [
    ["Configuration management: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["System types with a baseline", { f: `COUNTIF(${br("check")},"?*")` }, S.int],
    ["Baselines in order", b(T.inOrder), S.int],
    [
      "Baselines missing settings, needed ports and services, what is off, or enforcement",
      b(T.noSettings, T.noEssential, T.noDisabled, T.noEnforced),
      S.int,
    ],
    [
      "Baselines due for a review or a check of the systems",
      b(T.noReview, T.reviewDue, T.noVerified, T.verifyDue),
      S.int,
    ],
    ["Changes logged", { f: `COUNTIF(${cr("check")},"?*")` }, S.int],
    [
      "Changes requested in the last 90 days",
      { f: `COUNTIFS(${cr("requested")},">="&(TODAY()-90),${cr("check")},"?*")` },
      S.int,
    ],
    ["Waiting for a decision", c(C.pending), S.int],
    [
      "Changes made out of order (before a decision or approval, after a disapproval, or before the impact analysis)",
      c(C.madePending, C.madeDisapproved, C.madeBeforeApproval, C.impactAfter),
      S.int,
    ],
    ["Approved changes with no security impact analysis", c(C.noImpact), S.int],
    ["Changes not yet folded into the baseline", c(C.noBaseline, C.updateBaseline), S.int],
    ["Software listed as allowed", { f: `COUNTIF(${wr("list")},"${SOFTWARE_LISTS[0]}")` }, S.int],
    ["Software listed as denied", { f: `COUNTIF(${wr("list")},"${SOFTWARE_LISTS[1]}")` }, S.int],
    [
      "Software entries due for a review",
      w(SOFTWARE_TEXT.noReview, SOFTWARE_TEXT.reviewDue),
      S.int,
    ],
    [
      "Software policy (Settings)",
      { f: `IF(${setBlank("policy")},"Not chosen",${SET.policy})` },
      S.text,
    ],
    [
      "User installs: who and how monitored (Settings)",
      {
        f: `IF(OR(${setBlank("installers")},${setBlank("monitoring")}),"Not set","Set")`,
      },
      S.text,
    ],
    [
      "Change restrictions written and approved (Settings)",
      {
        f: `IF(OR(${setBlank("logical")},${setBlank("physical")},${setBlank("restrictionsBy")},NOT(ISNUMBER(${SET.restrictionsOn}))),"No","Yes")`,
      },
      S.text,
    ],
    [
      "What an assessor would ask about first",
      {
        f: `IF(B3+B7+B13+B14=0,"All sheets are empty: write a baseline for each kind of system in scope",IF(B10>0,"Changes made before they were approved or analyzed",IF(B3=0,"No baselines: write one for each kind of system in scope",IF(B16="Not chosen","Choose an allow-list or a deny-list on Settings",IF(AND(LEFT(B16,5)="Allow",B13=0),"Allow-list chosen but no software listed as allowed",IF(AND(LEFT(B16,4)="Deny",B14=0),"Deny-list chosen but no software listed as denied",IF(B5>0,"Baselines missing settings, needed ports and services or enforcement",IF(B18="No","Write and approve who may make changes on Settings",IF(B17="Not set","Set who may install software and how installs are monitored",IF(B11>0,"Approved changes with no security impact analysis",IF(B12>0,"Baselines not updated after a change",IF(B6+B15>0,"Baselines or software list due for a review",IF(B7=0,"No changes logged yet: log each change as it is requested","Nothing open today")))))))))))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      `Evidence for NIST SP 800-171 ${NIST_IDS.join(", ")} (CM.L2-3.4.1 to CM.L2-3.4.9 at CMMC Level 2). The checks are our reading of what a self-assessment looks for; SP 800-171 sets no columns, settings standard or review interval. General information, not legal advice or a certification. Not affiliated with DoD or NIST.`,
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  today: "B2",
  baselines: "B3",
  baselinesInOrder: "B4",
  baselineGaps: "B5",
  baselineDue: "B6",
  changes: "B7",
  recent: "B8",
  pending: "B9",
  outOfOrder: "B10",
  noImpact: "B11",
  baselineNotUpdated: "B12",
  allowed: "B13",
  denied: "B14",
  softwareDue: "B15",
  policy: "B16",
  installs: "B17",
  restrictions: "B18",
  verdict: "B19",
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
    `<col min="1" max="1" width="70" customWidth="1"/><col min="2" max="2" width="72" customWidth="1"/>`,
    "",
    {},
  );
}

// ---- Read me ----

/** The SP 800-171A objectives for 3.4.1-3.4.9, from apps/cmmc's extracted official text. */
export function objectives() {
  return NIST_IDS.flatMap((id) => {
    const req = official.level2.find((x) => x.nistId === id);
    if (!req) throw new Error(`official-text.json has no ${id}`);
    return req.objectives.map((o) => ({ nistId: id, text: o }));
  });
}

const BASE = `${BASELINE_SHEET}`;
const INVENTORY =
  "the free asset inventory template (the system inventory: hardware, software, firmware, documentation), reviewed on its own date";
/** Where the file shows each objective, by requirement, in official-text.json order. */
const WHERE_BY_ID = {
  "3.4.1": [
    `${BASE}: one approved row per kind of system.`,
    `${BASE}: Operating system and version, Firmware, Software included and Settings written in (the documentation).`,
    `${BASE}: Last reviewed, asked again after the Settings interval; the Change log's Baseline updated column.`,
    `Not in this file: ${INVENTORY}.`,
    `Not in this file: ${INVENTORY}.`,
    `Not in this file: ${INVENTORY}.`,
  ],
  "3.4.2": [
    `${BASE}: Settings source and Settings written in.`,
    `${BASE}: How enforced and Systems last checked.`,
  ],
  "3.4.3": [
    `${CHANGE_SHEET}: one row per change, from Requested on.`,
    `${CHANGE_SHEET}: Security impact and Impact analyzed on.`,
    `${CHANGE_SHEET}: Decision, Decided by and Decided on.`,
    `${CHANGE_SHEET}: Made by, Made on and Baseline updated.`,
  ],
  "3.4.4": [
    `${CHANGE_SHEET}: Security impact and Impact analyzed on, checked to be no later than Made on.`,
  ],
  "3.4.5": [
    `${SETTINGS_SHEET}: Where and how changes may be made in person.`,
    `${SETTINGS_SHEET}: the same cell, written down.`,
    `${SETTINGS_SHEET}: the two Change restrictions approval cells (who and when).`,
    `Not shown by a sheet: the locked server closet or network rack, and who holds the key (the visitor log template's Access devices sheet lists keys).`,
    `${SETTINGS_SHEET}: Who may make changes to systems.`,
    `${SETTINGS_SHEET}: the same cell, written down.`,
    `${SETTINGS_SHEET}: the two Change restrictions approval cells (who and when).`,
    `${CHANGE_SHEET}: Made by on each change, against the people Settings allows; and admin rights limited to them on the systems.`,
  ],
  "3.4.6": [
    `${BASE}: Ports, protocols and services needed, per kind of system.`,
    `${BASE}: Turned off or blocked, How enforced and Systems last checked.`,
  ],
  // 3.4.7: programs, functions, ports, protocols, services, each with three objectives.
  "3.4.7": ["programs", "functions", "ports", "protocols", "services"].flatMap((what) => [
    `${BASE}: Ports, protocols and services needed${what === "programs" ? " and Software included; the Software sheet" : ""} (the essential ${what}).`,
    `${BASE}: Turned off or blocked (the nonessential ${what}).`,
    `${BASE}: How enforced and Systems last checked (the nonessential ${what} kept off)${what === "programs" ? "; the Software sheet's Denied entries" : ""}.`,
  ]),
  "3.4.8": [
    `${SETTINGS_SHEET}: Software policy, allow-list or deny-list.`,
    `${SOFTWARE_SHEET}: each entry Allowed or Denied, with who approved it.`,
    `Not shown by a sheet: the tool that enforces it (AppLocker, WDAC, Intune, the antivirus's application control); name it in the Software sheet's Notes.`,
  ],
  "3.4.9": [
    `${SETTINGS_SHEET}: Who may install software.`,
    `${SETTINGS_SHEET}: Who may install software; users without admin rights on the Baselines sheet's systems.`,
    `${SETTINGS_SHEET}: How software installs are monitored.`,
  ],
};
export const WHERE = NIST_IDS.flatMap((id) => WHERE_BY_ID[id]);

export const READ_ME = [
  "Configuration management: how to use it",
  `Evidence for the Configuration Management family of NIST SP 800-171 Rev. 2, requirements ${NIST_IDS.join(", ")} (CM.L2-3.4.1 to CM.L2-3.4.9 at CMMC Level 2). Level 1 has no configuration management requirement. Shaded cells are yours; the Check columns are worked out as you type.`,
  `${SETTINGS_SHEET} first: choose an allow-list or a deny-list, say who may install software and how installs are monitored, and write who may make changes and where. The review interval starts at ${REVIEW_MONTHS} months (our default, not a rule).`,
  `${BASELINE_SHEET}: one row per kind of system that is set up the same way (office PCs, the CAM workstation, the file server, the firewall, a machine controller that holds CUI programs). Record what is on it, where its security settings are written, what it needs and what is turned off, how the settings are kept in place and when the systems were last checked against it. The Check names the first gap.`,
  `${CHANGE_SHEET}: one row per change, from the request to the baseline update. Analyze the security impact and get the decision before the change is made: the Check flags a change made before it was approved, after a disapproval, or before its impact was analyzed. Routine patches on the normal schedule can be one row per patch cycle; say so in your policy.`,
  `${SOFTWARE_SHEET}: on an allow-list, every program that may run; on a deny-list, every program that may not. Who approved each and when it was last reviewed.`,
  `The system inventory half of 3.4.1 (every asset with its hardware, software and firmware) is the free asset inventory template (https://marisstella.app/cmmc${ASSET_PATH}).`,
  `Moving to ${SHORT_NAME}: attach this file as evidence on 3.4.1 to 3.4.9 (the Level 2 plan keeps evidence on each requirement). Every file is hashed with SHA-256 as it arrives.`,
  "General information, not legal advice or a certification. Not affiliated with DoD or NIST. Free template from https://marisstella.app/cmmc/cmmc-configuration-management-template",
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
    [BASELINE_SHEET, BASELINE_COLUMNS],
    [CHANGE_SHEET, CHANGE_COLUMNS],
    [SOFTWARE_SHEET, SOFTWARE_COLUMNS],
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
  BASELINE_SHEET,
  CHANGE_SHEET,
  SOFTWARE_SHEET,
  SETTINGS_SHEET,
  "Summary",
  "Read me",
];
const RECORD_SHEETS = [
  [BASELINE_SHEET, BASELINE_COLUMNS, LAST_BASELINE],
  [CHANGE_SHEET, CHANGE_COLUMNS, LAST_CHANGE],
  [SOFTWARE_SHEET, SOFTWARE_COLUMNS, LAST_SOFTWARE],
];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames>${RECORD_SHEETS.map(([name, cols, last], i) => `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${xml(`'${name}'!$A$1:$${letter(cols.length - 1)}$${last}`)}</definedName>`).join("")}</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `baselines`, `changes`, `software` (tests): rows keyed by column keys (dates
 * as Excel day numbers); `settings`: Settings values by key. `cached` (default true) writes an empty
 * cached result in every formula cell; tests pass false so LibreOffice calculates every cell. The
 * published template is blank apart from the review interval.
 */
export function buildConfigWorkbook({
  baselines = [],
  changes = [],
  software = [],
  settings = {},
  cached = true,
} = {}) {
  if (baselines.length > BASELINE_ROWS) throw new Error(`at most ${BASELINE_ROWS} baselines`);
  if (changes.length > CHANGE_ROWS) throw new Error(`at most ${CHANGE_ROWS} changes`);
  if (software.length > SOFTWARE_ROWS) throw new Error(`at most ${SOFTWARE_ROWS} software rows`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    [
      "xl/worksheets/sheet1.xml",
      recordSheet(BASELINE_COLUMNS, BASELINE_ROWS, baselines, baselineFormula, cached),
    ],
    [
      "xl/worksheets/sheet2.xml",
      recordSheet(CHANGE_COLUMNS, CHANGE_ROWS, changes, changeFormula, cached),
    ],
    [
      "xl/worksheets/sheet3.xml",
      recordSheet(SOFTWARE_COLUMNS, SOFTWARE_ROWS, software, softwareFormula, cached),
    ],
    ["xl/worksheets/sheet4.xml", settingsSheet(settings)],
    ["xl/worksheets/sheet5.xml", summarySheet()],
    ["xl/worksheets/sheet6.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/** The nine requirements with their score weight and POA&M verdict, from sprs.mjs/poam-rules.mjs. */
export function cmRequirements() {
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
export function configManagementPage({ cite, statusBox, sourcesList, cta }) {
  const obj = objectives();
  const reqs = cmRequirements();
  const total = reqs.reduce((s, r) => s + r.weight, 0);
  const onPoam = reqs.filter((r) => r.poam.status === "yes").map((r) => r.nistId);
  const fivePoint = reqs.filter((r) => r.weight === 5).map((r) => r.nistId);
  const verdict = { yes: "Yes", no: "No", never: "Never", partial: "In part" };
  const link = (id) => {
    const r = reqs.find((x) => x.nistId === id);
    return `<a href="${r?.path}">${id}</a>`;
  };
  const and = (ids) =>
    ids.length < 2 ? ids.join("") : `${ids.slice(0, -1).join(", ")} and ${ids[ids.length - 1]}`;
  const faq = [
    {
      q: "What is a baseline configuration for CMMC?",
      a: `The documented, approved setup of a kind of system: its operating system or firmware, the software on it and its security settings. 3.4.1 asks that one is established and kept up to date, and 3.4.2 that the security settings in it are enforced. A small shop usually writes one per kind of system (office PCs, the CAM workstation, the file server, the firewall) rather than one per machine. SP 800-171 does not name a settings standard; a CIS Benchmark, a DISA STIG, Microsoft's security baseline or the vendor's hardening guide are common starting points.`,
    },
    {
      q: "Does every Windows update need a change request?",
      a: "SP 800-171 does not say. 3.4.3 asks that changes are tracked, reviewed, approved or disapproved and logged; many small shops treat the monthly patch cycle as one pre-approved change and log it once per cycle, and give a new program, a firewall rule or a new device its own row. Whatever you choose, write it in your configuration management policy and follow it.",
    },
    {
      q: "What does analyzing the security impact of a change mean for a small shop?",
      a: `3.4.4 asks that the impact is looked at before the change is made. For most changes that is a few lines: does it open a port, add an account or a cloud service, touch CUI, or loosen a setting in the baseline? "None found" is an answer, if it is written down before the change. The Change log's Check flags a change whose impact was analyzed after it was made.`,
    },
    {
      q: "Allow-list or deny-list?",
      a: `3.4.8 lets you choose either: deny-by-exception (block named software) or deny-all, permit-by-exception (only named software may run). The objectives ask that you specify which, list the software, and implement it. An allow-list is the stronger control and is what Windows tools like AppLocker and App Control for Business enforce; a deny-list is easier to start. Pick one on the Settings sheet.`,
    },
    {
      q: "Can employees install their own software?",
      a: "3.4.9 asks for a policy on software users install, that installs are controlled by it, and that they are monitored. Most small shops remove local admin rights so only IT installs software, and watch installs through their endpoint management or antivirus console. Write who may install and how you watch on the Settings sheet.",
    },
    {
      q: "Can these go on a POA&M?",
      a: `The nine are worth ${total} points together in the SPRS score. Under 32 CFR 170.21 only 1-point requirements (and a few named exceptions) may sit open on a Level 2 POA&amp;M, so ${and(onPoam) || "none of them"} can, and ${and(fivePoint)}, worth 5 points each, must be met before the assessment. The <a href="${POAM_PATH}">POA&amp;M rules page</a> lists all 110.`,
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, TODAY, EDATE, COUNTIF, COUNTIFS), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: CM_PATH,
    kind: "faq",
    title: `Free CMMC configuration management template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free CMMC configuration management template in Excel for NIST 800-171 3.4.1-3.4.9: baselines, a change log with impact analysis, software allow-list.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free CMMC configuration management template</h1>
<p class="lead">Baseline configurations, a change log and a software allow-list for a small defense shop, in Excel: the
records for the Configuration Management family of ${cite("nist-800-171r2", "NIST SP 800-171")}, requirements
${NIST_IDS.map(link).join(", ")} (CM.L2-3.4.1 to CM.L2-3.4.9 at CMMC Level 2). The office PCs, the CAM workstation,
the firewall, a new CAM program or a firewall rule: each gets a row. No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${CM_FILE}" download>Download the configuration management template (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
${statusBox()}
<h2>What is in it</h2>
<ul>
  <li><strong>Baselines:</strong> ${BASELINE_ROWS} rows, one per kind of system: what it covers, its operating system or
  firmware, the software on it, the settings source (a CIS Benchmark, a STIG, the vendor's guide or your own) and where
  the settings are written, the ports, protocols and services it needs and what is turned off, how the settings are
  enforced, when the systems were last checked against it, and who approved it. A <em>Check</em> names the first gap
  or says In order.</li>
  <li><strong>Change log:</strong> ${CHANGE_ROWS} rows from request to baseline update: the security impact and when it
  was analyzed, approved, disapproved or pending, who made it and when, and whether the baseline was updated. Its
  <em>Check</em> flags a change made before it was approved, after a disapproval, or before its impact was analyzed.</li>
  <li><strong>Software:</strong> ${SOFTWARE_ROWS} rows for the allow-list or the deny-list, who approved each entry and
  its last review.</li>
  <li><strong>Settings:</strong> what SP 800-171A asks you to define: allow-list or deny-list, who may install software
  and how installs are monitored, who may make changes and where, who approved those restrictions, and the review
  interval (${REVIEW_MONTHS} months, our default).</li>
  <li><strong>Summary:</strong> baselines with gaps, changes made out of order or waiting for a decision, baselines not
  updated after a change, the software counts, and the first thing an assessor would ask about.</li>
  <li><strong>Read me:</strong> each of the ${obj.length} assessment objectives and where the file shows it, then every
  column.</li>
</ul>
<p>The system inventory that 3.4.1 also asks for (every asset with its hardware, software and firmware) is the free
<a href="${ASSET_PATH}">asset inventory template</a>; the baselines here name the assets they cover by its tags.</p>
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
<h2>What a small shop usually gets wrong</h2>
<p>Our reading, not a rule:</p>
<ul>
  <li><strong>A baseline nobody wrote down.</strong> Every PC was set up the same way by the IT provider, but the
  settings live in their head or their tool. 3.4.1 and 3.4.2 ask for a baseline that is established and documented; ask
  the provider for the Group Policy or Intune profile names and the settings source, and put them in the row.</li>
  <li><strong>Changes approved after the fact.</strong> A new CAM post-processor or a remote access tool goes in on a
  busy Friday and is written up later. 3.4.4 asks for the security impact <em>before</em> the change; the Check
  compares the dates.</li>
  <li><strong>Everyone is a local admin.</strong> Then anyone can install anything, and neither 3.4.8 nor 3.4.9 holds.
  Removing admin rights is the usual first step for both.</li>
  <li><strong>Machine controllers left out.</strong> A CNC controller or a probing PC that stores CUI programs is in
  scope too: give it a baseline (its firmware and what it connects to), even if the only enforcement is "not on the
  internet, USB locked".</li>
  <li><strong>Nothing listed as turned off.</strong> 3.4.7 has fifteen objectives: essential and nonessential programs,
  functions, ports, protocols and services each defined and the nonessential ones restricted. A baseline that only
  lists what is on answers half of them.</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} tracks the 110 Level 2 requirements with the evidence on each: attach this workbook to 3.4.1 to 3.4.9 and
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
