// Free CMMC risk assessment and vulnerability scan template (.xlsx), built with the site (nothing
// committed): the records a small shop keeps for the Risk Assessment family of NIST SP 800-171 Rev. 2,
// requirements 3.11.1 (periodically assess risk), 3.11.2 (scan for vulnerabilities periodically and
// when new ones are identified) and 3.11.3 (remediate vulnerabilities in accordance with risk
// assessments), RA.L2-3.11.1 to RA.L2-3.11.3 at CMMC Level 2.
//
// Three record sheets and a Settings sheet:
// - "Risks": a risk register, one row per risk, with a worked-out Risk level (likelihood x impact on a
//   three-step scale, ours) and a Check naming the first gap (no owner, high risk with no action date,
//   action overdue, reassessment due...).
// - "Vulnerabilities": every finding from a scan, an advisory or a test, with a worked-out Fix by from
//   the Settings windows and a Check (overdue, fixed but not rescanned, accepted with no risk row...).
// - "Scans": one row per scan run, scheduled or for a new vulnerability, systems or applications, so the
//   Summary can show the last scheduled scan of each and when the next is due.
// - "Settings": the frequencies SP 800-171A asks the shop to define (how often to assess risk, how often
//   to scan) and the fix windows by severity. Every value is ours as a default, stated as such: neither
//   SP 800-171 nor 800-171A sets a frequency, a scale or a deadline.
// A Summary counts what is open, and the Read me maps each of the nine SP 800-171A assessment
// objectives for 3.11.1-3.11.3 (taken from apps/cmmc's official-text.json, so the wording cannot drift)
// to the sheet that shows it.
//
// There is no app import for this file (the workspace keeps it as evidence on 3.11.1-3.11.3, hashed on
// arrival); test/risk-assessment.test.mjs recalculates it in LibreOffice.
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { POAM_PATH, poamVerdict } from "./poam-rules.mjs";
import { SHORT_NAME } from "./site.mjs";
import { REQUIREMENTS } from "./sprs.mjs";

export const RISK_PATH = "/cmmc-risk-assessment-template";
export const RISK_FILE = "cmmc-risk-assessment-template.xlsx";
export const RISK_SHEET = "Risks";
export const VULN_SHEET = "Vulnerabilities";
export const SCAN_SHEET = "Scans";
export const SETTINGS_SHEET = "Settings";
export const RISK_ROWS = 200;
export const VULN_ROWS = 500;
export const SCAN_ROWS = 200;
export const FIRST = 2;
export const NIST_IDS = ["3.11.1", "3.11.2", "3.11.3"];

/** The template's defaults (ours, not a rule): the user changes them on the Settings sheet. */
export const DEFAULTS = {
  riskMonths: 12,
  scanDays: 30,
  fixDays: { Critical: 15, High: 30, Medium: 90, Low: 180 },
};

export const YES_NO = ["Yes", "No"];
export const LEVELS = ["Low", "Medium", "High"];
export const RESPONSES = ["Reduce", "Accept", "Transfer", "Avoid"];
export const RISK_STATUSES = ["Open", "In progress", "Done", "Accepted"];
export const TARGETS = ["System", "Application"];
export const FINDING_SOURCES = [
  "Scheduled scan",
  "Scan for a new vulnerability",
  "Vendor advisory",
  "Penetration test",
  "Other",
];
export const SEVERITIES = ["Critical", "High", "Medium", "Low"];
export const VULN_STATUSES = ["Open", "Fixed", "Risk accepted"];
export const SCAN_KINDS = ["Scheduled", "New vulnerability"];
export const COVERS = ["Systems", "Applications", "Both"];

const letter = (i) => String.fromCharCode(65 + i);

// ---- Settings (fixed cells, read by every formula) ----

/** Settings rows: [key, label, default]. Row n+2 holds entry n; the value is in column B. */
export const SETTINGS_ROWS = [
  ["riskMonths", "Assess risk every (months)", DEFAULTS.riskMonths],
  ["scanDays", "Run a scheduled vulnerability scan every (days)", DEFAULTS.scanDays],
  ...SEVERITIES.map((s) => [`fix${s}`, `Fix a ${s} finding within (days)`, DEFAULTS.fixDays[s]]),
];
export const SET = Object.fromEntries(
  SETTINGS_ROWS.map(([k], i) => [k, `'${SETTINGS_SHEET}'!$B$${i + 2}`]),
);

