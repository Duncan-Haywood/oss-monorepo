// Free CMMC visitor log and physical access device register (.xlsx), built with the site (nothing
// committed): the record a small shop keeps for CMMC Level 1 requirement PE.L1-b.1.ix (FAR
// 52.204-21(b)(1)(ix): "Escort visitors and monitor visitor activity; maintain audit logs of physical
// access; and control and manage physical access devices"), which is NIST SP 800-171 3.10.3, 3.10.4
// and 3.10.5 at Level 2.
//
// Two record sheets:
// - "Visitor log": one row per visit, with a worked-out Check naming the first thing an assessor would
//   ask about (no escort named, not escorted, never signed out, badge not returned...).
// - "Access devices": every key, badge or fob, alarm code and lock combination, who holds it and a
//   worked-out Check (lost and not revoked, the holder has left, the inventory is due).
// A Summary counts what is open, and the Read me maps each of the six SP 800-171A assessment
// objectives for 3.10.3-3.10.5 (taken from apps/cmmc's official-text.json, so the wording cannot
// drift) to the sheet that shows it.
//
// The checks are our reading of what a self-assessment looks for, not a rule: neither FAR 52.204-21
// nor SP 800-171 sets the columns, how long to keep the log or how often to count keys. The yearly
// device inventory is the template's default (INVENTORY_MONTHS), stated as ours on the page.
//
// There is no app import for this file (the workspace keeps it as evidence on PE.L1-b.1.ix, hashed
// on arrival); test/visitor-log.test.mjs recalculates it in LibreOffice.
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { SHORT_NAME } from "./site.mjs";

export const VISITOR_LOG_PATH = "/cmmc-visitor-log-template";
export const VISITOR_LOG_FILE = "cmmc-visitor-log-template.xlsx";
export const LOG_SHEET = "Visitor log";
export const DEVICE_SHEET = "Access devices";
export const VISIT_ROWS = 500;
export const DEVICE_ROWS = 150;
export const FIRST = 2;
export const LAST_VISIT = FIRST + VISIT_ROWS - 1;
export const LAST_DEVICE = FIRST + DEVICE_ROWS - 1;
/** The template's default for counting keys, badges and codes: once a year (ours, not a rule). */
export const INVENTORY_MONTHS = 12;
/** The Level 1 requirement this file is evidence for, and its Level 2 counterparts. */
export const REQUIREMENT = "PE.L1-b.1.ix";
export const NIST_IDS = ["3.10.3", "3.10.4", "3.10.5"];

export const YES_NO = ["Yes", "No"];
export const DEVICE_TYPES = ["Key", "Badge or fob", "Alarm code", "Lock combination", "Other"];
export const DEVICE_STATUSES = ["Issued", "Returned", "Lost", "Revoked"];

const letter = (i) => String.fromCharCode(65 + i);

/** Visitor log columns. `check`: worked out. */
export const VISIT_COLUMNS = [
  { key: "date", header: "Date", width: 12, date: true, about: "The day of the visit." },
  {
    key: "visitor",
    header: "Visitor",
    width: 22,
    about: "The visitor's name, one row per person (a crew of three is three rows).",
  },
  {
    key: "company",
    header: "Company",
    width: 20,
    about: "Who they work for: the customer, a vendor, the alarm company, a delivery driver.",
  },
  {
    key: "purpose",
    header: "Purpose",
    width: 24,
    wrap: true,
    about: "Why they came: a source inspection, a machine repair, an interview, a tour.",
  },
  {
    key: "escort",
    header: "Escort",
    width: 18,
    about:
      "The employee who stayed with them. Escorting visitors is the first assessment objective.",
  },
  {
    key: "idChecked",
    header: "ID checked",
    width: 10,
    list: YES_NO,
    about: "Yes when someone looked at a photo ID or confirmed the visit with their company.",
  },
  {
    key: "badge",
    header: "Visitor badge no.",
    width: 12,
    about: "The visitor badge or pass handed out, if your shop uses them. Leave blank if none.",
  },
  {
    key: "timeIn",
    header: "Time in",
    width: 9,
    about: "The time they arrived, such as 08:30.",
  },
  {
    key: "timeOut",
    header: "Time out",
    width: 9,
    about: "The time they left. A blank from an earlier day is a visit nobody signed out.",
  },
  {
    key: "areas",
    header: "Areas visited",
    width: 22,
    wrap: true,
    about:
      "Where they went: the office, the shop floor, the inspection room, the server closet. Where contract information is kept matters most.",
  },
  {
    key: "escorted",
    header: "Escorted the whole visit",
    width: 12,
    list: YES_NO,
    about:
      "No when they were left alone anywhere they could see contract information or reach a computer. Say what happened in Notes.",
  },
  {
    key: "badgeBack",
    header: "Badge returned",
    width: 10,
    list: YES_NO,
    about: "Yes when the visitor badge came back. Only checked when a badge number is entered.",
  },
  {
    key: "check",
    header: "Check",
    width: 30,
    check: true,
    about: "Worked out: the first gap on the row, or Complete.",
  },
  { key: "notes", header: "Notes", width: 28, wrap: true, about: "Anything else." },
];

