// Builds the free corrective action log template (Excel): the CAPA or CAR log a shop keeps between
// audits, with the columns CMMC Workspace's "Import a corrective-action log" reads
// (apps/cmmc/src/shared/ca-import.ts), so a shop that starts in this spreadsheet moves into the
// workspace's ISO 9001 10.2 log without retyping a row.
//
// Three sheets:
//   "Corrective action log"  one row per action: the 17 columns of the workspace log's own CSV export
//                            (car.mjs CSV_HEAD) plus "Checked by" (last), which the import also reads. Two
//                            columns work themselves out: Check due (the action-done date + 90 days,
//                            car.mjs VERIFY_AFTER_DAYS, the workspace's suggestion; type over it to
//                            set your own) and Stage (car.mjs stage(): find the cause, take the
//                            action, check it worked, did not work, closed). Dropdowns for the
//                            source, the clause and Effective; dates checked as dates; an action or
//                            check overdue shaded red, due within 14 days or a date in the future
//                            amber (conditional formats, so no cell holds a value of ours).
//   "How to use"             what each column is for and the rules the import applies.
//   "Lists"                  the dropdowns' values: the workspace's source labels and the ISO 9001
//                            clause numbers and headings (iso-clauses.mjs, numbers and headings only).
//
// The blank template ships no rows. The two formula columns carry an empty cached result, so the
// file reads as an empty log in a reader that does not recalculate (the workspace's import included)
// and Excel or LibreOffice fills them in when a row is typed. buildWorkbook({ rows }) fills invented
// rows for the tests (fixtures/ca-log/filled.xlsx), with the cached results Excel would save.
//
// No library: SpreadsheetML in a zip with stored entries and fixed timestamps (quote-template.mjs's
// writer), so the same input gives the same bytes and the committed files can be checked.
//
//   node ca-log-template.mjs          rewrites corrective-action-log-template.xlsx and the fixture
//   node ca-log-template.mjs --check  exits 1 if either committed file is stale

import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { zip } from "./quote-template.mjs";
import { CSV_HEAD, SOURCES, STAGE_LABEL, VERIFY_AFTER_DAYS, stage } from "./car.mjs";
import { CLAUSES } from "./iso-clauses.mjs";

export const FILE = "corrective-action-log-template.xlsx";
export const FIXTURE = "fixtures/ca-log/filled.xlsx";
export const LOG_SHEET = "Corrective action log";
export const HEADER_ROW = 4;
export const FIRST_ROW = HEADER_ROW + 1;
export const ROWS = 200;
export const LAST_ROW = FIRST_ROW + ROWS - 1;

// The workspace export's header, then "Checked by" last, so a CSV row from the export or the
// corrective action report page lines up column for column.
export const HEADERS = [...CSV_HEAD, "Checked by"];
const COLS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
export const COL = Object.fromEntries(HEADERS.map((h, i) => [h, COLS[i]]));

// Row keys (the car.mjs field names where there is one) in column order.
export const KEYS = [
  "ref", "raisedOn", "source", "clause", "nonconformity", "containment", "rootCause", "action",
  "owner", "dueOn", "completedOn", "verifyDueOn", "verifiedOn", "effective",
  "verificationNotes", "stage", "closedOn", "verifiedBy",
];
const DATE_KEYS = new Set(["raisedOn", "dueOn", "completedOn", "verifyDueOn", "verifiedOn", "closedOn"]);
const WIDE = new Set(["nonconformity", "containment", "rootCause", "action", "verificationNotes"]);
const WIDTH = { ref: 11, source: 24, clause: 18, owner: 16, verifiedBy: 16, effective: 10, stage: 22 };
const C = Object.fromEntries(KEYS.map((k, i) => [k, COLS[i]]));

const xml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// Style ids, in cellXfs order in STYLES below.
const S = { text: 0, title: 1, head: 2, input: 3, inputDate: 4, calc: 5, calcDate: 6, note: 7, body: 8, bold: 9 };

