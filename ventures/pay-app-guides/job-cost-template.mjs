// Builds the free job cost report template (Excel): one job, one row per cost code
// (schedule-of-values line), budget against cost to date, open purchase orders and
// subcontracts, the project manager's cost to complete, the estimate at completion,
// projected over or under budget, and the job's percent complete, earned revenue,
// over or under billing and projected gross profit.
//
// The rules are PayApps' own job costing (ventures/payapps/apps/payapps/src/shared/
// job-cost.ts, `computeJobCost`), restated as spreadsheet formulas, with one
// simplification: a cost to complete typed here is as of the report date (the app
// keeps the day it was typed and lets later costs use it up). `evaluate` below is
// the same arithmetic in JavaScript; job-cost-template.test.mjs checks it against
// computeJobCost on random jobs and against the workbook recalculated in LibreOffice.
// Same approach as wip-template.mjs: SpreadsheetML in a stored zip with fixed
// timestamps, so the same input gives the same bytes.
//
//   node job-cost-template.mjs          rewrites the two .xlsx files next to it
//   node job-cost-template.mjs --check  exits 1 if either committed file is stale

import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { cell, row, zip } from "./template.mjs";
import { S, STYLES, num, serial } from "./invoice-template.mjs";

export const FIRST = 9;             // first cost-code row
export const LINES = 30;            // cost-code rows in the template
export const LAST = FIRST + LINES - 1;
export const NOLINE = LAST + 1;     // costs and commitments on no cost code
export const TOTAL = NOLINE + 1;    // totals row
export const SUM0 = TOTAL + 2;      // first summary line

export const HEADERS = [
  "Item / cost code", "Description", "Scheduled value (with approved change orders)", "Billed to date (before retainage)",
  "Cost budget", "Cost to date", "Open commitments (POs and subcontracts not yet invoiced)", "Cost to complete (your revised estimate; blank uses the budget)",
  "Estimate at completion", "Cost still to come", "Projected over (+) / under (-) budget", "Budget left", "% of budget spent", "% billed", "Check",
];
const COLS = "ABCDEFGHIJKLMNO";

export const MISSING = "Budget or cost to complete needed: the job's totals wait for it.";
export const OVER = "Cost to date is over budget.";
export const COMMITTED = "Open commitments pass the estimate: the estimate uses cost + commitments.";
export const REVISED_OVER = "Your cost to complete puts this line over budget.";

function lineRow(r, l = {}) {
  const blank = `AND(C${r}="",D${r}="",E${r}="",F${r}="",G${r}="",H${r}="")`;
  const f = (expr) => ({ f: `IF(${blank},"",${expr})` });
  // The estimate before open commitments: the cost to complete, else the budget, else
  // (a line with no scheduled value) the cost; never less than the cost to date.
  const base = `IF(H${r}<>"",MAX(N(F${r})+H${r},N(F${r})),IF(E${r}<>"",MAX(E${r},N(F${r})),IF(N(C${r})=0,N(F${r}),"")))`;
  return row(r, [
    cell(`A${r}`, l.item ?? "", S.input),
    cell(`B${r}`, l.description ?? "", S.input),
    cell(`C${r}`, num(l.sv), S.inputMoney),
    cell(`D${r}`, num(l.billed), S.inputMoney),
    cell(`E${r}`, num(l.budget), S.inputMoney),
    cell(`F${r}`, num(l.cost), S.inputMoney),
    cell(`G${r}`, num(l.open), S.inputMoney),
    cell(`H${r}`, num(l.ctc), S.inputMoney),
    cell(`I${r}`, f(`IF(${base}="","",MAX(${base},N(F${r})+N(G${r})))`), S.money),
    cell(`J${r}`, f(`IF(I${r}="","",I${r}-N(F${r}))`), S.money),
    cell(`K${r}`, f(`IF(OR(I${r}="",E${r}=""),"",I${r}-E${r})`), S.money),
    cell(`L${r}`, f(`IF(E${r}="","",E${r}-N(F${r}))`), S.money),
    cell(`M${r}`, f(`IF(N(E${r})<=0,"",N(F${r})/E${r})`), S.pct),
    cell(`N${r}`, f(`IF(N(C${r})=0,"",N(D${r})/C${r})`), S.pct),
    cell(`O${r}`, f(`IF(I${r}="","${MISSING}",IF(AND(E${r}<>"",N(F${r})>N(E${r})),"${OVER}",IF(AND(N(G${r})>0,OR(H${r}<>"",E${r}<>""),N(F${r})+N(G${r})>IF(H${r}<>"",MAX(N(F${r})+H${r},N(F${r})),MAX(E${r},N(F${r})))),"${COMMITTED}",IF(AND(H${r}<>"",E${r}<>"",I${r}>E${r}),"${REVISED_OVER}",""))))`), S.flag),
  ]);
}

