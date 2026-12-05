// Free approved supplier list (.xlsx), built with the site (nothing committed): the ASL a small machine
// shop keeps for ISO 9001 clause 8.4 ("Control of externally provided processes, products and
// services") and, for defense work, the DFARS 252.204-7021 flow-down record for each supplier the shop
// sends FCI or CUI to. One row per supplier, with the CMMC columns apps/cmmc's supplier import reads
// (src/shared/suppliers-import.ts HEADER_HINTS), so a shop that starts its list in Excel moves into the
// workspace's supplier register without retyping it.
//
// The sheet works out two things the app also works out:
// - "Current through": the last day a supplier's CMMC status counts as current, the earlier of the
//   status's own period (180 days for Conditional, 1 year for Final Level 1, 3 years for Final Level 2
//   or 3, from the CMMC Status Date) and one year after the latest affirmation. That is apps/cmmc
//   supplierCurrency, which reads DFARS 252.204-7021's definition of current (quoted and hash-pinned
//   in src/shared/suppliers.ts). Excel's EDATE clamps 29 February as the app's addYears does.
// - "Flow-down check": the first gap an assessor or a prime would ask about, in the order of apps/cmmc
//   supplierIssues (what the order sends, COTS, the level, the 32 CFR 170.23 CUI minimum, the status,
//   its currency, the clause in the PO, the check before award).
// The ISO side (approval status, basis, quality certificate, re-evaluation) is the shop's own record:
// the workspace's register does not import it, and its headers match none of the import's hints, so
// it stays in this file. The import reads only the CMMC columns and the name, supplies, PO and notes.
//
// ISO 9001:2015 is copyrighted: no text of it is quoted here or on the page, only the clause number and
// heading (checked by apps/cmmc against the standard's contents page, its docs/SOURCES.md). The ISO
// checks are the app's own reading of what an auditor asks to see, not the standard's text.
//
// test/supplier-list.test.mjs recalculates it in LibreOffice; apps/cmmc/test/unit/supplier-list-import.test.ts
// imports it with the app's own reader and planner and checks its lists against the app's labels.
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { SHORT_NAME } from "./site.mjs";

export const SUPPLIER_LIST_PATH = "/approved-supplier-list-template";
export const SUPPLIER_LIST_FILE = "approved-supplier-list-template.xlsx";
export const LIST_SHEET = "Supplier list";
/** Blank supplier rows in the published template. */
export const SUPPLIER_ROWS = 300;
export const FIRST = 2;
export const LAST = FIRST + SUPPLIER_ROWS - 1;
/** apps/cmmc SUPPLIER_DUE_SOON_DAYS: warning before a status or affirmation stops being current. */
export const DUE_SOON_DAYS = 60;
/** Warning before a supplier's re-evaluation date (the shop's own record). */
export const REEVAL_SOON_DAYS = 30;

// Lists. The CMMC ones are apps/cmmc's own labels (src/shared/suppliers.ts); its import reads each
// to the same value (test/unit/supplier-list-import.test.ts checks every phrase).
export const APPROVALS = ["Approved", "Approved with conditions", "Pending", "Disqualified"];
export const BASES = [
  "Quality certificate",
  "Survey or audit",
  "First article or sample",
  "Past performance",
  "Customer-directed source",
  "Other",
];
export const INFO = ["CUI", "FCI only", "None"];
export const YES_NO = ["Yes", "No"];
export const LEVELS = [
  "CMMC Level 1 (Self)",
  "CMMC Level 2 (Self)",
  "CMMC Level 2 (C3PAO)",
  "CMMC Level 3 (DIBCAC)",
];
export const STATUSES = [
  "Final Level 1 (Self)",
  "Conditional Level 2 (Self)",
  "Final Level 2 (Self)",
  "Conditional Level 2 (C3PAO)",
  "Final Level 2 (C3PAO)",
  "Conditional Level 3 (DIBCAC)",
  "Final Level 3 (DIBCAC)",
];

