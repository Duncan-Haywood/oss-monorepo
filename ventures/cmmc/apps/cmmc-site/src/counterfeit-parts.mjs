// "Counterfeit parts prevention" for small machine shops: which counterfeit-parts clauses reach a shop
// (FAR 52.246-26 for every kind of item, DFARS 252.246-7008 and -7007 for electronic parts, and the
// AS9100D 8.1.4 heading a customer's quality clause points at), what each asks and by when, and a free
// counterfeit parts register (.xlsx) built with the site (nothing committed).
//
// Every quotation is in QUOTES and is checked word for word against the regulation text saved in
// fixtures/counterfeit/ (read from the eCFR versioner API, point in time 2026-11-01, on 1 Dec 2026; tags
// stripped, one paragraph a line, whitespace collapsed; sha256 of each file pinned in
// test/counterfeit-parts.test.mjs). The plain readings, the receiving checks and every default in the
// workbook are ours, and the page says so. AS9100D is SAE's and copyrighted: only its clause number and
// heading appear (from apps/cmmc src/shared/quality/as9100d.ts, which cites IAQG for them).
//
// The register has three record sheets: Suspect items (one row per suspect or counterfeit item, the
// 60-day clock of FAR 52.246-26(b)(2) and (b)(4) worked out, and a Check), Sources (each supplier's place
// in the DFARS 252.246-7008(b) order of sources) and Screening (each read of GIDEP and other alerts,
// which 52.246-26(b)(1) asks for), plus Settings, a Summary and a Read me. The app imports the Suspect
// items sheet into its register (apps/cmmc/src/shared/suspect-import.ts; apps/cmmc/test/unit/
// counterfeit-template-import.test.ts fails if this sheet stops importing); the Sources and Screening
// sheets are kept as evidence on the AS9100D 8.1.4 row of the workspace's ISO checklist. test/counterfeit-parts.test.mjs
// recalculates it in LibreOffice.
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { SHORT_NAME } from "./site.mjs";

export const COUNTERFEIT_PATH = "/counterfeit-parts-prevention";
export const COUNTERFEIT_FILE = "counterfeit-parts-register.xlsx";
/** The date the regulation texts in fixtures/counterfeit/ were read. */
export const READ_ON = "2026-12-01";
/** FAR 52.246-26(b)(2) and (b)(4): days from becoming aware to the notice and the GIDEP report. */
export const REPORT_DAYS = 60;

/** Quotations, each found word for word in its fixture (test/counterfeit-parts.test.mjs). */
export const QUOTES = {
  farCounterfeit: {
    file: "far-52.246-26.txt",
    text: "Counterfeit item means an unlawful or unauthorized reproduction, substitution, or alteration that has been knowingly mismarked, misidentified, or otherwise misrepresented to be an authentic, unmodified item from the original manufacturer",
  },
  farSubstitution: {
    file: "far-52.246-26.txt",
    text: "Unlawful or unauthorized substitution includes used items represented as new, or the false identification of grade, serial number, lot number, date code, or performance characteristics.",
  },
  farSuspect: {
    file: "far-52.246-26.txt",
    text: "Suspect counterfeit item means an item for which credible evidence (including but not limited to, visual inspection or testing) provides reasonable doubt that the item is authentic.",
  },
  farScreen: {
    file: "far-52.246-26.txt",
    text: "as a part of the Contractor's inspection system or program for the control of quality, to avoid the use and delivery of counterfeit or suspect counterfeit items",
  },
  farNotice: {
    file: "far-52.246-26.txt",
    text: "Provide written notification to the Contracting Officer within 60 days of becoming aware or having reason to suspect",
  },
  farMaterial: {
    file: "far-52.246-26.txt",
    text: "any end item, component, subassembly, part, or material contained in supplies purchased by the Contractor for delivery to, or for, the Government is counterfeit or suspect counterfeit",
  },
  farRetain: {
    file: "far-52.246-26.txt",
    text: "Retain counterfeit or suspect counterfeit items in its possession at the time of discovery until disposition instructions have been provided by the Contracting Officer",
  },
  farGidep: {
    file: "far-52.246-26.txt",
    text: "submit a report to GIDEP at www.gidep.org within 60 days of becoming aware or having reason to suspect",
  },
  farLiability: {
    file: "far-52.246-26.txt",
    text: "shall not be subject to civil liability on the basis of such reporting, provided that the Contractor or any subcontractor made a reasonable effort to determine that the report was factual",
  },
  farFlowQuality: {
    file: "far-52.246-26.txt",
    text: "Items subject to higher-level quality standards in accordance with the clause at Federal Acquisition Regulation (FAR) 52.246-11, Higher-Level Contract Quality Requirement",
  },
  farFlowCommercial: {
    file: "far-52.246-26.txt",
    text: "The Contractor shall not insert the clause in subcontracts for— (i) Commercial products and commercial services",
  },
  farParties: {
    file: "far-52.246-26.txt",
    text: "The Contractor shall not alter the clause other than to identify the appropriate parties.",
  },
  d7008Electronic: {
    file: "dfars-252.246-7008.txt",
    text: "Electronic part means an integrated circuit, a discrete electronic component (including, but not limited to, a transistor, capacitor, resistor, or diode), or a circuit assembly",
  },
  d7008First: {
    file: "dfars-252.246-7008.txt",
    text: "First obtain electronic parts that are in production by the original manufacturer or an authorized aftermarket manufacturer or currently available in stock from—",
  },
  d7008Approved: {
    file: "dfars-252.246-7008.txt",
    text: "The Contractor assumes responsibility for the authenticity of parts provided by such contractor-approved suppliers",
  },
  d7008Notify: {
    file: "dfars-252.246-7008.txt",
    text: "Promptly notify the Contracting Officer in writing.",
  },
  d7008Flow: {
    file: "dfars-252.246-7008.txt",
    text: "in subcontracts, including subcontracts for commercial products, that are for electronic parts or assemblies containing electronic parts, unless the subcontractor is the original manufacturer",
  },
  d7007Cas: {
    file: "dfars-252.246-7007.txt",
    text: "do not apply unless the Contractor is subject to the Cost Accounting Standards",
  },
  d7007NoReturn: {
    file: "dfars-252.246-7007.txt",
    text: "shall not be returned to the seller or otherwise returned to the supply chain until such time that the parts are determined to be authentic",
  },
  d7007Flow: {
    file: "dfars-252.246-7007.txt",
    text: "to subcontractors at all levels in the supply chain that are responsible for buying or selling electronic parts or assemblies containing electronic parts, or for performing authentication testing",
  },
  d870SmallBusiness: {
    file: "dfars-246.870-3.txt",
    text: "Do not use the clause in solicitations and contracts that are set aside for small business.",
  },
  d205Unallowable: {
    file: "dfars-231.205-71.txt",
    text: "the costs of rework or corrective action that may be required to remedy the use or inclusion of such parts are unallowable",
  },
  far46317Commercial: {
    file: "far-46.317.txt",
    text: "Commercial products and commercial services using part 12 procedures",
  },
};

