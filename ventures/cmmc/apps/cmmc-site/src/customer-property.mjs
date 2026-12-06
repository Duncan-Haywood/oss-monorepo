// Free customer property log (.xlsx), built with the site (nothing committed): the register a small
// machine shop keeps of what its customers lend it, for ISO 9001 clause 8.5.3 ("Property belonging to
// customers or external providers"): bar stock and castings sent to be machined, the customer's own
// fixtures, tooling and gauges, and the drawings, models and specs that come with a job. In a defense
// shop those drawings are often CUI, so the same row answers the CMMC question of where that paper or
// file is kept (NIST SP 800-171 3.8.1) and to whom it may go (3.1.3). apps/cmmc's ISO 9001 checklist
// already points clause 8.5.3 at MP.L2-3.8.1 and AC.L2-3.1.3 (src/shared/quality/iso9001.ts): a filled
// log uploaded as evidence on either shows on the clause too (src/worker/services/quality/index.ts).
//
// The workspace has no customer-property register of its own and no import for this file; the page
// says so and offers only what exists (evidence on the clause and the controls).
//
// The sheet works out where each item stands today ("State today"): a problem at receipt or in our
// care that the customer has not been told about, an item whose CUI status nobody knows, CUI with no
// storage location, past or near its return date, closed with no date, or in our care.
//
// ISO 9001:2015 is copyrighted: no text of it is quoted here or on the page, only the clause number
// and heading (checked by apps/cmmc against the standard's contents page, its docs/SOURCES.md). The
// checks are our reading of what an auditor asks to see. NIST SP 800-171 is a US government work and
// its requirement text is quoted word for word from apps/cmmc's official-text.json.
//
// test/customer-property.test.mjs recalculates it in LibreOffice.
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { SHORT_NAME } from "./site.mjs";

export const CUSTOMER_PROPERTY_PATH = "/customer-property-log-template";
export const CUSTOMER_PROPERTY_FILE = "customer-property-log-template.xlsx";
export const LOG_SHEET = "Customer property";
/** Blank item rows in the published template. */
export const ITEM_ROWS = 500;
export const FIRST = 2;
export const LAST = FIRST + ITEM_ROWS - 1;
/** "Due back soon" window, the same 30 days the gauge log uses for its recall list. */
export const DUE_SOON_DAYS = 30;

export const TYPES = [
  "Material or stock",
  "Castings, forgings or parts to work on",
  "Tooling or fixtures",
  "Gauges or inspection equipment",
  "Drawings or specs on paper",
  "Drawings, models or data files",
  "Packaging or containers",
  "Other",
];
export const CONDITIONS = ["Good", "Damaged", "Short or wrong count", "Not checked"];
export const CUI = ["Yes", "No", "Not sure"];
export const STATUSES = [
  "In our care",
  "Used in the customer's parts",
  "Returned to customer",
  "Scrapped or destroyed with customer approval",
  "Lost or damaged in our care",
];
/** Statuses that close an item. */
export const CLOSED = STATUSES.slice(1, 4);

