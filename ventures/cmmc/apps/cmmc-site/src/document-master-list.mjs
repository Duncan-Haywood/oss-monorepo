// Free document master list (.xlsx), built with the site (nothing committed): the list of controlled
// documents a small machine shop keeps for ISO 9001 clause 7.5 ("Documented information"), one row per
// procedure, work instruction, form, customer drawing or specification, with the columns apps/cmmc's
// master list import reads (src/shared/documents-import.ts HEADER_HINTS), so a shop that starts its list
// in Excel moves into the workspace's document register, revisions and approvals included.
//
// The sheet works out each document's next review date the way the app's import does (the later of the
// approval and the last review, plus the interval; apps/cmmc reviewDueFrom, which clamps month ends as
// EDATE does) and what an auditor would see first (apps/cmmc documentIssues, in plain words). A row
// counts as released only with a revision and an approval date and no Draft or Obsolete status, as the
// import reads it. "Auditor's check" matches no hint and is never read.
//
// ISO 9001:2015 is copyrighted: no text of it is quoted here or on the page, only the clause number and
// heading (apps/cmmc docs/SOURCES.md, "Document control"). The checks are the app's own reading of what
// an auditor of a small shop asks to see.
//
// test/document-master-list.test.mjs recalculates it in LibreOffice;
// apps/cmmc/test/unit/document-master-list-import.test.ts imports it with the app's own reader and planner.
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { SHORT_NAME } from "./site.mjs";

export const DOC_LIST_PATH = "/document-master-list-template";
export const DOC_LIST_FILE = "document-master-list-template.xlsx";
export const LIST_SHEET = "Master list";
/** Blank rows in the published template (the app keeps up to 1,000 documents per shop). */
export const DOC_ROWS = 400;
export const FIRST = 2;
export const LAST = FIRST + DOC_ROWS - 1;
/** Days ahead a review shows as due soon (apps/cmmc DOC_REVIEW_WARNING_DAYS). */
export const WARNING_DAYS = 60;

// Lists. Each phrase is the app's own label (src/shared/document-control.ts), which its importer reads
// back to the same value; apps/cmmc/test/unit/document-master-list-import.test.ts checks each.
export const KINDS = [
  "Quality manual",
  "Procedure",
  "Work instruction",
  "Form or checklist",
  "Specification",
  "Drawing",
  "Record template",
  "Other",
];
export const ORIGINS = ["Internal", "External"];
export const STATUSES = ["Released", "Draft", "Obsolete"];
/** Review intervals the register keeps (apps/cmmc DOC_REVIEW_MONTHS), or none. */
export const REVIEW_EVERY = ["12", "24", "36", "None"];

export const CHECK_TEXT = {
  obsolete: "Obsolete: kept for the record, out of use",
  neverReleased: "Not released: no revision with an approval date",
  externalNotRecorded: "External: record the revision you work to",
  noApprover: "Released with no approver",
  overdue: "Review overdue",
  dueSoon: `Review due within ${WARNING_DAYS} days`,
  ok: "OK",
};

/**
 * Columns of the list, in order. `imported`: the field the app's import puts it on (null: not read).
 * Headers were chosen against the importer's hints so each lands on its own field.
 */
