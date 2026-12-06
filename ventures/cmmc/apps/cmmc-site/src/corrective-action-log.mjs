// Free corrective action (CAR / CAPA) log (.xlsx), built with the site (nothing committed): the log a
// small machine shop keeps for ISO 9001 clause 10.2 ("Nonconformity and corrective action"), one row
// per corrective action, with the columns apps/cmmc's corrective-action import reads
// (src/shared/ca-import.ts HEADER_HINTS), so a shop that starts its log in Excel moves into the
// workspace's corrective-action log, CAR numbers, owners, due dates and history included.
//
// The sheet works out each action's stage the way the app does (apps/cmmc caStage: closed; checked and
// not effective; find the cause; take the action; check it worked), the next date due (the action's due
// date, then the effectiveness check, defaulting to 90 days after the action was done as the app's
// suggestedVerifyDue does) and how many days it has been open. Stage is a column the importer finds and
// never reads as a record (the log works its stage out again); "Next due" and "Days open" match no hint.
//
// ISO 9001:2015 is copyrighted: no text of it is quoted here or on the page, only the clause number and
// heading. The checks are the app's own reading of what an auditor of a small shop asks to see on a
// corrective action.
//
// test/corrective-action-log.test.mjs recalculates it in LibreOffice;
// apps/cmmc/test/unit/ca-log-import.test.ts imports it with the app's own reader and planner.
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { SHORT_NAME } from "./site.mjs";

export const CA_LOG_PATH = "/corrective-action-log-template";
export const CA_LOG_FILE = "corrective-action-log-template.xlsx";
export const LOG_SHEET = "Corrective actions";
/** Blank rows in the published template (a small shop raises tens a year, not hundreds). */
export const CA_ROWS = 300;
export const FIRST = 2;
export const LAST = FIRST + CA_ROWS - 1;
/** Days after the action is done that the effectiveness check falls due when none is set (apps/cmmc suggestedVerifyDue). */
export const VERIFY_AFTER_DAYS = 90;

// Where the problem came from. Each phrase reads back to the app's CaSource with its importer
// (parseCaSource); test/unit/ca-log-import.test.ts checks each. "Found in the shop (inspection,
// process)" is the app's label, shortened here because a list in a cell cannot hold a comma.
export const SOURCES = [
  "Internal audit",
  "Customer or registrar audit",
  "Customer complaint",
  "Returned or rejected parts",
  "Supplier problem",
  "Found in inspection or process",
  "Other",
];
export const EFFECTIVE = ["Yes", "No"];
/** apps/cmmc CA_STAGE_LABEL, in its order. */
export const STAGE_TEXT = {
  cause: "Find the cause",
  action: "Take the action",
  verify: "Check it worked",
  not_effective: "Did not work: new action",
  closed: "Closed",
};

/**
 * Columns of the log, in order. `imported`: the field the app's import puts it on (null: not read).
 * Headers follow the workspace's own CSV export where the importer reads them to the same field.
 */