/** Columns of the log, in order. */
export const COLUMNS = [
  {
    key: "id",
    header: "Item ID",
    width: 12,
    about:
      "Your own number for the item (CP-001), written on its tag, bin label or file name, so anyone can match the item to its row.",
  },
  { key: "customer", header: "Customer", width: 20, about: "Who owns it." },
  {
    key: "description",
    header: "Description",
    width: 30,
    about:
      "What it is, in the words on the packing slip or the drawing: 4140 bar 2.5 in dia x 12 ft, drill fixture DF-22, drawing 12345 rev C.",
  },
  {
    key: "type",
    header: "Type",
    width: 22,
    list: TYPES,
    about:
      "Pick from the list. Drawings count: a customer's drawing, model or spec is its property as much as its bar stock.",
  },
  {
    key: "job",
    header: "Customer PO or job",
    width: 16,
    about: "The purchase order or your job number it came in for.",
  },
  {
    key: "qty",
    header: "Quantity received",
    width: 10,
    about: "How many, as counted at receiving (not as the packing slip says).",
  },
  { key: "unit", header: "Unit", width: 8, about: "pcs, ft, lb, sheets, files." },
  {
    key: "received",
    header: "Received on",
    width: 12,
    about: "The date it arrived, or the date the file was downloaded or emailed to you.",
  },
  { key: "receivedBy", header: "Received by", width: 14, about: "Who checked it in." },
  {
    key: "condition",
    header: "Condition at receipt",
    width: 18,
    list: CONDITIONS,
    about:
      "Good, Damaged, Short or wrong count, or Not checked. Anything but Good or Not checked wants the customer told (the date goes in Customer told on).",
  },
  {
    key: "marking",
    header: "Customer's marking",
    width: 18,
    about:
      "Heat number, serial, tag or the customer's part number on it, so it can be told apart from your own stock.",
  },
  {
    key: "location",
    header: "Where it is kept",
    width: 18,
    about:
      "Rack, bin, locked cabinet, or for files the folder or system (and who can open it). For CUI this is the storage a CMMC assessor asks about.",
  },
  {
    key: "cui",
    header: "CUI?",
    width: 9,
    list: CUI,
    about:
      "Yes when the customer marked it CUI (or its contract says it is), No when you have checked it is not, Not sure until you ask. Material can carry CUI too: a part marked with a controlled drawing number usually does not, but a traveller or model sent with it may.",
  },
  {
    key: "status",
    header: "Status",
    width: 24,
    list: STATUSES,
    about:
      "In our care until it goes back, goes into the customer's parts, or is scrapped or destroyed with the customer's say-so. Lost or damaged in our care stays open until the customer is told. Blank reads as In our care.",
  },
  {
    key: "returnBy",
    header: "Return or use by",
    width: 12,
    about:
      "When the customer wants it back (tooling, gauges) or the job's due date for material. Leave blank if there is none.",
  },
  {
    key: "closedOn",
    header: "Closed on",
    width: 12,
    about:
      "The date it was returned, used up or destroyed (for destroyed CUI, the date on the destruction record).",
  },
  {
    key: "told",
    header: "Customer told on",
    width: 12,
    about:
      "The date you told the customer it arrived damaged or short, or was lost or damaged in your care. Keep the email.",
  },
  {
    key: "state",
    header: "State today",
    width: 34,
    about: `Worked out from today's date and the row: Tell the customer (a problem not yet reported), Ask the customer if it is CUI, CUI with no storage location, Past its return date, Due back within ${DUE_SOON_DAYS} days, Closed (or Closed with no date), In our care.`,
  },
  {
    key: "notes",
    header: "Notes",
    width: 30,
    about: "Anything else: what was found, who decided.",
  },
];

const letter = (i) => String.fromCharCode(65 + i);
export const COL = Object.fromEntries(COLUMNS.map((c, i) => [c.key, letter(i)]));

/** The worked-out "State today" values; the Summary sheet counts them. */
export const STATE_TEXT = {
  lostUntold: "Lost or damaged: tell the customer",
  receiptUntold: "Arrived damaged or short: tell the customer",
  closedNoDate: "Closed with no date",
  closed: "Closed",
  askCui: "Ask the customer if it is CUI",
  cuiNoLocation: "CUI with no storage location",
  overdue: "Past its return date",
  dueSoon: `Due back within ${DUE_SOON_DAYS} days`,
  inCare: "In our care",
};

/** A formula cell; `cached` writes an empty cached result so readers that do not calculate see "". */
function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

