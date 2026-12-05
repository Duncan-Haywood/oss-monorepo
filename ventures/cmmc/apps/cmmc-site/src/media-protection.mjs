// Free CMMC removable media log (.xlsx), built with the site (nothing committed): the record a small
// shop keeps for the Level 2 Media Protection requirements other than sanitization, NIST SP 800-171
// 3.8.1, 3.8.2 and 3.8.4 to 3.8.9 (3.8.3 has its own sanitization log, media-sanitization.mjs).
//
// Sheets:
// - "Media register": one row per USB stick, memory card, external or backup drive, laptop that
//   travels, or set of paper prints that holds CUI: its number, a named owner (3.8.8), what it holds,
//   its CUI marking and distribution limitation (3.8.4), its encryption (3.8.6, and 3.13.11's
//   FIPS-validated cryptography), where it is locked up (3.8.1, 3.8.9), who may use it (3.8.2) and
//   which computers or machines it may go into (3.8.7), with a worked-out Check naming the first gap.
// - "Transport log": one row each time media leaves the shop (3.8.5): who carried or sent it, where,
//   how it was protected (3.8.6), and who received it or when it came back. Its Check reads the
//   register row for the same Media ID.
// - "Summary" counts what is open; "Read me" maps the 13 SP 800-171A objectives (taken from
//   apps/cmmc's official-text.json, so the wording cannot drift) to the sheet that shows each.
//
// The 12-month "not seen" flag and the reading that unencrypted CUI media may leave only under a
// physical safeguard are ours, stated as ours on the page. There is no app import for this file (the
// workspace keeps it as evidence, hashed on arrival); test/media-protection.test.mjs recalculates it
// in LibreOffice.
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { FIPS_PATH } from "./fips.mjs";
import { SANITIZATION_PATH } from "./media-sanitization.mjs";
import { SHORT_NAME } from "./site.mjs";

export const MEDIA_LOG_PATH = "/cmmc-removable-media-log-template";
export const MEDIA_LOG_FILE = "cmmc-removable-media-log-template.xlsx";
export const REGISTER_SHEET = "Media register";
export const TRANSPORT_SHEET = "Transport log";
export const REGISTER_ROWS = 300;
export const TRANSPORT_ROWS = 400;
export const FIRST = 2;
export const REG_LAST = FIRST + REGISTER_ROWS - 1;
export const TR_LAST = FIRST + TRANSPORT_ROWS - 1;
/** The Level 2 requirements this file is evidence for (3.8.3 is the sanitization log's). */
export const NIST_IDS = ["3.8.1", "3.8.2", "3.8.4", "3.8.5", "3.8.6", "3.8.7", "3.8.8", "3.8.9"];
/** Months since a register item was last seen before the Check asks for a look: our default. */
export const SEEN_MONTHS = 12;

export const MEDIA_TYPES = [
  "USB stick",
  "Memory card",
  "External drive",
  "Backup drive or tape",
  "Laptop",
  "Phone or tablet",
  "Optical disc",
  "Paper",
  "Other",
];
export const HOLDS = ["CUI", "FCI", "Neither", "Not known"];
export const MARKED = ["Yes", "No"];
export const LIMITS = ["Marked", "None on the source", "No"];
export const ENCRYPTION = [
  "FIPS-validated",
  "Encrypted, not FIPS-validated",
  "Not encrypted",
  "Not digital",
];
export const STATUSES = ["In use", "In storage", "Lost or missing", "Retired"];
export const PROTECTIONS = [
  "Encrypted (FIPS-validated)",
  "Locked case, never left alone",
  "Sealed, tracked courier",
  "Hand to hand",
  "None",
];
/** Protections that are a physical safeguard rather than encryption (3.8.6's "alternative"). */
export const PHYSICAL = PROTECTIONS.slice(1, 4);

const letter = (i) => String.fromCharCode(65 + i);

