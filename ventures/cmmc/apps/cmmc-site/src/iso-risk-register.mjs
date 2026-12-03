// Free ISO 9001 risks and opportunities register (.xlsx), built with the site (nothing committed): the
// register a small machine shop keeps to show clause 6.1 of ISO 9001:2015 (actions to address risks and
// opportunities) and brings to the management review (9.3.2 e, the effectiveness of those actions). It is
// what apps/cmmc's ISO 9001 checklist asks for on 6.1 (src/shared/quality/iso9001.ts: "A risk and
// opportunity register with the actions taken and how their effect is checked") and carries what its
// AS9100D 8.1.1 row asks for (an owner, how likelihood and consequence are judged, the mitigation, who
// accepted what is left, a follow-up date).
//
// One record sheet and a Settings sheet:
// - "Register": one row per risk or opportunity, where it comes from (an issue under 4.1 or an
//   interested party under 4.2), likelihood and impact on a 1-5 scale, a worked-out Score and Rating, the
//   response, the action, owner and due date, the status, who accepted a risk left as it is, how the
//   action's effect was checked and with what result, when the row was last reviewed, and a Check naming
//   the first gap.
// - "Settings": the review interval and the two score thresholds. Every value is ours as a default,
//   stated as such: ISO 9001 sets no scale, threshold or interval, and asks for no formal method or
//   documented risk management process.
// A Summary counts what is open and says whether the register is ready for the management review; the
// Read me explains each column.
//
// ISO 9001:2015 is copyrighted: no text of it is quoted here or on the page, only clause numbers and the
// headings apps/cmmc already uses. No app import: the workspace keeps this file as evidence on its ISO 9001
// checklist's 6.1 row (Level 2 + Quality plan). test/iso-risk-register.test.mjs recalculates it in
// LibreOffice.
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { SHORT_NAME } from "./site.mjs";

export const IRR_PATH = "/iso-9001-risk-register-template";
export const IRR_FILE = "iso-9001-risk-register-template.xlsx";
export const REG_SHEET = "Register";
export const SETTINGS_SHEET = "Settings";
export const REG_ROWS = 300;
export const FIRST = 2;

/** The template's defaults (ours, not a rule of the standard): changed on the Settings sheet. */
export const DEFAULTS = { reviewMonths: 12, high: 15, medium: 8 };

export const TYPES = ["Risk", "Opportunity"];
export const RISK_RESPONSES = ["Reduce", "Avoid", "Share", "Accept"];
export const OPP_RESPONSES = ["Pursue", "Do not pursue"];
export const RESPONSES = [...RISK_RESPONSES, ...OPP_RESPONSES];
/** Responses that need no action of their own (a decision is the record). */
export const NO_ACTION = ["Accept", "Do not pursue"];
export const STATUSES = ["Open", "In progress", "Action done", "Closed"];
export const EFFECTIVE = ["Yes", "No", "Not yet"];
export const RATINGS = ["High", "Medium", "Low"];

const letter = (i) => String.fromCharCode(65 + i);

// ---- Settings ----

/** Settings rows: [key, label, default]. Row n+2 holds entry n; the value is in column B. */
export const SETTINGS_ROWS = [
  ["reviewMonths", "Review each row at least every (months)", DEFAULTS.reviewMonths],
  ["high", "Rate High from a score of", DEFAULTS.high],
  ["medium", "Rate Medium from a score of (below it is Low)", DEFAULTS.medium],
];
export const SET = Object.fromEntries(
  SETTINGS_ROWS.map(([k], i) => [k, `'${SETTINGS_SHEET}'!$B$${i + 2}`]),
);

