// Free CMMC maintenance log template (.xlsx), built with the site (nothing committed): the records a
// small shop keeps for the Maintenance family of NIST SP 800-171 Rev. 2, requirements 3.7.1 to 3.7.6,
// MA.L2-3.7.1 to MA.L2-3.7.6 at CMMC Level 2 (Level 1 has no maintenance requirement).
//
// Two record sheets:
// - "Maintenance log": one row per maintenance job on a computer, server, network device or CNC
//   controller in scope, on site, remote or sent off site, with a worked-out Check naming the first
//   thing an assessor would ask about (an unauthorized technician nobody supervised, diagnostic media
//   not scanned, a remote session without multifactor authentication or never closed, equipment that
//   left without being sanitized...).
// - "People and tools": the maintenance personnel, companies, tools, remote access methods and
//   techniques the shop allows (3.7.2's "tools, techniques, mechanisms, and personnel ... controlled"),
//   who approved each and when it was last reviewed. The yearly review is the template's default
//   (REVIEW_MONTHS), stated as ours on the page.
// A Summary counts what is open, and the Read me maps each of the ten SP 800-171A assessment objectives
// for 3.7.1-3.7.6 (taken from apps/cmmc's official-text.json, so the wording cannot drift) to the sheet
// that shows it.
//
// The checks are our reading of what a self-assessment looks for, not a rule: SP 800-171 sets no
// columns, retention period or review interval. 3.7.3's sanitizing is recorded in detail in the media
// sanitization log (media-sanitization.mjs); this log only asks whether it was done.
//
// There is no app import for this file (the workspace keeps it as evidence on 3.7.1-3.7.6, hashed on
// arrival); test/maintenance-log.test.mjs recalculates it in LibreOffice.
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { SANITIZATION_PATH } from "./media-sanitization.mjs";
import { POAM_PATH, poamVerdict } from "./poam-rules.mjs";
import { SHORT_NAME } from "./site.mjs";
import { REQUIREMENTS } from "./sprs.mjs";

export const MAINTENANCE_PATH = "/cmmc-maintenance-log-template";
export const MAINTENANCE_FILE = "cmmc-maintenance-log-template.xlsx";
export const LOG_SHEET = "Maintenance log";
export const APPROVED_SHEET = "People and tools";
export const LOG_ROWS = 500;
export const APPROVED_ROWS = 150;
export const FIRST = 2;
export const LAST_LOG = FIRST + LOG_ROWS - 1;
export const LAST_APPROVED = FIRST + APPROVED_ROWS - 1;
/** The template's default for reviewing the approved people and tools: once a year (ours, not a rule). */
export const REVIEW_MONTHS = 12;
export const NIST_IDS = ["3.7.1", "3.7.2", "3.7.3", "3.7.4", "3.7.5", "3.7.6"];

export const YES_NO = ["Yes", "No"];
export const WHERE_DONE = ["On site", "Remote", "Off site"];
export const MEDIA = ["Yes", "No", "No media used"];
export const SANITIZED = ["Yes", "No", "No CUI on it"];
export const APPROVED_TYPES = [
  "Person",
  "Company",
  "Tool or software",
  "Remote access method",
  "Technique",
];
export const APPROVED_STATUSES = ["Allowed", "Removed"];

const letter = (i) => String.fromCharCode(65 + i);

