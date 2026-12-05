// Free CMMC employee offboarding checklist (.xlsx), built with the site (nothing committed): one row
// per person who leaves or moves to a job without CUI access, with the steps a small defense shop
// takes so that NIST SP 800-171 Rev. 2 3.9.2 ("Ensure that organizational systems containing CUI are
// protected during and after personnel actions such as terminations and transfers") has a dated
// record behind it, plus the steps that touch 3.1.1 (access limited to authorized users), 3.5.2
// (credentials), 3.8 (media) and 3.10.5 (keys, badges and codes).
//
// One record sheet, "Departures", with a worked-out Check naming the first open step (access not
// removed, shared passwords not changed, laptop or media not back, keys not collected, CUI files not
// handed over, a transfer's access not matched to the new role). A Summary counts what is open, and
// the Read me maps the three SP 800-171A objectives of 3.9.2 (taken from apps/cmmc's
// official-text.json, so the wording cannot drift) to the columns that show each.
//
// SP 800-171 Rev. 2 sets no time limit for removing access. The one-day window the Check uses
// (ACCESS_DAYS) is the template's default, stated as ours on the page and in the file.
//
// The workspace's People page (apps/cmmc src/shared/personnel.ts) keeps the departure and the date
// access was removed per person; this file is the step-by-step record behind that date, attached as
// evidence on PS.L2-3.9.2 and hashed on arrival. There is no app import for it;
// test/offboarding-checklist.test.mjs recalculates it in LibreOffice.
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { SHORT_NAME } from "./site.mjs";
import { DEPARTURES } from "./training-records.mjs";

export const OFFBOARDING_PATH = "/cmmc-offboarding-checklist";
export const OFFBOARDING_FILE = "cmmc-offboarding-checklist.xlsx";
export const SHEET = "Departures";
export const ROWS = 200;
export const FIRST = 2;
export const LAST = FIRST + ROWS - 1;
/** Days after the last day by which access should be off: the template's default, not a rule. */
export const ACCESS_DAYS = 1;
/** The requirement this file is evidence for, and the others its steps touch. */
export const REQUIREMENT = "PS.L2-3.9.2";
export const NIST_ID = "3.9.2";
export const RELATED_IDS = ["3.1.1", "3.5.2", "3.8.3", "3.10.5"];

export const YES_NO = ["Yes", "No"];
export { DEPARTURES };

const letter = (i) => String.fromCharCode(65 + i);

