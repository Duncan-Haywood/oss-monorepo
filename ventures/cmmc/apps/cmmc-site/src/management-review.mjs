// Free ISO 9001 management review template (.xlsx), built with the site (nothing committed): the minutes
// a small machine shop keeps for clause 9.3 (management review), with the twelve inputs (9.3.2 a to f)
// and three decisions (9.3.3 a to c) in apps/cmmc's own wording and order (src/shared/management-review.ts
// REVIEW_INPUTS and REVIEW_OUTPUTS; apps/cmmc/test/unit/management-review-template.test.ts fails if they
// drift), an Actions sheet, and a Summary that checks the minutes the way the app checks a review before
// it can be finalised (finaliseProblems): dates in order, the meeting held, the people present named,
// every input considered (figures or a note, "nothing to report" included), every decision written
// ("none" is an answer), every action with an owner and a due date.
//
// ISO 9001:2015 is copyrighted: no text of it is quoted here or on the page. The headings are the app's
// plain-language readings with the clause number beside each, and the checks are our reading of what an
// auditor of a small shop looks for in the minutes.
//
// No app import: the workspace builds the same review from its own records (the figures fill
// themselves in), so a shop moving over starts its next review there and keeps this file as last
// year's minutes. test/management-review.test.mjs recalculates it in LibreOffice.
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { SHORT_NAME } from "./site.mjs";

export const MR_PATH = "/iso-9001-management-review-template";
export const MR_FILE = "iso-9001-management-review-template.xlsx";
export const REVIEW_SHEET = "Review";
export const ACTIONS_SHEET = "Actions";
/** Months to the next review when none is set (apps/cmmc REVIEW_INTERVAL_MONTHS). */
export const INTERVAL_MONTHS = 12;
/** Action rows (apps/cmmc MAX_REVIEW_ACTIONS). */
export const ACTION_ROWS = 100;

/** The inputs, in the app's order and words (apps/cmmc REVIEW_INPUTS). */
export const INPUTS = [
  {
    key: "previous_actions",
    clause: "9.3.2 a",
    label: "Actions from the last review",
    hint: "Were the last review's actions done, and did they work?",
  },
  {
    key: "context_changes",
    clause: "9.3.2 b",
    label: "Changes inside and outside the shop",
    hint: "New customers or markets, people who left or joined, new machines, customer or regulatory requirements such as DFARS or a prime's quality clauses.",
  },
  {
    key: "customer_feedback",
    clause: "9.3.2 c 1",
    label: "Customer satisfaction and feedback",
    hint: "Complaints, returns, scorecards, on-time delivery as customers rate it, praise.",
  },
  {
    key: "objectives",
    clause: "9.3.2 c 2",
    label: "Quality objectives",
    hint: "Each objective, its target and how far it was met.",
  },
  {
    key: "process_performance",
    clause: "9.3.2 c 3",
    label: "Process performance and conforming product",
    hint: "On-time delivery, scrap and rework, first-pass yield, first article results.",
  },
  {
    key: "nonconformities",
    clause: "9.3.2 c 4",
    label: "Nonconformities and corrective actions",
    hint: "What went wrong, whether causes were found, and whether the actions worked.",
  },
  {
    key: "monitoring",
    clause: "9.3.2 c 5",
    label: "Monitoring and measurement results",
    hint: "Inspection results, gauge calibration, anything measured to judge the system.",
  },
  {
    key: "audits",
    clause: "9.3.2 c 6",
    label: "Audit results",
    hint: "Internal audits, customer and registrar audits.",
  },
  {
    key: "suppliers",
    clause: "9.3.2 c 7",
    label: "Supplier performance",
    hint: "Late or rejected supplier deliveries, outside processors, calibration labs.",
  },
  {
    key: "resources",
    clause: "9.3.2 d",
    label: "Whether resources are enough",
    hint: "People, training, machines, inspection equipment, time.",
  },
  {
    key: "risks",
    clause: "9.3.2 e",
    label: "Actions on risks and opportunities",
    hint: "Did the actions planned for risks and opportunities work? Cyber incidents belong here too.",
  },
  {
    key: "improvement",
    clause: "9.3.2 f",
    label: "Opportunities for improvement",
    hint: "Ideas from the floor, customers, audits.",
  },
];