function settingsSheet() {
  const rows = [
    row(1, [cell("A1", "Settings: your defined frequencies and fix windows", S.title)]),
    ...SETTINGS_ROWS.map(([, label, v], i) =>
      row(i + 2, [cell(`A${i + 2}`, label, S.bold), cell(`B${i + 2}`, v, S.input)]),
    ),
  ];
  const n = SETTINGS_ROWS.length + 3;
  rows.push(
    row(n, [
      cell(
        `A${n}`,
        "SP 800-171A asks you to define how often you assess risk and how often you scan; these cells are where you define it, and every Check and the Summary follow them. The numbers filled in are our defaults, not a rule: NIST SP 800-171 and 800-171A set no frequency, scale or deadline. Put the same numbers in your risk assessment and vulnerability management policy.",
        S.note,
      ),
    ]),
  );
  return sheetXml(
    rows,
    `<col min="1" max="1" width="56" customWidth="1"/><col min="2" max="2" width="14" customWidth="1"/>`,
    "",
    {
      validation: `<dataValidations count="1"><dataValidation type="whole" operator="greaterThan" allowBlank="0" showErrorMessage="1" errorTitle="Number" error="Enter a whole number greater than 0." sqref="B2:B${SETTINGS_ROWS.length + 1}"><formula1>0</formula1></dataValidation></dataValidations>`,
    },
  );
}

// ---- columns ----

/** Risk register columns. `calc`: worked out; `check`: the row's Check. */
export const RISK_COLUMNS = [
  {
    key: "id",
    header: "Risk ID",
    width: 9,
    about:
      "A short number you choose, such as R-01. Vulnerabilities point to it when one is accepted.",
  },
  {
    key: "asset",
    header: "System, asset or process",
    width: 22,
    wrap: true,
    about:
      "What is at risk: the file server with customer drawings, the CAM workstations, email, the laptop that travels, the backup drive, a supplier's portal.",
  },
  {
    key: "threat",
    header: "What could go wrong",
    width: 30,
    wrap: true,
    about:
      "The threat and the weakness together, in a sentence: ransomware through a phishing email; a drawing sent to the wrong customer; a former employee's account still working.",
  },
  {
    key: "likelihood",
    header: "Likelihood",
    width: 10,
    list: LEVELS,
    about: "Low, Medium or High: how likely it is in the next year, as things stand today.",
  },
  {
    key: "impact",
    header: "Impact",
    width: 10,
    list: LEVELS,
    about:
      "Low, Medium or High: how bad it would be for the shop, its customers and its people (operations, assets, reputation, individuals).",
  },
  {
    key: "level",
    header: "Risk level",
    width: 10,
    calc: true,
    about:
      "Worked out: likelihood times impact with Low = 1, Medium = 2, High = 3; 6 or 9 is High, 3 or 4 is Medium, 1 or 2 is Low. Our scale, not a rule.",
  },
  { key: "owner", header: "Owner", width: 16, about: "The person who sees the response through." },
  {
    key: "response",
    header: "Response",
    width: 11,
    list: RESPONSES,
    about:
      "Reduce (add a safeguard), Accept (live with it, approved by someone who can), Transfer (insurance, a provider) or Avoid (stop doing the risky thing).",
  },
  {
    key: "action",
    header: "Action or safeguard",
    width: 28,
    wrap: true,
    about:
      "What you will do, and the NIST SP 800-171 requirement it serves if there is one, such as 3.5.3 multifactor sign-in for email.",
  },
  {
    key: "due",
    header: "Action due",
    width: 12,
    date: true,
    about: "When the action should be done. A High risk still open needs one.",
  },
  {
    key: "status",
    header: "Status",
    width: 11,
    list: RISK_STATUSES,
    about: "Open, In progress, Done (the action is finished) or Accepted.",
  },
  {
    key: "acceptedBy",
    header: "Accepted by",
    width: 16,
    about: "For an accepted risk: the owner or manager who accepted it, by name.",
  },
  {
    key: "assessed",
    header: "Last assessed",
    width: 12,
    date: true,
    about:
      "The date this risk was last looked at. The sheet asks again once the Settings interval has passed.",
  },
  {
    key: "check",
    header: "Check",
    width: 32,
    check: true,
    about: "Worked out: the first gap on the row, or In order.",
  },
  { key: "notes", header: "Notes", width: 26, wrap: true, about: "Anything else." },
];