/** One quotation as a blockquote the test can find (`data-quote`). */
function q(id) {
  const x = QUOTES[id];
  if (!x) throw new Error(`no quote ${id}`);
  return `<q data-quote="${id}">${xml(x.text)}</q>`;
}

/**
 * The twelve areas DFARS 252.246-7007(c) lists for a detection and avoidance system, in its order,
 * each a phrase found word for word in the fixture, with our note on what a small shop's procedure says.
 */
export const SYSTEM_AREAS = [
  [
    "The training of personnel.",
    "Who buys and who inspects at receiving know what a suspect part looks like and what to do with it.",
  ],
  [
    "The inspection and testing of electronic parts, including criteria for acceptance and rejection.",
    "What receiving looks at, and what makes a part rejected rather than just questioned.",
  ],
  [
    "Processes to abolish counterfeit parts proliferation.",
    "A suspect part is tagged and held, never sent back into stock or to the seller.",
  ],
  [
    "Risk-based processes that enable tracking of electronic parts from the original manufacturer to product acceptance by the Government",
    "The paperwork that ties each lot back to its maker kept with the job.",
  ],
  [
    "Use of suppliers in accordance with the clause at 252.246-7008.",
    "The Sources sheet: who is the maker, an authorized supplier, or someone you vouch for.",
  ],
  [
    "Reporting and quarantining of counterfeit electronic parts and suspect counterfeit electronic parts.",
    "The Suspect items sheet and its 60-day dates.",
  ],
  [
    "Methodologies to identify suspect counterfeit parts and to rapidly determine if a suspect counterfeit part is, in fact, counterfeit.",
    "Who decides, and which lab or test you send a part to when you cannot tell.",
  ],
  [
    "Design, operation, and maintenance of systems to detect and avoid counterfeit electronic parts and suspect counterfeit electronic parts.",
    "The procedure itself, reviewed when something goes wrong.",
  ],
  [
    "Flowdown of counterfeit detection and avoidance requirements",
    "The clauses copied into your own purchase orders where they apply.",
  ],
  [
    "Process for keeping continually informed of current counterfeiting information and trends",
    "Someone named who reads the alerts.",
  ],
  [
    "Process for screening GIDEP reports and other credible sources of counterfeiting information",
    "The Screening sheet.",
  ],
  [
    "Control of obsolete electronic parts",
    "Buying ahead, or asking the customer, before a part is only available from brokers.",
  ],
];

// ---- the register ----

export const SUSPECT_SHEET = "Suspect items";
export const SOURCES_SHEET = "Sources";
export const SCREEN_SHEET = "Screening";
export const SETTINGS_SHEET = "Settings";
export const FIRST = 2;
export const SUSPECT_ROWS = 200;
export const SOURCE_ROWS = 200;
export const SCREEN_ROWS = 200;

/** The template's defaults (ours, not a rule): changed on the Settings sheet. */
export const DEFAULTS = { reviewMonths: 12, screenDays: 30 };
/** Settings rows: [key, label, default]; entry n is in row n+2, value in column B. */
export const SETTINGS = [
  ["reviewMonths", "Review each source every (months)", DEFAULTS.reviewMonths],
  ["screenDays", "Screen GIDEP and other alerts every (days)", DEFAULTS.screenDays],
];
const setting = (key) => `'${SETTINGS_SHEET}'!$B$${SETTINGS.findIndex(([k]) => k === key) + 2}`;

export const YES_NO = ["Yes", "No"];
export const HOW_FOUND = [
  "Receiving inspection",
  "In process",
  "Final inspection",
  "Notice from a supplier or customer",
  "GIDEP or other alert",
  "Record review",
  "Other",
];
export const AUTHENTIC = ["Pending", "Yes", "No"];
export const DISPOSITIONS = [
  "Held",
  "Returned to supplier",
  "Scrapped or destroyed",
  "Handed to the Government",
  "Used (shown authentic)",
];
/** The DFARS 252.246-7008(b) order of sources, in our words. */
export const SOURCE_TYPES = [
  "Original manufacturer",
  "Authorized supplier of the maker",
  "Buys only from those two",
  "Contractor-approved (you vouch for it)",
  "Other (broker or independent)",
];