/** Departures columns. `check`: worked out. */
export const COLUMNS = [
  { key: "name", header: "Name", width: 22, about: "The person leaving or changing jobs." },
  { key: "role", header: "Role", width: 18, about: "Their job, such as machinist, office, owner." },
  {
    key: "kind",
    header: "Departure",
    width: 22,
    list: DEPARTURES,
    about:
      "Left the organization, or Transferred to a role without this access (the two personnel actions 3.9.2 names). The same words as the training records template and the workspace's People page.",
  },
  {
    key: "lastDay",
    header: "Last day (or transfer date)",
    width: 13,
    date: true,
    about:
      "Their last working day, or the day they moved to the new job. A date ahead of today is a planned departure.",
  },
  {
    key: "cui",
    header: "Had CUI access",
    width: 10,
    list: YES_NO,
    about:
      "Yes when they could open the computers, accounts or folders that hold CUI (drawings or specs marked CUI).",
  },
  {
    key: "accessOff",
    header: "Access removed on (3.9.2)",
    width: 13,
    date: true,
    about: `The day every login was turned off or, for a transfer, cut back: computer, email, cloud storage, ERP or CAM software, VPN and remote support tools, and their MFA. The Check asks for it within ${ACCESS_DAYS} day of the last day (our default, not a rule).`,
  },
  {
    key: "shared",
    header: "Knew shared passwords",
    width: 10,
    list: YES_NO,
    about:
      "Yes when they knew a password others still use: a shared machine login, the Wi-Fi, the alarm panel's admin, a supplier portal.",
  },
  {
    key: "sharedOn",
    header: "Shared passwords changed on",
    width: 13,
    date: true,
    about: "The day those passwords were changed. Never write a password in this file.",
  },
  {
    key: "devices",
    header: "Had company laptop, phone or media",
    width: 12,
    list: YES_NO,
    about: "Yes when they had a company laptop, phone, tablet, USB stick or drive.",
  },
  {
    key: "devicesOn",
    header: "Devices and media returned on",
    width: 13,
    date: true,
    about:
      "The day they came back. A drive that held CUI and is reused or thrown away is wiped or destroyed first (3.8.3; the media sanitization log).",
  },
  {
    key: "keys",
    header: "Held keys, badges or codes",
    width: 10,
    list: YES_NO,
    about: "Yes when they had a key, badge or fob, or knew an alarm code or lock combination.",
  },
  {
    key: "keysOn",
    header: "Keys collected or codes changed on",
    width: 13,
    date: true,
    about:
      "The day the keys and badges came back, the badge was switched off, or the code was changed (3.10.5; the visitor log template's Access devices sheet).",
  },
  {
    key: "filesOn",
    header: "CUI files handed over on",
    width: 13,
    date: true,
    about:
      "For someone with CUI access: the day their CUI files (local folders, email, personal notes) were handed to a named person and copies elsewhere were removed. Only checked when Had CUI access is Yes.",
  },
  {
    key: "matchedOn",
    header: "New role's access set on",
    width: 13,
    date: true,
    about:
      "For a transfer: the day their accounts were set to what the new job needs (the third 3.9.2 objective). Only checked for a transfer.",
  },
  {
    key: "doneBy",
    header: "Done by",
    width: 16,
    about:
      "Who did the steps or signed off on them: the owner, the office manager, the IT provider.",
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first open step on the row, or Complete.",
  },
  {
    key: "notes",
    header: "Notes",
    width: 28,
    wrap: true,
    about:
      "Anything else, and why a step was late (a note here clears the late-access flag once the access is off).",
  },
];

export const COL = Object.fromEntries(COLUMNS.map((c, i) => [c.key, letter(i)]));

export const CHECK_TEXT = {
  noKind: "Choose the departure",
  noDay: "Enter the last day",
  questions: "Answer every Yes/No column",
  planned: "Planned: remove access on the last day",
  noAccess: "Access not removed",
  late: "Access removed late: say why in Notes",
  shared: "Change the shared passwords they knew",
  devices: "Collect the laptop, phone and media",
  keys: "Collect keys and badges or change the codes",
  files: "Hand over their CUI files",
  matched: "Set the new role's access",
  complete: "Complete",
};

function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

const chain = (pairs, last) =>
  pairs.reduceRight((acc, [cond, text]) => `IF(${cond},"${text}",${acc})`, `"${last}"`);

