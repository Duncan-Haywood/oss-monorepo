// Free contract review log (.xlsx), built with the site (nothing committed): the order review a small
// machine shop keeps for ISO 9001 clause 8.2.3 ("Review of the requirements for products and services")
// and 8.2.4 ("Changes to requirements for products and services"), one row per purchase order or PO
// revision, checked before the shop commits to it.
//
// Seven yes/no checks (quote, drawing, material, capability, outside processes, quality clauses,
// date), whether the order carries CUI or FCI and whether it is export controlled (the CMMC side: what
// a shop takes on when it accepts the order), the decision with who made it and when, and for a
// revised PO whether the change reached the job paperwork. The sheet works out each order's status and
// how long its review took, and a Summary counts what is still open.
//
// ISO 9001:2015 is copyrighted: no text of it is quoted here or on the page, only the clause numbers
// and headings (as apps/cmmc src/shared/quality/iso9001.ts holds them). The checks are this site's own
// reading of what an auditor of a small shop asks to see on an order review.
//
// The workspace does not import this log (yet): it is evidence for clauses 8.2.3 and 8.2.4 on the
// workspace's ISO 9001 checklist. test/contract-review.test.mjs recalculates it in LibreOffice.
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { SHORT_NAME } from "./site.mjs";

export const CONTRACT_REVIEW_PATH = "/contract-review-checklist";
export const CONTRACT_REVIEW_FILE = "contract-review-log.xlsx";
export const LOG_SHEET = "Order reviews";
/** Blank rows in the published template (a busy small shop takes a few hundred orders a year). */
export const REVIEW_ROWS = 500;
export const FIRST = 2;
export const LAST = FIRST + REVIEW_ROWS - 1;

export const CHECK_ANSWERS = ["Yes", "No", "N/A", "Asked customer"];
export const CUI_ANSWERS = ["CUI", "FCI only", "Neither", "Not sure"];
export const EXPORT_ANSWERS = ["ITAR", "EAR", "No", "Not sure"];
export const DECISIONS = ["Accept", "Accept with changes", "Decline", "On hold"];
export const STATUS_TEXT = {
  awaiting: "Awaiting review",
  waiting: "Waiting on customer",
  unsigned: "Decision not signed",
  changesUnwritten: "Changes not written down",
  checksOpen: "Accepted, checks open",
  floor: "Change not passed to the floor",
  accepted: "Accepted",
  declined: "Declined",
  hold: "On hold",
};

/** The seven checks, each a column answered from CHECK_ANSWERS, in sheet order. */
export const CHECKS = [
  {
    key: "chkQuote",
    header: "Matches our quote",
    width: 12,
    about:
      "Part, revision, quantity, price and terms on the PO match what you quoted. Anything different is a question for the customer before you accept.",
  },
  {
    key: "chkDrawing",
    header: "Drawing and rev on hand",
    width: 13,
    about:
      "You have the drawing, model and specs the PO calls out, at the revision it calls out, including any specs the drawing points to.",
  },
  {
    key: "chkMaterial",
    header: "Material available",
    width: 11,
    about:
      "The material, its spec and any certs or domestic-source rules on the order can be bought in time (or are on the shelf with certs).",
  },
  {
    key: "chkCapability",
    header: "We can hold it",
    width: 11,
    about:
      "Tolerances, finishes and features are within your machines, tooling and gauges. A callout you cannot measure is a no until you can.",
  },
  {
    key: "chkOutside",
    header: "Outside processes arranged",
    width: 13,
    about:
      "Heat treat, plating, anodize, NDT and other outside processes are identified, with a source the customer accepts where their order lists approved processors. N/A when there are none.",
  },
  {
    key: "chkQuality",
    header: "Quality clauses understood",
    width: 13,
    about:
      "The PO's quality clauses and flow-downs read and understood: first article, certs of conformance, inspection reports, source inspection, record retention, counterfeit-parts and cybersecurity clauses.",
  },
  {
    key: "chkDate",
    header: "Date achievable",
    width: 11,
    about:
      "The required date works against the material lead time, outside processes and the load already on the floor.",
  },
];

