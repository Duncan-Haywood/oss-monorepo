// Free CMMC media sanitization log and printable certificate of sanitization (.xlsx), built with the
// site (nothing committed): the record a small shop keeps for CMMC Level 1 requirement MP.L1-b.1.vii
// (FAR 52.204-21(b)(1)(vii): "Sanitize or destroy information system media containing Federal Contract
// Information before disposal or release for reuse"), which is NIST SP 800-171 3.8.3 at Level 2 (and
// 3.7.3, equipment sanitized before it goes out for off-site maintenance).
//
// Sheets:
// - "Sanitization log": one row per drive, stick, phone, machine controller memory or batch of paper,
//   with a column for every detail NIST SP 800-88 Rev. 2 section 4.6 says a certificate should record
//   (fixtures/sanitization/, checked by the test) and a worked-out Check naming the first gap.
// - "Certificate": type a log row number and it lays that row out as the Appendix C sample
//   "Certificate of Sanitization", ready to print and sign.
// - "Summary" counts what is open; "Read me" maps the SP 800-171A objectives for 3.8.3 and 3.7.3
//   (taken from apps/cmmc's official-text.json, so the wording cannot drift) to the sheet.
//
// Rev. 1 of SP 800-88 (2014), whose certificate most templates copy, was withdrawn on 26 Sep 2025.
// Two checks come straight from the Rev. 2 FAQ (Q8): degaussing is a purge technique, not destroy,
// and it does not sanitize flash. The "left your control after Clear only" flag is our reading of
// Rev. 2 section 4.3 (an owner may accept the risk of Clear), stated as ours on the page.
//
// There is no app import for this file (the workspace keeps it as evidence on MP.L1-b.1.vii, hashed
// on arrival); test/media-sanitization.test.mjs recalculates it in LibreOffice.
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { SHORT_NAME } from "./site.mjs";

export const SANITIZATION_PATH = "/cmmc-media-sanitization-log-template";
export const SANITIZATION_FILE = "cmmc-media-sanitization-log-template.xlsx";
export const LOG_SHEET = "Sanitization log";
export const CERT_SHEET = "Certificate";
export const LOG_ROWS = 400;
export const FIRST = 2;
export const LAST = FIRST + LOG_ROWS - 1;
/** The Level 1 requirement this file is evidence for, and its Level 2 counterparts. */
export const REQUIREMENT = "MP.L1-b.1.vii";
export const NIST_IDS = ["3.8.3", "3.7.3"];

export const MEDIA_TYPES = [
  "Hard drive (HDD)",
  "SSD",
  "USB stick or memory card",
  "Phone or tablet",
  "Machine or controller memory",
  "Printer or copier drive",
  "Optical disc",
  "Backup tape",
  "Paper",
  "Other",
];
/** Media that hold data in flash memory, where degaussing does nothing (SP 800-88r2 FAQ Q8). */
export const FLASH_TYPES = ["SSD", "USB stick or memory card", "Phone or tablet"];
export const HOLDS = ["CUI", "FCI", "Neither", "Not known"];
export const CONDITIONS = ["Working", "Damaged"];
export const METHODS = ["Clear", "Purge", "Destroy"];
export const RESULTS = ["Passed", "Failed"];
/** Appendix C's destinations, plus off-site repair (3.7.3) for equipment that comes back. */
export const DESTINATIONS = [
  "Internal reuse",
  "External reuse",
  "Recycling facility",
  "Manufacturer",
  "Off-site repair",
  "Other",
];
/** Destinations where the media leaves the shop's control (SP 800-88r2 section 4.3.4). */
export const LEAVES_CONTROL = ["External reuse", "Recycling facility", "Manufacturer"];

const letter = (i) => String.fromCharCode(65 + i);

/**
 * Log columns. `check`: worked out. `nist`: the SP 800-88r2 section 4.6 detail the column records
 * (the test checks every detail in the fixture has a column).
 */