function settingsSheet() {
  const rows = [
    row(1, [cell("A1", "Settings: your review interval and rating thresholds", S.title)]),
    ...SETTINGS_ROWS.map(([, label, v], i) =>
      row(i + 2, [cell(`A${i + 2}`, label, S.bold), cell(`B${i + 2}`, v, S.input)]),
    ),
  ];
  const n = SETTINGS_ROWS.length + 3;
  rows.push(
    row(n, [
      cell(
        `A${n}`,
        "Score = likelihood x impact, each 1 to 5, so 1 to 25. The interval and thresholds filled in are our defaults, not a rule: ISO 9001 sets no scale, threshold or review interval. Set them to what your quality manual or procedure says, and every Rating, Check and the Summary follow.",
        S.note,
      ),
    ]),
  );
  return sheetXml(
    rows,
    `<col min="1" max="1" width="50" customWidth="1"/><col min="2" max="2" width="12" customWidth="1"/>`,
    "",
    {
      validation: `<dataValidations count="1"><dataValidation type="whole" operator="between" allowBlank="0" showErrorMessage="1" errorTitle="Number" error="Enter a whole number from 1 to 25." sqref="B2:B${SETTINGS_ROWS.length + 1}"><formula1>1</formula1><formula2>25</formula2></dataValidation></dataValidations>`,
    },
  );
}

// ---- columns ----

/** Register columns. `calc`: worked out; `check`: the row's Check; `scale`: a 1-5 input. */
export const COLUMNS = [
  {
    key: "id",
    header: "ID",
    width: 8,
    about: "A short number you choose, such as R-01 for a risk or O-01 for an opportunity.",
  },
  {
    key: "type",
    header: "Type",
    width: 12,
    list: TYPES,
    about:
      "Risk (something that could hurt conformity or customer satisfaction) or Opportunity (something that could improve them).",
  },
  {
    key: "process",
    header: "Process or area",
    width: 16,
    wrap: true,
    about:
      "Where it sits: quoting and contract review, purchasing, machining, inspection, shipping, people, equipment.",
  },
  {
    key: "source",
    header: "Where it comes from",
    width: 24,
    wrap: true,
    about:
      "The issue (clause 4.1) or interested party need (4.2) behind it: one customer is 60% of sales; a new AS9100 flow-down; the only CMM programmer retires next year.",
  },
  {
    key: "what",
    header: "What could happen",
    width: 32,
    wrap: true,
    about:
      "In a sentence: late deliveries if the 5-axis goes down; scrap from a supplier's mislabeled bar stock; a new medical customer if we add passivation.",
  },
  {
    key: "likelihood",
    header: "Likelihood (1-5)",
    width: 10,
    scale: true,
    about: "1 (rare) to 5 (almost certain), as things stand today.",
  },
  {
    key: "impact",
    header: "Impact (1-5)",
    width: 9,
    scale: true,
    about:
      "1 (minor) to 5 (severe): for a risk, how bad for product conformity, delivery or customers; for an opportunity, how much it would gain.",
  },
  {
    key: "score",
    header: "Score",
    width: 7,
    calc: true,
    int: true,
    about: "Worked out: likelihood x impact, 1 to 25.",
  },
  {
    key: "rating",
    header: "Rating",
    width: 9,
    calc: true,
    about: `Worked out: High from ${DEFAULTS.high}, Medium from ${DEFAULTS.medium}, Low below (thresholds on Settings, our defaults).`,
  },
  {
    key: "response",
    header: "Response",
    width: 13,
    list: RESPONSES,
    about:
      "For a risk: Reduce (lower the likelihood or impact), Avoid (stop the activity), Share (insurance, a second source, the customer) or Accept (an informed decision to live with it). For an opportunity: Pursue or Do not pursue.",
  },
  {
    key: "action",
    header: "Action",
    width: 30,
    wrap: true,
    about:
      "What you will do, in proportion to the score: qualify a second bar supplier; cross-train a second programmer. Not needed for Accept or Do not pursue; say why in Notes.",
  },
  { key: "owner", header: "Owner", width: 15, about: "One person who sees it through." },
  {
    key: "due",
    header: "Due",
    width: 12,
    date: true,
    about: "When the action should be done. A High row still open needs one.",
  },
  {
    key: "status",
    header: "Status",
    width: 12,
    list: STATUSES,
    about:
      "Open, In progress, Action done (finished, effect not yet checked or being checked) or Closed.",
  },
  {
    key: "acceptedBy",
    header: "Accepted by",
    width: 15,
    about:
      "For a risk you Accept: who decided, by name. An auditor asks who accepted what is left.",
  },
  {
    key: "evidence",
    header: "How the effect was checked",
    width: 28,
    wrap: true,
    about:
      "What shows the action worked (clause 6.1.2 asks you to evaluate it): six months of on-time receipts from the second supplier; the new programmer ran the CMM alone for a month.",
  },
  {
    key: "effective",
    header: "Effective?",
    width: 10,
    list: EFFECTIVE,
    about: "Yes, No (plan another action) or Not yet (too early to tell).",
  },
  {
    key: "reviewed",
    header: "Last reviewed",
    width: 12,
    date: true,
    about:
      "The date this row was last looked at; the Check asks again after the Settings interval.",
  },
  {
    key: "check",
    header: "Check",
    width: 32,
    check: true,
    about: "Worked out: the first gap on the row, or In order.",
  },
  { key: "notes", header: "Notes", width: 26, wrap: true, about: "Anything else." },
];

