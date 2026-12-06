// Free nonconformance report (NCR) log (.xlsx), built with the site (nothing committed): the red-tag log a
// small machine shop keeps for ISO 9001 clause 8.7 ("Control of nonconforming outputs"), one row per NCR,
// with the columns apps/cmmc's NCR log import reads (src/shared/ncr-import.ts HEADER_HINTS), so a shop
// that starts its log in Excel moves into the workspace's NCR log, numbers and history included.
//
// The sheet works out each NCR's status the way the app does (apps/cmmc ncrStatus: closed, awaiting
// disposition, awaiting re-inspection for rework and repair, ready to close) and how many days it has
// been open. An optional Cost column (the shop's own currency, never converted) feeds a twelve-month
// cost of nonconforming parts on the Summary, by disposition and by month found, the figures the
// workspace's NCR cost card shows (apps/cmmc ncrCostSummary). The status column is one the importer finds and never reads as a record; "Days open"
// matches no hint.
//
// ISO 9001:2015 is copyrighted: no text of it is quoted here or on the page, only the clause number and
// heading. The disposition words are common shop vocabulary, and the checks are the app's own reading of
// what an auditor of a small shop asks to see on an NCR.
//
// test/ncr-log.test.mjs recalculates it in LibreOffice; apps/cmmc/test/unit/ncr-log-import.test.ts
// imports it with the app's own reader and planner.
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { SHORT_NAME } from "./site.mjs";

export const NCR_LOG_PATH = "/ncr-log-template";
export const NCR_LOG_FILE = "ncr-log-template.xlsx";
export const LOG_SHEET = "NCR log";
/** Blank NCR rows in the published template (a busy small shop writes a few hundred a year). */
export const NCR_ROWS = 500;
export const FIRST = 2;
export const LAST = FIRST + NCR_ROWS - 1;

// Lists. Each phrase is the app's own label (src/shared/nonconforming.ts) up to its bracket, which its
// importer reads to the same value; test/unit/ncr-log-import.test.ts checks each.
export const SOURCES = [
  "Receiving inspection",
  "In process",
  "Final inspection",
  "Returned or rejected by the customer",
  "Other",
];
export const DISPOSITIONS = ["Use as is", "Rework", "Repair", "Scrap", "Return to supplier"];
/** Dispositions whose parts are re-inspected before they ship (apps/cmmc REINSPECT). */
export const REINSPECT = ["Rework", "Repair"];
/** apps/cmmc NCR_STATUS_LABEL, in its order. */
export const STATUS_TEXT = {
  awaiting_disposition: "Awaiting disposition",
  awaiting_reinspection: "Awaiting re-inspection",
  ready_to_close: "Ready to close",
  closed: "Closed",
};

/**
 * Columns of the log, in order. `imported`: the field the app's import puts it on (null: not read).
 * Headers were chosen against the importer's hints so each lands on its own field.
 */
