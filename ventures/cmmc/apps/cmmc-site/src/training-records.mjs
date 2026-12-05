// Free CMMC training records and personnel log (.xlsx), built with the site (nothing committed): the
// record a small defense shop keeps for NIST SP 800-171 Rev. 2 Awareness and Training (3.2.1, 3.2.2,
// 3.2.3) and Personnel Security (3.9.1, 3.9.2), the five Level 2 requirements apps/cmmc's People page
// covers (src/shared/personnel.ts).
//
// One row per person on the "People" sheet. Its first nineteen headers are the app's own People export,
// word for word and in order (personnelCsv in src/shared/personnel.ts), so the workspace's roster import
// (src/shared/personnel-import.ts) reads each to its own field, the three "Next due" columns are
// skipped by the import as the export's own, and a file exported from the app has the same shape.
// Two kinds of cell are worked out:
// - each "Next due": the training date plus the refresher interval (Summary!B3, default 12 months,
//   EDATE, which clamps 31 January to 28/29 February as the app's addMonths does), "Not trained" when
//   the training applies and has no date, blank when it does not apply (someone who has left, or
//   role-based training for someone without security duties), as the export writes it;
// - "Check today": the first gap the app's checkPersonnel would list for that person, in its order
//   (each training missing or overdue, security duties not described, no screening before CUI access,
//   screening after access; for someone who left, the departure and the access removal), then a
//   refresher due within TRAINING_DUE_SOON_DAYS, else Complete.
//
// The requirement text and the assessment objectives come from apps/cmmc's official-text.json, so the
// wording cannot drift. NIST SP 800-171 sets no refresher interval: the 12-month default is the app's
// (DEFAULT_REFRESH_MONTHS), and the page and sheet say it is the shop's choice.
//
// test/training-records.test.mjs recalculates it in LibreOffice; apps/cmmc/test/unit/
// training-records-import.test.ts imports it with the app's own reader and planner.
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { SHORT_NAME } from "./site.mjs";

export const TRAINING_PATH = "/cmmc-training-records-template";
export const TRAINING_FILE = "cmmc-training-records-template.xlsx";
export const PEOPLE_SHEET = "People";
/** Blank person rows in the published template. */
export const PEOPLE_ROWS = 300;
export const FIRST = 2;
export const LAST = FIRST + PEOPLE_ROWS - 1;
/** apps/cmmc DEFAULT_REFRESH_MONTHS. */
export const DEFAULT_REFRESH_MONTHS = 12;
/** apps/cmmc TRAINING_DUE_SOON_DAYS. */
export const DUE_SOON_DAYS = 30;
/** apps/cmmc PERSONNEL_CONTROL_IDS, as NIST numbers. */
export const NIST_IDS = ["3.2.1", "3.2.2", "3.2.3", "3.9.1", "3.9.2"];

export const YES_NO = ["Yes", "No"];
/** apps/cmmc DEPARTURE_LABEL, in DEPARTURE_KINDS order. */
export const DEPARTURES = ["Left the organization", "Transferred to a role without this access"];

/**
 * Columns of the People sheet, in order. `imported`: the field the app's roster import puts it on
 * (null: worked out here, skipped by the import).
 */