/** Media register columns. `check`: worked out. `nist`: the requirement the column answers. */
export const REGISTER_COLUMNS = [
  {
    key: "id",
    header: "Media ID",
    width: 10,
    about: "The number written on its label (USB-07, BK-2). Every stick and drive gets one.",
  },
  {
    key: "type",
    header: "Type",
    width: 18,
    list: MEDIA_TYPES,
    about: "What it is. Paper is a folder, binder or print set that holds CUI.",
  },
  {
    key: "make",
    header: "Make and model",
    width: 18,
    about: "SanDisk Ultra 64 GB, Kingston IronKey D300S, WD My Passport.",
  },
  { key: "serial", header: "Serial number", width: 16, about: "From the label, if it has one." },
  {
    key: "owner",
    header: "Owner (named person)",
    width: 18,
    nist: "3.8.8",
    about:
      "The one person answerable for it. A stick nobody owns is the one 3.8.8 says may not be used: if you cannot name one, take it out of service.",
  },
  {
    key: "holds",
    header: "Holds",
    width: 10,
    list: HOLDS,
    about:
      "CUI, FCI (contract information that is not CUI), Neither, or Not known. Treat Not known as CUI.",
  },
  {
    key: "marked",
    header: "Marked CUI",
    width: 10,
    list: MARKED,
    nist: "3.8.4",
    about: "Yes when the stick, drive or folder itself carries a CUI label a person can see.",
  },
  {
    key: "limits",
    header: "Distribution limitation",
    width: 14,
    list: LIMITS,
    nist: "3.8.4",
    about:
      "Marked when the label carries the limit on the source (a distribution statement, NOFORN, a named customer only); None on the source when the drawing or contract names none.",
  },
  {
    key: "encryption",
    header: "Encryption",
    width: 18,
    list: ENCRYPTION,
    nist: "3.8.6",
    about:
      "FIPS-validated (a hardware-encrypted drive or BitLocker To Go on a validated module), Encrypted, not FIPS-validated, Not encrypted, or Not digital for paper.",
  },
  {
    key: "stored",
    header: "Kept in (locked place)",
    width: 20,
    wrap: true,
    nist: "3.8.1",
    about:
      "Where it lives when not in use: the locked drawer in the programming office, the safe, the offsite backup location.",
  },
  {
    key: "users",
    header: "Who may use it",
    width: 20,
    wrap: true,
    nist: "3.8.2",
    about: "The people or role allowed to read what is on it (programmers, the quality manager).",
  },
  {
    key: "allowedOn",
    header: "Allowed in (computers or machines)",
    width: 22,
    wrap: true,
    nist: "3.8.7",
    about:
      "The computers and machine controls it may be plugged into: the CAM PC, the Haas VF-2 and the Okuma LB3000. Everything else blocks it.",
  },
  {
    key: "status",
    header: "Status",
    width: 12,
    list: STATUSES,
    about: "In use, In storage, Lost or missing, or Retired.",
  },
  {
    key: "seen",
    header: "Last seen on",
    width: 12,
    date: true,
    about: "The last date someone checked it was where the register says (an inventory check).",
  },
  {
    key: "sanitized",
    header: "Sanitization log row or certificate",
    width: 16,
    about:
      "For a retired item: the row on the media sanitization log, or the recycler's certificate.",
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first gap on the row, or Complete.",
  },
  { key: "notes", header: "Notes", width: 24, wrap: true, about: "Anything else." },
];