/**
 * Columns of the supplier list, in order. `imported`: the field the app's supplier import puts it on
 * (null: kept in this file only). Headers were chosen against the importer's hints so each lands on
 * its own field and the ISO columns land on none.
 */
export const COLUMNS = [
  {
    key: "name",
    header: "Supplier",
    width: 26,
    imported: "name",
    about: "The supplier's company name, one row each. The import needs it.",
  },
  {
    key: "supplies",
    header: "What they supply",
    width: 28,
    imported: "supplies",
    about:
      "Material, parts or the process they do for you: bar stock, heat treat, anodize, calibration.",
  },
  {
    key: "approval",
    header: "Approval status",
    width: 18,
    imported: null,
    list: APPROVALS,
    about:
      "Approved, Approved with conditions (say which in Notes), Pending (not to be ordered from yet) or Disqualified (kept on the list so nobody orders from them again).",
  },
  {
    key: "basis",
    header: "Approval basis",
    width: 20,
    imported: null,
    list: BASES,
    about:
      "Why you approved them: their quality certificate, your survey or audit, a first article or sample, past performance, or your customer told you to use them.",
  },
  {
    key: "approvedOn",
    header: "Approved on",
    width: 12,
    imported: null,
    about: "The date you approved them.",
  },
  {
    key: "cert",
    header: "Quality certificate",
    width: 20,
    imported: null,
    about:
      "ISO 9001, AS9100, Nadcap, ISO/IEC 17025 (calibration labs), or none. Keep a copy on file.",
  },
  {
    key: "certExpires",
    header: "Certificate expires",
    width: 12,
    imported: null,
    about: "The expiry date on that certificate. The approval check flags it from the day after.",
  },
  {
    key: "every",
    header: "Re-evaluate every (months)",
    width: 12,
    imported: null,
    about:
      "How often you look at the supplier again (on-time delivery, rejects, certificate). The shop sets it; ISO 9001 sets none. 12 is a common start.",
  },
  {
    key: "lastEval",
    header: "Last evaluated",
    width: 12,
    imported: null,
    about: "The date of the latest evaluation; the Approved on date for a new supplier.",
  },
  {
    key: "reevalBy",
    header: "Re-evaluate by",
    width: 12,
    imported: null,
    about: "Worked out: the months above after the last evaluation.",
  },
  {
    key: "approvalCheck",
    header: "Approval check today",
    width: 30,
    imported: null,
    about: `Worked out: Disqualified, Not approved yet, Quality certificate expired, Set a re-evaluation date, Re-evaluation overdue, Re-evaluation due within ${REEVAL_SOON_DAYS} days, or the approval itself.`,
  },
  {
    key: "info",
    header: "Information flowed",
    width: 14,
    imported: "infoFlowed",
    list: INFO,
    about:
      "What the purchase order sends them: CUI (drawings, specs or data marked CUI), FCI only (contract information, no CUI) or None (stock bought with no contract information). Every CMMC check starts here.",
  },
  {
    key: "cots",
    header: "COTS",
    width: 8,
    imported: "cots",
    list: YES_NO,
    about:
      "Yes for commercially available off-the-shelf items, which DFARS 252.204-7021(f)(1) leaves out of the clause.",
  },
  {
    key: "level",
    header: "Level flowed down",
    width: 22,
    imported: "requiredLevel",
    list: LEVELS,
    about:
      "The CMMC level you put in their PO. 32 CFR 170.23: Level 1 (Self) when only FCI goes, at least Level 2 (Self) when CUI goes, Level 2 (C3PAO) when CUI goes and your prime contract asks for Level 2 (C3PAO) or Level 3.",
  },
  {
    key: "status",
    header: "CMMC status",
    width: 26,
    imported: "status",
    list: STATUSES,
    about:
      "The supplier's CMMC status, from SPRS or their own statement: Final or Conditional, the level, the assessor.",
  },
  {
    key: "statusDate",
    header: "CMMC Status Date",
    width: 12,
    imported: "statusDate",
    about: "The date of that status, as SPRS shows it.",
  },
  {
    key: "affirmed",
    header: "Latest affirmation",
    width: 12,
    imported: "affirmedOn",
    about: "The date of their latest affirmation of continuous compliance (each year).",
  },
  {
    key: "uids",
    header: "CMMC UIDs",
    width: 16,
    imported: "cmmcUids",
    about: "Their CMMC unique identifiers: 10 letters and digits each, separated by spaces.",
  },
  {
    key: "through",
    header: "Current through",
    width: 12,
    imported: null,
    about:
      "Worked out: the earlier of the status's own period (180 days Conditional, 1 year Final Level 1, 3 years Final Level 2 or 3) and one year after the latest affirmation.",
  },
  {
    key: "clause",
    header: "Clause in the subcontract",
    width: 12,
    imported: "clauseFlowedDown",
    list: YES_NO,
    about: "Yes when the PO or subcontract terms carry the substance of DFARS 252.204-7021.",
  },
  {
    key: "ref",
    header: "Subcontract or PO",
    width: 16,
    imported: "subcontractRef",
    about: "The current PO or subcontract number.",
  },
  {
    key: "awarded",
    header: "Awarded on",
    width: 12,
    imported: "awardedOn",
    about: "The date of that award.",
  },
  {
    key: "checked",
    header: "Checked on",
    width: 12,
    imported: "checkedOn",
    about:
      "The date you checked their status in SPRS (or got their statement). The clause asks for it before award.",
  },
  {
    key: "flowCheck",
    header: "Flow-down check today",
    width: 34,
    imported: null,
    about:
      "Worked out: the first gap an assessor or prime would ask about, or Ready, Current (ends within 60 days), No flow-down (nothing sent) or COTS.",
  },
  {
    key: "notes",
    header: "Notes",
    width: 30,
    imported: "notes",
    about: "Conditions of approval, anything else.",
  },
];