/** Check texts, exact so the Summary counts them. */
export const SUSPECT_CHECK = {
  notHeld: "Not quarantined: tag it and keep it apart",
  returned: "Returned to the supply chain before it was shown authentic",
  noticeLate: "Notice past the 60 days",
  gidepLate: "GIDEP report past the 60 days",
  due: "Notice and GIDEP report still to send",
  waiting: "Reported: waiting on disposition instructions",
  closed: "Closed",
};
export const SOURCE_CHECK = {
  noType: "Pick a source type",
  noEvidence: "Keep the evidence of authorization",
  other:
    "Electronic parts from another source: written notice, inspection, testing and authentication",
  vouch: "You answer for authenticity: keep the standard you approved it under",
  never: "Not reviewed yet",
  due: "Review due",
  ok: "OK",
};
export const SCREEN_CHECK = { noAction: "Match with no action", ok: "OK" };

const letter = (i) => String.fromCharCode(65 + i);

export const SUSPECT_COLUMNS = [
  {
    key: "ref",
    header: "Report no.",
    width: 11,
    about: "Your own number for this suspect item (CF-001).",
  },
  {
    key: "found",
    header: "Date aware",
    width: 12,
    date: true,
    about: `The day you became aware of it or had reason to suspect it. FAR 52.246-26 counts its ${REPORT_DAYS} days from here.`,
  },
  {
    key: "item",
    header: "Item",
    width: 22,
    about: "Part number, or the material and size (6061-T6 bar, 1.5 in round).",
  },
  { key: "supplier", header: "Supplier", width: 16, about: "Who sold it to you." },
  { key: "po", header: "PO", width: 10, about: "Your purchase order." },
  {
    key: "lot",
    header: "Lot / heat / date code",
    width: 16,
    about: "As marked on the item and as printed on its certificate; note it if they differ.",
  },
  { key: "qty", header: "Quantity", width: 9, about: "Pieces, feet or pounds held." },
  {
    key: "electronic",
    header: "Electronic part?",
    width: 10,
    list: YES_NO,
    about:
      "Yes for an integrated circuit, a discrete component or a circuit assembly (the DFARS definition): the DFARS electronic-parts clauses may apply too.",
  },
  { key: "how", header: "How found", width: 20, list: HOW_FOUND, about: "Pick from the list." },
  {
    key: "why",
    header: "Why suspect",
    width: 30,
    wrap: true,
    about:
      "What raised the doubt: a heat number that does not match its mill cert, a grade mark that looks wrong, a hardness reading off the spec, re-marked packaging.",
  },
  {
    key: "held",
    header: "Quarantined where",
    width: 16,
    about:
      "Where it is tagged and kept apart. FAR 52.246-26(b)(3) asks you to keep it until you are told what to do with it.",
  },
  {
    key: "notified",
    header: "Customer or CO notified on",
    width: 13,
    date: true,
    about:
      "The date of your written notice. In a subcontract the clause names who you notify (usually your customer); on a prime contract it is the contracting officer.",
  },
  {
    key: "gidep",
    header: "GIDEP report on",
    width: 12,
    date: true,
    about: "The date you submitted the GIDEP report.",
  },
  {
    key: "noGidep",
    header: "No GIDEP report because",
    width: 22,
    wrap: true,
    about:
      "Fill this instead when no report is yours to make: the subcontract has your customer report, a criminal investigation (52.246-26(c)(2)), or the contract has the agency report (FAR 46.317(c)).",
  },
  {
    key: "instructions",
    header: "Disposition instructions from",
    width: 18,
    about: "Who told you what to do with it, and when.",
  },
  {
    key: "authentic",
    header: "Shown authentic?",
    width: 11,
    list: AUTHENTIC,
    about: "Pending until a test, the maker or your customer settles it.",
  },
  {
    key: "disposition",
    header: "Disposition",
    width: 18,
    list: DISPOSITIONS,
    about: "Pick from the list.",
  },
  { key: "closed", header: "Closed on", width: 12, date: true, about: "When it was dealt with." },
  {
    key: "reportBy",
    header: "Report by",
    width: 12,
    worked: true,
    about: `Worked out: the date aware plus ${REPORT_DAYS} days.`,
  },
  {
    key: "check",
    header: "Check",
    width: 40,
    worked: true,
    about: `Worked out, the first that applies: ${Object.values(SUSPECT_CHECK).join("; ")}.`,
  },
];
export const SOURCE_COLUMNS = [
  {
    key: "supplier",
    header: "Supplier",
    width: 22,
    about: "One row per supplier of parts or material that ends up in what you deliver.",
  },
  {
    key: "supplies",
    header: "What they supply",
    width: 22,
    about: "Bar stock, fasteners, bearings, connectors, outside processing.",
  },
  {
    key: "electronic",
    header: "Electronic parts?",
    width: 10,
    list: YES_NO,
    about: "Yes if they sell you electronic parts or assemblies containing them.",
  },
  {
    key: "type",
    header: "Source type",
    width: 26,
    list: SOURCE_TYPES,
    about:
      "Where they sit in the DFARS 252.246-7008(b) order of sources (our words): the maker, its authorized supplier, a supplier that buys only from those, one you approve and vouch for, or another (a broker or independent distributor).",
  },
  {
    key: "evidence",
    header: "Evidence of authorization",
    width: 26,
    wrap: true,
    about:
      "How you know: the maker's list of authorized distributors, a letter, the mill's name on the cert.",
  },
  {
    key: "certs",
    header: "Certificates you get",
    width: 20,
    about: "Certificate of conformance, mill test report with heat number, both, or none.",
  },
  {
    key: "reviewed",
    header: "Last reviewed",
    width: 12,
    date: true,
    about: "The last time you looked at this supplier's standing again.",
  },
  {
    key: "reviewBy",
    header: "Review by",
    width: 12,
    worked: true,
    about: "Worked out: last reviewed plus the Settings interval.",
  },
  {
    key: "check",
    header: "Check",
    width: 44,
    worked: true,
    about: `Worked out, the first that applies: ${Object.values(SOURCE_CHECK).join("; ")}.`,
  },
];
export const SCREEN_COLUMNS = [
  {
    key: "date",
    header: "Screened on",
    width: 12,
    date: true,
    about: "The day you read the alerts.",
  },
  {
    key: "read",
    header: "What was read",
    width: 30,
    wrap: true,
    about: "GIDEP alerts and problem advisories, supplier or customer notices.",
  },
  {
    key: "from",
    header: "Covering from",
    width: 12,
    date: true,
    about: "The first day of alerts this read covers.",
  },
  { key: "to", header: "Covering to", width: 12, date: true, about: "The last day." },
  {
    key: "hits",
    header: "Matches",
    width: 9,
    about:
      "How many alerts named something you buy, hold or have shipped (a whole number, 0 if none).",
  },
  {
    key: "action",
    header: "Action taken",
    width: 30,
    wrap: true,
    about: "What you did about each match: stock checked, a Suspect items row, the customer told.",
  },
  { key: "by", header: "By", width: 14, about: "Who read them." },
  {
    key: "check",
    header: "Check",
    width: 22,
    worked: true,
    about: `Worked out: ${Object.values(SCREEN_CHECK).join(" or ")}.`,
  },
];