function cell(ref, v, style = S.text) {
  if (v == null || v === "") return style ? `<c r="${ref}" s="${style}"/>` : "";
  if (typeof v === "number") return `<c r="${ref}" s="${style}"><v>${v}</v></c>`;
  if (typeof v === "object" && v.f) {
    // A formula with its cached result: a number, or text ("" for a blank row).
    if (typeof v.v === "number") return `<c r="${ref}" s="${style}"><f>${xml(v.f)}</f><v>${v.v}</v></c>`;
    return `<c r="${ref}" s="${style}" t="str"><f>${xml(v.f)}</f><v>${xml(v.v ?? "")}</v></c>`;
  }
  return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
}
const row = (r, cells, attrs = "") => `<row r="${r}"${attrs}>${cells.join("")}</row>`;

// Excel's 1900 date system: from 1900-03-01 on, serial = days since 1899-12-30.
const EPOCH = Date.UTC(1899, 11, 30);
export const serial = (iso) => Math.round((Date.parse(`${iso}T00:00:00Z`) - EPOCH) / 86_400_000);
const isoOf = (n) => new Date(EPOCH + n * 86_400_000).toISOString().slice(0, 10);

/** The Check due formula: the action-done date + 90 days, blank until there is one. */
export const verifyDueFormula = (r) => `IF(${C.completedOn}${r}="","",${C.completedOn}${r}+${VERIFY_AFTER_DAYS})`;

/** The Stage formula: car.mjs stage(), in the same order. */
export function stageFormula(r) {
  const at = (k) => `${C[k]}${r}`;
  return `IF(AND(${at("raisedOn")}="",${at("nonconformity")}=""),"",` +
    `IF(${at("closedOn")}<>"","${STAGE_LABEL.closed}",` +
    `IF(AND(${at("verifiedOn")}<>"",LEFT(LOWER(${at("effective")}),1)="n"),"${STAGE_LABEL.not_effective}",` +
    `IF(${at("rootCause")}="","${STAGE_LABEL.cause}",` +
    `IF(${at("completedOn")}="","${STAGE_LABEL.action}","${STAGE_LABEL.verify}")))))`;
}

/** What Excel would cache for a typed row (the tests' invented rows). */
function cached(data) {
  const verifyDue = data.verifyDueOn ?? (data.completedOn ? isoOf(serial(data.completedOn) + VERIFY_AFTER_DAYS) : "");
  const effective = /^n/i.test(data.effective ?? "") ? false : /^y/i.test(data.effective ?? "") ? true : null;
  const blank = !data.raisedOn && !data.nonconformity;
  const st = blank ? "" : STAGE_LABEL[stage({ ...data, effective })];
  return { verifyDue, stage: st };
}

