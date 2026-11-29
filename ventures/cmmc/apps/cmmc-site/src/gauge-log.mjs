// Free gauge calibration log (.xlsx), built with the site (nothing committed): the gauge list a small
// machine shop keeps for ISO 9001 clause 7.1.5 ("Monitoring and measuring resources"), one row per
// caliper, micrometer, pin set or CMM, with the columns apps/cmmc's gauge-list import reads
// (src/shared/gauges-import.ts HEADER_HINTS), so a shop that starts its list in Excel moves into the
// workspace's gauge register without retyping it.
//
// The sheet works out each gauge's recalibration date (the interval in calendar months after the last
// calibration, Excel's EDATE, which clamps to the month's end as apps/cmmc nextDue does) and where it
// stands today (the app's calState: overdue on the due date itself, due soon within 30 days). Both
// worked-out columns carry headers the importer ignores ("State today" by name, "Recalibrate by" by
// matching no hint), because the app works the due date out itself from the same two cells.
//
// ISO 9001:2015 is copyrighted: no text of it is quoted here or on the page, only the clause number
// and heading (checked by apps/cmmc against the standard's contents page, its docs/SOURCES.md). The
// checks are the app's own reading of what an auditor asks to see at the inspection bench.
//
// test/gauge-log.test.mjs recalculates it in LibreOffice; apps/cmmc/test/unit/gauge-log-import.test.ts
// imports it with the app's own reader and planner.
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { SHORT_NAME } from "./site.mjs";

export const GAUGE_LOG_PATH = "/gauge-calibration-log-template";
export const GAUGE_LOG_FILE = "gauge-calibration-log-template.xlsx";
export const LIST_SHEET = "Gauge list";
export const HISTORY_SHEET = "Calibrations";
/** Blank gauge rows in the published template (a 20-person shop rarely has more). */
export const GAUGE_ROWS = 300;
/** Blank calibration rows on the history sheet. */
export const HISTORY_ROWS = 500;
export const FIRST = 2;
export const LAST = FIRST + GAUGE_ROWS - 1;
/** apps/cmmc CAL_DUE_SOON_DAYS. */
export const DUE_SOON_DAYS = 30;
/** apps/cmmc CAL_INTERVAL_MIN / CAL_INTERVAL_MAX. */
export const INTERVAL_MIN = 1;
export const INTERVAL_MAX = 60;

// Lists. Every phrase is one the app's importer reads to the same value (its labels in
// src/shared/calibration.ts); test/unit/gauge-log-import.test.ts checks each.
export const KINDS = [
  "Caliper",
  "Micrometer",
  "Height gauge",
  "Dial or test indicator",
  "Pin or plug gauge",
  "Thread gauge",
  "Ring gauge",
  "Gauge blocks",
  "CMM",
  "Torque wrench or driver",
  "Surface plate",
  "Scale or balance",
  "Hardness tester",
  "Other",
];
export const STATUSES = ["In use", "Reference only", "Out of service", "Retired"];
export const OWNERS = ["Company", "Employee's own", "Customer's"];
export const RESULTS = ["In tolerance", "Out of tolerance"];
export const AS_LEFT = [
  "Back in use, no adjustment",
  "Adjusted or repaired, back in use",
  "Taken out of use",
];

/**
 * Columns of the gauge list, in order. `imported`: the field the app's import puts it on (null: not
 * read). Headers were chosen against the importer's hints so each lands on its own field.
 */