export function stateFormula(r) {
  const c = (k) => `${COL[k]}${r}`;
  const untold = `NOT(ISNUMBER(${c("told")}))`;
  const closed = `OR(${CLOSED.map((s) => `${c("status")}="${s}"`).join(",")})`;
  const badReceipt = `OR(${c("condition")}="${CONDITIONS[1]}",${c("condition")}="${CONDITIONS[2]}")`;
  return [
    `IF(TRIM(${c("id")})="",""`,
    `IF(AND(${c("status")}="${STATUSES[4]}",${untold}),"${STATE_TEXT.lostUntold}"`,
    `IF(AND(${badReceipt},${untold}),"${STATE_TEXT.receiptUntold}"`,
    `IF(${closed},IF(ISNUMBER(${c("closedOn")}),"${STATE_TEXT.closed}","${STATE_TEXT.closedNoDate}")`,
    `IF(${c("status")}="${STATUSES[4]}","${STATE_TEXT.closed}"`,
    `IF(${c("cui")}="${CUI[2]}","${STATE_TEXT.askCui}"`,
    `IF(AND(${c("cui")}="${CUI[0]}",TRIM(${c("location")})=""),"${STATE_TEXT.cuiNoLocation}"`,
    `IF(AND(ISNUMBER(${c("returnBy")}),${c("returnBy")}<TODAY()),"${STATE_TEXT.overdue}"`,
    `IF(AND(ISNUMBER(${c("returnBy")}),${c("returnBy")}-TODAY()<=${DUE_SOON_DAYS}),"${STATE_TEXT.dueSoon}"`,
    `"${STATE_TEXT.inCare}"`,
  ]
    .join(",")
    .concat(")".repeat(9));
}

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
}

const DATE_KEYS = new Set(["received", "returnBy", "closedOn", "told"]);
const WRAP_KEYS = new Set(["description", "notes", "location"]);