const colOf = (cols) => Object.fromEntries(cols.map((c, i) => [c.key, letter(i)]));
export const SUSPECT_COL = colOf(SUSPECT_COLUMNS);
export const SOURCE_COL = colOf(SOURCE_COLUMNS);
export const SCREEN_COL = colOf(SCREEN_COLUMNS);

/** A formula cell; `cached` writes an empty cached result so readers that do not calculate see "". */
function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

const str = (s) => `"${s.replace(/"/g, '""')}"`;

export function suspectFormulas(r) {
  const c = (k) => `${SUSPECT_COL[k]}${r}`;
  const has = (k) => `ISNUMBER(${c(k)})`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const reportBy = `IF(${has("found")},${c("found")}+${REPORT_DAYS},"")`;
  const noticeLate = `OR(AND(NOT(${has("notified")}),TODAY()>${c("found")}+${REPORT_DAYS}),AND(${has("notified")},${c("notified")}>${c("found")}+${REPORT_DAYS}))`;
  const gidepLate = `AND(${blank("noGidep")},OR(AND(NOT(${has("gidep")}),TODAY()>${c("found")}+${REPORT_DAYS}),AND(${has("gidep")},${c("gidep")}>${c("found")}+${REPORT_DAYS})))`;
  const reported = `AND(${has("notified")},OR(${has("gidep")},NOT(${blank("noGidep")})))`;
  const check = `IF(NOT(${has("found")}),"",IF(AND(${blank("held")},${c("authentic")}<>"Yes"),${str(SUSPECT_CHECK.notHeld)},IF(AND(${c("disposition")}="Returned to supplier",${c("authentic")}<>"Yes"),${str(SUSPECT_CHECK.returned)},IF(${noticeLate},${str(SUSPECT_CHECK.noticeLate)},IF(${gidepLate},${str(SUSPECT_CHECK.gidepLate)},IF(NOT(${reported}),${str(SUSPECT_CHECK.due)},IF(NOT(${has("closed")}),${str(SUSPECT_CHECK.waiting)},${str(SUSPECT_CHECK.closed)})))))))`;
  return { reportBy, check };
}

export function sourceFormulas(r) {
  const c = (k) => `${SOURCE_COL[k]}${r}`;
  const reviewBy = `IF(ISNUMBER(${c("reviewed")}),EDATE(${c("reviewed")},${setting("reviewMonths")}),"")`;
  const listed = `OR(${SOURCE_TYPES.slice(0, 3)
    .map((t) => `${c("type")}=${str(t)}`)
    .join(",")})`;
  const check = `IF(TRIM(${c("supplier")})="","",IF(TRIM(${c("type")})="",${str(SOURCE_CHECK.noType)},IF(AND(${listed},TRIM(${c("evidence")})=""),${str(SOURCE_CHECK.noEvidence)},IF(AND(${c("electronic")}="Yes",${c("type")}=${str(SOURCE_TYPES[4])}),${str(SOURCE_CHECK.other)},IF(AND(${c("electronic")}="Yes",${c("type")}=${str(SOURCE_TYPES[3])},TRIM(${c("evidence")})=""),${str(SOURCE_CHECK.vouch)},IF(NOT(ISNUMBER(${c("reviewed")})),${str(SOURCE_CHECK.never)},IF(TODAY()>${c("reviewBy")},${str(SOURCE_CHECK.due)},${str(SOURCE_CHECK.ok)})))))))`;
  return { reviewBy, check };
}

export function screenFormulas(r) {
  const c = (k) => `${SCREEN_COL[k]}${r}`;
  return {
    check: `IF(NOT(ISNUMBER(${c("date")})),"",IF(AND(N(${c("hits")})>0,TRIM(${c("action")})=""),${str(SCREEN_CHECK.noAction)},${str(SCREEN_CHECK.ok)}))`,
  };
}

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
}