export const COLUMNS = [
  {
    key: "date",
    header: "Date sanitized",
    width: 12,
    date: true,
    nist: "Date",
    about: "The day it was cleared, purged or destroyed.",
  },
  {
    key: "media",
    header: "Media type",
    width: 20,
    list: MEDIA_TYPES,
    nist: "Media type",
    about:
      "What it is. A computer with a hard drive and a memory card is two rows; a box of paper shredded together is one.",
  },
  {
    key: "make",
    header: "Manufacturer",
    width: 16,
    nist: "Manufacturer",
    about: "Who made the drive or device (Seagate, Samsung, Haas, Canon...).",
  },
  { key: "model", header: "Model", width: 16, nist: "Model", about: "The model number." },
  {
    key: "serial",
    header: "Serial number",
    width: 18,
    nist: "Serial number",
    about: "From the label. Paper has none: leave it blank.",
  },
  {
    key: "property",
    header: "Property or asset no.",
    width: 14,
    nist: "Organizationally assigned media or property number",
    about: "Your own tag or the row in your asset inventory, if you number them.",
  },
  {
    key: "source",
    header: "Came from",
    width: 22,
    wrap: true,
    nist: "Media source",
    about:
      "The computer, machine, person or file cabinet it came out of (the old CAM PC, the front office copier).",
  },
  {
    key: "holds",
    header: "Held",
    width: 10,
    list: HOLDS,
    nist: "Pre-sanitization confidentiality categorization",
    about:
      "CUI, FCI (contract information that is not CUI), Neither, or Not known. Treat Not known as the higher of the two.",
  },
  {
    key: "condition",
    header: "Condition",
    width: 10,
    list: CONDITIONS,
    about: "Working or Damaged (a damaged drive often cannot be overwritten and goes to Destroy).",
  },
  {
    key: "method",
    header: "Method",
    width: 10,
    list: METHODS,
    nist: "Sanitization method",
    about:
      "Clear (overwrite or factory reset, enough for reuse inside the shop), Purge (a firmware sanitize command, cryptographic erase or degaussing a magnetic drive) or Destroy (shred, disintegrate, melt or incinerate).",
  },
  {
    key: "technique",
    header: "Technique",
    width: 22,
    wrap: true,
    nist: "Sanitization technique",
    about:
      "How, in a few words: single-pass overwrite, ATA Sanitize, cryptographic erase, factory reset, degauss, cross-cut shred.",
  },
  {
    key: "tool",
    header: "Tool and version",
    width: 22,
    wrap: true,
    nist: "Tool used, including version",
    about:
      "The software and its version, the degausser or shredder model, or the destruction company's name.",
  },
  {
    key: "verification",
    header: "How it was verified",
    width: 24,
    wrap: true,
    nist: "Verification method",
    about:
      "What you looked at to see it worked: the tool's completion report with no errors, the drive reads blank, the shred pieces inspected.",
  },
  {
    key: "result",
    header: "Verified",
    width: 9,
    list: RESULTS,
    about: "Passed, or Failed (then sanitize again with another technique or move up a method).",
  },
  {
    key: "performer",
    header: "Done by (name, title)",
    width: 20,
    nist: "Name of person",
    about: "Who did it, with their job title.",
  },
  {
    key: "validator",
    header: "Validated by (name, title)",
    width: 20,
    about:
      "Who reviewed the verification and accepted the result (Rev. 2 calls this validation; the certificate's Concurrence). Can be the owner or the IT lead.",
  },
  {
    key: "validated",
    header: "Validated on",
    width: 12,
    date: true,
    about: "The date it was accepted.",
  },
  {
    key: "destination",
    header: "Went to",
    width: 16,
    list: DESTINATIONS,
    about:
      "Internal reuse, External reuse (sold, donated, lease return), Recycling facility, Manufacturer (warranty or RMA), Off-site repair (comes back), or Other.",
  },
  {
    key: "details",
    header: "Destination details",
    width: 24,
    wrap: true,
    about: "Who took it and their certificate or work order number, or the machine it went into.",
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first gap on the row, or Complete.",
  },
  { key: "notes", header: "Notes", width: 26, wrap: true, about: "Anything else." },
];