function sheet({ lines = [], noLine = {}, settings = {} }) {
  const rows = [];
  rows.push(row(1, [cell("A1", "Job cost report", S.title)]));
  rows.push(row(2, [cell("A2", "Company", S.bold), cell("B2", settings.company ?? "", S.input)]));
  rows.push(row(3, [cell("A3", "Job", S.bold), cell("B3", settings.job ?? "", S.input)]));
  rows.push(row(4, [cell("A4", "As of", S.bold), cell("B4", serial(settings.asOf), S.inputDate)]));
  rows.push(row(5, [cell("A5", "Shaded cells are yours: one row per schedule-of-values line or cost code, every figure as of the same date. Billed to date is before retainage, from your last pay application. Open commitments are what is still to be invoiced on the purchase orders and subcontracts you have issued for the line.", S.note)]));
  rows.push(row(6, [cell("A6", "Estimate at completion = the cost to date plus your cost to complete, or the budget when you have not typed one; never less than the cost to date plus open commitments. Percent complete (below) = cost to date / estimate at completion.", S.note)]));
  rows.push(row(8, HEADERS.map((h, i) => cell(`${COLS[i]}8`, h, S.head))));
  for (let i = 0; i < LINES; i++) rows.push(lineRow(FIRST + i, lines[i]));
  const n = NOLINE;
  rows.push(row(n, [
    cell(`A${n}`, "", S.bold),
    cell(`B${n}`, "Job costs on no cost code (permits, dumpsters, ...)", S.bold),
    cell(`C${n}`, ""), cell(`D${n}`, ""), cell(`E${n}`, ""),
    cell(`F${n}`, num(noLine.cost), S.inputMoney),
    cell(`G${n}`, num(noLine.open), S.inputMoney),
    cell(`H${n}`, ""),
    cell(`I${n}`, { f: `IF(AND(F${n}="",G${n}=""),"",MAX(0,N(F${n}))+N(G${n}))` }, S.money),
    cell(`J${n}`, { f: `IF(I${n}="","",I${n}-N(F${n}))` }, S.money),
    cell(`K${n}`, ""), cell(`L${n}`, ""), cell(`M${n}`, ""), cell(`N${n}`, ""),
    cell(`O${n}`, { f: `IF(N(F${n})<>0,"No budget covers these: added to the estimate as they are.","")` }, S.flag),
  ]));
  const t = TOTAL;
  const sum = (c, to = NOLINE) => cell(`${c}${t}`, { f: `SUM(${c}${FIRST}:${c}${to})` }, S.totalMoney);
  const missing = `COUNTIF(O${FIRST}:O${LAST},"Budget or cost to complete needed*")`;
  rows.push(row(t, [
    cell(`A${t}`, "Totals", S.bold), cell(`B${t}`, ""),
    sum("C", LAST), sum("D", LAST), sum("E", LAST), sum("F"), sum("G"), cell(`H${t}`, ""),
    cell(`I${t}`, { f: `IF(${missing}>0,"",SUM(I${FIRST}:I${NOLINE}))` }, S.totalMoney),
    cell(`J${t}`, { f: `IF(I${t}="","",I${t}-F${t})` }, S.totalMoney),
    cell(`K${t}`, { f: `IF(I${t}="","",SUM(K${FIRST}:K${LAST}))` }, S.totalMoney),
    sum("L", LAST),
    cell(`M${t}`, { f: `IF(N(E${t})<=0,"",SUM(F${FIRST}:F${LAST})/E${t})` }, S.totalPct),
    cell(`N${t}`, { f: `IF(N(C${t})=0,"",D${t}/C${t})` }, S.totalPct),
    cell(`O${t}`, { f: `IF(COUNTIF(O${FIRST}:O${LAST},"?*")>0,COUNTIF(O${FIRST}:O${LAST},"?*")&" line(s) to check","")` }, S.flag),
  ]));
  const at = (k) => `B${SUM0 + k}`;
  const line = (k, label, f, style = S.totalMoney) => rows.push(row(SUM0 + k, [cell(`A${SUM0 + k}`, label, S.bold), cell(`B${SUM0 + k}`, { f }, style)]));
  line(0, "Percent complete (cost to date / estimate at completion)", `IF(OR(I${t}="",N(I${t})<=0),"",MIN(1,MAX(0,F${t})/I${t}))`, S.totalPct);
  line(1, "Earned revenue (contract x percent complete)", `IF(${at(0)}="","",ROUND(C${t}*MIN(MAX(F${t},0),I${t})/I${t},2))`);
  line(2, "Billed to date (before retainage)", `D${t}`);
  line(3, "Over (+) or under (-) billed", `IF(${at(1)}="","",ROUND(D${t}-${at(1)},2))`);
  line(4, "Gross profit to date (earned - cost to date)", `IF(${at(1)}="","",ROUND(${at(1)}-F${t},2))`);
  line(5, "Projected gross profit (contract - estimate at completion)", `IF(I${t}="","",C${t}-I${t})`);
  line(6, "Projected margin, %", `IF(OR(${at(5)}="",N(C${t})=0),"",${at(5)}/C${t})`, S.totalPct);
  line(7, "Cost budget (the bid)", `E${t}`);
  line(8, "Projected over (+) / under (-) budget, lines with a budget", `K${t}`);
  line(9, "Open commitments still to be invoiced", `G${t}`);
  rows.push(row(SUM0 + 11, [cell(`A${SUM0 + 11}`, "A projected gross profit below zero is a losing job: tell your accountant now, since accounting practice generally books the whole projected loss when it becomes known. Arithmetic on your figures, not accounting, tax or bonding advice. Free template from https://marisstella.app/pay-app-guides/job-cost-report-template.html", S.note)]));
  const widths = [12, 30, 15, 15, 14, 14, 16, 18, 15, 14, 15, 14, 11, 10, 44];
  const cols = widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane xSplit="2" ySplit="8" topLeftCell="C9" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${rows.join("")}</sheetData><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets><sheet name="Job cost report" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">'Job cost report'!$8:$8</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

export function buildJobCost(data = {}) {
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", sheet(data)],
  ]);
}

