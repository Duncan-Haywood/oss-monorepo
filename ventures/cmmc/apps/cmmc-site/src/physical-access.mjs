// Free CMMC physical access list template (.xlsx), built with the site (nothing committed): the record
// a small shop keeps for CMMC Level 1 requirement PE.L1-b.1.viii (FAR 52.204-21(b)(1)(viii): "Limit
// physical access to organizational information systems, equipment, and the respective operating
// environments to authorized individuals"), which is NIST SP 800-171 3.10.1 at Level 2. It also holds
// the Level 2 columns for 3.10.2 (protect and monitor the facility and its support infrastructure),
// labelled as Level 2 so a Level 1 shop can leave them.
//
// Two record sheets:
// - "Areas": every room, closet or cabinet, what is in it, whether contract information or the systems
//   holding it are there, how entry is limited, who approves access, how it is watched, whether its
//   power, network and cooling are protected, and the last walk-through, with a worked-out Check
//   (holds contract information but not limited, nobody approves, nobody on the People allowed sheet
//   may enter, the Level 2 gaps, a walk-through due).
// - "People allowed": every person allowed in without an escort, the areas they may enter, who
//   authorized it and when, whether they still need it and when it was removed, with a Check (no
//   longer needs access but not removed, a review due).
// A Summary counts what is open, and the Read me maps each of the eight SP 800-171A objectives for
// 3.10.1 and 3.10.2 (taken from apps/cmmc's official-text.json, so the wording cannot drift) to the
// sheet that shows it.
//
// The checks are our reading of what a self-assessment looks for, not a rule: neither FAR 52.204-21 nor
// SP 800-171 sets the columns or how often to review the list. The yearly review and walk-through are
// the template's defaults (REVIEW_MONTHS), stated as ours on the page. Visitors are not on this list:
// they are escorted and logged under PE.L1-b.1.ix (visitor-log.mjs), and keys, badges and codes are
// counted there too.
//
// No app import (the workspace keeps the file as evidence on PE.L1-b.1.viii, hashed on arrival);
// test/physical-access.test.mjs recalculates it in LibreOffice.
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { SHORT_NAME } from "./site.mjs";
import { VISITOR_LOG_PATH } from "./visitor-log.mjs";

export const PHYSICAL_PATH = "/cmmc-physical-access-list-template";
export const PHYSICAL_FILE = "cmmc-physical-access-list-template.xlsx";
export const AREA_SHEET = "Areas";
export const PEOPLE_SHEET = "People allowed";
export const AREA_ROWS = 60;
export const PEOPLE_ROWS = 200;
export const FIRST = 2;
export const LAST_AREA = FIRST + AREA_ROWS - 1;
export const LAST_PERSON = FIRST + PEOPLE_ROWS - 1;
/** The template's default for reviewing the list and walking each area: once a year (ours, not a rule). */
export const REVIEW_MONTHS = 12;
/** The Level 1 requirement this file is evidence for, and the Level 2 requirements it covers. */
export const REQUIREMENT = "PE.L1-b.1.viii";
export const NIST_IDS = ["3.10.1", "3.10.2"];

export const YES_NO = ["Yes", "No"];
export const YES_NO_NA = ["Yes", "No", "Not applicable"];
export const LIMITS = [
  "Locked door, keys",
  "Badge or fob reader",
  "Keypad or code",
  "Locked cabinet or rack",
  "Alarm zone",
  "Always staffed, in sight",
  "Not limited",
];
export const PERSON_KINDS = ["Employee", "Contractor", "Cleaning or service crew", "Other"];

const letter = (i) => String.fromCharCode(65 + i);

