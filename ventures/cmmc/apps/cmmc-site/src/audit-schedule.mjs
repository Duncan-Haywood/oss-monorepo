// Free internal audit schedule (.xlsx), built with the site (nothing committed): the audit programme a
// small machine shop keeps for ISO 9001 clause 9.2 ("Internal audit"), one row per audit, with the
// columns apps/cmmc's audit schedule import reads (src/shared/audit-import.ts HEADER_HINTS). The
// headers are the ones the workspace's own "Download programme (CSV)" writes (internal-audits.ts
// auditProgrammeCsv), so the template, the import and the export share one layout and a shop can move
// between Excel and the workspace either way.
//
// The sheet works out a Check per row in the order the import reads it (a planned date, a scope and an
// auditor first; done only with a date done that is not in the future; cancelled from the status; the
// rest planned, overdue or due within 30 days), and a Summary of sections 4 to 10 with the audits done
// in the last twelve months and those still to do, the same window as the workspace's clause coverage
// (AUDIT_COVERAGE_MONTHS: audited in the last twelve months, or planned). The Check column matches no
// import hint, so it is never read as a record.
//
// ISO 9001:2015 is copyrighted: no text of it is quoted here or on the page, only clause numbers and the
// seven section headings. The checks are the app's own reading of what an auditor of a small shop asks.
//
// test/audit-schedule.test.mjs recalculates it in LibreOffice; apps/cmmc/test/unit/audit-schedule-template.test.ts
// imports it with the app's own reader and planner.
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { SHORT_NAME } from "./site.mjs";

export const AUDIT_SCHEDULE_PATH = "/internal-audit-schedule-template";
export const AUDIT_SCHEDULE_FILE = "internal-audit-schedule-template.xlsx";
export const SCHEDULE_SHEET = "Audit programme";
/** Blank audit rows (a small shop plans ten to thirty a year; this holds several years). */
export const AUDIT_ROWS = 200;
export const FIRST = 2;
export const LAST = FIRST + AUDIT_ROWS - 1;
/** The workspace's coverage window (apps/cmmc AUDIT_COVERAGE_MONTHS). */
export const COVERAGE_MONTHS = 12;

/** apps/cmmc AUDIT_STATUS_LABEL, in its order. */
export const STATUSES = ["Planned", "Done", "Cancelled"];

/** ISO 9001:2015 sections 4 to 10: number and heading only (apps/cmmc ISO9001_SECTION names). */
export const SECTIONS = [
  ["4", "Context of the organization"],
  ["5", "Leadership"],
  ["6", "Planning"],
  ["7", "Support"],
  ["8", "Operation"],
  ["9", "Performance evaluation"],
  ["10", "Improvement"],
];

/** What the Check column says, by case. Tests and the Summary read these. */
export const CHECK = {
  noDate: "Needs a planned date",
  textDate: "Planned is text, not a date",
  noScope: "Needs clauses or a process",
  noAuditor: "Needs an auditor",
  futureDone: "Date done is in the future",
  done: "Done",
  cancelled: "Cancelled",
  doneNoDate: "Says done: add the date done",
  overdue: "Overdue",
  soon: "Due within 30 days",
  planned: "Planned",
};
/** Checks that leave the row out of the workspace's import. */
export const LEFT_OUT = [CHECK.noDate, CHECK.noScope, CHECK.noAuditor];
/** Checks the workspace imports as a planned audit (status planned), counted as still to do. */
export const STILL_TO_DO = [
  CHECK.planned,
  CHECK.soon,
  CHECK.overdue,
  CHECK.doneNoDate,
  CHECK.futureDone,
  // Text in Planned: the import reads a month ("March 2026") as its last day.
  CHECK.textDate,
];

/**
 * Columns in order. `imported`: the field the app's import puts it on (null: not read). Headers are
 * the workspace export's, chosen so each lands on its own field.
 */
