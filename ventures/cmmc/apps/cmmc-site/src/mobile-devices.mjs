// Free CMMC mobile device register (.xlsx), built with the site (nothing committed): the record a
// small shop keeps for the two Level 2 mobile device requirements, NIST SP 800-171 Rev. 2 3.1.18
// (control connection of mobile devices) and 3.1.19 (encrypt CUI on mobile devices and mobile
// computing platforms), company-owned and personal (BYOD) alike.
//
// Sheets:
// - "Mobile devices": one row per phone, tablet or laptop that connects to the shop's systems: its
//   number, a named user, whether it is the company's or personal, whether it reaches CUI (3.1.18[a],
//   3.1.19[a]), what it connects to and who approved that and when (3.1.18[b]), where its connections
//   are logged (3.1.18[c]), how it is managed, its encryption (3.1.19[b], and 3.13.11's
//   FIPS-validated cryptography), its status and when it was last checked, with a worked-out Check.
// - "Log reviews": one row per look at the device list or sign-in logs for devices that are not on
//   the register (3.1.18[c]'s "monitored"), with what was done about each one found.
// - "Summary" counts what is open; "Read me" maps the 5 SP 800-171A objectives (taken from
//   apps/cmmc's official-text.json, so the wording cannot drift) to the sheet that shows each.
//
// Three defaults are ours, stated as ours on the page: a device reaching CUI names how it is managed,
// a device not checked in 12 months is flagged, and the logs are reviewed at least every 90 days.
// There is no app import for this file (the workspace keeps it as evidence, hashed on arrival);
// test/mobile-devices.test.mjs recalculates it in LibreOffice.
import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { FIPS_PATH } from "./fips.mjs";
import { SHORT_NAME } from "./site.mjs";

export const MOBILE_PATH = "/cmmc-mobile-device-policy-template";
export const MOBILE_FILE = "cmmc-mobile-device-register-template.xlsx";
export const DEVICE_SHEET = "Mobile devices";
export const REVIEW_SHEET = "Log reviews";
export const DEVICE_ROWS = 300;
export const REVIEW_ROWS = 200;
export const FIRST = 2;
export const DEV_LAST = FIRST + DEVICE_ROWS - 1;
export const REV_LAST = FIRST + REVIEW_ROWS - 1;
/** The Level 2 requirements this file is evidence for. */
export const NIST_IDS = ["3.1.18", "3.1.19"];
/** Months since a device was last checked before the Check asks for a look: our default. */
export const CHECK_MONTHS = 12;
/** Days between reviews of the connection logs before the Summary flags it: our default. */
export const REVIEW_DAYS = 90;

export const TYPES = ["Phone", "Tablet", "Laptop", "Other"];
export const OWNED = ["Company", "Personal (BYOD)"];
export const REACHES = ["Yes", "No", "Not known"];
export const ENCRYPTION = [
  "FIPS-validated",
  "Encrypted, not FIPS-validated",
  "Not encrypted",
  "Not known",
];
export const HOW = ["Full device", "Work container or app"];
export const STATUSES = ["In use", "Lost or stolen", "Retired"];

const letter = (i) => String.fromCharCode(65 + i);

