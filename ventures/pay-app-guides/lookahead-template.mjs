// Builds the free three-week lookahead schedule template (Excel): the short-range
// plan a subcontractor's foreman or PM brings to the GC's weekly coordination
// meeting. One row per activity (area, crew, start date, workdays, the
// constraint that must clear first and whether it has), the finish date counted
// in workdays Monday to Friday skipping the company's holidays, a 15-workday bar
// grid starting on the Monday of the week typed, and a check per row (no start,
// no workdays, a start on a weekend or holiday, not ready but starting in week 1,
// finished before the window, running past week 3).
//
// Our own layout. Same approach as change-order-template.mjs: SpreadsheetML in a
// stored zip with fixed timestamps, so the same input gives the same bytes and
// lookahead-template.test.mjs can check the committed files.
//
//   node lookahead-template.mjs          rewrites the two .xlsx files next to it
//   node lookahead-template.mjs --check  exits 1 if either committed file is stale

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cell, row, zip } from "./template.mjs";
import { S as BASE, STYLES as BASE_STYLES, num, serial } from "./invoice-template.mjs";

// Three styles after invoice-template.mjs's 15: a header date (mmm d), a centred grid cell and a
// centred input; and one differential style that paints a bar cell solid.
export const S = { ...BASE, headDate: 15, grid: 16, inputCenter: 17 };
export const BAR = "■";
const STYLES = BASE_STYLES
  .replace('<numFmts count="3">', '<numFmts count="4">')
  .replace("</numFmts>", '<numFmt numFmtId="167" formatCode="mmm d"/></numFmts>')
  .replace('<cellXfs count="15">', '<cellXfs count="18">')
  .replace("</cellXfs>",
    '<xf numFmtId="167" fontId="2" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf>' +
    '<xf numFmtId="0" fontId="0" fillId="2" borderId="1" xfId="0" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center"/></xf></cellXfs>')
  .replace("</cellStyles>", '</cellStyles><dxfs count="1"><dxf><font><color rgb="FF7E1B51"/></font><fill><patternFill patternType="solid"><fgColor rgb="FF7E1B51"/><bgColor rgb="FF7E1B51"/></patternFill></fill></dxf></dxfs>');

export const FIRST = 12;            // first activity row
export const ROWS = 25;             // activity rows in the template
export const LAST = FIRST + ROWS - 1;
export const DAYS = 15;             // three weeks of Monday-to-Friday columns
export const HOL = "$C$7:$G$7";     // up to five holidays
export const MONDAY = "$C$6";
export const R = { flagged: LAST + 2, notReady: LAST + 3 };
const GRID = Array.from({ length: DAYS }, (_, i) => String.fromCharCode(75 + i)); // K..Y
export const COLS = { id: "A", activity: "B", area: "C", crew: "D", start: "E", workdays: "F", finish: "G", constraint: "H", ready: "I", check: "J", grid: GRID };
export const HEADERS = ["ID", "Activity", "Area or location", "Crew", "Start", "Workdays", "Finish", "Constraint (what must be ready first)", "Ready? Y/N", "Check"];
const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri"];

export function rowCheck(r) {
  const E = `$E${r}`, F = `$F${r}`, G = `$G${r}`;
  return `IF(AND($B${r}="",${E}=""),"",` +
    `IF(${E}="","Type a start date",` +
    `IF(OR(${F}="",N(${F})<1),"Workdays must be 1 or more",` +
    `IF(OR(WEEKDAY(${E},2)>5,COUNTIF(${HOL},${E})>0),"Starts on a non-working day",` +
    `IF(AND(UPPER(TRIM($I${r}))="N",${MONDAY}<>"",${E}<=${MONDAY}+4),"Not ready, starts week 1",` +
    `IF(AND(${MONDAY}<>"",${G}<${MONDAY}),"Finished before week 1",` +
    `IF(AND(${MONDAY}<>"",${G}>${MONDAY}+18),"Runs past week 3","")))))))`;
}