const letter = (i) => String.fromCharCode(65 + i);
export const COL = Object.fromEntries(COLUMNS.map((c, i) => [c.key, letter(i)]));

/** The worked-out check values; the Summary counts them. */
export const APPROVAL_TEXT = {
  disqualified: "Disqualified: do not order",
  notYet: "Not approved yet",
  certExpired: "Quality certificate expired",
  noDate: "Set a re-evaluation date",
  overdue: "Re-evaluation overdue",
  dueSoon: `Re-evaluation due within ${REEVAL_SOON_DAYS} days`,
};
export const FLOW_TEXT = {
  noInfo: "Say what the order sends: CUI, FCI only or None",
  none: "No flow-down: no FCI or CUI goes with the order",
  cots: "COTS: left out of the clause",
  noLevel: "Choose the level you flow down",
  belowCui: "Level 1 is below the CUI minimum, Level 2 (Self)",
  noStatus: "No CMMC status on file",
  below: "Status below the level flowed down",
  noDates: "Status date or affirmation missing",
  notCurrent: "Not current: do not send FCI or CUI",
  noClause: "Clause not in the subcontract",
  notChecked: "Status check before award not recorded",
  checkedLate: "Status checked after the award",
  endsSoon: `Current, ends within ${DUE_SOON_DAYS} days`,
  ready: "Ready",
};

function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

/** Rank of a level or status label: 1 Level 1, 2 Level 2 (Self), 3 Level 2 (C3PAO), 4 Level 3. */
const rank = (ref) =>
  `IF(ISNUMBER(SEARCH("DIBCAC",${ref})),4,IF(ISNUMBER(SEARCH("C3PAO",${ref})),3,IF(ISNUMBER(SEARCH("Level 2",${ref})),2,1)))`;