/** Columns of the log, in order. */
export const COLUMNS = [
  {
    key: "ref",
    header: "Review no.",
    width: 10,
    about: "Your own number for the review (CR-0001), or leave it blank and use the PO number.",
  },
  {
    key: "received",
    header: "Date received",
    width: 12,
    about: "The day the PO (or its revision) arrived. A row counts only once this is filled in.",
  },
  { key: "customer", header: "Customer", width: 16, about: "Who sent the order." },
  { key: "po", header: "Customer PO", width: 13, about: "Their purchase order number." },
  {
    key: "poRev",
    header: "PO rev",
    width: 7,
    about:
      "The PO revision or change order number. A revised PO gets its own row and its own review.",
  },
  { key: "part", header: "Part number", width: 15, about: "As on the PO and the drawing." },
  { key: "dwgRev", header: "Drawing rev", width: 9, about: "The revision the PO calls out." },
  { key: "qty", header: "Quantity", width: 9, about: "Pieces ordered." },
  { key: "due", header: "Date required", width: 12, about: "The date on the PO." },
  ...CHECKS.map((c) => ({ ...c, list: CHECK_ANSWERS })),
  {
    key: "cui",
    header: "CUI or FCI",
    width: 11,
    list: CUI_ANSWERS,
    about:
      "Whether the drawing or the order carries Controlled Unclassified Information (a CUI marking, DFARS 252.204-7012 on the PO) or only Federal Contract Information. It decides the CMMC level you need before you accept. Not sure is a question for the customer.",
  },
  {
    key: "export",
    header: "Export controlled",
    width: 10,
    list: EXPORT_ANSWERS,
    about:
      "Whether the drawing is marked ITAR or EAR controlled. If it is, only people allowed to see it may, and it cannot go to an overseas supplier or a cloud that is not set up for it.",
  },
  {
    key: "questions",
    header: "Questions and how resolved",
    width: 32,
    about:
      'Each difference or question, what the customer said and who said it: "Rev C on PO, Rev D on drawing: buyer confirmed Rev D by email 3 Mar".',
  },
  {
    key: "decision",
    header: "Decision",
    width: 15,
    list: DECISIONS,
    about:
      "Accept, accept with changes (the customer agreed a change: write it under Questions), decline, or on hold.",
  },
  {
    key: "by",
    header: "Reviewed by",
    width: 14,
    about: "Who reviewed the order and had the authority to accept it.",
  },
  {
    key: "on",
    header: "Review date",
    width: 12,
    about: "When it was accepted, declined or put on hold.",
  },
  {
    key: "changes",
    header: "Changed from last rev",
    width: 26,
    about:
      "For a revised PO: what changed (quantity, date, drawing revision, a spec). Leave blank for a new order.",
  },
  {
    key: "floor",
    header: "Job paperwork updated",
    width: 12,
    about:
      "For a revised PO: the date the traveler, router or job was updated and the old paperwork pulled, so the floor works to the new revision.",
  },
  {
    key: "status",
    header: "Status",
    width: 24,
    worked: true,
    about: `Worked out: ${Object.values(STATUS_TEXT).join(", ")}.`,
  },
  {
    key: "days",
    header: "Days to review",
    width: 9,
    worked: true,
    about:
      "Worked out: days from received to the review date, or to today while no decision is recorded.",
  },
];

const letter = (i) => String.fromCharCode(65 + i);
if (COLUMNS.length > 26) throw new Error("contract review log: more columns than letters");
export const COL = Object.fromEntries(COLUMNS.map((c, i) => [c.key, letter(i)]));

/** A formula cell; `cached` writes an empty cached result so readers that do not calculate see "". */
function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