export const COLUMNS = [
  {
    key: "name",
    header: "Name",
    width: 24,
    imported: "name",
    about:
      "Everyone who uses the systems in scope: owner, office, shop floor, your outside IT contact.",
  },
  {
    key: "jobTitle",
    header: "Job title",
    width: 18,
    imported: "jobTitle",
    about: "Their job: machinist, office manager, owner.",
  },
  {
    key: "email",
    header: "Email",
    width: 26,
    imported: "email",
    about: "Their work email. The import matches people by email first, then by name.",
  },
  {
    key: "cuiAccess",
    header: "Access to systems containing CUI",
    width: 14,
    imported: "cuiAccess",
    list: YES_NO,
    about:
      "Yes when they can open the computers, accounts or folders that hold CUI (drawings or specs marked CUI). 3.9.1 asks for screening before that access.",
  },
  {
    key: "securityDuties",
    header: "Security duties",
    width: 10,
    imported: "securityDuties",
    list: YES_NO,
    about:
      "Yes for people with assigned security duties: whoever runs the accounts, the firewall, the backups or the antivirus. They need role-based training (3.2.2).",
  },
  {
    key: "dutiesDescription",
    header: "Duties",
    width: 28,
    imported: "dutiesDescription",
    about: "Which security duties they carry, so their training can be matched to them.",
  },
  {
    key: "screenedOn",
    header: "Screened on",
    width: 12,
    imported: "screenedOn",
    date: true,
    about: "The date of their screening (background check, reference check), before CUI access.",
  },
  {
    key: "screeningMethod",
    header: "Screening",
    width: 22,
    imported: "screeningMethod",
    about:
      "How they were screened: the check your policy names. Write the method, never the result or the report itself.",
  },
  {
    key: "accessGrantedOn",
    header: "Access granted on",
    width: 12,
    imported: "accessGrantedOn",
    date: true,
    about: "The date their account or access to the CUI systems was set up.",
  },
  {
    key: "awarenessOn",
    header: "Security awareness training (3.2.1)",
    width: 14,
    imported: "awarenessOn",
    date: true,
    about: "The date of their latest security awareness training. Everyone current needs it.",
  },
  {
    key: "awarenessDue",
    header: "Next due",
    width: 12,
    imported: null,
    due: "awarenessOn",
    about: "Worked out: the training date plus the refresher interval, or Not trained.",
  },
  {
    key: "roleBasedOn",
    header: "Role-based training (3.2.2)",
    width: 14,
    imported: "roleBasedOn",
    date: true,
    about:
      "The date of their latest training for their security duties. Only for people with security duties.",
  },
  {
    key: "roleBasedDue",
    header: "Next due",
    width: 12,
    imported: null,
    due: "roleBasedOn",
    about: "Worked out, as above; blank for people without security duties.",
  },
  {
    key: "insiderThreatOn",
    header: "Insider threat training (3.2.3)",
    width: 14,
    imported: "insiderThreatOn",
    date: true,
    about:
      "The date of their latest insider threat awareness training. Often part of the same course as security awareness: record the date in both if so.",
  },
  {
    key: "insiderThreatDue",
    header: "Next due",
    width: 12,
    imported: null,
    due: "insiderThreatOn",
    about: "Worked out, as above.",
  },
  {
    key: "leftOn",
    header: "Left or transferred on",
    width: 12,
    imported: "leftOn",
    date: true,
    about:
      "The day they left the company or moved to a job without this access. Keep the row: it is the 3.9.2 record.",
  },
  {
    key: "departureKind",
    header: "Departure",
    width: 22,
    imported: "departureKind",
    list: DEPARTURES,
    about: "Left the organization, or Transferred to a role without this access.",
  },
  {
    key: "accessRemovedOn",
    header: "Access removed on (3.9.2)",
    width: 12,
    imported: "accessRemovedOn",
    date: true,
    about: "The date their accounts, passwords, keys and badges were switched off or collected.",
  },
  {
    key: "notes",
    header: "Notes",
    width: 30,
    imported: "notes",
    about: "The course or provider, anything else.",
  },
  {
    key: "check",
    header: "Check today",
    width: 40,
    imported: null,
    about:
      "Worked out: the first gap an assessor would ask about for this person, a refresher due soon, or Complete.",
  },
];

const letter = (i) => String.fromCharCode(65 + i);
export const COL = Object.fromEntries(COLUMNS.map((c, i) => [c.key, letter(i)]));

/** The worked-out Check values. */
export const CHECK_TEXT = {
  departureNoDate: "Enter the date they left before the departure",
  noDeparture: "Say whether they left or transferred",
  noRemoval: "Record when access was removed (3.9.2)",
  removed: "Left: access removed",
  awarenessMissing: "No security awareness training date (3.2.1)",
  awarenessOverdue: "Security awareness training overdue (3.2.1)",
  roleBasedMissing: "No role-based training date (3.2.2)",
  roleBasedOverdue: "Role-based training overdue (3.2.2)",
  insiderMissing: "No insider threat training date (3.2.3)",
  insiderOverdue: "Insider threat training overdue (3.2.3)",
  noDuties: "Write down which security duties they carry (3.2.2)",
  noScreening: "No screening date before CUI access (3.9.1)",
  screenedLate: "Screened after access was granted (3.9.1)",
  dueSoon: `A refresher is due within ${DUE_SOON_DAYS} days`,
  complete: "Complete",
};
export const NOT_TRAINED = "Not trained";

const MONTHS = `IF(ISNUMBER(Summary!$B$3),Summary!$B$3,${DEFAULT_REFRESH_MONTHS})`;