export function checkFormula(r) {
  const c = (k) => `${COL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const noDate = (k) => `NOT(ISNUMBER(${c(k)}))`;
  const yes = (k) => `${c(k)}="Yes"`;
  const body = chain(
    [
      [blank("kind"), CHECK_TEXT.noKind],
      [noDate("lastDay"), CHECK_TEXT.noDay],
      [
        `OR(${blank("cui")},${blank("shared")},${blank("devices")},${blank("keys")})`,
        CHECK_TEXT.questions,
      ],
      [`AND(${noDate("accessOff")},${c("lastDay")}>TODAY())`, CHECK_TEXT.planned],
      [noDate("accessOff"), CHECK_TEXT.noAccess],
      [`AND(${c("accessOff")}-${c("lastDay")}>${ACCESS_DAYS},${blank("notes")})`, CHECK_TEXT.late],
      [`AND(${yes("shared")},${noDate("sharedOn")})`, CHECK_TEXT.shared],
      [`AND(${yes("devices")},${noDate("devicesOn")})`, CHECK_TEXT.devices],
      [`AND(${yes("keys")},${noDate("keysOn")})`, CHECK_TEXT.keys],
      [`AND(${yes("cui")},${noDate("filesOn")})`, CHECK_TEXT.files],
      [`AND(${c("kind")}="${DEPARTURES[1]}",${noDate("matchedOn")})`, CHECK_TEXT.matched],
    ],
    CHECK_TEXT.complete,
  );
  return `IF(${blank("name")},"",${body})`;
}

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
}

function recordSheet(rowsIn, cached) {
  const rows = [
    row(
      1,
      COLUMNS.map((c, i) => cell(`${letter(i)}1`, c.header, S.head)),
    ),
  ];
  for (let n = 0; n < ROWS; n++) {
    const r = FIRST + n;
    const own = rowsIn[n] ?? {};
    rows.push(
      row(
        r,
        COLUMNS.map((col, i) => {
          const ref = `${letter(i)}${r}`;
          if (col.check) return fcell(ref, checkFormula(r), S.wrap, cached);
          const style = col.date ? S.inputDate : col.wrap ? S.inputWrap : S.input;
          return cell(ref, own[col.key] ?? "", style);
        }),
      ),
    );
  }
  const span = (i) => `${letter(i)}${FIRST}:${letter(i)}${LAST}`;
  const dates = COLUMNS.map((c, i) => (c.date ? span(i) : null))
    .filter(Boolean)
    .join(" ");
  const v = [
    ...COLUMNS.flatMap((c, i) => (c.list ? [listValidation(c.list, span(i), c.header)] : [])),
    `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Date" error="Enter a date, such as 2026-03-15." sqref="${dates}"><formula1>1</formula1></dataValidation>`,
  ];
  const cols = COLUMNS.map(
    (c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"/>`,
  ).join("");
  return sheetXml(
    rows,
    cols,
    `<pane xSplit="1" ySplit="1" topLeftCell="B2" activePane="bottomRight" state="frozen"/>`,
    {
      autoFilter: `A1:${letter(COLUMNS.length - 1)}${LAST}`,
      validation: `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`,
    },
  );
}

// ---- Summary ----

const rng = (k) => `'${SHEET}'!$${COL[k]}$${FIRST}:$${COL[k]}$${LAST}`;