function recordSheet(columns, colMap, count, records, formulas, cached) {
  const last = FIRST + count - 1;
  const rows = [
    row(
      1,
      columns.map((c, i) => cell(`${letter(i)}1`, c.header, S.head)),
    ),
  ];
  for (let n = 0; n < count; n++) {
    const r = FIRST + n;
    const own = records[n] ?? {};
    const f = formulas(r);
    rows.push(
      row(
        r,
        columns.map((col, i) => {
          const ref = `${letter(i)}${r}`;
          if (col.worked) {
            const style = col.key === "check" ? S.text : S.date;
            return fcell(ref, f[col.key], style, cached);
          }
          const style = col.date ? S.inputDate : col.wrap ? S.inputWrap : S.input;
          return cell(ref, own[col.key] ?? "", style);
        }),
      ),
    );
  }
  const span = (k) => `${colMap[k]}${FIRST}:${colMap[k]}${last}`;
  const v = columns.filter((c) => c.list).map((c) => listValidation(c.list, span(c.key), c.header));
  const dates = columns.filter((c) => c.date).map((c) => span(c.key));
  if (dates.length)
    v.push(
      `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Date" error="Enter a date, such as 2026-03-15." sqref="${dates.join(" ")}"><formula1>1</formula1></dataValidation>`,
    );
  const cols = columns
    .map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`)
    .join("");
  return sheetXml(
    rows,
    cols,
    `<pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/>`,
    {
      autoFilter: `A1:${letter(columns.length - 1)}${last}`,
      validation: `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`,
    },
  );
}

function settingsSheet(settings) {
  const rows = [row(1, [cell("A1", "Settings: your own intervals", S.title)])];
  SETTINGS.forEach(([key, label, def], i) => {
    const r = i + 2;
    rows.push(row(r, [cell(`A${r}`, label, S.bold), cell(`B${r}`, settings[key] ?? def, S.input)]));
  });
  const at = SETTINGS.length + 3;
  rows.push(
    row(at, [
      cell(
        `A${at}`,
        `Our defaults, not a rule: FAR 52.246-26 asks you to screen GIDEP reports as part of your inspection system and sets no interval, and DFARS sets no interval for reviewing a source. Put the same numbers in your procedure. The ${REPORT_DAYS}-day reporting window is the clause's own and is not a setting.`,
        S.note,
      ),
    ]),
  );
  return sheetXml(
    rows,
    `<col min="1" max="1" width="48" customWidth="1"/><col min="2" max="2" width="14" customWidth="1"/>`,
    "",
    {},
  );
}

const rng = (sheet, colMap, count, k) =>
  `'${sheet}'!$${colMap[k]}$${FIRST}:$${colMap[k]}$${FIRST + count - 1}`;
const sus = (k) => rng(SUSPECT_SHEET, SUSPECT_COL, SUSPECT_ROWS, k);
const src = (k) => rng(SOURCES_SHEET, SOURCE_COL, SOURCE_ROWS, k);
const scr = (k) => rng(SCREEN_SHEET, SCREEN_COL, SCREEN_ROWS, k);