export const COLUMNS = [
  {
    key: "tag",
    header: "Gauge ID",
    width: 12,
    imported: "tag",
    about:
      "The number on the gauge's sticker or etched on it (G-014, MIC-03). Each gauge has its own; the import needs it.",
  },
  {
    key: "description",
    header: "Description",
    width: 30,
    imported: "description",
    about:
      "What it is, in the words people use at the bench: 0-6 in digital caliper. The import needs it.",
  },
  {
    key: "kind",
    header: "Gauge type",
    width: 20,
    imported: "kind",
    list: KINDS,
    about:
      "Pick from the list. Used for sorting only; left blank, the workspace reads it from the description.",
  },
  {
    key: "manufacturer",
    header: "Manufacturer",
    width: 16,
    imported: "manufacturer",
    about: "Make.",
  },
  {
    key: "serial",
    header: "Serial number",
    width: 16,
    imported: "serial",
    about: "The maker's serial, if it has one.",
  },
  {
    key: "range",
    header: "Range",
    width: 16,
    imported: "range",
    about: "Range and resolution: 0-150 mm / 0.01 mm, or the pin set's sizes.",
  },
  {
    key: "location",
    header: "Location",
    width: 16,
    imported: "location",
    about: "Where it lives: QC room, cell 3, toolbox.",
  },
  {
    key: "owner",
    header: "Owner",
    width: 14,
    imported: "owner",
    list: OWNERS,
    about:
      "Company, Employee's own (a machinist's own tool used on the shop's work, calibrated like the shop's) or Customer's. Blank reads as Company.",
  },
  {
    key: "assignedTo",
    header: "Assigned to",
    width: 16,
    imported: "assignedTo",
    about: "Who has it, if one person does.",
  },
  {
    key: "status",
    header: "Status",
    width: 14,
    imported: "status",
    list: STATUSES,
    about:
      "In use (used to accept parts, so it is calibrated on its interval), Reference only (labelled and never used to accept parts), Out of service (tagged out) or Retired. Blank reads as In use.",
  },
  {
    key: "interval",
    header: "Interval (months)",
    width: 10,
    imported: "intervalMonths",
    about: `Months between calibrations, a whole number from ${INTERVAL_MIN} to ${INTERVAL_MAX}. The shop sets it; ISO 9001 sets none. A gauge in use needs one to be imported.`,
  },
  {
    key: "last",
    header: "Last calibrated",
    width: 13,
    imported: "lastCalibratedOn",
    about: "The date on the latest calibration certificate or in-house record.",
  },
  {
    key: "by",
    header: "Calibrated by",
    width: 18,
    imported: "calibratedBy",
    about: "The lab's name, or In house when the shop checked it against its own masters.",
  },
  {
    key: "result",
    header: "Result (as found)",
    width: 16,
    imported: "result",
    list: RESULTS,
    about:
      "In tolerance or Out of tolerance, as found before any adjustment. The workspace records the last calibration only when this says (or you state it at import).",
  },
  {
    key: "cert",
    header: "Certificate no.",
    width: 16,
    imported: "certificateNo",
    about: "The certificate or record number.",
  },
  {
    key: "trace",
    header: "Traceable to",
    width: 20,
    imported: "traceability",
    about:
      "What the calibration traces to: the lab's accreditation and the standard used, or for in-house work the master gauge blocks and their own certificate.",
  },
  {
    key: "method",
    header: "Method",
    width: 16,
    imported: "method",
    about: "The procedure or work instruction used, if the shop has one.",
  },
  {
    key: "due",
    header: "Recalibrate by",
    width: 13,
    imported: null,
    about:
      "Worked out: the interval in calendar months after the last calibration (31 January plus one month is 28 February). Only for gauges in use.",
  },
  {
    key: "state",
    header: "State today",
    width: 30,
    imported: null,
    about: `Worked out from today's date: Overdue (from the recalibrate-by date itself), Due within ${DUE_SOON_DAYS} days, Current, Never calibrated, Needs an interval, Out of tolerance (check what it measured), or Not in use.`,
  },
  { key: "notes", header: "Notes", width: 30, imported: "notes", about: "Anything else." },
];

const letter = (i) => String.fromCharCode(65 + i);
export const COL = Object.fromEntries(COLUMNS.map((c, i) => [c.key, letter(i)]));

/** The worked-out "State today" values; the Summary sheet counts them by their first words. */
export const STATE_TEXT = {
  notInUse: "Not in use: no calibration due",
  noInterval: "Needs an interval",
  never: "Never calibrated",
  outOfTolerance: "Out of tolerance: check what it measured",
  overdue: "Overdue: do not use to accept parts",
  dueSoon: `Due within ${DUE_SOON_DAYS} days`,
  current: "Current",
};

/** A formula cell; `cached` writes an empty cached result so readers that do not calculate see "". */
function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

