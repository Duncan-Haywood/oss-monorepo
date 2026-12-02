// Free training matrix (skills matrix) template (.xlsx), built with the site (nothing committed): the
// competence record a small machine shop keeps for ISO 9001 clause 7.2 ("Competence"). People down the
// side, the shop's own skills across the top (setups, machines, inspection, programming), a level from
// 1 to 4 where they meet, and a sheet of the level each job title needs, so the sheet itself works out
// who is working below what their job needs and which skills only one person can do alone.
//
// Why a matrix and not only a training log: an auditor asking about 7.2 wants to see what competence
// each job needs, that the people doing it have it, what was done where they did not, and how the
// shop knows the training worked. The Required by job sheet is the first, the Matrix the second, the
// Training log the third and fourth (its "Effectiveness checked on" column).
//
// ISO 9001:2015 is copyrighted: no text of it is quoted here or on the page, only the clause number
// and heading (checked by apps/cmmc against the standard's contents page, its docs/SOURCES.md). The
// checks are our reading of what auditors of machine shops ask to see.
//
// The workspace (apps/cmmc) has no skills-matrix import: the page says so, and points to what it does
// have (the ISO 9001 checklist row for 7.2, which takes this file as its evidence, and the People tab's
// CMMC security trainings). test/training-matrix.test.mjs recalculates the workbook in LibreOffice.
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { SHORT_NAME } from "./site.mjs";

export const TRAINING_MATRIX_PATH = "/training-matrix-template";
export const TRAINING_MATRIX_FILE = "training-matrix-template.xlsx";
export const MATRIX_SHEET = "Matrix";
export const SKILLS_SHEET = "Skills";
export const REQUIRED_SHEET = "Required by job";
export const LOG_SHEET = "Training log";
export const SHEETS = [MATRIX_SHEET, SKILLS_SHEET, REQUIRED_SHEET, LOG_SHEET, "Summary", "Read me"];

/** Skill columns on the Matrix and Required by job sheets (a 20-person shop rarely lists more). */
export const SKILL_COUNT = 40;
/** People rows on the Matrix. */
export const PEOPLE_ROWS = 100;
/** Job title rows on the Required by job sheet. */
export const JOB_ROWS = 30;
/** Rows on the Training log. */
export const LOG_ROWS = 500;
export const FIRST = 2;

/** The scale, 1 to 4. A blank cell means not trained. */
export const LEVELS = [
  [1, "In training: only with a trainer beside them"],
  [2, "Can do it under supervision; work checked before it moves on"],
  [3, "Works alone: sets up, runs and checks their own work"],
  [4, "Can train others and sign off their training"],
];
/** The level at which a person counts as able to do the work alone. */
export const ALONE = 3;

export const AREAS = [
  "Machining",
  "Setup",
  "Programming",
  "Inspection",
  "Assembly",
  "Finishing",
  "Shipping and receiving",
  "Quality system",
  "Safety",
  "Other",
];
export const HOW = [
  "On the job",
  "Classroom or course",
  "Read and sign",
  "Machine builder or supplier",
  "Other",
];