export const COLUMNS = [
  {
    key: "title",
    header: "Audit",
    width: 24,
    imported: "title",
    about:
      'A name for the audit ("Receiving inspection", "Q2 purchasing", "IA-2026-03"). Left blank, the workspace names it after the process, else the clauses.',
  },
  {
    key: "process",
    header: "Process",
    width: 22,
    imported: "process",
    about:
      "The process or area audited (purchasing, CNC cell 2, shipping). This or the clauses is needed.",
  },
  {
    key: "clauses",
    header: "ISO 9001 clauses",
    width: 20,
    imported: "clauses",
    about:
      'Clause or section numbers, separated by ";" or ",": "8.4; 8.5.1", "7.1.5", "9" (every clause in section 9) or "All". Ranges such as "4-6" or "8.5 to 9.1" count every section they reach, in the Summary as in the workspace\'s import.',
  },
  {
    key: "planned",
    header: "Planned",
    width: 12,
    imported: "plannedOn",
    about:
      "The date the audit is planned for. Planning by month? Enter the month's last day. The import needs it.",
  },
  {
    key: "auditor",
    header: "Auditor",
    width: 18,
    imported: "auditor",
    about:
      "Who audits: a member's name or email, or an outside auditor. Pick someone who does not audit their own work. The import needs it.",
  },
  {
    key: "status",
    header: "Status",
    width: 12,
    imported: "status",
    list: STATUSES,
    about:
      "Pick from the list. Cancelled is read as cancelled; an audit counts as done only with the date in Done on.",
  },
  {
    key: "done",
    header: "Done on",
    width: 12,
    imported: "completedOn",
    about: "The date the audit was carried out. Not in the future.",
  },
  {
    key: "summary",
    header: "Summary",
    width: 36,
    imported: "summary",
    about:
      "What was looked at and what was found, in a line or two. Findings themselves are recorded on the audit in the workspace.",
  },
  {
    key: "check",
    header: "Check",
    width: 26,
    imported: null,
    about: `Worked out: ${Object.values(CHECK).join(", ")}. The workspace reads the row again on import.`,
  },
];

const letter = (i) => String.fromCharCode(65 + i);
export const COL = Object.fromEntries(COLUMNS.map((c, i) => [c.key, letter(i)]));

/** A formula cell; `cached` writes an empty cached result so readers that do not calculate see "". */
function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

