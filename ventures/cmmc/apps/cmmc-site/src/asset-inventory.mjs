// Free CMMC asset inventory template (.xlsx), built with the site (nothing committed): the Level 2
// asset list a small defense shop keeps by the five scoping categories of 32 CFR 170.19(c)(1)
// (table 3 to that paragraph), the list apps/cmmc's Assets page keeps (src/shared/assets.ts).
//
// One row per asset on the "Asset list" sheet. Its first eight headers, in the same order outside the
// three 3.4.1 columns, are the app's own asset export (assetsCsv in src/shared/assets.ts), so the
// workspace's import (src/shared/assets-import.ts) reads each to its own field; the category and
// specialized-type lists are the app's labels, which that import reads back. Four columns are this
// file's own and the import skips them: "Make and model", "Software or firmware version" and "Last
// reviewed on" (NIST SP 800-171 3.4.1 asks for an inventory that includes hardware, software,
// firmware and documentation and is maintained), and "On the network diagram" (table 3 asks every
// in-scope category to be documented in the network diagram of the assessment scope). One is worked
// out: "Check today", the first gap on the row in the order the app's checkInventory and
// categoryProblem list them, then the network diagram and the review date.
//
// The category labels, the rule's own words for each and the app's summaries are copies of
// CATEGORY_INFO and SPECIALIZED_LABEL: test/asset-inventory.test.mjs checks them character for
// character against assets.ts, and apps/cmmc/test/unit/asset-inventory-import.test.ts imports the
// workbook with the app's own reader.
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { GUIDES, SHORT_NAME } from "./site.mjs";

export const ASSET_PATH = "/cmmc-asset-inventory-template";
export const ASSET_FILE = "cmmc-asset-inventory-template.xlsx";
export const ASSET_SHEET = "Asset list";
/** Blank asset rows in the published template. */
export const ASSET_ROWS = 300;
export const FIRST = 2;
export const LAST = FIRST + ASSET_ROWS - 1;
/** How often the inventory is reviewed, unless the shop sets its own (NIST sets no interval). */
export const DEFAULT_REVIEW_MONTHS = 12;

export const YES_NO = ["Yes", "No"];

/**
 * apps/cmmc CATEGORY_INFO, in ASSET_CATEGORIES order. `rule` is table 3 to 32 CFR 170.19(c)(1) word
 * for word; `summary` and `document` are the app's own wording; `note` is the gap checkInventory names
 * when a category that needs a management note has none.
 */
export const CATEGORIES = [
  {
    key: "cui",
    label: "CUI Assets",
    rule: "Assets that process, store, or transmit CUI",
    summary: "The laptops, file shares, email and CAM workstations that touch drawings marked CUI.",
    document:
      "List in the asset inventory, the SSP and the network diagram of the assessment scope. Assessed against all Level 2 security requirements.",
    note: null,
    diagram: true,
  },
  {
    key: "security_protection",
    label: "Security Protection Assets",
    rule: "Assets that provide security functions or capabilities to the OSA's CMMC Assessment Scope",
    summary:
      "Firewall, MFA, antivirus/EDR, logging and backup for the in-scope systems, whether or not they touch CUI.",
    document:
      "List in the asset inventory, the SSP and the network diagram. Assessed against the Level 2 security requirements relevant to the capabilities they provide.",
    note: null,
    diagram: true,
  },
  {
    key: "contractor_risk_managed",
    label: "Contractor Risk Managed Assets",
    rule: "Assets that can, but are not intended to, process, store, or transmit CUI because of security policy, procedures, and practices in place",
    summary:
      "Could reach CUI but a written rule keeps CUI off them (the rule adds: they need not be separated from CUI assets).",
    document:
      "List in the asset inventory, the SSP (with the policy that keeps CUI off) and the network diagram. The assessor reviews the SSP; if the documentation raises questions, the assessor can do a limited check.",
    note: "which policies and practices keep CUI off it",
    diagram: true,
  },
  {
    key: "specialized",
    label: "Specialized Assets",
    rule: "Assets that can process, store, or transmit CUI but are unable to be fully secured, including: Internet of Things (IoT) devices, Industrial Internet of Things (IIoT) devices, Operational Technology (OT), Government Furnished Equipment (GFE), Restricted Information Systems, and Test Equipment",
    summary:
      "CNC controllers and DNC boxes (OT), CMMs (test equipment), machine monitoring (IIoT).",
    document:
      "List in the asset inventory, the SSP and the network diagram, and show in the SSP they are managed using your risk-based security policies, procedures and practices. The assessor reviews the SSP; not assessed against other CMMC security requirements.",
    note: "how risk-based practices manage it",
    diagram: true,
  },
  {
    key: "out_of_scope",
    label: "Out-of-Scope Assets",
    rule: "Assets that cannot process, store, or transmit CUI; and do not provide security protections for CUI Assets",
    summary:
      "Physically or logically separated from CUI assets. An asset that fits any in-scope category cannot be out of scope.",
    document:
      'Not assessed. The rule asks you to "Prepare to justify the inability of an Out-of-Scope Asset to process, store, or transmit CUI": keep that reason in the notes.',
    note: "why it cannot process, store or transmit CUI",
    diagram: false,
  },
];
export const CATEGORY_LABELS = CATEGORIES.map((c) => c.label);

