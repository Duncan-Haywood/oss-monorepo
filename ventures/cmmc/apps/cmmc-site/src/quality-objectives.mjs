// Free ISO 9001 quality objectives template (.xlsx), built with the site (nothing committed): the register
// a small machine shop keeps for clause 6.2 (quality objectives) and brings to the management review
// (9.3.2 c 2), worked out the way apps/cmmc's Objectives register works it out
// (src/shared/quality-objectives.ts): each objective with how it is measured, its unit, an "at least" or
// "at most" target, an owner, a first month and a retired date; one result per objective per month; a
// month met when the result is at or past the target; the ended months with no result counted as missing,
// never as met or missed; and two misses in consecutive months flagged for a corrective action
// (MISSED_RUN_FOR_CA). The Results sheet's first eight columns are the app's objectivesCsv export columns,
// in its order and words; test/quality-objectives.test.mjs reads them and the validation messages from the
// app's source, so they cannot drift apart.
//
// ISO 9001:2015 is copyrighted: no text of it is quoted here or on the page, only clause numbers. The
// example objectives are the measures the app's own feeds use (FEED_DEFAULTS) plus two typed in; their
// targets are examples, labelled as such, not benchmarks.
//
// No app import: the workspace keeps the register itself (several objectives fill their months from the
// NCR log, the gauge list and the receiving log), so a shop moving over types its objectives once and keeps
// this file as the earlier record. test/quality-objectives.test.mjs recalculates it in LibreOffice.
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { SHORT_NAME } from "./site.mjs";

export const QO_PATH = "/iso-9001-quality-objectives-template";
export const QO_FILE = "iso-9001-quality-objectives-template.xlsx";
export const OBJ_SHEET = "Objectives";
export const RES_SHEET = "Results";
/** Objective rows (apps/cmmc MAX_OBJECTIVES_PER_ORG). */
export const OBJECTIVE_ROWS = 50;
/** Result rows: 50 objectives for two years, or six objectives for over sixteen. */
export const RESULT_ROWS = 1200;
/** Misses in consecutive months that call for a corrective action (apps/cmmc MISSED_RUN_FOR_CA). */
export const MISSED_RUN = 2;
export const DIRECTIONS = ["at least", "at most"];

// Two extra cell styles on top of the shared sheet: a month shown as 2026-03, plain and as an input.
const MONTH_FMT = 164;
const XF_MONTH = `<xf numFmtId="${MONTH_FMT}" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" horizontal="left"/></xf>`;
const XF_INPUT_MONTH = `<xf numFmtId="${MONTH_FMT}" fontId="0" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="top" horizontal="left"/></xf>`;
export const QO_STYLES = STYLES.replace(
  "<fonts ",
  `<numFmts count="1"><numFmt numFmtId="${MONTH_FMT}" formatCode="yyyy\\-mm"/></numFmts><fonts `,
)
  .replace('<cellXfs count="14">', '<cellXfs count="16">')
  .replace("</cellXfs>", `${XF_MONTH}${XF_INPUT_MONTH}</cellXfs>`);
const M = { month: 14, inputMonth: 15 };
/** A plain number with up to four decimals (results such as 97.5 or 1250). */
const NUM = S.input;

/** Messages, in apps/cmmc validateObjective / validateResult wording where the app has one. */
export const MSG = {
  name: "Give the objective a name.",
  measure: "Say how the objective is measured.",
  direction: "Say whether the target is a floor (at least) or a ceiling (at most).",
  target: "Give the target as a number.",
  start: "Give the first month as YYYY-MM.",
  retiredDate: "Give the retired date as a calendar date (YYYY-MM-DD).",
  retiredEarly: "An objective cannot be retired before its first month.",
  duplicate: "Another objective has this name: results cannot tell them apart.",
  resObjective: "Pick an objective named on the Objectives sheet.",
  resMonth: "Give the month as YYYY-MM.",
  resFuture: "A result can only be recorded for a month that has started.",
  resEarly: "This month is before the objective's first month.",
  resValue: "Give the result as a number.",
  resDuplicate: "Another row has this objective and month: keep one.",
};
/** Worked-out state of a valid result row. */
export const RESULT = { met: "Met", missed: "Missed" };
/** Worked-out standing of an objective, in the order the Check tests them after the fixes. */
export const STANDING = {
  retired: "Retired",
  run: `Missed ${MISSED_RUN} months running: open a corrective action`,
  missing: "ended month(s) with no result",
  none: "No results yet",
  met: "Met the target in the latest month",
  short: "Short of the target in the latest month",
};