/** Transport log columns. */
export const TRANSPORT_COLUMNS = [
  { key: "date", header: "Date out", width: 12, date: true, about: "The day it left the shop." },
  {
    key: "id",
    header: "Media ID",
    width: 10,
    about: "As on the Media register; the Check reads that row.",
  },
  {
    key: "carrier",
    header: "Carried or sent by",
    width: 18,
    about: "The person who took it, or who shipped it and with which courier.",
  },
  { key: "from", header: "From", width: 16, about: "Where it left from." },
  {
    key: "to",
    header: "To (who and where)",
    width: 22,
    wrap: true,
    about:
      "The person and place it went to: the prime's quality engineer in Wichita, the heat treater.",
  },
  {
    key: "reason",
    header: "Why",
    width: 20,
    wrap: true,
    about: "First article package, programs for the second shift at the other building.",
  },
  {
    key: "protection",
    header: "Protected by",
    width: 22,
    list: PROTECTIONS,
    about:
      "Encrypted (FIPS-validated), or a physical safeguard: a locked case never left alone, a sealed package by tracked courier, hand to hand. None is flagged for CUI.",
  },
  {
    key: "due",
    header: "Due back",
    width: 12,
    date: true,
    about: "When it should be back, if it is coming back. Leave blank for a one-way delivery.",
  },
  {
    key: "back",
    header: "Back or received on",
    width: 12,
    date: true,
    about: "The day it came back, or the day the other end confirmed they had it.",
  },
  {
    key: "receivedBy",
    header: "Received by",
    width: 18,
    about: "Who signed for it or checked it back in.",
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first gap on the row, or Complete.",
  },
  {
    key: "notes",
    header: "Notes",
    width: 24,
    wrap: true,
    about: "Tracking number, anything else.",
  },
];

export const RCOL = Object.fromEntries(REGISTER_COLUMNS.map((c, i) => [c.key, letter(i)]));
export const TCOL = Object.fromEntries(TRANSPORT_COLUMNS.map((c, i) => [c.key, letter(i)]));

export const TEXT = {
  noId: "Enter the Media ID on its label",
  noType: "Choose the type",
  noOwner: "No named owner: take it out of use (3.8.8)",
  noHolds: "Choose what it holds",
  lost: "Lost: handle it as an incident and record what was on it",
  retiredOpen: "Retired: log its sanitization (3.8.3)",
  notMarked: "Mark it CUI (3.8.4)",
  noLimits: "Mark the distribution limitation, or record None on the source",
  noStored: "Name the locked place it is kept (3.8.1)",
  noUsers: "Name who may use it (3.8.2)",
  noEncryption: "Record its encryption",
  notFips: "Encryption is not FIPS-validated (3.13.11)",
  unencrypted: "Not encrypted: it may leave only under a physical safeguard",
  noAllowedOn: "Name the computers or machines it may go in (3.8.7)",
  notSeen: `Not seen in ${SEEN_MONTHS} months: check where it is`,
  complete: "Complete",
  // transport
  tNoDate: "Enter the date out",
  tNoId: "Enter the Media ID",
  tUnknown: "Media ID is not on the register",
  tNoCarrier: "Name who carried or sent it",
  tNoTo: "Name who and where it went to",
  tNoProtection: "CUI left with no encryption or safeguard (3.8.6)",
  tNotFips: "The register says it is not FIPS-encrypted",
  tOverdue: "Overdue: not back",
  tOut: "Out: record when it is back or received",
  tNoReceiver: "Name who received it",
};

function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

const chain = (pairs, last) =>
  pairs.reduceRight((acc, [cond, text]) => `IF(${cond},"${text}",${acc})`, `"${last}"`);