function logSheet(rows = []) {
  const out = [
    row(1, [cell("A1", "Corrective action log (CAR / CAPA)", S.title)]),
    row(2, [cell("A2", "One row per corrective action. Shaded cells are yours; Check due and Stage work themselves out (type over Check due to set your own date). Red: overdue. Amber: due within 14 days, or a date in the future. See How to use.", S.note)]),
    row(3, [cell("A3", "Free template from https://marisstella.app/machine-shop-guides/corrective-action-log-template.html. Not legal or compliance advice; check every entry yourself.", S.note)]),
    row(HEADER_ROW, HEADERS.map((h, i) => cell(`${COLS[i]}${HEADER_ROW}`, h, S.head)), ' ht="30" customHeight="1"'),
  ];
  for (let i = 0; i < ROWS; i++) {
    const r = FIRST_ROW + i, data = rows[i] ?? {};
    const calc = cached(data);
    out.push(row(r, KEYS.map((k) => {
      const ref = `${C[k]}${r}`;
      if (k === "verifyDueOn") {
        if (data.verifyDueOn) return cell(ref, serial(data.verifyDueOn), S.inputDate); // typed over
        return cell(ref, { f: verifyDueFormula(r), v: calc.verifyDue ? serial(calc.verifyDue) : "" }, S.calcDate);
      }
      if (k === "stage") return cell(ref, { f: stageFormula(r), v: calc.stage }, S.calc);
      const v = data[k];
      if (DATE_KEYS.has(k)) return cell(ref, v ? serial(v) : "", S.inputDate);
      return cell(ref, v ?? "", S.input);
    })));
  }
  const cols = KEYS.map((k, i) => `<col min="${i + 1}" max="${i + 1}" width="${WIDE.has(k) ? 36 : DATE_KEYS.has(k) ? 12 : WIDTH[k] ?? 14}" customWidth="1"/>`).join("");
  const range = (k) => `${C[k]}${FIRST_ROW}:${C[k]}${LAST_ROW}`;
  const at = (k) => `$${C[k]}${FIRST_ROW}`;
  let priority = 0;
  const rule = (dxf, formula) => `<cfRule type="expression" dxfId="${dxf}" priority="${++priority}" stopIfTrue="1"><formula>${xml(formula)}</formula></cfRule>`;
  // Red (dxf 0) when overdue, amber (dxf 1) within 14 days, only while the action is open.
  const due = (k, done) => `<conditionalFormatting sqref="${range(k)}">` +
    rule(0, `AND(ISNUMBER(${at(k)}),${at(done)}="",${at("closedOn")}="",${at(k)}<TODAY())`) +
    rule(1, `AND(ISNUMBER(${at(k)}),${at(done)}="",${at("closedOn")}="",${at(k)}-TODAY()<=14)`) +
    `</conditionalFormatting>`;
  // A date in the future: the workspace (and an auditor) refuses one for something that has happened.
  const future = (k) => `<conditionalFormatting sqref="${range(k)}">${rule(1, `AND(ISNUMBER(${at(k)}),${at(k)}>TODAY())`)}</conditionalFormatting>`;
  const cf = due("dueOn", "completedOn") + due("verifyDueOn", "verifiedOn") +
    ["raisedOn", "completedOn", "verifiedOn", "closedOn"].map(future).join("");
  const dateCheck = (k) => `<dataValidation type="date" errorStyle="warning" operator="between" allowBlank="1" showErrorMessage="1" errorTitle="Not a date" error="Type a date, such as 2026-11-30." sqref="${range(k)}"><formula1>32874</formula1><formula2>109574</formula2></dataValidation>`;
  const list = (k, src, title, msg) => `<dataValidation type="list" errorStyle="information" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(msg)}" sqref="${range(k)}"><formula1>${xml(src)}</formula1></dataValidation>`;
  const validations = [
    ...[...DATE_KEYS].map(dateCheck),
    list("source", `Lists!$A$2:$A$${1 + Object.keys(SOURCES).length}`, "Not in the list", "Pick from the list to sort actions by where they came from, or keep your own words."),
    list("clause", `Lists!$C$2:$C$${1 + CLAUSES.length}`, "Not in the list", "Pick an ISO 9001 clause, or keep your own reference."),
    list("effective", `"Yes,No"`, "Yes or No", "Was the action effective: Yes or No."),
  ];
  const last = `${COLS[KEYS.length - 1]}${LAST_ROW}`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${last}"/><sheetViews><sheetView tabSelected="1" workbookViewId="0"><pane xSplit="1" ySplit="${HEADER_ROW}" topLeftCell="B${FIRST_ROW}" activePane="bottomRight" state="frozen"/><selection pane="topRight"/><selection pane="bottomLeft"/><selection pane="bottomRight" activeCell="A${FIRST_ROW}" sqref="A${FIRST_ROW}"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${out.join("")}</sheetData><autoFilter ref="A${HEADER_ROW}:${last}"/>${cf}<dataValidations count="${validations.length}">${validations.join("")}</dataValidations><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}

// What each column is for, one cell per line so this sheet never reads as a log itself.
export const HOW_TO = [
  ["title", "How to use this corrective action log"],
  ["", "Keep one row per corrective action (CAR or CAPA): a problem from an internal or customer audit, a complaint, returned parts, a supplier, or the shop floor. ISO 9001 clause 10.2 asks for the nonconformity, the action taken and its result to be kept as records; this sheet is a place to keep them in one list."],
  ["", "Shaded cells are for you to type in. Check due and Stage are formulas: Check due is 90 days after the action was done (a common choice, not a rule; type over it to set your own), and Stage reads how far the action has got from what is filled in."],
  ["head", "The columns"],
  ["", "Reference: your CAR or CAPA number (CA-0001, CAR-24-07). Keep the number your NCR or the customer's SCAR refers to."],
  ["", "Raised on: the date the problem was written up. Source: where it came from (pick from the list, or keep your own words). ISO 9001 clause: optional, the clause it falls under."],
  ["", "Nonconformity: what was required (drawing, spec, PO or procedure), what was found instead, and how many parts."],
  ["", "Correction (immediate): what was done at once with the affected parts (quarantined, sorted, reworked, scrapped, customer told)."],
  ["", "Root cause: why it happened, asked until you reach something the shop can change. Corrective action: the change that removes that cause, not the correction again and not only retraining."],
  ["", "Owner, Action due and Action done: who does the action, by when, and when it was done."],
  ["", "Check due, Checked on, Checked by, Effective and What was checked: the later look at the parts, lots or records made since, and whether the problem came back. Effective is Yes or No."],
  ["", "Stage: Find the cause, Take the action, Check it worked, Did not work: new action, or Closed. Closed on: the day the action was closed, after a check that found it worked."],
  ["head", "Rules that keep the log readable to an auditor"],
  ["", "Every row needs the date it was raised and the nonconformity."],
  ["", "An action is done only once its root cause is written down. A check comes after the action was done, never before it. No date is in the future."],
  ["", "Close an action only with a check that found it worked. If the check found it did not work, mark Effective No, go back to the cause and open a new action."],
  ["", "Red cells: an action or a check that is overdue. Amber: due within 14 days, or a date in the future."],
  ["head", "Moving the log into CMMC Workspace"],
  ["", "CMMC Workspace (https://cmmc.marisstella.app) reads this file as it is: on the Audits tab choose Import a corrective-action log and pick it. It shows every row and what it would do with it before anything is saved. Your CAR numbers are kept; rows without one are numbered CA-0001 on. A row whose dates break the rules above comes in at the stage before, with the reason shown. Owners are linked when the name or email matches a member of the workspace."],
  ["", "The preview works on every plan; saving the rows needs the Level 2 + Quality plan, which is not on sale yet."],
  ["head", "About this template"],
  ["", "Free, no macros, no links to other files. No ISO text is reproduced: clauses are given by number and heading only. Not legal, compliance or quality-system advice, and not affiliated with or endorsed by ISO, any registrar, the Department of Defense or any C3PAO."],
];

function howToSheet() {
  const rows = HOW_TO.map(([kind, text], i) => row(i + 1, [cell(`A${i + 1}`, text, kind === "title" ? S.title : kind === "head" ? S.bold : S.body)]));
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews><sheetView workbookViewId="0"/></sheetViews><cols><col min="1" max="1" width="120" customWidth="1"/></cols><sheetData>${rows.join("")}</sheetData><pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/></worksheet>`;
}

function listsSheet() {
  const sources = Object.values(SOURCES);
  const n = Math.max(sources.length, CLAUSES.length);
  const rows = [row(1, [cell("A1", "Where it came from", S.bold), cell("C1", "ISO 9001 clause", S.bold)])];
  for (let i = 0; i < n; i++) {
    const r = i + 2;
    rows.push(row(r, [cell(`A${r}`, sources[i] ?? ""), cell(`C${r}`, CLAUSES[i] ? `${CLAUSES[i].number} ${CLAUSES[i].title}` : "")]));
  }
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetViews><sheetView workbookViewId="0"/></sheetViews><cols><col min="1" max="1" width="40" customWidth="1"/><col min="2" max="2" width="4" customWidth="1"/><col min="3" max="3" width="70" customWidth="1"/></cols><sheetData>${rows.join("")}</sheetData><pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/></worksheet>`;
}

// Fills: 2 = shaded input, 3 = header. numFmt 166 = yyyy-mm-dd. dxf 0 = overdue (red), 1 = soon (amber).
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="166" formatCode="yyyy-mm-dd"/></numFmts><fonts count="5"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font><font><b/><sz val="10"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><i/><sz val="9"/><color rgb="FF54503F"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF6E0"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE4ECE7"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFDAD6C8"/></left><right style="thin"><color rgb="FFDAD6C8"/></right><top style="thin"><color rgb="FFDAD6C8"/></top><bottom style="thin"><color rgb="FFDAD6C8"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="10"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="center" horizontal="center"/></xf><xf numFmtId="0" fontId="0" fillId="2" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="166" fontId="0" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf><xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf><xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="2"><dxf><font><color rgb="FF8B1A1A"/></font><fill><patternFill patternType="solid"><bgColor rgb="FFF8D7D3"/></patternFill></fill></dxf><dxf><font><color rgb="FF6B4E00"/></font><fill><patternFill patternType="solid"><bgColor rgb="FFFCE8B2"/></patternFill></fill></dxf></dxfs></styleSheet>`;

const SHEETS = [LOG_SHEET, "How to use", "Lists"];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${LOG_SHEET}'!$A$${HEADER_ROW}:$${COLS[KEYS.length - 1]}$${LAST_ROW}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/** rows: [{ ref, raisedOn (YYYY-MM-DD), source, clause, nonconformity, ..., closedOn }] */
export function buildWorkbook(data = {}) {
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", logSheet(data.rows)],
    ["xl/worksheets/sheet2.xml", howToSheet()],
    ["xl/worksheets/sheet3.xml", listsSheet()],
  ]);
}