export const COL = Object.fromEntries(COLUMNS.map((c, i) => [c.key, letter(i)]));

export const TEXT = {
  noType: "Choose Risk or Opportunity",
  noWhat: "Describe what could happen",
  noRating: "Rate likelihood and impact 1 to 5",
  noOwner: "Name an owner",
  noResponse: "Choose a response",
  mismatch: "That response is for the other type",
  noAction: "Describe the action",
  noStatus: "Choose a status",
  noAcceptor: "Accepted: name who accepted it",
  highNoDue: "High: set a due date",
  overdue: "Action overdue",
  notEffective: "Not effective: plan another action",
  checkEffect: "Done: check whether it worked",
  neverReviewed: "Never reviewed: enter the date",
  review: "Review due",
  inOrder: "In order",
};

function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

const chain = (pairs, last) =>
  pairs.reduceRight((acc, [cond, text]) => `IF(${cond},"${text}",${acc})`, `"${last}"`);
const anyOf = (ref, list) => `OR(${list.map((v) => `${ref}="${v}"`).join(",")})`;
const scaleOk = (ref) => `AND(ISNUMBER(${ref}),${ref}>=1,${ref}<=5,INT(${ref})=${ref})`;

export function scoreFormula(r) {
  const c = (k) => `${COL[k]}${r}`;
  return `IF(AND(${scaleOk(c("likelihood"))},${scaleOk(c("impact"))}),${c("likelihood")}*${c("impact")},"")`;
}

export function ratingFormula(r) {
  const s = `${COL.score}${r}`;
  return `IF(ISNUMBER(${s}),IF(${s}>=${SET.high},"High",IF(${s}>=${SET.medium},"Medium","Low")),"")`;
}