export const COLUMNS = [
  {
    key: "ref",
    header: "NCR no.",
    width: 11,
    imported: "ref",
    about:
      "The number on the red tag (NCR-0001, 26-014). Each NCR has its own; the workspace keeps it. Left blank, the workspace numbers it.",
  },
  {
    key: "found",
    header: "Date found",
    width: 12,
    imported: "foundOn",
    about: "The day the parts were found wrong. The import needs it.",
  },
  {
    key: "source",
    header: "Where found",
    width: 22,
    imported: "source",
    list: SOURCES,
    about:
      "Pick from the list: receiving inspection (supplier material or an outside process), in process, final inspection, or returned by the customer.",
  },
  {
    key: "part",
    header: "Part number",
    width: 16,
    imported: "partNumber",
    about: "As on the drawing.",
  },
  { key: "rev", header: "Rev", width: 6, imported: "partRev", about: "The drawing revision." },
  {
    key: "job",
    header: "Job / PO",
    width: 12,
    imported: "jobRef",
    about: "The job, work order or PO the parts belong to. The part number or this is needed.",
  },
  { key: "customer", header: "Customer", width: 16, imported: "customer", about: "Whose parts." },
  {
    key: "supplier",
    header: "Supplier",
    width: 16,
    imported: "supplier",
    about:
      "The supplier or outside processor, for parts found wrong at receiving. Needed to return parts to them.",
  },
  {
    key: "qty",
    header: "Quantity",
    width: 9,
    imported: "quantity",
    about: "Pieces affected, a whole number. The import needs it.",
  },
  {
    key: "description",
    header: "Description",
    width: 34,
    imported: "description",
    about:
      'What is wrong, against which requirement: "Bore 12.00 +0.02/-0 measured 11.97 on 6 of 40". The import needs it.',
  },
  {
    key: "containment",
    header: "Containment",
    width: 24,
    imported: "containment",
    about:
      "What was done straight away to keep the parts from moving on: tagged, quarantined, line stopped, stock checked.",
  },
  {
    key: "disposition",
    header: "Disposition",
    width: 18,
    imported: "disposition",
    list: DISPOSITIONS,
    about:
      "Pick from the list. Rework brings the part back to the drawing; repair makes it usable but not to the drawing.",
  },
  {
    key: "dispBy",
    header: "Disposition by",
    width: 16,
    imported: "dispositionBy",
    about: "Who decided. The workspace records a disposition only with who and when.",
  },
  {
    key: "dispOn",
    header: "Disposition date",
    width: 13,
    imported: "dispositionOn",
    about: "When it was decided.",
  },
  {
    key: "approval",
    header: "Customer approval",
    width: 18,
    imported: "customerApproval",
    about:
      "For use as is or repair: the customer's concession or deviation number, where their order asks for one.",
  },
  {
    key: "dispNotes",
    header: "Disposition notes",
    width: 26,
    imported: "dispositionNotes",
    about: "The rework or repair instructions, or anything else about the decision.",
  },
  {
    key: "reBy",
    header: "Re-inspected by",
    width: 15,
    imported: "reinspectedBy",
    about: "For rework and repair: who inspected the parts again.",
  },
  {
    key: "reOn",
    header: "Re-inspected on",
    width: 13,
    imported: "reinspectedOn",
    about: "For rework and repair: when. Needed before the NCR is closed.",
  },
  {
    key: "ca",
    header: "Corrective action",
    width: 14,
    imported: "correctiveAction",
    about:
      "The corrective action number, if this NCR opened one (a repeat part, a customer return).",
  },
  {
    key: "closed",
    header: "Date closed",
    width: 12,
    imported: "closedOn",
    about: "When the parts were dealt with and the NCR closed.",
  },
  {
    key: "cost",
    header: "Cost",
    width: 11,
    imported: "cost",
    about:
      "Optional: what this NCR cost the shop (scrapped material and hours, rework time, freight), in your own currency, as a plain amount such as 1250.50. The Summary totals it for the last twelve months and month by month, ready for a scrap-cost quality objective.",
  },
  {
    key: "status",
    header: "Status",
    width: 22,
    imported: null,
    about: `Worked out: ${Object.values(STATUS_TEXT).join(", ")}. The workspace works it out again on import.`,
  },
  {
    key: "days",
    header: "Days open",
    width: 9,
    imported: null,
    about: "Worked out: days from found to closed, or to today while open.",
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
  const rework = `OR(${REINSPECT.map((d) => `${c("disposition")}="${d}"`).join(",")})`;
  const status = `IF(NOT(ISNUMBER(${c("found")})),"",IF(ISNUMBER(${c("closed")}),"${STATUS_TEXT.closed}",IF(TRIM(${c("disposition")})="","${STATUS_TEXT.awaiting_disposition}",IF(AND(${rework},NOT(ISNUMBER(${c("reOn")}))),"${STATUS_TEXT.awaiting_reinspection}","${STATUS_TEXT.ready_to_close}"))))`;
  const days = `IF(NOT(ISNUMBER(${c("found")})),"",IF(ISNUMBER(${c("closed")}),${c("closed")},TODAY())-${c("found")})`;
  return { status, days };
}

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
}