/** A spreadsheet column name for a 0-based index (A, Z, AA, AP). */
export function colName(i) {
  let n = i + 1;
  let s = "";
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

// ---- layout ----

/** Matrix: A Name, B Job title, then the skills, then the worked-out columns. */
const SKILL0 = 2;
export const MATRIX = {
  name: "A",
  job: "B",
  firstSkill: colName(SKILL0),
  lastSkill: colName(SKILL0 + SKILL_COUNT - 1),
  alone: colName(SKILL0 + SKILL_COUNT),
  gaps: colName(SKILL0 + SKILL_COUNT + 1),
  notes: colName(SKILL0 + SKILL_COUNT + 2),
};
export const MATRIX_HEADERS = {
  name: "Name",
  job: "Job title",
  alone: `Skills at ${ALONE} or ${ALONE + 1}`,
  gaps: "Below what the job needs",
  notes: "Notes",
};
const MATRIX_LAST = FIRST + PEOPLE_ROWS - 1;
const JOB_LAST = FIRST + JOB_ROWS - 1;
const SKILL_LAST = FIRST + SKILL_COUNT - 1;
const LOG_LAST = FIRST + LOG_ROWS - 1;

export const SKILL_COLUMNS = [
  {
    key: "skill",
    header: "Skill",
    width: 34,
    about:
      "One skill per row, in the words the shop uses: Haas VF-2 setup, 5-axis programming in Mastercam, first article inspection, CMM programming, deburr and edge break. These become the Matrix's column headings, in this order.",
  },
  {
    key: "area",
    header: "Area",
    width: 20,
    list: AREAS,
    about: "Pick from the list, for sorting.",
  },
  {
    key: "instruction",
    header: "Work instruction or procedure",
    width: 30,
    about:
      "The document the skill is trained against, if there is one (WI-012 rev C). An auditor often asks which one.",
  },
  {
    key: "alone",
    header: `People at ${ALONE} or ${ALONE + 1}`,
    width: 12,
    about: `Worked out: how many people on the Matrix are at level ${ALONE} or ${ALONE + 1} on this skill.`,
  },
  {
    key: "cover",
    header: "Cover",
    width: 32,
    about:
      "Worked out: No one works alone on it, Only one person (train a second: that person's holiday or departure stops the work), or Covered.",
  },
  { key: "notes", header: "Notes", width: 30, about: "Anything else." },
];
export const SKILL_COL = Object.fromEntries(SKILL_COLUMNS.map((c, i) => [c.key, colName(i)]));

export const COVER_TEXT = {
  none: "No one works alone on it",
  one: "Only one person: train a second",
  ok: "Covered",
};
export const GAP_TEXT = {
  noJob: "No job title",
  unknownJob: `Job not on the ${REQUIRED_SHEET} sheet`,
};

export const LOG_COLUMNS = [
  { key: "date", header: "Date trained", width: 13, style: S.inputDate },
  { key: "name", header: "Name", width: 20, style: S.input },
  { key: "skill", header: "Skill", width: 28, style: S.input },
  { key: "trainer", header: "Trained by", width: 18, style: S.input },
  { key: "how", header: "How", width: 22, style: S.input, list: HOW },
  { key: "level", header: "Level reached", width: 10, style: S.input },
  {
    key: "check",
    header: "How effectiveness was checked",
    width: 40,
    style: S.inputWrap,
  },
  { key: "checkedBy", header: "Checked by", width: 18, style: S.input },
  { key: "checkedOn", header: "Effectiveness checked on", width: 13, style: S.inputDate },
  { key: "record", header: "Certificate or record", width: 20, style: S.input },
  { key: "state", header: "State", width: 26, style: S.wrap, formula: true },
];
export const LOG_COL = Object.fromEntries(LOG_COLUMNS.map((c, i) => [c.key, colName(i)]));
export const LOG_STATE = { checked: "Checked", open: "Effectiveness not checked yet" };

// ---- helpers ----

/** A formula cell; `cached` writes an empty cached result so readers that do not calculate see "". */
function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}
function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
}
const levelValidation = (sqref, title) =>
  `<dataValidation type="whole" operator="between" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="A level from 1 to 4: 1 in training, 2 under supervision, 3 works alone, 4 can train others. Leave blank for not trained." sqref="${sqref}"><formula1>1</formula1><formula2>4</formula2></dataValidation>`;
const dateValidation = (sqref, title) =>
  `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="Enter a date, such as 2026-03-15." sqref="${sqref}"><formula1>1</formula1></dataValidation>`;
const q = (sheet) => `'${sheet}'`;
const cols = (widths) =>
  widths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join("");
/** A header row tall enough for skill names wrapped in narrow columns. */
const headRow = (cells) => `<row r="1" ht="64" customHeight="1">${cells.join("")}</row>`;

/** The skill heading formula for skill `i` (0-based): the name on the Skills sheet, or a placeholder. */
function skillHeading(i) {
  const ref = `${q(SKILLS_SHEET)}!$${SKILL_COL.skill}$${FIRST + i}`;
  return `IF(TRIM(${ref})="","(skill ${i + 1})",${ref})`;
}

// ---- the Matrix ----