function logSheet(items, cached) {
  const rows = [
    row(
      1,
      COLUMNS.map((c, i) => cell(`${letter(i)}1`, c.header, S.head)),
    ),
  ];
  for (let n = 0; n < ITEM_ROWS; n++) {
    const r = FIRST + n;
    const own = items[n] ?? {};
    rows.push(
      row(
        r,
        COLUMNS.map((col, i) => {
          const ref = `${letter(i)}${r}`;
          if (col.key === "state") return fcell(ref, stateFormula(r), S.wrap, cached);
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
  const dates = [...DATE_KEYS].map(
    (k) =>
      `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="${xml(COLUMNS.find((c) => c.key === k).header)}" error="Enter a date, such as 2026-03-15." sqref="${span(k)}"><formula1>1</formula1></dataValidation>`,
  );
  const v = [
    ...COLUMNS.filter((c) => c.list).map((c) => listValidation(c.list, span(c.key), c.header)),
    `<dataValidation type="decimal" operator="greaterThanOrEqual" allowBlank="1" showErrorMessage="1" errorTitle="Quantity received" error="A number, zero or more." sqref="${span("qty")}"><formula1>0</formula1></dataValidation>`,
    ...dates,
  ];
  const validation = `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`;
  const cols = COLUMNS.map(
    (c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`,
  ).join("");
  return sheetXml(
    rows,
    cols,
    `<pane xSplit="3" ySplit="1" topLeftCell="D2" activePane="bottomRight" state="frozen"/>`,
    { autoFilter: `A1:${letter(COLUMNS.length - 1)}${LAST}`, validation },
  );
}

// ---- the Summary sheet ----

const rng = (k) => `'${LOG_SHEET}'!$${COL[k]}$${FIRST}:$${COL[k]}$${LAST}`;

/** Summary lines: [label, value or formula, style]. Row numbers are fixed so tests can read them. */
export function summaryLines() {
  const count = (t) => `COUNTIF(${rng("state")},"${t}")`;
  return [
    ["Customer property log: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Items on the log", { f: `COUNTIF(${rng("id")},"?*")` }, S.int],
    [
      "Still with us (not closed)",
      { f: `B3-${count(STATE_TEXT.closed)}-${count(STATE_TEXT.closedNoDate)}` },
      S.int,
    ],
    [
      "Of those, marked CUI",
      {
        f: `COUNTIFS(${rng("id")},"?*",${rng("cui")},"${CUI[0]}")-COUNTIFS(${rng("cui")},"${CUI[0]}",${rng("state")},"${STATE_TEXT.closed}*")`,
      },
      S.int,
    ],
    [
      "Problems the customer has not been told about",
      { f: `${count(STATE_TEXT.lostUntold)}+${count(STATE_TEXT.receiptUntold)}` },
      S.int,
    ],
    ["CUI status not known", { f: count(STATE_TEXT.askCui) }, S.int],
    ["CUI with no storage location", { f: count(STATE_TEXT.cuiNoLocation) }, S.int],
    ["Past its return date", { f: count(STATE_TEXT.overdue) }, S.int],
    [`Due back within ${DUE_SOON_DAYS} days`, { f: count(STATE_TEXT.dueSoon) }, S.int],
    ["Closed with no date", { f: count(STATE_TEXT.closedNoDate) }, S.int],
    [
      "What an auditor would ask about first",
      {
        f: `IF(B3=0,"The log is empty: add what customers have sent you, drawings included",IF(B6>0,"Lost, damaged or short items the customer has not been told about",IF(B8>0,"CUI with no storage location written down",IF(B7>0,"Items nobody has checked for CUI: ask the customer",IF(B9>0,"Customer property past its return date","Nothing open that needs the customer today")))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      "ISO 9001 clause 8.5.3 (property belonging to customers or external providers) is where an auditor asks about this log; NIST SP 800-171 3.8.1 and 3.1.3 are where a CMMC assessor asks about the CUI on it. The checks here are our reading of what auditors ask to see, not the standard's text; you need your own copy of ISO 9001. Not affiliated with ISO.",
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  today: "B2",
  items: "B3",
  open: "B4",
  cui: "B5",
  untold: "B6",
  askCui: "B7",
  cuiNoLocation: "B8",
  overdue: "B9",
  dueSoon: "B10",
  closedNoDate: "B11",
  verdict: "B12",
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
  "Customer property log: how to use it",
  "One row per thing a customer has lent you: bar stock and castings sent to be machined, their fixtures, tooling and gauges, the returnable containers, and the drawings, models and specs that came with the job. Shaded cells are yours; State today is worked out as you type.",
  "At receiving: count it, look it over, and fill in Quantity received and Condition at receipt. If it arrived damaged or short, tell the customer and write the date in Customer told on. The row says Tell the customer until you do.",
  "CUI: ask whether a drawing, model or spec is CUI when it is not marked and you are not sure, and set CUI? to Yes or No. For CUI, Where it is kept names the locked cabinet or the folder and who can open it: that is what a CMMC assessor asks for under NIST SP 800-171 3.8.1 (protect media containing CUI, paper and digital) and 3.1.3 (control the flow of CUI).",
  "Lost or damaged in your care: set Status to Lost or damaged in our care and tell the customer. ISO 9001 clause 8.5.3 is where an auditor asks whether you reported it and kept a record. The row stays flagged until Customer told on has a date.",
  "Closing a row: Returned to customer, Used in the customer's parts, or Scrapped or destroyed with customer approval, with the date in Closed on. Destroying CUI paper or files is a sanitization record too (NIST SP 800-171 3.8.3): keep it beside this log.",
  `Return or use by: when the customer wants tooling or gauges back, or the job's due date for material. Past its return date counts from the day after; Due back within ${DUE_SOON_DAYS} days is the list to look at each month. These checks are our reading of what auditors of machine shops ask to see, not the standard's text.`,
  `In the Compliance Workspace (${SHORT_NAME}): the ISO 9001 checklist has a row for clause 8.5.3 that points at MP.L2-3.8.1 and AC.L2-3.1.3. Upload the filled log as evidence on the clause, or on either requirement, and it shows on both. The workspace does not import this file row by row.`,
  "General information, not a certification or legal advice. Not affiliated with ISO. Free template from https://marisstella.app/cmmc/customer-property-log-template",
];

function readMeSheet() {
  const rows = READ_ME.map((t, i) =>
    row(i + 1, [cell(`A${i + 1}`, t, i === 0 ? S.title : S.wrap)]),
  );
  const at = READ_ME.length + 2;
  rows.push(row(at, [cell(`A${at}`, "Columns of the Customer property sheet", S.bold)]));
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
 * The workbook as bytes. `items` (tests): rows keyed by COLUMNS keys (dates as Excel day numbers).
 * `cached` (default true) writes an empty cached result in every formula cell; Excel and Sheets
 * recalculate on open. Tests pass false so LibreOffice calculates every cell. The published file is blank.
 */
export function buildCustomerPropertyWorkbook({ items = [], cached = true } = {}) {
  if (items.length > ITEM_ROWS) throw new Error(`at most ${ITEM_ROWS} items`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", logSheet(items, cached)],
    ["xl/worksheets/sheet2.xml", summarySheet()],
    ["xl/worksheets/sheet3.xml", readMeSheet()],
  ]);
}

/** Official text of a Level 2 requirement (official-text.json). */
export function requirementText(nistId) {
  const req = official.level2.find((x) => x.nistId === nistId);
  if (!req) throw new Error(`official-text.json has no ${nistId}`);
  return req.text;
}

// ---- the page ----

/**
 * @param {{ cite: (id: string, text?: string) => string, sourcesList: (ids: string[]) => string,
 *   cta: string }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function customerPropertyPage({ cite, sourcesList, cta }) {
  const t381 = requirementText("3.8.1");
  const t313 = requirementText("3.1.3");
  const faq = [
    {
      q: "Is there a free customer property log template in Excel?",
      a: `Yes: this workbook is free and needs no sign-up. A log with ${COLUMNS.length} columns (item, customer, type, PO or job, quantity and condition at receipt, the customer's marking, where it is kept, whether it is CUI, status, return date, closed date, the date the customer was told of a problem), a state worked out for each row, and a Summary of what needs the customer.`,
    },
    {
      q: "What counts as customer property under ISO 9001?",
      a: "Clause 8.5.3 covers property belonging to customers or external providers while it is in your care or being used by you. In a machine shop that is usually material and castings sent to be machined, the customer's fixtures, tooling and gauges, returnable containers, and the drawings, models and specs that come with a job, since intellectual property and data count too. That is our reading, not the standard's text; you need your own copy of ISO 9001.",
    },
    {
      q: "What do we do when customer material arrives damaged or gets scrapped by mistake?",
      a: "Tell the customer and keep a record of what happened and when you told them. Auditors ask for that record under clause 8.5.3 more than anything else on this log. In the template, set the condition or status, and the row says Tell the customer until the Customer told on date is filled in. A part your shop scrapped is also a nonconformance: see the free NCR log template.",
    },
    {
      q: "Are customer drawings CUI?",
      a: "Often, for defense work: a drawing of a part for a military program marked CUI is CUI, and where the contract carries DFARS 252.204-7012 you protect it as that clause says. Not every drawing is. When a drawing is not marked and you are not sure, ask the customer; the template keeps it flagged as Not sure until you do. See FCI vs CUI for how to tell.",
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (TODAY, IF, COUNTIF, COUNTIFS), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: CUSTOMER_PROPERTY_PATH,
    kind: "faq",
    title: `Customer property log template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free customer property log in Excel for machine shops: customer material, tooling and CUI drawings, what needs the customer told, ISO 9001 8.5.3.",
    changefreq: "monthly",
    priority: 0.7,
    faq,
    body: `<h1>Free customer property log template</h1>
<p class="lead">A log of everything your customers lend you, in Excel: the bar stock and castings they send to be machined, their
fixtures, tooling and gauges, and the drawings and models that come with each job. It is the record an ISO 9001 auditor asks for
under clause 8.5.3 (${cite("iso-9001-2015", "ISO 9001:2015")}, property belonging to customers or external providers), and in a
defense shop it is also where the CUI drawings are written down. No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${CUSTOMER_PROPERTY_FILE}" download>Download the customer property log (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
<h2>What is in it</h2>
<ul>
  <li><strong>Customer property:</strong> ${ITEM_ROWS} item rows. You fill in the item, the customer, its type (material,
  parts to work on, tooling, gauges, paper drawings, files, containers), the PO or job, the quantity and condition you found
  at receiving, the customer's marking, where it is kept, whether it is CUI, its status, the return date, the date it was
  closed and the date you told the customer about a problem. <em>State today</em> is worked out: Tell the customer, Ask the
  customer if it is CUI, CUI with no storage location, Past its return date, Due back within ${DUE_SOON_DAYS} days, Closed,
  In our care.</li>
  <li><strong>Summary:</strong> items on the log, still with you, CUI still with you, problems the customer has not been told
  about, items nobody has checked for CUI, and the first thing an auditor would ask about.</li>
  <li><strong>Read me:</strong> how to fill it in, column by column.</li>
</ul>
<h2>What an auditor looks for</h2>
<p>Our reading, not the standard's text (ISO 9001 is copyrighted, so you need your own copy):</p>
<ul>
  <li><strong>Customer property can be told from your own</strong>: tagged, binned or marked with the customer's heat number or
  part number, and on the log, so nobody cuts a customer's bar for another job.</li>
  <li><strong>It was checked at receiving</strong>: counted and looked over, with what was found written down.</li>
  <li><strong>It is protected while you have it</strong>: stored where it will not rust, get bent or get mixed up, and for
  data, kept where only the people who need it can open it.</li>
  <li><strong>When it is lost, damaged or found unsuitable, the customer was told</strong>, and there is a record of it.
  This is the one auditors ask about most, and the one shops most often cannot show.</li>
</ul>
<h2>Where it meets CMMC</h2>
<p>A customer's drawing marked CUI is customer property and CUI at once, and two NIST SP 800-171 requirements ask about it
(${cite("nist-800-171r2", "NIST SP 800-171 Rev. 2")}, word for word):</p>
<ul>
  <li><strong>3.8.1 (MP.L2-3.8.1):</strong> "${xml(t381)}" The log's <em>Where it is kept</em> column, for each CUI row,
  is the written answer: the locked drawer for the paper copy, the folder and who can open it for the file.</li>
  <li><strong>3.1.3 (AC.L2-3.1.3):</strong> "${xml(t313)}" Knowing which drawings are CUI, and whose, is where controlling
  their flow starts: they go to the people and suppliers the customer approved, by an approved route
  (see <a href="/how-to-send-cui-by-email">how to send CUI by email</a>).</li>
</ul>
<p>When a CUI drawing is destroyed at the end of a job, that is a sanitization record as well (requirement 3.8.3; see
the free <a href="/cmmc-media-sanitization-log-template">media sanitization log</a>). Not sure whether a drawing is CUI at all? Start with
<a href="/fci-vs-cui">FCI vs CUI</a>. The template keeps a row flagged until you set CUI? to Yes or No.</p>
<h2>Using it with the workspace</h2>
<p>${SHORT_NAME} keeps the shop's ISO 9001 checklist beside its CMMC work. Its row for clause 8.5.3 points at MP.L2-3.8.1 and
AC.L2-3.1.3, because one record so often answers both: upload the filled log as evidence on the clause, or on either
requirement, and it shows on both. The workspace does not import this file row by row; it keeps the file as evidence. A
customer part your shop scrapped by mistake belongs on the <a href="/ncr-log-template">NCR log</a> too, and a customer's
gauge you use to accept parts belongs on the <a href="/gauge-calibration-log-template">gauge calibration log</a>, marked
Customer's.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not a certification or legal advice. Whether a document is CUI is the customer's and the contract's call. Not affiliated with ISO.</p>
${sourcesList(["iso-9001-2015", "nist-800-171r2", "dfars-7012"])}
${cta}`,
  };
}