/** Maintenance log columns. `check`: worked out. */
export const LOG_COLUMNS = [
  { key: "date", header: "Date", width: 12, date: true, about: "The day the work was done." },
  {
    key: "system",
    header: "System",
    width: 22,
    about:
      "The computer, server, network device or machine controller worked on, by the name or tag in your asset inventory.",
  },
  {
    key: "work",
    header: "Work done",
    width: 28,
    wrap: true,
    about:
      "What was done: a repair, a part replaced, firmware or software updated, a diagnostic run, a controller backed up.",
  },
  {
    key: "where",
    header: "Where",
    width: 10,
    list: WHERE_DONE,
    about:
      "On site (at your shop), Remote (over an external network connection, such as an IT provider's remote session) or Off site (the equipment left your shop).",
  },
  {
    key: "by",
    header: "Done by",
    width: 18,
    about: "The person who did the work.",
  },
  {
    key: "company",
    header: "Company",
    width: 18,
    about: "Their company, or blank for your own staff.",
  },
  {
    key: "authorized",
    header: "Has access authorization",
    width: 12,
    list: YES_NO,
    about:
      "Yes when the person is authorized to access the system in their own right (an employee or an approved provider with an account). No for a technician who is not: then name who supervised.",
  },
  {
    key: "supervisor",
    header: "Supervised by",
    width: 18,
    about:
      "The authorized employee who stayed with a technician without access authorization for the whole job (3.7.6).",
  },
  {
    key: "tools",
    header: "Tools approved",
    width: 10,
    list: YES_NO,
    about: `Yes when the tools, software and access method used are on the ${APPROVED_SHEET} sheet.`,
  },
  {
    key: "media",
    header: "Diagnostic media scanned",
    width: 12,
    list: MEDIA,
    about:
      "Yes when any USB stick, disc or download with diagnostic or test programs was scanned for malicious code before it was used (3.7.4). No media used when there was none.",
  },
  {
    key: "mfa",
    header: "Remote: MFA used",
    width: 10,
    list: YES_NO,
    about:
      "Remote jobs only: Yes when the session needed multifactor authentication to connect (3.7.5).",
  },
  {
    key: "closed",
    header: "Remote: session closed",
    width: 10,
    list: YES_NO,
    about:
      "Remote jobs only: Yes when the connection was ended when the work was done, not left open for next time (3.7.5).",
  },
  {
    key: "sanitized",
    header: "Off site: sanitized first",
    width: 12,
    list: SANITIZED,
    about:
      "Off-site jobs only: Yes when CUI was removed before the equipment left (3.7.3; record how in the media sanitization log), or No CUI on it when it never held any.",
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first gap on the row, or Complete.",
  },
  { key: "notes", header: "Notes", width: 28, wrap: true, about: "Anything else." },
];

/** People and tools columns. */
export const APPROVED_COLUMNS = [
  {
    key: "type",
    header: "Type",
    width: 18,
    list: APPROVED_TYPES,
    about: "Person, Company, Tool or software, Remote access method, or Technique.",
  },
  {
    key: "name",
    header: "Name",
    width: 24,
    about:
      "The technician, the provider, the diagnostic tool, the remote access product or the procedure (such as 'firmware updates from the vendor's signed file only').",
  },
  {
    key: "scope",
    header: "Used on",
    width: 24,
    wrap: true,
    about: "The systems it is allowed on.",
  },
  {
    key: "approvedBy",
    header: "Approved by",
    width: 18,
    about: "The person who allowed it.",
  },
  {
    key: "approvedOn",
    header: "Approved on",
    width: 12,
    date: true,
    about: "The date it was allowed.",
  },
  {
    key: "status",
    header: "Status",
    width: 10,
    list: APPROVED_STATUSES,
    about: "Allowed, or Removed (no longer used or no longer trusted).",
  },
  {
    key: "reviewed",
    header: "Last reviewed",
    width: 12,
    date: true,
    about: `The last date someone checked it is still needed and still trusted. The sheet asks again after ${REVIEW_MONTHS} months (our default; set your own in your maintenance policy).`,
  },
  {
    key: "check",
    header: "Check",
    width: 28,
    check: true,
    about: "Worked out: the first gap on the row, or In order.",
  },
  { key: "notes", header: "Notes", width: 26, wrap: true, about: "Anything else." },
];

const colMap = (cols) => Object.fromEntries(cols.map((c, i) => [c.key, letter(i)]));
export const LCOL = colMap(LOG_COLUMNS);
export const ACOL = colMap(APPROVED_COLUMNS);