const DATE_KEYS = new Set(["found", "dispOn", "reOn", "closed"]);
const WRAP_KEYS = new Set(["description", "containment", "dispNotes"]);

function logSheet(ncrs, cached) {
  const rows = [
    row(
      1,
      COLUMNS.map((c, i) => cell(`${letter(i)}1`, c.header, S.head)),
    ),
  ];
  for (let n = 0; n < NCR_ROWS; n++) {
    const r = FIRST + n;
    const own = ncrs[n] ?? {};
    const f = rowFormulas(r);
    rows.push(
      row(
        r,
        COLUMNS.map((col, i) => {
          const ref = `${letter(i)}${r}`;
          if (col.key === "status") return fcell(ref, f.status, S.text, cached);
          if (col.key === "days") return fcell(ref, f.days, S.int, cached);
          const v = own[col.key] ?? "";
          if (col.key === "cost") return cell(ref, v, S.inputMoney);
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
    listValidation(SOURCES, span("source"), "Where found"),
    listValidation(DISPOSITIONS, span("disposition"), "Disposition"),
    `<dataValidation type="whole" operator="greaterThanOrEqual" allowBlank="1" showErrorMessage="1" errorTitle="Quantity" error="A whole number of pieces, at least 1." sqref="${span("qty")}"><formula1>1</formula1></dataValidation>`,
    `<dataValidation type="decimal" operator="greaterThanOrEqual" allowBlank="1" showErrorMessage="1" errorTitle="Cost" error="An amount, such as 1250.50, with no currency sign." sqref="${span("cost")}"><formula1>0</formula1></dataValidation>`,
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

/** Months in the Summary's cost-by-month block: this month and the eleven before it, oldest first. */
export const COST_MONTHS = 12;

/**
 * Summary lines: [label, value or formula, style, label style?]. Row numbers are fixed so tests can
 * read them (SUMMARY).
 */
export function summaryLines() {
  const count = (t) => `COUNTIF(${rng("status")},"${t}")`;
  // "The last twelve months" is this month and the eleven before it, from the 1st: the same window
  // as the cost-by-month rows below and the workspace's NCRs tab (costWindowStart), so the twelve
  // month rows add up to the twelve-month total (a rolling EDATE(TODAY(),-12) took in up to a
  // thirteenth month the rows did not show).
  const yearAgo = `DATE(YEAR(TODAY()),MONTH(TODAY())-${COST_MONTHS - 1},1)`;
  const pieces = (d) =>
    `SUMIFS(${rng("qty")},${rng("disposition")},"${d}",${rng("found")},">="&${yearAgo})`;
  const costBy = (d) =>
    `SUMIFS(${rng("cost")},${rng("disposition")},"${d}",${rng("found")},">="&${yearAgo})`;
  // Month k of the block (0 = oldest): its first day, and the cost of the NCRs found in it.
  const monthStart = (k) => `DATE(YEAR(TODAY()),MONTH(TODAY())-${COST_MONTHS - 1 - k},1)`;
  const monthCost = (r) =>
    `SUMIFS(${rng("cost")},${rng("found")},">="&A${r},${rng("found")},"<"&EDATE(A${r},1))`;
  return [
    ["NCR log: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["NCRs on the log", { f: `COUNT(${rng("found")})` }, S.int],
    ["Found in the last twelve months", { f: `COUNTIF(${rng("found")},">="&${yearAgo})` }, S.int],
    [
      "Pieces found in the last twelve months",
      { f: `SUMIFS(${rng("qty")},${rng("found")},">="&${yearAgo})` },
      S.int,
    ],
    ["Open: awaiting disposition", { f: count(STATUS_TEXT.awaiting_disposition) }, S.int],
    ["Open: awaiting re-inspection", { f: count(STATUS_TEXT.awaiting_reinspection) }, S.int],
    ["Open: ready to close", { f: count(STATUS_TEXT.ready_to_close) }, S.int],
    ["Closed", { f: count(STATUS_TEXT.closed) }, S.int],
    [
      "Open more than 30 days",
      { f: `COUNTIFS(${rng("days")},">30",${rng("status")},"<>${STATUS_TEXT.closed}")` },
      S.int,
    ],
    ...DISPOSITIONS.map((d) => [
      `Pieces dispositioned ${d.toLowerCase()} (twelve months)`,
      { f: pieces(d) },
      S.int,
    ]),
    [
      "Cost recorded in the last twelve months",
      { f: `SUMIFS(${rng("cost")},${rng("found")},">="&${yearAgo})` },
      S.money,
    ],
    [
      "NCRs found in the last twelve months with a cost recorded",
      { f: `COUNTIFS(${rng("found")},">="&${yearAgo},${rng("cost")},">=0")` },
      S.int,
    ],
    ...DISPOSITIONS.map((d) => [
      `Cost dispositioned ${d.toLowerCase()} (twelve months)`,
      { f: costBy(d) },
      S.money,
    ]),
    [
      "What an auditor would ask about first",
      {
        f: `IF(B3=0,"The log is empty: an auditor will ask how bad parts are kept from shipping",IF(B6>0,"NCRs with no disposition: decide them, and record who decided and when",IF(B7>0,"Reworked or repaired parts not yet re-inspected: inspect them before they ship","Nothing waiting on a decision today")))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    ["Cost by month found (month starting)", "", S.bold],
    ...Array.from({ length: COST_MONTHS }, (_, k) => {
      const r = COST_FIRST_ROW + k;
      return [{ f: monthStart(k) }, { f: monthCost(r) }, S.money, S.date];
    }),
    ["", "", S.text],
    [
      "ISO 9001 clause 8.7 (control of nonconforming outputs) is where an auditor asks about this log. The checks here are our reading of what auditors of machine shops ask to see, not the standard's text; you need your own copy of ISO 9001. Whether a customer must approve a use-as-is or repair is set by their order. Not affiliated with ISO.",
      "",
      S.note,
    ],
  ];
}
const VERDICT_ROW = 11 + 2 * DISPOSITIONS.length + 2;
/** First row of the cost-by-month block, under the verdict, a blank line and its heading. */
export const COST_FIRST_ROW = VERDICT_ROW + 3;
export const SUMMARY = {
  today: "B2",
  ncrs: "B3",
  lastYear: "B4",
  pieces: "B5",
  awaitingDisposition: "B6",
  awaitingReinspection: "B7",
  readyToClose: "B8",
  closed: "B9",
  openOver30: "B10",
  /** B11..B15, one per DISPOSITIONS entry. */
  firstDisposition: 11,
  costLastYear: `B${11 + DISPOSITIONS.length}`,
  costed: `B${12 + DISPOSITIONS.length}`,
  /** One per DISPOSITIONS entry, after the two cost lines. */
  firstDispositionCost: 13 + DISPOSITIONS.length,
  verdict: `B${VERDICT_ROW}`,
  /** A{n}: the month's first day; B{n}: its cost. COST_MONTHS rows, oldest first. */
  costMonths: COST_FIRST_ROW,
};

function summarySheet() {
  const rows = summaryLines().map(([label, value, style, labelStyle], i) =>
    row(i + 1, [
      cell(
        `A${i + 1}`,
        label,
        i === 0 ? S.title : style === S.note ? S.note : (labelStyle ?? S.bold),
      ),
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
  "NCR log: how to use it",
  "One row per nonconformance report (NCR) on the NCR log sheet: every time parts are found that do not meet the drawing or the order, at receiving, at the machine, at final inspection or when a customer sends them back. Shaded cells are yours; Status and Days open are worked out as you type.",
  "When parts are found: fill in the number on the red tag, the date, where they were found, the part, rev and job, how many pieces, what is wrong against which requirement, and what was done straight away to keep them from moving on (containment).",
  "The disposition: use as is, rework (back to the drawing), repair (usable, not to the drawing), scrap or return to supplier, with who decided and when. For use as is and repair, check whether the customer's order asks for their approval (a concession or deviation) and write its number down.",
  "Rework and repair: the parts are inspected again before they ship. Record who re-inspected them and when, then close the NCR.",
  'Cost (optional): what the NCR cost the shop, in your own currency, as a plain amount. The Summary adds it up for the last twelve months, by disposition and month by month, so a quality objective such as "scrap cost under 1% of sales" has its monthly figures. Totals count only the NCRs with a cost, and the Summary says how many that is.',
  "A repeat part, a customer return or anything worth fixing at the root opens a corrective action: write its number in the Corrective action column. Filter the log by part number to see what keeps coming back.",
  "Moving to the Compliance Workspace: on its NCRs page choose Import an NCR log and pick this file. It reads the NCR log sheet, keeps your NCR numbers, shows each row before anything is saved, and records a disposition, re-inspection or closing only where it says who and when; otherwise the NCR comes in at the step before, with your words in its notes. A corrective action is linked when it is in the workspace's own log.",
  "General information, not a certification or legal advice. Not affiliated with ISO. Free template from https://marisstella.app/cmmc/ncr-log-template",
];

function readMeSheet() {
  const rows = READ_ME.map((t, i) =>
    row(i + 1, [cell(`A${i + 1}`, t, i === 0 ? S.title : S.wrap)]),
  );
  const at = READ_ME.length + 2;
  rows.push(row(at, [cell(`A${at}`, "Columns of the NCR log sheet", S.bold)]));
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
 * The workbook as bytes. `ncrs` (tests): rows keyed by COLUMNS keys (dates as Excel day numbers or
 * text). `cached` (default true) writes an empty cached result in every formula cell, so a reader that
 * does not calculate (the workspace's import) sees blank rows as blank; Excel and Sheets recalculate on
 * open. Tests pass false so LibreOffice calculates every cell. The published template is blank.
 */
export function buildNcrLogWorkbook({ ncrs = [], cached = true } = {}) {
  if (ncrs.length > NCR_ROWS) throw new Error(`at most ${NCR_ROWS} NCRs`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", logSheet(ncrs, cached)],
    ["xl/worksheets/sheet2.xml", summarySheet()],
    ["xl/worksheets/sheet3.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/**
 * @param {{ cite: (id: string, text?: string) => string, statusBox: () => string,
 *   sourcesList: (ids: string[]) => string, cta: string, paidOn: boolean }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function ncrLogPage({ cite, sourcesList, cta, paidOn }) {
  const faq = [
    {
      q: "Is there a free NCR log template in Excel?",
      a: `Yes: this workbook is free and needs no sign-up. An NCR log with ${COLUMNS.length} columns (the NCR number, date and where found, part, rev, job, customer, supplier, quantity, what is wrong, containment, the disposition with who and when, customer approval, re-inspection, corrective action, the date closed and an optional cost), each NCR's status and days open worked out, and a Summary of what is open, the pieces scrapped, reworked and returned over the last twelve months, and what they cost, month by month.`,
    },
    {
      q: "What should a nonconformance report include?",
      a: "Auditors of machine shops usually ask to see: the parts identified (part number, revision, job and how many), what is wrong against which requirement, what was done straight away to keep them from shipping, the disposition and who had the authority to decide it, any customer approval, the re-inspection of reworked or repaired parts, and for repeat problems a corrective action. That is our reading of ISO 9001 clause 8.7 (control of nonconforming outputs) in practice, not the standard's text; you need your own copy.",
    },
    {
      q: "What is the difference between rework and repair?",
      a: "Rework brings the part back to the drawing (re-machining an undersize bore that still has stock, say). Repair makes it usable but not to the drawing (a sleeve in an oversize bore). Both are inspected again before they ship. Repair and use as is ship parts that do not match the drawing, so check whether the customer's order asks for their approval first.",
    },
    {
      q: "What is the difference between an NCR and a corrective action?",
      a: "The NCR deals with the bad parts in front of you: find them, contain them, decide what happens to them. A corrective action deals with why it happened, so it does not happen again: the root cause, the fix, and a check that the fix worked. Not every NCR needs one; a repeat part or a customer return usually does.",
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, COUNTIF, COUNTIFS, SUMIFS, EDATE, DATE, TODAY), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: NCR_LOG_PATH,
    kind: "faq",
    title: `Free NCR log template (.xlsx) for machine shops · ${SHORT_NAME}`,
    description:
      "Free nonconformance report (NCR) log in Excel: disposition, re-inspection, status and days open per NCR, a 12-month summary, ready to import.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free NCR log template</h1>
<p class="lead">A nonconformance report (NCR) log for a small machine shop, in Excel: one row per red tag, with what was found
wrong, what was decided and by whom, and whether reworked parts were inspected again, so what is still open is one filter away.
It is the record an ISO 9001 auditor asks for under clause 8.7 (${cite("iso-9001-2015", "ISO 9001:2015")}, control of
nonconforming outputs). No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${NCR_LOG_FILE}" download>Download the NCR log (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
<h2>What is in it</h2>
<ul>
  <li><strong>NCR log:</strong> ${NCR_ROWS} rows. You fill in the NCR number, the date and where the parts were found
  (${SOURCES.slice(0, 4)
    .map((s) => s.toLowerCase())
    .join(", ")}), part number, rev, job, customer, supplier, quantity, what is
  wrong and the containment; then the disposition (${DISPOSITIONS.map((d) => d.toLowerCase()).join(", ")}) with who decided
  and when, any customer approval, the re-inspection, the corrective action, the date closed and, if you track it, what the NCR cost. Two columns are worked out:
  <em>Status</em> (${Object.values(STATUS_TEXT).join(", ")}) and <em>Days open</em>.</li>
  <li><strong>Summary:</strong> NCRs and pieces found in the last twelve months, how many are waiting on a disposition or a
  re-inspection, how many have been open over 30 days, the pieces by disposition, the cost of nonconforming parts over twelve
  months (by disposition, and month by month for a scrap-cost objective), and the first thing an auditor would ask about.</li>
  <li><strong>Read me:</strong> how to fill it in, column by column.</li>
</ul>
<h2>What an auditor looks for on an NCR</h2>
<p>Our reading, not the standard's text (ISO 9001 is copyrighted, so you need your own copy):</p>
<ul>
  <li><strong>The parts identified and kept apart</strong>: part, rev, job and quantity, and what was done straight away so
  they could not move on by mistake (a red tag, a quarantine shelf, the rest of the lot checked).</li>
  <li><strong>What is wrong against which requirement</strong>: the dimension, the drawing callout and the measured value,
  not just "out of tolerance".</li>
  <li><strong>A disposition by someone with the authority to make it</strong>, with the date. Use as is and repair ship parts
  that do not match the drawing, so the customer's approval is recorded where their order asks for it.</li>
  <li><strong>Reworked and repaired parts inspected again</strong> before they ship, with who and when.</li>
  <li><strong>Repeat problems followed up</strong>: the same part on the log again and again, or a customer return, with no
  corrective action is what auditors pick up on.</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} keeps the NCR log beside the shop's ISO 9001 and CMMC records: each NCR's status, a reminder where a
use-as-is or repair has no customer approval, the parts with more than one NCR in twelve months, a corrective action opened
from an NCR in one click, and the management review's count of nonconformities filled in from the log. It reads this file: on
the NCRs page choose <strong>Import an NCR log</strong> and pick the workbook. It keeps your NCR numbers, shows every row before
anything is saved, and records a disposition, re-inspection or closing only where the row says who and when; otherwise the NCR
comes in at the step before, with your words kept in its notes, so the log never shows a decision nobody can vouch for. Numbers
already in the workspace are left as they are. Recording NCRs needs the Level 2 + Quality plan${paidOn ? "" : " (not on sale yet)"};
the import's preview works on every plan. Keeping gauges too? Start from the free
<a href="/gauge-calibration-log-template">gauge calibration log</a>; a gauge found out of tolerance is where many NCRs begin.
A repeat part or a customer return opens a corrective action: keep those in the free
<a href="/corrective-action-log-template">corrective action log</a>, which imports the same way.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not a certification or legal advice. Whether a customer must approve a disposition is set by their order. Not affiliated with ISO.</p>
${sourcesList(["iso-9001-2015"])}
${cta}`,
  };
}