/** The register row's Check. */
export function registerFormula(r) {
  const c = (k) => `${RCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const contract = `OR(${c("holds")}="CUI",${c("holds")}="Not known")`;
  const digital = `${c("type")}<>"Paper"`;
  const cui = (cond) => `AND(${contract},${cond})`;
  const body = chain(
    [
      [blank("id"), TEXT.noId],
      [blank("type"), TEXT.noType],
      [blank("owner"), TEXT.noOwner],
      [blank("holds"), TEXT.noHolds],
      [`${c("status")}="Lost or missing"`, TEXT.lost],
      [`AND(${c("status")}="Retired",${blank("sanitized")})`, TEXT.retiredOpen],
      [`${c("status")}="Retired"`, TEXT.complete],
      [cui(`${c("marked")}<>"Yes"`), TEXT.notMarked],
      [cui(`OR(${blank("limits")},${c("limits")}="No")`), TEXT.noLimits],
      [cui(blank("stored")), TEXT.noStored],
      [cui(blank("users")), TEXT.noUsers],
      [`AND(${digital},${blank("encryption")})`, TEXT.noEncryption],
      [cui(`AND(${digital},${c("encryption")}="Encrypted, not FIPS-validated")`), TEXT.notFips],
      [cui(`AND(${digital},${c("encryption")}="Not encrypted")`), TEXT.unencrypted],
      [`AND(${digital},${blank("allowedOn")})`, TEXT.noAllowedOn],
      [`OR(NOT(ISNUMBER(${c("seen")})),${c("seen")}<EDATE(TODAY(),-${SEEN_MONTHS}))`, TEXT.notSeen],
    ],
    TEXT.complete,
  );
  const empty = ["id", "type", "make", "serial", "owner"].map(blank).join(",");
  return `IF(AND(${empty}),"",${body})`;
}

const regRange = (k) => `'${REGISTER_SHEET}'!$${RCOL[k]}$${FIRST}:$${RCOL[k]}$${REG_LAST}`;
const lookup = (k, idRef) =>
  `IFERROR(INDEX(${regRange(k)},MATCH(${idRef},${regRange("id")},0)),"")`;

/** The transport row's Check. */
export function transportFormula(r) {
  const c = (k) => `${TCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const holds = lookup("holds", c("id"));
  const type = lookup("type", c("id"));
  const enc = lookup("encryption", c("id"));
  const contract = `OR(${holds}="CUI",${holds}="Not known")`;
  const body = chain(
    [
      [`NOT(ISNUMBER(${c("date")}))`, TEXT.tNoDate],
      [blank("id"), TEXT.tNoId],
      [`COUNTIF(${regRange("id")},${c("id")})=0`, TEXT.tUnknown],
      [blank("carrier"), TEXT.tNoCarrier],
      [blank("to"), TEXT.tNoTo],
      [`AND(${contract},OR(${blank("protection")},${c("protection")}="None"))`, TEXT.tNoProtection],
      [
        `AND(${c("protection")}="${PROTECTIONS[0]}",${type}<>"Paper",${enc}<>"FIPS-validated")`,
        TEXT.tNotFips,
      ],
      [`AND(NOT(ISNUMBER(${c("back")})),ISNUMBER(${c("due")}),${c("due")}<TODAY())`, TEXT.tOverdue],
      [`NOT(ISNUMBER(${c("back")}))`, TEXT.tOut],
      [blank("receivedBy"), TEXT.tNoReceiver],
    ],
    TEXT.complete,
  );
  const empty = ["id", "carrier", "to"].map(blank).join(",");
  return `IF(AND(NOT(ISNUMBER(${c("date")})),${empty}),"",${body})`;
}

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
}

function logSheet(columns, formula, count, rowsIn, cached) {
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
    `<pane xSplit="2" ySplit="1" topLeftCell="C2" activePane="bottomRight" state="frozen"/>`,
    {
      autoFilter: `A1:${letter(columns.length - 1)}${last}`,
      validation: `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`,
    },
  );
}

// ---- Summary ----

const trRange = (k) => `'${TRANSPORT_SHEET}'!$${TCOL[k]}$${FIRST}:$${TCOL[k]}$${TR_LAST}`;