/** The decisions (apps/cmmc REVIEW_OUTPUTS); the hints are this template's own. */
export const OUTPUTS = [
  {
    key: "improvements",
    clause: "9.3.3 a",
    label: "Improvements decided",
    hint: 'What will be improved, by whom. "None" is an answer, written down.',
  },
  {
    key: "system_changes",
    clause: "9.3.3 b",
    label: "Changes to the quality system",
    hint: 'Procedures, forms, objectives, scope or responsibilities to change. "None" is an answer.',
  },
  {
    key: "resource_needs",
    clause: "9.3.3 c",
    label: "Resources needed",
    hint: 'People, training, equipment, time or money agreed. "None" is an answer.',
  },
];

export const CONSIDERED = "Considered";
export const DECIDED = "Decided";
export const INPUT_MISSING = 'Say what was discussed, or write "nothing to report"';
export const OUTPUT_MISSING = 'Say what was decided, or write "none"';

/** Action status words, in the order the Status formula tests them. */
export const ACTION_STATUS = {
  owner: "Needs an owner",
  due: "Needs a due date",
  done: "Done",
  late: "Past due",
  open: "Open",
};

// ---- the Review sheet (the minutes) ----

/** Meeting details: [label, key, style]. Row numbers are fixed so formulas and tests can read them. */
export const DETAILS = [
  ["Meeting held on", "heldOn", S.inputDate],
  ["Period reviewed from", "periodFrom", S.inputDate],
  ["Period reviewed to", "periodTo", S.inputDate],
  ["Present (top management included)", "present", S.inputWrap],
  [`Next review on (blank: ${INTERVAL_MONTHS} months after the meeting)`, "nextOn", S.inputDate],
];
/** Cell of each detail on the Review sheet (B2..B6) and the worked-out next review date (B7). */
export const R = {
  heldOn: "B2",
  periodFrom: "B3",
  periodTo: "B4",
  present: "B5",
  nextOn: "B6",
  nextDue: "B7",
};
export const INPUT_HEAD_ROW = 9;
export const FIRST_INPUT = INPUT_HEAD_ROW + 1;
export const LAST_INPUT = FIRST_INPUT + INPUTS.length - 1;
export const OUTPUT_HEAD_ROW = LAST_INPUT + 2;
export const FIRST_OUTPUT = OUTPUT_HEAD_ROW + 1;
export const LAST_OUTPUT = FIRST_OUTPUT + OUTPUTS.length - 1;

/** A formula cell; `cached` writes an empty cached result so readers that do not calculate see "". */
function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