export function matrixFormulas(r) {
  const skills = `${MATRIX.firstSkill}${r}:${MATRIX.lastSkill}${r}`;
  const jobs = `${q(REQUIRED_SHEET)}!$A$${FIRST}:$A$${JOB_LAST}`;
  const req = `${q(REQUIRED_SHEET)}!$B$${FIRST}:$${colName(SKILL_COUNT)}$${JOB_LAST}`;
  const name = `${MATRIX.name}${r}`;
  const job = `${MATRIX.job}${r}`;
  const need = `INDEX(${req},MATCH(${job},${jobs},0),0)`;
  return {
    alone: `IF(TRIM(${name})="","",COUNTIF(${skills},">=${ALONE}"))`,
    gaps: `IF(TRIM(${name})="","",IF(TRIM(${job})="","${GAP_TEXT.noJob}",IF(ISNA(MATCH(${job},${jobs},0)),"${GAP_TEXT.unknownJob}",SUMPRODUCT((${need}>0)*(${need}>${skills})))))`,
  };
}

function matrixSheet(people, cached) {
  const head = [cell("A1", MATRIX_HEADERS.name, S.head), cell("B1", MATRIX_HEADERS.job, S.head)];
  for (let i = 0; i < SKILL_COUNT; i++)
    head.push(fcell(`${colName(SKILL0 + i)}1`, skillHeading(i), S.head, cached));
  head.push(cell(`${MATRIX.alone}1`, MATRIX_HEADERS.alone, S.head));
  head.push(cell(`${MATRIX.gaps}1`, MATRIX_HEADERS.gaps, S.head));
  head.push(cell(`${MATRIX.notes}1`, MATRIX_HEADERS.notes, S.head));
  const rows = [headRow(head)];
  for (let n = 0; n < PEOPLE_ROWS; n++) {
    const r = FIRST + n;
    const p = people[n] ?? {};
    const f = matrixFormulas(r);
    const cells = [cell(`A${r}`, p.name ?? "", S.input), cell(`B${r}`, p.job ?? "", S.input)];
    for (let i = 0; i < SKILL_COUNT; i++)
      cells.push(cell(`${colName(SKILL0 + i)}${r}`, p.levels?.[i] ?? "", S.input));
    cells.push(fcell(`${MATRIX.alone}${r}`, f.alone, S.int, cached));
    cells.push(fcell(`${MATRIX.gaps}${r}`, f.gaps, S.wrap, cached));
    cells.push(cell(`${MATRIX.notes}${r}`, p.notes ?? "", S.inputWrap));
    rows.push(row(r, cells));
  }
  const v = [
    levelValidation(`${MATRIX.firstSkill}${FIRST}:${MATRIX.lastSkill}${MATRIX_LAST}`, "Level"),
    `<dataValidation type="list" allowBlank="1" showErrorMessage="0" sqref="B${FIRST}:B${MATRIX_LAST}"><formula1>${xml(`${q(REQUIRED_SHEET)}!$A$${FIRST}:$A$${JOB_LAST}`)}</formula1></dataValidation>`,
  ];
  return sheetXml(
    rows,
    cols([22, 20, ...Array(SKILL_COUNT).fill(7), 10, 18, 30]),
    `<pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/>`,
    {
      autoFilter: `A1:${MATRIX.notes}${MATRIX_LAST}`,
      validation: `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`,
    },
  );
}

// ---- Skills ----

function skillsSheet(skills, cached) {
  const rows = [
    row(
      1,
      SKILL_COLUMNS.map((c, i) => cell(`${colName(i)}1`, c.header, S.head)),
    ),
  ];
  for (let n = 0; n < SKILL_COUNT; n++) {
    const r = FIRST + n;
    const s = skills[n] ?? {};
    const m = colName(SKILL0 + n);
    const a = `${SKILL_COL.skill}${r}`;
    const alone = `IF(TRIM(${a})="","",COUNTIF(${q(MATRIX_SHEET)}!$${m}$${FIRST}:$${m}$${MATRIX_LAST},">=${ALONE}"))`;
    const e = `${SKILL_COL.alone}${r}`;
    const cover = `IF(TRIM(${a})="","",IF(${e}=0,"${COVER_TEXT.none}",IF(${e}=1,"${COVER_TEXT.one}","${COVER_TEXT.ok}")))`;
    rows.push(
      row(
        r,
        SKILL_COLUMNS.map((c, i) => {
          const ref = `${colName(i)}${r}`;
          if (c.key === "alone") return fcell(ref, alone, S.int, cached);
          if (c.key === "cover") return fcell(ref, cover, S.wrap, cached);
          return cell(ref, s[c.key] ?? "", c.key === "skill" ? S.input : S.inputWrap);
        }),
      ),
    );
  }
  const v = [
    listValidation(AREAS, `${SKILL_COL.area}${FIRST}:${SKILL_COL.area}${SKILL_LAST}`, "Area"),
  ];
  return sheetXml(
    rows,
    cols(SKILL_COLUMNS.map((c) => c.width)),
    `<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>`,
    { validation: `<dataValidations count="${v.length}">${v.join("")}</dataValidations>` },
  );
}