/** Summary lines: [label, value or formula, style]. Rows are fixed so tests can read them by label. */
export function summaryLines() {
  const sc = (t) => `COUNTIF(${sus("check")},${str(t)})`;
  const so = (t) => `COUNTIF(${src("check")},${str(t)})`;
  return [
    ["Counterfeit parts register: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Suspect items on the register", { f: `COUNT(${sus("found")})` }, S.int],
    [
      "Suspect items still open",
      { f: `SUMPRODUCT(ISNUMBER(${sus("found")})*NOT(ISNUMBER(${sus("closed")})))` },
      S.int,
    ],
    [
      "Of them electronic parts",
      { f: `COUNTIFS(${sus("electronic")},"Yes",${sus("found")},">0")` },
      S.int,
    ],
    ["Not quarantined", { f: sc(SUSPECT_CHECK.notHeld) }, S.int],
    ["Returned before shown authentic", { f: sc(SUSPECT_CHECK.returned) }, S.int],
    ["Notice past the 60 days", { f: sc(SUSPECT_CHECK.noticeLate) }, S.int],
    ["GIDEP report past the 60 days", { f: sc(SUSPECT_CHECK.gidepLate) }, S.int],
    ["Notice and report still to send", { f: sc(SUSPECT_CHECK.due) }, S.int],
    ["Sources listed", { f: `COUNTA(${src("supplier")})` }, S.int],
    [
      "Sources with a review due or never reviewed",
      { f: `${so(SOURCE_CHECK.due)}+${so(SOURCE_CHECK.never)}` },
      S.int,
    ],
    ["Electronic parts from another source", { f: so(SOURCE_CHECK.other) }, S.int],
    ["Last alert screening", { f: `IF(COUNT(${scr("date")})=0,"",MAX(${scr("date")}))` }, S.date],
    [
      "Next screening due",
      { f: `IF(COUNT(${scr("date")})=0,"",MAX(${scr("date")})+${setting("screenDays")})` },
      S.date,
    ],
    [
      "Matches with no action",
      { f: `COUNTIF(${scr("check")},${str(SCREEN_CHECK.noAction)})` },
      S.int,
    ],
    [
      "What a customer's auditor would ask about first",
      {
        f: `IF(B6>0,"A suspect item is not quarantined: tag it and keep it apart",IF(B7>0,"A suspect item went back to the supplier before it was shown authentic",IF(B8+B9>0,"A notice or GIDEP report is past the 60 days: send it and record why it was late",IF(COUNT(${scr("date")})=0,"No record of screening GIDEP or other alerts",IF(TODAY()>B15,"Alert screening is overdue",IF(B16>0,"An alert matched something you buy with no action recorded",IF(B11=0,"No sources listed: list who you buy parts and material from","Nothing waiting today")))))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      `The ${REPORT_DAYS}-day notice and GIDEP report and holding a suspect item are FAR 52.246-26 (b)(2) to (b)(4), where that clause is in your contract or flowed down to you; the electronic-parts lines are DFARS 252.246-7008. The checks and intervals are ours. AS9100D 8.1.4 (prevention of counterfeit parts) is named by number and heading only; you need your own copy. General information, not legal advice.`,
      "",
      S.note,
    ],
  ];
}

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
  "Counterfeit parts register: how to use it",
  "Three record sheets. Shaded cells are yours; Report by, Review by and every Check are worked out as you type. Settings holds your own intervals.",
  `Suspect items: one row for each item you have reason to think is counterfeit, or not what its paperwork says: bar stock whose heat number does not match its mill cert, fasteners with a wrong grade mark, a connector in re-marked packaging. Fill in the date you became aware, the item, supplier, PO and lot or heat, where it is quarantined, and then the dates of your written notice and GIDEP report. Where FAR 52.246-26 is in your contract or flowed down to you, both are due within ${REPORT_DAYS} days of becoming aware, and the item is kept until you are told what to do with it.`,
  "In a subcontract the clause names who you notify, usually your customer rather than a contracting officer; when the subcontract has your customer make the GIDEP report, say so in No GIDEP report because. That is our reading: your purchase order decides.",
  "Sources: one row per supplier of parts or material that goes into what you deliver, with where it sits in the order DFARS 252.246-7008 sets for electronic parts (the maker, its authorized supplier, a supplier that buys only from those, one you approve and vouch for, or another). For metal and hardware the same order is a sound habit (the mill or its distributor, with a mill cert you can match to the heat), though the DFARS clause itself covers electronic parts only.",
  "Screening: one row each time someone reads GIDEP alerts and supplier or customer notices, with how many named something you buy or hold and what was done. FAR 52.246-26 asks for screening as part of your inspection system and sets no interval; Settings starts at every 30 days, our default.",
  "Summary: what is open, what is late, and the first thing a customer's quality auditor would ask about.",
  "Keeping it in the Compliance Workspace: attach this file as evidence on the AS9100D 8.1.4 row of the ISO checklist (the Level 2 + Quality plan), next to your approved supplier list and NCR log.",
  "General information, not legal advice or a certification. Which clauses apply is set by your contract and your customer's purchase order. Not affiliated with DoD, GIDEP, SAE or IAQG. Free template from https://marisstella.app/cmmc/counterfeit-parts-prevention",
];

function readMeSheet() {
  const rows = READ_ME.map((t, i) =>
    row(i + 1, [cell(`A${i + 1}`, t, i === 0 ? S.title : S.wrap)]),
  );
  let at = READ_ME.length + 2;
  for (const [name, cols] of [
    [SUSPECT_SHEET, SUSPECT_COLUMNS],
    [SOURCES_SHEET, SOURCE_COLUMNS],
    [SCREEN_SHEET, SCREEN_COLUMNS],
  ]) {
    rows.push(row(at, [cell(`A${at}`, `Columns of the ${name} sheet`, S.bold)]));
    at++;
    for (const c of cols) {
      rows.push(row(at, [cell(`A${at}`, `${c.header}: ${c.about}`, S.wrap)]));
      at++;
    }
    at++;
  }
  return sheetXml(rows, `<col min="1" max="1" width="140" customWidth="1"/>`, "", {});
}

export const SHEETS = [
  SUSPECT_SHEET,
  SOURCES_SHEET,
  SCREEN_SHEET,
  SETTINGS_SHEET,
  "Summary",
  "Read me",
];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${xml(`'${SUSPECT_SHEET}'!$A$1:$${letter(SUSPECT_COLUMNS.length - 1)}$${FIRST + SUSPECT_ROWS - 1}`)}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `suspects`, `sources`, `screenings` (tests): rows keyed by the column keys
 * (dates as Excel day numbers). `settings` overrides the Settings defaults. `cached` (default true)
 * writes an empty cached result in each formula cell; tests pass false so LibreOffice calculates.
 */
export function buildCounterfeitWorkbook({
  suspects = [],
  sources = [],
  screenings = [],
  settings = {},
  cached = true,
} = {}) {
  if (
    suspects.length > SUSPECT_ROWS ||
    sources.length > SOURCE_ROWS ||
    screenings.length > SCREEN_ROWS
  )
    throw new Error("too many rows");
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    [
      "xl/worksheets/sheet1.xml",
      recordSheet(SUSPECT_COLUMNS, SUSPECT_COL, SUSPECT_ROWS, suspects, suspectFormulas, cached),
    ],
    [
      "xl/worksheets/sheet2.xml",
      recordSheet(SOURCE_COLUMNS, SOURCE_COL, SOURCE_ROWS, sources, sourceFormulas, cached),
    ],
    [
      "xl/worksheets/sheet3.xml",
      recordSheet(SCREEN_COLUMNS, SCREEN_COL, SCREEN_ROWS, screenings, screenFormulas, cached),
    ],
    ["xl/worksheets/sheet4.xml", settingsSheet(settings)],
    ["xl/worksheets/sheet5.xml", summarySheet()],
    ["xl/worksheets/sheet6.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/**
 * @param {{ cite: (id: string, text?: string) => string, statusBox: () => string,
 *   sourcesList: (ids: string[]) => string, cta: string, paidOn: boolean }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function counterfeitPage({ cite, sourcesList, cta, paidOn }) {
  const faq = [
    {
      q: "Do counterfeit parts rules apply to a machine shop that buys only metal and hardware?",
      a: `The DFARS clauses (252.246-7007 and -7008) cover electronic parts only. FAR 52.246-26 does not stop at electronics: its counterfeit item is any item misrepresented as authentic, and its notice covers "any end item, component, subassembly, part, or material". It reaches a subcontractor when the prime flows it down, which it must for items under a higher-level quality requirement (FAR 52.246-11) and for critical items, and must not for commercial products. So a shop making flight hardware to a prime's quality clauses usually has it; a shop selling catalogue parts usually does not. Your purchase order decides.`,
    },
    {
      q: "How long do I have to report a suspect counterfeit part?",
      a: `Under FAR 52.246-26, ${REPORT_DAYS} days from becoming aware or having reason to suspect, for both the written notice and the GIDEP report, and you keep the item until you are told what to do with it. DFARS 252.246-7008 adds a prompt written notice when you buy electronic parts outside its approved sources or cannot confirm they are new.`,
    },
    {
      q: "Is a falsified mill cert a counterfeit part?",
      a: `It can be. FAR 52.246-26 counts "the false identification of grade, serial number, lot number, date code, or performance characteristics" as an unauthorized substitution, and a suspect item is one where credible evidence gives reasonable doubt it is authentic. Bar stock whose heat number does not match its certificate, or that tests outside its grade, is worth a row on the register and a call to your customer. That is our reading, not a legal determination.`,
    },
    {
      q: "Does DFARS 252.246-7007 apply to small businesses?",
      a: `Its own paragraphs (a) to (e) apply only to contractors subject to the Cost Accounting Standards, and DFARS 246.870-3 says not to use it in contracts set aside for small business. A prime that is covered still flows the substance of (a) to (e) down to subcontractors that buy or sell electronic parts, so a small shop building assemblies with electronics can see it on a purchase order.`,
    },
    {
      q: "What does AS9100 8.1.4 ask for?",
      a: "AS9100D clause 8.1.4 is headed prevention of counterfeit parts. The standard is copyrighted, so we do not quote it; you need your own copy. In practice auditors of aerospace shops ask to see a written process that covers the same ground as the list on this page: training, buying from the maker or its authorized suppliers, traceability, checks at receiving, alerts, quarantine and reporting.",
    },
  ];
  const sources = [
    "far-52.246-26",
    "far-46.317",
    "dfars-252.246-7008",
    "dfars-252.246-7007",
    "dfars-246.870",
    "dfars-231.205-71",
    "iaqg-9100-key-changes",
  ];
  return {
    path: COUNTERFEIT_PATH,
    kind: "faq",
    title: `Counterfeit parts prevention for machine shops · ${SHORT_NAME}`,
    description:
      "FAR 52.246-26, DFARS 252.246-7007/-7008 and AS9100 8.1.4 for small machine shops: what applies, the 60-day report, and a free counterfeit parts register.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Counterfeit parts prevention for machine shops</h1>
<p class="lead">Three rules reach a small defense or aerospace shop: ${cite("far-52.246-26", "FAR 52.246-26")}, which covers any kind of
item, metal included, and two DFARS clauses for electronic parts (${cite("dfars-252.246-7008", "252.246-7008")} and
${cite("dfars-252.246-7007", "252.246-7007")}). Aerospace customers add AS9100D clause 8.1.4, prevention of counterfeit parts.
Here is what each asks, when it is on your purchase order, and a free register for the suspect items, sources and alert checks
it asks you to keep. Clause text read from the eCFR on ${READ_ON}; the plain readings are ours.</p>
<p class="cta"><a class="button" href="/${COUNTERFEIT_FILE}" download>Download the counterfeit parts register (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers. No sign-up.</span></p>
<h2>Which clause is on your order</h2>
<div class="table-wrap"><table>
  <thead><tr><th>Rule</th><th>What it covers</th><th>When it reaches a subcontractor</th><th>The clock</th></tr></thead>
  <tbody>
    <tr><td>FAR 52.246-26, Reporting Nonconforming Items</td><td>Counterfeit and suspect counterfeit items of any kind (and common items with a major or critical nonconformance)</td><td>Flowed down for items under a higher-level quality requirement, critical items, and (DoD, over the simplified acquisition threshold) electronic parts; not for commercial products</td><td>Written notice and a GIDEP report within ${REPORT_DAYS} days; keep the item</td></tr>
    <tr><td>DFARS 252.246-7008, Sources of Electronic Parts</td><td>Electronic parts and assemblies containing them</td><td>Every subcontract for electronic parts or assemblies containing them, commercial ones included, unless the sub is the original manufacturer</td><td>Prompt written notice when buying outside its sources</td></tr>
    <tr><td>DFARS 252.246-7007, Counterfeit Electronic Part Detection and Avoidance System</td><td>A whole detection and avoidance system for electronic parts</td><td>From a prime under the Cost Accounting Standards, to subs that buy, sell or test electronic parts</td><td>Report to the contracting officer and GIDEP</td></tr>
    <tr><td>AS9100D 8.1.4, prevention of counterfeit parts</td><td>Every part, in an aerospace quality system</td><td>Through your customer's quality clauses or your own registration</td><td>Set by your process and your customer</td></tr>
  </tbody>
</table></div>
<p>The flow-down lines, word for word. FAR 52.246-26(g)(2): ${q("farFlowCommercial")}. DFARS 252.246-7008(e): the substance
goes ${q("d7008Flow")}. DFARS 252.246-7007(c)(9): flowdown ${q("d7007Flow")}.</p>
<h2>Bar stock and hardware count under FAR 52.246-26</h2>
<p>The DFARS clauses stop at electronic parts (${q("d7008Electronic")}). The FAR clause does not. Its definition:
${q("farCounterfeit")}. And: ${q("farSubstitution")} ${q("farSuspect")}</p>
<p>Our reading for a machine shop: a bar whose heat number does not match its mill test report, material that tests outside its
grade, a certificate that looks copied, fasteners with a grade mark that does not belong to their maker, or a bearing in re-boxed
packaging is a suspect item. The notice covers ${q("farMaterial")}.</p>
<p>Whether you have the clause is set by your order. A prime must flow it down for ${q("farFlowQuality")} and for items it
judges critical, and the contracting officer leaves it out when buying ${q("far46317Commercial")}. ${q("farParties")} So in a
subcontract it names who you notify, usually your customer.</p>
<h2>When you find one: what FAR 52.246-26 asks</h2>
<ol>
  <li><strong>Hold it.</strong> ${q("farRetain")}. In a subcontract, read "Contracting Officer" as the party your order names.</li>
  <li><strong>Tell them in writing.</strong> ${q("farNotice")}.</li>
  <li><strong>Report it to GIDEP.</strong> ${q("farGidep")}, unless one of the clause's exceptions applies (a foreign company with no
  US office, a criminal investigation, or the agency reporting instead under FAR 46.317(c)).</li>
  <li><strong>Keep screening.</strong> GIDEP reports are read ${q("farScreen")}.</li>
</ol>
<p>For electronic parts on a DoD contract, the clause adds: ${q("farLiability")}. Under ${cite("dfars-231.205-71", "DFARS 231.205-71")}
${q("d205Unallowable")} unless the conditions it lists are met, which is why primes care that a sub's paperwork is in order.</p>
<h2>Buying electronic parts: the DFARS order of sources</h2>
<p>If you buy electronic parts for a DoD job (a harness, a control box, a sensor on a fixture you deliver), DFARS 252.246-7008
says to ${q("d7008First")} the original manufacturer, its authorized suppliers, or suppliers that buy only from those. Only
when a part is out of production and out of their stock may you go to a supplier you approve yourself, and then ${q("d7008Approved")}.
Anything bought elsewhere, or a part you cannot confirm is new: ${q("d7008Notify")}, then inspect, test and authenticate it to
industry standards and keep the record. The register's Sources sheet records where each supplier sits in that order.</p>
<h2>What a detection and avoidance system covers</h2>
<p>DFARS 252.246-7007 lists twelve areas. Its paragraphs (a) to (e) bind only contractors under the Cost Accounting Standards
(${q("d7007Cas")}), and ${q("d870SmallBusiness")} But it is a fair outline for any small shop's counterfeit-parts procedure,
and much of the ground an AS9100D 8.1.4 auditor walks. The right-hand column is our note for a small shop.</p>
<div class="table-wrap"><table>
  <thead><tr><th>Area (DFARS 252.246-7007(c))</th><th>In a small shop's procedure</th></tr></thead>
  <tbody>
${SYSTEM_AREAS.map(([a, note]) => `    <tr><td>${xml(a)}</td><td>${xml(note)}</td></tr>`).join("\n")}
  </tbody>
</table></div>
<p>One line from that clause is worth keeping even where it does not bind you: suspect parts ${q("d7007NoReturn")}. Sending a
bad lot back for credit puts it back on someone else's shelf.</p>
<h2>The free register</h2>
<ul>
  <li><strong>${SUSPECT_SHEET}:</strong> ${SUSPECT_ROWS} rows. The date you became aware, the item, supplier, PO, lot or heat, why
  it is suspect and where it is held, then the dates of your notice and GIDEP report (or why no report is yours to make), who gave
  disposition instructions, whether it was shown authentic and what became of it. <em>Report by</em> is the date aware plus
  ${REPORT_DAYS} days, and the <em>Check</em> says the first thing wrong: ${Object.values(
    SUSPECT_CHECK,
  )
    .slice(0, 5)
    .map((t) => t.toLowerCase())
    .join("; ")}.</li>
  <li><strong>${SOURCES_SHEET}:</strong> each supplier, what it sells you, whether that includes electronic parts, its place in
  the order of sources (${SOURCE_TYPES.map((t) => t.toLowerCase()).join(", ")}), the evidence, the certificates you get and
  when you last reviewed it. The Check flags electronic parts from another source and reviews that are due.</li>
  <li><strong>${SCREEN_SHEET}:</strong> each read of GIDEP alerts and supplier or customer notices, how many matched something
  you buy or hold, and what was done.</li>
  <li><strong>Settings, Summary, Read me:</strong> review every ${DEFAULTS.reviewMonths} months and screen every
  ${DEFAULTS.screenDays} days (our defaults; neither clause sets one), what is open and late, and the first thing a customer's
  auditor would ask about.</li>
</ul>
<h2>In the workspace</h2>
<p>${SHORT_NAME} keeps AS9100D's own sub-clauses, 8.1.4 among them, as rows of the ISO 9001 checklist, beside the
<a href="/approved-supplier-list-template">approved supplier list</a>, the <a href="/ncr-log-template">NCR log</a> (a suspect
lot found at receiving is an NCR too) and corrective actions. The Suppliers tab has the Suspect items sheet as a register
of its own: the same fields, the same ${REPORT_DAYS}-day Report by and the same Check, with a CSV in this sheet's column order.
Unlike a spreadsheet, it emails your admins 14 and 3 days before an open item's Report by, and once if the date passes with the
notice or GIDEP report not recorded.
Each item also lists the receiving-log deliveries on the same PO from the same supplier, and the NCRs those deliveries name or
that mention the lot, with a delivery accepted in full flagged so you check where those pieces went.
Import this workbook there and its Suspect items rows come in with their report numbers, so open ${REPORT_DAYS}-day clocks keep
counting; a notice, GIDEP or closing date comes in only when it falls between the date aware and today. Attach the workbook as evidence on the 8.1.4 row for the Sources and Screening sheets, and its owner, status and evidence
show in the gap report. Recording needs the Level 2 + Quality plan${paidOn ? "" : " (not on sale yet)"}; the
checklist is readable on every plan, and the CMMC Level 1 workspace is free. The workspace does not report to GIDEP or decide
whether a part is counterfeit; those stay with you and your customer.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not legal advice. Which clauses apply is set by your contract and your customer's purchase order. Not affiliated with DoD, GIDEP, SAE or IAQG.</p>
${sourcesList(sources)}
${cta}`,
  };
}