export function checkFormula(r) {
  const c = (k) => `${COL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  return `IF(AND(${blank("title")},${blank("process")},${blank("clauses")},${blank("planned")},${blank("auditor")},${blank("done")}),"",IF(${blank("planned")},"${CHECK.noDate}",IF(AND(${blank("process")},${blank("clauses")}),"${CHECK.noScope}",IF(${blank("auditor")},"${CHECK.noAuditor}",IF(ISNUMBER(${c("done")}),IF(${c("done")}>TODAY(),"${CHECK.futureDone}","${CHECK.done}"),IF(TRIM(${c("status")})="Cancelled","${CHECK.cancelled}",IF(NOT(ISNUMBER(${c("planned")})),"${CHECK.textDate}",IF(TRIM(${c("status")})="Done","${CHECK.doneNoDate}",IF(${c("planned")}<TODAY(),"${CHECK.overdue}",IF(${c("planned")}-TODAY()<=30,"${CHECK.soon}","${CHECK.planned}"))))))))))`;
}

const DATE_KEYS = new Set(["planned", "done"]);
const WRAP_KEYS = new Set(["summary"]);

function scheduleSheet(audits, cached) {
  const rows = [
    row(
      1,
      COLUMNS.map((c, i) => cell(`${letter(i)}1`, c.header, S.head)),
    ),
  ];
  for (let n = 0; n < AUDIT_ROWS; n++) {
    const r = FIRST + n;
    const own = audits[n] ?? {};
    rows.push(
      row(
        r,
        COLUMNS.map((col, i) => {
          const ref = `${letter(i)}${r}`;
          if (col.key === "check") return fcell(ref, checkFormula(r), S.text, cached);
          const style = DATE_KEYS.has(col.key)
            ? S.inputDate
            : WRAP_KEYS.has(col.key)
              ? S.inputWrap
              : S.input;
          return cell(ref, own[col.key] ?? "", style);
        }),
      ),
    );
  }
  const span = (k) => `${COL[k]}${FIRST}:${COL[k]}${LAST}`;
  const v = [
    `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Status" error="${xml(`Pick from the list: ${STATUSES.join(", ")}.`)}" sqref="${span("status")}"><formula1>"${xml(STATUSES.join(","))}"</formula1></dataValidation>`,
    `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Date" error="Enter a date, such as 2026-03-31." sqref="${span("planned")} ${span("done")}"><formula1>1</formula1></dataValidation>`,
  ];
  const cols = COLUMNS.map(
    (c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`,
  ).join("");
  return sheetXml(
    rows,
    cols,
    `<pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/>`,
    {
      autoFilter: `A1:${letter(COLUMNS.length - 1)}${LAST}`,
      validation: `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`,
    },
  );
}

// ---- the Summary sheet ----

const rng = (k) => `'${SCHEDULE_SHEET}'!$${COL[k]}$${FIRST}:$${COL[k]}$${LAST}`;
const countChecks = (list) => list.map((t) => `COUNTIF(${rng("check")},"${t}")`).join("+");

// ---- the hidden "Clause reading" sheet ----

/** The hidden sheet that splits each row's clauses cell into parts, row for row with the schedule. */
export const READING_SHEET = "Clause reading";
/** Parts read per clauses cell ("8.4; 8.5.1; 9" is three). Parts past this are not counted. */
export const PARTS = 8;

/**
 * The clauses cell as the import reads it, as far as a formula can: lower case, spaces dropped,
 * "ISO 9001", "AS9100", "clause", "section", "cl." and "§" dropped, "whole system" (and the like) as
 * "all", "to", "through", "thru" and dashes as "-", and ",", "/", "&", "+", "and" and line breaks as
 * ";", wrapped in ";" so each part sits between two.
 */
export function normalFormula(r) {
  let f = `LOWER('${SCHEDULE_SHEET}'!${COL.clauses}${r})`;
  const sub = (from, to) => {
    f = `SUBSTITUTE(${f},${from},"${to}")`;
  };
  for (const w of [`" "`, "CHAR(160)", `"iso9001:2015"`, `"iso9001"`, `"as9100d"`, `"as9100"`])
    sub(w, "");
  for (const w of ["clauses", "clause", "sections", "section", "elements", "element", "cl.", "§"])
    sub(`"${w}"`, "");
  for (const w of ["wholesystem", "wholeqms", "entiresystem", "entireqms", "fullsystem", "fullqms"])
    sub(`"${w}"`, "all");
  for (const w of [`"through"`, `"thru"`, `"to"`, `"–"`, `"—"`]) sub(w, "-");
  for (const w of [`","`, `"/"`, `"&"`, `"+"`, `"and"`, "CHAR(10)"]) sub(w, ";");
  return `";"&${f}&";"`;
}

/** Column of part i (1-based) on the reading sheet, and of the section it starts and ends in. */
export const PART_COL = (i) => letter(i);
export const FROM_COL = (i) => letter(PARTS + i);
export const TO_COL = (i) => letter(2 * PARTS + i);

/**
 * The section a part starts in and the one it ends in: "8.5.1" is 8 to 8, "4-6" 4 to 6, "8.5-9.1"
 * 8 to 9; anything else (a word, "All", a blank) is 0 to 0, which no section counts.
 */
export function partFormulas(r, i) {
  const t = `${PART_COL(i)}${r}`;
  const lead = (x) => `VALUE(LEFT(${x},FIND(".",SUBSTITUTE(${x},"-",".")&".")-1))`;
  const end = `IF(ISNUMBER(FIND("-",${t})),MID(${t},FIND("-",${t})+1,99),${t})`;
  return {
    part: `TRIM(MID(SUBSTITUTE($A${r},";",REPT(" ",99)),${i}*99+1,99))`,
    from: `IFERROR(${lead(t)},0)`,
    to: `IF(${FROM_COL(i)}${r}=0,0,IFERROR(${lead(end)},0))`,
  };
}

function readingSheet(cached) {
  const head = ["Clauses as read"];
  for (let i = 1; i <= PARTS; i++) head.push(`Part ${i}`);
  for (let i = 1; i <= PARTS; i++) head.push(`From ${i}`);
  for (let i = 1; i <= PARTS; i++) head.push(`To ${i}`);
  const rows = [
    row(
      1,
      head.map((h, i) => cell(`${letter(i)}1`, h, S.head)),
    ),
  ];
  for (let r = FIRST; r <= LAST; r++) {
    const cells = [fcell(`A${r}`, normalFormula(r), S.text, cached)];
    for (let i = 1; i <= PARTS; i++)
      cells.push(fcell(`${PART_COL(i)}${r}`, partFormulas(r, i).part, S.text, cached));
    for (let i = 1; i <= PARTS; i++)
      cells.push(fcell(`${FROM_COL(i)}${r}`, partFormulas(r, i).from, S.text, cached));
    for (let i = 1; i <= PARTS; i++)
      cells.push(fcell(`${TO_COL(i)}${r}`, partFormulas(r, i).to, S.text, cached));
    rows.push(row(r, cells));
  }
  return sheetXml(rows, `<col min="1" max="1" width="30" customWidth="1"/>`, "", {});
}

const rd = (c) => `'${READING_SHEET}'!$${c}$${FIRST}:$${c}$${LAST}`;

/**
 * 1 where a row's clauses cell names section `n`, as the import reads it: a number in it ("8",
 * "8.5.1"), a range that reaches it ("4-6", "8.5 to 9.1", "Clauses 4.1-4.4") or "All".
 */
function sectionHit(n) {
  const parts = [];
  for (let i = 1; i <= PARTS; i++)
    parts.push(`(${rd(FROM_COL(i))}<=${n})*(${rd(TO_COL(i))}>=${n})`);
  return `((${parts.join("+")}+ISNUMBER(SEARCH(";all;",${rd("A")})))>0)`;
}

/**
 * Clauses cells and the sections the import reads them to (apps/cmmc parseAuditClauses). The sheet's
 * LibreOffice test and the app's unit test both check these, so the Summary and the import agree.
 */
export const CLAUSE_EXAMPLES = [
  ["8.4; 8.5.1", [8]],
  ["7.1.5, 9.2", [7, 9]],
  ["6", [6]],
  ["4.1-4.4", [4]],
  ["4-6", [4, 5, 6]],
  ["Clauses 4-6", [4, 5, 6]],
  ["8.5 to 9.1", [8, 9]],
  ["7.5 – 10.2", [7, 8, 9, 10]],
  ["4 to 10", [4, 5, 6, 7, 8, 9, 10]],
  ["ISO 9001 9.2", [9]],
  ["5.1 and 6.2 / 10", [5, 6, 10]],
  ["Section 7; Clause 8.3", [7, 8]],
  ["6-4", []],
  ["purchasing", []],
];

/** The first row of the section table (under its heading row). */
export const SECTION_FIRST_ROW = 13;

/**
 * Summary lines: [label, value or formula, style, C value?, D value?]. Row numbers are fixed so tests
 * can read them (SUMMARY).
 */
export function summaryLines() {
  const since = `EDATE(TODAY(),-${COVERAGE_MONTHS})`;
  const doneIn = `COUNTIFS(${rng("check")},"${CHECK.done}",${rng("done")},">="&${since})`;
  const lines = [
    ["Internal audit programme: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Audits on the programme", { f: `COUNTIF(${rng("check")},"?*")` }, S.int],
    [`Done in the last ${COVERAGE_MONTHS} months`, { f: doneIn }, S.int],
    ["Still to do", { f: countChecks(STILL_TO_DO) }, S.int],
    ["Overdue", { f: countChecks([CHECK.overdue]) }, S.int],
    ["Due within 30 days", { f: countChecks([CHECK.soon]) }, S.int],
    ["Cancelled", { f: countChecks([CHECK.cancelled]) }, S.int],
    [
      "Rows the import leaves out (no planned date, scope or auditor)",
      { f: countChecks(LEFT_OUT) },
      S.int,
    ],
    ["What an auditor would ask about first", { f: "" }, S.bold],
    ["", "", S.text],
    ["ISO 9001 section", `Done, last ${COVERAGE_MONTHS} months`, S.head, "Still to do", "Covered"],
  ];
  SECTIONS.forEach(([n, heading], k) => {
    const r = SECTION_FIRST_ROW + k;
    const doneHits = `SUMPRODUCT((${rng("check")}="${CHECK.done}")*ISNUMBER(${rng("done")})*(${rng("done")}>=${since})*${sectionHit(n)})`;
    const todo = `SUMPRODUCT((${STILL_TO_DO.map((t) => `(${rng("check")}="${t}")`).join("+")})*${sectionHit(n)})`;
    lines.push([
      `${n} ${heading}`,
      { f: doneHits },
      S.int,
      { f: todo },
      { f: `IF(B${r}+C${r}>0,"Yes","No")` },
    ]);
  });
  const first = SECTION_FIRST_ROW;
  const last = SECTION_FIRST_ROW + SECTIONS.length - 1;
  const uncovered = `COUNTIF(D${first}:D${last},"No")`;
  // The verdict, row 10.
  lines[9][1] = {
    f: `IF(B3=0,"The programme is empty: an auditor will ask for the plan of internal audits",IF(${uncovered}>0,${uncovered}&" of 7 sections not audited in the last ${COVERAGE_MONTHS} months and not planned: see the table below",IF(B6>0,"Overdue audits: carry them out or re-plan them, with the reason","Every section audited in the last ${COVERAGE_MONTHS} months or planned")))`,
  };
  lines.push(
    ["", "", S.text],
    [
      `ISO 9001 clause 9.2 (internal audit) is where an auditor asks for this programme. "Covered" is our reading: audited in the last ${COVERAGE_MONTHS} months or planned, the same window ${SHORT_NAME} uses per clause; the standard sets planned intervals, not a period, and many certification bodies expect every clause audited over the certificate's cycle. You need your own copy of ISO 9001. Not affiliated with ISO.`,
      "",
      S.note,
    ],
  );
  return lines;
}