/** Access device columns. */
export const DEVICE_COLUMNS = [
  {
    key: "type",
    header: "Device",
    width: 16,
    list: DEVICE_TYPES,
    about: "Key, badge or fob, alarm code, lock combination, or other.",
  },
  {
    key: "id",
    header: "Number or label",
    width: 16,
    about:
      "The number stamped on the key, the badge or fob number, or a label for a code (never the code itself).",
  },
  {
    key: "opens",
    header: "What it opens",
    width: 24,
    wrap: true,
    about: "The doors, rooms, cabinets or alarm zones it gives access to.",
  },
  { key: "holder", header: "Holder", width: 18, about: "The person who has it now." },
  {
    key: "issued",
    header: "Issued on",
    width: 12,
    date: true,
    about: "The date it was handed out (or the code was given).",
  },
  {
    key: "status",
    header: "Status",
    width: 11,
    list: DEVICE_STATUSES,
    about:
      "Issued (someone has it), Returned, Lost, or Revoked (the badge switched off, the lock rekeyed or the code changed).",
  },
  {
    key: "ended",
    header: "Returned or revoked on",
    width: 12,
    date: true,
    about: "The date it came back, or the date the lock or code was changed.",
  },
  {
    key: "employed",
    header: "Holder still works here",
    width: 11,
    list: YES_NO,
    about: "No as soon as the holder leaves the company.",
  },
  {
    key: "counted",
    header: "Last inventoried",
    width: 12,
    date: true,
    about: `The last date someone checked the holder still has it. The sheet asks again after ${INVENTORY_MONTHS} months (our default; set your own in your policy).`,
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first gap on the row, or In order.",
  },
  { key: "notes", header: "Notes", width: 26, wrap: true, about: "Anything else." },
];

const colMap = (cols) => Object.fromEntries(cols.map((c, i) => [c.key, letter(i)]));
export const VCOL = colMap(VISIT_COLUMNS);
export const DCOL = colMap(DEVICE_COLUMNS);

export const VISIT_TEXT = {
  noDate: "Enter the date",
  noEscort: "Name the escort",
  notEscorted: "Not escorted: say why in Notes",
  noTimeIn: "Enter the time in",
  onSite: "On site now: sign out when they leave",
  neverOut: "Never signed out",
  outBeforeIn: "Time out is before time in",
  badgeOut: "Badge not returned",
  complete: "Complete",
};
export const DEVICE_TEXT = {
  noStatus: "Choose a status",
  noHolder: "Name the holder",
  lost: "Lost: rekey or change the code, then mark Revoked",
  left: "Holder has left: collect it or change the code",
  noEndDate: "Enter the date returned or revoked",
  noCount: "Never inventoried",
  countDue: "Inventory due",
  inOrder: "In order",
};

function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

/** A time typed as a time (a number) or as text ("08:30"), as a day fraction; "" if unreadable. */
const asTime = (ref) => `IF(ISNUMBER(${ref}),MOD(${ref},1),IFERROR(TIMEVALUE(${ref}),""))`;

const chain = (pairs, last) =>
  pairs.reduceRight((acc, [cond, text]) => `IF(${cond},"${text}",${acc})`, `"${last}"`);