export function checkFormula(r) {
  const c = (k) => `${COL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const st = c("status");
  const resp = c("response");
  const active = `OR(${st}="Open",${st}="In progress")`;
  const finished = `OR(${st}="Action done",${st}="Closed")`;
  const needsAction = `NOT(${anyOf(resp, NO_ACTION)})`;
  const body = chain(
    [
      [`NOT(${anyOf(c("type"), TYPES)})`, TEXT.noType],
      [blank("what"), TEXT.noWhat],
      [`NOT(ISNUMBER(${c("score")}))`, TEXT.noRating],
      [blank("owner"), TEXT.noOwner],
      [blank("response"), TEXT.noResponse],
      [
        `OR(AND(${c("type")}="Risk",${anyOf(resp, OPP_RESPONSES)}),AND(${c("type")}="Opportunity",${anyOf(resp, RISK_RESPONSES)}))`,
        TEXT.mismatch,
      ],
      [`AND(${needsAction},${blank("action")})`, TEXT.noAction],
      [blank("status"), TEXT.noStatus],
      [`AND(${resp}="Accept",${blank("acceptedBy")})`, TEXT.noAcceptor],
      [
        `AND(${needsAction},${active},${c("rating")}="High",NOT(ISNUMBER(${c("due")})))`,
        TEXT.highNoDue,
      ],
      [`AND(${needsAction},${active},ISNUMBER(${c("due")}),${c("due")}<TODAY())`, TEXT.overdue],
      [`AND(${needsAction},${finished},${c("effective")}="No")`, TEXT.notEffective],
      [
        `AND(${needsAction},${finished},OR(${c("effective")}<>"Yes",${blank("evidence")}))`,
        TEXT.checkEffect,
      ],
      [`NOT(ISNUMBER(${c("reviewed")}))`, TEXT.neverReviewed],
      [`EDATE(${c("reviewed")},${SET.reviewMonths})<=TODAY()`, TEXT.review],
    ],
    TEXT.inOrder,
  );
  return `IF(AND(${blank("id")},${blank("type")},${blank("what")}),"",${body})`;
}

const FORMULAS = new Map([
  ["score", scoreFormula],
  ["rating", ratingFormula],
  ["check", checkFormula],
]);

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
}

function registerSheet(rowsIn, cached) {
  const last = FIRST + REG_ROWS - 1;
  const rows = [
    row(
      1,
      COLUMNS.map((c, i) => cell(`${letter(i)}1`, c.header, S.head)),
    ),
  ];
  for (let n = 0; n < REG_ROWS; n++) {
    const r = FIRST + n;
    const own = rowsIn[n] ?? {};
    rows.push(
      row(
        r,
        COLUMNS.map((col, i) => {
          const ref = `${letter(i)}${r}`;
          if (col.check || col.calc)
            return fcell(ref, FORMULAS.get(col.key)(r), col.int ? S.int : S.wrap, cached);
          const style = col.date ? S.inputDate : col.wrap ? S.inputWrap : S.input;
          return cell(ref, own[col.key] ?? "", style);
        }),
      ),
    );
  }
  const span = (i) => `${letter(i)}${FIRST}:${letter(i)}${last}`;
  const of = (pred) =>
    COLUMNS.map((c, i) => (pred(c) ? span(i) : null))
      .filter(Boolean)
      .join(" ");
  const v = [
    ...COLUMNS.flatMap((c, i) => (c.list ? [listValidation(c.list, span(i), c.header)] : [])),
    `<dataValidation type="whole" operator="between" allowBlank="1" showErrorMessage="1" errorTitle="1 to 5" error="Enter a whole number from 1 to 5." sqref="${of((c) => c.scale)}"><formula1>1</formula1><formula2>5</formula2></dataValidation>`,
    `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Date" error="Enter a date, such as 2026-03-15." sqref="${of((c) => c.date)}"><formula1>1</formula1></dataValidation>`,
  ];
  const cols = COLUMNS.map(
    (c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`,
  ).join("");
  return sheetXml(
    rows,
    cols,
    `<pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/>`,
    {
      autoFilter: `A1:${letter(COLUMNS.length - 1)}${last}`,
      validation: `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`,
    },
  );
}

// ---- Summary ----

const rr = (k) => `'${REG_SHEET}'!$${COL[k]}$${FIRST}:$${COL[k]}$${FIRST + REG_ROWS - 1}`;

/** Summary lines: [key, label, value or formula, style]. */
export function summaryLines() {
  const keys = [];
  const ref = (k) => {
    const i = keys.indexOf(k);
    if (i < 0) throw new Error(`summary has no ${k} above it`);
    return `B${i + 1}`;
  };
  const lines = [];
  const add = (key, label, value, style) => {
    keys.push(key);
    lines.push([key, label, value, style]);
  };
  const cc = (t) => `COUNTIF(${rr("check")},"${t}")`;
  // Open or in progress, with a response that needs an action (not Accept or Do not pursue).
  const activeOf = (crit) =>
    ["Open", "In progress"]
      .map(
        (st) =>
          `COUNTIFS(${crit},${rr("status")},"${st}",${NO_ACTION.map((n) => `${rr("response")},"<>${n}"`).join(",")})`,
      )
      .join("+");
  add("title", "Risks and opportunities: summary", "", S.title);
  add("today", "Today", { f: "TODAY()" }, S.date);
  add("rows", "Rows listed", { f: `COUNTIF(${rr("check")},"?*")` }, S.int);
  add("risks", "Risks", { f: `COUNTIF(${rr("type")},"Risk")` }, S.int);
  add("opps", "Opportunities", { f: `COUNTIF(${rr("type")},"Opportunity")` }, S.int);
  add(
    "highOpen",
    "High rated actions open or in progress",
    { f: activeOf(`${rr("rating")},"High"`) },
    S.int,
  );
  add("overdue", "Actions overdue", { f: cc(TEXT.overdue) }, S.int);
  add("toCheck", "Actions done, effect not yet checked", { f: cc(TEXT.checkEffect) }, S.int);
  add(
    "effective",
    "Actions checked and effective",
    { f: `COUNTIF(${rr("effective")},"Yes")` },
    S.int,
  );
  add("notEffective", "Actions found not effective", { f: cc(TEXT.notEffective) }, S.int);
  add("accepted", "Risks accepted", { f: `COUNTIF(${rr("response")},"Accept")` }, S.int);
  add(
    "reviewDue",
    "Rows due for review or never reviewed",
    { f: `${cc(TEXT.review)}+${cc(TEXT.neverReviewed)}` },
    S.int,
  );
  add(
    "lastReview",
    "Last row reviewed on",
    { f: `IF(MAX(${rr("reviewed")})=0,"None recorded",MAX(${rr("reviewed")}))` },
    S.date,
  );
  add(
    "incomplete",
    "Rows with a gap to fill in",
    {
      f: `${ref("rows")}-${[TEXT.inOrder, TEXT.overdue, TEXT.checkEffect, TEXT.notEffective, TEXT.review].map(cc).join("-")}`,
    },
    S.int,
  );
  const R = ref;
  add(
    "verdict",
    "Ready for the management review?",
    {
      f: `IF(${R("rows")}=0,"Empty: list your risks and opportunities first",IF(${R("opps")}=0,"No opportunities listed: 6.1 covers both",IF(${R("incomplete")}>0,"Fill in the rows the Check flags",IF(${R("highOpen")}>0,IF(${R("overdue")}>0,"High rated actions still open, some overdue","Yes, with High rated actions still open: say when they finish"),IF(${R("overdue")}>0,"Actions overdue: bring new dates",IF(${R("notEffective")}>0,"Actions found not effective: bring the next action",IF(${R("toCheck")}>0,"Check the effect of finished actions first",IF(${R("reviewDue")}>0,"Review the rows that are due","Yes"))))))))`,
    },
    S.bold,
  );
  add("gap", "", "", S.text);
  add(
    "note",
    "Evidence for ISO 9001:2015 clause 6.1 (actions to address risks and opportunities) and the management review input on their effectiveness (9.3.2 e). The 1-5 scale, the thresholds and the review interval are our defaults, set on the Settings sheet; ISO 9001 sets none of them. General information, not a certification. Not affiliated with ISO.",
    "",
    S.note,
  );
  return lines;
}
export const SUMMARY = Object.fromEntries(summaryLines().map(([k], i) => [k, `B${i + 1}`]));

function summarySheet() {
  const rows = summaryLines().map(([, label, value, style], i) =>
    row(i + 1, [
      cell(`A${i + 1}`, label, i === 0 ? S.title : style === S.note ? S.note : S.bold),
      cell(`B${i + 1}`, value, style === S.note || i === 0 ? S.text : style),
    ]),
  );
  return sheetXml(
    rows,
    `<col min="1" max="1" width="44" customWidth="1"/><col min="2" max="2" width="70" customWidth="1"/>`,
    "",
    {},
  );
}

// ---- Read me ----

export const READ_ME = [
  "Risks and opportunities register: how to use it",
  "Evidence for ISO 9001:2015 clause 6.1, actions to address risks and opportunities, and for the management review input on how effective those actions were (9.3.2 e). Shaded cells are yours; Score, Rating and Check are worked out as you type.",
  "ISO 9001 does not ask for a register in this form, a scoring scale or a formal risk management method (its Annex A.4 says so). It asks that you work out the risks and opportunities that matter for your quality system, plan actions in proportion to them, and check that the actions worked. A register like this is the usual way a small shop shows an auditor it did.",
  "Where to look: the issues you listed for clause 4.1 (a customer that is most of your sales, an ageing machine, a tight labour market) and the needs of the interested parties under 4.2 (customers' flow-downs, a registrar, suppliers). Each worth acting on becomes a row. Opportunities count too: a new certification, a process you could bring in house, a market a customer opened up.",
  `Rate likelihood and impact from 1 to 5. Score is the product; Rating is High from ${DEFAULTS.high}, Medium from ${DEFAULTS.medium}, Low below, our defaults on the Settings sheet. Choose a response that fits the type: Reduce, Avoid, Share or Accept for a risk; Pursue or Do not pursue for an opportunity. An accepted risk names who accepted it.`,
  `When an action is finished, set the status to Action done, then record how you checked its effect and whether it worked. The Check keeps asking until Effective? is Yes with the evidence written in, or flags it if the answer is No. Every row is reviewed again after ${DEFAULTS.reviewMonths} months (Settings).`,
  "Building to AS9100D? Its clause 8.1.1 adds operational risk management to the same register: delivery and product risks, how likelihood and consequence are judged, the mitigation, who accepted what is left, and a follow-up. Add the critical items and special requirements from contract review as rows.",
  `Moving to ${SHORT_NAME}: on the Level 2 + Quality plan, attach this file to the 6.1 row of the ISO 9001 checklist (and 8.1.1 if you track AS9100D). Files are hashed with SHA-256 as they arrive, so you can show which version the auditor saw.`,
  "General information, not a certification or legal advice. Your registrar decides what your quality system needs. Not affiliated with ISO. Free template from https://marisstella.app/cmmc/iso-9001-risk-register-template",
];

function readMeSheet() {
  const rows = READ_ME.map((t, i) =>
    row(i + 1, [cell(`A${i + 1}`, t, i === 0 ? S.title : S.wrap)]),
  );
  let at = READ_ME.length + 2;
  rows.push(row(at, [cell(`A${at}`, `Columns of the ${REG_SHEET} sheet`, S.bold)]));
  for (const c of COLUMNS) {
    at += 1;
    rows.push(row(at, [cell(`A${at}`, `${c.header}: ${c.about}`, S.wrap)]));
  }
  return sheetXml(rows, `<col min="1" max="1" width="140" customWidth="1"/>`, "", {});
}

export const SHEETS = [REG_SHEET, SETTINGS_SHEET, "Summary", "Read me"];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${xml(`'${REG_SHEET}'!$A$1:$${letter(COLUMNS.length - 1)}$${FIRST + REG_ROWS - 1}`)}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `rows` (tests): register rows keyed by column keys (dates as Excel day
 * numbers). `cached` (default true) writes an empty cached result in every formula cell; tests pass
 * false so LibreOffice calculates every cell. The published template is blank.
 */
export function buildIsoRiskWorkbook({ rows = [], cached = true } = {}) {
  if (rows.length > REG_ROWS) throw new Error(`at most ${REG_ROWS} rows`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", registerSheet(rows, cached)],
    ["xl/worksheets/sheet2.xml", settingsSheet()],
    ["xl/worksheets/sheet3.xml", summarySheet()],
    ["xl/worksheets/sheet4.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/** Worked examples for a machine shop: [type, process, source, what, L, I, response, action]. */
export const EXAMPLES = [
  [
    "Risk",
    "Customers",
    "One customer is most of the year's sales (4.1)",
    "A lost program cuts revenue by half",
    3,
    5,
    "Reduce",
    "Quote two new customers a month in another industry",
  ],
  [
    "Risk",
    "Machining",
    "The 5-axis is the only machine that runs the aerospace parts (4.1)",
    "A spindle failure stops deliveries for weeks",
    2,
    5,
    "Share",
    "Line up an outside shop qualified on the same parts",
  ],
  [
    "Risk",
    "Purchasing",
    "Customers flow down material certs (4.2)",
    "Bar stock with the wrong cert reaches the floor",
    3,
    4,
    "Reduce",
    "Check each cert against the PO at receiving",
  ],
  [
    "Risk",
    "People",
    "One person programs the CMM (4.1)",
    "Inspection stalls if they leave",
    3,
    4,
    "Reduce",
    "Cross-train a second inspector",
  ],
  [
    "Opportunity",
    "Processes",
    "Two customers asked for passivated parts (4.2)",
    "Bring passivation in house and cut lead time",
    3,
    3,
    "Pursue",
    "Price a passivation line against a year of outside invoices",
  ],
  [
    "Risk",
    "Facilities",
    "The shop floods in a heavy storm, once in ten years (4.1)",
    "Damage to the inspection room",
    1,
    3,
    "Accept",
    "",
  ],
];

/**
 * @param {{ cite: (id: string, text?: string) => string, sourcesList: (ids: string[]) => string,
 *   cta: string, paidOn: boolean }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function isoRiskRegisterPage({ cite, sourcesList, cta, paidOn }) {
  const rate = (s) => (s >= DEFAULTS.high ? "High" : s >= DEFAULTS.medium ? "Medium" : "Low");
  const faq = [
    {
      q: "Does ISO 9001 require a risk register?",
      a: "No. Clause 6.1 asks you to determine the risks and opportunities that matter for your quality system, plan actions to address them and evaluate whether those actions worked, and the standard's Annex A.4 says no formal risk management method or documented risk management process is required. A register is simply the easiest way to show an auditor that you did it, and most small shops keep one.",
    },
    {
      q: "Is there a free ISO 9001 risk register template in Excel?",
      a: `Yes: this workbook is free and needs no sign-up. ${REG_ROWS} rows for risks and opportunities, each with where it comes from, likelihood and impact from 1 to 5, a worked-out score and rating, the response, action, owner and due date, who accepted a risk left as it is, how the action's effect was checked, and a Check that names the first gap. A Summary says whether the register is ready for the management review.`,
    },
    {
      q: "What risks should a small machine shop put on it?",
      a: "The ones that could hurt product conformity, on-time delivery or customer satisfaction: a customer who is most of your sales, a machine nothing else can replace, one person who knows a critical process, a supplier whose certs you cannot trust, a flow-down you cannot yet meet. The examples on this page are a starting point, not a list to copy.",
    },
    {
      q: "Why put opportunities on a risk register?",
      a: "Because clause 6.1 covers both, and an auditor who sees only risks will ask where the opportunities are. A new certification, a process you could bring in house or a market a customer opened up are typical rows; the response is Pursue or Do not pursue.",
    },
    {
      q: "How do I show that an action was effective?",
      a: "Write what you looked at after the action was done and what it showed: six months of on-time receipts from the second supplier, no cert mix-ups since receiving started checking. Set Effective? to Yes, No or Not yet. Clause 9.3.2 e brings the same question to the management review, so the Summary counts them.",
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, AND, OR, COUNTIF, COUNTIFS, EDATE, TODAY), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: IRR_PATH,
    kind: "faq",
    title: `Free ISO 9001 risk register template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free ISO 9001 risks and opportunities register in Excel for clause 6.1: 1-5 scoring, actions, owners, effectiveness checks and a management review summary.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free ISO 9001 risk register template</h1>
<p class="lead">A risks and opportunities register for a small shop, in Excel: each risk or opportunity with where it comes
from, likelihood and impact scored 1 to 5, the response and action, an owner and due date, and how you checked the action
worked. It is the record for clause 6.1 of ${cite("iso-9001-2015", "ISO 9001:2015")} (actions to address risks and
opportunities) and the management review input on their effectiveness (9.3.2 e). No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${IRR_FILE}" download>Download the risk register template (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
<h2>What is in it</h2>
<ul>
  <li><strong>Register:</strong> ${REG_ROWS} rows: ID, risk or opportunity, process, where it comes from (an issue under 4.1
  or an interested party under 4.2), what could happen, likelihood and impact (1 to 5), a worked-out <em>Score</em> and
  <em>Rating</em>, response, action, owner, due date, status, who accepted a risk, how the effect was checked, whether it was
  effective, and when the row was last reviewed. A <em>Check</em> column names the first gap or says In order.</li>
  <li><strong>Settings:</strong> the review interval (every ${DEFAULTS.reviewMonths} months) and the score at which a row
  rates High (${DEFAULTS.high}) or Medium (${DEFAULTS.medium}). Our defaults, not a rule: ISO 9001 sets no scale, threshold or
  interval.</li>
  <li><strong>Summary:</strong> risks and opportunities listed, High rated rows still open, overdue actions, finished actions
  whose effect is not yet checked, actions found effective and not, accepted risks, rows due for review, and
  <em>Ready for the management review?</em>, which names the first thing still to do.</li>
  <li><strong>Read me:</strong> how to fill it in, column by column.</li>
</ul>
<h2>Example rows for a machine shop</h2>
<p>A starting point, not a list to copy: your own issues and customers decide the rows. Scores use the template's 1 to 5
scale and default thresholds.</p>
<table>
<thead><tr><th>Type</th><th>Where it comes from</th><th>What could happen</th><th>Score</th><th>Response and action</th></tr></thead>
<tbody>
${EXAMPLES.map(([type, , source, what, l, i, resp, action]) => `<tr><td>${type}</td><td>${xml(source)}</td><td>${xml(what)}</td><td>${l} x ${i} = ${l * i} (${rate(l * i)})</td><td>${resp}${action ? `: ${xml(action)}` : ", by a named manager"}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>What the Check asks for</h2>
<ul>
  <li><strong>A complete row:</strong> type, what could happen, a 1 to 5 rating for both, an owner, a response that fits the
  type (Reduce, Avoid, Share or Accept for a risk; Pursue or Do not pursue for an opportunity) and an action unless the
  response is Accept or Do not pursue.</li>
  <li><strong>A name on accepted risks.</strong> Someone with the authority decided to live with it, and an auditor (and
  AS9100D 8.1.1) asks who.</li>
  <li><strong>A due date on High rows</strong> still open, and a flag once it has passed.</li>
  <li><strong>Proof the action worked.</strong> A finished action stays flagged until <em>Effective?</em> is Yes with the
  evidence written in; No asks for the next action. Clause 6.1.2 asks you to evaluate the effectiveness of the actions, and
  this is where the evaluation is written down.</li>
  <li><strong>A review date</strong> no older than the Settings interval.</li>
</ul>
<h2>What auditors often find</h2>
<p>Our reading, not a rule:</p>
<ul>
  <li><strong>A register written once for certification</strong> and not touched since: no row reviewed in a year, the
  same scores as on day one.</li>
  <li><strong>Only risks.</strong> Clause 6.1 is about opportunities too.</li>
  <li><strong>Actions with no follow-up.</strong> "Cross-train a second programmer" marked done with nothing to show the
  second programmer can run the job.</li>
  <li><strong>Rows nobody can trace</strong> to the context and interested parties the shop listed for 4.1 and 4.2.</li>
</ul>
<h2>Keeping it in the workspace</h2>
<p>${SHORT_NAME}'s ISO 9001 checklist has a row for clause 6.1 that asks for exactly this register: attach the workbook
there and it is hashed with SHA-256 as it arrives, beside the internal audits, corrective actions and
<a href="/iso-9001-management-review-template">management review</a> records on the same plan, with
<a href="/iso-9001-quality-objectives-template">quality objectives</a> (6.2) next to it. The CMMC side has its own
<a href="/cmmc-risk-assessment-template">risk assessment template</a> for NIST SP 800-171 3.11.1, and one shop's IT risks
often belong on both. The ISO 9001 checklist needs the Level 2 + Quality plan${paidOn ? "" : " (not on sale yet)"}.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not a certification or legal advice. Your registrar decides what your quality system needs. Not affiliated with ISO.</p>
${sourcesList(["iso-9001-2015"])}
${cta}`,
  };
}