function rowFormulas(r) {
  const c = (k) => `${COL[k]}${r}`;
  const named = `TRIM(${c("name")})<>""`;
  const reevalBy = `IF(AND(${named},ISNUMBER(${c("lastEval")}),ISNUMBER(${c("every")})),EDATE(${c("lastEval")},${c("every")}),"")`;
  const rb = c("reevalBy");
  const approvalCheck = `IF(NOT(${named}),"",IF(${c("approval")}="${APPROVALS[3]}","${APPROVAL_TEXT.disqualified}",IF(OR(TRIM(${c("approval")})="",${c("approval")}="${APPROVALS[2]}"),"${APPROVAL_TEXT.notYet}",IF(AND(ISNUMBER(${c("certExpires")}),${c("certExpires")}<TODAY()),"${APPROVAL_TEXT.certExpired}",IF(NOT(ISNUMBER(${rb})),"${APPROVAL_TEXT.noDate}",IF(${rb}<=TODAY(),"${APPROVAL_TEXT.overdue}",IF(${rb}-TODAY()<=${REEVAL_SOON_DAYS},"${APPROVAL_TEXT.dueSoon}",${c("approval")})))))))`;
  const st = c("status");
  const sd = c("statusDate");
  const af = c("affirmed");
  const statusThrough = `IF(ISNUMBER(SEARCH("Conditional",${st})),${sd}+180,IF(ISNUMBER(SEARCH("Level 1",${st})),EDATE(${sd},12),EDATE(${sd},36)))`;
  const through = `IF(AND(${named},TRIM(${st})<>"",ISNUMBER(${sd}),ISNUMBER(${af})),MIN(${statusThrough},EDATE(${af},12)),"")`;
  const th = c("through");
  const info = c("info");
  const lvl = c("level");
  const flowCheck = [
    [`TRIM(${info})=""`, FLOW_TEXT.noInfo],
    [`${info}="${INFO[2]}"`, FLOW_TEXT.none],
    [`${c("cots")}="Yes"`, FLOW_TEXT.cots],
    [`TRIM(${lvl})=""`, FLOW_TEXT.noLevel],
    [`AND(${info}="${INFO[0]}",${lvl}="${LEVELS[0]}")`, FLOW_TEXT.belowCui],
    [`TRIM(${st})=""`, FLOW_TEXT.noStatus],
    [`${rank(st)}<${rank(lvl)}`, FLOW_TEXT.below],
    [`OR(NOT(ISNUMBER(${sd})),NOT(ISNUMBER(${af})))`, FLOW_TEXT.noDates],
    [`${th}<TODAY()`, FLOW_TEXT.notCurrent],
    [`${c("clause")}<>"Yes"`, FLOW_TEXT.noClause],
    [`NOT(ISNUMBER(${c("checked")}))`, FLOW_TEXT.notChecked],
    [`AND(ISNUMBER(${c("awarded")}),${c("checked")}>${c("awarded")})`, FLOW_TEXT.checkedLate],
    [`${th}-TODAY()<=${DUE_SOON_DAYS}`, FLOW_TEXT.endsSoon],
  ].reduceRight((acc, [cond, text]) => `IF(${cond},"${text}",${acc})`, `"${FLOW_TEXT.ready}"`);
  return {
    reevalBy,
    approvalCheck,
    through,
    flowCheck: `IF(NOT(${named}),"",${flowCheck})`,
  };
}

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
}

const DATE_KEYS = new Set([
  "approvedOn",
  "certExpires",
  "lastEval",
  "statusDate",
  "affirmed",
  "awarded",
  "checked",
]);
const WORKED = { reevalBy: S.date, approvalCheck: S.wrap, through: S.date, flowCheck: S.wrap };
const WRAP_KEYS = new Set(["supplies", "notes"]);