export function visitFormula(r) {
  const c = (k) => `${VCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const tin = asTime(c("timeIn"));
  const tout = asTime(c("timeOut"));
  const body = chain(
    [
      [`NOT(ISNUMBER(${c("date")}))`, VISIT_TEXT.noDate],
      [blank("escort"), VISIT_TEXT.noEscort],
      [`${c("escorted")}="No"`, VISIT_TEXT.notEscorted],
      [blank("timeIn"), VISIT_TEXT.noTimeIn],
      [`AND(${blank("timeOut")},${c("date")}>=TODAY())`, VISIT_TEXT.onSite],
      [blank("timeOut"), VISIT_TEXT.neverOut],
      [`AND(ISNUMBER(${tin}),ISNUMBER(${tout}),${tout}<${tin})`, VISIT_TEXT.outBeforeIn],
      [`AND(NOT(${blank("badge")}),${c("badgeBack")}<>"Yes")`, VISIT_TEXT.badgeOut],
    ],
    VISIT_TEXT.complete,
  );
  return `IF(${blank("visitor")},"",${body})`;
}

export function deviceFormula(r) {
  const c = (k) => `${DCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const st = c("status");
  const issued = `${st}="${DEVICE_STATUSES[0]}"`;
  const body = chain(
    [
      [blank("status"), DEVICE_TEXT.noStatus],
      [`AND(${issued},${blank("holder")})`, DEVICE_TEXT.noHolder],
      [`${st}="${DEVICE_STATUSES[2]}"`, DEVICE_TEXT.lost],
      [`AND(${issued},${c("employed")}="No")`, DEVICE_TEXT.left],
      [
        `AND(OR(${st}="${DEVICE_STATUSES[1]}",${st}="${DEVICE_STATUSES[3]}"),NOT(ISNUMBER(${c("ended")})))`,
        DEVICE_TEXT.noEndDate,
      ],
      [`AND(${issued},NOT(ISNUMBER(${c("counted")})))`, DEVICE_TEXT.noCount],
      [`AND(${issued},EDATE(${c("counted")},${INVENTORY_MONTHS})<=TODAY())`, DEVICE_TEXT.countDue],
    ],
    DEVICE_TEXT.inOrder,
  );
  return `IF(AND(${blank("type")},${blank("id")}),"",${body})`;
}

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
}