/** Summary lines: [label, value or formula, style]. Row numbers are fixed (SUMMARY). */
export function summaryLines() {
  const n = (t) => `COUNTIF(${regRange("check")},"${t}")`;
  const t = (x) => `COUNTIF(${trRange("check")},"${x}")`;
  return [
    ["Removable media log: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Items on the register", { f: `COUNTIF(${regRange("check")},"?*")` }, S.int],
    [
      "Holding CUI (or not known)",
      {
        f: `COUNTIFS(${regRange("holds")},"CUI",${regRange("check")},"?*")+COUNTIFS(${regRange("holds")},"Not known",${regRange("check")},"?*")`,
      },
      S.int,
    ],
    ["Complete", { f: n(TEXT.complete) }, S.int],
    ["No named owner (3.8.8)", { f: n(TEXT.noOwner) }, S.int],
    ["Lost or missing", { f: n(TEXT.lost) }, S.int],
    [
      "CUI marking or limitation missing (3.8.4)",
      { f: `${n(TEXT.notMarked)}+${n(TEXT.noLimits)}` },
      S.int,
    ],
    ["CUI on media not FIPS-encrypted", { f: `${n(TEXT.notFips)}+${n(TEXT.unencrypted)}` }, S.int],
    [`Not seen in ${SEEN_MONTHS} months`, { f: n(TEXT.notSeen) }, S.int],
    [
      "Other register gaps (ID, type, holds, kept in, users, encryption, allowed in, retired)",
      {
        f: [
          TEXT.noId,
          TEXT.noType,
          TEXT.noHolds,
          TEXT.noStored,
          TEXT.noUsers,
          TEXT.noEncryption,
          TEXT.noAllowedOn,
          TEXT.retiredOpen,
        ]
          .map(n)
          .join("+"),
      },
      S.int,
    ],
    ["Trips logged", { f: `COUNTIF(${trRange("check")},"?*")` }, S.int],
    ["Out now", { f: `${t(TEXT.tOut)}+${t(TEXT.tOverdue)}` }, S.int],
    ["Overdue", { f: t(TEXT.tOverdue) }, S.int],
    [
      "CUI that left unprotected (3.8.6)",
      { f: `${t(TEXT.tNoProtection)}+${t(TEXT.tNotFips)}` },
      S.int,
    ],
    [
      "Other trip gaps (date, ID, carrier, destination, receiver)",
      {
        f: [TEXT.tNoDate, TEXT.tNoId, TEXT.tUnknown, TEXT.tNoCarrier, TEXT.tNoTo, TEXT.tNoReceiver]
          .map(t)
          .join("+"),
      },
      S.int,
    ],
    [
      "What an assessor would ask about first",
      {
        f: `IF(B3=0,"The register is empty: number every USB stick, card and drive that holds CUI",IF(B7>0,"Media that is lost or missing",IF(B15>0,"CUI that left the shop with no encryption or safeguard",IF(B6>0,"Media with no named owner",IF(B8>0,"CUI media that is not marked",IF(B9>0,"CUI on media that is not FIPS-encrypted",IF(B14>0,"Media overdue back",IF(B11+B16>0,"Rows missing a detail",IF(B10>0,"Media nobody has seen in a while","Nothing open today")))))))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      `Evidence for NIST SP 800-171 ${NIST_IDS.join(", ")} at CMMC Level 2. The ${SEEN_MONTHS}-month inventory check and the reading that unencrypted CUI media leaves only under a physical safeguard are our defaults, not a rule; SP 800-171 sets no form or retention period. General information, not legal advice or a certification. Not affiliated with DoD or NIST.`,
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  items: "B3",
  cui: "B4",
  complete: "B5",
  noOwner: "B6",
  lost: "B7",
  unmarked: "B8",
  notFips: "B9",
  notSeen: "B10",
  otherRegister: "B11",
  trips: "B12",
  out: "B13",
  overdue: "B14",
  unprotected: "B15",
  otherTrips: "B16",
  verdict: "B17",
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
    `<col min="1" max="1" width="60" customWidth="1"/><col min="2" max="2" width="70" customWidth="1"/>`,
    "",
    {},
  );
}

// ---- Read me ----

/** The SP 800-171A objectives for NIST_IDS, from apps/cmmc's extracted official text. */
export function objectives() {
  return NIST_IDS.flatMap((id) => {
    const req = official.level2.find((x) => x.nistId === id);
    if (!req) throw new Error(`official-text.json has no ${id}`);
    return req.objectives.map((o) => ({ nistId: id, text: o }));
  });
}

/** Which sheet shows each objective, in objectives() order. */
export const WHERE = [
  "Media register: Paper rows with Who may use it and the Transport log for paper that travels.",
  "Media register: digital rows with Who may use it and the Transport log.",
  "Media register: Paper rows with Kept in (locked place).",
  "Media register: digital rows with Kept in (locked place) and Encryption.",
  "Media register: Who may use it on each row that holds CUI.",
  "Media register: Marked CUI on each row that holds CUI.",
  "Media register: Distribution limitation on each row that holds CUI.",
  "Media register: Owner, Kept in and Who may use it.",
  "Transport log: a row per trip, who carried it, where it went, and who received it or when it came back.",
  "Transport log: Protected by, checked against the register's Encryption column.",
  "Media register: Allowed in (computers or machines), and your policy that blocks other removable media.",
  "Media register: Owner on every row; a stick with no owner is flagged to be taken out of use.",
  "Media register: Backup drive or tape rows with Kept in and Encryption.",
];

export const READ_ME = [
  "Removable media log: how to use it",
  `Evidence for the CMMC Level 2 Media Protection requirements NIST SP 800-171 ${NIST_IDS.join(", ")}. Wiping and destroying media (3.8.3) has its own free log: https://marisstella.app/cmmc${SANITIZATION_PATH}. Shaded cells are yours; the Check columns are worked out as you type.`,
  "Media register: one row per USB stick, memory card, external or backup drive, laptop that travels, and folder or print set that holds CUI. Number each one and write the number on its label. Give each a named owner: 3.8.8 prohibits portable storage with no identifiable owner, so a stick nobody owns is flagged to be taken out of use.",
  "Transport log: one row each time media leaves the shop: to a customer, a supplier, another building, or home on a laptop. Record how it was protected and who received it, or when it came back. The Check reads the register row with the same Media ID, so an unencrypted stick holding CUI that left with Protected by None, or a trip that claims encryption the register says the stick lacks, is flagged.",
  `Encryption: 3.8.6 asks for encryption of CUI on digital media in transport unless another physical safeguard protects it, and 3.13.11 asks that the cryptography be FIPS-validated. Encryption that is not FIPS-validated is flagged. More on what counts: https://marisstella.app/cmmc${FIPS_PATH}`,
  `Our reading, not a rule: an unencrypted CUI stick is flagged so you decide, in writing, the physical safeguard it travels under. Items not seen in ${SEEN_MONTHS} months are flagged so someone checks they are still in the drawer. Change either in your media protection policy.`,
  "How long to keep the log is yours to set in your media protection policy: SP 800-171 names no period.",
  `Moving to ${SHORT_NAME}: attach this file as evidence on the 3.8 requirements. Every file is hashed with SHA-256 as it arrives.`,
  `General information, not legal advice or a certification. Not affiliated with DoD or NIST. Free template from https://marisstella.app/cmmc${MEDIA_LOG_PATH}`,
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
  for (const [sheet, columns] of [
    [REGISTER_SHEET, REGISTER_COLUMNS],
    [TRANSPORT_SHEET, TRANSPORT_COLUMNS],
  ]) {
    at += 2;
    rows.push(row(at, [cell(`A${at}`, `Columns of the ${sheet} sheet`, S.bold)]));
    for (const c of columns) {
      at += 1;
      rows.push(row(at, [cell(`A${at}`, `${c.header}: ${c.about}`, S.wrap)]));
    }
  }
  return sheetXml(rows, `<col min="1" max="1" width="140" customWidth="1"/>`, "", {});
}

export const SHEETS = [REGISTER_SHEET, TRANSPORT_SHEET, "Summary", "Read me"];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const filterName = (i, sheet, columns, last) =>
  `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${xml(`'${sheet}'!$A$1:$${letter(columns.length - 1)}$${last}`)}</definedName>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames>${filterName(0, REGISTER_SHEET, REGISTER_COLUMNS, REG_LAST)}${filterName(1, TRANSPORT_SHEET, TRANSPORT_COLUMNS, TR_LAST)}</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `media` and `trips` (tests): rows keyed by column keys (dates as Excel day
 * numbers). `cached` (default true) writes an empty cached result in every Check cell; tests pass
 * false so LibreOffice calculates every cell. The published template is blank.
 */
export function buildMediaLogWorkbook({ media = [], trips = [], cached = true } = {}) {
  if (media.length > REGISTER_ROWS) throw new Error(`at most ${REGISTER_ROWS} media`);
  if (trips.length > TRANSPORT_ROWS) throw new Error(`at most ${TRANSPORT_ROWS} trips`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    [
      "xl/worksheets/sheet1.xml",
      logSheet(REGISTER_COLUMNS, registerFormula, REGISTER_ROWS, media, cached),
    ],
    [
      "xl/worksheets/sheet2.xml",
      logSheet(TRANSPORT_COLUMNS, transportFormula, TRANSPORT_ROWS, trips, cached),
    ],
    ["xl/worksheets/sheet3.xml", summarySheet()],
    ["xl/worksheets/sheet4.xml", readMeSheet()],
  ]);
}

// ---- the page ----

const reqPath = (id) => `/mp-l2-${id.replaceAll(".", "-")}`;

/**
 * @param {{ cite: (id: string, text?: string) => string, statusBox: () => string,
 *   sourcesList: (ids: string[]) => string, cta: string }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function mediaLogPage({ cite, statusBox, sourcesList, cta }) {
  const obj = objectives();
  const links = NIST_IDS.map((id) => `<a href="${reqPath(id)}">${id}</a>`).join(", ");
  const faq = [
    {
      q: "Does CMMC Level 2 require a removable media log?",
      a: "No requirement names a log. But 3.8.5 asks you to maintain accountability for media containing CUI during transport outside controlled areas, and 3.8.8 prohibits portable storage devices that have no identifiable owner. In a self-assessment you show both, and a numbered register of every stick and drive with its owner, plus a record of each trip, is the plainest way.",
    },
    {
      q: "Can we still use USB sticks to load programs on CNC machines?",
      a: `Yes. 3.8.7 asks you to control the use of removable media, not to ban it. Number and issue the sticks, name the machines each may go into, block other removable media on the office computers, and keep the sticks locked up between jobs. Our <a href="/cmmc-cnc-machines">CNC machines and CMMC</a> page walks the shop floor station by station.`,
    },
    {
      q: "Do USB sticks with CUI have to be encrypted?",
      a: `In transport, 3.8.6 asks for cryptographic protection of CUI on digital media unless another physical safeguard protects it, and 3.13.11 asks that the cryptography be FIPS-validated. A hardware-encrypted stick with a FIPS 140-validated module, or BitLocker To Go on a validated Windows module, are the usual answers; see <a href="${FIPS_PATH}">FIPS-validated encryption for CMMC</a>. A stick that never leaves a locked area is a 3.8.1 question rather than a 3.8.6 one.`,
    },
    {
      q: "How do you mark a USB stick as CUI?",
      a: `3.8.4 asks for CUI markings and distribution limitations on media containing CUI. ${cite("cfr-2002-20", "32 CFR 2002.20")} sets the CUI banner marking (CONTROLLED or CUI) and, where it is impractical to mark each item, allows an alternate method that is readily apparent. On a stick that usually means a CUI label on the case and the distribution limitation carried over from the drawing or contract, if it has one.`,
    },
    {
      q: "What about paper drawings and travelers?",
      a: "Paper is media too: 3.8.1 says both paper and digital. A print set or a traveler package that carries a CUI drawing goes on the register as Paper with where it is kept and who may use it; when it goes out to a heat treater or the customer, it goes on the transport log.",
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, INDEX, MATCH, COUNTIF, EDATE), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: MEDIA_LOG_PATH,
    kind: "faq",
    title: `Free CMMC removable media log template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free CMMC removable media log: a USB and drive register with owners, CUI marking and FIPS encryption, plus a transport log, for NIST 800-171 3.8.1 to 3.8.9.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free CMMC removable media log template</h1>
<p class="lead">A numbered register of every USB stick, memory card and drive that holds CUI, and a log of each time one
leaves the shop, in Excel: the record for the CMMC Level 2 Media Protection requirements ${links} in
${cite("nist-800-171r2", "NIST SP 800-171 Rev. 2")}. Wiping and destroying media (3.8.3) has its own free
<a href="${SANITIZATION_PATH}">media sanitization log</a>. No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${MEDIA_LOG_FILE}" download>Download the removable media log (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
${statusBox()}
<h2>What is in it</h2>
<ul>
  <li><strong>Media register:</strong> ${REGISTER_ROWS} rows, one per stick, card, drive, travelling laptop or CUI print
  set: its number, type, make and serial, a named owner, what it holds (CUI, FCI or neither), whether it is marked CUI
  and with its distribution limitation, its encryption, the locked place it is kept, who may use it, the computers and
  machines it may go into, its status and when it was last seen. A <em>Check</em> column names the first gap or says
  Complete.</li>
  <li><strong>Transport log:</strong> ${TRANSPORT_ROWS} rows, one per trip out of the shop: date, Media ID, who carried
  or sent it, to whom, why, how it was protected, when it is due back, and who received it. The Check reads the
  register row for the same Media ID.</li>
  <li><strong>Summary:</strong> items and trips, what is lost, unowned, unmarked or not FIPS-encrypted, what is out and
  overdue, and the first thing an assessor would ask about.</li>
  <li><strong>Read me:</strong> each of the ${obj.length} assessment objectives and where the file shows it, then every
  column.</li>
</ul>
<h2>Checks on each row</h2>
<p>On the register, besides a missing detail: <strong>no named owner</strong> (3.8.8 prohibits portable storage with no
identifiable owner), <strong>CUI not marked</strong> or with no distribution limitation recorded (3.8.4),
<strong>encryption that is not FIPS-validated</strong> on CUI media (3.13.11), <strong>lost or missing</strong> media
(handle it as an incident), and <strong>retired</strong> media with no sanitization record (3.8.3). On the transport
log: <strong>CUI that left with no encryption or physical safeguard</strong> (3.8.6), a trip that claims encryption the
register says the stick lacks, a Media ID that is not on the register, and media <strong>overdue back</strong>.</p>
<p>Two are our reading, not a rule: an unencrypted CUI stick is flagged so you decide in writing the physical safeguard
it travels under, and an item nobody has seen in ${SEEN_MONTHS} months is flagged so someone checks the drawer.</p>
<h2>What a self-assessment checks</h2>
<p>The assessment objectives in ${cite("nist-800-171a", "NIST SP 800-171A")}, and where this file answers each:</p>
<table>
<thead><tr><th>Requirement</th><th>Objective</th><th>Where it shows</th></tr></thead>
<tbody>
${obj.map((o, i) => `<tr><td>${o.nistId}</td><td>${xml(o.text.charAt(0).toUpperCase() + o.text.slice(1))}</td><td>${xml(WHERE[i])}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>What a small shop usually misses</h2>
<p>Our reading, not a rule:</p>
<ul>
  <li><strong>The drawer of loose sticks.</strong> Programs go to the machines on whatever stick is nearest. Number the
  ones you issue, name an owner for each, and take the rest out of use.</li>
  <li><strong>Every computer accepts every stick.</strong> 3.8.7 is about which systems may use removable media. Block
  it by policy on the office PCs and allow it on the CAM PC and the machines that need it.</li>
  <li><strong>The first article package in the mail.</strong> A CUI drawing set or a stick sent to the customer or a
  supplier is media in transport: record who sent it, how it was protected and who received it.</li>
  <li><strong>The backup drive in the owner's truck.</strong> 3.8.9 asks you to protect backup CUI where it is stored.
  An encrypted drive in a locked place, or a FIPS-validated cloud backup, is the usual answer.</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} tracks the 110 Level 2 requirements with the evidence attached to each: attach this workbook to the
3.8 requirements and it is hashed with SHA-256 as it arrives (the <a href="/cmmc-artifact-hashing">artifact hash
list</a>), beside the SSP and the score. Listing the computers and machines first? Start from the free
<a href="/cmmc-asset-inventory-template">asset inventory template</a>.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not legal advice or a certification. 32 CFR part 170, DFARS 252.204-7012 and your
contract govern. Not affiliated with DoD or NIST.</p>
${sourcesList(["nist-800-171r2", "nist-800-171a", "cfr-2002-20", "nist-cmvp"])}
${cta}`,
  };
}