const q = (s) => s.replace(/"/g, '""');

function reviewSheet(review, cached) {
  const rows = [row(1, [cell("A1", "Management review minutes (ISO 9001 9.3)", S.title)])];
  DETAILS.forEach(([label, key, style], i) => {
    const r = i + 2;
    rows.push(row(r, [cell(`A${r}`, label, S.bold), cell(`B${r}`, review[key] ?? "", style)]));
  });
  rows.push(
    row(7, [
      cell("A7", "Next review due (worked out)", S.bold),
      fcell(
        R.nextDue,
        `IF(ISNUMBER(${R.nextOn}),${R.nextOn},IF(ISNUMBER(${R.heldOn}),EDATE(${R.heldOn},${INTERVAL_MONTHS}),""))`,
        S.date,
        cached,
      ),
    ]),
  );
  rows.push(
    row(INPUT_HEAD_ROW, [
      cell(`A${INPUT_HEAD_ROW}`, "Clause", S.head),
      cell(`B${INPUT_HEAD_ROW}`, "Input considered", S.head),
      cell(`C${INPUT_HEAD_ROW}`, "What to bring", S.head),
      cell(`D${INPUT_HEAD_ROW}`, "Figures for the period", S.head),
      cell(`E${INPUT_HEAD_ROW}`, "What was discussed", S.head),
      cell(`F${INPUT_HEAD_ROW}`, "Check", S.head),
    ]),
  );
  INPUTS.forEach((input, i) => {
    const r = FIRST_INPUT + i;
    const own = review.inputs?.[input.key] ?? {};
    rows.push(
      row(r, [
        cell(`A${r}`, input.clause, S.text),
        cell(`B${r}`, input.label, S.bold),
        cell(`C${r}`, input.hint, S.wrap),
        cell(`D${r}`, own.figures ?? "", S.inputWrap),
        cell(`E${r}`, own.discussed ?? "", S.inputWrap),
        fcell(
          `F${r}`,
          `IF(AND(TRIM(D${r})="",TRIM(E${r})=""),"${q(INPUT_MISSING)}","${CONSIDERED}")`,
          S.text,
          cached,
        ),
      ]),
    );
  });
  rows.push(
    row(OUTPUT_HEAD_ROW, [
      cell(`A${OUTPUT_HEAD_ROW}`, "Clause", S.head),
      cell(`B${OUTPUT_HEAD_ROW}`, "Decision", S.head),
      cell(`C${OUTPUT_HEAD_ROW}`, "What it covers", S.head),
      cell(`D${OUTPUT_HEAD_ROW}`, "", S.head),
      cell(`E${OUTPUT_HEAD_ROW}`, "What was decided", S.head),
      cell(`F${OUTPUT_HEAD_ROW}`, "Check", S.head),
    ]),
  );
  OUTPUTS.forEach((output, i) => {
    const r = FIRST_OUTPUT + i;
    rows.push(
      row(r, [
        cell(`A${r}`, output.clause, S.text),
        cell(`B${r}`, output.label, S.bold),
        cell(`C${r}`, output.hint, S.wrap),
        cell(`D${r}`, "", S.text),
        cell(`E${r}`, review.outputs?.[output.key] ?? "", S.inputWrap),
        fcell(`F${r}`, `IF(TRIM(E${r})="","${q(OUTPUT_MISSING)}","${DECIDED}")`, S.text, cached),
      ]),
    );
  });
  const dates = [R.heldOn, R.periodFrom, R.periodTo, R.nextOn].join(" ");
  const validation = `<dataValidations count="1"><dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Date" error="Enter a date, such as 2026-03-15." sqref="${dates}"><formula1>1</formula1></dataValidation></dataValidations>`;
  return sheetXml(
    rows,
    `<col min="1" max="1" width="30" customWidth="1"/><col min="2" max="2" width="34" customWidth="1"/><col min="3" max="3" width="40" customWidth="1"/><col min="4" max="4" width="40" customWidth="1"/><col min="5" max="5" width="48" customWidth="1"/><col min="6" max="6" width="30" customWidth="1"/>`,
    "",
    { validation },
  );
}

// ---- the Actions sheet ----

export const ACTION_COLUMNS = [
  { key: "n", header: "#", width: 5, about: "Worked out: the action's number in the minutes." },
  {
    key: "text",
    header: "Action",
    width: 50,
    about:
      'What will be done, specifically: "Dana adds a Friday schedule review", not "improve OTD".',
  },
  {
    key: "owner",
    header: "Owner",
    width: 18,
    about: "One person's name, as the minutes write it.",
  },
  { key: "due", header: "Due", width: 12, about: "The date it is due." },
  {
    key: "done",
    header: "Done on",
    width: 12,
    about: "The date it was done. The next review starts by reading this column.",
  },
  {
    key: "status",
    header: "Status",
    width: 18,
    about: `Worked out: ${Object.values(ACTION_STATUS).join(", ")}.`,
  },
  {
    key: "late",
    header: "Days past due",
    width: 12,
    about: "Worked out: days since the due date, for open actions past it.",
  },
];
const ACOL = Object.fromEntries(ACTION_COLUMNS.map((c, i) => [c.key, String.fromCharCode(65 + i)]));
export const FIRST_ACTION = 2;
export const LAST_ACTION = FIRST_ACTION + ACTION_ROWS - 1;

function actionFormulas(r) {
  const c = (k) => `${ACOL[k]}${r}`;
  const status = `IF(TRIM(${c("text")})="","",IF(TRIM(${c("owner")})="","${ACTION_STATUS.owner}",IF(NOT(ISNUMBER(${c("due")})),"${ACTION_STATUS.due}",IF(ISNUMBER(${c("done")}),"${ACTION_STATUS.done}",IF(${c("due")}<TODAY(),"${ACTION_STATUS.late}","${ACTION_STATUS.open}")))))`;
  const late = `IF(${c("status")}="${ACTION_STATUS.late}",TODAY()-${c("due")},"")`;
  const n = `IF(TRIM(${c("text")})="","",SUMPRODUCT((TRIM($${ACOL.text}$${FIRST_ACTION}:${c("text")})<>"")*1))`;
  return { status, late, n };
}

function actionsSheet(actions, cached) {
  const rows = [
    row(
      1,
      ACTION_COLUMNS.map((c) => cell(`${ACOL[c.key]}1`, c.header, S.head)),
    ),
  ];
  for (let i = 0; i < ACTION_ROWS; i++) {
    const r = FIRST_ACTION + i;
    const own = actions[i] ?? {};
    const f = actionFormulas(r);
    rows.push(
      row(r, [
        fcell(`${ACOL.n}${r}`, f.n, S.int, cached),
        cell(`${ACOL.text}${r}`, own.text ?? "", S.inputWrap),
        cell(`${ACOL.owner}${r}`, own.owner ?? "", S.input),
        cell(`${ACOL.due}${r}`, own.due ?? "", S.inputDate),
        cell(`${ACOL.done}${r}`, own.done ?? "", S.inputDate),
        fcell(`${ACOL.status}${r}`, f.status, S.text, cached),
        fcell(`${ACOL.late}${r}`, f.late, S.int, cached),
      ]),
    );
  }
  const span = (k) => `${ACOL[k]}${FIRST_ACTION}:${ACOL[k]}${LAST_ACTION}`;
  const validation = `<dataValidations count="1"><dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Date" error="Enter a date, such as 2026-03-15." sqref="${span("due")} ${span("done")}"><formula1>1</formula1></dataValidation></dataValidations>`;
  const cols = ACTION_COLUMNS.map(
    (c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`,
  ).join("");
  const lastCol = ACOL[ACTION_COLUMNS.at(-1).key];
  return sheetXml(
    rows,
    cols,
    `<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>`,
    { autoFilter: `A1:${lastCol}${LAST_ACTION}`, validation },
  );
}

// ---- the Summary sheet ----

const rv = (ref) => `'${REVIEW_SHEET}'!${ref}`;
const arng = (k) => `'${ACTIONS_SHEET}'!$${ACOL[k]}$${FIRST_ACTION}:$${ACOL[k]}$${LAST_ACTION}`;

/** Summary lines: [label, value or formula, style]. Row numbers are fixed so tests can read them. */
export function summaryLines() {
  const held = rv(R.heldOn);
  const from = rv(R.periodFrom);
  const to = rv(R.periodTo);
  const next = rv(R.nextOn);
  const inputChecks = `'${REVIEW_SHEET}'!$F$${FIRST_INPUT}:$F$${LAST_INPUT}`;
  const outputChecks = `'${REVIEW_SHEET}'!$F$${FIRST_OUTPUT}:$F$${LAST_OUTPUT}`;
  const status = (s) => `COUNTIF(${arng("status")},"${s}")`;
  // Mirrors apps/cmmc validateReview's date rules, first problem first.
  const dateProblem = `IF(NOT(ISNUMBER(${held})),"Give the meeting date",IF(NOT(ISNUMBER(${from})),"Give the start of the period reviewed",IF(NOT(ISNUMBER(${to})),"Give the end of the period reviewed",IF(${from}>${to},"The period reviewed starts after it ends",IF(${to}>${held},"The period reviewed cannot end after the meeting",IF(AND(ISNUMBER(${next}),${next}<=${held}),"The next review has to fall after this one",""))))))`;
  return [
    ["Management review: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Meeting held on", { f: `IF(ISNUMBER(${held}),${held},"")` }, S.date],
    ["Dates", { f: `IF(${dateProblem}="","In order",${dateProblem})` }, S.text],
    [
      "Meeting held",
      {
        f: `IF(NOT(ISNUMBER(${held})),"No date yet",IF(${held}>TODAY(),"Not yet: the minutes are a draft","Yes"))`,
      },
      S.text,
    ],
    ["People present named", { f: `IF(TRIM(${rv(R.present)})="","No","Yes")` }, S.text],
    [
      `Inputs considered (of ${INPUTS.length})`,
      { f: `COUNTIF(${inputChecks},"${CONSIDERED}")` },
      S.int,
    ],
    [
      `Decisions written (of ${OUTPUTS.length})`,
      { f: `COUNTIF(${outputChecks},"${DECIDED}")` },
      S.int,
    ],
    ["Actions set", { f: `SUMPRODUCT((TRIM(${arng("text")})<>"")*1)` }, S.int],
    ["Actions done", { f: status(ACTION_STATUS.done) }, S.int],
    ["Actions open", { f: `${status(ACTION_STATUS.open)}+${status(ACTION_STATUS.late)}` }, S.int],
    ["Actions past due", { f: status(ACTION_STATUS.late) }, S.int],
    [
      "Actions with no owner or no due date",
      { f: `${status(ACTION_STATUS.owner)}+${status(ACTION_STATUS.due)}` },
      S.int,
    ],
    ["Next review due", { f: `${rv(R.nextDue)}` }, S.date],
    [
      "Days until the next review",
      { f: `IF(ISNUMBER(${rv(R.nextDue)}),${rv(R.nextDue)}-TODAY(),"")` },
      S.int,
    ],
    [
      "Ready to sign as the minutes?",
      {
        f: `IF(B4<>"In order",B4,IF(B5<>"Yes","The meeting has not been held yet",IF(B6<>"Yes","Name who took part, top management included",IF(B7<${INPUTS.length},(${INPUTS.length}-B7)&" input(s) with no figures and no note: say what was discussed, or write nothing to report",IF(B8<${OUTPUTS.length},(${OUTPUTS.length}-B8)&" decision(s) not written: say what was decided, or write none",IF(B13>0,B13&" action(s) need an owner and a due date","Yes: every input considered, every decision written, every action owned and dated"))))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      "ISO 9001 clause 9.3 (management review) is where an auditor reads these minutes. The headings are plain-language readings with the clause number beside each, and the checks are our reading of what auditors of small shops look for, not the standard's text; you need your own copy of ISO 9001. Not affiliated with ISO.",
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  today: "B2",
  heldOn: "B3",
  dates: "B4",
  held: "B5",
  present: "B6",
  inputs: "B7",
  outputs: "B8",
  actions: "B9",
  done: "B10",
  open: "B11",
  late: "B12",
  incomplete: "B13",
  nextDue: "B14",
  daysToNext: "B15",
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
    `<col min="1" max="1" width="44" customWidth="1"/><col min="2" max="2" width="90" customWidth="1"/>`,
    "",
    {},
  );
}

export const READ_ME = [
  "Management review minutes: how to use it",
  "One workbook per management review (ISO 9001 clause 9.3): the meeting where top management looks at how the quality system is doing and decides what to change. A small shop usually holds one a year, a few weeks before the surveillance audit. Shaded cells are yours; everything else is worked out.",
  `Review sheet, top: the meeting date, the period it covers (usually the day after the last review's period, to the meeting), who was there, and the next review date. Leave the next date blank and it is set ${INTERVAL_MONTHS} months after the meeting.`,
  "Review sheet, inputs: the twelve things the review takes into account, in the standard's order with the clause number beside each (our wording, not the standard's). Before the meeting, put the figures for the period in Figures: complaints and returns, corrective actions raised and closed, audit findings, gauges found out of tolerance, late supplier deliveries, each quality objective against its target. In the meeting, write what was said in What was discussed. An input with nothing to report still needs a note saying so.",
  'Review sheet, decisions: improvements, changes to the quality system and resources needed. "None" is an answer, but it has to be written.',
  "Actions sheet: one row per action the meeting set, each with one owner and a due date. Fill in Done on as they are done; the next review's first input is this sheet.",
  "Summary sheet: whether the minutes are complete enough to sign, the actions open and past due, and the days until the next review is due.",
  `Doing it in the ${SHORT_NAME}: its management review starts each input with the figures for the period filled in from the shop's own records (corrective actions, NCRs, internal audits, gauges, suppliers, quality objectives, cyber incidents), checks the same things before the minutes can be finalised, puts the next review and open actions in your calendar, and downloads the minutes. Keep this file as the record of the reviews you held before.`,
  "General information, not a certification or legal advice. Not affiliated with ISO. Free template from https://marisstella.app/cmmc/iso-9001-management-review-template",
];

function readMeSheet() {
  const rows = READ_ME.map((t, i) =>
    row(i + 1, [cell(`A${i + 1}`, t, i === 0 ? S.title : S.wrap)]),
  );
  const at = READ_ME.length + 2;
  rows.push(row(at, [cell(`A${at}`, "Columns of the Actions sheet", S.bold)]));
  ACTION_COLUMNS.forEach((c, i) => {
    const r = at + 1 + i;
    rows.push(row(r, [cell(`A${r}`, `${c.header}: ${c.about}`, S.wrap)]));
  });
  return sheetXml(rows, `<col min="1" max="1" width="140" customWidth="1"/>`, "", {});
}

export const SHEETS = [REVIEW_SHEET, ACTIONS_SHEET, "Summary", "Read me"];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const lastActionCol = String.fromCharCode(65 + ACTION_COLUMNS.length - 1);
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="1" hidden="1">${xml(`'${ACTIONS_SHEET}'!$A$1:$${lastActionCol}$${LAST_ACTION}`)}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `review` (tests): { heldOn, periodFrom, periodTo, nextOn (Excel day numbers),
 * present, inputs: { [key]: { figures, discussed } }, outputs: { [key]: text } }; `actions`: rows of
 * { text, owner, due, done }. `cached` (default true) writes an empty cached result in every formula
 * cell; Excel and Sheets recalculate on open. Tests pass false so LibreOffice calculates every cell.
 * The published template is blank.
 */
export function buildManagementReviewWorkbook({ review = {}, actions = [], cached = true } = {}) {
  if (actions.length > ACTION_ROWS) throw new Error(`at most ${ACTION_ROWS} actions`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", reviewSheet(review, cached)],
    ["xl/worksheets/sheet2.xml", actionsSheet(actions, cached)],
    ["xl/worksheets/sheet3.xml", summarySheet()],
    ["xl/worksheets/sheet4.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/**
 * @param {{ cite: (id: string, text?: string) => string, sourcesList: (ids: string[]) => string,
 *   cta: string, paidOn: boolean }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function managementReviewPage({ cite, sourcesList, cta, paidOn }) {
  const faq = [
    {
      q: "Is there a free ISO 9001 management review template in Excel?",
      a: `Yes: this workbook is free and needs no sign-up. Minutes with the ${INPUTS.length} inputs and ${OUTPUTS.length} decisions of clause 9.3 in the standard's order (our wording, the clause number beside each), a column for the period's figures and one for what was discussed, an Actions sheet with an owner, due date and status per action, and a Summary that says whether the minutes are complete enough to sign and when the next review is due.`,
    },
    {
      q: "What are the inputs to an ISO 9001 management review?",
      a: `In our words, with the clause number to check against your copy: ${INPUTS.map((i) => `${i.label.toLowerCase()} (${i.clause})`).join("; ")}. The decisions are ${OUTPUTS.map((o) => `${o.label.toLowerCase()} (${o.clause})`).join(", ")}.`,
    },
    {
      q: "How often does a management review have to happen?",
      a: `ISO 9001 asks for reviews at planned intervals and leaves the interval to you. Most small shops hold one a year, before the surveillance audit, and some hold a shorter one each quarter. The template sets the next review ${INTERVAL_MONTHS} months after the meeting unless you give another date.`,
    },
    {
      q: "What do auditors look for in management review minutes?",
      a: 'Our reading: every input shows up with a figure or a note behind it (a bare "OK" invites "how did you know?"), last year\'s actions are closed out, each decision is written down even when it is "none", and every action has one owner and a date. Who was present, top management included, is on the record.',
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, COUNTIF, SUMPRODUCT, EDATE, TODAY), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: MR_PATH,
    kind: "faq",
    title: `Free ISO 9001 management review template · ${SHORT_NAME}`,
    description:
      "Free ISO 9001 management review template in Excel: the 9.3 inputs and decisions, figures and notes per input, actions with owners, and a ready-to-sign check.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free ISO 9001 management review template</h1>
<p class="lead">Management review minutes for a small machine shop, in Excel: the ${INPUTS.length} inputs and
${OUTPUTS.length} decisions of clause 9.3 (${cite("iso-9001-2015", "ISO 9001:2015")}, management review) in the standard's
order, the period's figures and what was said beside each, the actions with an owner and a date, and a check that says
whether the minutes are complete enough to sign. No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${MR_FILE}" download>Download the management review template (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
<h2>What is in it</h2>
<ul>
  <li><strong>Review:</strong> the meeting date, the period reviewed, who was present and the next review date (blank sets it
  ${INTERVAL_MONTHS} months on). Then one row per input, from ${INPUTS[0].label.toLowerCase()} to
  ${INPUTS.at(-1).label.toLowerCase()}, each with what to bring, a <em>Figures for the period</em> column and a
  <em>What was discussed</em> column, and one row per decision. A <em>Check</em> beside each says what is still missing.</li>
  <li><strong>Actions:</strong> ${ACTION_ROWS} rows: the action, one owner, the due date and the date done. Status
  (${Object.values(ACTION_STATUS).join(", ")}) and days past due are worked out.</li>
  <li><strong>Summary:</strong> whether the dates are in order, the meeting held and the people named, inputs considered out
  of ${INPUTS.length}, decisions written out of ${OUTPUTS.length}, actions open and past due, the next review date and
  <em>Ready to sign as the minutes?</em>, which names the first thing still missing.</li>
  <li><strong>Read me:</strong> how to fill it in.</li>
</ul>
<h2>The inputs and decisions</h2>
<p>Our plain-language headings, with the clause number beside each so you can check them against your own copy of the
standard (ISO 9001 is copyrighted, so nothing here quotes it):</p>
<table>
<thead><tr><th>Clause</th><th>Input</th><th>What a small shop brings</th></tr></thead>
<tbody>
${INPUTS.map((i) => `<tr><td>${i.clause}</td><td>${i.label}</td><td>${i.hint}</td></tr>`).join("\n")}
</tbody>
</table>
<p>The review then decides: ${OUTPUTS.map((o) => `<strong>${o.label.toLowerCase()}</strong> (${o.clause})`).join(", ")}.
Each can be "none", written down.</p>
<h2>What an auditor reads in the minutes</h2>
<p>Our reading of what auditors of small shops ask about, not the standard's text:</p>
<ul>
  <li><strong>Every input shows up</strong>, with a figure or a note behind it. A missing heading, or "discussed, no issues"
  with nothing behind it, invites the question how you knew.</li>
  <li><strong>Last year's actions are closed out.</strong> The first input is what came of the previous review's actions,
  and one that quietly disappeared is easy to spot.</li>
  <li><strong>Decisions are written</strong>, "none" included, and <strong>every action has one owner and a date</strong>.
  "Improve on-time delivery" is a wish; "Dana adds a Friday schedule review, starting 15 January" is an action.</li>
  <li><strong>Top management was there</strong>, and the minutes name who was.</li>
</ul>
<h2>Doing it in the workspace</h2>
<p>The slow part of a management review is gathering the figures. ${SHORT_NAME} keeps the shop's corrective actions, NCRs,
internal audits, gauge calibrations, suppliers, quality objectives and cyber incidents beside its CMMC records, so a review
started there opens with each input's figures for the period already filled in from those records: complaints and returns
logged, corrective actions raised, closed and found not effective, audit findings, gauges out of tolerance, objectives met
month by month, last year's actions still open. It checks the same things as this template before the minutes can be
finalised, puts the next review and the open actions in your own calendar, shows actions past due on the dashboard, and
downloads the minutes as a Word document. Keep this file as the record of the reviews you held before. Recording reviews needs the
Level 2 + Quality plan${paidOn ? "" : " (not on sale yet)"}. Bringing figures to the meeting? The free
<a href="/ncr-log-template">NCR log</a>, <a href="/gauge-calibration-log-template">gauge calibration log</a> and
<a href="/approved-supplier-list-template">approved supplier list</a> each have a twelve-month summary sheet, and the
<a href="/internal-audit-schedule-template">internal audit schedule</a> shows which sections were audited this year, and the
<a href="/iso-9001-quality-objectives-template">quality objectives template</a> gives each objective's months met for the objectives input.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not a certification or legal advice. Your registrar decides what your quality system needs. Not affiliated with ISO.</p>
${sourcesList(["iso-9001-2015"])}
${cta}`,
  };
}