export const SUMMARY = {
  today: "B2",
  audits: "B3",
  doneLastYear: "B4",
  stillToDo: "B5",
  overdue: "B6",
  soon: "B7",
  cancelled: "B8",
  leftOut: "B9",
  verdict: "B10",
  /** Row of section 4; B done, C still to do, D covered. */
  sections: SECTION_FIRST_ROW,
};

function summarySheet() {
  const rows = summaryLines().map(([label, value, style, c, d], i) => {
    const r = i + 1;
    const head = style === S.head;
    const cells = [
      cell(`A${r}`, label, i === 0 ? S.title : style === S.note ? S.note : head ? S.head : S.bold),
      cell(`B${r}`, value, style === S.note || i === 0 ? S.text : style),
    ];
    if (c !== undefined) cells.push(cell(`C${r}`, c, head ? S.head : S.int));
    if (d !== undefined) cells.push(cell(`D${r}`, d, head ? S.head : S.text));
    return row(r, cells);
  });
  return sheetXml(
    rows,
    `<col min="1" max="1" width="52" customWidth="1"/><col min="2" max="2" width="22" customWidth="1"/><col min="3" max="4" width="14" customWidth="1"/>`,
    "",
    {},
  );
}

export const READ_ME = [
  "Internal audit schedule: how to use it",
  "One row per internal audit on the Audit programme sheet: the year's planned audits, and the ones already done. Shaded cells are yours; Check is worked out as you type.",
  "Plan the year: for each audit give the process or area, the ISO 9001 clauses it covers, the planned date and the auditor. Spread the clauses so every section is audited at least once a year, and audit the processes that have had problems (NCRs, customer complaints, a new machine or customer) more often.",
  "Pick auditors who do not audit their own work: the shop's quality lead audits production, someone from the office audits quality, or an outside auditor audits what nobody else can.",
  "When an audit is carried out: fill in Done on with the date and a line in Summary. Status alone does not make an audit done; the date does. Cancelled audits stay on the list with Status Cancelled, so the plan shows what changed.",
  `The Summary counts audits done in the last ${COVERAGE_MONTHS} months and still to do, and checks each section 4 to 10: covered when it was audited in the last ${COVERAGE_MONTHS} months or is planned. That is our reading, not the standard's text.`,
  `Moving to the ${SHORT_NAME}: on its Audits tab choose Import an audit schedule and pick this file. It reads the Audit programme sheet, shows each row before anything is saved, matches each auditor to a member by name or email (anyone else is kept as an outside auditor), and records an audit as done only where Done on gives a date. Audits with the same name and planned date as one already there are left as they are. Download programme (CSV) on the same tab writes these same columns back out.`,
  "General information, not a certification or legal advice. Not affiliated with ISO. Free template from https://marisstella.app/cmmc/internal-audit-schedule-template",
];