function lookaheadSheet({ lines = [], settings = {} }) {
  const s = settings, rows = [];
  rows.push(row(1, [cell("A1", "Three-week lookahead schedule", S.title)]));
  const field = (r, label, value, style = S.input) => rows.push(row(r, [cell(`B${r}`, label, S.bold), cell(`C${r}`, value ?? "", style)]));
  field(2, "Company (subcontractor)", s.company);
  field(3, "Project", s.project);
  field(4, "GC and superintendent", s.gc);
  field(5, "Week of (any date in week 1)", serial(s.weekOf), S.inputDate);
  field(6, "Week 1 starts (Monday)", { f: `IF(C5="","",C5-WEEKDAY(C5,2)+1)` }, S.date);
  const hol = s.holidays || [];
  rows.push(row(7, [cell("B7", "Holidays, up to 5 (not worked)", S.bold), ..."CDEFG".split("").map((c, i) => cell(`${c}7`, serial(hol[i]), S.inputDate))]));
  rows.push(row(8, [cell("A8", "Shaded cells are yours to fill in. Finish counts workdays Monday to Friday from the start day, skipping the holidays in row 7; Ready is Y or N.", S.note)]));
  rows.push(row(9, [0, 1, 2].map((w) => cell(`${GRID[w * 5]}9`, `Week ${w + 1}`, S.bold))));
  rows.push(row(10, GRID.map((c, i) => cell(`${c}10`, DAY_NAMES[i % 5], S.head))));
  rows.push(row(11, [
    ...HEADERS.map((h, i) => cell(`${"ABCDEFGHIJ"[i]}11`, h, S.head)),
    ...GRID.map((c, i) => cell(`${c}11`, { f: `IF(${MONDAY}="","",${MONDAY}+${7 * Math.floor(i / 5) + (i % 5)})` }, S.headDate)),
  ]));
  for (let i = 0; i < ROWS; i++) {
    const r = FIRST + i, l = lines[i] || {};
    rows.push(row(r, [
      cell(`A${r}`, l.id ?? "", S.input),
      cell(`B${r}`, l.activity ?? "", S.input),
      cell(`C${r}`, l.area ?? "", S.input),
      cell(`D${r}`, l.crew ?? "", S.input),
      cell(`E${r}`, serial(l.start), S.inputDate),
      cell(`F${r}`, num(l.workdays), S.inputCenter),
      cell(`G${r}`, { f: `IF(OR(E${r}="",F${r}="",N(F${r})<1),"",WORKDAY(E${r},F${r}-1,${HOL}))` }, S.date),
      cell(`H${r}`, l.constraint ?? "", S.input),
      cell(`I${r}`, l.ready ?? "", S.inputCenter),
      cell(`J${r}`, { f: rowCheck(r) }, S.flag),
      ...GRID.map((c) => cell(`${c}${r}`, { f: `IF(OR(${c}$11="",$G${r}=""),"",IF(AND(${c}$11>=$E${r},${c}$11<=$G${r},COUNTIF(${HOL},${c}$11)=0),"${BAR}",""))` }, S.grid)),
    ]));
  }
  rows.push(row(R.flagged, [cell(`B${R.flagged}`, "Activities with a check", S.bold), cell(`C${R.flagged}`, { f: `COUNTIF(J${FIRST}:J${LAST},"?*")` }, S.grid)]));
  rows.push(row(R.notReady, [cell(`B${R.notReady}`, "Not ready (N in Ready)", S.bold), cell(`C${R.notReady}`, { f: `SUMPRODUCT(--(UPPER(TRIM(I${FIRST}:I${LAST}))="N"))` }, S.grid)]));
  const end = R.notReady + 2;
  [
    "Bring this to the weekly coordination meeting: every N in Ready is a constraint to raise with the GC before the work can start.",
    "The GC's master schedule and your subcontract decide the dates you owe; this sheet plans your own crews inside them.",
    "Free template from https://marisstella.app/pay-app-guides/three-week-lookahead-template.html (not legal advice).",
  ].forEach((t, i) => rows.push(row(end + i, [cell(`A${end + i}`, t, S.note)])));
  const widths = [5, 34, 18, 11, 11, 9, 11, 32, 8, 24, ...GRID.map(() => 5.5)];
  const cols = widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("");
  const cf = `<conditionalFormatting sqref="K${FIRST}:Y${LAST}"><cfRule type="cellIs" dxfId="0" priority="1" operator="equal"><formula>"${BAR}"</formula></cfRule></conditionalFormatting>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane ySplit="11" topLeftCell="A12" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${rows.join("")}</sheetData>${cf}<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="1"/></worksheet>`;
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets><sheet name="Lookahead" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

export function buildLookahead(data = {}) {
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", lookaheadSheet(data)],
  ]);
}