/**
 * The workbook's arithmetic in whole cents. Each line: { sv, billed, budget, cost, open, ctc }
 * (budget and ctc null when blank); noLine: { cost, open }. Returns per-line estimate at
 * completion (null while it waits on a budget), cost still to come, over/under budget, and the
 * job totals (null while any line with a scheduled value has neither a budget nor a cost to
 * complete, as in the app).
 */
export function evaluate(lines, noLine = { cost: 0, open: 0 }) {
  const out = lines.map((l) => {
    let base = null;
    if (l.ctc != null) base = Math.max(l.cost + l.ctc, l.cost);
    else if (l.budget != null) base = Math.max(l.budget, l.cost);
    else if (l.sv === 0) base = l.cost;
    const eac = base === null ? null : Math.max(base, l.cost + l.open);
    return {
      eac,
      remaining: eac === null ? null : eac - l.cost,
      vsBudget: eac === null || l.budget == null ? null : eac - l.budget,
      overBudget: l.budget != null && l.cost > l.budget,
    };
  });
  const sum = (f) => lines.reduce((s, l, i) => s + f(l, i), 0);
  const contract = sum((l) => l.sv);
  const billed = sum((l) => l.billed);
  const cost = sum((l) => l.cost) + noLine.cost;
  const missing = out.some((o) => o.eac === null);
  const eac = missing ? null : out.reduce((s, o) => s + o.eac, 0) + Math.max(0, noLine.cost) + noLine.open;
  const ok = eac !== null && eac > 0;
  // round(contract * min(max(cost,0), eac) / eac), half away from zero, in cents.
  const earned = ok ? mulDivRound(contract, Math.min(Math.max(cost, 0), eac), eac) : null;
  return {
    lines: out,
    totals: {
      contract, billed, cost, eac,
      remaining: eac === null ? null : eac - cost,
      pct: ok ? Math.min(1, Math.max(0, cost) / eac) : null,
      earned,
      overUnder: earned === null ? null : billed - earned,
      grossToDate: earned === null ? null : earned - cost,
      projected: eac === null ? null : contract - eac,
      vsBudget: eac === null ? null : out.reduce((s, o) => s + (o.vsBudget ?? 0), 0),
    },
  };
}