function rowFormulas(r) {
  const c = (k) => `${COL[k]}${r}`;
  const inUse = `OR(TRIM(${c("status")})="",${c("status")}="${STATUSES[0]}")`;
  const due = `IF(AND(TRIM(${c("tag")})<>"",${inUse},ISNUMBER(${c("last")}),ISNUMBER(${c("interval")})),EDATE(${c("last")},${c("interval")}),"")`;
  const d = c("due");
  const state = `IF(TRIM(${c("tag")})="","",IF(NOT(${inUse}),"${STATE_TEXT.notInUse}",IF(NOT(ISNUMBER(${c("interval")})),"${STATE_TEXT.noInterval}",IF(NOT(ISNUMBER(${c("last")})),"${STATE_TEXT.never}",IF(${c("result")}="${RESULTS[1]}","${STATE_TEXT.outOfTolerance}",IF(${d}<=TODAY(),"${STATE_TEXT.overdue}",IF(${d}-TODAY()<=${DUE_SOON_DAYS},"${STATE_TEXT.dueSoon}","${STATE_TEXT.current}")))))))`;
  return { due, state };
}

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
}

const DATE_KEYS = new Set(["last"]);
const WRAP_KEYS = new Set(["description", "notes", "trace"]);

function listSheet(gauges, cached) {
  const rows = [
    row(
      1,
      COLUMNS.map((c, i) => cell(`${letter(i)}1`, c.header, S.head)),
    ),
  ];
  for (let n = 0; n < GAUGE_ROWS; n++) {
    const r = FIRST + n;
    const own = gauges[n] ?? {};
    const f = rowFormulas(r);
    rows.push(
      row(
        r,
        COLUMNS.map((col, i) => {
          const ref = `${letter(i)}${r}`;
          if (col.key === "due") return fcell(ref, f.due, S.date, cached);
          if (col.key === "state") return fcell(ref, f.state, S.wrap, cached);
          const v = own[col.key] ?? "";
          const style = DATE_KEYS.has(col.key)
            ? S.inputDate
            : WRAP_KEYS.has(col.key)
              ? S.inputWrap
              : S.input;
          return cell(ref, v, style);
        }),
      ),
    );
  }
  const span = (k) => `${COL[k]}${FIRST}:${COL[k]}${LAST}`;
  const v = [
    listValidation(KINDS, span("kind"), "Gauge type"),
    listValidation(OWNERS, span("owner"), "Owner"),
    listValidation(STATUSES, span("status"), "Status"),
    listValidation(RESULTS, span("result"), "Result (as found)"),
    `<dataValidation type="whole" operator="between" allowBlank="1" showErrorMessage="1" errorTitle="Interval (months)" error="A whole number of months from ${INTERVAL_MIN} to ${INTERVAL_MAX}." sqref="${span("interval")}"><formula1>${INTERVAL_MIN}</formula1><formula2>${INTERVAL_MAX}</formula2></dataValidation>`,
    `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Last calibrated" error="Enter a date, such as 2026-03-15." sqref="${span("last")}"><formula1>1</formula1></dataValidation>`,
  ];
  const validation = `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`;
  const cols = COLUMNS.map(
    (c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`,
  ).join("");
  return sheetXml(
    rows,
    cols,
    `<pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/>`,
    { autoFilter: `A1:${letter(COLUMNS.length - 1)}${LAST}`, validation },
  );
}

// ---- the calibration history sheet (kept in the file; the workspace keeps its own history) ----

/** No "Description" header here, so the app's importer never takes this sheet for the gauge list. */
export const HISTORY_COLUMNS = [
  { header: "Gauge ID", width: 12, style: S.input },
  { header: "Calibration date", width: 13, style: S.inputDate },
  { header: "Calibrated by", width: 18, style: S.input },
  { header: "Result (as found)", width: 16, style: S.input, list: RESULTS },
  { header: "As left", width: 30, style: S.input, list: AS_LEFT },
  { header: "Certificate no.", width: 16, style: S.input },
  { header: "Traceable to", width: 22, style: S.inputWrap },
  { header: "Readings", width: 30, style: S.inputWrap },
  {
    header:
      "If out of tolerance: parts measured since the last good calibration, and what was done",
    width: 48,
    style: S.inputWrap,
  },
];

function historySheet() {
  const rows = [
    row(
      1,
      HISTORY_COLUMNS.map((c, i) => cell(`${letter(i)}1`, c.header, S.head)),
    ),
  ];
  for (let n = 0; n < HISTORY_ROWS; n++) {
    const r = FIRST + n;
    rows.push(
      row(
        r,
        HISTORY_COLUMNS.map((c, i) => cell(`${letter(i)}${r}`, "", c.style)),
      ),
    );
  }
  const end = FIRST + HISTORY_ROWS - 1;
  const v = HISTORY_COLUMNS.map((c, i) =>
    c.list ? listValidation(c.list, `${letter(i)}${FIRST}:${letter(i)}${end}`, c.header) : "",
  ).filter(Boolean);
  const cols = HISTORY_COLUMNS.map(
    (c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`,
  ).join("");
  return sheetXml(
    rows,
    cols,
    `<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>`,
    {
      autoFilter: `A1:${letter(HISTORY_COLUMNS.length - 1)}${end}`,
      validation: `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`,
    },
  );
}

// ---- the Summary sheet ----

const rng = (k) => `'${LIST_SHEET}'!$${COL[k]}$${FIRST}:$${COL[k]}$${LAST}`;

/** Summary lines: [label, value or formula, style]. Row numbers are fixed so tests can read them. */
export function summaryLines() {
  const count = (t) => `COUNTIF(${rng("state")},"${t}")`;
  return [
    ["Gauge calibration log: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Gauges on the list", { f: `COUNTIF(${rng("tag")},"?*")` }, S.int],
    [
      "In use (used to accept parts)",
      { f: `B3-COUNTIF(${rng("state")},"${STATE_TEXT.notInUse}")` },
      S.int,
    ],
    ["Overdue: do not use to accept parts", { f: count(STATE_TEXT.overdue) }, S.int],
    [`Due within ${DUE_SOON_DAYS} days`, { f: count(STATE_TEXT.dueSoon) }, S.int],
    ["Current", { f: count(STATE_TEXT.current) }, S.int],
    ["Never calibrated", { f: count(STATE_TEXT.never) }, S.int],
    ["In use with no interval", { f: count(STATE_TEXT.noInterval) }, S.int],
    ["Last found out of tolerance", { f: count(STATE_TEXT.outOfTolerance) }, S.int],
    [
      "Not in use (reference only, out of service, retired)",
      { f: count(STATE_TEXT.notInUse) },
      S.int,
    ],
    [
      "Next recalibration due",
      { f: `IF(COUNT(${rng("due")})=0,"None yet",MIN(${rng("due")}))` },
      S.date,
    ],
    [
      "What an auditor would ask about first",
      {
        f: `IF(B3=0,"The list is empty: add every gauge used to accept parts",IF(B5>0,"Overdue gauges: pull them or calibrate them, and check what they measured",IF(B10>0,"Gauges found out of tolerance: record what they measured since the last good calibration",IF(B8+B9>0,"Gauges in use with no calibration or no interval","Nothing overdue today"))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      "ISO 9001 clause 7.1.5 (monitoring and measuring resources) is where an auditor asks about this list. The checks here are our reading of what auditors of machine shops ask to see, not the standard's text; you need your own copy of ISO 9001. Intervals and tolerances are the shop's to set. Not affiliated with ISO.",
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  today: "B2",
  gauges: "B3",
  inUse: "B4",
  overdue: "B5",
  dueSoon: "B6",
  current: "B7",
  never: "B8",
  noInterval: "B9",
  outOfTolerance: "B10",
  notInUse: "B11",
  nextDue: "B12",
  verdict: "B13",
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

export const READ_ME = [
  "Gauge calibration log: how to use it",
  "One row per gauge on the Gauge list sheet: every caliper, micrometer, height gauge, indicator, pin and thread gauge, gauge block set and CMM used to accept parts, the machinists' own tools included. Shaded cells are yours; Recalibrate by and State today are worked out as you type.",
  `Status: a gauge In use is calibrated on its interval. One never used to accept parts can be Reference only (label it so on the gauge) and needs no calibration. Out of service and Retired gauges stay on the list, so the record of what they measured is kept.`,
  "Each calibration: add a row on the Calibrations sheet (date, who, the result as found, what was done, the certificate, what it traces to), then update Last calibrated, Calibrated by, Result, Certificate no. and Traceable to on the Gauge list. File the certificate itself where you can find it by the gauge id.",
  "Found out of tolerance: before it goes back into use, check what the gauge measured since its last good calibration (which jobs, which parts, were any accepted that should not have been) and write down what was done. That record is what an auditor asks for. The State today column flags the gauge until a later in-tolerance calibration is entered.",
  `Overdue means from the recalibrate-by date itself; Due within ${DUE_SOON_DAYS} days is the recall list for the month. Intervals are yours to set: ISO 9001 sets none. These checks are our reading of what auditors of machine shops ask to see at the bench, not the standard's text.`,
  "Moving to the Compliance Workspace: on its Gauges page choose Import a gauge list and pick this file. It reads the Gauge list sheet (Gauge ID, Description, Gauge type, Manufacturer, Serial number, Range, Location, Owner, Assigned to, Status, Interval, Last calibrated, Calibrated by, Result, Certificate no., Traceable to, Method, Notes), shows each row before anything is saved, and records the last calibration only where its result is known. The Calibrations sheet stays in this file; the workspace keeps its own history from then on.",
  "General information, not a certification or legal advice. Not affiliated with ISO. Free template from https://marisstella.app/cmmc/gauge-calibration-log-template",
];

function readMeSheet() {
  const rows = READ_ME.map((t, i) =>
    row(i + 1, [cell(`A${i + 1}`, t, i === 0 ? S.title : S.wrap)]),
  );
  const at = READ_ME.length + 2;
  rows.push(row(at, [cell(`A${at}`, "Columns of the Gauge list sheet", S.bold)]));
  COLUMNS.forEach((c, i) => {
    const r = at + 1 + i;
    rows.push(
      row(r, [cell(`A${r}`, `${c.header}${c.imported ? " (imported)" : ""}: ${c.about}`, S.wrap)]),
    );
  });
  return sheetXml(rows, `<col min="1" max="1" width="140" customWidth="1"/>`, "", {});
}

export const SHEETS = [LIST_SHEET, HISTORY_SHEET, "Summary", "Read me"];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${xml(`'${LIST_SHEET}'!$A$1:$${letter(COLUMNS.length - 1)}$${LAST}`)}</definedName><definedName name="_xlnm._FilterDatabase" localSheetId="1" hidden="1">${xml(`'${HISTORY_SHEET}'!$A$1:$${letter(HISTORY_COLUMNS.length - 1)}$${FIRST + HISTORY_ROWS - 1}`)}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `gauges` (tests): rows keyed by COLUMNS keys (dates as Excel day numbers or
 * text). `cached` (default true) writes an empty cached result in every formula cell, so a reader that
 * does not calculate (the workspace's import) sees blank rows as blank; Excel and Sheets recalculate
 * on open. Tests pass false so LibreOffice calculates every cell. The published template is blank.
 */
export function buildGaugeLogWorkbook({ gauges = [], cached = true } = {}) {
  if (gauges.length > GAUGE_ROWS) throw new Error(`at most ${GAUGE_ROWS} gauges`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", listSheet(gauges, cached)],
    ["xl/worksheets/sheet2.xml", historySheet()],
    ["xl/worksheets/sheet3.xml", summarySheet()],
    ["xl/worksheets/sheet4.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/**
 * @param {{ cite: (id: string, text?: string) => string, statusBox: () => string,
 *   sourcesList: (ids: string[]) => string, cta: string, paidOn: boolean }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function gaugeLogPage({ cite, sourcesList, cta, paidOn }) {
  const imported = COLUMNS.filter((x) => x.imported).map((x) => x.header);
  const faq = [
    {
      q: "Is there a free gauge calibration log template in Excel?",
      a: `Yes: this workbook is free and needs no sign-up. A gauge list with ${COLUMNS.length} columns (id, description, type, serial, location, owner, status, interval, last calibration, who calibrated it, the result, the certificate, what it traces to), a recalibrate-by date and a state worked out for each gauge, a Calibrations sheet for the history, and a Summary with what is overdue and due within ${DUE_SOON_DAYS} days.`,
    },
    {
      q: "What does ISO 9001 require for gauge calibration?",
      a: "Clause 7.1.5 (monitoring and measuring resources) is where an auditor asks about it. In practice, auditors of machine shops ask to see each gauge identified so its calibration status can be told, calibrated at intervals the shop sets against standards that trace to national or international measurement standards, records of those calibrations, and, when a gauge is found out of tolerance, a record of whether the parts it measured were affected and what was done. That is our reading, not the standard's text; you need your own copy of ISO 9001.",
    },
    {
      q: "How often should calipers and micrometers be calibrated?",
      a: "ISO 9001 sets no interval: the shop sets it and should be able to say why. Many shops start at 12 months for hand gauges and shorten the interval for a gauge found out of tolerance or used heavily, and lengthen it after a run of clean results. That is common practice, not a rule, and a customer's or prime's quality clauses can set their own.",
    },
    {
      q: "Do machinists' own tools need to be calibrated?",
      a: "If they are used to accept parts, auditors expect them on the list and calibrated like the shop's own. The template's Owner column marks them Employee's own. A tool never used to accept parts can be marked Reference only and labelled so.",
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (EDATE, TODAY, IF, COUNTIF), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: GAUGE_LOG_PATH,
    kind: "faq",
    title: `Free gauge calibration log template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free gauge calibration log in Excel for machine shops: each gauge's due date, what is overdue or due in 30 days, the history, ready to import.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free gauge calibration log template</h1>
<p class="lead">A calibration log for a small machine shop's gauges, in Excel: one row per caliper, micrometer, height gauge,
pin set or CMM, with the date each one is due back and where it stands today, so the recall list for the month is one filter
away. It is the list an ISO 9001 auditor asks for under clause 7.1.5 (${cite("iso-9001-2015", "ISO 9001:2015")}, monitoring and
measuring resources). No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${GAUGE_LOG_FILE}" download>Download the gauge calibration log (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
<h2>What is in it</h2>
<ul>
  <li><strong>Gauge list:</strong> ${GAUGE_ROWS} gauge rows. You fill in the id, description, type, serial, range, location, owner
  (the machinists' own tools too), status, interval in months, last calibration, who did it, the result as found, the
  certificate and what it traces to. Two columns are worked out: <em>Recalibrate by</em> (the interval in calendar months after
  the last calibration) and <em>State today</em> (Overdue, Due within ${DUE_SOON_DAYS} days, Current, Never calibrated, Needs an
  interval, Out of tolerance, Not in use).</li>
  <li><strong>Calibrations:</strong> one row per calibration, with the as found and as left results, the certificate, the
  readings and, for a gauge found out of tolerance, what it measured since its last good calibration and what was done.</li>
  <li><strong>Summary:</strong> gauges on the list, in use, overdue, due within ${DUE_SOON_DAYS} days, never calibrated, the next
  due date, and the first thing an auditor would ask about.</li>
  <li><strong>Read me:</strong> how to fill it in, column by column.</li>
</ul>
<h2>What an auditor looks for at the bench</h2>
<p>Our reading, not the standard's text (ISO 9001 is copyrighted, so you need your own copy):</p>
<ul>
  <li><strong>Every gauge used to accept parts is on the list</strong>, with an id on the gauge that matches the list, so its
  calibration status can be told by picking it up. The ones never used to accept parts are labelled reference only.</li>
  <li><strong>Each one calibrated at an interval the shop set</strong>, and the date it is due back. Nothing on the bench past its
  date: the template shows Overdue from the recalibrate-by date itself.</li>
  <li><strong>Calibrations that trace</strong> to national or international measurement standards: an outside lab's
  certificate, or for in-house checks the masters used and their own certificates.</li>
  <li><strong>When a gauge is found out of tolerance</strong>, a record of what it measured since its last good calibration,
  whether any parts accepted with it were affected, and what was done. Auditors ask for this one most, and shops miss it most.</li>
</ul>
<h2>Setting intervals</h2>
<p>ISO 9001 sets no calibration interval; the shop does, and should be able to say why. A common starting point is 12 months for
hand gauges, shorter for a gauge found out of tolerance or in heavy use, longer after several clean results in a row. That is
common practice, not a rule, and a customer's or prime's quality clauses can ask for more. AS9100 and customer flow-downs
add their own asks, which this template does not cover.</p>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} keeps the gauge list beside the shop's ISO 9001 and CMMC records: a recall list of what is overdue or due in
${DUE_SOON_DAYS} days on the dashboard and in your own calendar, each calibration's history with its certificate, and, when a
gauge is found out of tolerance, the record of what it measured, with a corrective action opened from it in one click. It
reads this file: on the Gauges page choose <strong>Import a gauge list</strong> and pick the workbook. It reads the Gauge
list sheet (${imported.join(", ")}), shows every row before anything is saved, and records a last calibration only where its
result is known (the Result column, or your statement at import), so the register never shows a calibration nobody can vouch
for. Ids already in the workspace are left as they are. Recording gauges needs the Level 2 + Quality plan${paidOn ? "" : " (not on sale yet)"}; the import's preview works on every plan.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not a certification or legal advice. Intervals and tolerances are the shop's to set. Not affiliated with ISO.</p>
${sourcesList(["iso-9001-2015"])}
${cta}`,
  };
}