// The page's worked example: a drywall subcontractor's lookahead for the three weeks from Monday
// 4 January 2027, with Martin Luther King Jr. Day (Monday 18 January 2027) as the one holiday.
//   1 Layout and top track    Mon 1/4  + 3 workdays -> Wed 1/6
//   2 Frame walls, level 2    Wed 1/6  + 8          -> Fri 1/15
//   3 Shaft wall, stair 2     Tue 1/5  + 2          -> Wed 1/6, liner not on site: "Not ready, starts week 1"
//   4 Hang board, level 1     Mon 1/11 + 6          -> Tue 1/19 (skips the holiday), waiting on inspection (week 2: no flag)
//   5 Ceiling grid, corridor  Mon 1/18 + 3          -> Wed 1/20, typed on the holiday: "Starts on a non-working day"
//   6 Tape and finish, lvl 1  Wed 1/20 + 6          -> Wed 1/27: "Runs past week 3" (the window ends Fri 1/22)
export const EXAMPLE = {
  lines: [
    { id: "1", activity: "Layout and top track", area: "Level 2", crew: "2", start: "2027-01-04", workdays: "3", constraint: "Level 2 slab poured and cleaned", ready: "Y" },
    { id: "2", activity: "Frame walls", area: "Level 2", crew: "4", start: "2027-01-06", workdays: "8", constraint: "Studs and track delivered", ready: "Y" },
    { id: "3", activity: "Shaft wall", area: "Stair 2", crew: "2", start: "2027-01-05", workdays: "2", constraint: "Shaft wall liner on site", ready: "N" },
    { id: "4", activity: "Hang board", area: "Level 1", crew: "4", start: "2027-01-11", workdays: "6", constraint: "Above-ceiling MEP inspection passed", ready: "N" },
    { id: "5", activity: "Ceiling grid", area: "Level 1 corridor", crew: "2", start: "2027-01-18", workdays: "3", constraint: "Sprinkler heads roughed in", ready: "Y" },
    { id: "6", activity: "Tape and finish", area: "Level 1", crew: "3", start: "2027-01-20", workdays: "6", constraint: "Board hung and inspected", ready: "Y" },
  ],
  settings: {
    company: "Example Drywall LLC", project: "Example medical office building", gc: "Example General Contractor, Sam Example",
    weekOf: "2027-01-04", holidays: ["2027-01-18"],
  },
};

export const OUTPUTS = {
  "three-week-lookahead-template.xlsx": () => buildLookahead({}),
  "three-week-lookahead-example.xlsx": () => buildLookahead(EXAMPLE),
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const check = process.argv.includes("--check");
  let stale = 0;
  for (const [name, build] of Object.entries(OUTPUTS)) {
    const path = new URL(`./${name}`, import.meta.url), bytes = build();
    if (check) {
      let same = false;
      try { same = readFileSync(path).equals(bytes); } catch {}
      if (!same) { stale++; console.error(`${name} is stale: run node lookahead-template.mjs`); }
    } else { writeFileSync(path, bytes); console.log(`wrote ${name} (${bytes.length} bytes)`); }
  }
  process.exit(stale ? 1 : 0);
}