function mulDivRound(a, b, c) {
  const n = BigInt(a) * BigInt(b), d = BigInt(c);
  const neg = n < 0n !== d < 0n;
  const an = n < 0n ? -n : n, ad = d < 0n ? -d : d;
  const q = (an * 2n + ad) / (ad * 2n);
  return parseInt((neg ? -q : q).toString(), 10); // a BigInt quotient, not typed text
}

// The page's worked example: a drywall subcontractor's clinic job at 31 October.
// Hand figures are on the page and pinned in job-cost-template.test.mjs.
export const EXAMPLE = {
  lines: [
    { item: "1", description: "Mobilization and layout", sv: "12000", billed: "12000", budget: "4000", cost: "3800", open: "", ctc: "" },
    { item: "2", description: "Metal stud framing", sv: "96000", billed: "72000", budget: "70000", cost: "52000", open: "9000", ctc: "" },
    { item: "3", description: "Hang drywall", sv: "84000", billed: "42000", budget: "60000", cost: "33000", open: "", ctc: "34000" },
    { item: "4", description: "Tape and finish (sublet)", sv: "72000", billed: "18000", budget: "50000", cost: "12000", open: "44000", ctc: "" },
    { item: "5", description: "Acoustical ceilings", sv: "40000", billed: "", budget: "28000", cost: "", open: "", ctc: "" },
    { item: "CO-1", description: "Soffit framing (change order 1)", sv: "14000", billed: "14000", budget: "9000", cost: "10500", open: "", ctc: "" },
  ],
  noLine: { cost: "1200", open: "" },
  settings: { company: "Example Drywall LLC", job: "Mesa Clinic", asOf: "2026-10-31" },
};

export const OUTPUTS = {
  "job-cost-report-template.xlsx": () => buildJobCost({}),
  "job-cost-report-example.xlsx": () => buildJobCost(EXAMPLE),
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const check = process.argv.includes("--check");
  let stale = 0;
  for (const [name, build] of Object.entries(OUTPUTS)) {
    const path = new URL(`./${name}`, import.meta.url), bytes = build();
    if (check) {
      let same = false;
      try { same = readFileSync(path).equals(bytes); } catch {}
      if (!same) { stale++; console.error(`${name} is stale: run node job-cost-template.mjs`); }
    } else { writeFileSync(path, bytes); console.log(`wrote ${name} (${bytes.length} bytes)`); }
  }
  process.exit(stale ? 1 : 0);
}