function readMeSheet() {
  const rows = READ_ME.map((t, i) =>
    row(i + 1, [cell(`A${i + 1}`, t, i === 0 ? S.title : S.wrap)]),
  );
  const at = READ_ME.length + 2;
  rows.push(row(at, [cell(`A${at}`, "Columns of the Audit programme sheet", S.bold)]));
  COLUMNS.forEach((c, i) => {
    const r = at + 1 + i;
    rows.push(
      row(r, [cell(`A${r}`, `${c.header}${c.imported ? " (imported)" : ""}: ${c.about}`, S.wrap)]),
    );
  });
  return sheetXml(rows, `<col min="1" max="1" width="140" customWidth="1"/>`, "", {});
}

export const SHEETS = [SCHEDULE_SHEET, "Summary", "Read me", READING_SHEET];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}"${n === READING_SHEET ? ' state="hidden"' : ""} r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${xml(`'${SCHEDULE_SHEET}'!$A$1:$${letter(COLUMNS.length - 1)}$${LAST}`)}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `audits` (tests): rows keyed by COLUMNS keys (dates as Excel day numbers or
 * text). `cached` (default true) writes an empty cached result in every formula cell, so a reader that
 * does not calculate (the workspace's import) sees blank rows as blank; Excel and Sheets recalculate on
 * open. Tests pass false so LibreOffice calculates every cell. The published template is blank.
 */
export function buildAuditScheduleWorkbook({ audits = [], cached = true } = {}) {
  if (audits.length > AUDIT_ROWS) throw new Error(`at most ${AUDIT_ROWS} audits`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", scheduleSheet(audits, cached)],
    ["xl/worksheets/sheet2.xml", summarySheet()],
    ["xl/worksheets/sheet3.xml", readMeSheet()],
    ["xl/worksheets/sheet4.xml", readingSheet(cached)],
  ]);
}