export const COLUMNS = [
  {
    key: "ref",
    header: "CAR no.",
    width: 11,
    imported: "ref",
    about:
      "The corrective action request number (CAR-0001, 26-007, or the customer's SCAR number). The workspace keeps it; left blank, it numbers the action CA-0001 on.",
  },
  {
    key: "raised",
    header: "Raised on",
    width: 12,
    imported: "raisedOn",
    about: "The day the problem was raised. The import needs it.",
  },
  {
    key: "source",
    header: "Source",
    width: 24,
    imported: "source",
    list: SOURCES,
    about:
      "Pick from the list: an internal audit, a customer or registrar audit, a customer complaint, returned or rejected parts, a supplier problem, or something found in the shop.",
  },
  {
    key: "clause",
    header: "ISO 9001 clause",
    width: 10,
    imported: "clause",
    about:
      "Optional: the clause number the problem falls under (8.5.1, 7.1.5). Kept by the workspace when it is a clause in its ISO 9001 list.",
  },
  {
    key: "nc",
    header: "Nonconformity",
    width: 36,
    imported: "nonconformity",
    about:
      'What went wrong, against which requirement: "3 of 40 brackets shipped with bore 0.03 undersize; customer rejected the lot". The import needs it.',
  },
  {
    key: "correction",
    header: "Correction (immediate)",
    width: 26,
    imported: "containment",
    about:
      "What was done straight away about the problem itself: parts sorted, reworked or replaced, the customer told, stock checked.",
  },
  {
    key: "cause",
    header: "Root cause",
    width: 30,
    imported: "rootCause",
    about:
      'Why it happened, found with a 5-whys or a fishbone: "Offset not re-touched after insert change; no step in the setup sheet". Needed before the action can be marked done.',
  },
  {
    key: "action",
    header: "Corrective action",
    width: 30,
    imported: "action",
    about:
      "What was changed so it does not happen again: the procedure, setup sheet, gauge, training or supplier, not just the parts.",
  },
  {
    key: "owner",
    header: "Owner",
    width: 14,
    imported: "owner",
    about:
      "Who sees it through. The workspace matches the name or email to a member; any other name is noted and the action comes in with no owner.",
  },
  {
    key: "due",
    header: "Action due",
    width: 12,
    imported: "dueOn",
    about: "When the corrective action should be done.",
  },
  {
    key: "done",
    header: "Action done",
    width: 12,
    imported: "completedOn",
    about: "When it was done. Needs a root cause first.",
  },
  {
    key: "checkDue",
    header: "Check due",
    width: 12,
    imported: "verifyDueOn",
    about: `When to check the action worked. Left blank, Next due assumes ${VERIFY_AFTER_DAYS} days after the action was done, as the workspace suggests.`,
  },
  {
    key: "checked",
    header: "Checked on",
    width: 12,
    imported: "verifiedOn",
    about:
      "When someone checked the action worked (the next lots, the next audit, the complaint not back). No earlier than the action.",
  },
  {
    key: "checkedBy",
    header: "Checked by",
    width: 14,
    imported: "verifiedBy",
    about: "Who checked, ideally not the owner.",
  },
  {
    key: "effective",
    header: "Effective",
    width: 10,
    imported: "effective",
    list: EFFECTIVE,
    about:
      "Yes or No. No means the action did not work: raise a new action (a new row), and the stage says so.",
  },
  {
    key: "evidence",
    header: "What was checked",
    width: 30,
    imported: "verificationNotes",
    about:
      'The evidence the action worked: "Next 6 lots of BRKT-114 inspected 100%, no bore rejects; setup sheet rev D in use".',
  },
  {
    key: "closed",
    header: "Closed on",
    width: 12,
    imported: "closedOn",
    about: "When the action was closed. Close it once the check shows it worked.",
  },
  {
    key: "stage",
    header: "Stage",
    width: 22,
    imported: null,
    about: `Worked out: ${Object.values(STAGE_TEXT).join(", ")}. The workspace works it out again on import.`,
  },
  {
    key: "next",
    header: "Next due",
    width: 12,
    imported: null,
    about: `Worked out: the action's due date while it is not done, then the check due date (or ${VERIFY_AFTER_DAYS} days after the action) until it is checked.`,
  },
  {
    key: "days",
    header: "Days open",
    width: 9,
    imported: null,
    about: "Worked out: days from raised to closed, or to today while open.",
  },
];

const letter = (i) => String.fromCharCode(65 + i);
export const COL = Object.fromEntries(COLUMNS.map((c, i) => [c.key, letter(i)]));

/** A formula cell; `cached` writes an empty cached result so readers that do not calculate see "". */
function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

function rowFormulas(r) {
  const c = (k) => `${COL[k]}${r}`;
  const has = (k) => `ISNUMBER(${c(k)})`;
  // apps/cmmc caStage, in its order.
  const stage = `IF(NOT(${has("raised")}),"",IF(${has("closed")},"${STAGE_TEXT.closed}",IF(AND(${has("checked")},TRIM(${c("effective")})="No"),"${STAGE_TEXT.not_effective}",IF(TRIM(${c("cause")})="","${STAGE_TEXT.cause}",IF(NOT(${has("done")}),"${STAGE_TEXT.action}","${STAGE_TEXT.verify}")))))`;
  const next = `IF(OR(NOT(${has("raised")}),${has("closed")},${has("checked")}),"",IF(NOT(${has("done")}),IF(${has("due")},${c("due")},""),IF(${has("checkDue")},${c("checkDue")},${c("done")}+${VERIFY_AFTER_DAYS})))`;
  const days = `IF(NOT(${has("raised")}),"",IF(${has("closed")},${c("closed")},TODAY())-${c("raised")})`;
  return { stage, next, days };
}

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
}

const DATE_KEYS = new Set(["raised", "due", "done", "checkDue", "checked", "closed"]);
const WRAP_KEYS = new Set(["nc", "correction", "cause", "action", "evidence"]);