export const COL = Object.fromEntries(COLUMNS.map((c, i) => [c.key, letter(i)]));

export const TEXT = {
  noDate: "Enter the date sanitized",
  noMedia: "Choose the media type",
  noId: "Enter a serial or property number",
  noMethod: "Choose Clear, Purge or Destroy",
  noTechnique: "Name the technique",
  noTool: "Name the tool and version",
  noPerformer: "Name who did it",
  degaussFlash: "Degaussing does not sanitize flash: use another technique",
  degaussDestroy: "Degaussing is Purge, not Destroy: change the method",
  noVerification: "Record how it was verified and the result",
  failed: "Verification failed: sanitize again or move up a method",
  noValidation: "Record who validated it, and when",
  noDestination: "Choose where it went",
  clearLeft: "Left your control after Clear only: consider Purge or Destroy",
  complete: "Complete",
};

function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

const chain = (pairs, last) =>
  pairs.reduceRight((acc, [cond, text]) => `IF(${cond},"${text}",${acc})`, `"${last}"`);
const anyOf = (ref, list) => `OR(${list.map((x) => `${ref}="${x}"`).join(",")})`;

export function logFormula(r) {
  const c = (k) => `${COL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const degauss = `ISNUMBER(SEARCH("degauss",${c("technique")}))`;
  const body = chain(
    [
      [`NOT(ISNUMBER(${c("date")}))`, TEXT.noDate],
      [blank("media"), TEXT.noMedia],
      [`AND(${c("media")}<>"Paper",${blank("serial")},${blank("property")})`, TEXT.noId],
      [blank("method"), TEXT.noMethod],
      [blank("technique"), TEXT.noTechnique],
      [blank("tool"), TEXT.noTool],
      [blank("performer"), TEXT.noPerformer],
      [`AND(${degauss},${anyOf(c("media"), FLASH_TYPES)})`, TEXT.degaussFlash],
      [`AND(${degauss},${c("method")}="Destroy")`, TEXT.degaussDestroy],
      [`OR(${blank("verification")},${blank("result")})`, TEXT.noVerification],
      [`${c("result")}="Failed"`, TEXT.failed],
      [`OR(${blank("validator")},NOT(ISNUMBER(${c("validated")})))`, TEXT.noValidation],
      [blank("destination"), TEXT.noDestination],
      [
        `AND(${c("method")}="Clear",${anyOf(c("destination"), LEAVES_CONTROL)},OR(${c("holds")}="CUI",${c("holds")}="FCI",${c("holds")}="Not known"))`,
        TEXT.clearLeft,
      ],
    ],
    TEXT.complete,
  );
  const empty = ["media", "make", "model", "serial", "source"].map(blank).join(",");
  return `IF(AND(${empty}),"",${body})`;
}

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
}

function logSheet(rowsIn, cached) {
  const rows = [
    row(
      1,
      COLUMNS.map((c, i) => cell(`${letter(i)}1`, c.header, S.head)),
    ),
  ];
  for (let n = 0; n < LOG_ROWS; n++) {
    const r = FIRST + n;
    const own = rowsIn[n] ?? {};
    rows.push(
      row(
        r,
        COLUMNS.map((col, i) => {
          const ref = `${letter(i)}${r}`;
          if (col.check) return fcell(ref, logFormula(r), S.wrap, cached);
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
    `<pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/>`,
    {
      autoFilter: `A1:${letter(COLUMNS.length - 1)}${LAST}`,
      validation: `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`,
    },
  );
}

// ---- Certificate ----

/** The row the certificate shows: B3 on the Certificate sheet. */
export const CERT_ROW_CELL = "B3";
const pick = (k) => `INDEX('${LOG_SHEET}'!$${COL[k]}$1:$${COL[k]}$${LAST},$B$3)`;
const okRow = `AND(ISNUMBER($B$3),$B$3>=${FIRST},$B$3<=${LAST})`;
const show = (k) => ({ f: `IF(${okRow},IF(${pick(k)}="","",${pick(k)}),"")` });
const showDate = (k) => ({ f: `IF(${okRow},IF(ISNUMBER(${pick(k)}),${pick(k)},""),"")` });

/**
 * Certificate lines: [label, value, style]. Headings follow the SP 800-88r2 Appendix C sample form; a
 * value is a formula reading the chosen log row, a shaded input (null: typed once, the shop's own
 * details) or "" (left blank to sign by hand).
 */
export function certificateLines() {
  return [
    ["CERTIFICATE OF SANITIZATION", "", S.title],
    [
      "Laid out after the sample form in NIST SP 800-88 Rev. 2, Appendix C. Type a row number from the Sanitization log in B3; the rest fills in. Shaded cells are yours.",
      "",
      S.note,
    ],
    ["Sanitization log row", null, S.int],
    ["PERSON PERFORMING SANITIZATION", "", S.bold],
    ["Name and title", show("performer"), S.text],
    ["Organization", null, S.input],
    ["Location", null, S.input],
    ["Phone", null, S.input],
    ["Email", null, S.input],
    ["MEDIA INFORMATION", "", S.bold],
    ["Vendor/Make", show("make"), S.text],
    ["Media type", show("media"), S.text],
    ["Model number", show("model"), S.text],
    ["Serial number", show("serial"), S.text],
    ["Property number", show("property"), S.text],
    ["Source", show("source"), S.text],
    ["Classification", show("holds"), S.text],
    ["Operational/Damaged", show("condition"), S.text],
    ["SANITIZATION DETAILS", "", S.bold],
    ["Date sanitized", showDate("date"), S.date],
    ["Sanitization method", show("method"), S.text],
    ["Sanitization technique", show("technique"), S.text],
    ["Tools used (include version)", show("tool"), S.text],
    [
      "Verification/Status",
      {
        f: `IF(${okRow},TRIM(${pick("verification")}&IF(${pick("result")}="",""," ("&${pick("result")}&")")),"")`,
      },
      S.text,
    ],
    ["Validation", show("validator"), S.text],
    ["Validated on", showDate("validated"), S.date],
    ["Notes", show("notes"), S.text],
    ["MEDIA DESTINATION/DISPOSITION", "", S.bold],
    ["Destination", show("destination"), S.text],
    ["Details", show("details"), S.text],
    ["Check on the log row", show("check"), S.text],
    ["SIGNATURE", "", S.bold],
    [
      "I attest that the information provided on this statement is accurate to the best of my knowledge.",
      "",
      S.wrap,
    ],
    ["Signature", "", S.wrap],
    ["Date", "", S.wrap],
    ["CONCURRENCE", "", S.bold],
    ["Name and title", show("validator"), S.text],
    ["Organization", null, S.input],
    ["Signature", "", S.wrap],
    ["Date", "", S.wrap],
  ];
}

function certificateSheet() {
  const rows = certificateLines().map(([label, value, style], i) => {
    const r = i + 1;
    const labelStyle = style === S.title ? S.title : style === S.note ? S.note : S.bold;
    let v;
    if (value === null) v = cell(`B${r}`, "", style === S.int ? S.input : S.input);
    else if (style === S.title || style === S.note || style === S.bold)
      v = cell(`B${r}`, "", S.text);
    else v = cell(`B${r}`, value, style);
    return row(r, [cell(`A${r}`, label, labelStyle), v]);
  });
  const validation = `<dataValidations count="1"><dataValidation type="whole" operator="between" allowBlank="1" showErrorMessage="1" errorTitle="Row" error="Type a row number from the Sanitization log, ${FIRST} to ${LAST}." sqref="${CERT_ROW_CELL}"><formula1>${FIRST}</formula1><formula2>${LAST}</formula2></dataValidation></dataValidations>`;
  return sheetXml(
    rows,
    `<col min="1" max="1" width="44" customWidth="1"/><col min="2" max="2" width="70" customWidth="1"/>`,
    "",
    { validation },
  ).replace('orientation="landscape"', 'orientation="portrait"');
}

// ---- Summary ----

const rng = (k) => `'${LOG_SHEET}'!$${COL[k]}$${FIRST}:$${COL[k]}$${LAST}`;

/** Summary lines: [label, value or formula, style]. Row numbers are fixed (SUMMARY). */
export function summaryLines() {
  const n = (t) => `COUNTIF(${rng("check")},"${t}")`;
  const m = (t) => `COUNTIFS(${rng("method")},"${t}",${rng("check")},"?*")`;
  return [
    ["Media sanitization log: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Items logged", { f: `COUNTIF(${rng("check")},"?*")` }, S.int],
    [
      "Sanitized in the last 12 months",
      { f: `COUNTIFS(${rng("date")},">="&EDATE(TODAY(),-12),${rng("check")},"?*")` },
      S.int,
    ],
    ["Complete", { f: n(TEXT.complete) }, S.int],
    ["Cleared", { f: m("Clear") }, S.int],
    ["Purged", { f: m("Purge") }, S.int],
    ["Destroyed", { f: m("Destroy") }, S.int],
    ["Verification missing or failed", { f: `${n(TEXT.noVerification)}+${n(TEXT.failed)}` }, S.int],
    ["Validation missing", { f: n(TEXT.noValidation) }, S.int],
    ["Degaussing problems", { f: `${n(TEXT.degaussFlash)}+${n(TEXT.degaussDestroy)}` }, S.int],
    ["Left your control after Clear only", { f: n(TEXT.clearLeft) }, S.int],
    [
      "Other gaps (date, type, number, method, technique, tool, who, where)",
      {
        f: [
          TEXT.noDate,
          TEXT.noMedia,
          TEXT.noId,
          TEXT.noMethod,
          TEXT.noTechnique,
          TEXT.noTool,
          TEXT.noPerformer,
          TEXT.noDestination,
        ]
          .map(n)
          .join("+"),
      },
      S.int,
    ],
    [
      "What an assessor would ask about first",
      {
        f: `IF(B3=0,"The log is empty: record every drive, phone, memory card and box of paper you dispose of or reuse",IF(B9>0,"Items with no verification, or a failed one",IF(B11>0,"Degaussing recorded where it does not work or as Destroy",IF(B13>0,"Rows missing a detail a certificate needs",IF(B10>0,"Items nobody validated",IF(B12>0,"Contract information that left your control after Clear only","Nothing open today"))))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      `Evidence for CMMC Level 1 requirement ${REQUIREMENT} (FAR 52.204-21(b)(1)(vii)) and NIST SP 800-171 ${NIST_IDS.join(" and ")} at Level 2. Columns follow NIST SP 800-88 Rev. 2 (September 2025), section 4.6. The checks are our reading of what a self-assessment looks for; FAR 52.204-21 and SP 800-171 set no form or retention period. General information, not legal advice or a certification. Not affiliated with DoD or NIST.`,
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  items: "B3",
  recent: "B4",
  complete: "B5",
  cleared: "B6",
  purged: "B7",
  destroyed: "B8",
  verification: "B9",
  validation: "B10",
  degauss: "B11",
  clearLeft: "B12",
  other: "B13",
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

/** The FAR 52.204-21 Level 1 text, from apps/cmmc's extracted official text. */
export function level1Text() {
  const t = official.level1.find((x) => /^Sanitize or destroy/.test(x));
  if (!t) throw new Error("official-text.json has no Level 1 sanitize requirement");
  return t;
}

/** The SP 800-171A objectives for 3.8.3 and 3.7.3, from apps/cmmc's extracted official text. */
export function objectives() {
  return NIST_IDS.flatMap((id) => {
    const req = official.level2.find((x) => x.nistId === id);
    if (!req) throw new Error(`official-text.json has no ${id}`);
    return req.objectives.map((o) => ({ nistId: id, text: o }));
  });
}

/** Which sheet shows each objective, in objectives() order. */
export const WHERE = [
  "Sanitization log: a row for every item disposed of, with the method, verification and Went to.",
  "Sanitization log: rows with Went to Internal or External reuse, sanitized before they were handed on.",
  "Sanitization log: rows with Went to Off-site repair, sanitized (or the contract information removed) before the machine or computer left.",
];

export const READ_ME = [
  "Media sanitization log: how to use it",
  `Evidence for CMMC Level 1 requirement ${REQUIREMENT}, which FAR 52.204-21(b)(1)(vii) words as: "${level1Text()}" At Level 2 it is NIST SP 800-171 3.8.3, and 3.7.3 for equipment that goes out for repair. Shaded cells are yours; the Check column is worked out as you type.`,
  "Sanitization log: one row per item: each hard drive, SSD, USB stick, memory card, phone, machine controller or copier drive, backup tape, or batch of paper shredded together. Fill it in when the item leaves service, not years later. The columns cover every detail NIST SP 800-88 Rev. 2 (September 2025), section 4.6, says a certificate of sanitization should record.",
  "Certificate: type a row number from the log in B3 and the sheet lays that row out as the sample Certificate of Sanitization from SP 800-88 Rev. 2, Appendix C. Fill in your organization's details once, print it, sign it, and keep it with the log. A recycler's own certificate of destruction goes in Destination details and in the workspace beside this file.",
  "Methods, in SP 800-88 Rev. 2's terms: Clear overwrites what a user can reach (one pass is enough, Rev. 2's FAQ says) or uses a factory reset; Purge uses the drive's own sanitize command, cryptographic erase or, for magnetic media only, a degausser; Destroy shreds, disintegrates, melts or incinerates. Degaussing is Purge, not Destroy, and does nothing to flash (SSDs, USB sticks, phones). The Check column flags both.",
  "Our reading, not a rule: media holding FCI or CUI that leaves your control (sold, donated, returned to a manufacturer or sent to a recycler) after Clear only is flagged, because SP 800-88 Rev. 2 leaves accepting that risk to the owner. Record why in Notes if you accept it.",
  "How long to keep the log is yours to set in your media protection policy: FAR 52.204-21 and SP 800-171 name no period.",
  `Moving to ${SHORT_NAME}: attach this file and any recycler certificates as evidence on ${REQUIREMENT} (the free Level 1 plan includes evidence storage). Every file is hashed with SHA-256 as it arrives.`,
  "General information, not legal advice or a certification. Not affiliated with DoD or NIST. Free template from https://marisstella.app/cmmc/cmmc-media-sanitization-log-template",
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
  rows.push(row(at, [cell(`A${at}`, `Columns of the ${LOG_SHEET} sheet`, S.bold)]));
  for (const c of COLUMNS) {
    at += 1;
    rows.push(row(at, [cell(`A${at}`, `${c.header}: ${c.about}`, S.wrap)]));
  }
  return sheetXml(rows, `<col min="1" max="1" width="140" customWidth="1"/>`, "", {});
}

export const SHEETS = [LOG_SHEET, CERT_SHEET, "Summary", "Read me"];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${xml(`'${LOG_SHEET}'!$A$1:$${letter(COLUMNS.length - 1)}$${LAST}`)}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `items` (tests): log rows keyed by column keys (dates as Excel day numbers).
 * `certRow` (tests): the row number typed into the certificate. `cached` (default true) writes an
 * empty cached result in every log formula cell; tests pass false so LibreOffice calculates every
 * cell. The published template is blank.
 */
export function buildSanitizationWorkbook({ items = [], certRow, cached = true } = {}) {
  if (items.length > LOG_ROWS) throw new Error(`at most ${LOG_ROWS} items`);
  let cert = certificateSheet();
  if (certRow != null)
    cert = cert.replace(
      `<c r="${CERT_ROW_CELL}" s="${S.input}"/>`,
      cell(CERT_ROW_CELL, certRow, S.input),
    );
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    ["xl/worksheets/sheet1.xml", logSheet(items, cached)],
    ["xl/worksheets/sheet2.xml", cert],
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
export function sanitizationPage({ cite, statusBox, sourcesList, cta }) {
  const reqPath = `/${REQUIREMENT.toLowerCase().replaceAll(".", "-")}`;
  const obj = objectives();
  const faq = [
    {
      q: "Does CMMC Level 1 require media sanitization records?",
      a: `Level 1 requirement ${REQUIREMENT} (FAR 52.204-21(b)(1)(vii)) asks you to sanitize or destroy media containing Federal Contract Information before disposal or release for reuse. The rule names no form, but in a self-assessment you show that it happened, and a log with a certificate per item is the usual way. NIST SP 800-88 Rev. 2 says a certificate should be completed for each item sanitized.`,
    },
    {
      q: "Is NIST SP 800-88 Rev. 1 still current?",
      a: "No. NIST withdrew Rev. 1 (2014) on 26 September 2025 and replaced it with Rev. 2. Rev. 2 drops the old media-by-media technique tables (it points to IEEE 2883 for those), keeps the Clear, Purge and Destroy methods, splits checking the result into verification and validation, and updates the sample Certificate of Sanitization. Many templates online still copy the Rev. 1 form.",
    },
    {
      q: "What is the difference between Clear, Purge and Destroy?",
      a: "Clear overwrites the storage a user can reach, or uses a factory reset; it protects against simple recovery and suits reuse inside the shop. Purge uses the device's own sanitize command, cryptographic erase or a degausser on magnetic media, and protects against lab recovery. Destroy physically ruins the media (shred, disintegrate, melt, incinerate). Which one a given item needs is your decision, based on what it held and where it is going.",
    },
    {
      q: "Do I need a 7-pass DoD wipe?",
      a: "No. The NIST SP 800-88 Rev. 2 FAQ says multi-pass overwriting is unnecessary: on modern drives a single pass is the Clear technique, and extra passes mostly wear out flash. For an SSD, the drive's own sanitize or cryptographic erase command is the stronger choice.",
    },
    {
      q: "What about the hard drive in a CNC control or a copier?",
      a: "Machine controls, CAM computers, copiers and printers often keep part programs, drawings and scanned documents on an internal drive or memory card. Log each one when the machine is sold, scrapped, returned at the end of a lease or sent out for repair. Off-site repair is NIST SP 800-171 3.7.3 at Level 2: remove or sanitize the contract information before it goes.",
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, INDEX, SEARCH, COUNTIF, EDATE), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: SANITIZATION_PATH,
    kind: "faq",
    title: `Free media sanitization log and certificate template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free CMMC media sanitization log with a printable certificate of sanitization (NIST SP 800-88 Rev. 2) for MP.L1-b.1.vii and 800-171 3.8.3.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free media sanitization log and certificate of sanitization</h1>
<p class="lead">A log of every drive, phone, memory card and box of paper your shop wipes or destroys, and a printable
certificate for each, in Excel: the record CMMC Level 1 requirement <a href="${reqPath}">${REQUIREMENT}</a> asks for
(${cite("far-52-204-21", "FAR 52.204-21(b)(1)(vii)")}: sanitize or destroy media containing contract information before
disposal or release for reuse), the same as NIST SP 800-171 <a href="/mp-l2-3-8-3">3.8.3</a> at Level 2. Built on the
current ${cite("nist-800-88r2", "NIST SP 800-88 Rev. 2")}, not the withdrawn Rev. 1. No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${SANITIZATION_FILE}" download>Download the sanitization log (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
${statusBox()}
<h2>What is in it</h2>
<ul>
  <li><strong>Sanitization log:</strong> ${LOG_ROWS} rows, one per item: date, media type, manufacturer, model, serial and
  property number, where it came from, what it held (CUI, FCI or neither), its condition, the method (Clear, Purge or
  Destroy), the technique, the tool and its version, how it was verified and the result, who did it, who validated it
  and when, and where it went. A <em>Check</em> column names the first gap or says Complete.</li>
  <li><strong>Certificate:</strong> type a log row number and the sheet lays that row out as the sample Certificate of
  Sanitization from SP 800-88 Rev. 2, Appendix C, with lines to sign. Print one per item.</li>
  <li><strong>Summary:</strong> items logged, how many were cleared, purged and destroyed, verifications missing or
  failed, items nobody validated, and the first thing an assessor would ask about.</li>
  <li><strong>Read me:</strong> the three methods in Rev. 2's terms, each assessment objective and where the file shows
  it, then every column.</li>
</ul>
<h2>What the certificate records</h2>
<p>${cite("nist-800-88r2", "SP 800-88 Rev. 2")}, section 4.6, says a certificate of sanitization should record at least the
manufacturer, model, serial number, property number, media type, media source, the confidentiality of what it held
(optional), the method, the technique, the tool and its version, the verification method, and the name, title, date,
location, contact details and signature of the people who verified and validated it. The log has a column for each,
and the certificate sheet adds the rest (organization, phone, signatures) once.</p>
<h2>Checks on each row</h2>
<p>Besides a missing detail, two checks come straight from the ${cite("nist-800-88r2-faq", "Rev. 2 FAQ")} (Q8):
<strong>degaussing is a Purge technique, not Destroy</strong>, and <strong>degaussing does not sanitize flash</strong>
(SSDs, USB sticks, phones). A third is our reading, not a rule: an item that held FCI or CUI and left your control (sold,
donated, sent back to a manufacturer or to a recycler) after Clear only is flagged, because Rev. 2 leaves accepting that
risk to the owner. Say why in Notes if you accept it.</p>
<h2>What a self-assessment checks</h2>
<p>The assessment objectives in ${cite("nist-800-171a", "NIST SP 800-171A")} (at Level 1, read for FCI), and where this
file answers each:</p>
<table>
<thead><tr><th>Requirement</th><th>Objective</th><th>Where it shows</th></tr></thead>
<tbody>
${obj.map((o, i) => `<tr><td>${o.nistId}</td><td>${xml(o.text.charAt(0).toUpperCase() + o.text.slice(1))}</td><td>${xml(WHERE[i])}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>What a small shop usually misses</h2>
<p>Our reading, not a rule:</p>
<ul>
  <li><strong>Drives nobody thinks of.</strong> The CNC control's memory card, the CAM computer, the front office copier,
  the old phone the foreman used for photos of prints. Each one held drawings or purchase orders.</li>
  <li><strong>A recycler with no record.</strong> A pallet of old PCs handed to an e-waste hauler with no list of serial
  numbers and no certificate of destruction back. Log every item before it goes, and keep their certificate.</li>
  <li><strong>"Deleted" is not sanitized.</strong> Emptying the recycle bin or a quick format leaves the data readable.
  A full overwrite, the drive's sanitize command or destruction is the record an assessor expects.</li>
  <li><strong>Machines sent out for repair.</strong> A control or a laptop shipped to a service center with part programs
  still on it is <a href="/ma-l2-3-7-3">3.7.3</a> at Level 2.</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} tracks the 15 Level 1 requirements free, with the evidence attached to each: attach this workbook and
any recycler certificates to ${REQUIREMENT} and they are hashed with SHA-256 as they arrive (the
<a href="/cmmc-artifact-hashing">artifact hash list</a>), beside the SSP and the pass or fail result. Listing the drives
in the first place? Start from the free <a href="/cmmc-asset-inventory-template">asset inventory template</a>.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not legal advice or a certification. FAR 52.204-21, 32 CFR part 170 and your contract
govern. Not affiliated with DoD or NIST.</p>
${sourcesList(["far-52-204-21", "nist-800-88r2", "nist-800-88r2-faq", "nist-800-88r1", "nist-800-171a", "nist-800-171r2"])}
${cta}`,
  };
}