function rowFormulas(r) {
  const c = (k) => `${COL[k]}${r}`;
  const checks = `${COL[CHECKS[0].key]}${r}:${COL[CHECKS[CHECKS.length - 1].key]}${r}`;
  const cleared = `COUNTIF(${checks},"Yes")+COUNTIF(${checks},"N/A")=${CHECKS.length}`;
  const asked = `COUNTIF(${checks},"Asked customer")>0`;
  const known = `AND(OR(${c("cui")}="CUI",${c("cui")}="FCI only",${c("cui")}="Neither"),OR(${c("export")}="ITAR",${c("export")}="EAR",${c("export")}="No"))`;
  const accepted = `OR(${c("decision")}="Accept",${c("decision")}="Accept with changes")`;
  const signed = `AND(TRIM(${c("by")})<>"",ISNUMBER(${c("on")}))`;
  const status = `IF(NOT(ISNUMBER(${c("received")})),"",IF(${c("decision")}="Decline","${STATUS_TEXT.declined}",IF(${c("decision")}="On hold","${STATUS_TEXT.hold}",IF(NOT(${accepted}),IF(${asked},"${STATUS_TEXT.waiting}","${STATUS_TEXT.awaiting}"),IF(NOT(${signed}),"${STATUS_TEXT.unsigned}",IF(AND(${c("decision")}="Accept with changes",TRIM(${c("questions")})=""),"${STATUS_TEXT.changesUnwritten}",IF(NOT(AND(${cleared},${known})),"${STATUS_TEXT.checksOpen}",IF(AND(TRIM(${c("changes")})<>"",NOT(ISNUMBER(${c("floor")}))),"${STATUS_TEXT.floor}","${STATUS_TEXT.accepted}"))))))))`;
  const decided = `AND(TRIM(${c("decision")})<>"",ISNUMBER(${c("on")}))`;
  const days = `IF(NOT(ISNUMBER(${c("received")})),"",IF(${decided},${c("on")},TODAY())-${c("received")})`;
  return { status, days };
}

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
}

const DATE_KEYS = new Set(["received", "due", "on", "floor"]);
const WRAP_KEYS = new Set(["questions", "changes"]);