/** apps/cmmc SPECIALIZED_LABEL, in SPECIALIZED_TYPES order. */
export const SPECIALIZED = [
  "Internet of Things (IoT) device",
  "Industrial Internet of Things (IIoT) device",
  "Operational Technology (OT)",
  "Government Furnished Equipment (GFE)",
  "Restricted Information System",
  "Test Equipment",
];

/**
 * Columns of the Asset list sheet, in order. `imported`: the field the app's import puts it on
 * (null: this file's own, skipped by the import).
 */
export const COLUMNS = [
  {
    key: "name",
    header: "Asset",
    width: 26,
    imported: "name",
    about:
      "One row per asset: a computer, server, account or cloud service, network device, machine controller or test station. The import matches assets by name.",
  },
  {
    key: "category",
    header: "Category (32 CFR 170.19(c))",
    width: 26,
    imported: "category",
    list: CATEGORY_LABELS,
    about:
      "One of the five Level 2 scoping categories. It is your scoping decision: the workspace never guesses it, and a row without one is not imported.",
  },
  {
    key: "specializedType",
    header: "Specialized asset type",
    width: 24,
    imported: "specializedType",
    list: SPECIALIZED,
    about:
      "Only for Specialized Assets: which of the six kinds table 3 names (IoT, IIoT, OT, GFE, restricted information system, test equipment).",
  },
  {
    key: "assetType",
    header: "Type",
    width: 16,
    imported: "assetType",
    about: "What it is: laptop, file server, firewall, CNC controller, CMM, cloud email.",
  },
  {
    key: "model",
    header: "Make and model",
    width: 20,
    imported: null,
    about: "The hardware (or the service's name), for the 3.4.1 inventory. Kept in this file only.",
  },
  {
    key: "version",
    header: "Software or firmware version",
    width: 20,
    imported: null,
    about:
      "Its operating system, firmware or software version, for the 3.4.1 inventory. Kept in this file only.",
  },
  {
    key: "location",
    header: "Location",
    width: 16,
    imported: "location",
    about: "Where it is: office, shop floor, server closet, or the cloud.",
  },
  {
    key: "provider",
    header: "Provided by",
    width: 18,
    imported: "provider",
    about:
      "Who supplies or runs it: your IT provider, a cloud service, the machine builder, or in-house.",
  },
  {
    key: "owner",
    header: "Owner",
    width: 18,
    imported: "owner",
    about: "The person responsible for it.",
  },
  {
    key: "notes",
    header: "Notes",
    width: 36,
    imported: "notes",
    about:
      "For Contractor Risk Managed Assets, the policy that keeps CUI off; for Specialized Assets, how they are managed; for Out-of-Scope Assets, why they cannot process, store or transmit CUI. Never paste CUI.",
  },
  {
    key: "diagram",
    header: "On the network diagram",
    width: 12,
    imported: null,
    list: YES_NO,
    about:
      "Yes once it is on your network diagram of the assessment scope; table 3 asks for that for every category but Out-of-Scope. Kept in this file only.",
  },
  {
    key: "reviewedOn",
    header: "Last reviewed on",
    width: 12,
    imported: null,
    date: true,
    about:
      "When this row was last checked against the real asset, for 3.4.1's maintained inventory. Kept in this file only.",
  },
  {
    key: "check",
    header: "Check today",
    width: 44,
    imported: null,
    about: "Worked out: the first gap an assessor would ask about for this asset, or Complete.",
  },
];