/** Summary lines: [label, value or formula, style]. Row numbers are fixed (SUMMARY). */
export function summaryLines() {
  const n = (t) => `COUNTIF(${rng("check")},"${t}")`;
  return [
    ["Offboarding checklist: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Departures logged", { f: `COUNTIF(${rng("name")},"?*")` }, S.int],
    ["Of them transfers", { f: `COUNTIF(${rng("kind")},"${DEPARTURES[1]}")` }, S.int],
    ["Complete", { f: n(CHECK_TEXT.complete) }, S.int],
    ["Planned (last day ahead)", { f: n(CHECK_TEXT.planned) }, S.int],
    ["Access not removed", { f: n(CHECK_TEXT.noAccess) }, S.int],
    ["Access removed late, no reason noted", { f: n(CHECK_TEXT.late) }, S.int],
    ["Shared passwords not changed", { f: n(CHECK_TEXT.shared) }, S.int],
    ["Laptops, phones or media not back", { f: n(CHECK_TEXT.devices) }, S.int],
    ["Keys or codes not collected or changed", { f: n(CHECK_TEXT.keys) }, S.int],
    ["CUI files not handed over", { f: n(CHECK_TEXT.files) }, S.int],
    ["Transfers without the new role's access set", { f: n(CHECK_TEXT.matched) }, S.int],
    [
      "Rows missing a departure, date or answer",
      { f: `${n(CHECK_TEXT.noKind)}+${n(CHECK_TEXT.noDay)}+${n(CHECK_TEXT.questions)}` },
      S.int,
    ],
    [
      "What an assessor would ask about first",
      {
        f: `IF(B3=0,"No departures logged: add everyone who left or changed jobs since your last assessment",IF(B7>0,"People who left with their access still on: turn it off today",IF(B9+B11>0,"Shared passwords or codes a former employee still knows",IF(B10>0,"Company devices or media not returned",IF(B12+B13>0,"CUI files or a transfer's access not dealt with",IF(B8>0,"Access removed late with no reason noted",IF(B14>0,"Rows with a missing departure, date or answer","Nothing open today")))))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      `Evidence for NIST SP 800-171 ${NIST_ID} (${REQUIREMENT}) at CMMC Level 2, with steps that also touch ${RELATED_IDS.join(", ")}. SP 800-171 Rev. 2 sets no time limit and no checklist: the ${ACCESS_DAYS}-day window and the steps are our reading of what a self-assessment looks for. General information, not legal advice or a certification. Not affiliated with DoD or NIST.`,
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  today: "B2",
  logged: "B3",
  transfers: "B4",
  complete: "B5",
  planned: "B6",
  noAccess: "B7",
  late: "B8",
  shared: "B9",
  devices: "B10",
  keys: "B11",
  files: "B12",
  matched: "B13",
  incomplete: "B14",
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

/** The SP 800-171A objectives for 3.9.2, from apps/cmmc's extracted official text. */
export function objectives() {
  const req = official.level2.find((x) => x.nistId === NIST_ID);
  if (!req) throw new Error(`official-text.json has no ${NIST_ID}`);
  return req.objectives.map((o) => ({ nistId: NIST_ID, text: o }));
}

/** The requirement text of 3.9.2 and the related ones, from the same file. */
export function requirementText(id) {
  const req = official.level2.find((x) => x.nistId === id);
  if (!req) throw new Error(`official-text.json has no ${id}`);
  return req.text;
}

/** Which columns show each objective, in objectives() order. */
export const WHERE = [
  "This workbook used for every departure is the process; write the same steps in your personnel security policy (who does them, and within how long).",
  "Departures: Access removed on, Shared passwords changed on, and Keys collected or codes changed on, each dated against the last day.",
  "Departures: New role's access set on for a transfer, and Devices and media returned on and CUI files handed over on for everyone.",
];

export const READ_ME = [
  "Offboarding checklist: how to use it",
  `Evidence for NIST SP 800-171 ${NIST_ID}, which reads: "${requirementText(NIST_ID)}" At CMMC Level 2 it is ${REQUIREMENT}. Shaded cells are yours; the Check column is worked out as you type.`,
  `One row per person who leaves the company or moves to a job without the access they had, filled in on their last day. Answer the four Yes/No columns, then date each step as it is done. The Check names the first open step: access not removed (or removed more than ${ACCESS_DAYS} day after the last day with no reason in Notes: our default, not a rule), shared passwords not changed, a laptop, phone or USB stick not back, keys or codes not collected or changed, CUI files not handed over, a transfer's new access not set.`,
  "Never write a password, an alarm code or a lock combination in this file: the columns record the date it was changed, not the value.",
  "SP 800-171 Rev. 2 sets no time limit and no list of steps. Write yours in your personnel security policy and keep to it; this file shows you did.",
  `Moving to ${SHORT_NAME}: the People page keeps each person's departure and the date access was removed, and the SSP counts them under 3.9.2; attach this file as evidence on ${REQUIREMENT}. Every file is hashed with SHA-256 as it arrives.`,
  `General information, not legal advice or a certification. Not affiliated with DoD or NIST. Free template from https://marisstella.app/cmmc${OFFBOARDING_PATH}`,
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
  at += 2;
  rows.push(row(at, [cell(`A${at}`, "Other requirements the steps touch", S.bold)]));
  for (const id of RELATED_IDS) {
    at += 1;
    rows.push(row(at, [cell(`A${at}`, `${id}: ${requirementText(id)}`, S.wrap)]));
  }
  at += 2;
  rows.push(row(at, [cell(`A${at}`, `Columns of the ${SHEET} sheet`, S.bold)]));
  for (const c of COLUMNS) {
    at += 1;
    rows.push(row(at, [cell(`A${at}`, `${c.header}: ${c.about}`, S.wrap)]));
  }
  return sheetXml(rows, `<col min="1" max="1" width="140" customWidth="1"/>`, "", {});
}

export const SHEETS = [SHEET, "Summary", "Read me"];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${xml(`'${SHEET}'!$A$1:$${letter(COLUMNS.length - 1)}$${LAST}`)}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `departures` (tests): rows keyed by column keys (dates as Excel day numbers).
 * `cached` (default true) writes an empty cached result in every formula cell; tests pass false so
 * LibreOffice calculates every cell. The published template is blank.
 */
export function buildOffboardingWorkbook({ departures = [], cached = true } = {}) {
  if (departures.length > ROWS) throw new Error(`at most ${ROWS} departures`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", recordSheet(departures, cached)],
    ["xl/worksheets/sheet2.xml", summarySheet()],
    ["xl/worksheets/sheet3.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/**
 * @param {{ cite: (id: string, text?: string) => string, statusBox: () => string,
 *   sourcesList: (ids: string[]) => string, cta: string }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function offboardingPage({ cite, statusBox, sourcesList, cta }) {
  const reqPath = `/${REQUIREMENT.toLowerCase().replaceAll(".", "-")}`;
  const obj = objectives();
  const faq = [
    {
      q: "Does CMMC require an offboarding checklist?",
      a: `Not by name. Level 2 requirement ${REQUIREMENT} (NIST SP 800-171 ${NIST_ID}) asks that systems containing CUI are protected during and after terminations and transfers, and its assessment objectives look for a policy or process for ending system access and credentials with each personnel action, access and credentials actually ended, and the system protected after a transfer. A checklist filled in for every departure is the usual way a small shop shows the process exists and was followed.`,
    },
    {
      q: "How fast do we have to turn off a former employee's access?",
      a: `NIST SP 800-171 Rev. 2 sets no time limit. Pick one in your personnel security policy and keep to it. The sheet flags access removed more than ${ACCESS_DAYS} day after the last day unless Notes says why; that window is our default, not a rule. For someone fired or leaving on bad terms, most shops turn access off before the conversation ends.`,
    },
    {
      q: "Does Level 1 need this?",
      a: "Level 1 (FAR 52.204-21) has no personnel security requirement, but its first requirement limits access to authorized users, so a former employee's login still working is a Level 1 gap too. The template works for both; at Level 1, leave Had CUI access at No.",
    },
    {
      q: "What about a transfer inside the company?",
      a: `${NIST_ID} names transfers as well as terminations. When a machinist moves to shipping or an engineer to sales, cut the access the old job needed and set what the new one needs; the row asks for both dates. Pick "${DEPARTURES[1]}" as the departure.`,
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, TODAY, COUNTIF), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: OFFBOARDING_PATH,
    kind: "faq",
    title: `Free CMMC employee offboarding checklist (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free CMMC offboarding checklist in Excel for PS.L2-3.9.2: access removed, shared passwords changed, devices, keys and CUI files back, transfers.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free CMMC employee offboarding checklist</h1>
<p class="lead">An offboarding checklist for a small defense shop, in Excel: one row per person who leaves or changes jobs,
with each step dated, the record CMMC Level 2 requirement <a href="${reqPath}">${REQUIREMENT}</a> looks for
(${cite("nist-800-171r2", `NIST SP 800-171 ${NIST_ID}`)}: "${xml(requirementText(NIST_ID))}"). No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${OFFBOARDING_FILE}" download>Download the offboarding checklist (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
${statusBox()}
<h2>What is in it</h2>
<ul>
  <li><strong>Departures:</strong> ${ROWS} rows, one per person: name, role, whether they left or transferred, the last day,
  four Yes/No questions (CUI access, shared passwords, company devices, keys or codes) and the date of each step: access
  removed, shared passwords changed, devices and media returned, keys collected or codes changed, CUI files handed over, and
  for a transfer the new role's access set. A <em>Check</em> column names the first open step or says Complete.</li>
  <li><strong>Summary:</strong> departures logged, people whose access is still on, shared passwords and codes not
  changed, devices not back, and the first thing an assessor would ask about.</li>
  <li><strong>Read me:</strong> the three assessment objectives of ${NIST_ID} and where the file shows each, the other
  requirements the steps touch, then every column.</li>
</ul>
<h2>The steps, and the requirement behind each</h2>
<table>
<thead><tr><th>Step</th><th>Requirement</th></tr></thead>
<tbody>
<tr><td>Turn off every login on the last day: computer, email, cloud storage, ERP or CAM, VPN, remote support, MFA</td><td><a href="${reqPath}">${NIST_ID}</a>, <a href="/ac-l2-3-1-1">3.1.1</a></td></tr>
<tr><td>Change the shared passwords they knew (machine logins, Wi-Fi, supplier portals)</td><td><a href="${reqPath}">${NIST_ID}</a>, <a href="/ia-l2-3-5-2">3.5.2</a></td></tr>
<tr><td>Get the laptop, phone and USB sticks back; wipe a drive that held CUI before reuse</td><td><a href="${reqPath}">${NIST_ID}</a>, <a href="/mp-l2-3-8-3">3.8.3</a></td></tr>
<tr><td>Collect keys and badges, switch badges off, change alarm codes and combinations</td><td><a href="/pe-l2-3-10-5">3.10.5</a></td></tr>
<tr><td>Hand their CUI files to a named person and remove copies elsewhere</td><td><a href="${reqPath}">${NIST_ID}</a></td></tr>
<tr><td>For a transfer, set the access the new job needs</td><td><a href="${reqPath}">${NIST_ID}</a></td></tr>
</tbody>
</table>
<p class="muted">The list of steps and the ${ACCESS_DAYS}-day window are our reading of what a self-assessment looks for.
SP 800-171 Rev. 2 sets neither.</p>
<h2>What a self-assessment checks</h2>
<p>The assessment objectives for ${NIST_ID} in ${cite("nist-800-171a", "NIST SP 800-171A")}, and where this file answers
each:</p>
<table>
<thead><tr><th>Objective</th><th>Where it shows</th></tr></thead>
<tbody>
${obj.map((o, i) => `<tr><td>${xml(o.text.charAt(0).toUpperCase() + o.text.slice(1))}</td><td>${xml(WHERE[i])}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>What a small shop usually gets wrong</h2>
<p>Our reading, not a rule:</p>
<ul>
  <li><strong>The email account left on "for a few weeks".</strong> Forward the mail to a manager instead; the login itself
  goes off on the last day.</li>
  <li><strong>The shared machine password nobody changes.</strong> The CNC controller, the CAM workstation and the
  inspection PC often share one login that every former operator still knows.</li>
  <li><strong>The cloud account nobody remembers.</strong> Supplier portals, the prime's file-share and the CAD vendor's
  licence portal live outside your own email; list them in your <a href="/cmmc-user-access-list-template">user access
  list</a> so a departure reaches all of them.</li>
  <li><strong>Transfers skipped.</strong> A move from engineering to sales is a personnel action under ${NIST_ID} too.</li>
  <li><strong>Passwords written in the checklist.</strong> Record the date a password or code changed, never the value.</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME}'s People page keeps each person's screening, training and departure, with the date access was
removed, and the SSP counts them under ${NIST_ID}; the free <a href="/cmmc-training-records-template">training records
template</a> imports into it. Attach this checklist to ${REQUIREMENT} as the step-by-step record, and it is hashed with
SHA-256 as it arrives (the <a href="/cmmc-artifact-hashing">artifact hash list</a>).</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not legal advice or a certification. 32 CFR part 170, DFARS 252.204-7012 and your
contract govern. Not affiliated with DoD or NIST.</p>
${sourcesList(["nist-800-171r2", "nist-800-171a"])}
${cta}`,
  };
}