export const COLUMNS = [
  {
    key: "number",
    header: "Document number",
    width: 15,
    imported: "docNumber",
    about:
      "The number printed on the document (QP-7.5-01, WI-012, F-830-1), or the customer's drawing number. Each document has its own. The import needs it.",
  },
  {
    key: "title",
    header: "Title",
    width: 34,
    imported: "title",
    about: "The document's name as it appears on it. The import needs it.",
  },
  {
    key: "kind",
    header: "Type",
    width: 17,
    imported: "kind",
    list: KINDS,
    about: `Pick from the list: ${KINDS.join(", ").toLowerCase()}. Left blank, the import reads the type from the title's words ("Inspection Checklist").`,
  },
  {
    key: "origin",
    header: "Origin",
    width: 10,
    imported: "origin",
    list: ORIGINS,
    about:
      "Internal: the shop writes and approves it. External: a customer, standards body or supplier issues it (their drawings, specs, standards).",
  },
  {
    key: "issuer",
    header: "Issued by",
    width: 16,
    imported: "issuer",
    about:
      "For an external document: who issues it (the customer, ASTM, SAE). The workspace needs it for every external document.",
  },
  {
    key: "rev",
    header: "Revision",
    width: 9,
    imported: "revision",
    about:
      "The revision in force (A, B, 03). With an approval date, the document counts as released.",
  },
  {
    key: "status",
    header: "Status",
    width: 11,
    imported: "status",
    list: STATUSES,
    about:
      "Released, Draft (being written; never released) or Obsolete (withdrawn, kept for the record). Left blank, a row with a revision and an approval date is read as released.",
  },
  {
    key: "approvedBy",
    header: "Approved by",
    width: 15,
    imported: "approvedBy",
    about:
      "Who approved the revision in force. The workspace fills in its approver where this matches one of its members by name or email.",
  },
  {
    key: "approvedOn",
    header: "Date approved",
    width: 13,
    imported: "approvedOn",
    about: "When the revision in force was approved. Without it, the document comes in as a draft.",
  },
  {
    key: "effectiveOn",
    header: "Effective date",
    width: 13,
    imported: "effectiveOn",
    about: "When it took effect, if later than the approval (after training, say).",
  },
  {
    key: "owner",
    header: "Owner",
    width: 15,
    imported: "owner",
    about: "Who keeps it up to date.",
  },
  {
    key: "location",
    header: "Location",
    width: 26,
    imported: "location",
    about:
      'Where the controlled copy is kept: a shared-drive path, "binder at the inspection bench", the ERP.',
  },
  {
    key: "every",
    header: "Review every (months)",
    width: 12,
    imported: "reviewMonths",
    list: REVIEW_EVERY,
    about:
      "12, 24 or 36 months, or None for a document reviewed only when it changes. The shop sets its own; ISO 9001 does not fix one.",
  },
  {
    key: "lastReviewed",
    header: "Last reviewed",
    width: 13,
    imported: "lastReviewedOn",
    about: "When it was last reviewed and found still right, without a new revision.",
  },
  {
    key: "due",
    header: "Next review due",
    width: 13,
    imported: "reviewDue",
    about:
      "Worked out: the later of the approval and the last review, plus the interval. Blank for drafts, obsolete documents and no interval.",
  },
  {
    key: "withdrawn",
    header: "Withdrawn on",
    width: 13,
    imported: "withdrawnOn",
    about: "For an obsolete document: when it was taken out of use.",
  },
  {
    key: "notes",
    header: "Notes",
    width: 28,
    imported: "notes",
    about: "Anything else: what changed in the last revision, the training it needs.",
  },
  {
    key: "check",
    header: "Auditor's check",
    width: 34,
    imported: null,
    about: `Worked out: what an auditor would see first on this row (${Object.values(CHECK_TEXT).join("; ")}). Not imported; the workspace works it out again.`,
  },
];

const letter = (i) => String.fromCharCode(65 + i);
export const COL = Object.fromEntries(COLUMNS.map((c, i) => [c.key, letter(i)]));

/** A formula cell; `cached` writes an empty cached result so readers that do not calculate see "". */
function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

export function rowFormulas(r) {
  const c = (k) => `${COL[k]}${r}`;
  const listed = `AND(TRIM(${c("number")})<>"",TRIM(${c("title")})<>"")`;
  const obsolete = `OR(TRIM(${c("status")})="Obsolete",AND(TRIM(${c("status")})="",ISNUMBER(${c("withdrawn")}),TRIM(${c("rev")})<>""))`;
  const released = `AND(TRIM(${c("status")})<>"Draft",TRIM(${c("status")})<>"Obsolete",TRIM(${c("rev")})<>"",ISNUMBER(${c("approvedOn")}),NOT(ISNUMBER(${c("withdrawn")})))`;
  const months = `IFERROR(VALUE(${c("every")}),0)`;
  const due = `IF(AND(${listed},${released},${months}>0),EDATE(MAX(${c("approvedOn")},N(${c("lastReviewed")})),${months}),"")`;
  const external = `TRIM(${c("origin")})="External"`;
  const check = `IF(NOT(${listed}),"",IF(${obsolete},"${CHECK_TEXT.obsolete}",IF(NOT(${released}),IF(${external},"${CHECK_TEXT.externalNotRecorded}","${CHECK_TEXT.neverReleased}"),IF(AND(NOT(${external}),TRIM(${c("approvedBy")})=""),"${CHECK_TEXT.noApprover}",IF(NOT(ISNUMBER(${c("due")})),"${CHECK_TEXT.ok}",IF(${c("due")}<TODAY(),"${CHECK_TEXT.overdue}",IF(${c("due")}-TODAY()<=${WARNING_DAYS},"${CHECK_TEXT.dueSoon}","${CHECK_TEXT.ok}")))))))`;
  return { due, check };
}

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
}