export const LOG_TEXT = {
  noDate: "Enter the date",
  noWhere: "Choose on site, remote or off site",
  noBy: "Name who did the work",
  noAuth: "Say whether they have access authorization",
  unsupervised: "Not authorized: name who supervised",
  noTools: "Say whether the tools were approved",
  toolsNo: "Tools not approved: say why in Notes",
  noMedia: "Say whether diagnostic media was scanned",
  mediaNo: "Diagnostic media not scanned for malware",
  noMfa: "Say whether the remote session used MFA",
  mfaNo: "Remote session without MFA",
  noClosed: "Say whether the remote session was closed",
  open: "Remote session left open: close it",
  noSanitized: "Say whether it was sanitized before it left",
  notSanitized: "Left the shop without being sanitized",
  complete: "Complete",
};
export const APPROVED_TEXT = {
  noType: "Choose a type",
  noStatus: "Choose a status",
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

export function logFormula(r) {
  const c = (k) => `${LCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const remote = `${c("where")}="Remote"`;
  const offsite = `${c("where")}="Off site"`;
  const body = chain(
    [
      [`NOT(ISNUMBER(${c("date")}))`, LOG_TEXT.noDate],
      [blank("where"), LOG_TEXT.noWhere],
      [blank("by"), LOG_TEXT.noBy],
      [`AND(NOT(${offsite}),${blank("authorized")})`, LOG_TEXT.noAuth],
      [
        `AND(NOT(${offsite}),${c("authorized")}="No",${blank("supervisor")})`,
        LOG_TEXT.unsupervised,
      ],
      [blank("tools"), LOG_TEXT.noTools],
      [`${c("tools")}="No"`, LOG_TEXT.toolsNo],
      [`AND(NOT(${offsite}),${blank("media")})`, LOG_TEXT.noMedia],
      [`${c("media")}="No"`, LOG_TEXT.mediaNo],
      [`AND(${remote},${blank("mfa")})`, LOG_TEXT.noMfa],
      [`AND(${remote},${c("mfa")}="No")`, LOG_TEXT.mfaNo],
      [`AND(${remote},${blank("closed")})`, LOG_TEXT.noClosed],
      [`AND(${remote},${c("closed")}="No")`, LOG_TEXT.open],
      [`AND(${offsite},${blank("sanitized")})`, LOG_TEXT.noSanitized],
      [`AND(${offsite},${c("sanitized")}="No")`, LOG_TEXT.notSanitized],
    ],
    LOG_TEXT.complete,
  );
  return `IF(AND(${blank("system")},${blank("work")}),"",${body})`;
}

export function approvedFormula(r) {
  const c = (k) => `${ACOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const allowed = `${c("status")}="${APPROVED_STATUSES[0]}"`;
  const body = chain(
    [
      [blank("type"), APPROVED_TEXT.noType],
      [blank("status"), APPROVED_TEXT.noStatus],
      [`AND(${allowed},${blank("approvedBy")})`, APPROVED_TEXT.noApprover],
      [`AND(${allowed},NOT(ISNUMBER(${c("approvedOn")})))`, APPROVED_TEXT.noDate],
      [`AND(${allowed},NOT(ISNUMBER(${c("reviewed")})))`, APPROVED_TEXT.noReview],
      [
        `AND(${allowed},EDATE(${c("reviewed")},${REVIEW_MONTHS})<=TODAY())`,
        APPROVED_TEXT.reviewDue,
      ],
    ],
    APPROVED_TEXT.inOrder,
  );
  return `IF(${blank("name")},"",${body})`;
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
    `<pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/>`,
    {
      autoFilter: `A1:${letter(columns.length - 1)}${last}`,
      validation: `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`,
    },
  );
}

// ---- Summary ----

const lr = (k) => `'${LOG_SHEET}'!$${LCOL[k]}$${FIRST}:$${LCOL[k]}$${LAST_LOG}`;
const ar = (k) => `'${APPROVED_SHEET}'!$${ACOL[k]}$${FIRST}:$${ACOL[k]}$${LAST_APPROVED}`;

/** Summary lines: [label, value or formula, style]. Row numbers are fixed (SUMMARY). */
export function summaryLines() {
  const l = (t) => `COUNTIF(${lr("check")},"${t}")`;
  const a = (t) => `COUNTIF(${ar("check")},"${t}")`;
  return [
    ["Maintenance log: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Maintenance jobs logged", { f: `COUNTIF(${lr("check")},"?*")` }, S.int],
    [
      "Jobs in the last 90 days",
      { f: `COUNTIFS(${lr("date")},">="&(TODAY()-90),${lr("check")},"?*")` },
      S.int,
    ],
    ["Complete", { f: l(LOG_TEXT.complete) }, S.int],
    ["Remote jobs", { f: `COUNTIF(${lr("where")},"Remote")` }, S.int],
    [
      "Remote sessions without MFA or left open",
      { f: `${l(LOG_TEXT.mfaNo)}+${l(LOG_TEXT.open)}` },
      S.int,
    ],
    ["Unauthorized technicians nobody supervised", { f: l(LOG_TEXT.unsupervised) }, S.int],
    ["Diagnostic media not scanned", { f: l(LOG_TEXT.mediaNo) }, S.int],
    ["Equipment that left without being sanitized", { f: l(LOG_TEXT.notSanitized) }, S.int],
    ["Jobs with tools not approved", { f: l(LOG_TEXT.toolsNo) }, S.int],
    [
      "People and tools allowed",
      { f: `COUNTIF(${ar("status")},"${APPROVED_STATUSES[0]}")` },
      S.int,
    ],
    [
      "Review due or never done",
      { f: `${a(APPROVED_TEXT.reviewDue)}+${a(APPROVED_TEXT.noReview)}` },
      S.int,
    ],
    [
      "What an assessor would ask about first",
      {
        f: `IF(B3+B12=0,"Both sheets are empty: log every maintenance job and list who and what may do it",IF(B10>0,"Equipment that left the shop without being sanitized",IF(B7>0,"Remote maintenance without MFA or never closed",IF(B8>0,"Technicians without authorization nobody supervised",IF(B9>0,"Diagnostic media used without a malware scan",IF(B12=0,"No approved people or tools listed: add every technician, provider and tool",IF(B11>0,"Maintenance with tools that are not approved",IF(B13>0,"Approved people and tools due for a review",IF(B3=0,"No maintenance logged yet: log each job as it happens","Nothing open today")))))))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      `Evidence for NIST SP 800-171 ${NIST_IDS.join(", ")} (MA.L2-3.7.1 to MA.L2-3.7.6 at CMMC Level 2). The checks are our reading of what a self-assessment looks for; SP 800-171 sets no columns, retention period or review interval. General information, not legal advice or a certification. Not affiliated with DoD or NIST.`,
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  today: "B2",
  jobs: "B3",
  recent: "B4",
  complete: "B5",
  remote: "B6",
  remoteGap: "B7",
  unsupervised: "B8",
  media: "B9",
  sanitized: "B10",
  tools: "B11",
  allowed: "B12",
  reviewDue: "B13",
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
    `<col min="1" max="1" width="52" customWidth="1"/><col min="2" max="2" width="80" customWidth="1"/>`,
    "",
    {},
  );
}

// ---- Read me ----

/** The SP 800-171A objectives for 3.7.1-3.7.6, from apps/cmmc's extracted official text. */
export function objectives() {
  return NIST_IDS.flatMap((id) => {
    const req = official.level2.find((x) => x.nistId === id);
    if (!req) throw new Error(`official-text.json has no ${id}`);
    return req.objectives.map((o) => ({ nistId: id, text: o }));
  });
}

/** Which sheet shows each objective, in objectives() order. */
export const WHERE = [
  "Maintenance log: every job, dated, with the system and the work done.",
  `${APPROVED_SHEET}: the tools and software allowed, who approved them and when; the log's Tools approved column.`,
  `${APPROVED_SHEET}: the techniques allowed (how firmware is loaded, how backups of a controller are taken).`,
  `${APPROVED_SHEET}: the remote access methods allowed; the log's Where and Tools approved columns.`,
  `${APPROVED_SHEET}: the people and companies allowed; the log's Done by, Has access authorization and Supervised by columns.`,
  "Maintenance log: Off site jobs with Off site: sanitized first, and the media sanitization log for how.",
  "Maintenance log: the Diagnostic media scanned column.",
  "Maintenance log: Remote jobs with Remote: MFA used.",
  "Maintenance log: Remote jobs with Remote: session closed.",
  "Maintenance log: Has access authorization and Supervised by.",
];

export const READ_ME = [
  "Maintenance log: how to use it",
  `Evidence for the Maintenance family of NIST SP 800-171 Rev. 2, requirements ${NIST_IDS.join(", ")} (MA.L2-3.7.1 to MA.L2-3.7.6 at CMMC Level 2). Level 1 has no maintenance requirement. Shaded cells are yours; the Check columns are worked out as you type.`,
  "Maintenance log: one row per job on a computer, server, network device, printer or machine controller that holds or reaches CUI, whoever does it: your own staff, the IT provider (on site or remote) or a repair shop the equipment is sent to. The Check column names the first gap: a technician without authorization nobody supervised, tools not on the approved list, diagnostic media not scanned, a remote session without MFA or never closed, equipment that left without being sanitized.",
  `${APPROVED_SHEET}: every person, company, tool or software, remote access method and technique you allow for maintenance, who approved it and when. The Check column flags a row with no approver or date and one not reviewed in ${REVIEW_MONTHS} months (our default, not a rule).`,
  `Off-site repair: wipe or remove the drive (or confirm the equipment never held CUI) before it leaves. Record the details in the free media sanitization log (https://marisstella.app/cmmc${SANITIZATION_PATH}); this log only asks whether it was done.`,
  "How long to keep the log and how often to review the list are yours to set in your maintenance policy: SP 800-171 names neither. Keep the log for at least as long as your policy says and no shorter than your affirmation period.",
  `Moving to ${SHORT_NAME}: attach this file as evidence on 3.7.1 to 3.7.6 (the Level 2 plan keeps evidence on each requirement). Every file is hashed with SHA-256 as it arrives.`,
  "General information, not legal advice or a certification. Not affiliated with DoD or NIST. Free template from https://marisstella.app/cmmc/cmmc-maintenance-log-template",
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
    [LOG_SHEET, LOG_COLUMNS],
    [APPROVED_SHEET, APPROVED_COLUMNS],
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

export const SHEETS = [LOG_SHEET, APPROVED_SHEET, "Summary", "Read me"];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${xml(`'${LOG_SHEET}'!$A$1:$${letter(LOG_COLUMNS.length - 1)}$${LAST_LOG}`)}</definedName><definedName name="_xlnm._FilterDatabase" localSheetId="1" hidden="1">${xml(`'${APPROVED_SHEET}'!$A$1:$${letter(APPROVED_COLUMNS.length - 1)}$${LAST_APPROVED}`)}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `jobs` and `approved` (tests): rows keyed by column keys (dates as Excel day
 * numbers). `cached` (default true) writes an empty cached result in every formula cell; tests pass
 * false so LibreOffice calculates every cell. The published template is blank.
 */
export function buildMaintenanceWorkbook({ jobs = [], approved = [], cached = true } = {}) {
  if (jobs.length > LOG_ROWS) throw new Error(`at most ${LOG_ROWS} jobs`);
  if (approved.length > APPROVED_ROWS) throw new Error(`at most ${APPROVED_ROWS} approved rows`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", recordSheet(LOG_COLUMNS, LOG_ROWS, jobs, logFormula, cached)],
    [
      "xl/worksheets/sheet2.xml",
      recordSheet(APPROVED_COLUMNS, APPROVED_ROWS, approved, approvedFormula, cached),
    ],
    ["xl/worksheets/sheet3.xml", summarySheet()],
    ["xl/worksheets/sheet4.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/** The six requirements with their score weight and POA&M verdict, from sprs.mjs/poam-rules.mjs. */
export function maRequirements() {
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
export function maintenanceLogPage({ cite, statusBox, sourcesList, cta }) {
  const obj = objectives();
  const reqs = maRequirements();
  const total = reqs.reduce((s, r) => s + r.weight, 0);
  const onPoam = reqs.filter((r) => r.poam.status === "yes").map((r) => r.nistId);
  const verdict = { yes: "Yes", no: "No", never: "Never", partial: "In part" };
  const link = (id) => {
    const r = reqs.find((x) => x.nistId === id);
    return `<a href="${r?.path}">${id}</a>`;
  };
  const faq = [
    {
      q: "Does CMMC require a maintenance log?",
      a: `At Level 2, the six Maintenance requirements of NIST SP 800-171 (3.7.1 to 3.7.6) ask that system maintenance is performed and that the tools, techniques, mechanisms and personnel used for it are controlled. SP 800-171 names no form; a dated log of each job and a list of who and what is allowed is the usual way a small shop shows both. Level 1 (FAR 52.204-21) has no maintenance requirement.`,
    },
    {
      q: "What counts as a system for the log?",
      a: "Anything in your CUI scope that someone services: the PCs and laptops, the file server or NAS, the firewall, switches and Wi-Fi, printers and scanners that store copies, and machine controllers that hold CUI drawings or programs. Your asset inventory decides what is in scope.",
    },
    {
      q: "Our IT provider logs in remotely. What does 3.7.5 need?",
      a: "That the remote session needs multifactor authentication to connect over an external network, and that the connection is ended when the work is done rather than left open. Record both on each remote job. If the provider's own tool keeps a session history, keep that report too.",
    },
    {
      q: "Can a repair technician work on a computer without an escort?",
      a: "3.7.6 asks that maintenance personnel without the required access authorization are supervised during the work. A technician from the copier company or the machine builder who has no account of their own needs an authorized employee with them for the job; name that person in the Supervised by column.",
    },
    {
      q: "A machine is going back to the builder for repair. What do I record?",
      a: `3.7.3 asks that equipment removed for off-site maintenance is sanitized of any CUI first. Remove or wipe the drive, or confirm it never held CUI, and record it here as an Off site job. The free <a href="${SANITIZATION_PATH}">media sanitization log</a> records how it was wiped, with the tool, verification and who checked it.`,
    },
    {
      q: "Can these go on a POA&M?",
      a: `The six are worth ${total} points together in the SPRS score: ${reqs.map((r) => `${r.nistId} is ${r.weight}`).join(", ")}. Under 32 CFR 170.21 only 1-point requirements (and a few named exceptions) may sit open on a Level 2 POA&M, so ${onPoam.join(" and ") || "none of them"} can, and the others must be met before the assessment. The <a href="${POAM_PATH}">POA&amp;M rules page</a> lists all 110.`,
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, TODAY, EDATE, COUNTIF, COUNTIFS), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: MAINTENANCE_PATH,
    kind: "faq",
    title: `Free CMMC maintenance log template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free CMMC maintenance log in Excel for NIST 800-171 3.7.1-3.7.6: remote sessions with MFA, supervised technicians, scanned media, approved tools.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free CMMC maintenance log template</h1>
<p class="lead">A maintenance log and a list of approved maintenance people and tools for a small defense shop, in Excel:
the records for the Maintenance family of ${cite("nist-800-171r2", "NIST SP 800-171")}, requirements
${NIST_IDS.map(link).join(", ")} (MA.L2-3.7.1 to MA.L2-3.7.6 at CMMC Level 2). Remote sessions by the IT provider,
the copier technician in the office, a controller sent back to the machine builder: one row each. No sign-up, no
macros.</p>
<p class="cta"><a class="button" href="/${MAINTENANCE_FILE}" download>Download the maintenance log (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
${statusBox()}
<h2>What is in it</h2>
<ul>
  <li><strong>Maintenance log:</strong> ${LOG_ROWS} rows, one per job: date, system, work done, on site, remote or off
  site, who did it and their company, whether they have access authorization and who supervised them if not, whether the
  tools were approved, whether diagnostic media was scanned for malware, for remote jobs whether MFA was used and the
  session closed, and for off-site jobs whether the equipment was sanitized first. A <em>Check</em> column names the
  first gap or says Complete.</li>
  <li><strong>People and tools:</strong> ${APPROVED_ROWS} rows for every technician, provider, diagnostic tool, remote
  access method and technique you allow, the systems it is used on, who approved it and when, and the last review. Its
  <em>Check</em> flags rows with no approver or date and reviews older than ${REVIEW_MONTHS} months (our default).</li>
  <li><strong>Summary:</strong> jobs logged, remote sessions without MFA or left open, unsupervised technicians,
  unscanned media, equipment that left without being sanitized, and the first thing an assessor would ask about.</li>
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
them; the POA&amp;M column follows ${cite("cfr-170-21", "32 CFR 170.21")}.</p>
<h2>What a small shop usually gets wrong</h2>
<p>Our reading, not a rule:</p>
<ul>
  <li><strong>The IT provider's always-on remote tool.</strong> An agent that lets the provider connect at any time with a
  password only fails both halves of 3.7.5: no MFA, and no session that ends when the work does.</li>
  <li><strong>No record of who came in.</strong> The copier or alarm technician is often the one visitor nobody logs. If
  they work on a system without an account of their own, someone authorized stays with them (3.7.6).</li>
  <li><strong>The technician's USB stick.</strong> Diagnostic tools on a stick or a download go in after a malware scan,
  not before (3.7.4).</li>
  <li><strong>A controller or PC shipped for repair with CUI on it.</strong> Pull or wipe the drive first, and keep the
  record (3.7.3).</li>
  <li><strong>No list of what is allowed.</strong> 3.7.2 asks that tools, techniques, mechanisms and personnel are
  controlled; without a list there is nothing to show what was allowed and what was not.</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} tracks the 110 Level 2 requirements with the evidence on each: attach this workbook to 3.7.1 to 3.7.6 and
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