// ---- columns ----

export const OBJ_COLUMNS = [
  { key: "n", header: "#", width: 5, about: "Worked out: the objective's number." },
  {
    key: "title",
    header: "Objective",
    width: 30,
    about:
      "A short name, used to pick it on the Results sheet: On-time delivery, Customer returns, Scrap cost.",
  },
  {
    key: "measure",
    header: "Measure",
    width: 44,
    about:
      "How the figure is worked out, e.g. orders shipped on or before the promised date / orders shipped.",
  },
  {
    key: "unit",
    header: "Unit",
    width: 9,
    about: "What the figure is in: %, ppm, NCRs, pieces, days.",
  },
  {
    key: "direction",
    header: "Target is",
    width: 11,
    about: `${DIRECTIONS[0]} (a floor, such as on-time delivery) or ${DIRECTIONS[1]} (a ceiling, such as returns).`,
  },
  { key: "target", header: "Target", width: 10, about: "The number to meet, in the unit." },
  { key: "owner", header: "Owner", width: 16, about: "One person's name or role." },
  {
    key: "start",
    header: "First month",
    width: 12,
    about: "The first month a result is expected, as 2026-01.",
  },
  {
    key: "retired",
    header: "Retired on",
    width: 12,
    about: "The day it stopped being tracked; its results stay on the record. Blank while in use.",
  },
  {
    key: "targetText",
    header: "Target as written",
    width: 18,
    about: "Worked out: the target as the minutes write it, e.g. at least 95%.",
  },
  {
    key: "recorded",
    header: "Months recorded",
    width: 10,
    about: "Worked out: months with a valid result on the Results sheet.",
  },
  {
    key: "met",
    header: "Months met",
    width: 9,
    about: "Worked out: of those, months at or past the target.",
  },
  {
    key: "missing",
    header: "Ended months with no result",
    width: 12,
    about:
      "Worked out: months from the first month to last month (or to retirement) with no result. A gap is a gap, never a miss.",
  },
  {
    key: "latestMonth",
    header: "Latest month",
    width: 10,
    about: "Worked out: the latest month with a result.",
  },
  { key: "latest", header: "Latest result", width: 10, about: "Worked out: that month's result." },
  {
    key: "check",
    header: "Check",
    width: 46,
    about: `Worked out: what to fix first, else the standing: ${Object.values(STANDING).join("; ")}.`,
  },
  // Hidden helpers the formulas read.
  { key: "startNo", header: "First month no.", width: 8, hidden: true },
  { key: "endNo", header: "Last month counted no.", width: 8, hidden: true },
  { key: "latestNo", header: "Latest month no.", width: 8, hidden: true },
  { key: "state", header: "State", width: 8, hidden: true },
];

export const RES_COLUMNS = [
  {
    key: "objective",
    header: "Objective",
    width: 30,
    about: "Pick it from the list: the names on the Objectives sheet.",
  },
  { key: "measure", header: "Measure", width: 36, about: "Worked out from the Objectives sheet." },
  { key: "target", header: "Target", width: 16, about: "Worked out: the target as written." },
  { key: "owner", header: "Owner", width: 14, about: "Worked out from the Objectives sheet." },
  { key: "month", header: "Month", width: 10, about: "The month the figure is for, as 2026-03." },
  {
    key: "value",
    header: "Result",
    width: 10,
    about: "The month's figure, in the objective's unit.",
  },
  { key: "metTarget", header: "Met target", width: 8, about: "Worked out: yes or no." },
  {
    key: "note",
    header: "Note",
    width: 44,
    about: "What happened, for a miss especially: the late jobs, the supplier, the machine down.",
  },
  {
    key: "check",
    header: "Check",
    width: 36,
    about: `Worked out: what to fix, else ${RESULT.met} or ${RESULT.missed}. Only ${RESULT.met} and ${RESULT.missed} rows count.`,
  },
  { key: "monthNo", header: "Month no.", width: 8, hidden: true },
  { key: "objNo", header: "Objective no.", width: 8, hidden: true },
  { key: "validNo", header: "Counted month no.", width: 8, hidden: true },
];

const letters = (cols) =>
  Object.fromEntries(
    cols.map((c, i) => [
      c.key,
      i < 26 ? String.fromCharCode(65 + i) : `A${String.fromCharCode(65 + i - 26)}`,
    ]),
  );
export const OC = letters(OBJ_COLUMNS);
export const RC = letters(RES_COLUMNS);
export const FIRST = 2;
export const LAST_OBJ = FIRST + OBJECTIVE_ROWS - 1;
export const LAST_RES = FIRST + RESULT_ROWS - 1;