// Invented rows for the import test in apps/cmmc (test/unit/ca-log-template.test.ts): one at each
// stage, one with a check that failed, and one whose dates break the rules (the import holds it back).
export const EXAMPLE_ROWS = [
  { ref: "CAR-001", raisedOn: "2026-06-02", source: SOURCES.customer_return, clause: "8.7 Control of nonconforming outputs",
    nonconformity: "Bore 12.000 +0.018/-0 measured 12.030 on 18 of 200 brackets, PO 4471 rev B.",
    containment: "Quarantined the lot, 100% sorted, 18 scrapped, customer told.",
    rootCause: "Tool wear offset was typed by hand from the setup sheet; the sheet had last job's value.",
    action: "Offsets now loaded from the CAM post; setup sheet field removed.", owner: "Sam Ortiz",
    dueOn: "2026-07-01", completedOn: "2026-06-20", verifiedOn: "2026-09-20", verifiedBy: "Lee Park",
    effective: "Yes", verificationNotes: "Checked 6 lots since: 0 bores out of tolerance.", closedOn: "2026-09-21" },
  { ref: "CAR-002", raisedOn: "2026-10-05", source: SOURCES.internal_audit, clause: "7.1.5 Monitoring and measuring resources",
    nonconformity: "Two micrometers in use past their calibration due date.", containment: "Pulled both; checked last month's parts.",
    rootCause: "Calibration list kept on paper; no reminder.", action: "Calibration due dates moved to a shared calendar with reminders.",
    owner: "Lee Park", dueOn: "2026-11-15", completedOn: "2026-11-10" },
  { ref: "", raisedOn: "2026-11-20", source: "Supplier problem", nonconformity: "Anodize thickness under spec on lot 22.", owner: "Sam Ortiz", dueOn: "2026-12-20" },
  { ref: "CAR-004", raisedOn: "2026-08-01", source: SOURCES.process, nonconformity: "Deburr missed on cross holes.",
    rootCause: "No light check at deburr.", action: "Added a light check step to the router.", completedOn: "2026-08-15",
    verifiedOn: "2026-08-10", effective: "Yes", verificationNotes: "Looked at 2 lots." },
];

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const outputs = [[FILE, buildWorkbook()], [FIXTURE, buildWorkbook({ rows: EXAMPLE_ROWS })]];
  let stale = false;
  for (const [name, bytes] of outputs) {
    const path = new URL(`./${name}`, import.meta.url);
    if (process.argv.includes("--check")) {
      let same = false;
      try { same = readFileSync(path).equals(bytes); } catch {}
      if (!same) { console.error(`${name} is stale: run node ca-log-template.mjs`); stale = true; }
    } else {
      mkdirSync(new URL(".", path), { recursive: true });
      writeFileSync(path, bytes);
      console.log(`wrote ${name} (${bytes.length} bytes)`);
    }
  }
  if (stale) process.exit(1);
}