/** Areas columns. `check`: worked out. */
export const AREA_COLUMNS = [
  {
    key: "area",
    header: "Area",
    width: 20,
    about:
      "A room, closet, cabinet or rack, by the name people use: Office, Server closet, Inspection room, Drawing file cabinet. The People allowed sheet refers to areas by this name.",
  },
  {
    key: "holds",
    header: "What is there",
    width: 28,
    wrap: true,
    about:
      "The computers, servers, network gear, printers, scanners, machine controls that hold programs, and paper drawings kept there.",
  },
  {
    key: "fci",
    header: "Contract information or the systems holding it",
    width: 14,
    list: YES_NO,
    about:
      "Yes when contract information (FCI, or CUI at Level 2) is kept there on paper or on a system. These are the areas the requirement is about.",
  },
  {
    key: "limit",
    header: "How entry is limited",
    width: 18,
    list: LIMITS,
    about: `How a person without permission is kept out: ${LIMITS.join(", ")}. Pick the main one and add the rest in Notes.`,
  },
  {
    key: "approver",
    header: "Who approves access",
    width: 18,
    about: "The person who decides who may enter: the owner, the office manager, the IT lead.",
  },
  {
    key: "watched",
    header: "How it is watched (Level 2)",
    width: 22,
    wrap: true,
    about:
      "Level 2, NIST SP 800-171 3.10.2: how the area is monitored, such as an alarm with a monitoring company, cameras, a badge reader's log, or staff present during open hours. A Level 1 shop may leave it blank.",
  },
  {
    key: "infra",
    header: "Power, network and cooling protected (Level 2)",
    width: 14,
    list: YES_NO_NA,
    about:
      "Level 2, NIST SP 800-171 3.10.2: Yes when the power, network wiring and cooling the systems there depend on are inside the limited space or protected on their own (a locked network closet, a UPS, the panel in a locked room). Not applicable for paper only. A Level 1 shop may leave it blank.",
  },
  {
    key: "walked",
    header: "Last walk-through",
    width: 12,
    date: true,
    about: `The last date someone checked the doors lock, the alarm works and nothing has moved. The sheet asks again after ${REVIEW_MONTHS} months (our default; set your own in your policy).`,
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

/** People allowed columns. */
export const PEOPLE_COLUMNS = [
  {
    key: "name",
    header: "Person",
    width: 20,
    about:
      "Everyone allowed into an area without an escort: employees, and outsiders with their own key such as a cleaning crew or the IT provider. Visitors who are escorted go in the visitor log instead.",
  },
  {
    key: "kind",
    header: "Kind",
    width: 14,
    list: PERSON_KINDS,
    about: `${PERSON_KINDS.join(", ")}.`,
  },
  { key: "role", header: "Role or job", width: 16, about: "Machinist, office manager, owner." },
  {
    key: "areas",
    header: "Areas allowed",
    width: 26,
    wrap: true,
    about:
      "The areas they may enter, by their names on the Areas sheet, separated by commas, or All. The Areas sheet's Check looks for each area's name here.",
  },
  {
    key: "device",
    header: "Key, badge or code",
    width: 16,
    about:
      "How they get in: a key or badge number, or a label for a code (never the code itself). The visitor log template's Access devices sheet keeps the full register.",
  },
  {
    key: "approver",
    header: "Authorized by",
    width: 16,
    about: "Who approved their access.",
  },
  {
    key: "authorized",
    header: "Authorized on",
    width: 12,
    date: true,
    about: "The date access was approved.",
  },
  {
    key: "needs",
    header: "Still needs access",
    width: 11,
    list: YES_NO,
    about:
      "No as soon as they leave the company, change jobs or the contract with their firm ends.",
  },
  {
    key: "removed",
    header: "Access removed on",
    width: 12,
    date: true,
    about:
      "The date their keys and badges came back, the badge was switched off or the code was changed.",
  },
  {
    key: "reviewed",
    header: "Last reviewed",
    width: 12,
    date: true,
    about: `The last date someone confirmed they still need each area. The sheet asks again after ${REVIEW_MONTHS} months (our default).`,
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first gap on the row, Removed, or Authorized.",
  },
  { key: "notes", header: "Notes", width: 24, wrap: true, about: "Anything else." },
];

const colMap = (cols) => Object.fromEntries(cols.map((c, i) => [c.key, letter(i)]));
export const ACOL = colMap(AREA_COLUMNS);
export const PCOL = colMap(PEOPLE_COLUMNS);

export const AREA_TEXT = {
  noFci: "Say whether contract information is there",
  noLimit: "Say how entry is limited",
  notLimited: "Holds contract information but entry is not limited",
  noApprover: "Name who approves access",
  nobody: "Nobody on People allowed may enter",
  noWatch: "Level 2: say how it is watched",
  noInfra: "Level 2: protect its power and network",
  noWalk: "Never walked through",
  walkDue: "Walk-through due",
  inOrder: "In order",
};
export const PERSON_TEXT = {
  noAreas: "List the areas they may enter",
  noApprover: "Name who authorized it",
  noDate: "Enter the date authorized",
  removed: "Removed",
  noLonger: "No longer needs access: take back keys and badges, then date it",
  noNeeds: "Say whether they still need access",
  noReview: "Never reviewed",
  reviewDue: "Review due",
  authorized: "Authorized",
};

function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

const chain = (pairs, last) =>
  pairs.reduceRight((acc, [cond, text]) => `IF(${cond},"${text}",${acc})`, `"${last}"`);

const pr = (k) => `'${PEOPLE_SHEET}'!$${PCOL[k]}$${FIRST}:$${PCOL[k]}$${LAST_PERSON}`;
const ar = (k) => `'${AREA_SHEET}'!$${ACOL[k]}$${FIRST}:$${ACOL[k]}$${LAST_AREA}`;

/**
 * People still allowed into the area named in `ref`: their Areas allowed names it (SEARCH, so any
 * case and a comma list both match) or says All, and no removal date. A name inside another name
 * ("Lab" in "Label room") also counts; the Read me asks for distinct names.
 */
const allowedCount = (ref) =>
  `SUMPRODUCT((ISNUMBER(SEARCH(TRIM(${ref}),${pr("areas")}))+(TRIM(${pr("areas")})="All")>0)*NOT(ISNUMBER(${pr("removed")})))`;

export function areaFormula(r) {
  const c = (k) => `${ACOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const fci = `${c("fci")}="Yes"`;
  const body = chain(
    [
      [blank("fci"), AREA_TEXT.noFci],
      [blank("limit"), AREA_TEXT.noLimit],
      [`AND(${fci},${c("limit")}="${LIMITS.at(-1)}")`, AREA_TEXT.notLimited],
      [`AND(${fci},${blank("approver")})`, AREA_TEXT.noApprover],
      [`AND(${fci},${allowedCount(c("area"))}=0)`, AREA_TEXT.nobody],
      [`AND(${fci},${blank("watched")})`, AREA_TEXT.noWatch],
      [`AND(${fci},${c("infra")}="No")`, AREA_TEXT.noInfra],
      [`NOT(ISNUMBER(${c("walked")}))`, AREA_TEXT.noWalk],
      [`EDATE(${c("walked")},${REVIEW_MONTHS})<=TODAY()`, AREA_TEXT.walkDue],
    ],
    AREA_TEXT.inOrder,
  );
  return `IF(${blank("area")},"",${body})`;
}

export function personFormula(r) {
  const c = (k) => `${PCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const body = chain(
    [
      [blank("areas"), PERSON_TEXT.noAreas],
      [blank("approver"), PERSON_TEXT.noApprover],
      [`NOT(ISNUMBER(${c("authorized")}))`, PERSON_TEXT.noDate],
      [`ISNUMBER(${c("removed")})`, PERSON_TEXT.removed],
      [`${c("needs")}="No"`, PERSON_TEXT.noLonger],
      [blank("needs"), PERSON_TEXT.noNeeds],
      [`NOT(ISNUMBER(${c("reviewed")}))`, PERSON_TEXT.noReview],
      [`EDATE(${c("reviewed")},${REVIEW_MONTHS})<=TODAY()`, PERSON_TEXT.reviewDue],
    ],
    PERSON_TEXT.authorized,
  );
  return `IF(${blank("name")},"",${body})`;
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
    `<pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/>`,
    {
      autoFilter: `A1:${letter(columns.length - 1)}${last}`,
      validation: `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`,
    },
  );
}

// ---- Summary ----

/** Summary lines: [label, value or formula, style]. Row numbers are fixed (SUMMARY). */
export function summaryLines() {
  const a = (t) => `COUNTIF(${ar("check")},"${t}")`;
  const p = (t) => `COUNTIF(${pr("check")},"${t}")`;
  return [
    ["Physical access list: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Areas listed", { f: `COUNTIF(${ar("check")},"?*")` }, S.int],
    ["Holding contract information or its systems", { f: `COUNTIF(${ar("fci")},"Yes")` }, S.int],
    ["Holding it with entry not limited", { f: a(AREA_TEXT.notLimited) }, S.int],
    [
      "No approver named, or nobody allowed in",
      { f: `${a(AREA_TEXT.noApprover)}+${a(AREA_TEXT.nobody)}` },
      S.int,
    ],
    [
      "Level 2 gaps (not watched, power or network unprotected)",
      { f: `${a(AREA_TEXT.noWatch)}+${a(AREA_TEXT.noInfra)}` },
      S.int,
    ],
    [
      "Walk-through due or never done",
      { f: `${a(AREA_TEXT.walkDue)}+${a(AREA_TEXT.noWalk)}` },
      S.int,
    ],
    ["People listed", { f: `COUNTIF(${pr("check")},"?*")` }, S.int],
    [
      "Allowed in now (not removed)",
      { f: `COUNTIF(${pr("check")},"?*")-${p(PERSON_TEXT.removed)}` },
      S.int,
    ],
    ["No longer need access but not removed", { f: p(PERSON_TEXT.noLonger) }, S.int],
    [
      "Missing areas, approver or date",
      {
        f: `${p(PERSON_TEXT.noAreas)}+${p(PERSON_TEXT.noApprover)}+${p(PERSON_TEXT.noDate)}`,
      },
      S.int,
    ],
    [
      "Review due or never done",
      { f: `${p(PERSON_TEXT.reviewDue)}+${p(PERSON_TEXT.noReview)}` },
      S.int,
    ],
    [
      "What an assessor would ask about first",
      {
        f: `IF(B3+B9=0,"Both sheets are empty: list every area and everyone allowed in",IF(B4=0,"No area marked as holding contract information: say where it is kept",IF(B5>0,"Areas holding contract information with entry not limited",IF(B11>0,"People who no longer need access still allowed in: take back keys and badges",IF(B6>0,"Areas with no approver or nobody listed as allowed in",IF(B12>0,"People with no areas, approver or date",IF(B8+B13>0,"A walk-through or review is due","Nothing open today")))))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      `Evidence for CMMC Level 1 requirement ${REQUIREMENT} (FAR 52.204-21(b)(1)(viii)) and NIST SP 800-171 ${NIST_IDS.join(" and ")} at Level 2. The checks are our reading of what a self-assessment looks for; FAR 52.204-21 and SP 800-171 set no columns or review interval. General information, not legal advice or a certification. Not affiliated with DoD or NIST.`,
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  today: "B2",
  areas: "B3",
  fci: "B4",
  notLimited: "B5",
  noApprover: "B6",
  level2: "B7",
  walkDue: "B8",
  people: "B9",
  allowed: "B10",
  noLonger: "B11",
  missing: "B12",
  reviewDue: "B13",
  verdict: "B14",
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
    `<col min="1" max="1" width="56" customWidth="1"/><col min="2" max="2" width="80" customWidth="1"/>`,
    "",
    {},
  );
}

// ---- Read me ----

/** The SP 800-171A objectives for 3.10.1 and 3.10.2, from apps/cmmc's extracted official text. */
export function objectives() {
  return NIST_IDS.flatMap((id) => {
    const req = official.level2.find((x) => x.nistId === id);
    if (!req) throw new Error(`official-text.json has no ${id}`);
    return req.objectives.map((o) => ({ nistId: id, text: o }));
  });
}

/** Which sheet shows each objective, in objectives() order. */
export const WHERE = [
  "People allowed: every person, the areas they may enter, who authorized it and when.",
  "Areas: each room, closet or rack holding computers, servers or network gear, and How entry is limited.",
  "Areas: What is there lists the equipment (printers, scanners, machine controls, phones, paper files), with How entry is limited.",
  "Areas: the rooms themselves, with How entry is limited, Who approves access, and People allowed naming who may enter each.",
  "Areas: How entry is limited for every space where systems sit, and the dated walk-through (Level 2).",
  "Areas: Power, network and cooling protected (Level 2).",
  "Areas: How it is watched, such as an alarm, cameras or a badge reader's log (Level 2).",
  "Areas: How it is watched, covering the network closet and the power too; say in Notes if the closet has its own alarm or the UPS sends alerts (Level 2).",
];

export const READ_ME = [
  "Physical access list: how to use it",
  `Evidence for CMMC Level 1 requirement ${REQUIREMENT}, which FAR 52.204-21(b)(1)(viii) words as: limit physical access to organizational information systems, equipment, and the respective operating environments to authorized individuals. At Level 2 it is NIST SP 800-171 3.10.1; the columns marked Level 2 are for 3.10.2 (protect and monitor the facility and its support infrastructure), which Level 1 does not ask for. Shaded cells are yours; the Check columns are worked out as you type.`,
  "Areas: one row per room, closet, cabinet or rack, starting with every place contract information or the computers that hold it are kept. Give each a distinct name; the People allowed sheet refers to it by that name. The Check column names the first gap: entry not limited, no approver, nobody listed as allowed in, the Level 2 gaps, and a walk-through due.",
  `People allowed: everyone who may enter an area without an escort, employees and outsiders with their own key alike. Escorted visitors go in the visitor log instead (PE.L1-b.1.ix). Record a code by a label, never the code itself. The Check column flags someone who no longer needs access but has not had it removed, and a review older than ${REVIEW_MONTHS} months (our default, not a rule).`,
  "How often to review the list and walk the areas is yours to set in your physical protection policy: FAR 52.204-21 and SP 800-171 name no interval.",
  `Moving to ${SHORT_NAME}: attach this file as evidence on ${REQUIREMENT} (the free Level 1 plan includes evidence storage). Every file is hashed with SHA-256 as it arrives.`,
  "General information, not legal advice or a certification. Not affiliated with DoD or NIST. Free template from https://marisstella.app/cmmc/cmmc-physical-access-list-template",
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
    [AREA_SHEET, AREA_COLUMNS],
    [PEOPLE_SHEET, PEOPLE_COLUMNS],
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

export const SHEETS = [AREA_SHEET, PEOPLE_SHEET, "Summary", "Read me"];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${xml(`'${AREA_SHEET}'!$A$1:$${letter(AREA_COLUMNS.length - 1)}$${LAST_AREA}`)}</definedName><definedName name="_xlnm._FilterDatabase" localSheetId="1" hidden="1">${xml(`'${PEOPLE_SHEET}'!$A$1:$${letter(PEOPLE_COLUMNS.length - 1)}$${LAST_PERSON}`)}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `areas` and `people` (tests): rows keyed by column keys (dates as Excel day
 * numbers). `cached` (default true) writes an empty cached result in every formula cell; tests pass
 * false so LibreOffice calculates every cell. The published template is blank.
 */
export function buildPhysicalAccessWorkbook({ areas = [], people = [], cached = true } = {}) {
  if (areas.length > AREA_ROWS) throw new Error(`at most ${AREA_ROWS} areas`);
  if (people.length > PEOPLE_ROWS) throw new Error(`at most ${PEOPLE_ROWS} people`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", recordSheet(AREA_COLUMNS, AREA_ROWS, areas, areaFormula, cached)],
    [
      "xl/worksheets/sheet2.xml",
      recordSheet(PEOPLE_COLUMNS, PEOPLE_ROWS, people, personFormula, cached),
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
export function physicalAccessPage({ cite, statusBox, sourcesList, cta }) {
  const reqPath = `/${REQUIREMENT.toLowerCase().replaceAll(".", "-")}`;
  const obj = objectives();
  const faq = [
    {
      q: "Does CMMC Level 1 require a list of who has physical access?",
      a: `Level 1 requirement ${REQUIREMENT} (FAR 52.204-21(b)(1)(viii)) asks you to limit physical access to your systems, equipment and the rooms they are in to authorized individuals. The first assessment objective is that the authorized individuals are identified, and a written list is the plain way to show that. The rule names no form: a badge system's access groups or a key log can serve, as long as it says who may go where.`,
    },
    {
      q: "Does the shop floor count?",
      a: "It counts where contract information is: a shop-floor PC that opens customer drawings, a machine control holding part programs made from them, a printed traveller with the drawing attached. Our reading is that a shop either limits entry to the floor or keeps contract information off it and says so. Many small shops lock the office and the server closet and keep drawings off the floor.",
    },
    {
      q: "Where do visitors go?",
      a: `Not on this list. People allowed here enter without an escort. Visitors are escorted and logged under ${"PE.L1-b.1.ix"}, which the free <a href="${VISITOR_LOG_PATH}">visitor log template</a> covers along with the register of keys, badges and codes.`,
    },
    {
      q: "What about NIST SP 800-171 3.10.2?",
      a: "Protecting and monitoring the facility and its support infrastructure (power, network wiring, cooling) is a Level 2 requirement only; Level 1's FAR clause does not include it. The two columns marked Level 2 cover it, and a Level 1 shop may leave them blank.",
    },
    {
      q: "How often should the list be reviewed?",
      a: `FAR 52.204-21 and SP 800-171 set no interval. The template asks for a review and a walk-through every ${REVIEW_MONTHS} months as our default, and right away when someone leaves: their row then shows they still have access until the removal is dated.`,
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, TODAY, EDATE, SEARCH, SUMPRODUCT, COUNTIF), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: PHYSICAL_PATH,
    kind: "faq",
    title: `Free CMMC physical access list template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free CMMC physical access list in Excel for PE.L1-b.1.viii (NIST 800-171 3.10.1, 3.10.2): every area, how entry is limited, and who is allowed in.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free CMMC physical access list template</h1>
<p class="lead">A list of the rooms, closets and cabinets where contract information is kept, how entry to each is limited,
and who is allowed in, in Excel: the record CMMC Level 1 requirement <a href="${reqPath}">${REQUIREMENT}</a> asks for
(${cite("far-52-204-21", "FAR 52.204-21(b)(1)(viii)")}: limit physical access to organizational information systems,
equipment, and the respective operating environments to authorized individuals), the same as NIST SP 800-171
<a href="/pe-l2-3-10-1">3.10.1</a> at Level 2, with columns for <a href="/pe-l2-3-10-2">3.10.2</a>. No sign-up, no
macros.</p>
<p class="cta"><a class="button" href="/${PHYSICAL_FILE}" download>Download the physical access list (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
${statusBox()}
<h2>What is in it</h2>
<ul>
  <li><strong>Areas:</strong> ${AREA_ROWS} rows, one per room, closet, cabinet or rack: what is there, whether contract
  information or the systems holding it are kept there, how entry is limited (a locked door, a badge reader, a keypad, a
  locked cabinet, an alarm zone, always staffed), who approves access and the last walk-through. Two columns marked Level 2
  say how the area is watched and whether its power, network and cooling are protected. A <em>Check</em> column names the
  first gap: contract information behind a door anyone can open, no approver, nobody on the list allowed in, or a
  walk-through older than ${REVIEW_MONTHS} months.</li>
  <li><strong>People allowed:</strong> ${PEOPLE_ROWS} rows for everyone who may enter without an escort, the cleaning crew
  and the IT provider included: the areas they may enter, their key or badge, who authorized it and when, whether they
  still need it and when it was removed. Its <em>Check</em> flags someone who no longer needs access but still has it, and a
  review older than ${REVIEW_MONTHS} months.</li>
  <li><strong>Summary:</strong> areas holding contract information, any with entry not limited, people still allowed in
  who should not be, reviews due, and the first thing an assessor would ask about.</li>
  <li><strong>Read me:</strong> each assessment objective and where the file shows it, then every column.</li>
</ul>
<h2>What a self-assessment checks</h2>
<p>The assessment objectives in ${cite("nist-800-171a", "NIST SP 800-171A")} (at Level 1, 3.10.1's four only), and where
this file answers each:</p>
<table>
<thead><tr><th>Requirement</th><th>Objective</th><th>Where it shows</th></tr></thead>
<tbody>
${obj.map((o, i) => `<tr><td>${o.nistId}${o.nistId === NIST_IDS[1] ? " (Level 2)" : ""}</td><td>${xml(o.text.charAt(0).toUpperCase() + o.text.slice(1))}</td><td>${xml(WHERE[i])}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>What a small shop usually gets wrong</h2>
<p>Our reading, not a rule:</p>
<ul>
  <li><strong>The server in an open office.</strong> The file server or network rack in a corner anyone walking to the
  break room passes. A locked closet or a locking rack is the usual fix; list it as its own area.</li>
  <li><strong>Drawings on the floor.</strong> Customer drawings printed and left at the machine are contract information in
  an area with no limit on entry. Either limit the floor or keep the drawings off it, and say which.</li>
  <li><strong>Former employees on the list.</strong> Someone who left still shows as allowed in until their key is back and
  the removal is dated. The list and the key register should agree.</li>
  <li><strong>The cleaning crew's key.</strong> Outsiders with their own key or code enter without an escort, so they belong
  on this list, not in the visitor log.</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} tracks the 15 Level 1 requirements free, with the evidence attached to each: attach this workbook to
${REQUIREMENT} and it is hashed with SHA-256 as it arrives (the <a href="/cmmc-artifact-hashing">artifact hash list</a>),
and sits beside the SSP and the pass or fail result. With it, every Level 1 requirement has a free template.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not legal advice or a certification. FAR 52.204-21, 32 CFR part 170 and your contract
govern. Not affiliated with DoD or NIST.</p>
${sourcesList(["far-52-204-21", "nist-800-171a", "nist-800-171r2"])}
${cta}`,
  };
}