/** A formula cell; `cached` writes an empty cached result so readers that do not calculate see "". */
function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}
const q = (s) => s.replace(/"/g, '""');

/** Month number (year * 12 + month - 1) of a cell holding a date or YYYY-MM text; 0 when neither. */
const monthNo = (x) =>
  `IF(ISNUMBER(${x}),IF(${x}>=1,YEAR(${x})*12+MONTH(${x})-1,0),IFERROR(YEAR(DATEVALUE(TRIM(${x})&"-01"))*12+MONTH(DATEVALUE(TRIM(${x})&"-01"))-1,0))`;
const TODAY_NO = "(YEAR(TODAY())*12+MONTH(TODAY())-1)";
/** Month number back to YYYY-MM text. */
const monthText = (n) => `INT(${n}/12)&"-"&TEXT(MOD(${n},12)+1,"00")`;
const MIN_NO = 1900 * 12;

const res = (k) => `'${RES_SHEET}'!$${RC[k]}$${FIRST}:$${RC[k]}$${LAST_RES}`;
const objR = (k) => `'${OBJ_SHEET}'!$${OC[k]}$${FIRST}:$${OC[k]}$${LAST_OBJ}`;

// ---- the Objectives sheet ----

function objectiveFormulas(r) {
  const c = (k) => `${OC[k]}${r}`;
  const n = `ROW()-${FIRST - 1}`;
  const named = `TRIM(${c("title")})<>""`;
  const anyInput = `OR(${named},TRIM(${c("measure")})<>"",TRIM(${c("unit")})<>"",TRIM(${c("direction")})<>"",TRIM(${c("target")})<>"",TRIM(${c("owner")})<>"",TRIM(${c("start")})<>"",TRIM(${c("retired")})<>"")`;
  const retiredNo = `IF(ISNUMBER(${c("retired")}),YEAR(${c("retired")})*12+MONTH(${c("retired")})-1,99999)`;
  const validDir = DIRECTIONS.map((d) => `LOWER(TRIM(${c("direction")}))="${d}"`).join(",");
  const counted = (crit) => `COUNTIFS(${res("objNo")},${n}${crit})`;
  const latestIs = (word) =>
    `COUNTIFS(${res("objNo")},${n},${res("validNo")},${c("latestNo")},${res("check")},"${word}")>0`;
  const prevMissed = `COUNTIFS(${res("objNo")},${n},${res("validNo")},${c("latestNo")}-1,${res("check")},"${RESULT.missed}")>0`;
  const fix = [
    [`NOT(${named})`, MSG.name],
    [`TRIM(${c("measure")})=""`, MSG.measure],
    [`NOT(OR(${validDir}))`, MSG.direction],
    [`NOT(ISNUMBER(${c("target")}))`, MSG.target],
    [`${c("startNo")}<${MIN_NO}`, MSG.start],
    [`AND(TRIM(${c("retired")})<>"",NOT(ISNUMBER(${c("retired")})))`, MSG.retiredDate],
    [`AND(ISNUMBER(${c("retired")}),${retiredNo}<${c("startNo")})`, MSG.retiredEarly],
    [`COUNTIF(${objR("title")},TRIM(${c("title")}))>1`, MSG.duplicate],
  ];
  const fixMsg = fix.reduceRight((acc, [cond, msg]) => `IF(${cond},"${q(msg)}",${acc})`, '""');
  const state = `IF(NOT(${anyInput}),"",IF(${fixMsg}<>"","fix",IF(ISNUMBER(${c("retired")}),"retired",IF(AND(${c("latestNo")}>0,${latestIs(RESULT.missed)},${prevMissed}),"run",IF(N(${c("missing")})>0,"missing",IF(${c("latestNo")}=0,"none",IF(${latestIs(RESULT.met)},"met","short")))))))`;
  const metText = `"met in "&${c("met")}&" of "&${c("recorded")}&" month(s) recorded"`;
  const check = `IF(${c("state")}="","",IF(${c("state")}="fix",${fixMsg},IF(${c("state")}="retired","${STANDING.retired} on "&TEXT(${c("retired")},"yyyy-mm-dd")&": "&${metText},IF(${c("state")}="run","${STANDING.run}",IF(${c("state")}="missing",${c("missing")}&" ${STANDING.missing}",IF(${c("state")}="none","${STANDING.none}",IF(${c("state")}="met","${STANDING.met}","${STANDING.short}")))))))`;
  return {
    n: `IF(${named},${n},"")`,
    targetText: `IF(AND(OR(${validDir}),ISNUMBER(${c("target")})),LOWER(TRIM(${c("direction")}))&" "&${c("target")}&IF(TRIM(${c("unit")})="%","%",IF(TRIM(${c("unit")})="",""," "&TRIM(${c("unit")}))),"")`,
    recorded: `IF(${named},${counted(`,${res("check")},"${RESULT.met}"`)}+${counted(`,${res("check")},"${RESULT.missed}"`)},"")`,
    met: `IF(${named},${counted(`,${res("check")},"${RESULT.met}"`)},"")`,
    missing: `IF(OR(NOT(${named}),${c("startNo")}<${MIN_NO}),"",MAX(0,${c("endNo")}-${c("startNo")}+1)-COUNTIFS(${res("objNo")},${n},${res("validNo")},">="&${c("startNo")},${res("validNo")},"<="&${c("endNo")}))`,
    latestMonth: `IF(${c("latestNo")}>0,${monthText(c("latestNo"))},"")`,
    latest: `IF(${c("latestNo")}>0,SUMIFS(${res("value")},${res("objNo")},${n},${res("validNo")},${c("latestNo")}),"")`,
    check,
    startNo: monthNo(c("start")),
    endNo: `MIN(${retiredNo},${TODAY_NO}-1)`,
    latestNo: `IF(${named},SUMPRODUCT(MAX((${res("objNo")}=${n})*${res("validNo")})),0)`,
    state,
  };
}

const OBJ_INPUT_STYLE = {
  title: S.input,
  measure: S.inputWrap,
  unit: S.input,
  direction: S.input,
  target: NUM,
  owner: S.input,
  start: M.inputMonth,
  retired: S.inputDate,
};
const OBJ_WORKED_STYLE = { n: S.int, recorded: S.int, met: S.int, missing: S.int, check: S.wrap };

function objectivesSheet(objectives, cached) {
  const rows = [
    row(
      1,
      OBJ_COLUMNS.map((c) => cell(`${OC[c.key]}1`, c.header, S.head)),
    ),
  ];
  for (let i = 0; i < OBJECTIVE_ROWS; i++) {
    const r = FIRST + i;
    const own = objectives[i] ?? {};
    const f = objectiveFormulas(r);
    rows.push(
      row(
        r,
        OBJ_COLUMNS.map((c) => {
          const ref = `${OC[c.key]}${r}`;
          if (Object.hasOwn(OBJ_INPUT_STYLE, c.key))
            return cell(
              ref,
              own[c.key] ?? "",
              Object.hasOwn(OBJ_INPUT_STYLE, c.key) ? OBJ_INPUT_STYLE[c.key] : S.input,
            );
          return fcell(
            ref,
            f[c.key],
            Object.hasOwn(OBJ_WORKED_STYLE, c.key) ? OBJ_WORKED_STYLE[c.key] : S.text,
            cached,
          );
        }),
      ),
    );
  }
  const span = (k) => `${OC[k]}${FIRST}:${OC[k]}${LAST_OBJ}`;
  const validation = `<dataValidations count="2"><dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Target is" error="Pick ${DIRECTIONS.join(" or ")}." sqref="${span("direction")}"><formula1>"${DIRECTIONS.join(",")}"</formula1></dataValidation><dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Date" error="Enter a date, such as 2026-03-15." sqref="${span("retired")}"><formula1>1</formula1></dataValidation></dataValidations>`;
  return sheetXml(
    rows,
    colsXml(OBJ_COLUMNS),
    `<pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/>`,
    { autoFilter: `A1:${OC.check}${LAST_OBJ}`, validation },
  );
}

function colsXml(cols) {
  return cols
    .map(
      (c, i) =>
        `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"${c.hidden ? ' hidden="1"' : ""}/>`,
    )
    .join("");
}

// ---- the Results sheet ----

function resultFormulas(r) {
  const c = (k) => `${RC[k]}${r}`;
  const look = (k) => `IF(${c("objNo")}>0,INDEX(${objR(k)},${c("objNo")})&"","")`;
  const objCell = (k) => `INDEX(${objR(k)},${c("objNo")})`;
  const blank = `AND(TRIM(${c("objective")})="",TRIM(${c("month")})="",TRIM(${c("value")})="")`;
  const met = `IF(LOWER(TRIM(${objCell("direction")}))="${DIRECTIONS[0]}",${c("value")}>=${objCell("target")},${c("value")}<=${objCell("target")})`;
  const check = `IF(${blank},"",IF(${c("objNo")}=0,"${q(MSG.resObjective)}",IF(${c("monthNo")}<${MIN_NO},"${q(MSG.resMonth)}",IF(${c("monthNo")}>${TODAY_NO},"${q(MSG.resFuture)}",IF(${c("monthNo")}<${objCell("startNo")},"${q(MSG.resEarly)}",IF(NOT(ISNUMBER(${c("value")})),"${q(MSG.resValue)}",IF(COUNTIFS(${res("objNo")},${c("objNo")},${res("monthNo")},${c("monthNo")},${res("value")},">=0")+COUNTIFS(${res("objNo")},${c("objNo")},${res("monthNo")},${c("monthNo")},${res("value")},"<0")>1,"${q(MSG.resDuplicate)}",IF(${objCell("targetText")}="","Fix the objective first: its target is not set",IF(${met},"${RESULT.met}","${RESULT.missed}")))))))))`;
  return {
    measure: look("measure"),
    target: look("targetText"),
    owner: look("owner"),
    metTarget: `IF(${c("check")}="${RESULT.met}","yes",IF(${c("check")}="${RESULT.missed}","no",""))`,
    check,
    monthNo: monthNo(c("month")),
    objNo: `IF(TRIM(${c("objective")})="",0,IFERROR(MATCH(TRIM(${c("objective")}),${objR("title")},0),0))`,
    validNo: `IF(OR(${c("check")}="${RESULT.met}",${c("check")}="${RESULT.missed}"),${c("monthNo")},0)`,
  };
}

const RES_INPUT_STYLE = { objective: S.input, month: M.inputMonth, value: NUM, note: S.inputWrap };

function resultsSheet(results, cached) {
  const rows = [
    row(
      1,
      RES_COLUMNS.map((c) => cell(`${RC[c.key]}1`, c.header, S.head)),
    ),
  ];
  for (let i = 0; i < RESULT_ROWS; i++) {
    const r = FIRST + i;
    const own = results[i] ?? {};
    const f = resultFormulas(r);
    rows.push(
      row(
        r,
        RES_COLUMNS.map((c) => {
          const ref = `${RC[c.key]}${r}`;
          if (Object.hasOwn(RES_INPUT_STYLE, c.key))
            return cell(
              ref,
              own[c.key] ?? "",
              Object.hasOwn(RES_INPUT_STYLE, c.key) ? RES_INPUT_STYLE[c.key] : S.input,
            );
          return fcell(ref, f[c.key], c.key === "check" ? S.wrap : S.text, cached);
        }),
      ),
    );
  }
  const validation = `<dataValidations count="1"><dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="Objective" error="Pick an objective named on the Objectives sheet." sqref="${RC.objective}${FIRST}:${RC.objective}${LAST_RES}"><formula1>${xml(`'${OBJ_SHEET}'!$${OC.title}$${FIRST}:$${OC.title}$${LAST_OBJ}`)}</formula1></dataValidation></dataValidations>`;
  return sheetXml(
    rows,
    colsXml(RES_COLUMNS),
    `<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>`,
    { autoFilter: `A1:${RC.check}${LAST_RES}`, validation },
  );
}

// ---- the Summary sheet ----

/** Summary lines: [label, value or formula, style]. Row numbers are fixed so tests can read them. */
export function summaryLines() {
  const st = (s) => `COUNTIF(${objR("state")},"${s}")`;
  const nonBlankRes = `SUMPRODUCT((${res("check")}<>"")*1)`;
  const counted = `COUNTIF(${res("check")},"${RESULT.met}")+COUNTIF(${res("check")},"${RESULT.missed}")`;
  return [
    ["Quality objectives: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Objectives named", { f: `SUMPRODUCT((TRIM(${objR("title")})<>"")*1)` }, S.int],
    ["Objectives to fix on the Objectives sheet", { f: st("fix") }, S.int],
    ["Retired", { f: st("retired") }, S.int],
    ["In use, met the target in the latest month", { f: st("met") }, S.int],
    [
      "In use, short of the target in the latest month",
      { f: `${st("short")}+${st("run")}` },
      S.int,
    ],
    [`In use, missed ${MISSED_RUN} months running`, { f: st("run") }, S.int],
    ["In use, no results yet", { f: st("none") }, S.int],
    ["Ended months with no result (all objectives)", { f: `SUM(${objR("missing")})` }, S.int],
    ["Results counted", { f: counted }, S.int],
    ["Result rows to fix", { f: `${nonBlankRes}-(${counted})` }, S.int],
    [
      "Ready for the management review?",
      {
        f: `IF(B3=0,"Name your objectives on the Objectives sheet",IF(B4>0,B4&" objective(s) to fix: see the Check column",IF(B12>0,B12&" result row(s) to fix: see the Check column on Results",IF(B10>0,B10&" ended month(s) with no result: record them, or note why there is none",IF(B8>0,B8&" objective(s) missed ${MISSED_RUN} months running: open a corrective action and bring it to the review","Yes: every objective set, every ended month recorded")))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      "ISO 9001 clause 6.2 (quality objectives) asks for them and 9.3.2 c 2 asks the management review how far they were met. The checks are our reading of what an auditor of a small shop looks for, not the standard's text; you need your own copy of ISO 9001. Not affiliated with ISO.",
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  named: "B3",
  fix: "B4",
  retired: "B5",
  met: "B6",
  short: "B7",
  run: "B8",
  none: "B9",
  missing: "B10",
  counted: "B11",
  resultsToFix: "B12",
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
    `<col min="1" max="1" width="50" customWidth="1"/><col min="2" max="2" width="90" customWidth="1"/>`,
    "",
    {},
  );
}

// ---- examples (page and Read me) ----

/**
 * Objectives a small shop commonly keeps. The measures marked `feed` are the app's FEED_DEFAULTS
 * measures word for word (the test reads them from the app's source); the targets are examples only.
 */
export const EXAMPLES = [
  {
    title: "On-time delivery",
    measure: "Order lines shipped on or before the promised date / order lines shipped",
    unit: "%",
    direction: "at least",
    target: 95,
    from: "the shipments export your ERP makes",
  },
  {
    title: "NCRs raised",
    measure: "NCRs logged with a found date in the month",
    unit: "NCRs",
    direction: "at most",
    target: 4,
    from: "the NCR log",
    feed: "ncr_count",
  },
  {
    title: "Pieces found nonconforming",
    measure: "Pieces found nonconforming in the month (the quantity on each NCR)",
    unit: "pieces",
    direction: "at most",
    target: 25,
    from: "the NCR log",
    feed: "ncr_pieces",
  },
  {
    title: "Calibrations on time",
    measure:
      "Calibrations that fell due in the month and were done on or before the due date / calibrations that fell due",
    unit: "%",
    direction: "at least",
    target: 100,
    from: "the gauge list",
    feed: "cal_on_time",
  },
  {
    title: "Supplier deliveries on time",
    measure:
      "Supplier deliveries received in the month on or before the promised date / deliveries received with a promised date",
    unit: "%",
    direction: "at least",
    target: 90,
    from: "the receiving log",
    feed: "sup_on_time",
  },
  {
    title: "First articles passed first time",
    measure: "First article inspections passed at the first submission / first articles submitted",
    unit: "%",
    direction: "at least",
    target: 90,
    from: "the FAI reports",
  },
];

export const READ_ME = [
  "Quality objectives: how to use it",
  "The register of the shop's quality objectives (ISO 9001 clause 6.2) with a result per month, ready for the management review (9.3.2 c 2). A small shop usually keeps three to six. Shaded cells are yours; everything else is worked out.",
  `Objectives sheet: one row per objective. Give it a short name, how it is measured, the unit, whether the target is ${DIRECTIONS[0]} (a floor, such as on-time delivery) or ${DIRECTIONS[1]} (a ceiling, such as customer returns), the target, an owner and the first month a result is expected, as 2026-01. When you stop tracking one, give the date in Retired on instead of deleting the row: its results stay on the record.`,
  "Results sheet: one row per objective per month. Pick the objective from the list, give the month as 2026-03 and the figure, and add a note for a miss (the late jobs, the supplier, the machine down). Measure, target and owner fill themselves in; Met target says yes or no; Check says what to fix, else Met or Missed. Only those rows count, so a month typed twice, a month not yet started or a result before the objective's first month is flagged and left out.",
  `Ended months with no result: every month from the objective's first month to last month (or to its retirement) needs a figure. A missing month is reported as missing, never as met or missed, because an auditor will ask where the figure is.`,
  `Missed ${MISSED_RUN} months running: when the latest month and the month before it both missed, Check says to open a corrective action (ISO 9001 10.2). That is the point this register suggests, a default rather than a rule of the standard.`,
  "Summary sheet: how many objectives met the target in their latest month, the months with no result, and Ready for the management review?, which names the first thing still to do.",
  `Example objectives (targets are examples, set your own): ${EXAMPLES.map((e) => `${e.title}, ${e.measure}, ${e.direction} ${e.target}${e.unit === "%" ? "%" : ` ${e.unit}`}`).join("; ")}.`,
  `Doing it in the ${SHORT_NAME}: its Objectives register works out the same things, fills NCR counts, pieces found wrong, scrap cost, calibrations on time, gauges out of tolerance, supplier deliveries on time and rejects at receiving straight from its own logs, takes on-time delivery from your ERP's shipments export, opens the corrective action from a run of misses, and puts each objective's months into the management review. Keep this file as the record from before.`,
  "General information, not a certification or legal advice. Not affiliated with ISO. Free template from https://marisstella.app/cmmc/iso-9001-quality-objectives-template",
];

function readMeSheet() {
  const rows = READ_ME.map((t, i) =>
    row(i + 1, [cell(`A${i + 1}`, t, i === 0 ? S.title : S.wrap)]),
  );
  let at = READ_ME.length + 2;
  for (const [title, cols] of [
    [`Columns of the ${OBJ_SHEET} sheet`, OBJ_COLUMNS],
    [`Columns of the ${RES_SHEET} sheet`, RES_COLUMNS],
  ]) {
    rows.push(row(at, [cell(`A${at}`, title, S.bold)]));
    for (const c of cols.filter((x) => !x.hidden)) {
      at += 1;
      rows.push(row(at, [cell(`A${at}`, `${c.header}: ${c.about}`, S.wrap)]));
    }
    at += 2;
  }
  return sheetXml(rows, `<col min="1" max="1" width="140" customWidth="1"/>`, "", {});
}

export const SHEETS = [OBJ_SHEET, RES_SHEET, "Summary", "Read me"];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${xml(`'${OBJ_SHEET}'!$A$1:$${OC.check}$${LAST_OBJ}`)}</definedName><definedName name="_xlnm._FilterDatabase" localSheetId="1" hidden="1">${xml(`'${RES_SHEET}'!$A$1:$${RC.check}$${LAST_RES}`)}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `objectives` (tests): rows of { title, measure, unit, direction, target, owner,
 * start, retired } (start a YYYY-MM string or an Excel day number, retired an Excel day number);
 * `results`: rows of { objective, month, value, note }. `cached` (default true) writes an empty cached
 * result in every formula cell; Excel and Sheets recalculate on open. Tests pass false so LibreOffice
 * calculates every cell. The published template is blank.
 */
export function buildQualityObjectivesWorkbook({
  objectives = [],
  results = [],
  cached = true,
} = {}) {
  if (objectives.length > OBJECTIVE_ROWS) throw new Error(`at most ${OBJECTIVE_ROWS} objectives`);
  if (results.length > RESULT_ROWS) throw new Error(`at most ${RESULT_ROWS} results`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", QO_STYLES],
    ["xl/worksheets/sheet1.xml", objectivesSheet(objectives, cached)],
    ["xl/worksheets/sheet2.xml", resultsSheet(results, cached)],
    ["xl/worksheets/sheet3.xml", summarySheet()],
    ["xl/worksheets/sheet4.xml", readMeSheet()],
  ]);
}

// ---- the page ----

const exampleTarget = (e) => `${e.direction} ${e.target}${e.unit === "%" ? "%" : ` ${e.unit}`}`;

/**
 * @param {{ cite: (id: string, text?: string) => string, sourcesList: (ids: string[]) => string,
 *   cta: string, paidOn: boolean }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function qualityObjectivesPage({ cite, sourcesList, cta, paidOn }) {
  const faq = [
    {
      q: "Is there a free ISO 9001 quality objectives template in Excel?",
      a: `Yes: this workbook is free and needs no sign-up. Up to ${OBJECTIVE_ROWS} objectives, each with a measure, a unit, an at-least or at-most target, an owner and a first month; a result per objective per month; whether each month met the target; the ended months nobody recorded; objectives missed ${MISSED_RUN} months running; and a Summary that says whether the register is ready for the management review.`,
    },
    {
      q: "What are good quality objectives for a small machine shop?",
      a: `Ones you already have the figures for, measured the same way every month: ${EXAMPLES.map((e) => e.title.toLowerCase()).join(", ")}. Three to six is plenty. The targets in our examples are examples, not benchmarks: set yours from your own last twelve months and what your customers ask for.`,
    },
    {
      q: "What does an auditor look for in quality objectives?",
      a: "Our reading: each objective can be measured and is (a figure every month, not a gap), it has a target and an owner, the results reach the management review, and a run of misses led to an action. An objective that has been missed all year with nothing done about it is the finding.",
    },
    {
      q: "Is a month with no figure counted as missed?",
      a: "No. It is counted as missing, separately: the template lists the ended months with no result for each objective, because an auditor will ask where that figure is, and treating it as met or missed would hide the question.",
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, COUNTIFS, SUMIFS, SUMPRODUCT, INDEX, MATCH, DATEVALUE, TODAY), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: QO_PATH,
    kind: "faq",
    title: `Free ISO 9001 quality objectives template · ${SHORT_NAME}`,
    description:
      "Free ISO 9001 quality objectives template in Excel: measures, targets and owners, a result per month, missed months flagged, ready for management review.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free ISO 9001 quality objectives template</h1>
<p class="lead">The register of a small shop's quality objectives, in Excel: each objective with how it is measured, an
at-least or at-most target and an owner, a result for every month, which months met the target, which months nobody
recorded, and the objectives missed ${MISSED_RUN} months running that need a corrective action. Clause 6.2 of
${cite("iso-9001-2015", "ISO 9001:2015")} asks for the objectives; the management review (9.3.2 c 2) asks how far they were
met. No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${QO_FILE}" download>Download the quality objectives template (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
<h2>What is in it</h2>
<ul>
  <li><strong>Objectives:</strong> ${OBJECTIVE_ROWS} rows: name, measure, unit, ${DIRECTIONS.join(" or ")}, target, owner,
  first month and retired date. Worked out beside each: the target as the minutes write it, months recorded and met, ended
  months with no result, the latest month and result, and a <em>Check</em> that names what to fix first or how it stands.</li>
  <li><strong>Results:</strong> ${RESULT_ROWS} rows, one per objective per month: pick the objective, give the month as
  2026-03, the figure and a note. Measure, target and owner fill themselves in; <em>Met target</em> says yes or no. A month
  typed twice, a month not yet started or one before the objective's first month is flagged and left out of the counts.</li>
  <li><strong>Summary:</strong> objectives met and short in their latest month, missed ${MISSED_RUN} months running, months
  with no result, and <em>Ready for the management review?</em>, which names the first thing still to do.</li>
  <li><strong>Read me:</strong> how to fill it in, column by column.</li>
</ul>
<h2>Example objectives for a machine shop</h2>
<p>Objectives you already have figures for. The targets are examples, not benchmarks: set yours from your own last twelve
months and what your customers ask for.</p>
<table>
<thead><tr><th>Objective</th><th>Measure</th><th>Example target</th><th>Where the figure comes from</th></tr></thead>
<tbody>
${EXAMPLES.map((e) => `<tr><td>${e.title}</td><td>${e.measure}</td><td>${exampleTarget(e)}</td><td>${e.from}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>How the months are counted</h2>
<ul>
  <li><strong>Met</strong> when the result is at or above an at-least target, or at or below an at-most one.</li>
  <li><strong>Missing</strong> when a month from the objective's first month to last month (or to its retirement) has no
  result. The current month is not counted until it has one. A missing month is never treated as met or missed.</li>
  <li><strong>Missed ${MISSED_RUN} months running</strong> when the latest result and the month before it both missed. That is
  the point this template suggests opening a corrective action (clause 10.2), a default of ours, not a rule of the standard.</li>
  <li><strong>Retired</strong> objectives keep their results and stop being expected after the retired date.</li>
</ul>
<h2>Doing it in the workspace</h2>
<p>${SHORT_NAME}'s Objectives register works out the same things, the same way. Several objectives fill their own months:
NCRs raised, pieces found wrong and scrap cost from the NCR log (start from the free <a href="/ncr-log-template">NCR log
template</a>), calibrations on time and gauges out of tolerance from the gauge list (the free
<a href="/gauge-calibration-log-template">gauge calibration log</a>), supplier deliveries on time and rejects at receiving
from the receiving log, and on-time delivery from the shipments export your ERP already makes. A run of misses opens a
corrective action with the missed months written in, and the management review's objectives input fills itself in (or
start from the free <a href="/iso-9001-management-review-template">management review template</a>). Keeping objectives needs
the Level 2 + Quality plan${paidOn ? "" : " (not on sale yet)"}; the results download as a CSV in the same columns as this
template's Results sheet.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not a certification or legal advice. Your registrar decides what your quality system needs. Not affiliated with ISO.</p>
${sourcesList(["iso-9001-2015"])}
${cta}`,
  };
}