const DATE_KEYS = new Set(["approvedOn", "effectiveOn", "lastReviewed", "withdrawn"]);
const WRAP_KEYS = new Set(["title", "location", "notes"]);

function listSheet(docs, cached) {
  const rows = [
    row(
      1,
      COLUMNS.map((c, i) => cell(`${letter(i)}1`, c.header, S.head)),
    ),
  ];
  for (let n = 0; n < DOC_ROWS; n++) {
    const r = FIRST + n;
    const own = docs[n] ?? {};
    const f = rowFormulas(r);
    rows.push(
      row(
        r,
        COLUMNS.map((col, i) => {
          const ref = `${letter(i)}${r}`;
          if (col.key === "due") return fcell(ref, f.due, S.date, cached);
          if (col.key === "check") return fcell(ref, f.check, S.text, cached);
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
    ...COLUMNS.filter((c) => c.list).map((c) => listValidation(c.list, span(c.key), c.header)),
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

const rng = (k) => `'${LIST_SHEET}'!$${COL[k]}$${FIRST}:$${COL[k]}$${LAST}`;

/** Summary lines: [label, value or formula, style]. Row numbers are fixed so tests can read them. */
export function summaryLines() {
  const count = (t) => `COUNTIF(${rng("check")},"${t}")`;
  const listed = `COUNTIF(${rng("check")},"?*")`;
  return [
    ["Document master list: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Documents on the list", { f: listed }, S.int],
    [
      "External documents (customer, standard, supplier)",
      { f: `COUNTIFS(${rng("origin")},"External",${rng("check")},"?*")` },
      S.int,
    ],
    ["Obsolete, kept for the record", { f: count(CHECK_TEXT.obsolete) }, S.int],
    [
      "Not released (no revision with an approval date)",
      { f: `${count(CHECK_TEXT.neverReleased)}+${count(CHECK_TEXT.externalNotRecorded)}` },
      S.int,
    ],
    ["Released with no approver", { f: count(CHECK_TEXT.noApprover) }, S.int],
    ["Reviews overdue", { f: count(CHECK_TEXT.overdue) }, S.int],
    [`Reviews due within ${WARNING_DAYS} days`, { f: count(CHECK_TEXT.dueSoon) }, S.int],
    [
      "What an auditor would ask about first",
      {
        f: `IF(B3=0,"The list is empty: an auditor asks for the master list of controlled documents first",IF(B8>0,"Reviews overdue: review them, or say why the interval is longer",IF(B7>0,"Released documents with no approver: record who approved each revision",IF(B6>0,"Documents in use with no approved revision: release them with their approval date","Nothing overdue today"))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      "ISO 9001 clause 7.5 (documented information) is where an auditor asks about this list. The checks here are our reading of what auditors of machine shops ask to see, not the standard's text; you need your own copy of ISO 9001. The review intervals are the shop's own choice. Not affiliated with ISO.",
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  today: "B2",
  documents: "B3",
  external: "B4",
  obsolete: "B5",
  notReleased: "B6",
  noApprover: "B7",
  overdue: "B8",
  dueSoon: "B9",
  verdict: "B10",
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
  "Document master list: how to use it",
  "One row per controlled document on the Master list sheet: the quality manual, each procedure, work instruction, form and checklist, and the documents you work to from outside (customer drawings and specifications, industry standards). Shaded cells are yours; Next review due and Auditor's check are worked out as you type.",
  "For each document: its number and title, the type, whether it is yours (internal) or issued by someone else (external, with who issued it), the revision in force, who approved it and when, the owner and where the controlled copy is kept.",
  "A document counts as released only with a revision and the date it was approved. One still being written is a Draft. One taken out of use is Obsolete, with the date it was withdrawn: keep the row, do not delete it, so you can show what was in force when.",
  "Reviews: set how often each document is looked at again (12, 24 or 36 months, or None for one reviewed only when it changes) and the date it last was. The sheet works out the next one and flags what is overdue or due within 60 days.",
  "A change to a released document is a new revision with its own approval date, not an edit of the approved one. Update the row with the new revision, the approver and the date.",
  "Moving to the Compliance Workspace: on its Documents page choose Import a master list and pick this file. It reads the Master list sheet, keeps your numbers and revisions, shows each row before anything is saved, and releases a document only where the row gives its revision and approval date; the rest come in as drafts, listed by line, not guessed. Names are matched to workspace members by name or email.",
  "General information, not a certification or legal advice. Not affiliated with ISO. Free template from https://marisstella.app/cmmc/document-master-list-template",
];

function readMeSheet() {
  const rows = READ_ME.map((t, i) =>
    row(i + 1, [cell(`A${i + 1}`, t, i === 0 ? S.title : S.wrap)]),
  );
  const at = READ_ME.length + 2;
  rows.push(row(at, [cell(`A${at}`, "Columns of the Master list sheet", S.bold)]));
  COLUMNS.forEach((c, i) => {
    const r = at + 1 + i;
    rows.push(
      row(r, [cell(`A${r}`, `${c.header}${c.imported ? " (imported)" : ""}: ${c.about}`, S.wrap)]),
    );
  });
  return sheetXml(rows, `<col min="1" max="1" width="140" customWidth="1"/>`, "", {});
}

export const SHEETS = [LIST_SHEET, "Summary", "Read me"];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${xml(`'${LIST_SHEET}'!$A$1:$${letter(COLUMNS.length - 1)}$${LAST}`)}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `docs` (tests): rows keyed by COLUMNS keys (dates as Excel day numbers or
 * text). `cached` (default true) writes an empty cached result in every formula cell, so a reader that
 * does not calculate (the workspace's import) sees blank rows as blank; Excel and Sheets recalculate on
 * open. Tests pass false so LibreOffice calculates every cell. The published template is blank.
 */
export function buildDocumentListWorkbook({ docs = [], cached = true } = {}) {
  if (docs.length > DOC_ROWS) throw new Error(`at most ${DOC_ROWS} documents`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", listSheet(docs, cached)],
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
export function documentListPage({ cite, sourcesList, cta, paidOn }) {
  const faq = [
    {
      q: "Is there a free ISO 9001 document master list template in Excel?",
      a: `Yes: this workbook is free and needs no sign-up. A master list with ${COLUMNS.length} columns (document number, title, type, internal or external and who issued it, the revision in force, status, who approved it and when, effective date, owner, where the controlled copy is kept, review interval, last review, next review, date withdrawn and notes), each document's next review and what an auditor would see first worked out, and a Summary of what is overdue.`,
    },
    {
      q: "What goes on a document master list?",
      a: "Every document the shop controls: the quality manual if you keep one, procedures, work instructions, forms and checklists, and the documents from outside that you work to, such as customer drawings and specifications and the industry standards they call up. For each, auditors of small shops usually ask for the number, title, the revision in use, who approved it and when, and where the current copy is. That is our reading of ISO 9001 clause 7.5 (documented information) in practice, not the standard's text; you need your own copy.",
    },
    {
      q: "Does ISO 9001 require a master list?",
      a: "Clause 7.5 (documented information) asks that the documents a quality system needs be controlled, and leaves how to the shop. A master list is the usual way, because it is the simplest way to show an auditor which revision of each document is in force and that obsolete ones are out of use. Whether yours needs one is for you and your registrar; this is our reading, not the standard's text.",
    },
    {
      q: "What do I do with an obsolete document?",
      a: "Mark it obsolete with the date it was withdrawn and keep the row (and usually a copy of the document, marked as obsolete) rather than deleting it, so you can show which revision was in force when a part was made. The sheet's check shows it as kept for the record and leaves it out of the review counts.",
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, EDATE, MAX, COUNTIF, COUNTIFS, TODAY), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: DOC_LIST_PATH,
    kind: "faq",
    title: `Free ISO 9001 document master list template · ${SHORT_NAME}`,
    description:
      "Free document master list in Excel: revision in force, approver and date, review interval and next review due per document, overdue flags, ready to import.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free ISO 9001 document master list template</h1>
<p class="lead">The list of controlled documents a small machine shop keeps, in Excel: every procedure, work instruction, form,
customer drawing and specification, with the revision in force, who approved it and when, where the controlled copy is, and when
it is next due for review. It is the first thing an ISO 9001 or AS9100 auditor asks for under clause 7.5
(${cite("iso-9001-2015", "ISO 9001:2015")}, documented information). No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${DOC_LIST_FILE}" download>Download the master list (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
<h2>What is in it</h2>
<ul>
  <li><strong>Master list:</strong> ${DOC_ROWS} rows. You fill in the document number, title, type
  (${KINDS.slice(0, 7)
    .map((k) => k.toLowerCase())
    .join(
      ", ",
    )}), whether it is internal or external and who issued it, the revision in force, the status
  (${STATUSES.join(", ").toLowerCase()}), who approved it and when, the effective date, the owner, where the controlled copy is
  kept, how often it is reviewed (12, 24 or 36 months, or only when it changes), the last review, the date withdrawn and notes.
  Two columns are worked out: <em>Next review due</em> and <em>Auditor's check</em> (${Object.values(
    CHECK_TEXT,
  )
    .map((t) => t.toLowerCase())
    .join("; ")}).</li>
  <li><strong>Summary:</strong> documents on the list, external documents, obsolete ones kept for the record, documents in
  use with no approved revision, released revisions with no approver, reviews overdue and due within ${WARNING_DAYS} days, and the
  first thing an auditor would ask about.</li>
  <li><strong>Read me:</strong> how to fill it in, column by column.</li>
</ul>
<h2>What an auditor looks for in document control</h2>
<p>Our reading, not the standard's text (ISO 9001 is copyrighted, so you need your own copy):</p>
<ul>
  <li><strong>A list of what is controlled</strong>, so anyone can see which documents exist and which revision of each is
  current.</li>
  <li><strong>One approved revision in use</strong>, with who approved it and when. A change is a new revision with its own
  approval, not an edit of the approved file.</li>
  <li><strong>Obsolete revisions out of use but kept</strong>, marked so nobody works to them by mistake.</li>
  <li><strong>Documents from outside identified</strong>: the customer's drawing at the revision on the order, the
  specification and the standard it calls up, with who issued each.</li>
  <li><strong>The current copy where the work is done</strong>: the location column answers "where would the operator find it?"</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} keeps the master list beside the shop's other ISO 9001 and CMMC records: every release in a history with who
approved it and when, a new revision started from the one in force, the approved file of each revision linked as its controlled
copy with its SHA-256, review dates on the dashboard and in your own calendar, and a CSV of the list for the auditor. It reads
this file: on the Documents page choose <strong>Import a master list</strong> and pick the workbook. It keeps your numbers and
revisions, shows every row before anything is saved, and releases a document only where the row gives its revision and approval
date; the rest come in as drafts, listed by line, so the register never shows an approval nobody can vouch for. Numbers already
in the workspace are left as they are. Keeping the master list needs the Level 2 + Quality plan${paidOn ? "" : " (not on sale yet)"};
the import's preview works on every plan. Also free: the <a href="/ncr-log-template">NCR log</a>, the
<a href="/gauge-calibration-log-template">gauge calibration log</a> and the
<a href="/approved-supplier-list-template">approved supplier list</a>.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not a certification or legal advice. Not affiliated with ISO.</p>
${sourcesList(["iso-9001-2015"])}
${cta}`,
  };
}