// ---- Required by job ----

function requiredSheet(jobs, cached) {
  const head = [cell("A1", "Job title", S.head)];
  for (let i = 0; i < SKILL_COUNT; i++)
    head.push(fcell(`${colName(1 + i)}1`, skillHeading(i), S.head, cached));
  const rows = [headRow(head)];
  for (let n = 0; n < JOB_ROWS; n++) {
    const r = FIRST + n;
    const j = jobs[n] ?? {};
    const cells = [cell(`A${r}`, j.job ?? "", S.input)];
    for (let i = 0; i < SKILL_COUNT; i++)
      cells.push(cell(`${colName(1 + i)}${r}`, j.levels?.[i] ?? "", S.input));
    rows.push(row(r, cells));
  }
  const v = [
    levelValidation(`B${FIRST}:${colName(SKILL_COUNT)}${JOB_LAST}`, "Level the job needs"),
  ];
  return sheetXml(
    rows,
    cols([22, ...Array(SKILL_COUNT).fill(7)]),
    `<pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/>`,
    { validation: `<dataValidations count="${v.length}">${v.join("")}</dataValidations>` },
  );
}

// ---- Training log ----

function logSheet(entries, cached) {
  const rows = [
    row(
      1,
      LOG_COLUMNS.map((c, i) => cell(`${colName(i)}1`, c.header, S.head)),
    ),
  ];
  for (let n = 0; n < LOG_ROWS; n++) {
    const r = FIRST + n;
    const e = entries[n] ?? {};
    const name = `${LOG_COL.name}${r}`;
    const on = `${LOG_COL.checkedOn}${r}`;
    const state = `IF(TRIM(${name})="","",IF(ISNUMBER(${on}),"${LOG_STATE.checked}","${LOG_STATE.open}"))`;
    rows.push(
      row(
        r,
        LOG_COLUMNS.map((c, i) => {
          const ref = `${colName(i)}${r}`;
          if (c.formula) return fcell(ref, state, c.style, cached);
          return cell(ref, e[c.key] ?? "", c.style);
        }),
      ),
    );
  }
  const span = (k) => `${LOG_COL[k]}${FIRST}:${LOG_COL[k]}${LOG_LAST}`;
  const v = [
    listValidation(HOW, span("how"), "How"),
    levelValidation(span("level"), "Level reached"),
    dateValidation(span("date"), "Date trained"),
    dateValidation(span("checkedOn"), "Effectiveness checked on"),
  ];
  return sheetXml(
    rows,
    cols(LOG_COLUMNS.map((c) => c.width)),
    `<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>`,
    {
      autoFilter: `A1:${colName(LOG_COLUMNS.length - 1)}${LOG_LAST}`,
      validation: `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`,
    },
  );
}

// ---- Summary ----