function recordSheet(columns, count, rowsIn, formula, cached) {
  const last = FIRST + count - 1;
  const rows = [
    row(
      1,
      columns.map((c, i) => cell(`${letter(i)}1`, c.header, S.head)),
    ),
  ];
  for (let n = 0; n < count; n++) {
    const r = FIRST + n;
    const own = rowsIn[n] ?? {};
    rows.push(
      row(
        r,
        columns.map((col, i) => {
          const ref = `${letter(i)}${r}`;
          if (col.check) return fcell(ref, formula(r), S.wrap, cached);
          const style = col.date ? S.inputDate : col.wrap ? S.inputWrap : S.input;
          return cell(ref, own[col.key] ?? "", style);
        }),
      ),
    );
  }
  const span = (i) => `${letter(i)}${FIRST}:${letter(i)}${last}`;
  const dates = columns
    .map((c, i) => (c.date ? span(i) : null))
    .filter(Boolean)
    .join(" ");
  const v = [
    ...columns.flatMap((c, i) => (c.list ? [listValidation(c.list, span(i), c.header)] : [])),
    `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Date" error="Enter a date, such as 2026-03-15." sqref="${dates}"><formula1>1</formula1></dataValidation>`,
  ];
  const cols = columns
    .map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`)
    .join("");
  return sheetXml(
    rows,
    cols,
    `<pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/>`,
    {
      autoFilter: `A1:${letter(columns.length - 1)}${last}`,
      validation: `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`,
    },
  );
}

// ---- Summary ----

const vr = (k) => `'${LOG_SHEET}'!$${VCOL[k]}$${FIRST}:$${VCOL[k]}$${LAST_VISIT}`;
const dr = (k) => `'${DEVICE_SHEET}'!$${DCOL[k]}$${FIRST}:$${DCOL[k]}$${LAST_DEVICE}`;

/** Summary lines: [label, value or formula, style]. Row numbers are fixed (SUMMARY). */
export function summaryLines() {
  const v = (t) => `COUNTIF(${vr("check")},"${t}")`;
  const d = (t) => `COUNTIF(${dr("check")},"${t}")`;
  return [
    ["Visitor log and access devices: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Visits logged", { f: `COUNTIF(${vr("visitor")},"?*")` }, S.int],
    [
      "Visits in the last 90 days",
      { f: `COUNTIFS(${vr("date")},">="&(TODAY()-90),${vr("visitor")},"?*")` },
      S.int,
    ],
    ["Complete", { f: v(VISIT_TEXT.complete) }, S.int],
    ["On site now", { f: v(VISIT_TEXT.onSite) }, S.int],
    ["Never signed out", { f: v(VISIT_TEXT.neverOut) }, S.int],
    [
      "No escort named, or not escorted",
      { f: `${v(VISIT_TEXT.noEscort)}+${v(VISIT_TEXT.notEscorted)}` },
      S.int,
    ],
    ["Visitor badges not returned", { f: v(VISIT_TEXT.badgeOut) }, S.int],
    ["Access devices on the list", { f: `COUNTIF(${dr("check")},"?*")` }, S.int],
    ["Issued now", { f: `COUNTIF(${dr("status")},"${DEVICE_STATUSES[0]}")` }, S.int],
    ["Lost and not yet revoked", { f: d(DEVICE_TEXT.lost) }, S.int],
    ["Held by someone who has left", { f: d(DEVICE_TEXT.left) }, S.int],
    [
      "Inventory due or never done",
      { f: `${d(DEVICE_TEXT.countDue)}+${d(DEVICE_TEXT.noCount)}` },
      S.int,
    ],
    [
      "What an assessor would ask about first",
      {
        f: `IF(B3+B10=0,"Both sheets are empty: log every visitor and list every key, badge and code",IF(B12+B13>0,"Lost devices or devices held by people who have left: rekey or change the code",IF(B8>0,"Visits with no escort named or not escorted",IF(B7>0,"Visits nobody signed out",IF(B9>0,"Visitor badges not returned",IF(B10=0,"No access devices listed: add every key, badge and code",IF(B14>0,"Access devices due for an inventory","Nothing open today")))))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      `Evidence for CMMC Level 1 requirement ${REQUIREMENT} (FAR 52.204-21(b)(1)(ix)) and NIST SP 800-171 ${NIST_IDS.join(", ")} at Level 2. The checks are our reading of what a self-assessment looks for; FAR 52.204-21 and SP 800-171 set no columns, retention period or inventory interval. General information, not legal advice or a certification. Not affiliated with DoD or NIST.`,
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  today: "B2",
  visits: "B3",
  recent: "B4",
  complete: "B5",
  onSite: "B6",
  neverOut: "B7",
  noEscort: "B8",
  badgeOut: "B9",
  devices: "B10",
  issued: "B11",
  lost: "B12",
  left: "B13",
  countDue: "B14",
  verdict: "B15",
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

// ---- Read me ----

/** The SP 800-171A objectives for 3.10.3-3.10.5, from apps/cmmc's extracted official text. */
export function objectives() {
  return NIST_IDS.flatMap((id) => {
    const req = official.level2.find((x) => x.nistId === id);
    if (!req) throw new Error(`official-text.json has no ${id}`);
    return req.objectives.map((o) => ({ nistId: id, text: o }));
  });
}

/** Which sheet shows each objective, in objectives() order. */
export const WHERE = [
  "Visitor log: the Escort and Escorted the whole visit columns.",
  "Visitor log: Areas visited, Time in and Time out, and Notes for anything seen or reached.",
  "Visitor log: the log itself, every visit, kept (a badge reader's or alarm panel's export is the same kind of record; keep both).",
  "Access devices: every key, badge or fob, code and combination listed by number or label.",
  "Access devices: the holder, the issue date and the status of each.",
  "Access devices: returns and revocations dated, devices of people who left collected or the code changed, and a regular inventory.",
];

export const READ_ME = [
  "Visitor log and access devices: how to use it",
  `Evidence for CMMC Level 1 requirement ${REQUIREMENT}, which FAR 52.204-21(b)(1)(ix) words as: escort visitors and monitor visitor activity; maintain audit logs of physical access; and control and manage physical access devices. At Level 2 it is NIST SP 800-171 3.10.3, 3.10.4 and 3.10.5. Shaded cells are yours; the Check columns are worked out as you type.`,
  "Visitor log: one row per person per visit, anyone who is not an employee (customers, inspectors, vendors, repair technicians, drivers who come past the front door). Name the escort, say where they went and sign them out. The Check column names the first gap: no escort, not escorted, never signed out, a time out before the time in, a visitor badge not returned.",
  `Access devices: every key, badge or fob, alarm code and lock combination that opens a space where contract information or the computers that hold it are kept. Record a code by a label ("Alarm code, office"), never the code itself. The Check column flags a device with no holder, one lost and not yet revoked, one held by someone who has left, and an inventory older than ${INVENTORY_MONTHS} months (our default, not a rule).`,
  "How long to keep the log and how often to count keys are yours to set in your physical protection policy: FAR 52.204-21 and SP 800-171 name neither. Keep the log for at least as long as your policy says and no shorter than your affirmation period.",
  `Moving to ${SHORT_NAME}: attach this file as evidence on ${REQUIREMENT} (the free Level 1 plan includes evidence storage). Every file is hashed with SHA-256 as it arrives.`,
  "General information, not legal advice or a certification. Not affiliated with DoD or NIST. Free template from https://marisstella.app/cmmc/cmmc-visitor-log-template",
];

function readMeSheet() {
  const rows = READ_ME.map((t, i) =>
    row(i + 1, [cell(`A${i + 1}`, t, i === 0 ? S.title : S.wrap)]),
  );
  let at = READ_ME.length + 2;
  rows.push(
    row(at, [
      cell(
        `A${at}`,
        "What an assessment checks (NIST SP 800-171A objectives) and where this file shows it",
        S.bold,
      ),
    ]),
  );
  objectives().forEach((o, i) => {
    at += 1;
    rows.push(row(at, [cell(`A${at}`, `${o.nistId}: ${o.text} ${WHERE[i]}`, S.wrap)]));
  });
  for (const [name, columns] of [
    [LOG_SHEET, VISIT_COLUMNS],
    [DEVICE_SHEET, DEVICE_COLUMNS],
  ]) {
    at += 2;
    rows.push(row(at, [cell(`A${at}`, `Columns of the ${name} sheet`, S.bold)]));
    for (const c of columns) {
      at += 1;
      rows.push(row(at, [cell(`A${at}`, `${c.header}: ${c.about}`, S.wrap)]));
    }
  }
  return sheetXml(rows, `<col min="1" max="1" width="140" customWidth="1"/>`, "", {});
}

export const SHEETS = [LOG_SHEET, DEVICE_SHEET, "Summary", "Read me"];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${xml(`'${LOG_SHEET}'!$A$1:$${letter(VISIT_COLUMNS.length - 1)}$${LAST_VISIT}`)}</definedName><definedName name="_xlnm._FilterDatabase" localSheetId="1" hidden="1">${xml(`'${DEVICE_SHEET}'!$A$1:$${letter(DEVICE_COLUMNS.length - 1)}$${LAST_DEVICE}`)}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `visits` and `devices` (tests): rows keyed by column keys (dates as Excel day
 * numbers). `cached` (default true) writes an empty cached result in every formula cell; tests pass
 * false so LibreOffice calculates every cell. The published template is blank.
 */
export function buildVisitorLogWorkbook({ visits = [], devices = [], cached = true } = {}) {
  if (visits.length > VISIT_ROWS) throw new Error(`at most ${VISIT_ROWS} visits`);
  if (devices.length > DEVICE_ROWS) throw new Error(`at most ${DEVICE_ROWS} devices`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    [
      "xl/worksheets/sheet1.xml",
      recordSheet(VISIT_COLUMNS, VISIT_ROWS, visits, visitFormula, cached),
    ],
    [
      "xl/worksheets/sheet2.xml",
      recordSheet(DEVICE_COLUMNS, DEVICE_ROWS, devices, deviceFormula, cached),
    ],
    ["xl/worksheets/sheet3.xml", summarySheet()],
    ["xl/worksheets/sheet4.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/**
 * @param {{ cite: (id: string, text?: string) => string, statusBox: () => string,
 *   sourcesList: (ids: string[]) => string, cta: string }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function visitorLogPage({ cite, statusBox, sourcesList, cta }) {
  const reqPath = `/${REQUIREMENT.toLowerCase().replaceAll(".", "-")}`;
  const obj = objectives();
  const faq = [
    {
      q: "Does CMMC Level 1 require a visitor log?",
      a: `Level 1 requirement ${REQUIREMENT} (FAR 52.204-21(b)(1)(ix)) asks you to escort visitors and monitor visitor activity, maintain audit logs of physical access, and control and manage physical access devices. A visitor log is the usual way a small shop shows the first two; a badge system's export or an alarm panel's history counts as an audit log too. The rule names no form, so any record that shows who came, who escorted them and when they left will do.`,
    },
    {
      q: "Who counts as a visitor?",
      a: "Anyone who is not one of your employees and comes past the front door: customers and their source inspectors, vendors, machine repair and alarm technicians, cleaners, job applicants, family members. A delivery driver who stays at the dock may not need a row; one who walks through the shop does. Your physical protection policy decides.",
    },
    {
      q: "How long do I have to keep the visitor log?",
      a: "FAR 52.204-21 and NIST SP 800-171 set no period. Choose one in your policy and keep to it; many shops keep at least the period their latest self-assessment and affirmation cover, so the log is there if a prime or the government asks.",
    },
    {
      q: "What are physical access devices?",
      a: `Keys, badges, fobs, alarm codes and lock combinations: anything that opens a space where contract information or the computers holding it are kept. Assessment objectives for 3.10.5 ask that they are identified, controlled and managed, which in a small shop means a list of who holds what, the date it was returned or the lock changed, and nobody who has left still holding one. The sheet asks for an inventory every ${INVENTORY_MONTHS} months; that interval is our default, not a rule.`,
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, TODAY, EDATE, TIMEVALUE, COUNTIF), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: VISITOR_LOG_PATH,
    kind: "faq",
    title: `Free CMMC visitor log template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free CMMC visitor log and key/badge register in Excel for PE.L1-b.1.ix (NIST 800-171 3.10.3-3.10.5): escorts, sign-out and access devices.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free CMMC visitor log template</h1>
<p class="lead">A visitor log and a key and badge register for a small defense shop, in Excel: the record CMMC Level 1
requirement <a href="${reqPath}">${REQUIREMENT}</a> asks for (${cite("far-52-204-21", "FAR 52.204-21(b)(1)(ix)")}:
escort visitors and monitor visitor activity, maintain audit logs of physical access, and control and manage physical
access devices), the same as NIST SP 800-171 <a href="/pe-l2-3-10-3">3.10.3</a>, <a href="/pe-l2-3-10-4">3.10.4</a> and
<a href="/pe-l2-3-10-5">3.10.5</a> at Level 2. No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${VISITOR_LOG_FILE}" download>Download the visitor log (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
${statusBox()}
<h2>What is in it</h2>
<ul>
  <li><strong>Visitor log:</strong> ${VISIT_ROWS} rows, one per person per visit: date, visitor, company, purpose, escort,
  ID checked, visitor badge number, time in and out, areas visited, whether they were escorted the whole visit, and whether
  the badge came back. A <em>Check</em> column names the first gap (no escort named, not escorted, never signed out, a badge
  not returned) or says Complete.</li>
  <li><strong>Access devices:</strong> ${DEVICE_ROWS} rows for every key, badge or fob, alarm code and lock combination: its
  number or label (never the code itself), what it opens, who holds it, when it was issued, returned or revoked, whether the
  holder still works for you, and the last inventory. Its <em>Check</em> flags lost devices not yet revoked, devices held by
  people who have left and inventories older than ${INVENTORY_MONTHS} months.</li>
  <li><strong>Summary:</strong> visits logged, visitors on site now, visits nobody signed out or escorted, devices issued,
  lost or held by former staff, and the first thing an assessor would ask about.</li>
  <li><strong>Read me:</strong> each assessment objective and where the file shows it, then every column.</li>
</ul>
<h2>What a self-assessment checks</h2>
<p>The assessment objectives for these requirements in ${cite("nist-800-171a", "NIST SP 800-171A")} (at Level 1, read for
FCI), and where this file answers each:</p>
<table>
<thead><tr><th>Requirement</th><th>Objective</th><th>Where it shows</th></tr></thead>
<tbody>
${obj.map((o, i) => `<tr><td>${o.nistId}</td><td>${xml(o.text.charAt(0).toUpperCase() + o.text.slice(1))}</td><td>${xml(WHERE[i])}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>What a small shop usually gets wrong</h2>
<p>Our reading, not a rule:</p>
<ul>
  <li><strong>Visitors left alone.</strong> A customer's inspector at the CMM while the escort goes back to a machine, or a
  repair technician in the office after hours. Log it as not escorted and say what they could see.</li>
  <li><strong>No sign-out.</strong> A log with arrival times only cannot show how long anyone was on site.</li>
  <li><strong>Keys nobody can account for.</strong> The spare key in a drawer, the former foreman's fob, the alarm code
  unchanged for years. A device held by someone who left is a gap until the badge is switched off or the code is changed.</li>
  <li><strong>The code written down.</strong> The register names a code ("Alarm code, office"); the code itself does not go
  in the spreadsheet.</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} tracks the 15 Level 1 requirements free, with the evidence attached to each: attach this workbook to
${REQUIREMENT} and it is hashed with SHA-256 as it arrives (the <a href="/cmmc-artifact-hashing">artifact hash list</a>),
and sits beside the SSP and the pass or fail result.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not legal advice or a certification. FAR 52.204-21, 32 CFR part 170 and your contract
govern. Not affiliated with DoD or NIST.</p>
${sourcesList(["far-52-204-21", "nist-800-171a", "nist-800-171r2"])}
${cta}`,
  };
}