/** Vulnerability columns. */
export const VULN_COLUMNS = [
  {
    key: "found",
    header: "Found on",
    width: 12,
    date: true,
    about: "The date the finding was reported: the scan date, or the day the advisory came out.",
  },
  {
    key: "system",
    header: "System or application",
    width: 22,
    wrap: true,
    about: "Where it was found: a computer's name, the firewall, the CAM software, the ERP.",
  },
  {
    key: "target",
    header: "System or app",
    width: 12,
    list: TARGETS,
    about:
      "System (an operating system, a device, the network) or Application (software running on it). SP 800-171A asks about both.",
  },
  {
    key: "source",
    header: "How it was found",
    width: 18,
    list: FINDING_SOURCES,
    about:
      "Scheduled scan, Scan for a new vulnerability, Vendor advisory, Penetration test or Other.",
  },
  {
    key: "finding",
    header: "Finding (CVE or name)",
    width: 28,
    wrap: true,
    about:
      "The CVE number or the scanner's name for it, and a few words: CVE-2026-12345, remote code execution in the VPN client.",
  },
  {
    key: "severity",
    header: "Severity",
    width: 10,
    list: SEVERITIES,
    about:
      "Critical, High, Medium or Low: the scanner's rating, raised if the system holds CUI or faces the internet.",
  },
  {
    key: "fixBy",
    header: "Fix by",
    width: 12,
    calc: true,
    date: true,
    about: "Worked out: the date found plus the Settings window for its severity.",
  },
  {
    key: "status",
    header: "Status",
    width: 12,
    list: VULN_STATUSES,
    about:
      "Open, Fixed (patched, upgraded or reconfigured) or Risk accepted (left as is, with a row on Risks saying why).",
  },
  {
    key: "fixed",
    header: "Fixed on",
    width: 12,
    date: true,
    about: "The date the fix went in.",
  },
  {
    key: "verified",
    header: "Rescan confirmed",
    width: 10,
    list: YES_NO,
    about: "Yes when a later scan no longer reports it.",
  },
  {
    key: "riskId",
    header: "Risk ID",
    width: 9,
    about: "For an accepted finding: the Risk ID of its row on the Risks sheet.",
  },
  {
    key: "check",
    header: "Check",
    width: 32,
    check: true,
    about: "Worked out: the first gap on the row, an open finding's state, or Closed.",
  },
  { key: "notes", header: "Notes", width: 26, wrap: true, about: "Anything else." },
];

/** Scan log columns. */
export const SCAN_COLUMNS = [
  { key: "date", header: "Scan date", width: 12, date: true, about: "The day the scan ran." },
  {
    key: "kind",
    header: "Kind",
    width: 16,
    list: SCAN_KINDS,
    about:
      "Scheduled (the regular scan at the Settings interval) or New vulnerability (run because an advisory named something you use).",
  },
  {
    key: "covers",
    header: "Covers",
    width: 12,
    list: COVERS,
    about:
      "Systems (operating systems, devices, the network), Applications (the software on them) or Both.",
  },
  {
    key: "scope",
    header: "What was scanned",
    width: 26,
    wrap: true,
    about: "Which machines, address ranges or programs: every office PC and the file server.",
  },
  {
    key: "tool",
    header: "Tool",
    width: 18,
    about: "The scanner or service used, or the IT provider who ran it.",
  },
  { key: "by", header: "Run by", width: 16, about: "Who ran it or received the report." },
  {
    key: "findings",
    header: "Findings",
    width: 9,
    about: "How many findings it reported. Add each one worth fixing to Vulnerabilities.",
  },
  {
    key: "report",
    header: "Report file",
    width: 24,
    about: "The name of the saved report, kept as evidence (attach it beside this file).",
  },
  {
    key: "check",
    header: "Check",
    width: 30,
    check: true,
    about: "Worked out: the first gap on the row, or Recorded.",
  },
  { key: "notes", header: "Notes", width: 26, wrap: true, about: "Anything else." },
];

const colMap = (cols) => Object.fromEntries(cols.map((c, i) => [c.key, letter(i)]));
export const RCOL = colMap(RISK_COLUMNS);
export const VCOL = colMap(VULN_COLUMNS);
export const SCOL = colMap(SCAN_COLUMNS);

export const RISK_TEXT = {
  noThreat: "Describe what could go wrong",
  noRating: "Rate likelihood and impact",
  noOwner: "Name an owner",
  noStatus: "Choose a status",
  noResponse: "Choose a response",
  noAcceptor: "Accepted: name who accepted it",
  highNoDue: "High risk: set an action due date",
  overdue: "Action overdue",
  neverAssessed: "Never assessed: enter the date",
  reassess: "Reassessment due",
  inOrder: "In order",
};
export const VULN_TEXT = {
  noDate: "Enter the date found",
  noSeverity: "Choose a severity",
  noStatus: "Choose a status",
  noRisk: "Accepted: add it to Risks and enter the Risk ID",
  noFixDate: "Enter the date fixed",
  noRescan: "Fixed: confirm with a rescan",
  overdue: "Overdue",
  open: "Open, inside its window",
  fixedLate: "Closed, fixed after its window",
  closed: "Closed",
};
export const SCAN_TEXT = {
  noDate: "Enter the scan date",
  noKind: "Choose the kind",
  noCovers: "Choose what it covered",
  noTool: "Name the tool",
  noReport: "Name the report file",
  recorded: "Recorded",
};

function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

const chain = (pairs, last) =>
  pairs.reduceRight((acc, [cond, text]) => `IF(${cond},"${text}",${acc})`, `"${last}"`);

const steps = (ref) => `IF(${ref}="High",3,IF(${ref}="Medium",2,IF(${ref}="Low",1,0)))`;

export function riskLevelFormula(r) {
  const c = (k) => `${RCOL[k]}${r}`;
  const p = `${steps(c("likelihood"))}*${steps(c("impact"))}`;
  return `IF(OR(${c("likelihood")}="",${c("impact")}=""),"",IF(${p}>=6,"High",IF(${p}>=3,"Medium","Low")))`;
}