/** Summary lines: [label, value or formula, style]. Row numbers are fixed so tests can read them. */
export function summaryLines() {
  const mx = (c) => `${q(MATRIX_SHEET)}!$${c}$${FIRST}:$${c}$${MATRIX_LAST}`;
  const sk = (c) => `${q(SKILLS_SHEET)}!$${c}$${FIRST}:$${c}$${SKILL_LAST}`;
  const lg = (c) => `${q(LOG_SHEET)}!$${c}$${FIRST}:$${c}$${LOG_LAST}`;
  return [
    ["Training matrix: summary", "", S.title],
    ["People on the matrix", { f: `COUNTIF(${mx(MATRIX.name)},"?*")` }, S.int],
    ["Skills on the list", { f: `COUNTIF(${sk(SKILL_COL.skill)},"?*")` }, S.int],
    [
      "Job titles with the levels they need",
      { f: `COUNTIF(${q(REQUIRED_SHEET)}!$A$${FIRST}:$A$${JOB_LAST},"?*")` },
      S.int,
    ],
    ["People below what their job needs", { f: `COUNTIF(${mx(MATRIX.gaps)},">0")` }, S.int],
    ["Skills short of what jobs need, in total", { f: `SUM(${mx(MATRIX.gaps)})` }, S.int],
    [
      "People with no job title, or one not on the Required by job sheet",
      {
        f: `COUNTIF(${mx(MATRIX.gaps)},"${GAP_TEXT.noJob}")+COUNTIF(${mx(MATRIX.gaps)},"${GAP_TEXT.unknownJob}")`,
      },
      S.int,
    ],
    [
      "Skills no one does alone",
      { f: `COUNTIF(${sk(SKILL_COL.cover)},"${COVER_TEXT.none}")` },
      S.int,
    ],
    [
      "Skills only one person does alone",
      { f: `COUNTIF(${sk(SKILL_COL.cover)},"${COVER_TEXT.one}")` },
      S.int,
    ],
    ["Training on the log", { f: `COUNTIF(${lg(LOG_COL.name)},"?*")` }, S.int],
    [
      "Training with no effectiveness check yet",
      { f: `COUNTIF(${lg(LOG_COL.state)},"${LOG_STATE.open}")` },
      S.int,
    ],
    [
      "What an auditor would ask about first",
      {
        f: `IF(B2=0,"The matrix is empty: add everyone whose work affects the parts you ship",IF(B4=0,"No job has its levels set: fill in the Required by job sheet",IF(B5>0,"People working below what their job needs: plan their training, and check their work until then",IF(B7>0,"People whose job title has no levels set on the Required by job sheet",IF(B11>0,"Training with no effectiveness check: record how you know it worked",IF(B9>0,"Skills only one person can do alone: train a second","No gaps today"))))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      "ISO 9001 clause 7.2 (competence) is where an auditor asks about this matrix. The checks here are our reading of what auditors of machine shops ask to see, not the standard's text; you need your own copy of ISO 9001. The skills and the levels each job needs are the shop's to set. Not affiliated with ISO.",
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  people: "B2",
  skills: "B3",
  jobs: "B4",
  belowJob: "B5",
  gaps: "B6",
  noJob: "B7",
  noOne: "B8",
  onlyOne: "B9",
  logged: "B10",
  unchecked: "B11",
  verdict: "B12",
};

function summarySheet() {
  const rows = summaryLines().map(([label, value, style], i) =>
    row(i + 1, [
      cell(`A${i + 1}`, label, i === 0 ? S.title : style === S.note ? S.note : S.bold),
      cell(`B${i + 1}`, value, style === S.note || i === 0 ? S.text : style),
    ]),
  );
  return sheetXml(rows, cols([56, 80]), "", {});
}

// ---- Read me ----

export const READ_ME = [
  "Training matrix: how to use it",
  `Fill it in this order. 1. Skills: one row per skill the shop's work needs (setups, machines, programming, inspection, deburr, packing), up to ${SKILL_COUNT}. They become the column headings on the other sheets. 2. Required by job: one row per job title, with the level each job needs on each skill (blank: the job does not need it). 3. Matrix: one row per person, with their job title and their level on each skill. 4. Training log: one row each time someone is trained, and how you checked it worked.`,
  `The levels: ${LEVELS.map(([n, t]) => `${n} ${t}`).join("; ")}. Blank means not trained. Use your own definitions if you have them, and write them here so everyone reads the levels the same way.`,
  `Worked out as you type: on the Matrix, how many skills each person does alone (level ${ALONE} or ${ALONE + 1}) and how many of the skills their job needs they are below; on Skills, how many people do each one alone and whether only one person can (the job that stops when they are off); on the Training log, whether each training's effectiveness was checked. The Summary counts them and says what an auditor would ask about first.`,
  "Effectiveness: for each training, write down how you know it worked, such as the first-off part passed inspection, a setup observed and signed off, or a sample of their inspection reports checked. That record is what an auditor asks for most, and shops miss it most.",
  `ISO 9001 clause 7.2 (competence) is where an auditor asks about this. Our reading, not the standard's text: the competence each job needs is set down, people doing work that affects quality have it (by education, training or experience), where they do not something is done about it and checked, and records show it. AS9100 and customer flow-downs add their own asks, which this template does not cover.`,
  `In the ${SHORT_NAME}: its ISO 9001 checklist has a row for 7.2, where this file can be attached as the evidence, and its People tab keeps the CMMC security trainings (AT.L2-3.2.1 to 3.2.3) with their due dates. It does not import this matrix yet.`,
  `General information, not a certification or legal advice. Not affiliated with ISO. Free template from https://marisstella.app/cmmc${TRAINING_MATRIX_PATH}`,
];

function readMeSheet() {
  const rows = READ_ME.map((t, i) =>
    row(i + 1, [cell(`A${i + 1}`, t, i === 0 ? S.title : S.wrap)]),
  );
  let at = READ_ME.length + 2;
  rows.push(row(at, [cell(`A${at}`, "Columns of the Skills sheet", S.bold)]));
  for (const c of SKILL_COLUMNS) {
    at += 1;
    rows.push(row(at, [cell(`A${at}`, `${c.header}: ${c.about}`, S.wrap)]));
  }
  return sheetXml(rows, cols([140]), "", {});
}

// ---- the workbook ----

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${xml(`${q(MATRIX_SHEET)}!$A$1:$${MATRIX.notes}$${MATRIX_LAST}`)}</definedName><definedName name="_xlnm._FilterDatabase" localSheetId="3" hidden="1">${xml(`${q(LOG_SHEET)}!$A$1:$${colName(LOG_COLUMNS.length - 1)}$${LOG_LAST}`)}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. Tests pass `skills` ({skill, area, ...}), `jobs` ({job, levels: [n per
 * skill]}), `people` ({name, job, levels}) and `log` (LOG_COLUMNS keys) with `cached: false`, so
 * LibreOffice calculates every cell. The published template is blank, with an empty cached result in
 * every formula cell (Excel and Sheets recalculate on open).
 */
export function buildTrainingMatrixWorkbook({
  skills = [],
  jobs = [],
  people = [],
  log = [],
  cached = true,
} = {}) {
  if (skills.length > SKILL_COUNT) throw new Error(`at most ${SKILL_COUNT} skills`);
  if (people.length > PEOPLE_ROWS) throw new Error(`at most ${PEOPLE_ROWS} people`);
  if (jobs.length > JOB_ROWS) throw new Error(`at most ${JOB_ROWS} jobs`);
  if (log.length > LOG_ROWS) throw new Error(`at most ${LOG_ROWS} log rows`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", matrixSheet(people, cached)],
    ["xl/worksheets/sheet2.xml", skillsSheet(skills, cached)],
    ["xl/worksheets/sheet3.xml", requiredSheet(jobs, cached)],
    ["xl/worksheets/sheet4.xml", logSheet(log, cached)],
    ["xl/worksheets/sheet5.xml", summarySheet()],
    ["xl/worksheets/sheet6.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/**
 * @param {{ cite: (id: string, text?: string) => string, sourcesList: (ids: string[]) => string,
 *   cta: string, paidOn: boolean }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function trainingMatrixPage({ cite, sourcesList, cta, paidOn }) {
  const faq = [
    {
      q: "Is there a free training matrix template in Excel?",
      a: `Yes: this workbook is free and needs no sign-up. Up to ${SKILL_COUNT} skills and ${PEOPLE_ROWS} people, a level from 1 to 4 where they meet, a sheet of the level each job title needs, a training log with an effectiveness check per entry, and a Summary of who is below what their job needs and which skills only one person can do alone. No macros.`,
    },
    {
      q: "What is the difference between a training matrix and a skills matrix?",
      a: "Most shops use the words for the same sheet: people down the side, skills across the top, a level where they meet. Some call the version with levels a skills matrix and a plain yes/no grid of courses taken a training matrix. This template has levels, because an auditor's question is whether someone can do the job, not only whether they sat the course.",
    },
    {
      q: "What does ISO 9001 require for competence and training?",
      a: "Clause 7.2 (competence) is where an auditor asks about it. Our reading, not the standard's text: the shop sets down the competence each job affecting quality needs, makes sure the people doing it have it through education, training or experience, acts where they do not and checks that the action worked, and keeps records as evidence. In a machine shop that usually means a matrix like this one, training records, and a note of how each training was checked. You need your own copy of ISO 9001.",
    },
    {
      q: "How do you show training effectiveness to an auditor?",
      a: "Write down, for each training, how you know it worked: the first-off part passed inspection, a setup observed and signed off by a level 4, a sample of the person's inspection reports checked, or a test. The Training log has a column for how it was checked and a date, and the Summary counts the training with no check yet. A sign-in sheet alone shows attendance, not competence.",
    },
    {
      q: "Is this the same as CMMC training records?",
      a: `No. CMMC Level 2 asks for security awareness and role-based security training (AT.L2-3.2.1 to 3.2.3), which the free <a href="/cmmc-training-records-template">CMMC training records template</a> covers. This matrix is the ISO 9001 competence record for the shop's work. A shop under both keeps both; the security trainings can go on this matrix as skills too.`,
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (COUNTIF, SUMPRODUCT, INDEX, MATCH), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: TRAINING_MATRIX_PATH,
    kind: "faq",
    title: `Free training matrix template for ISO 9001 (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free training and skills matrix in Excel for machine shops: levels 1 to 4, what each job needs, who is below it, effectiveness checks. ISO 9001 7.2.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free training matrix template for ISO 9001</h1>
<p class="lead">A training matrix (or skills matrix) for a small machine shop, in Excel: people down the side, your setups,
machines, programming and inspection skills across the top, and a level from 1 to 4 where they meet. Set the level each job
needs and the sheet shows who is working below it, and which skills only one person can do alone. It is the record an ISO 9001
auditor asks for under clause 7.2 (${cite("iso-9001-2015", "ISO 9001:2015")}, competence). No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${TRAINING_MATRIX_FILE}" download>Download the training matrix (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
<h2>What is in it</h2>
<ul>
  <li><strong>Skills:</strong> up to ${SKILL_COUNT} skills in your own words (Haas VF-2 setup, first article inspection, CMM
  programming, deburr), each with its area and the work instruction it is trained against. Worked out: how many people do each
  one alone, and a flag where no one or only one person does.</li>
  <li><strong>Required by job:</strong> one row per job title (machinist, setup machinist, inspector, programmer), with the
  level each job needs on each skill.</li>
  <li><strong>Matrix:</strong> ${PEOPLE_ROWS} people rows, each with a job title and a level per skill. Worked out: how many
  skills each person does alone, and how many of the skills their job needs they are below.</li>
  <li><strong>Training log:</strong> one row per training: who, what, by whom, how, the level reached, and how and when its
  effectiveness was checked.</li>
  <li><strong>Summary:</strong> people below what their job needs, skills only one person covers, training with no
  effectiveness check, and the first thing an auditor would ask about.</li>
</ul>
<h2>The levels</h2>
<ol>
${LEVELS.map(([n, t]) => `  <li value="${n}"><strong>${n}</strong>: ${t}.</li>`).join("\n")}
</ol>
<p>Blank means not trained. Level ${ALONE} is the line that matters most: it is where someone runs the work without their parts
being checked by someone else first. If your shop already defines its levels, write yours on the Read me sheet.</p>
<h2>What an auditor looks for under 7.2</h2>
<p>Our reading, not the standard's text (ISO 9001 is copyrighted, so you need your own copy):</p>
<ul>
  <li><strong>The competence each job needs is written down</strong>, not only known to the owner. The Required by job sheet
  is that record.</li>
  <li><strong>The people doing the work have it</strong>, by training, education or experience, and the matrix shows it. An
  experienced machinist hired in can be entered at their level, with a note of how it was judged.</li>
  <li><strong>Where someone is short, something is done about it</strong>: training planned, and their work checked until
  then. The Summary lists them.</li>
  <li><strong>The training was checked to have worked</strong>, and that check is recorded. Auditors ask for this one most,
  and shops miss it most.</li>
</ul>
<h2>The skill only one person has</h2>
<p>In a shop of ten or twenty, the five-axis programmer or the only person who can set up the Swiss is often one person. The
Skills sheet flags each skill no one or only one person does alone, so the matrix doubles as a plan for who to train next,
before a holiday or a resignation stops a job. That is not an ISO requirement, just the reason many owners keep the matrix
after the audit.</p>
<h2>In the workspace</h2>
<p>${SHORT_NAME}'s ISO 9001 checklist has a row for 7.2: attach the filled-in matrix there as its evidence, and a training
record you attach to AT.L2-3.2.2 shows under 7.2 as well, without a second upload. Its People tab keeps the CMMC security
trainings with their due dates in your calendar. It does not import this matrix yet; the file stays yours, in your own format.
The ISO 9001 checklist is on the Level 2 + Quality plan${paidOn ? "" : " (not on sale yet)"}.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not a certification or legal advice. The skills and levels are the shop's to set. Not affiliated with ISO.</p>
${sourcesList(["iso-9001-2015"])}
${cta}`,
  };
}