function logSheet(cas, cached) {
  const rows = [
    row(
      1,
      COLUMNS.map((c, i) => cell(`${letter(i)}1`, c.header, S.head)),
    ),
  ];
  for (let n = 0; n < CA_ROWS; n++) {
    const r = FIRST + n;
    const own = cas[n] ?? {};
    const f = rowFormulas(r);
    rows.push(
      row(
        r,
        COLUMNS.map((col, i) => {
          const ref = `${letter(i)}${r}`;
          if (col.key === "stage") return fcell(ref, f.stage, S.text, cached);
          if (col.key === "next") return fcell(ref, f.next, S.date, cached);
          if (col.key === "days") return fcell(ref, f.days, S.int, cached);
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
  const dates = [...DATE_KEYS].map((k) => span(k)).join(" ");
  const v = [
    listValidation(SOURCES, span("source"), "Source"),
    listValidation(EFFECTIVE, span("effective"), "Effective"),
    `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Date" error="Enter a date, such as 2026-03-15." sqref="${dates}"><formula1>1</formula1></dataValidation>`,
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

// ---- the Summary sheet ----

const rng = (k) => `'${LOG_SHEET}'!$${COL[k]}$${FIRST}:$${COL[k]}$${LAST}`;

/** Summary lines: [label, value or formula, style]. Row numbers are fixed (SUMMARY). */
export function summaryLines() {
  const count = (t) => `COUNTIF(${rng("stage")},"${t}")`;
  // The same twelve-month window as the NCR log template: this month and the eleven before it.
  const yearAgo = `DATE(YEAR(TODAY()),MONTH(TODAY())-11,1)`;
  const open = `${rng("stage")},"<>${STAGE_TEXT.closed}",${rng("stage")},"<>"`;
  return [
    ["Corrective action log: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Corrective actions on the log", { f: `COUNT(${rng("raised")})` }, S.int],
    ["Raised in the last twelve months", { f: `COUNTIF(${rng("raised")},">="&${yearAgo})` }, S.int],
    [`Open: ${STAGE_TEXT.cause.toLowerCase()}`, { f: count(STAGE_TEXT.cause) }, S.int],
    [`Open: ${STAGE_TEXT.action.toLowerCase()}`, { f: count(STAGE_TEXT.action) }, S.int],
    [`Open: ${STAGE_TEXT.verify.toLowerCase()}`, { f: count(STAGE_TEXT.verify) }, S.int],
    [
      `Open: ${STAGE_TEXT.not_effective.toLowerCase()}`,
      { f: count(STAGE_TEXT.not_effective) },
      S.int,
    ],
    ["Closed", { f: count(STAGE_TEXT.closed) }, S.int],
    ["Overdue today", { f: `COUNTIFS(${rng("next")},"<"&TODAY(),${open})` }, S.int],
    [
      "Due in the next 14 days",
      { f: `COUNTIFS(${rng("next")},">="&TODAY(),${rng("next")},"<="&(TODAY()+14),${open})` },
      S.int,
    ],
    ["Open more than 90 days", { f: `COUNTIFS(${rng("days")},">90",${open})` }, S.int],
    [
      "Checked and found not effective (twelve months)",
      { f: `COUNTIFS(${rng("checked")},">="&${yearAgo},${rng("effective")},"No")` },
      S.int,
    ],
    ...SOURCES.map((s) => [
      `Raised from: ${s.toLowerCase()} (twelve months)`,
      { f: `COUNTIFS(${rng("source")},"${s}",${rng("raised")},">="&${yearAgo})` },
      S.int,
    ]),
    [
      "What an auditor would ask about first",
      {
        f: `IF(B3=0,"The log is empty: an auditor will ask how problems are fixed at the root, not just the parts",IF(B10>0,"Actions past their due date: finish them or record a new date and why",IF(B5>0,"Actions with no root cause: find the cause before choosing the fix",IF(B7>0,"Actions done but not checked: check each one worked, then close it","Nothing overdue today"))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      "ISO 9001 clause 10.2 (nonconformity and corrective action) is where an auditor asks about this log. The checks here are our reading of what auditors of machine shops ask to see, not the standard's text; you need your own copy of ISO 9001. Not affiliated with ISO.",
      "",
      S.note,
    ],
  ];
}
const VERDICT_ROW = 14 + SOURCES.length;
export const SUMMARY = {
  today: "B2",
  cas: "B3",
  lastYear: "B4",
  cause: "B5",
  action: "B6",
  verify: "B7",
  notEffective: "B8",
  closed: "B9",
  overdue: "B10",
  verdict: `B${VERDICT_ROW}`,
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
  "Corrective action log: how to use it",
  "One row per corrective action on the Corrective actions sheet: every problem worth fixing at the root, from an internal or customer audit, a customer complaint or return, a supplier, or a repeat NCR on the shop floor. Shaded cells are yours; Stage, Next due and Days open are worked out as you type.",
  "When a problem is raised: fill in the CAR number, the date, where it came from, what went wrong against which requirement, and what was done straight away about the problem itself (the correction). Give it an owner and a due date.",
  "Root cause: find why it happened (a 5-whys or a fishbone), not who. The action cannot be marked done until a cause is written down, because a fix without a cause is a guess.",
  "Corrective action: what was changed so it does not happen again (the procedure, the setup sheet, a gauge, training, the supplier), and the date it was done.",
  `Check it worked: some weeks later, look at the evidence (the next lots, the next audit, whether the complaint came back), record who checked, when, whether it was effective, and what was checked. With no check date set, Next due assumes ${VERIFY_AFTER_DAYS} days after the action. If it did not work, mark Effective No and raise a new action on a new row.`,
  "Close it once the check shows it worked. The Summary counts what is open at each stage, what is overdue or due in the next 14 days, and the first thing an auditor would ask about.",
  "Moving to the Compliance Workspace: on its Audits page choose Import a corrective-action log and pick this file. It reads the Corrective actions sheet, keeps your CAR numbers, matches owners to members, shows each row before anything is saved, and records each stage only where the row backs it up: an action counts as done only with a root cause, and as checked only after it was done; otherwise it comes in at the stage before, with the reason shown.",
  "General information, not a certification or legal advice. Not affiliated with ISO. Free template from https://marisstella.app/cmmc/corrective-action-log-template",
];

function readMeSheet() {
  const rows = READ_ME.map((t, i) =>
    row(i + 1, [cell(`A${i + 1}`, t, i === 0 ? S.title : S.wrap)]),
  );
  const at = READ_ME.length + 2;
  rows.push(row(at, [cell(`A${at}`, "Columns of the Corrective actions sheet", S.bold)]));
  COLUMNS.forEach((c, i) => {
    const r = at + 1 + i;
    rows.push(
      row(r, [cell(`A${r}`, `${c.header}${c.imported ? " (imported)" : ""}: ${c.about}`, S.wrap)]),
    );
  });
  return sheetXml(rows, `<col min="1" max="1" width="140" customWidth="1"/>`, "", {});
}

export const SHEETS = [LOG_SHEET, "Summary", "Read me"];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${xml(`'${LOG_SHEET}'!$A$1:$${letter(COLUMNS.length - 1)}$${LAST}`)}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `cas` (tests): rows keyed by COLUMNS keys (dates as Excel day numbers or
 * text). `cached` (default true) writes an empty cached result in every formula cell, so a reader that
 * does not calculate (the workspace's import) sees blank rows as blank; Excel and Sheets recalculate on
 * open. Tests pass false so LibreOffice calculates every cell. The published template is blank.
 */
export function buildCaLogWorkbook({ cas = [], cached = true } = {}) {
  if (cas.length > CA_ROWS) throw new Error(`at most ${CA_ROWS} corrective actions`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", logSheet(cas, cached)],
    ["xl/worksheets/sheet2.xml", summarySheet()],
    ["xl/worksheets/sheet3.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/**
 * @param {{ cite: (id: string, text?: string) => string, sourcesList: (ids: string[]) => string,
 *   cta: string, paidOn: boolean }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function caLogPage({ cite, sourcesList, cta, paidOn }) {
  const faq = [
    {
      q: "Is there a free corrective action log template in Excel?",
      a: `Yes: this workbook is free and needs no sign-up. A corrective action (CAR or CAPA) log with ${COLUMNS.length} columns (the CAR number, date raised, source, ISO 9001 clause, the nonconformity, the immediate correction, root cause, corrective action, owner and due date, the date done, the effectiveness check with who, when, whether it worked and what was checked, and the date closed), each action's stage, next date due and days open worked out, and a Summary of what is open, overdue and due in the next two weeks.`,
    },
    {
      q: "What should a corrective action record include?",
      a: "Auditors of machine shops usually ask to see: the problem stated against a requirement, what was done straight away about it, the root cause, the action that removes the cause, who owned it and by when, and evidence some time later that it worked. That is our reading of ISO 9001 clause 10.2 (nonconformity and corrective action) in practice, not the standard's text; you need your own copy.",
    },
    {
      q: "What is the difference between a correction and a corrective action?",
      a: "A correction deals with the problem in front of you: sort the lot, rework the parts, replace the shipment. A corrective action deals with why it happened, so it does not happen again: the setup sheet gains a step, the gauge is replaced, the supplier is changed. The log keeps both, in separate columns, because auditors look for the second.",
    },
    {
      q: "What is the difference between CAPA, a CAR and a SCAR?",
      a: "A CAR (corrective action request) is one corrective action, usually numbered. CAPA (corrective and preventive action) is the older name for the whole process, common in medical and FDA-regulated work; ISO 9001:2015 dropped the separate preventive action and handles it through risk. A SCAR is a supplier corrective action request: one you send a supplier, or one a customer sends you. Any of them fits on a row of this log; keep the customer's SCAR number in the CAR no. column.",
    },
    {
      q: "How do you check a corrective action was effective?",
      a: `Some weeks after the action, look for evidence the problem has not come back: the next lots of that part inspected, the next internal audit of that process, no repeat complaint. Record who checked, when, and what they looked at. The template assumes a check ${VERIFY_AFTER_DAYS} days after the action when you set no date; pick what fits how often the part runs. If it did not work, mark it not effective and raise a new action.`,
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, AND, OR, COUNTIF, COUNTIFS, DATE, TODAY), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: CA_LOG_PATH,
    kind: "faq",
    title: `Free corrective action log template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free corrective action (CAR/CAPA) log in Excel for ISO 9001 shops: root cause, owner, due dates, effectiveness check, stage worked out, ready to import.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free corrective action log template</h1>
<p class="lead">A corrective action (CAR or CAPA) log for a small machine shop, in Excel: one row per problem worth fixing at
the root, with its cause, the fix, who owns it and by when, and a check later that it worked, so what is overdue is one filter
away. It is the record an ISO 9001 auditor asks for under clause 10.2 (${cite("iso-9001-2015", "ISO 9001:2015")}, nonconformity
and corrective action). No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${CA_LOG_FILE}" download>Download the corrective action log (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
<h2>What is in it</h2>
<ul>
  <li><strong>Corrective actions:</strong> ${CA_ROWS} rows. You fill in the CAR number, the date raised, the source
  (${SOURCES.slice(0, 6)
    .map((s) => s.toLowerCase())
    .join(
      ", ",
    )}), the ISO 9001 clause, the nonconformity and the immediate correction; then the root cause, the corrective
  action, its owner and due date, the date it was done, and the effectiveness check (when it is due, when it was done, by whom,
  whether it worked and what was checked) and the date closed. Three columns are worked out: <em>Stage</em>
  (${Object.values(STAGE_TEXT).join(", ")}), <em>Next due</em> and <em>Days open</em>.</li>
  <li><strong>Summary:</strong> actions raised in the last twelve months and by source, how many are open at each stage, how many
  are overdue or due in the next 14 days, how many have been open over 90 days, the checks that found an action did not work, and
  the first thing an auditor would ask about.</li>
  <li><strong>Read me:</strong> how to fill it in, column by column.</li>
</ul>
<h2>What an auditor looks for in a corrective action</h2>
<p>Our reading, not the standard's text (ISO 9001 is copyrighted, so you need your own copy):</p>
<ul>
  <li><strong>The problem stated against a requirement</strong>: the drawing callout, the procedure step or the order line that
  was missed, not just "bad parts".</li>
  <li><strong>A correction and a corrective action, kept apart</strong>: sorting the lot is the correction; changing what let the
  bad lot happen is the corrective action.</li>
  <li><strong>A root cause, not a culprit</strong>: "operator error" with retraining as the fix is the answer auditors push back
  on most. Ask why the process let the error through.</li>
  <li><strong>An owner and a date</strong>, and actions that are late either finished or given a new date with a reason.</li>
  <li><strong>Evidence it worked</strong>, some time after the action: the next lots, the next audit, the complaint not back.
  An action closed the day it was done has not been checked.</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} keeps the corrective-action log beside the shop's ISO 9001 and CMMC records: each action's stage, the
dashboard chasing what is due, a corrective action raised from an internal audit finding or an NCR in one click, and the
management review's status of corrective actions filled in from the log. It reads this file: on the Audits page choose
<strong>Import a corrective-action log</strong> and pick the workbook. It keeps your CAR numbers, matches owners to the
workspace's members, shows every row before anything is saved, and records each stage only where the row backs it up: an
action counts as done only with a root cause, as checked only after it was done, and as closed only with a date; otherwise
it comes in at the stage before, with the reason shown. Numbers already in the workspace are left as they are. Recording
corrective actions needs the Level 2 + Quality plan${paidOn ? "" : " (not on sale yet)"}; the import's preview works on every
plan. Most corrective actions start from a nonconforming part or an audit finding: the free
<a href="/ncr-log-template">NCR log</a> has a column for the CAR number each NCR opened, and the free
<a href="/internal-audit-schedule-template">internal audit schedule</a> plans the audits whose findings feed this log.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not a certification or legal advice. Not affiliated with ISO.</p>
${sourcesList(["iso-9001-2015"])}
${cta}`,
  };
}