function listSheet(suppliers, cached) {
  const rows = [
    row(
      1,
      COLUMNS.map((c, i) => cell(`${letter(i)}1`, c.header, S.head)),
    ),
  ];
  for (let n = 0; n < SUPPLIER_ROWS; n++) {
    const r = FIRST + n;
    const own = suppliers[n] ?? {};
    const f = rowFormulas(r);
    rows.push(
      row(
        r,
        COLUMNS.map((col, i) => {
          const ref = `${letter(i)}${r}`;
          if (Object.hasOwn(WORKED, col.key))
            return fcell(
              ref,
              f[col.key],
              Object.hasOwn(WORKED, col.key) ? WORKED[col.key] : S.wrap,
              cached,
            );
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
  const dates = [...DATE_KEYS].map(span).join(" ");
  const v = [
    ...COLUMNS.filter((c) => c.list).map((c) => listValidation(c.list, span(c.key), c.header)),
    `<dataValidation type="whole" operator="between" allowBlank="1" showErrorMessage="1" errorTitle="Re-evaluate every (months)" error="A whole number of months from 1 to 60." sqref="${span("every")}"><formula1>1</formula1><formula2>60</formula2></dataValidation>`,
    `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Date" error="Enter a date, such as 2026-03-15." sqref="${dates}"><formula1>1</formula1></dataValidation>`,
  ];
  const validation = `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`;
  const cols = COLUMNS.map(
    (c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`,
  ).join("");
  return sheetXml(
    rows,
    cols,
    `<pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/>`,
    { autoFilter: `A1:${letter(COLUMNS.length - 1)}${LAST}`, validation },
  );
}

// ---- the Summary sheet ----

const rng = (k) => `'${LIST_SHEET}'!$${COL[k]}$${FIRST}:$${COL[k]}$${LAST}`;

/** Summary lines: [label, value or formula, style]. Row numbers are fixed so tests can read them. */
export function summaryLines() {
  const flow = (t) => `COUNTIF(${rng("flowCheck")},"${t}")`;
  const appr = (t) => `COUNTIF(${rng("approvalCheck")},"${t}")`;
  return [
    ["Approved supplier list: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Suppliers on the list", { f: `COUNTIF(${rng("name")},"?*")` }, S.int],
    ["Approved and in date", { f: `${appr(APPROVALS[0])}+${appr(APPROVALS[1])}` }, S.int],
    [
      "Not approved yet or disqualified",
      { f: `${appr(APPROVAL_TEXT.notYet)}+${appr(APPROVAL_TEXT.disqualified)}` },
      S.int,
    ],
    [
      "Re-evaluation overdue or certificate expired",
      { f: `${appr(APPROVAL_TEXT.overdue)}+${appr(APPROVAL_TEXT.certExpired)}` },
      S.int,
    ],
    [
      "Sent FCI or CUI (the clause flows down)",
      { f: `B3-${flow(FLOW_TEXT.none)}-${flow(FLOW_TEXT.cots)}-${flow(FLOW_TEXT.noInfo)}` },
      S.int,
    ],
    ["Of those, ready", { f: `${flow(FLOW_TEXT.ready)}+${flow(FLOW_TEXT.endsSoon)}` }, S.int],
    ["Not current: do not send FCI or CUI", { f: flow(FLOW_TEXT.notCurrent) }, S.int],
    [`Current, ends within ${DUE_SOON_DAYS} days`, { f: flow(FLOW_TEXT.endsSoon) }, S.int],
    ["Not saying what the order sends", { f: flow(FLOW_TEXT.noInfo) }, S.int],
    [
      "Next CMMC status to lapse",
      { f: `IF(COUNT(${rng("through")})=0,"None yet",MIN(${rng("through")}))` },
      S.date,
    ],
    [
      "What an auditor or prime would ask about first",
      {
        f: `IF(B3=0,"The list is empty: add every supplier whose work goes into what you ship",IF(B9>0,"Suppliers sent FCI or CUI whose CMMC status is not current",IF(B7-B8>0,"Suppliers sent FCI or CUI with a flow-down gap: see the Flow-down check column",IF(B6>0,"Suppliers past their re-evaluation or with an expired certificate",IF(B11>0,"Say what each order sends: CUI, FCI only or None","Nothing open today")))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      "ISO 9001 clause 8.4 (control of externally provided processes, products and services) is where a quality auditor asks about this list; the checks on the ISO side are our reading of what auditors of machine shops ask to see, not the standard's text, and you need your own copy of ISO 9001. The CMMC side follows DFARS 252.204-7021 and 32 CFR 170.23; the clause, the rule and your prime contract govern. Not affiliated with ISO or DoD.",
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  today: "B2",
  suppliers: "B3",
  approved: "B4",
  notApproved: "B5",
  reevalOverdue: "B6",
  flowdown: "B7",
  ready: "B8",
  notCurrent: "B9",
  endsSoon: "B10",
  noInfo: "B11",
  nextLapse: "B12",
  verdict: "B13",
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
  "Approved supplier list: how to use it",
  "One row per supplier on the Supplier list sheet: everyone whose material, parts or processes go into what you ship (bar stock, heat treat, plating, outside machining, calibration labs). Shaded cells are yours; Re-evaluate by, Approval check today, Current through and Flow-down check today are worked out as you type.",
  `The quality side: the approval status, why you approved them, their quality certificate and its expiry, and how often you look at them again. Approval check today flags a supplier not approved yet, disqualified, with an expired certificate, or past (or within ${REEVAL_SOON_DAYS} days of) its re-evaluation date. Intervals are yours to set: ISO 9001 sets none. These checks are our reading of what auditors of machine shops ask to see under clause 8.4, not the standard's text.`,
  "The CMMC side, for defense work: what each PO sends them (CUI, FCI only or None), the level you flow down, their CMMC status from SPRS, its date, their latest affirmation, their UIDs, whether the DFARS 252.204-7021 clause is in the PO, and when you checked their status. Current through is the last day their status counts as current; Flow-down check today names the first gap.",
  `Current means: a Conditional status not older than 180 days, a Final Level 1 (Self) not older than 1 year, a Final Level 2 or 3 not older than 3 years, and an affirmation not older than 1 year (DFARS 252.204-7021(a)). The level: Level 1 (Self) when only FCI goes, at least Level 2 (Self) when CUI goes, Level 2 (C3PAO) when CUI goes and your prime contract asks for Level 2 (C3PAO) or Level 3 (32 CFR 170.23(a)). The sheet warns ${DUE_SOON_DAYS} days ahead.`,
  "Moving to the Compliance Workspace: on its Suppliers page choose Import a supplier list and pick this file. It reads the Supplier list sheet's CMMC columns (Supplier, What they supply, Information flowed, COTS, Level flowed down, CMMC status, CMMC Status Date, Latest affirmation, CMMC UIDs, Clause in the subcontract, Subcontract or PO, Awarded on, Checked on, Notes), shows each row before anything is saved, and leaves out any cell it cannot read with certainty. The quality columns stay in this file.",
  "General information, not legal advice or a certification. Not affiliated with ISO or DoD. Free template from https://marisstella.app/cmmc/approved-supplier-list-template",
];

function readMeSheet() {
  const rows = READ_ME.map((t, i) =>
    row(i + 1, [cell(`A${i + 1}`, t, i === 0 ? S.title : S.wrap)]),
  );
  const at = READ_ME.length + 2;
  rows.push(row(at, [cell(`A${at}`, "Columns of the Supplier list sheet", S.bold)]));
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
 * The workbook as bytes. `suppliers` (tests): rows keyed by COLUMNS keys (dates as Excel day numbers or
 * text). `cached` (default true) writes an empty cached result in every formula cell, so a reader that
 * does not calculate (the workspace's import) sees blank rows as blank; Excel and Sheets recalculate on
 * open. Tests pass false so LibreOffice calculates every cell. The published template is blank.
 */
export function buildSupplierListWorkbook({ suppliers = [], cached = true } = {}) {
  if (suppliers.length > SUPPLIER_ROWS) throw new Error(`at most ${SUPPLIER_ROWS} suppliers`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", listSheet(suppliers, cached)],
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
export function supplierListPage({ cite, sourcesList, cta, paidOn }) {
  const imported = COLUMNS.filter((x) => x.imported).map((x) => x.header);
  const faq = [
    {
      q: "Is there a free approved supplier list template in Excel?",
      a: `Yes: this workbook is free and needs no sign-up. A supplier list with ${COLUMNS.length} columns (who they are, what they supply, the approval and its basis, their quality certificate and its expiry, the re-evaluation date, and for defense work what each order sends them and their CMMC status), a check worked out on each row, and a Summary of what is overdue or not current.`,
    },
    {
      q: "What does ISO 9001 require for an approved supplier list?",
      a: "Clause 8.4 (control of externally provided processes, products and services) is where an auditor asks how you choose, evaluate and re-evaluate suppliers. In practice, auditors of machine shops ask to see the criteria, who is approved and why, a re-evaluation of performance (on-time delivery, rejects), and the record of those decisions. A list like this one is the usual way to show it. That is our reading, not the standard's text; you need your own copy of ISO 9001.",
    },
    {
      q: "What do I have to check before I send a supplier CUI or FCI?",
      a: "DFARS 252.204-7021 asks you to flow the CMMC level down to subcontracts that will process, store or transmit FCI or CUI (not to COTS purchases), and before award to make sure the supplier has a current CMMC status at that level. 32 CFR 170.23 sets the level: Level 1 (Self) for FCI only, at least Level 2 (Self) for CUI, Level 2 (C3PAO) for CUI when your prime contract asks for Level 2 (C3PAO) or Level 3. The sheet's Flow-down check names the first gap on each row.",
    },
    {
      q: "How long is a supplier's CMMC status current?",
      a: "Under the clause's definition: a Conditional status for 180 days from its date, a Final Level 1 (Self) for 1 year, a Final Level 2 or Level 3 for 3 years, and in every case only with an affirmation of continuous compliance not older than 1 year. The sheet's Current through column is the earlier of the two dates.",
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (EDATE, TODAY, IF, SEARCH, COUNTIF), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: SUPPLIER_LIST_PATH,
    kind: "faq",
    title: `Free approved supplier list template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free approved supplier list in Excel for machine shops: ISO 9001 approval and re-evaluation, plus CMMC flow-down per supplier, ready to import.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free approved supplier list template</h1>
<p class="lead">An approved supplier list (ASL) for a small machine shop, in Excel: one row per supplier with why they are
approved, their quality certificate and when to look at them again, the list a quality auditor asks for under clause 8.4
(${cite("iso-9001-2015", "ISO 9001:2015")}, control of externally provided processes, products and services). For defense
work, the same row keeps the CMMC flow-down record ${cite("dfars-7021", "DFARS 252.204-7021")} asks for: what each order
sends, the level flowed down, the supplier's CMMC status and whether it is current. No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${SUPPLIER_LIST_FILE}" download>Download the approved supplier list (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
<h2>What is in it</h2>
<ul>
  <li><strong>Supplier list:</strong> ${SUPPLIER_ROWS} supplier rows. The quality columns: approval status (Approved, Approved
  with conditions, Pending, Disqualified), the basis, the date, their quality certificate (ISO 9001, AS9100, Nadcap, ISO/IEC
  17025) and its expiry, and a re-evaluation interval in months. The CMMC columns: information flowed (CUI, FCI only or None),
  COTS, level flowed down, CMMC status, CMMC Status Date, latest affirmation, CMMC UIDs, the clause in the PO, the PO number,
  the award date and when you checked their status.</li>
  <li><strong>Four columns worked out:</strong> <em>Re-evaluate by</em>, <em>Approval check today</em> (not approved yet,
  disqualified, certificate expired, re-evaluation overdue or due within ${REEVAL_SOON_DAYS} days), <em>Current through</em>
  (the last day the supplier's CMMC status counts as current) and <em>Flow-down check today</em> (the first gap, or Ready).</li>
  <li><strong>Summary:</strong> suppliers on the list, approved, overdue for re-evaluation, sent FCI or CUI, ready, not current,
  the next status to lapse, and the first thing an auditor or prime would ask about.</li>
  <li><strong>Read me:</strong> how to fill it in, column by column.</li>
</ul>
<h2>What a quality auditor looks for</h2>
<p>Our reading, not the standard's text (ISO 9001 is copyrighted, so you need your own copy):</p>
<ul>
  <li><strong>Every supplier whose work goes into what you ship is on the list</strong>: material, outside processes such as
  heat treat and plating, outside machining, the calibration lab. Disqualified ones stay on it, marked so.</li>
  <li><strong>Why each one is approved</strong>: a certificate, a survey, a first article, a record of good deliveries, or the
  customer named them. Keep the certificate on file and watch its expiry date.</li>
  <li><strong>A re-evaluation you actually do</strong>, at an interval you set: on-time delivery, rejects, corrective actions
  raised against them. ISO 9001 sets no interval.</li>
  <li><strong>Your customer's flow-downs</strong>: a prime's purchase order terms often name approved sources for special
  processes; the Customer-directed source basis marks those.</li>
  <li><strong>For aerospace and defense parts, where each source sits</strong>: the maker or its authorized distributor, or a
  broker you vouch for. The free <a href="/counterfeit-parts-prevention">counterfeit parts register</a> keeps that order of
  sources, the suspect items and the 60-day report FAR 52.246-26 asks for.</li>
</ul>
<h2>What a prime or CMMC assessor looks for</h2>
<ul>
  <li><strong>What each order sends.</strong> The clause flows down only to subcontracts that will process, store or transmit
  FCI or CUI, and not to commercially available off-the-shelf purchases (252.204-7021(f)(1)). A bar stock order with no
  drawing is often None.</li>
  <li><strong>The right level.</strong> ${cite("cfr-170-23", "32 CFR 170.23")}: Level 1 (Self) when only FCI goes, at least
  Level 2 (Self) when CUI goes, Level 2 (C3PAO) when CUI goes and your prime contract asks for Level 2 (C3PAO) or Level 3.</li>
  <li><strong>A current status, checked before award.</strong> Conditional for 180 days, Final Level 1 for 1 year, Final Level 2
  or 3 for 3 years, each with an affirmation not older than a year. The sheet works out the date and warns ${DUE_SOON_DAYS}
  days ahead, and flags a status checked after the award.</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} keeps the supplier register beside the shop's SSP, POA&amp;M and ISO 9001 records: the level 32 CFR 170.23
suggests for each subcontract, the status's current-through date on the dashboard and in your own calendar, and the
register as a CSV for a prime's questionnaire. It reads this file: on the Suppliers page choose <strong>Import a supplier
list</strong> and pick the workbook. It reads the Supplier list sheet's CMMC columns (${imported.join(", ")}), shows every row
before anything is saved, and leaves out any cell it cannot read with certainty, so the register never shows a status
nobody recorded. The quality columns stay in your file. Level 1 suppliers (FCI only) are recorded on every plan, the free one included; a supplier that gets CUI or a Level 2
requirement needs a Level 2 plan${paidOn ? "" : " (not on sale yet)"}.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not legal advice or a certification. The clause, 32 CFR 170.23 and your prime contract
govern. Not affiliated with ISO or DoD.</p>
${sourcesList(["iso-9001-2015", "dfars-7021", "cfr-170-23"])}
${cta}`,
  };
}