export function riskFormula(r) {
  const c = (k) => `${RCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const st = c("status");
  const active = `OR(${st}="Open",${st}="In progress")`;
  const body = chain(
    [
      [blank("threat"), RISK_TEXT.noThreat],
      [`OR(${blank("likelihood")},${blank("impact")})`, RISK_TEXT.noRating],
      [blank("owner"), RISK_TEXT.noOwner],
      [blank("status"), RISK_TEXT.noStatus],
      [`AND(${blank("response")},${st}<>"Done")`, RISK_TEXT.noResponse],
      [`AND(${st}="Accepted",${blank("acceptedBy")})`, RISK_TEXT.noAcceptor],
      [`AND(${active},${c("level")}="High",NOT(ISNUMBER(${c("due")})))`, RISK_TEXT.highNoDue],
      [`AND(${active},ISNUMBER(${c("due")}),${c("due")}<TODAY())`, RISK_TEXT.overdue],
      [`NOT(ISNUMBER(${c("assessed")}))`, RISK_TEXT.neverAssessed],
      [`EDATE(${c("assessed")},${SET.riskMonths})<=TODAY()`, RISK_TEXT.reassess],
    ],
    RISK_TEXT.inOrder,
  );
  return `IF(AND(${blank("id")},${blank("asset")},${blank("threat")}),"",${body})`;
}

export function fixByFormula(r) {
  const c = (k) => `${VCOL[k]}${r}`;
  const days = SEVERITIES.reduceRight(
    (acc, s) => `IF(${c("severity")}="${s}",${SET[`fix${s}`]},${acc})`,
    `""`,
  );
  return `IF(OR(NOT(ISNUMBER(${c("found")})),${c("severity")}=""),"",${c("found")}+${days})`;
}

export function vulnFormula(r) {
  const c = (k) => `${VCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const st = c("status");
  const due = c("fixBy");
  const body = chain(
    [
      [`NOT(ISNUMBER(${c("found")}))`, VULN_TEXT.noDate],
      [blank("severity"), VULN_TEXT.noSeverity],
      [blank("status"), VULN_TEXT.noStatus],
      [`AND(${st}="Risk accepted",${blank("riskId")})`, VULN_TEXT.noRisk],
      [`AND(${st}="Fixed",NOT(ISNUMBER(${c("fixed")})))`, VULN_TEXT.noFixDate],
      [`AND(${st}="Fixed",${c("verified")}<>"Yes")`, VULN_TEXT.noRescan],
      [`AND(${st}="Open",ISNUMBER(${due}),${due}<TODAY())`, VULN_TEXT.overdue],
      [`${st}="Open"`, VULN_TEXT.open],
      [`AND(${st}="Fixed",ISNUMBER(${due}),${c("fixed")}>${due})`, VULN_TEXT.fixedLate],
    ],
    VULN_TEXT.closed,
  );
  return `IF(AND(${blank("system")},${blank("finding")}),"",${body})`;
}

export function scanFormula(r) {
  const c = (k) => `${SCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const body = chain(
    [
      [`NOT(ISNUMBER(${c("date")}))`, SCAN_TEXT.noDate],
      [blank("kind"), SCAN_TEXT.noKind],
      [blank("covers"), SCAN_TEXT.noCovers],
      [blank("tool"), SCAN_TEXT.noTool],
      [blank("report"), SCAN_TEXT.noReport],
    ],
    SCAN_TEXT.recorded,
  );
  return `IF(AND(${blank("date")},${blank("kind")},${blank("tool")}),"",${body})`;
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

const rng = (sheet, col, k, rows) =>
  `'${sheet}'!$${col[k]}$${FIRST}:$${col[k]}$${FIRST + rows - 1}`;
const rr = (k) => rng(RISK_SHEET, RCOL, k, RISK_ROWS);
const vr = (k) => rng(VULN_SHEET, VCOL, k, VULN_ROWS);
const sr = (k) => rng(SCAN_SHEET, SCOL, k, SCAN_ROWS);

/**
 * The latest scan date of `kind` whose Covers is `covers` or Both (0 when none). No IF inside the
 * SUMPRODUCT: Excel before dynamic arrays evaluates an IF there as one value. A date typed as text
 * makes it 0, and that row's Check already says "Enter the scan date".
 */
const lastScan = (kind, covers) =>
  `IFERROR(SUMPRODUCT(MAX((${sr("kind")}="${kind}")*((${sr("covers")}="${covers}")+(${sr("covers")}="Both"))*${sr("date")})),0)`;

/**
 * Summary lines: [key, label, value or formula, style]. `ref(key)` gives another line's cell, so the
 * order can change without breaking formulas.
 */
export function summaryLines() {
  const keys = [];
  const ref = (k) => {
    const i = keys.indexOf(k);
    if (i < 0) throw new Error(`summary has no ${k} above it`);
    return `B${i + 1}`;
  };
  const rc = (t) => `COUNTIF(${rr("check")},"${t}")`;
  const vc = (t) => `COUNTIF(${vr("check")},"${t}")`;
  const lines = [];
  const add = (key, label, value, style) => {
    keys.push(key);
    lines.push([key, label, value, style]);
  };
  const dateOrNone = (f) => ({ f: `IF(${f}=0,"None recorded",${f})` });
  add("title", "Risk assessment and vulnerability scans: summary", "", S.title);
  add("today", "Today", { f: "TODAY()" }, S.date);
  add("risks", "Risks listed", { f: `COUNTIF(${rr("check")},"?*")` }, S.int);
  add(
    "highOpen",
    "High risks open or in progress",
    {
      f: `COUNTIFS(${rr("level")},"High",${rr("status")},"Open")+COUNTIFS(${rr("level")},"High",${rr("status")},"In progress")`,
    },
    S.int,
  );
  add("riskOverdue", "Risk actions overdue", { f: rc(RISK_TEXT.overdue) }, S.int);
  add(
    "reassess",
    "Risks due for reassessment or never assessed",
    { f: `${rc(RISK_TEXT.reassess)}+${rc(RISK_TEXT.neverAssessed)}` },
    S.int,
  );
  add("lastRisk", "Last risk assessed on", dateOrNone(`MAX(${rr("assessed")})`), S.date);
  add(
    "nextRisk",
    "Next risk assessment due",
    {
      f: `IF(MAX(${rr("assessed")})=0,"Now",EDATE(MAX(${rr("assessed")}),${SET.riskMonths}))`,
    },
    S.date,
  );
  add(
    "lastSys",
    "Last scheduled scan of systems",
    dateOrNone(lastScan("Scheduled", "Systems")),
    S.date,
  );
  add(
    "lastApp",
    "Last scheduled scan of applications",
    dateOrNone(lastScan("Scheduled", "Applications")),
    S.date,
  );
  add(
    "nextScan",
    "Next scheduled scan due",
    {
      f: `IF(OR(${lastScan("Scheduled", "Systems")}=0,${lastScan("Scheduled", "Applications")}=0),"Now",MIN(${lastScan("Scheduled", "Systems")},${lastScan("Scheduled", "Applications")})+${SET.scanDays})`,
    },
    S.date,
  );
  add(
    "newScans",
    "Scans run for a new vulnerability",
    { f: `COUNTIF(${sr("kind")},"${SCAN_KINDS[1]}")` },
    S.int,
  );
  add("vulns", "Vulnerabilities logged", { f: `COUNTIF(${vr("check")},"?*")` }, S.int);
  add("vulnOpen", "Open", { f: `${vc(VULN_TEXT.open)}+${vc(VULN_TEXT.overdue)}` }, S.int);
  add("vulnOverdue", "Open past their fix-by date", { f: vc(VULN_TEXT.overdue) }, S.int);
  add(
    "critOpen",
    "Critical or High still open",
    {
      f: `COUNTIFS(${vr("severity")},"Critical",${vr("status")},"Open")+COUNTIFS(${vr("severity")},"High",${vr("status")},"Open")`,
    },
    S.int,
  );
  add("noRescan", "Fixed, waiting for a rescan", { f: vc(VULN_TEXT.noRescan) }, S.int);
  add("fixedLate", "Fixed after their window", { f: vc(VULN_TEXT.fixedLate) }, S.int);
  const R = ref;
  add(
    "verdict",
    "What an assessor would ask about first",
    {
      f: `IF(${R("risks")}+${R("vulns")}+COUNT(${sr("date")})=0,"All three sheets are empty: assess your risks and record a scan",IF(${R("risks")}=0,"No risks listed: a risk assessment is the first requirement",IF(${R("lastSys")}="None recorded","No scheduled scan of systems recorded",IF(${R("lastApp")}="None recorded","No scheduled scan of applications recorded",IF(${R("vulnOverdue")}>0,"Vulnerabilities open past their fix-by date",IF(${R("highOpen")}>0,"High risks still open: finish the actions or accept them",IF(${R("riskOverdue")}>0,"Risk actions overdue",IF(AND(ISNUMBER(${R("nextScan")}),${R("nextScan")}<=TODAY()),"A scheduled scan is due",IF(${R("reassess")}>0,"Risks due for reassessment",IF(${R("noRescan")}>0,"Fixes not yet confirmed by a rescan","Nothing open today"))))))))))`,
    },
    S.bold,
  );
  add("gap", "", "", S.text);
  add(
    "note",
    "Evidence for NIST SP 800-171 3.11.1, 3.11.2 and 3.11.3 (RA.L2-3.11.1 to RA.L2-3.11.3 at CMMC Level 2). The scale, the frequencies and the fix windows are our defaults, set on the Settings sheet; SP 800-171 and 800-171A set no frequency, scale or deadline. General information, not legal advice or a certification. Not affiliated with DoD or NIST.",
    "",
    S.note,
  );
  return lines;
}
export const SUMMARY = Object.fromEntries(summaryLines().map(([k], i) => [k, `B${i + 1}`]));

function summarySheet() {
  const rows = summaryLines().map(([, label, value, style], i) =>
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

/** The SP 800-171A objectives for 3.11.1-3.11.3, from apps/cmmc's extracted official text. */
export function objectives() {
  return NIST_IDS.flatMap((id) => {
    const req = official.level2.find((x) => x.nistId === id);
    if (!req) throw new Error(`official-text.json has no ${id}`);
    return req.objectives.map((o) => ({ nistId: id, text: o }));
  });
}

/** Which sheet shows each objective, in objectives() order. */
export const WHERE = [
  "Settings: Assess risk every (months), your defined frequency; put the same number in your policy.",
  "Risks: one row per risk with likelihood, impact, owner and Last assessed; the Summary shows the last and the next assessment.",
  "Settings: Run a scheduled vulnerability scan every (days).",
  "Scans: Scheduled rows covering Systems or Both, one per run; the Summary shows the last one and the next due.",
  "Scans: Scheduled rows covering Applications or Both.",
  "Scans: New vulnerability rows covering Systems or Both, run after an advisory (the Vulnerabilities sheet's Vendor advisory rows say which).",
  "Scans: New vulnerability rows covering Applications or Both.",
  "Vulnerabilities: every finding from a scan, an advisory or a test, with its severity.",
  "Vulnerabilities: Fix by from the Settings windows, Fixed on and a rescan; a finding left unfixed is Risk accepted and names its row on Risks.",
];

export const READ_ME = [
  "Risk assessment and vulnerability scans: how to use it",
  "Evidence for the Risk Assessment family of NIST SP 800-171 Rev. 2: 3.11.1 periodically assess risk, 3.11.2 scan for vulnerabilities periodically and when new vulnerabilities are identified, and 3.11.3 remediate vulnerabilities in accordance with risk assessments. At CMMC Level 2 they are RA.L2-3.11.1 to RA.L2-3.11.3. Shaded cells are yours; Risk level, Fix by and the Check columns are worked out as you type.",
  `Settings first: how often you assess risk and how often you scan are yours to define (SP 800-171A asks that they are defined, and sets no number). The template starts at every ${DEFAULTS.riskMonths} months and every ${DEFAULTS.scanDays} days, and fixes Critical, High, Medium and Low findings within ${SEVERITIES.map((s) => DEFAULTS.fixDays[s]).join(", ")} days: our defaults, not a rule. Change them and every Check follows.`,
  "Risks: list what could go wrong with the systems, people and places that handle CUI, rate likelihood and impact Low, Medium or High (our three-step scale), name an owner and a response. An accepted risk names who accepted it. The Check flags a missing owner, a High risk with no action date, an overdue action and a risk not looked at within the Settings interval.",
  "Scans: one row per scan run. Scheduled is the regular scan; New vulnerability is a scan run because an advisory named something you use. Say whether it covered systems, applications or both: SP 800-171A checks each. Keep the scanner's report and name it here.",
  "Vulnerabilities: one row per finding worth tracking. Fix by is the date found plus the window for its severity. A finding you decide not to fix is Risk accepted and points to a row on Risks with the reason, which is how 3.11.3 ties remediation to the risk assessment.",
  `Moving to ${SHORT_NAME}: attach this file as evidence on 3.11.1, 3.11.2 and 3.11.3, with the scanner reports beside it. Every file is hashed with SHA-256 as it arrives, and a requirement you have not met yet goes on the POA&M.`,
  "General information, not legal advice or a certification. Not affiliated with DoD or NIST. Free template from https://marisstella.app/cmmc/cmmc-risk-assessment-template",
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
    [RISK_SHEET, RISK_COLUMNS],
    [VULN_SHEET, VULN_COLUMNS],
    [SCAN_SHEET, SCAN_COLUMNS],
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

export const SHEETS = [RISK_SHEET, VULN_SHEET, SCAN_SHEET, SETTINGS_SHEET, "Summary", "Read me"];
const RECORDS = [
  [RISK_SHEET, RISK_COLUMNS, RISK_ROWS],
  [VULN_SHEET, VULN_COLUMNS, VULN_ROWS],
  [SCAN_SHEET, SCAN_COLUMNS, SCAN_ROWS],
];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames>${RECORDS.map(([name, cols, n], i) => `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${xml(`'${name}'!$A$1:$${letter(cols.length - 1)}$${FIRST + n - 1}`)}</definedName>`).join("")}</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `risks`, `vulns` and `scans` (tests): rows keyed by column keys (dates as
 * Excel day numbers). `cached` (default true) writes an empty cached result in every formula cell;
 * tests pass false so LibreOffice calculates every cell. The published template is blank.
 */
export function buildRiskWorkbook({ risks = [], vulns = [], scans = [], cached = true } = {}) {
  if (risks.length > RISK_ROWS) throw new Error(`at most ${RISK_ROWS} risks`);
  if (vulns.length > VULN_ROWS) throw new Error(`at most ${VULN_ROWS} vulnerabilities`);
  if (scans.length > SCAN_ROWS) throw new Error(`at most ${SCAN_ROWS} scans`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    [
      "xl/worksheets/sheet1.xml",
      recordSheet(
        RISK_COLUMNS,
        RISK_ROWS,
        risks,
        { level: riskLevelFormula, check: riskFormula },
        cached,
      ),
    ],
    [
      "xl/worksheets/sheet2.xml",
      recordSheet(
        VULN_COLUMNS,
        VULN_ROWS,
        vulns,
        { fixBy: fixByFormula, check: vulnFormula },
        cached,
      ),
    ],
    [
      "xl/worksheets/sheet3.xml",
      recordSheet(SCAN_COLUMNS, SCAN_ROWS, scans, { check: scanFormula }, cached),
    ],
    ["xl/worksheets/sheet4.xml", settingsSheet()],
    ["xl/worksheets/sheet5.xml", summarySheet()],
    ["xl/worksheets/sheet6.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/** The three requirements with their score weight and POA&M verdict, from sprs.mjs/poam-rules.mjs. */
export function raRequirements() {
  return NIST_IDS.map((id) => {
    const r = REQUIREMENTS.find((x) => x.nistId === id);
    if (!r) throw new Error(`sprs.mjs has no ${id}`);
    return { ...r, poam: poamVerdict(r), path: `/${r.code.toLowerCase().replaceAll(".", "-")}` };
  });
}

/**
 * @param {{ cite: (id: string, text?: string) => string, statusBox: () => string,
 *   sourcesList: (ids: string[]) => string, cta: string }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function riskAssessmentPage({ cite, statusBox, sourcesList, cta }) {
  const obj = objectives();
  const reqs = raRequirements();
  const total = reqs.reduce((s, r) => s + r.weight, 0);
  const verdict = { yes: "Yes", no: "No", never: "Never", partial: "In part" };
  const faq = [
    {
      q: "Does CMMC require a risk assessment?",
      a: `At Level 2, yes: NIST SP 800-171 3.11.1 (RA.L2-3.11.1) asks you to periodically assess the risk to your operations, assets and people from running the systems that process, store or transmit CUI. Level 1 has no risk assessment requirement. The rule names no method or form; what an assessment checks is that you defined how often and did it that often.`,
    },
    {
      q: "How often do I have to assess risk and scan for vulnerabilities?",
      a: `As often as you define. The SP 800-171A objectives for 3.11.1 and 3.11.2 ask that the frequency "is defined" and then followed; neither SP 800-171 nor 800-171A gives a number. The template starts at a risk assessment every ${DEFAULTS.riskMonths} months and a scheduled scan every ${DEFAULTS.scanDays} days, our defaults, and you change them on the Settings sheet. Scans also have to run when a new vulnerability affecting your systems or applications is identified.`,
    },
    {
      q: "What counts as a vulnerability scan for a small shop?",
      a: "A scanner run against your computers, network devices and the software on them that reports known vulnerabilities, or the same service from your IT provider with the report handed to you. SP 800-171A checks scans of systems and of applications separately, so the Scans sheet records which each run covered. Keep each report: it is the evidence.",
    },
    {
      q: "What if we decide not to fix a vulnerability?",
      a: "3.11.3 asks you to remediate vulnerabilities in accordance with your risk assessment, so a finding you leave in place is a risk decision: mark it Risk accepted on the Vulnerabilities sheet and give it a row on Risks with the reason and the name of whoever accepted it.",
    },
    {
      q: "Can these go on a POA&M?",
      a: `The three are worth ${total} points together in the SPRS score: ${reqs.map((r) => `${r.nistId} is ${r.weight}`).join(", ")}. Under 32 CFR 170.21 only 1-point requirements (and a few named exceptions) may sit open on a Level 2 POA&M, so ${
        reqs
          .filter((r) => r.poam.status === "yes")
          .map((r) => r.nistId)
          .join(" and ") || "none of them"
      } can, and the others must be met before the assessment. The <a href="${POAM_PATH}">POA&amp;M rules page</a> lists all 110.`,
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, TODAY, EDATE, COUNTIF, COUNTIFS, SUMPRODUCT), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: RISK_PATH,
    kind: "faq",
    title: `Free CMMC risk assessment template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free CMMC risk assessment template in Excel for NIST 800-171 3.11.1-3.11.3: risk register, vulnerability scan log and fix-by dates.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free CMMC risk assessment template</h1>
<p class="lead">A risk register, a vulnerability scan log and a findings list for a small defense shop, in Excel: the
records for the Risk Assessment family of ${cite("nist-800-171r2", "NIST SP 800-171")}, requirements
<a href="${reqs[0].path}">3.11.1</a> (periodically assess risk), <a href="${reqs[1].path}">3.11.2</a> (scan for
vulnerabilities periodically and when new ones are identified) and <a href="${reqs[2].path}">3.11.3</a> (remediate
vulnerabilities in accordance with risk assessments), RA.L2-3.11.1 to RA.L2-3.11.3 at CMMC Level 2. No sign-up, no
macros.</p>
<p class="cta"><a class="button" href="/${RISK_FILE}" download>Download the risk assessment template (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
${statusBox()}
<h2>What is in it</h2>
<ul>
  <li><strong>Settings:</strong> how often you assess risk, how often you run a scheduled scan, and how many days you allow
  to fix a Critical, High, Medium and Low finding. SP 800-171A asks that the frequencies are defined; this is where. The
  numbers filled in (every ${DEFAULTS.riskMonths} months, every ${DEFAULTS.scanDays} days, and
  ${SEVERITIES.map((s) => `${DEFAULTS.fixDays[s]}`).join(", ")} days by severity) are our defaults, not a rule.</li>
  <li><strong>Risks:</strong> ${RISK_ROWS} rows: the system, asset or process, what could go wrong, likelihood and impact
  (Low, Medium, High), a worked-out risk level, owner, response, action, due date, status, who accepted it and when it was
  last assessed. A <em>Check</em> column names the first gap or says In order.</li>
  <li><strong>Vulnerabilities:</strong> ${VULN_ROWS} rows, one per finding: where, system or application, how it was found,
  the CVE or name, severity, a worked-out <em>Fix by</em>, status, the fix date, a rescan, and the Risk ID when you accept
  it. Its <em>Check</em> flags overdue findings, fixes not confirmed by a rescan and accepted findings with no risk row.</li>
  <li><strong>Scans:</strong> ${SCAN_ROWS} rows, one per scan: scheduled or for a new vulnerability, systems, applications
  or both, the tool, who ran it and the report file.</li>
  <li><strong>Summary:</strong> high risks open, overdue actions, the last risk assessment and the next one due, the last
  scheduled scan of systems and of applications and the next due, open and overdue findings, and the first thing an
  assessor would ask about.</li>
  <li><strong>Read me:</strong> each assessment objective and where the file shows it, then every column.</li>
</ul>
<h2>What a self-assessment checks</h2>
<p>The assessment objectives for these requirements in ${cite("nist-800-171a", "NIST SP 800-171A")}, and where this file
answers each:</p>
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
${reqs.map((r) => `<tr><td><a href="${r.path}">${r.code}</a></td><td>${official.level2.find((x) => x.nistId === r.nistId)?.kind}</td><td>${r.weight}</td><td>${verdict[r.poam.status]}: ${xml(r.poam.why)}</td></tr>`).join("\n")}
</tbody>
</table>
<p>Points from the DoD Assessment Methodology as the free <a href="/sprs-score-calculator">SPRS score calculator</a> uses
them; the POA&amp;M column follows ${cite("cfr-170-21", "32 CFR 170.21")}.</p>
<h2>What a small shop usually gets wrong</h2>
<p>Our reading, not a rule:</p>
<ul>
  <li><strong>No defined frequency.</strong> A risk assessment done once for the first self-assessment, with no interval
  written down, cannot show it was done "with the defined frequency".</li>
  <li><strong>Systems scanned, applications not.</strong> A network scan of the office PCs says little about the CAM
  software, the ERP or the browser plug-ins. SP 800-171A checks the two separately.</li>
  <li><strong>No scan after an advisory.</strong> When a vendor announces a serious flaw in the VPN or the firewall, the
  scan that checks you are patched is the one 3.11.2 asks for "when new vulnerabilities ... are identified".</li>
  <li><strong>Findings left open with no decision.</strong> A finding nobody fixes and nobody accepts is the gap 3.11.3
  is about. Accept it on purpose, with a reason and a name, or fix it.</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} tracks the 110 Level 2 requirements with the evidence on each: attach this workbook and the scanner
reports to 3.11.1, 3.11.2 and 3.11.3 and each file is hashed with SHA-256 as it arrives (the
<a href="/cmmc-artifact-hashing">artifact hash list</a>). A requirement you have not met yet goes on the POA&amp;M, and
the SSP and the SPRS score update with it.</p>
<p>The risks themselves can move into the workspace's risk and opportunity register, on the Mgmt review tab: each
risk scored 1 to 5 for likelihood and impact, its treatment, owner and due date, a check that the action worked, and
the date it is next due for re-assessment, with cyber rows showing when they were last assessed. It is the same
register ISO 9001 6.1 asks a quality system for, and the management review picks up its figures. Scans and
vulnerabilities stay in this workbook for now.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not legal advice or a certification. 32 CFR part 170, the DFARS clauses in your
contract and NIST SP 800-171 govern. Not affiliated with DoD or NIST.</p>
${sourcesList(["nist-800-171r2", "nist-800-171a", "cfr-170-21"])}
${cta}`,
  };
}