function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

function rowFormulas(r) {
  const c = (k) => `${COL[k]}${r}`;
  const named = `TRIM(${c("name")})<>""`;
  const active = `NOT(ISNUMBER(${c("leftOn")}))`;
  const due = (on, applies) =>
    `IF(AND(${named},${active}${applies ? `,${applies}` : ""}),IF(ISNUMBER(${c(on)}),EDATE(${c(on)},${MONTHS}),"${NOT_TRAINED}"),"")`;
  const duties = `${c("securityDuties")}="Yes"`;
  const missing = (k) => `${c(k)}="${NOT_TRAINED}"`;
  // IF, not AND: AND evaluates every argument, and "" - TODAY() is #VALUE!.
  const overdue = (k) => `IF(ISNUMBER(${c(k)}),${c(k)}<TODAY(),FALSE())`;
  const soon = (k) => `IF(ISNUMBER(${c(k)}),${c(k)}-TODAY()<=${DUE_SOON_DAYS},FALSE())`;
  const left = c("leftOn");
  const departed = [
    [`TRIM(${c("departureKind")})=""`, CHECK_TEXT.noDeparture],
    [`NOT(ISNUMBER(${c("accessRemovedOn")}))`, CHECK_TEXT.noRemoval],
  ].reduceRight((acc, [cond, text]) => `IF(${cond},"${text}",${acc})`, `"${CHECK_TEXT.removed}"`);
  const current = [
    [
      `OR(TRIM(${c("departureKind")})<>"",ISNUMBER(${c("accessRemovedOn")}))`,
      CHECK_TEXT.departureNoDate,
    ],
    [missing("awarenessDue"), CHECK_TEXT.awarenessMissing],
    [overdue("awarenessDue"), CHECK_TEXT.awarenessOverdue],
    [missing("roleBasedDue"), CHECK_TEXT.roleBasedMissing],
    [overdue("roleBasedDue"), CHECK_TEXT.roleBasedOverdue],
    [missing("insiderThreatDue"), CHECK_TEXT.insiderMissing],
    [overdue("insiderThreatDue"), CHECK_TEXT.insiderOverdue],
    [`AND(${duties},TRIM(${c("dutiesDescription")})="")`, CHECK_TEXT.noDuties],
    [`AND(${c("cuiAccess")}="Yes",NOT(ISNUMBER(${c("screenedOn")})))`, CHECK_TEXT.noScreening],
    [
      `IF(AND(${c("cuiAccess")}="Yes",ISNUMBER(${c("accessGrantedOn")}),ISNUMBER(${c("screenedOn")})),${c("screenedOn")}>${c("accessGrantedOn")},FALSE())`,
      CHECK_TEXT.screenedLate,
    ],
    [
      `OR(${soon("awarenessDue")},${soon("roleBasedDue")},${soon("insiderThreatDue")})`,
      CHECK_TEXT.dueSoon,
    ],
  ].reduceRight((acc, [cond, text]) => `IF(${cond},"${text}",${acc})`, `"${CHECK_TEXT.complete}"`);
  return {
    awarenessDue: due("awarenessOn"),
    roleBasedDue: due("roleBasedOn", duties),
    insiderThreatDue: due("insiderThreatOn"),
    check: `IF(NOT(${named}),"",IF(ISNUMBER(${left}),${departed},${current}))`,
  };
}

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
}

const WRAP_KEYS = new Set(["dutiesDescription", "screeningMethod", "notes"]);

function peopleSheet(people, cached) {
  const rows = [
    row(
      1,
      COLUMNS.map((c, i) => cell(`${letter(i)}1`, c.header, S.head)),
    ),
  ];
  for (let n = 0; n < PEOPLE_ROWS; n++) {
    const r = FIRST + n;
    const own = people[n] ?? {};
    const f = rowFormulas(r);
    rows.push(
      row(
        r,
        COLUMNS.map((col, i) => {
          const ref = `${letter(i)}${r}`;
          if (col.due) return fcell(ref, f[col.key], S.date, cached);
          if (col.key === "check") return fcell(ref, f.check, S.wrap, cached);
          const style = col.date ? S.inputDate : WRAP_KEYS.has(col.key) ? S.inputWrap : S.input;
          return cell(ref, own[col.key] ?? "", style);
        }),
      ),
    );
  }
  const span = (k) => `${COL[k]}${FIRST}:${COL[k]}${LAST}`;
  const dates = COLUMNS.filter((c) => c.date)
    .map((c) => span(c.key))
    .join(" ");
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
    `<pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/>`,
    { autoFilter: `A1:${letter(COLUMNS.length - 1)}${LAST}`, validation },
  );
}