// ---- the page ----

/**
 * @param {{ cite: (id: string, text?: string) => string,
 *   sourcesList: (ids: string[]) => string, cta: string, paidOn: boolean }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function auditSchedulePage({ cite, sourcesList, cta, paidOn }) {
  const faq = [
    {
      q: "Is there a free internal audit schedule template in Excel?",
      a: `Yes: this workbook is free and needs no sign-up. An audit programme with ${AUDIT_ROWS} rows (audit, process, ISO 9001 clauses, planned date, auditor, status, date done and a summary), a check on each row (overdue, due within 30 days, done, or what is missing), and a Summary that shows which of the seven sections 4 to 10 have been audited in the last ${COVERAGE_MONTHS} months or are planned.`,
    },
    {
      q: "How often does each ISO 9001 clause need an internal audit?",
      a: `The standard asks for audits at planned intervals and leaves the interval to you, weighted by how important and how troubled each process is. Many small shops audit every clause once a year, and certification bodies generally expect the whole system audited within the certificate's cycle. This template marks a section covered when it was audited in the last ${COVERAGE_MONTHS} months or is planned; that is our rule of thumb, not the standard's text.`,
    },
    {
      q: "What is the difference between an audit programme and an audit plan?",
      a: "The programme is the list of audits over the year (or several): what is audited, when and by whom. That is this workbook. A plan is the detail for one audit: its scope, criteria, the documents and records to look at and the time it takes. In the workspace each audit carries its own scope, findings and report.",
    },
    {
      q: "My audit schedule is a grid of months with an X in each. Can I import it?",
      a: 'Yes. Many shops keep the programme as one row per process or clause group and a column per month, with an X (or P, or the date) in each month it is audited. The workspace\'s import reads that layout as well as one audit per row: each mark becomes one planned audit on the month\'s last day, or on the day when the cell holds a full date in that month. It needs an Auditor column beside the months and the year, either in the month headings ("Jan 2026") or once in the title above them. A grid running July to June with no years in the headings is refused rather than guessed, and a tick or "C" comes in planned with a note, because the grid does not say when the audit was done.',
    },
    {
      q: "Who can do internal audits in a small shop?",
      a: "Anyone trained to audit who does not audit their own work. In a ten-person shop that often means the quality lead audits production and someone from the office or an outside auditor audits the quality system itself. The Auditor column takes a name, so an outside auditor is fine.",
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, IFERROR, COUNTIF, COUNTIFS, SUMPRODUCT, SEARCH, FIND, MID, SUBSTITUTE, VALUE, EDATE, TODAY), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: AUDIT_SCHEDULE_PATH,
    kind: "faq",
    title: `Free internal audit schedule template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free ISO 9001 internal audit schedule in Excel: planned audits, auditor, date done, overdue checks and section coverage for 4 to 10, ready to import.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free internal audit schedule template</h1>
<p class="lead">An internal audit programme for a small machine shop, in Excel: one row per audit, with the process, the
ISO 9001 clauses, the planned date and the auditor, and a summary that shows which sections have not been audited this year
and are not on the plan either. It is the programme an auditor asks for under clause 9.2
(${cite("iso-9001-2015", "ISO 9001:2015")}, internal audit). No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${AUDIT_SCHEDULE_FILE}" download>Download the audit schedule (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
<h2>What is in it</h2>
<ul>
  <li><strong>Audit programme:</strong> ${AUDIT_ROWS} rows. You fill in the audit, the process or area, the clauses
  ("8.4; 8.5.1", a whole section such as "9", or "All"), the planned date, the auditor, the status
  (${STATUSES.map((s) => s.toLowerCase()).join(", ")}), the date it was done and a line of summary. A <em>Check</em> column
  says, as you type, whether the audit is planned, due within 30 days, overdue, done, or missing a date, a scope or an
  auditor.</li>
  <li><strong>Summary:</strong> audits done in the last ${COVERAGE_MONTHS} months, still to do, overdue and due soon, and a
  table of the seven sections (${SECTIONS.map(([n, h]) => `${n} ${h.toLowerCase()}`).join(", ")}) with the audits done and
  still to do in each, and whether it is covered.</li>
  <li><strong>Read me:</strong> how to fill it in, column by column.</li>
</ul>
<h2>What an auditor looks for in an internal audit programme</h2>
<p>Our reading, not the standard's text (ISO 9001 is copyrighted, so you need your own copy):</p>
<ul>
  <li><strong>A plan, made ahead</strong>: audits with dates, not a pile of reports written the week before the
  certification audit.</li>
  <li><strong>The whole system covered</strong>: every clause audited at some point in the cycle, and the processes that
  matter most or keep going wrong audited more often.</li>
  <li><strong>Auditors who do not audit their own work.</strong></li>
  <li><strong>The plan kept up</strong>: audits carried out when planned, or re-planned with a reason, and cancelled ones
  still visible.</li>
  <li><strong>Results that lead somewhere</strong>: findings with corrective actions, and the results reported to the
  management review.</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} keeps the audit programme beside the shop's ISO 9001 and CMMC records: each audit with its findings, the
corrective action each finding opens, a report per audit, the planned dates on the dashboard and in your own calendar, and
clause by clause coverage across the 47 ISO 9001 clauses. It reads this file: on the Audits tab choose
<strong>Import an audit schedule</strong> and pick the workbook. It shows every row before anything is saved, matches each
auditor to a member by name or email (anyone else is kept as an outside auditor), and records an audit as done only where the
row gives the date it was done, so the programme never shows an audit nobody can date. <strong>Download programme (CSV)</strong>
writes the same columns back out. Recording audits needs the Level 2 + Quality plan${paidOn ? "" : " (not on sale yet)"};
the import's preview works on every plan. Findings often end up as corrective actions and NCRs: start the
<a href="/ncr-log-template">NCR log</a> too, and take the audit results to the
<a href="/iso-9001-management-review-template">management review</a>.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not a certification or legal advice. Not affiliated with ISO.</p>
${sourcesList(["iso-9001-2015"])}
${cta}`,
  };
}