const letter = (i) => String.fromCharCode(65 + i);
export const COL = Object.fromEntries(COLUMNS.map((c, i) => [c.key, letter(i)]));

/** The worked-out Check values; the first five are checkInventory's and categoryProblem's words. */
export const CHECK_TEXT = {
  noCategory: "Choose its category: the scoping decision is yours",
  unknownCategory: "Pick the category from the list",
  noKind: "Choose which kind of specialized asset this is.",
  kindNotSpecialized: "Only specialized assets take a specialized asset type.",
  duplicate: "Same name as an earlier row: the import keeps only the first",
  noDiagram: "Add it to the network diagram of the assessment scope",
  noReview: "No review date (3.4.1)",
  reviewOverdue: "Not reviewed within the interval (3.4.1)",
  complete: "Complete",
};
/** The note checkInventory asks for, per category that needs one. */
export const noteText = (c) => `Add a note saying ${c.note}.`;

const MONTHS = `IF(ISNUMBER(Summary!$B$3),Summary!$B$3,${DEFAULT_REVIEW_MONTHS})`;

function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

function checkFormula(r) {
  const c = (k) => `${COL[k]}${r}`;
  const cat = `TRIM(${c("category")})`;
  const is = (label) => `${cat}="${label}"`;
  const steps = [
    [`${cat}=""`, CHECK_TEXT.noCategory],
    [
      `ISNA(MATCH(${cat},{${CATEGORY_LABELS.map((l) => `"${l}"`).join(";")}},0))`,
      CHECK_TEXT.unknownCategory,
    ],
  ];
  if (r > FIRST)
    steps.push([
      `SUMPRODUCT(--(TRIM($${COL.name}$${FIRST}:$${COL.name}$${r - 1})=TRIM(${c("name")})))>0`,
      CHECK_TEXT.duplicate,
    ]);
  const spec = CATEGORIES.find((x) => x.key === "specialized").label;
  steps.push(
    [`AND(${is(spec)},TRIM(${c("specializedType")})="")`, CHECK_TEXT.noKind],
    [`AND(NOT(${is(spec)}),TRIM(${c("specializedType")})<>"")`, CHECK_TEXT.kindNotSpecialized],
  );
  for (const k of CATEGORIES.filter((x) => x.note))
    steps.push([`AND(${is(k.label)},TRIM(${c("notes")})="")`, noteText(k)]);
  const onDiagram = CATEGORIES.filter((x) => x.diagram).map((x) => is(x.label));
  steps.push(
    [`AND(OR(${onDiagram.join(",")}),${c("diagram")}<>"Yes")`, CHECK_TEXT.noDiagram],
    [`NOT(ISNUMBER(${c("reviewedOn")}))`, CHECK_TEXT.noReview],
    [`EDATE(${c("reviewedOn")},${MONTHS})<TODAY()`, CHECK_TEXT.reviewOverdue],
  );
  const chain = steps.reduceRight(
    (acc, [cond, text]) => `IF(${cond},"${text}",${acc})`,
    `"${CHECK_TEXT.complete}"`,
  );
  return `IF(TRIM(${c("name")})="","",${chain})`;
}

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
}

const WRAP_KEYS = new Set(["notes"]);