function logSheet(reviews, cached) {
  const rows = [
    row(
      1,
      COLUMNS.map((c, i) => cell(`${letter(i)}1`, c.header, S.head)),
    ),
  ];
  for (let n = 0; n < REVIEW_ROWS; n++) {
    const r = FIRST + n;
    const own = reviews[n] ?? {};
    const f = rowFormulas(r);
    rows.push(
      row(
        r,
        COLUMNS.map((col, i) => {
          const ref = `${letter(i)}${r}`;
          if (col.key === "status") return fcell(ref, f.status, S.text, cached);
          if (col.key === "days") return fcell(ref, f.days, S.int, cached);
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
  const checkSpan = `${COL[CHECKS[0].key]}${FIRST}:${COL[CHECKS[CHECKS.length - 1].key]}${LAST}`;
  const dates = [...DATE_KEYS].map((k) => span(k)).join(" ");
  const v = [
    listValidation(CHECK_ANSWERS, checkSpan, "Check"),
    listValidation(CUI_ANSWERS, span("cui"), "CUI or FCI"),
    listValidation(EXPORT_ANSWERS, span("export"), "Export controlled"),
    listValidation(DECISIONS, span("decision"), "Decision"),
    `<dataValidation type="whole" operator="greaterThanOrEqual" allowBlank="1" showErrorMessage="1" errorTitle="Quantity" error="A whole number of pieces, at least 1." sqref="${span("qty")}"><formula1>1</formula1></dataValidation>`,
    `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Date" error="Enter a date, such as 2026-03-15." sqref="${dates}"><formula1>1</formula1></dataValidation>`,
  ];
  const validation = `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`;
  const cols = COLUMNS.map(
    (c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`,
  ).join("");
  return sheetXml(
    rows,
    cols,
    `<pane xSplit="4" ySplit="1" topLeftCell="E2" activePane="bottomRight" state="frozen"/>`,
    { autoFilter: `A1:${letter(COLUMNS.length - 1)}${LAST}`, validation },
  );
}

// ---- the Summary sheet ----

const rng = (k) => `'${LOG_SHEET}'!$${COL[k]}$${FIRST}:$${COL[k]}$${LAST}`;

/** Summary lines: [label, value or formula, style]. Row numbers are fixed so tests can read them. */
export function summaryLines() {
  const count = (t) => `COUNTIF(${rng("status")},"${t}")`;
  const yearAgo = "EDATE(TODAY(),-12)";
  const recent = `${rng("received")},">="&${yearAgo}`;
  return [
    ["Contract review log: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Orders on the log", { f: `COUNT(${rng("received")})` }, S.int],
    ["Received in the last twelve months", { f: `COUNTIFS(${recent})` }, S.int],
    ["Awaiting review", { f: count(STATUS_TEXT.awaiting) }, S.int],
    ["Waiting on the customer", { f: count(STATUS_TEXT.waiting) }, S.int],
    ["Accepted with no name or date", { f: count(STATUS_TEXT.unsigned) }, S.int],
    ["Accepted with changes not written down", { f: count(STATUS_TEXT.changesUnwritten) }, S.int],
    ["Accepted with checks still open", { f: count(STATUS_TEXT.checksOpen) }, S.int],
    ["Revised POs not passed to the floor", { f: count(STATUS_TEXT.floor) }, S.int],
    ["Accepted, all checks closed", { f: count(STATUS_TEXT.accepted) }, S.int],
    ["Declined", { f: count(STATUS_TEXT.declined) }, S.int],
    ["On hold", { f: count(STATUS_TEXT.hold) }, S.int],
    ["Orders with CUI (twelve months)", { f: `COUNTIFS(${recent},${rng("cui")},"CUI")` }, S.int],
    [
      "Export-controlled orders (twelve months)",
      {
        f: `COUNTIFS(${recent},${rng("export")},"ITAR")+COUNTIFS(${recent},${rng("export")},"EAR")`,
      },
      S.int,
    ],
    [
      "Average days to review (twelve months, decided)",
      {
        f: `IFERROR(AVERAGEIFS(${rng("days")},${recent},${rng("on")},">0"),"")`,
      },
      S.int,
    ],
    [
      "What an auditor would ask about first",
      {
        f: `IF(B3=0,"The log is empty: an auditor will ask how you check an order before you accept it",IF(B7>0,"Orders accepted with no name or date: record who reviewed them and when",IF(B10>0,"Revised POs not passed to the floor: update the job paperwork and pull the old copies",IF(B9+B8>0,"Orders accepted with checks open or changes not written down: close them or note why","Nothing open on an accepted order today"))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      "ISO 9001 clauses 8.2.3 (review of the requirements for products and services) and 8.2.4 (changes to requirements for products and services) are where an auditor asks about this log. The checks here are our reading of what auditors of machine shops ask to see, not the standard's text; you need your own copy of ISO 9001. Whether an order carries CUI or export-controlled data is set by the customer's contract and markings. Not affiliated with ISO.",
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  today: "B2",
  orders: "B3",
  lastYear: "B4",
  awaiting: "B5",
  waiting: "B6",
  unsigned: "B7",
  changesUnwritten: "B8",
  checksOpen: "B9",
  floor: "B10",
  accepted: "B11",
  declined: "B12",
  hold: "B13",
  cui: "B14",
  exportControlled: "B15",
  avgDays: "B16",
  verdict: "B17",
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
  "Contract review log: how to use it",
  "One row per purchase order on the Order reviews sheet, and one more row for every revision of it. Fill it in when the PO arrives and before the job is released: shaded cells are yours; Status and Days to review are worked out as you type.",
  "The seven checks: answer each Yes, No, N/A or Asked customer. Matches our quote, drawing and rev on hand, material available, we can hold it, outside processes arranged, quality clauses understood, date achievable. A No or an open question is fine while you sort it out; accepting with one still open is what an auditor picks up on.",
  "CUI or FCI and Export controlled: read the drawing's markings and the PO's clauses. An order with CUI (a CUI banner on the drawing, DFARS 252.204-7012 on the PO) needs CMMC Level 2 before you accept it; one with only Federal Contract Information needs Level 1. ITAR or EAR drawings may only be seen by people and suppliers allowed to see them. Not sure is a question for the customer.",
  "Questions and how resolved: every difference between the PO and your quote or the drawing, what the customer said and who said it. If you accept with changes, write the agreed change here.",
  "The decision: accept, accept with changes, decline or on hold, with who reviewed it and when. The person needs the authority to commit the shop to the order.",
  "Revised POs: a new row with the PO rev, what changed, and the date the traveler or job paperwork was updated and the old copies pulled. Until that date is in, the status says the change has not reached the floor.",
  "Status: Awaiting review, Waiting on customer (a check answered Asked customer), Decision not signed (accepted with no name or date), Changes not written down (accepted with changes and nothing under Questions), Accepted, checks open (a check still No, blank or Asked customer, or CUI or export status not settled), Change not passed to the floor, Accepted, Declined, On hold.",
  `In the ${SHORT_NAME}: the ISO 9001 checklist has a row for clauses 8.2.3 and 8.2.4; attach this log there as their evidence. Orders with CUI are the ones that bring CMMC Level 2 into scope, which the workspace scores against the 110 requirements.`,
  "General information, not a certification or legal advice. Not affiliated with ISO. Free template from https://marisstella.app/cmmc/contract-review-checklist",
];

function readMeSheet() {
  const rows = READ_ME.map((t, i) =>
    row(i + 1, [cell(`A${i + 1}`, t, i === 0 ? S.title : S.wrap)]),
  );
  const at = READ_ME.length + 2;
  rows.push(row(at, [cell(`A${at}`, "Columns of the Order reviews sheet", S.bold)]));
  COLUMNS.forEach((c, i) => {
    const r = at + 1 + i;
    rows.push(row(r, [cell(`A${r}`, `${c.header}: ${c.about}`, S.wrap)]));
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
 * The workbook as bytes. `reviews` (tests): rows keyed by COLUMNS keys (dates as Excel day numbers).
 * `cached` (default true) writes an empty cached result in every formula cell; Excel and Sheets
 * recalculate on open. Tests pass false so LibreOffice calculates every cell. The template is blank.
 */
export function buildContractReviewWorkbook({ reviews = [], cached = true } = {}) {
  if (reviews.length > REVIEW_ROWS) throw new Error(`at most ${REVIEW_ROWS} reviews`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", logSheet(reviews, cached)],
    ["xl/worksheets/sheet2.xml", summarySheet()],
    ["xl/worksheets/sheet3.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/**
 * @param {{ cite: (id: string, text?: string) => string,
 *   sourcesList: (ids: string[]) => string, cta: string }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function contractReviewPage({ cite, sourcesList, cta }) {
  const faq = [
    {
      q: "Is there a free contract review checklist in Excel?",
      a: `Yes: this workbook is free and needs no sign-up. One row per purchase order or PO revision, with ${CHECKS.length} checks (${CHECKS.map((c) => c.header.toLowerCase()).join(", ")}), whether the order carries CUI and whether it is export controlled, the questions and how they were resolved, the decision with who and when, and for a revised PO the date the job paperwork was updated. Each order's status and days to review are worked out, and a Summary counts what is still open.`,
    },
    {
      q: "What is contract review in ISO 9001?",
      a: "Checking, before you commit to an order, that you understand what the customer is asking for and can deliver it: the requirements are clear, any difference from your quote is settled, and you can meet them. ISO 9001 puts it under clause 8.2.3 (review of the requirements for products and services), and changed orders under 8.2.4. That is our summary, not the standard's text; you need your own copy.",
    },
    {
      q: "Does every purchase order need a contract review?",
      a: "Every order the shop commits to needs its requirements confirmed first, and auditors usually expect a record that shows it happened, by whom and when. For a repeat order of the same part at the same revision the review can be short (quote, rev, quantity, date), but it still gets a row. A blanket order's releases can be reviewed against the blanket.",
    },
    {
      q: "What does CMMC have to do with contract review?",
      a: "Accepting an order is when a shop takes on the data that comes with it. A drawing marked CUI or a PO with DFARS 252.204-7012 means the shop must protect CUI under NIST SP 800-171 and, under DFARS 252.204-7021, hold the CMMC status the order asks for. Checking for it at review time is the cheapest moment to find out, before the drawing is on the shop's server.",
    },
    {
      q: "What about a revised PO?",
      a: "Treat it as a new review: what changed, whether you can still meet it, and then make sure the floor works to the new revision (traveler, router, drawing) and the old paperwork is pulled. Clause 8.2.4 is where an auditor asks about it; a change that reached the office but not the machine is a common finding.",
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, COUNTIF, COUNTIFS, AVERAGEIFS, EDATE, TODAY), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: CONTRACT_REVIEW_PATH,
    kind: "faq",
    title: `Free contract review checklist (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free ISO 9001 contract review log in Excel: check each PO against the quote, drawing, material, capability, CUI and export marks, then sign it.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free contract review checklist</h1>
<p class="lead">An order review log for a small machine shop, in Excel: every purchase order, and every revision of one,
checked against your quote and the drawing before you commit to it, with who accepted it and when. It is the record an ISO
9001 auditor asks for under clauses 8.2.3 and 8.2.4 (${cite("iso-9001-2015", "ISO 9001:2015")}), and the moment to spot a
drawing marked CUI or ITAR before it lands on your server. No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${CONTRACT_REVIEW_FILE}" download>Download the contract review log (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
<h2>What is in it</h2>
<ul>
  <li><strong>Order reviews:</strong> ${REVIEW_ROWS} rows. You fill in the customer, PO and PO revision, part, drawing rev,
  quantity and date required; then answer ${CHECKS.length} checks (${CHECKS.map((c) => c.header.toLowerCase()).join(", ")})
  with ${CHECK_ANSWERS.map((a) => a.toLowerCase()).join(", ")}; whether the order carries CUI or only FCI, and whether the
  drawing is export controlled; the questions and how they were resolved; and the decision (${DECISIONS.map((d) => d.toLowerCase()).join(", ")})
  with who and when. For a revised PO, what changed and the date the job paperwork was updated. Two columns are worked out:
  <em>Status</em> and <em>Days to review</em>.</li>
  <li><strong>Summary:</strong> orders received in the last twelve months, how many are awaiting review or waiting on the
  customer, accepted with no name or date, accepted with a check still open, revised POs not yet passed to the floor, the
  orders with CUI and the export-controlled ones, the average days to review, and the first thing an auditor would ask about.</li>
  <li><strong>Read me:</strong> how to fill it in, column by column.</li>
</ul>
<h2>What an auditor looks for in a contract review</h2>
<p>Our reading, not the standard's text (ISO 9001 is copyrighted, so you need your own copy):</p>
<ul>
  <li><strong>A review before the commitment</strong>: the review date on or before the job was released, not filled in
  afterwards.</li>
  <li><strong>Differences settled</strong>: a PO that differs from the quote (a revision, a quantity, a price, a date) with
  the customer's answer written down, not just "OK per phone".</li>
  <li><strong>The quality clauses read</strong>: first article, certs, inspection reports, source inspection and the
  flow-downs on the PO, because each one is work the job has to plan for.</li>
  <li><strong>Someone with authority signed it</strong>: a name and a date on every accepted order.</li>
  <li><strong>Changes reached the floor</strong>: a revised PO with the traveler and drawing updated and the old copies
  pulled.</li>
</ul>
<h2>Where CMMC comes in</h2>
<p>The order is when the data arrives. A drawing with a CUI banner, or DFARS 252.204-7012 on the PO
(${cite("dfars-7012", "DFARS 252.204-7012")}), means the shop must protect that CUI, and under
${cite("dfars-7021", "DFARS 252.204-7021")} hold the CMMC status the order asks for, before it can be awarded. An order with
only Federal Contract Information needs Level 1. A drawing marked ITAR or EAR (${cite("itar-120", "22 CFR 120")},
${cite("ear-734", "15 CFR 734")}) can only be released to people and suppliers allowed to see it. Not sure which applies? Read
<a href="/fci-vs-cui">FCI vs CUI</a>, <a href="/itar-vs-cmmc">ITAR vs CMMC</a> and
<a href="/dfars-cybersecurity-clauses">DFARS cybersecurity clauses explained</a>, and ask the buyer in writing.</p>
<h2>With the workspace</h2>
<p>${SHORT_NAME} keeps the shop's ISO 9001 checklist (clauses 4 to 10, with 8.2.3 and 8.2.4 among them) beside the CMMC
work: attach this log to those two clauses as their evidence. The workspace does not import it yet. The orders with CUI are
the ones that bring Level 2 into scope, scored there against the 110 requirements. Also free: the
<a href="/ncr-log-template">NCR log</a> for parts that come out wrong, and the
<a href="/approved-supplier-list-template">approved supplier list</a> for the outside processors your reviews name.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not a certification or legal advice. Which CMMC level and export rules apply is set by the customer's contract and markings. Not affiliated with ISO.</p>
${sourcesList(["iso-9001-2015", "dfars-7012", "dfars-7021", "itar-120", "ear-734"])}
${cta}`,
  };
}