// ---- the Summary sheet ----

const rng = (k) => `${PEOPLE_SHEET}!$${COL[k]}$${FIRST}:$${COL[k]}$${LAST}`;

/** Summary lines: [label, value or formula, style]. Row numbers are fixed so tests can read them. */
export function summaryLines() {
  const named = `--(TRIM(${rng("name")})<>"")`;
  const isActive = `--NOT(ISNUMBER(${rng("leftOn")}))`;
  const applies = (k) => `(COUNT(${rng(k)})+COUNTIF(${rng(k)},"${NOT_TRAINED}"))`;
  const covered = (k) => `COUNTIF(${rng(k)},">="&TODAY())`;
  const of = (k) => `${covered(k)}&" of "&${applies(k)}`;
  const cui = `SUMPRODUCT(${named},${isActive},--(${rng("cuiAccess")}="Yes"))`;
  const screened = `SUMPRODUCT(${named},${isActive},--(${rng("cuiAccess")}="Yes"),--ISNUMBER(${rng("screenedOn")}),--((NOT(ISNUMBER(${rng("accessGrantedOn")})))+(${rng("screenedOn")}<=${rng("accessGrantedOn")})>0))`;
  const left = `SUMPRODUCT(${named},--ISNUMBER(${rng("leftOn")}))`;
  const removed = `SUMPRODUCT(${named},--ISNUMBER(${rng("leftOn")}),--ISNUMBER(${rng("accessRemovedOn")}))`;
  const open = `SUMPRODUCT(${named},--(${rng("check")}<>"${CHECK_TEXT.complete}"),--(${rng("check")}<>"${CHECK_TEXT.removed}"),--(${rng("check")}<>"${CHECK_TEXT.dueSoon}"))`;
  const dues = ["awarenessDue", "roleBasedDue", "insiderThreatDue"].map(rng).join(",");
  return [
    ["Training records: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Refresher every (months): yours to set", DEFAULT_REFRESH_MONTHS, S.input],
    ["People on the list", { f: `SUMPRODUCT(${named})` }, S.int],
    ["Current people", { f: `SUMPRODUCT(${named},${isActive})` }, S.int],
    ["Left or transferred", { f: left }, S.int],
    ["People with a gap to close", { f: open }, S.int],
    ["3.2.1 security awareness up to date", { f: of("awarenessDue") }, S.text],
    ["3.2.2 role-based training up to date", { f: of("roleBasedDue") }, S.text],
    ["3.2.3 insider threat training up to date", { f: of("insiderThreatDue") }, S.text],
    ["3.9.1 CUI access screened before access", { f: `${screened}&" of "&${cui}` }, S.text],
    ["3.9.2 departures with access removal recorded", { f: `${removed}&" of "&${left}` }, S.text],
    ["Next refresher due", { f: `IF(COUNT(${dues})=0,"None yet",MIN(${dues}))` }, S.date],
    [
      "What an assessor would ask about first",
      {
        f: `IF(B4=0,"The list is empty: add everyone who uses the systems in scope",IF(B6-${removed}>0,"People who left without a date their access was removed",IF(B7>0,"People with a gap: see the Check today column",IF(AND(B5>0,COUNTIF(${rng("securityDuties")},"Yes")=0),"Nobody is marked as having security duties (3.2.2)","Nothing open today"))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      "NIST SP 800-171 Rev. 2 does not set how often training is repeated: the interval in B3 is your organization's choice (12 months is a common one). Write it in your Awareness and Training policy and keep to it. The checks are our reading of what a self-assessment looks for, not an assessment result. Not affiliated with DoD or NIST.",
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  today: "B2",
  months: "B3",
  people: "B4",
  current: "B5",
  left: "B6",
  open: "B7",
  awareness: "B8",
  roleBased: "B9",
  insider: "B10",
  screened: "B11",
  removed: "B12",
  nextDue: "B13",
  verdict: "B14",
};

function summarySheet() {
  const rows = summaryLines().map(([label, value, style], i) =>
    row(i + 1, [
      cell(`A${i + 1}`, label, i === 0 ? S.title : style === S.note ? S.note : S.bold),
      cell(`B${i + 1}`, value, style === S.note || i === 0 ? S.text : style),
    ]),
  );
  const validation = `<dataValidations count="1"><dataValidation type="whole" operator="between" allowBlank="1" showErrorMessage="1" errorTitle="Refresher every (months)" error="A whole number of months from 1 to 60." sqref="B3"><formula1>1</formula1><formula2>60</formula2></dataValidation></dataValidations>`;
  return sheetXml(
    rows,
    `<col min="1" max="1" width="52" customWidth="1"/><col min="2" max="2" width="70" customWidth="1"/>`,
    "",
    { validation },
  );
}

/** The SP 800-171A objectives of the five requirements, from official-text.json. */
export function objectives() {
  return NIST_IDS.flatMap((id) => {
    const req = official.level2.find((x) => x.nistId === id);
    if (!req) throw new Error(`official-text.json has no ${id}`);
    return req.objectives.map((o) => ({ nistId: id, text: o }));
  });
}
/** The requirement texts, from official-text.json. */
export function requirements() {
  return NIST_IDS.map((id) => {
    const req = official.level2.find((x) => x.nistId === id);
    if (!req) throw new Error(`official-text.json has no ${id}`);
    return { nistId: id, text: req.text };
  });
}

/** Where each objective shows, in objectives() order (ours). */
export const WHERE = [
  "Not in this file: your security awareness course or policy names the risks of the shop's work with CUI.",
  "Not in this file: your list of security policies and procedures (the SSP names them).",
  "People: the Security awareness training date for every current person, managers and administrators included.",
  "People: the same date; keep the course's outline or completion certificate as evidence beside it.",
  "Not in this file: your SSP or security policy defines the security duties.",
  "People: Security duties (Yes) and Duties name who carries which ones.",
  "People: the Role-based training date for each person with security duties.",
  "Not in this file: the course content names the indicators of insider threat.",
  "People: the Insider threat training date for managers and employees.",
  "People: Screened on before Access granted on for everyone with access to CUI systems.",
  "Not in this file: your personnel security policy says how access is removed when people leave or transfer.",
  "People: Left or transferred on, Departure and Access removed on for everyone who left or moved.",
  "People: the same rows; a transfer keeps its row so the access it no longer needs is shown removed.",
];

export const READ_ME = [
  "Training records: how to use it",
  "One row per person on the People sheet: everyone who uses the computers, accounts and folders in scope, the owner and your outside IT contact included. Shaded cells are yours; the three Next due columns and Check today are worked out as you type. Keep the row of anyone who leaves: it is the record of their access being removed.",
  "Training: the date of each person's latest security awareness (3.2.1), role-based (3.2.2, only for people with security duties) and insider threat (3.2.3) training. Next due is that date plus the refresher interval on the Summary sheet (12 months unless you change it), or Not trained. NIST SP 800-171 sets no interval: it is your policy's choice.",
  "Screening and departures: for people with access to CUI systems, the date they were screened and the date access was granted (3.9.1 asks for screening first). For people who left or transferred, the date, which of the two, and the date their accounts, keys and badges were switched off (3.9.2). Write the screening method, never its result.",
  `Check today names the first gap, in this order: a departure recorded without its date, a training missing or overdue, security duties not described, no screening before CUI access, screening after access; for someone who left, the departure and the access removal. A refresher within ${DUE_SOON_DAYS} days shows as due soon, then Complete.`,
  `Moving to ${SHORT_NAME}: on its People page choose Import roster or completions and pick this file. The People sheet's first nineteen columns are the workspace's own People export, so every column but Next due and Check today lands on its field. It shows every row before anything is saved, never moves a training date backwards, and leaves out any cell it cannot read with certainty.`,
  "General information, not legal advice or a certification. Not affiliated with DoD or NIST. Free template from https://marisstella.app/cmmc/cmmc-training-records-template",
];

function readMeSheet() {
  const rows = READ_ME.map((t, i) =>
    row(i + 1, [cell(`A${i + 1}`, t, i === 0 ? S.title : S.wrap)]),
  );
  let at = READ_ME.length + 2;
  rows.push(
    row(at, [
      cell(`A${at}`, "Assessment objectives (NIST SP 800-171A) and where each shows", S.bold),
    ]),
  );
  objectives().forEach((o, i) => {
    at++;
    rows.push(row(at, [cell(`A${at}`, `${o.nistId}: ${o.text} ${WHERE[i]}`, S.wrap)]));
  });
  at += 2;
  rows.push(row(at, [cell(`A${at}`, "Columns of the People sheet", S.bold)]));
  for (const c of COLUMNS) {
    at++;
    rows.push(
      row(at, [
        cell(`A${at}`, `${c.header}${c.imported ? " (imported)" : ""}: ${c.about}`, S.wrap),
      ]),
    );
  }
  return sheetXml(rows, `<col min="1" max="1" width="140" customWidth="1"/>`, "", {});
}

export const SHEETS = [PEOPLE_SHEET, "Summary", "Read me"];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${xml(`${PEOPLE_SHEET}!$A$1:$${letter(COLUMNS.length - 1)}$${LAST}`)}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `people` (tests): rows keyed by COLUMNS keys (dates as Excel day numbers).
 * `cached` (default true) writes an empty cached result in every formula cell, so a reader that does
 * not calculate (the workspace's import) sees blank rows as blank; Excel and Sheets recalculate on
 * open. Tests pass false so LibreOffice calculates every cell. The published template is blank.
 */
export function buildTrainingRecordsWorkbook({ people = [], cached = true } = {}) {
  if (people.length > PEOPLE_ROWS) throw new Error(`at most ${PEOPLE_ROWS} people`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", peopleSheet(people, cached)],
    ["xl/worksheets/sheet2.xml", summarySheet()],
    ["xl/worksheets/sheet3.xml", readMeSheet()],
  ]);
}

// ---- the page ----

const reqPath = (id) => `/${id.toLowerCase().replaceAll(".", "-")}`;
/** "3.2.1" -> "AT.L2-3.2.1", "3.9.1" -> "PS.L2-3.9.1". */
const controlId = (nistId) => `${nistId.startsWith("3.2.") ? "AT" : "PS"}.L2-${nistId}`;

/**
 * @param {{ cite: (id: string, text?: string) => string, sourcesList: (ids: string[]) => string,
 *   cta: string, paidOn: boolean }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function trainingRecordsPage({ cite, sourcesList, cta, paidOn }) {
  const reqs = requirements();
  const obj = objectives();
  const faq = [
    {
      q: "Is there a free CMMC training records template in Excel?",
      a: `Yes: this workbook is free and needs no sign-up. One row per person with the dates of their security awareness, role-based and insider threat training, the next due date of each worked out, their screening and access dates, and for anyone who left, when their access was removed, with a check on each row and a Summary per requirement.`,
    },
    {
      q: "How often does CMMC require security awareness training?",
      a: "NIST SP 800-171 Rev. 2, which CMMC Level 2 assesses, sets no interval: requirement 3.2.1 asks that managers, system administrators and users are made aware of the security risks of their activities and of the applicable policies. How often to repeat it is your organization's choice; write it in your Awareness and Training policy and keep to it. Twelve months is a common choice and the sheet's default, and you can change it on the Summary sheet.",
    },
    {
      q: "Who needs role-based security training under 3.2.2?",
      a: "The people with assigned information security duties: whoever runs the accounts, the firewall, the backups or the antivirus, often the owner or the office manager, and your outside IT provider's contact. The assessment objectives ask that those duties are defined, assigned to named people, and that those people are trained for them. Mark them Yes under Security duties and write which duties in the Duties column.",
    },
    {
      q: "Does CMMC Level 1 require training records?",
      a: "No. The 15 Level 1 requirements of FAR 52.204-21 have no training requirement. Awareness and Training (3.2.1 to 3.2.3) and Personnel Security (3.9.1, 3.9.2) are Level 2 requirements, for shops that handle CUI.",
    },
    {
      q: "What counts as screening for 3.9.1?",
      a: "NIST SP 800-171 does not name a method: it asks that individuals are screened before they are authorized to access systems containing CUI. Your personnel security policy names the check (a background check, references, a citizenship or export-control check where your contracts need one). Record the date and the method in the sheet, never the result or the report.",
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (EDATE, TODAY, IF, COUNTIF, SUMPRODUCT), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: TRAINING_PATH,
    kind: "faq",
    title: `Free CMMC training records template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free CMMC training log in Excel: security awareness, role-based and insider threat training (3.2.1-3.2.3), screening and departures (3.9.1-3.9.2).",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free CMMC training records template</h1>
<p class="lead">A training and personnel log for a small defense shop, in Excel: who had security awareness, role-based
and insider threat training and when it is due again (NIST SP 800-171 ${reqs
      .slice(0, 3)
      .map((r) => `<a href="${reqPath(controlId(r.nistId))}">${r.nistId}</a>`)
      .join(
        ", ",
      )}), who was screened before getting access to CUI, and when the access of people who left was removed
(<a href="${reqPath(controlId("3.9.1"))}">3.9.1</a>, <a href="${reqPath(controlId("3.9.2"))}">3.9.2</a>). The five
CMMC Level 2 requirements about people, with a check on each row. No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${TRAINING_FILE}" download>Download the training records (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
<h2>What is in it</h2>
<ul>
  <li><strong>People:</strong> ${PEOPLE_ROWS} rows, one per person: name, job title, email, access to systems containing CUI,
  security duties and which ones, screening date and method, the date access was granted, the three training dates, and for
  anyone who left or transferred, the date, which of the two and when their access was removed.</li>
  <li><strong>Worked out:</strong> a <em>Next due</em> date after each training (the date plus your refresher interval, or
  Not trained; blank where it does not apply) and <em>Check today</em>, the first gap on the row: a training missing or
  overdue, security duties not described, no screening before CUI access, screening after access, a departure with no
  access removal. A refresher within ${DUE_SOON_DAYS} days shows as due soon.</li>
  <li><strong>Summary:</strong> your refresher interval (12 months unless you change it), people current and departed, each
  requirement as "covered of applies", the next refresher due and the first thing an assessor would ask about.</li>
  <li><strong>Read me:</strong> each assessment objective and where the file shows it, then every column.</li>
</ul>
<h2>The five requirements</h2>
<p>Word for word from ${cite("nist-800-171r2", "NIST SP 800-171 Rev. 2")}:</p>
<table>
<thead><tr><th>Requirement</th><th>Text</th></tr></thead>
<tbody>
${reqs.map((r) => `<tr><td><a href="${reqPath(controlId(r.nistId))}">${controlId(r.nistId)}</a></td><td>${xml(r.text)}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>What a self-assessment checks</h2>
<p>The assessment objectives in ${cite("nist-800-171a", "NIST SP 800-171A")}, and where this file answers each (our
reading). Some are answered by your policies and course content, not by a log:</p>
<table>
<thead><tr><th>Requirement</th><th>Objective</th><th>Where it shows</th></tr></thead>
<tbody>
${obj.map((o, i) => `<tr><td>${o.nistId}</td><td>${xml(o.text.charAt(0).toUpperCase() + o.text.slice(1))}</td><td>${xml(WHERE[i])}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>What a small shop usually gets wrong</h2>
<p>Our reading, not a rule:</p>
<ul>
  <li><strong>The owner and the IT contact left off.</strong> Everyone who uses the systems in scope needs awareness
  training, the people who run them included, and they are the ones with security duties.</li>
  <li><strong>Insider threat folded in without a date.</strong> If your awareness course covers insider threat, record the
  same date in both columns and keep the course outline that shows it.</li>
  <li><strong>No interval written down.</strong> The rule sets none, so an assessor reads yours: put it in the policy and
  in the Summary sheet, and keep to it.</li>
  <li><strong>Departed people deleted.</strong> The row of someone who left is the evidence for 3.9.2. Keep it, with the
  date their accounts, keys and badges were switched off (the free <a href="/cmmc-offboarding-checklist">offboarding
  checklist</a> keeps each step of a departure, dated).</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} keeps the same records on its People page, next to the SSP and the SPRS score: each person's refresher
dates on the dashboard and in your own calendar, and the five requirements counted from them. The
People sheet's first nineteen columns are the workspace's own People export, so on the People page choose <strong>Import
roster or completions</strong> and pick this workbook: every column but Next due and Check today lands on its field. It
shows every row before anything is saved, never moves a training date backwards, and can also read a training
provider's completion export. Previewing an import is free on every plan; saving people needs the Level 2
plan${paidOn ? "" : " (not on sale yet)"}.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not legal advice or a certification. NIST SP 800-171, 32 CFR part 170 and your
contract govern. Not affiliated with DoD or NIST.</p>
${sourcesList(["nist-800-171r2", "nist-800-171a"])}
${cta}`,
  };
}