function assetSheet(assets, cached) {
  const rows = [
    row(
      1,
      COLUMNS.map((c, i) => cell(`${letter(i)}1`, c.header, S.head)),
    ),
  ];
  for (let n = 0; n < ASSET_ROWS; n++) {
    const r = FIRST + n;
    const own = assets[n] ?? {};
    rows.push(
      row(
        r,
        COLUMNS.map((col, i) => {
          const ref = `${letter(i)}${r}`;
          if (col.key === "check") return fcell(ref, checkFormula(r), S.wrap, cached);
          const style = col.date ? S.inputDate : WRAP_KEYS.has(col.key) ? S.inputWrap : S.input;
          return cell(ref, own[col.key] ?? "", style);
        }),
      ),
    );
  }
  const span = (k) => `${COL[k]}${FIRST}:${COL[k]}${LAST}`;
  const v = [
    ...COLUMNS.filter((c) => c.list).map((c) => listValidation(c.list, span(c.key), c.header)),
    `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Date" error="Enter a date, such as 2026-03-15." sqref="${span("reviewedOn")}"><formula1>1</formula1></dataValidation>`,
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

const rng = (k) => `'${ASSET_SHEET}'!$${COL[k]}$${FIRST}:$${COL[k]}$${LAST}`;

/** Summary lines: [label, value or formula, style]. Row numbers are fixed so tests can read them. */
export function summaryLines() {
  const named = `--(TRIM(${rng("name")})<>"")`;
  const count = (label) => `SUMPRODUCT(${named},--(TRIM(${rng("category")})="${label}"))`;
  const open = `SUMPRODUCT(${named},--(${rng("check")}<>"${CHECK_TEXT.complete}"))`;
  const reviewed = `IF(COUNT(${rng("reviewedOn")})=0,"None yet",MIN(${rng("reviewedOn")}))`;
  const cui = CATEGORIES[0].label;
  const spa = CATEGORIES[1].label;
  return [
    ["Asset inventory: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Review every row every (months): yours to set", DEFAULT_REVIEW_MONTHS, S.input],
    ["Assets on the list", { f: `SUMPRODUCT(${named})` }, S.int],
    ...CATEGORIES.map((c) => [c.label, { f: count(c.label) }, S.int]),
    ["Assets with a gap to close", { f: open }, S.int],
    ["Oldest review date", { f: reviewed }, S.date],
    [
      "What an assessor would ask about first",
      {
        // The first two after the empty list are checkInventory's own whole-list messages.
        f: `IF(B4=0,"The list is empty: add every asset in or near your CUI environment",IF(B5=0,"No CUI asset is listed. Name every system that processes, stores or transmits CUI, or the SSP has nothing in scope.",IF(B6=0,"No Security Protection Asset is listed. Firewalls, MFA, endpoint protection and backup that protect the CUI systems usually belong here.",IF(B10>0,"Assets with a gap: see the Check today column","Nothing open today"))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      `The categories and their rule text are 32 CFR 170.19(c)(1), table 3. NIST SP 800-171 Rev. 2 does not set how often the inventory is reviewed: the interval in B3 is your organization's choice. Write it in your configuration management policy and keep to it. The checks are our reading of what a self-assessment looks for, not an assessment result or a scoping decision. Not affiliated with DoD or NIST.`,
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  today: "B2",
  months: "B3",
  assets: "B4",
  cui: "B5",
  security_protection: "B6",
  contractor_risk_managed: "B7",
  specialized: "B8",
  out_of_scope: "B9",
  open: "B10",
  oldestReview: "B11",
  verdict: "B12",
};
// Keep the verdict formula's B5/B6/B10 references honest.
if (summaryLines()[4][0] !== "CUI Assets" || summaryLines()[9][0] !== "Assets with a gap to close")
  throw new Error("asset-inventory Summary rows moved: update the verdict formula");

function summarySheet() {
  const rows = summaryLines().map(([label, value, style], i) =>
    row(i + 1, [
      cell(`A${i + 1}`, label, i === 0 ? S.title : style === S.note ? S.note : S.bold),
      cell(`B${i + 1}`, value, style === S.note || i === 0 ? S.text : style),
    ]),
  );
  const validation = `<dataValidations count="1"><dataValidation type="whole" operator="between" allowBlank="1" showErrorMessage="1" errorTitle="Review every (months)" error="A whole number of months from 1 to 36." sqref="B3"><formula1>1</formula1><formula2>36</formula2></dataValidation></dataValidations>`;
  return sheetXml(
    rows,
    `<col min="1" max="1" width="52" customWidth="1"/><col min="2" max="2" width="70" customWidth="1"/>`,
    "",
    { validation },
  );
}

/** Requirement 3.4.1 and its SP 800-171A objectives, from official-text.json. */
export function requirement341() {
  const req = official.level2.find((x) => x.nistId === "3.4.1");
  if (!req) throw new Error("official-text.json has no 3.4.1");
  return { text: req.text, objectives: req.objectives };
}

/** Where each 3.4.1 objective shows, in objectives order (ours). */
export const WHERE = [
  "Not in this file: the baseline configuration is your documented standard build for each kind of system.",
  "Not in this file: the same baseline names the hardware, software, firmware and documentation of that build.",
  "Not in this file: keep the baseline's change history next to it.",
  "Asset list: one row per asset in scope.",
  "Asset list: Type and Make and model (hardware), Software or firmware version; add a row for each document set your SSP relies on if your policy counts documentation as an asset.",
  "Asset list: Last reviewed on for every row, against the interval on the Summary sheet.",
];

export const READ_ME = [
  "Asset inventory: how to use it",
  "One row per asset on the Asset list sheet: every computer, server, account or cloud service, network device, machine controller and test station in or near your CUI environment. Shaded cells are yours; Check today is worked out as you type. Describe assets only; never paste CUI into this file.",
  "Category: one of the five Level 2 scoping categories of 32 CFR 170.19(c)(1), table 3 (below). It is your decision; nothing in this file or the workspace picks it for you. A Specialized Asset also needs its kind. Contractor Risk Managed, Specialized and Out-of-Scope assets need a note: the policy that keeps CUI off, how risk-based practices manage it, or why it cannot process, store or transmit CUI.",
  "Network diagram and review: mark On the network diagram Yes once the asset is on the diagram of the assessment scope (every category but Out-of-Scope). Last reviewed on is when you last checked the row against the real asset; 3.4.1 asks for an inventory that is maintained. The interval is yours to set on the Summary sheet.",
  "Check today names the first gap, in this order: no category, a category not from the list, the same name as an earlier row, a specialized asset with no kind (or a kind on an asset that is not specialized), a missing note, not on the network diagram, no review date or a review past the interval. Then Complete.",
  `Moving to ${SHORT_NAME}: on its Assets page choose Import spreadsheet and pick this file. Asset, Category, Specialized asset type, Type, Location, Provided by, Owner and Notes land on their fields; Make and model, Software or firmware version, On the network diagram and Last reviewed on stay in this file. It shows every row before anything is saved, and a row without a category it can read is listed, not guessed.`,
  "General information, not legal advice, a scoping decision or a certification. Not affiliated with DoD or NIST. Free template from https://marisstella.app/cmmc/cmmc-asset-inventory-template",
];

function readMeSheet() {
  const rows = READ_ME.map((t, i) =>
    row(i + 1, [cell(`A${i + 1}`, t, i === 0 ? S.title : S.wrap)]),
  );
  let at = READ_ME.length + 2;
  const add = (text, style = S.wrap) => {
    rows.push(row(at, [cell(`A${at}`, text, style)]));
    at++;
  };
  add("The five categories: 32 CFR 170.19(c)(1), table 3, word for word, then our summary", S.bold);
  for (const c of CATEGORIES)
    add(`${c.label}: "${c.rule}." Example: ${c.summary} What it takes: ${c.document}`);
  at++;
  add("Requirement 3.4.1 (NIST SP 800-171A objectives) and where each shows", S.bold);
  const req = requirement341();
  req.objectives.forEach((o, i) => {
    add(`3.4.1[${"abcdef"[i]}]: ${o} ${WHERE[i]}`);
  });
  at++;
  add("Columns of the Asset list sheet", S.bold);
  for (const c of COLUMNS) add(`${c.header}${c.imported ? " (imported)" : ""}: ${c.about}`);
  return sheetXml(rows, `<col min="1" max="1" width="140" customWidth="1"/>`, "", {});
}

export const SHEETS = [ASSET_SHEET, "Summary", "Read me"];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${xml(`'${ASSET_SHEET}'!$A$1:$${letter(COLUMNS.length - 1)}$${LAST}`)}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `assets` (tests): rows keyed by COLUMNS keys (dates as Excel day numbers).
 * `cached` (default true) writes an empty cached result in every formula cell, so a reader that does
 * not calculate (the workspace's import) sees blank rows as blank; Excel and Sheets recalculate on
 * open. Tests pass false so LibreOffice calculates every cell. The published template is blank.
 */
export function buildAssetInventoryWorkbook({ assets = [], cached = true } = {}) {
  if (assets.length > ASSET_ROWS) throw new Error(`at most ${ASSET_ROWS} assets`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", assetSheet(assets, cached)],
    ["xl/worksheets/sheet2.xml", summarySheet()],
    ["xl/worksheets/sheet3.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/** Example rows for the page (an invented machine shop; ours, not a scoping decision). */
export const EXAMPLES = [
  ["Office PC (estimator)", "CUI Assets", "", "Desktop", "Opens customer drawings marked CUI"],
  ["CAM workstation", "CUI Assets", "", "Desktop", "Programs parts from CUI models"],
  [
    "Firewall",
    "Security Protection Assets",
    "",
    "Network device",
    "Protects the CUI network segment",
  ],
  [
    "Haas VF-2 controller",
    "Specialized Assets",
    "Operational Technology (OT)",
    "CNC controller",
    "Programs loaded by USB from the CAM PC; no internet; locked shop",
  ],
  [
    "Zeiss CMM PC",
    "Specialized Assets",
    "Test Equipment",
    "CMM",
    "Reads part programs; on the shop VLAN; vendor updates under supervision",
  ],
  [
    "Shop-floor tablet",
    "Contractor Risk Managed Assets",
    "",
    "Tablet",
    "Policy: travelers only, no drawings; MDM blocks file shares",
  ],
  [
    "Front-desk guest Wi-Fi",
    "Out-of-Scope Assets",
    "",
    "Network",
    "Separate ISP line and VLAN; no route to the CUI segment",
  ],
];

/**
 * @param {{ cite: (id: string, text?: string) => string, sourcesList: (ids: string[]) => string,
 *   cta: string, paidOn: boolean }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function assetInventoryPage({ cite, sourcesList, cta, paidOn }) {
  const req = requirement341();
  const faq = [
    {
      q: "Is there a free CMMC asset inventory template in Excel?",
      a: "Yes: this workbook is free and needs no sign-up. One row per asset with its CMMC Level 2 scoping category from 32 CFR 170.19, the kind of any Specialized Asset, make, model and software version, location, provider, owner and notes, whether it is on the network diagram and when it was last reviewed, with a check on each row and a count per category.",
    },
    {
      q: "What are the five CMMC asset categories?",
      a: "For Level 2, 32 CFR 170.19(c)(1) sorts assets into CUI Assets, Security Protection Assets, Contractor Risk Managed Assets, Specialized Assets and Out-of-Scope Assets. Their rule text is in the table on this page and on the file's Read me sheet. Level 1 has no categories: its scope is the assets that process, store or transmit FCI.",
    },
    {
      q: "Do CNC machines count as CMMC assets?",
      a: "When a CNC controller can process, store or transmit CUI (it runs programs made from a CUI drawing), it is usually a Specialized Asset of the Operational Technology kind, since it cannot be fully secured. A DNC system on an ordinary PC you can patch and harden is simpler to secure as a CUI Asset; a sealed DNC box reads as Operational Technology too. Table 3 asks you to list it in the asset inventory, the SSP and the network diagram and to show in the SSP how your risk-based practices manage it. A CMM is usually Test Equipment. That is our reading; the category is your decision.",
    },
    {
      q: "Does the asset inventory also cover requirement 3.4.1?",
      a: "Partly. NIST SP 800-171 3.4.1 asks for an inventory of systems that includes hardware, software, firmware and documentation and is maintained, plus a baseline configuration. The Make and model, Software or firmware version and Last reviewed on columns are there for the inventory half; the baseline configuration is a separate document.",
    },
    {
      q: "What do I write for an Out-of-Scope Asset?",
      a: 'Why it cannot process, store or transmit CUI, and that it does not protect CUI assets: for example, a separate internet line and network with no route to the CUI systems. Table 3 says "Prepare to justify the inability of an Out-of-Scope Asset to process, store, or transmit CUI", and an asset that fits any in-scope category cannot be out of scope.',
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, TRIM, MATCH, EDATE, SUMPRODUCT), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: ASSET_PATH,
    kind: "faq",
    title: `Free CMMC asset inventory template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free CMMC Level 2 asset inventory in Excel: the five 32 CFR 170.19 scoping categories, specialized assets, network diagram and 3.4.1 review dates.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free CMMC asset inventory template</h1>
<p class="lead">The Level 2 asset list a small defense shop keeps, in Excel: every computer, account, network device,
machine controller and test station in or near the CUI environment, sorted into the five scoping categories of
${cite("cfr-170-19", "32 CFR 170.19")}, with the note each category needs, whether it is on the network diagram, and when
the row was last checked (NIST SP 800-171 <a href="/cm-l2-3-4-1">3.4.1</a>). A check on each row and a count per category.
No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${ASSET_FILE}" download>Download the asset inventory (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
<h2>What is in it</h2>
<ul>
  <li><strong>Asset list:</strong> ${ASSET_ROWS} rows, one per asset: name, category (a list of the five), specialized asset
  type (a list of the six kinds), type, make and model, software or firmware version, location, who provides it, owner,
  notes, whether it is on the network diagram and when it was last reviewed.</li>
  <li><strong>Check today:</strong> the first gap on the row: no category, the same name twice, a specialized asset with no
  kind, a Contractor Risk Managed, Specialized or Out-of-Scope asset with no note, an in-scope asset not on the network
  diagram, or no review within your interval.</li>
  <li><strong>Summary:</strong> assets per category, rows with a gap, the oldest review date and the first thing an assessor
  would ask about (no CUI asset listed, or no Security Protection Asset).</li>
  <li><strong>Read me:</strong> the five categories word for word with our examples, the 3.4.1 objectives and where the
  file shows each, then every column.</li>
</ul>
<h2>The five categories</h2>
<p>The rule's own words from table 3 to ${cite("cfr-170-19", "32 CFR 170.19(c)(1)")}, then our summary of what each takes:</p>
<table>
<thead><tr><th>Category</th><th>The rule</th><th>In a machine shop (ours)</th><th>What it takes (ours)</th></tr></thead>
<tbody>
${CATEGORIES.map((c) => `<tr><td>${xml(c.label)}</td><td>${xml(c.rule)}</td><td>${xml(c.summary)}</td><td>${xml(c.document)}</td></tr>`).join("\n")}
</tbody>
</table>
<p>Not sure where something goes? The free <a href="${GUIDES.url}cmmc-scoping-worksheet.html">CMMC scoping worksheet</a>
asks the questions one asset at a time and sorts each into its category. For the shop floor in particular (CAM,
DNC, program sticks, controllers, the CMM and the prints at the machine), <a href="/cmmc-cnc-machines">CNC machines
and CMMC</a> walks each station with the requirements that apply there.</p>
<h2>An example</h2>
<p>An invented shop's first rows, to show the shape; your categories are your own decision:</p>
<table>
<thead><tr><th>Asset</th><th>Category</th><th>Specialized type</th><th>Type</th><th>Notes</th></tr></thead>
<tbody>
${EXAMPLES.map((r) => `<tr>${r.map((v) => `<td>${xml(v)}</td>`).join("")}</tr>`).join("\n")}
</tbody>
</table>
<h2>Requirement 3.4.1</h2>
<p>${cite("nist-800-171r2", "NIST SP 800-171 Rev. 2")} 3.4.1, word for word: "${xml(req.text)}" Its objectives in
${cite("nist-800-171a", "NIST SP 800-171A")}, and where this file answers each (our reading):</p>
<table>
<thead><tr><th>Objective</th><th>Where it shows</th></tr></thead>
<tbody>
${req.objectives.map((o, i) => `<tr><td>${xml(o.charAt(0).toUpperCase() + o.slice(1))}</td><td>${xml(WHERE[i])}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>What a small shop usually gets wrong</h2>
<p>Our reading, not a rule:</p>
<ul>
  <li><strong>The machines left off.</strong> CNC controllers, DNC boxes and CMM computers that run programs made from CUI
  drawings belong on the list, usually as Specialized Assets, with a note on how they are managed.</li>
  <li><strong>Security tools left off.</strong> The firewall, the MFA service, the antivirus console and the backup service
  are Security Protection Assets even when they never hold a drawing.</li>
  <li><strong>"Out of scope" with no reason.</strong> Each one needs the reason it cannot reach CUI; without it, an assessor
  can treat it as in scope.</li>
  <li><strong>Cloud services forgotten.</strong> Email, file sharing and the ERP in the cloud are assets too; a provider's
  customer responsibility matrix says which requirements it covers (<a href="/cmmc-customer-responsibility-matrix">read one
  free</a>).</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} keeps the same inventory on its Assets page, prints it in the SSP under the system boundary and links your
network diagram to it. On the Assets page choose <strong>Import spreadsheet</strong> and pick this workbook: Asset, Category,
Specialized asset type, Type, Location, Provided by, Owner and Notes land on their fields, and the four columns kept for
3.4.1 and the diagram stay in your file. It shows every row before anything is saved, and a row without a category it can
read is listed, never guessed. The asset inventory is read only on the free plan; recording and importing assets needs the
Level 2 plan${paidOn ? "" : " (not on sale yet)"}.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not legal advice, a scoping decision or a certification. 32 CFR part 170, NIST SP
800-171 and your contract govern. Not affiliated with DoD or NIST.</p>
${sourcesList(["cfr-170-19", "nist-800-171r2", "nist-800-171a"])}
${cta}`,
  };
}