/** Mobile devices columns. `check`: worked out. `nist`: the requirement the column answers. */
export const DEVICE_COLUMNS = [
  {
    key: "id",
    header: "Device ID",
    width: 10,
    about: "A number you give it (PH-03, TAB-1, LT-07). Every device that connects gets one.",
  },
  {
    key: "type",
    header: "Type",
    width: 10,
    list: TYPES,
    about:
      "Phone, Tablet, Laptop or Other. List laptops that leave the shop too: 3.1.19 names mobile computing platforms as well as mobile devices.",
  },
  {
    key: "make",
    header: "Make and model",
    width: 18,
    about: "iPhone 15, Samsung Galaxy Tab S9, Dell Latitude 5440.",
  },
  {
    key: "serial",
    header: "Serial number",
    width: 14,
    about: "From the device's settings or label, so the row is the device and not just the person.",
  },
  {
    key: "owned",
    header: "Owned by",
    width: 14,
    list: OWNED,
    about:
      "Company, or Personal (BYOD) for an employee's own phone that reads shop email or files. Both count: the requirement is about the connection, not who paid for the phone.",
  },
  {
    key: "user",
    header: "User (named person)",
    width: 18,
    about: "The one person who carries it.",
  },
  {
    key: "reaches",
    header: "Reaches CUI",
    width: 10,
    list: REACHES,
    nist: "3.1.18, 3.1.19",
    about:
      "Yes when it can open, store or send CUI: shop email that carries drawings, the file share, the ERP. Treat Not known as Yes.",
  },
  {
    key: "connects",
    header: "Connects to",
    width: 22,
    wrap: true,
    nist: "3.1.18",
    about:
      "The systems it is allowed to reach: Microsoft 365 email and Teams, the VPN, the shop Wi-Fi, the ERP app.",
  },
  {
    key: "approvedBy",
    header: "Connection approved by",
    width: 16,
    nist: "3.1.18",
    about: "The person who authorized it to connect (the owner, the IT lead).",
  },
  {
    key: "approvedOn",
    header: "Approved on",
    width: 12,
    date: true,
    nist: "3.1.18",
    about: "The date of that approval.",
  },
  {
    key: "managed",
    header: "Managed by",
    width: 18,
    about:
      "How its settings are enforced and it can be wiped: an MDM such as Intune, a work profile, or Not managed.",
  },
  {
    key: "logged",
    header: "Connections logged in",
    width: 22,
    wrap: true,
    nist: "3.1.18",
    about:
      "Where its connections are monitored and logged: the MDM's device list, the email service's sign-in log, the firewall or VPN log.",
  },
  {
    key: "encryption",
    header: "Encryption",
    width: 18,
    list: ENCRYPTION,
    nist: "3.1.19",
    about:
      "FIPS-validated when the device's cryptographic module holds a CMVP certificate for the version it runs; Encrypted, not FIPS-validated; Not encrypted; or Not known.",
  },
  {
    key: "how",
    header: "Encrypted how",
    width: 16,
    list: HOW,
    nist: "3.1.19",
    about:
      "Full device (the phone's or laptop's own storage encryption) or Work container or app (CUI opened only inside an encrypted work profile or app).",
  },
  {
    key: "status",
    header: "Status",
    width: 12,
    list: STATUSES,
    about: "In use, Lost or stolen, or Retired.",
  },
  {
    key: "removed",
    header: "Wiped or access removed on",
    width: 14,
    date: true,
    about:
      "For a lost, stolen or retired device: the day it was wiped or its sign-ins and email access were removed.",
  },
  {
    key: "checked",
    header: "Last checked on",
    width: 12,
    date: true,
    about:
      "The last date someone confirmed its row is still true (encryption on, screen lock, user).",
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

/** Log reviews columns. */
export const REVIEW_COLUMNS = [
  { key: "date", header: "Date", width: 12, date: true, about: "The day of the review." },
  { key: "by", header: "Reviewed by", width: 18, about: "Who looked." },
  {
    key: "source",
    header: "Log or list reviewed",
    width: 26,
    wrap: true,
    about: "The MDM's device list, the email service's mobile devices or sign-in log, the VPN log.",
  },
  {
    key: "seen",
    header: "Devices seen",
    width: 10,
    about: "How many devices the log or list showed connecting.",
  },
  {
    key: "unknown",
    header: "Not on the register",
    width: 12,
    about: "How many of those are not on the Mobile devices sheet. Enter 0 when none.",
  },
  {
    key: "action",
    header: "What was done",
    width: 30,
    wrap: true,
    about:
      "For each one found: approved and added to the register, blocked, or wiped. Name the device.",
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

export const DCOL = Object.fromEntries(DEVICE_COLUMNS.map((c, i) => [c.key, letter(i)]));
export const RVCOL = Object.fromEntries(REVIEW_COLUMNS.map((c, i) => [c.key, letter(i)]));

export const TEXT = {
  noId: "Enter the Device ID",
  noType: "Choose the type",
  noOwned: "Choose Company or Personal (BYOD)",
  noUser: "Name the person who carries it",
  noReaches: "Choose whether it reaches CUI",
  lost: "Lost or stolen: wipe it, remove its access, report it as an incident",
  retiredOpen: "Retired: record when it was wiped or its access removed",
  noConnects: "Name what it connects to (3.1.18)",
  noApproval: "No approval recorded for its connection (3.1.18)",
  noLogged: "Name where its connections are logged (3.1.18)",
  noEncryption: "Record its encryption (3.1.19)",
  unencrypted: "CUI on an unencrypted device (3.1.19)",
  notFips: "Encryption is not FIPS-validated (3.13.11)",
  noManaged: "Name how it is managed, or keep CUI off it",
  notChecked: `Not checked in ${CHECK_MONTHS} months: check its settings`,
  complete: "Complete",
  // reviews
  rNoDate: "Enter the date",
  rNoBy: "Name who reviewed",
  rNoSource: "Name the log or list reviewed",
  rNoUnknown: "Enter how many were not on the register (0 if none)",
  rOpen: "Devices not on the register: record what was done",
};

function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

const chain = (pairs, last) =>
  pairs.reduceRight((acc, [cond, text]) => `IF(${cond},"${text}",${acc})`, `"${last}"`);

/** The device row's Check. */
export function deviceFormula(r) {
  const c = (k) => `${DCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const cui = (cond) => `AND(OR(${c("reaches")}="Yes",${c("reaches")}="Not known"),${cond})`;
  const gone = `NOT(ISNUMBER(${c("removed")}))`;
  const body = chain(
    [
      [blank("id"), TEXT.noId],
      [blank("type"), TEXT.noType],
      [blank("owned"), TEXT.noOwned],
      [blank("user"), TEXT.noUser],
      [blank("reaches"), TEXT.noReaches],
      [`AND(${c("status")}="Lost or stolen",${gone})`, TEXT.lost],
      [`AND(${c("status")}="Retired",${gone})`, TEXT.retiredOpen],
      [`OR(${c("status")}="Lost or stolen",${c("status")}="Retired")`, TEXT.complete],
      [blank("connects"), TEXT.noConnects],
      [`OR(${blank("approvedBy")},NOT(ISNUMBER(${c("approvedOn")})))`, TEXT.noApproval],
      [blank("logged"), TEXT.noLogged],
      [cui(`OR(${blank("encryption")},${c("encryption")}="Not known")`), TEXT.noEncryption],
      [cui(`${c("encryption")}="Not encrypted"`), TEXT.unencrypted],
      [cui(`${c("encryption")}="Encrypted, not FIPS-validated"`), TEXT.notFips],
      [cui(blank("managed")), TEXT.noManaged],
      [
        `OR(NOT(ISNUMBER(${c("checked")})),${c("checked")}<EDATE(TODAY(),-${CHECK_MONTHS}))`,
        TEXT.notChecked,
      ],
    ],
    TEXT.complete,
  );
  const empty = ["id", "type", "make", "serial", "user"].map(blank).join(",");
  return `IF(AND(${empty}),"",${body})`;
}

/** The review row's Check. */
export function reviewFormula(r) {
  const c = (k) => `${RVCOL[k]}${r}`;
  const blank = (k) => `TRIM(${c(k)})=""`;
  const body = chain(
    [
      [`NOT(ISNUMBER(${c("date")}))`, TEXT.rNoDate],
      [blank("by"), TEXT.rNoBy],
      [blank("source"), TEXT.rNoSource],
      [`NOT(ISNUMBER(${c("unknown")}))`, TEXT.rNoUnknown],
      [`AND(${c("unknown")}>0,${blank("action")})`, TEXT.rOpen],
    ],
    TEXT.complete,
  );
  const empty = ["by", "source", "action"].map(blank).join(",");
  return `IF(AND(NOT(ISNUMBER(${c("date")})),${empty}),"",${body})`;
}

function listValidation(list, sqref, title) {
  return `<dataValidation type="list" allowBlank="1" showErrorMessage="1" errorTitle="${xml(title)}" error="${xml(`Pick from the list: ${list.join(", ")}.`)}" sqref="${sqref}"><formula1>"${xml(list.join(","))}"</formula1></dataValidation>`;
}

function logSheet(columns, formula, count, rowsIn, cached, numbers = []) {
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
  const counts = columns
    .map((c, i) => (numbers.includes(c.key) ? span(i) : null))
    .filter(Boolean)
    .join(" ");
  const v = [
    ...columns.flatMap((c, i) => (c.list ? [listValidation(c.list, span(i), c.header)] : [])),
    `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Date" error="Enter a date, such as 2026-03-15." sqref="${dates}"><formula1>1</formula1></dataValidation>`,
    ...(counts
      ? [
          `<dataValidation type="whole" operator="greaterThanOrEqual" allowBlank="1" showErrorMessage="1" errorTitle="Count" error="Enter a whole number, 0 or more." sqref="${counts}"><formula1>0</formula1></dataValidation>`,
        ]
      : []),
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

const devRange = (k) => `'${DEVICE_SHEET}'!$${DCOL[k]}$${FIRST}:$${DCOL[k]}$${DEV_LAST}`;
const revRange = (k) => `'${REVIEW_SHEET}'!$${RVCOL[k]}$${FIRST}:$${RVCOL[k]}$${REV_LAST}`;

/** Summary lines: [label, value or formula, style]. Row numbers are fixed (SUMMARY). */
export function summaryLines() {
  const n = (t) => `COUNTIF(${devRange("check")},"${t}")`;
  const t = (x) => `COUNTIF(${revRange("check")},"${x}")`;
  const listed = (k, v) => `COUNTIFS(${devRange(k)},"${v}",${devRange("check")},"?*")`;
  return [
    ["Mobile device register: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["Devices on the register", { f: `COUNTIF(${devRange("check")},"?*")` }, S.int],
    [
      "Reaching CUI (or not known)",
      { f: `${listed("reaches", "Yes")}+${listed("reaches", "Not known")}` },
      S.int,
    ],
    ["Personal (BYOD)", { f: listed("owned", "Personal (BYOD)") }, S.int],
    ["Complete", { f: n(TEXT.complete) }, S.int],
    ["Lost or stolen, not yet wiped", { f: n(TEXT.lost) }, S.int],
    ["CUI on an unencrypted device (3.1.19)", { f: n(TEXT.unencrypted) }, S.int],
    ["CUI on encryption that is not FIPS-validated", { f: n(TEXT.notFips) }, S.int],
    [
      "Connection not approved or not logged (3.1.18)",
      { f: `${n(TEXT.noApproval)}+${n(TEXT.noLogged)}` },
      S.int,
    ],
    [`Not checked in ${CHECK_MONTHS} months`, { f: n(TEXT.notChecked) }, S.int],
    [
      "Other device gaps (ID, type, owner, user, CUI, connects to, encryption, managed, retired)",
      {
        f: [
          TEXT.noId,
          TEXT.noType,
          TEXT.noOwned,
          TEXT.noUser,
          TEXT.noReaches,
          TEXT.noConnects,
          TEXT.noEncryption,
          TEXT.noManaged,
          TEXT.retiredOpen,
        ]
          .map(n)
          .join("+"),
      },
      S.int,
    ],
    ["Log reviews recorded", { f: `COUNTIF(${revRange("check")},"?*")` }, S.int],
    [
      "Last log review",
      { f: `IF(COUNT(${revRange("date")})=0,"None yet",MAX(${revRange("date")}))` },
      S.date,
    ],
    [
      "Days since the last log review",
      { f: `IF(COUNT(${revRange("date")})=0,"",TODAY()-MAX(${revRange("date")}))` },
      S.int,
    ],
    ["Unregistered devices with nothing done", { f: t(TEXT.rOpen) }, S.int],
    [
      "Other review gaps (date, reviewer, log, count)",
      { f: [TEXT.rNoDate, TEXT.rNoBy, TEXT.rNoSource, TEXT.rNoUnknown].map(t).join("+") },
      S.int,
    ],
    [
      "What an assessor would ask about first",
      {
        f: `IF(B3=0,"The register is empty: list every phone, tablet and laptop that connects, and whether it reaches CUI",IF(B7>0,"A lost or stolen device not yet wiped",IF(B8>0,"CUI on a device that is not encrypted",IF(B16>0,"Devices found in the logs that nobody dealt with",IF(B10>0,"Device connections with no approval or no log",IF(B9>0,"CUI on encryption that is not FIPS-validated",IF(B13=0,"No review of the connection logs yet",IF(B15>${REVIEW_DAYS},"No review of the connection logs in ${REVIEW_DAYS} days",IF(B12+B17>0,"Rows missing a detail",IF(B11>0,"Devices nobody has checked in a while","Nothing open today"))))))))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      `Evidence for NIST SP 800-171 ${NIST_IDS.join(" and ")} at CMMC Level 2. The ${CHECK_MONTHS}-month device check, the ${REVIEW_DAYS}-day log review and naming how a CUI device is managed are our defaults, not a rule; SP 800-171 sets no form, frequency or retention period. General information, not legal advice or a certification. Not affiliated with DoD or NIST.`,
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  devices: "B3",
  cui: "B4",
  personal: "B5",
  complete: "B6",
  lost: "B7",
  unencrypted: "B8",
  notFips: "B9",
  unapproved: "B10",
  notChecked: "B11",
  otherDevices: "B12",
  reviews: "B13",
  lastReview: "B14",
  daysSince: "B15",
  reviewOpen: "B16",
  otherReviews: "B17",
  verdict: "B18",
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
  "Mobile devices: every row with Reaches CUI Yes or Not known.",
  "Mobile devices: Connects to, and who approved the connection and on what date, on every row.",
  "Mobile devices: Connections logged in on every row; Log reviews: each dated look at those logs for devices not on the register.",
  "Mobile devices: Type and Reaches CUI on every phone, tablet and laptop.",
  "Mobile devices: Encryption and Encrypted how on every row that reaches CUI.",
];

export const READ_ME = [
  "Mobile device register: how to use it",
  `Evidence for the CMMC Level 2 mobile device requirements NIST SP 800-171 ${NIST_IDS.join(" and ")}, company-owned and personal (BYOD) devices alike. Shaded cells are yours; the Check columns are worked out as you type.`,
  "Mobile devices: one row per phone, tablet and laptop that connects to the shop's email, files, VPN or Wi-Fi. Give each a number, a named user, and say whether it reaches CUI. Record what it connects to and who approved that, where its connections are logged, how it is managed and how it is encrypted.",
  `Log reviews: one row each time someone looks at the device list or sign-in log for devices that are not on the register, and what was done about each one found. The Summary flags no review in ${REVIEW_DAYS} days.`,
  `Encryption: 3.1.19 asks for encryption of CUI on mobile devices and mobile computing platforms, and 3.13.11 asks that the cryptography be FIPS-validated. Rev. 3 of SP 800-171 names full-device or container-based encryption. Encryption that is not FIPS-validated is flagged. More on what counts: https://marisstella.app/cmmc${FIPS_PATH}`,
  `Our reading, not a rule: a device that reaches CUI should say how it is managed (an MDM, a work profile), so it can be wiped when lost; a device not checked in ${CHECK_MONTHS} months is flagged; and the logs are reviewed at least every ${REVIEW_DAYS} days. Change any of them in your mobile device policy.`,
  "How long to keep the register and reviews is yours to set in your policy: SP 800-171 names no period.",
  `Moving to ${SHORT_NAME}: attach this file as evidence on 3.1.18 and 3.1.19. Every file is hashed with SHA-256 as it arrives.`,
  `General information, not legal advice or a certification. Not affiliated with DoD or NIST. Free template from https://marisstella.app/cmmc${MOBILE_PATH}`,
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
    [DEVICE_SHEET, DEVICE_COLUMNS],
    [REVIEW_SHEET, REVIEW_COLUMNS],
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

export const SHEETS = [DEVICE_SHEET, REVIEW_SHEET, "Summary", "Read me"];
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const filterName = (i, sheet, columns, last) =>
  `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${xml(`'${sheet}'!$A$1:$${letter(columns.length - 1)}$${last}`)}</definedName>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames>${filterName(0, DEVICE_SHEET, DEVICE_COLUMNS, DEV_LAST)}${filterName(1, REVIEW_SHEET, REVIEW_COLUMNS, REV_LAST)}</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `devices` and `reviews` (tests): rows keyed by column keys (dates as Excel
 * day numbers). `cached` (default true) writes an empty cached result in every Check cell; tests
 * pass false so LibreOffice calculates every cell. The published template is blank.
 */
export function buildMobileWorkbook({ devices = [], reviews = [], cached = true } = {}) {
  if (devices.length > DEVICE_ROWS) throw new Error(`at most ${DEVICE_ROWS} devices`);
  if (reviews.length > REVIEW_ROWS) throw new Error(`at most ${REVIEW_ROWS} reviews`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    [
      "xl/worksheets/sheet1.xml",
      logSheet(DEVICE_COLUMNS, deviceFormula, DEVICE_ROWS, devices, cached),
    ],
    [
      "xl/worksheets/sheet2.xml",
      logSheet(REVIEW_COLUMNS, reviewFormula, REVIEW_ROWS, reviews, cached, ["seen", "unknown"]),
    ],
    ["xl/worksheets/sheet3.xml", summarySheet()],
    ["xl/worksheets/sheet4.xml", readMeSheet()],
  ]);
}

// ---- the page ----

const reqPath = (id) => `/ac-l2-${id.replaceAll(".", "-")}`;

/**
 * @param {{ cite: (id: string, text?: string) => string, statusBox: () => string,
 *   sourcesList: (ids: string[]) => string, cta: string }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function mobileDevicePage({ cite, statusBox, sourcesList, cta }) {
  const obj = objectives();
  const links = NIST_IDS.map((id) => `<a href="${reqPath(id)}">${id}</a>`).join(" and ");
  const faq = [
    {
      q: "Does CMMC allow BYOD (personal phones)?",
      a: "Nothing in NIST SP 800-171 bans personal devices. 3.1.18 asks you to control the connection of mobile devices and 3.1.19 to encrypt CUI on them, and neither says who must own the phone. A personal phone that can open shop email carrying CUI drawings is in scope, so it goes on the register with its approval, logging and encryption like a company phone. Many small shops decide the simpler answer is to keep CUI off personal phones entirely; either way, write the decision in your policy.",
    },
    {
      q: "Is a laptop a mobile device for CMMC?",
      a: "3.1.18 is about mobile devices such as phones and tablets; 3.1.19 also names mobile computing platforms. Our reading, not a rule: list laptops that leave the shop on the same register, since an assessor will ask how CUI on a travelling laptop is encrypted either way.",
    },
    {
      q: "Is iPhone or Android encryption FIPS-validated?",
      a: `It depends on the cryptographic module and the operating system version, so check rather than assume: search the device maker's module in the ${cite("nist-cmvp", "NIST Cryptographic Module Validation Program")} list and match its certificate to the version your phones run. See <a href="${FIPS_PATH}">FIPS-validated encryption for CMMC</a> for how to read a certificate. A work container or app that does its own encryption uses its own module: check that one too.`,
    },
    {
      q: "Do we need an MDM like Intune for CMMC?",
      a: "No requirement names a product. But 3.1.18's objectives ask that mobile device connections are authorized, monitored and logged, and an MDM or the email service's device controls are the usual way a small shop gets all three, plus a way to wipe a lost phone. The register records which tool you use; we do not recommend one.",
    },
    {
      q: "What do we do when a phone is lost?",
      a: "Wipe it or remove its access to email and files the same day, record the date on its row, and handle it as an incident if it could reach CUI: DFARS 252.204-7012 has its own reporting rules for cyber incidents that affect covered defense information. The row stays on the register with its status Lost or stolen.",
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, COUNTIF, COUNTIFS, MAX, EDATE), so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: MOBILE_PATH,
    kind: "faq",
    title: `Free CMMC mobile device and BYOD register template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free CMMC mobile device register for phones, tablets and BYOD: approval, logging and FIPS encryption for NIST 800-171 3.1.18 and 3.1.19, with log reviews.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free CMMC mobile device and BYOD register template</h1>
<p class="lead">Every phone, tablet and travelling laptop that reaches your email or files, company-owned or personal,
with who approved it, where its connections are logged and how it is encrypted, in Excel: the record for the CMMC
Level 2 mobile device requirements ${links} in ${cite("nist-800-171r2", "NIST SP 800-171 Rev. 2")}. No sign-up, no
macros.</p>
<p class="cta"><a class="button" href="/${MOBILE_FILE}" download>Download the mobile device register (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
${statusBox()}
<h2>What is in it</h2>
<ul>
  <li><strong>Mobile devices:</strong> ${DEVICE_ROWS} rows, one per phone, tablet or laptop: its number, type, make and
  serial, whether it is the company's or personal (BYOD), the person who carries it, whether it reaches CUI, what it
  connects to, who approved that and when, how it is managed, where its connections are logged, its encryption and
  whether that is full device or a work container, its status, and when it was last checked. A <em>Check</em> column
  names the first gap or says Complete.</li>
  <li><strong>Log reviews:</strong> ${REVIEW_ROWS} rows, one per look at the device list or sign-in log: who looked, at
  what, how many devices were not on the register, and what was done about each.</li>
  <li><strong>Summary:</strong> devices, how many reach CUI and how many are personal, what is lost, unencrypted, not
  FIPS-validated or unapproved, the days since the last log review, and the first thing an assessor would ask
  about.</li>
  <li><strong>Read me:</strong> each of the ${obj.length} assessment objectives and where the file shows it, then every
  column.</li>
</ul>
<h2>Checks on each row</h2>
<p>On the device list, besides a missing detail: a connection with <strong>no approval recorded</strong> or
<strong>no log named</strong> (3.1.18), <strong>CUI on an unencrypted device</strong> (3.1.19), <strong>encryption
that is not FIPS-validated</strong> on a device that reaches CUI (3.13.11), and a <strong>lost or stolen</strong> or
retired device with no date it was wiped or cut off. On the reviews: devices found in the logs that are not on the
register with nothing recorded about them.</p>
<p>Three are our reading, not a rule: a device that reaches CUI names how it is managed, so it can be wiped when it
is lost; a device nobody has checked in ${CHECK_MONTHS} months is flagged; and the Summary flags no log review in
${REVIEW_DAYS} days.</p>
<h2>What a self-assessment checks</h2>
<p>The assessment objectives in ${cite("nist-800-171a", "NIST SP 800-171A")}, and where this file answers each:</p>
<table>
<thead><tr><th>Requirement</th><th>Objective</th><th>Where it shows</th></tr></thead>
<tbody>
${obj.map((o, i) => `<tr><td>${o.nistId}</td><td>${xml(o.text.charAt(0).toUpperCase() + o.text.slice(1))}</td><td>${xml(WHERE[i])}</td></tr>`).join("\n")}
</tbody>
</table>
<p>${cite("nist-800-171r3-oscal", "SP 800-171 Rev. 3")} folds both into one requirement, 03.01.18, which also asks for
usage restrictions, configuration and connection requirements, and names full-device or container-based encryption.
CMMC still assesses against Rev. 2; the register's Encrypted how column already answers the Rev. 3 wording.</p>
<h2>What a small shop usually misses</h2>
<p>Our reading, not a rule:</p>
<ul>
  <li><strong>The owner's phone.</strong> The person who reads every customer email, drawings attached, on a personal
  phone with no screen lock policy. It reaches CUI, so it goes on the register first.</li>
  <li><strong>"Anyone can add their email."</strong> If any phone that knows a password can sync the mailbox, no
  connection was authorized. Turn on device approval in the email service or MDM, then the register is the list of
  what was approved.</li>
  <li><strong>Nobody looks at the device list.</strong> 3.1.18 asks that connections are monitored and logged. A dated
  row on the Log reviews sheet each quarter, with what was done about the strange device, is the evidence.</li>
  <li><strong>The lost phone that still syncs.</strong> A phone in a taxi keeps reading mail until someone removes it.
  Record the day it was wiped or cut off.</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} tracks the 110 Level 2 requirements with the evidence attached to each: attach this workbook to
3.1.18 and 3.1.19 and it is hashed with SHA-256 as it arrives (the <a href="/cmmc-artifact-hashing">artifact hash
list</a>), beside the SSP and the score. Listing every computer too? Start from the free
<a href="/cmmc-asset-inventory-template">asset inventory template</a>; USB sticks and drives go on the free
<a href="/cmmc-removable-media-log-template">removable media log</a>.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not legal advice or a certification. 32 CFR part 170, DFARS 252.204-7012 and your
contract govern. Not affiliated with DoD or NIST.</p>
${sourcesList(["nist-800-171r2", "nist-800-171a", "nist-800-171r3-oscal", "nist-cmvp"])}
${cta}`,
  };
}
