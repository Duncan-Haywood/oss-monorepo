// Free CMMC external systems and network boundary register (.xlsx), built with the site (nothing
// committed): the record a small shop keeps for the four CMMC Level 1 requirements about what lies at
// the edge of its network:
// - AC.L1-b.1.iii (FAR 52.204-21(b)(1)(iii), NIST SP 800-171 3.1.20): connections to and use of
//   external systems verified and controlled/limited;
// - AC.L1-b.1.iv ((b)(1)(iv), 3.1.22): information posted on publicly accessible systems controlled;
// - SC.L1-b.1.x ((b)(1)(x), 3.13.1): communications monitored, controlled and protected at the
//   external and key internal boundaries;
// - SC.L1-b.1.xi ((b)(1)(xi), 3.13.5): publicly accessible components on separated subnetworks.
//
// Four record sheets, each with a worked-out Check naming the first thing an assessor would ask about:
// - "External systems": every outside system the shop connects to or uses (cloud services, a prime's
//   portal, remote access, the IT provider's tool, personal phones and personal accounts).
// - "Publishers": who may post to the website and social media (3.1.22[a]).
// - "Post reviews": one row per item reviewed before it goes up; "Posted by" must be an authorized
//   person on the Publishers sheet, and contract information found and posted anyway is flagged.
// - "Boundaries": the internet edge, the key internal boundaries (office / shop floor) and the
//   public-facing subnetworks (guest Wi-Fi, a web server, cameras), each with how it is monitored,
//   controlled and protected, and for a public one how it is separated.
// A Summary counts what is open, and the Read me maps each of the 21 SP 800-171A assessment objectives
// (from level1Requirements(), which reads apps/cmmc's official-text.json and reads FCI for CUI) to the
// sheet that shows it.
//
// The checks are our reading of what a self-assessment looks for, not a rule: neither FAR 52.204-21 nor
// SP 800-171 sets the columns or a review interval. The yearly review is the template's default
// (REVIEW_MONTHS), stated as ours on the page.
//
// No app import: the workspace keeps the file as evidence on the four requirements, hashed on arrival.
// test/boundary-register.test.mjs recalculates it in LibreOffice.
import { cell, row, S, STYLES, sheetXml, xml, zip } from "./assessment-sheet.mjs";
import { level1Requirements } from "./level1-requirements.mjs";
import { SHORT_NAME } from "./site.mjs";

export const BOUNDARY_PATH = "/cmmc-external-systems-boundary-template";
export const BOUNDARY_FILE = "cmmc-external-systems-boundary-template.xlsx";
export const EXTERNAL_SHEET = "External systems";
export const PUBLISHER_SHEET = "Publishers";
export const POST_SHEET = "Post reviews";
export const BOUNDARY_SHEET = "Boundaries";
export const EXTERNAL_ROWS = 150;
export const PUBLISHER_ROWS = 30;
export const POST_ROWS = 300;
export const BOUNDARY_ROWS = 30;
export const FIRST = 2;
/** The template's default for reviewing each external system and boundary: once a year (ours). */
export const REVIEW_MONTHS = 12;
/** The Level 1 requirements this file is evidence for. */
export const REQUIREMENTS = ["AC.L1-b.1.iii", "AC.L1-b.1.iv", "SC.L1-b.1.x", "SC.L1-b.1.xi"];

export const YES_NO = ["Yes", "No"];
export const EXTERNAL_KINDS = [
  "Cloud service",
  "Customer or prime portal",
  "Remote access",
  "IT provider or vendor connection",
  "Personal device",
  "Personal account",
  "Other",
];
export const CONNECTION_OR_USE = ["Connection", "Use", "Both"];
export const POST_OUTCOMES = ["Posted as is", "Changed, then posted", "Not posted", "Taken down"];
export const BOUNDARY_KINDS = [
  "External (internet edge)",
  "Key internal",
  "Public-facing subnetwork",
];
export const SEPARATIONS = ["Physically", "Logically (VLAN or guest network)", "Not separated"];

const letter = (i) => String.fromCharCode(65 + i);

export const EXTERNAL_COLUMNS = [
  {
    key: "system",
    header: "System or service",
    width: 22,
    about:
      "The outside system by name: Microsoft 365, the prime's supplier portal, the IT provider's remote support tool, the owner's personal phone, a personal Gmail account.",
  },
  {
    key: "kind",
    header: "Kind",
    width: 18,
    list: EXTERNAL_KINDS,
    about:
      "Cloud service, Customer or prime portal, Remote access, IT provider or vendor connection, Personal device, Personal account, or Other.",
  },
  {
    key: "how",
    header: "Connection or use",
    width: 12,
    list: CONNECTION_OR_USE,
    about:
      "Connection: it links to your systems (a VPN, a sync, a remote support agent). Use: your people use it to work with contract information (a portal, webmail on a home PC). Both.",
  },
  {
    key: "purpose",
    header: "What it is for",
    width: 24,
    wrap: true,
    about: "The job it does: email and files, downloading drawings from the prime, remote support.",
  },
  {
    key: "fci",
    header: "Contract information on it",
    width: 12,
    list: YES_NO,
    about:
      "Yes if FCI is stored, sent or opened through it. A personal account marked Yes is flagged: contract files belong in company accounts (our reading).",
  },
  {
    key: "verified",
    header: "How it was verified",
    width: 26,
    wrap: true,
    about:
      "How you checked it is what it says and set up as you require: the business terms and admin settings checked, the provider's security statement read, the device's screen lock and updates confirmed.",
  },
  {
    key: "limits",
    header: "How its use is limited",
    width: 26,
    wrap: true,
    about:
      "The rule that controls it: company accounts only, MFA on, remote sessions only when asked for, company email app only on personal phones, no contract files in personal storage.",
  },
  {
    key: "approvedBy",
    header: "Approved by",
    width: 16,
    about: "Who agreed it may be used.",
  },
  {
    key: "inUse",
    header: "Still in use",
    width: 10,
    list: YES_NO,
    about: "No once you stop using it.",
  },
  {
    key: "ended",
    header: "Ended on",
    width: 12,
    date: true,
    about:
      "The date the connection was removed or the account closed. Keep the row: it shows the removal.",
  },
  {
    key: "reviewed",
    header: "Last reviewed",
    width: 12,
    date: true,
    about: `The last date someone confirmed it is still needed and its limits still hold. The sheet asks again after ${REVIEW_MONTHS} months (our default).`,
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first gap on the row, Ended, or In order.",
  },
  { key: "notes", header: "Notes", width: 28, wrap: true, about: "Anything else." },
];

export const PUBLISHER_COLUMNS = [
  {
    key: "person",
    header: "Person",
    width: 22,
    about:
      "Someone allowed to post to a public site. The Post reviews sheet checks every poster against this list.",
  },
  {
    key: "where",
    header: "May post to",
    width: 26,
    wrap: true,
    about:
      "The website, LinkedIn page, Facebook page, a public marketplace listing or a public file share.",
  },
  {
    key: "authorizedBy",
    header: "Authorized by",
    width: 16,
    about: "Who agreed they may post.",
  },
  {
    key: "authorizedOn",
    header: "Authorized on",
    width: 12,
    date: true,
    about: "The date they were allowed to post.",
  },
  {
    key: "knowsRule",
    header: "Told what may not be posted",
    width: 12,
    list: YES_NO,
    about:
      "Yes once they have read the rule on contract information: no drawings, purchase orders, part numbers or program names a customer treats as non-public.",
  },
  {
    key: "still",
    header: "Still authorized",
    width: 10,
    list: YES_NO,
    about: "No once they leave or no longer post.",
  },
  {
    key: "removed",
    header: "Access removed on",
    width: 12,
    date: true,
    about: "The date their login to the site or page was taken away.",
  },
  {
    key: "check",
    header: "Check",
    width: 30,
    check: true,
    about: "Worked out: the first gap on the row, Removed, or Authorized.",
  },
  { key: "notes", header: "Notes", width: 28, wrap: true, about: "Anything else." },
];

export const POST_COLUMNS = [
  {
    key: "postedOn",
    header: "Posted on",
    width: 12,
    date: true,
    about: "The date it went up (blank if it has not gone up yet).",
  },
  {
    key: "where",
    header: "Where",
    width: 18,
    about: "The website page, LinkedIn, the trade show listing.",
  },
  {
    key: "what",
    header: "What",
    width: 30,
    wrap: true,
    about: "What was posted: a photo of a finished part, a job ad, the capabilities list.",
  },
  {
    key: "postedBy",
    header: "Posted by",
    width: 18,
    about: "Who posted it. Must be on the Publishers sheet and still authorized.",
  },
  {
    key: "reviewedBy",
    header: "Reviewed by",
    width: 18,
    about: "Who checked it for contract information first.",
  },
  {
    key: "reviewedOn",
    header: "Reviewed on",
    width: 12,
    date: true,
    about: "The date of that check. It should be on or before Posted on.",
  },
  {
    key: "fciFound",
    header: "Contract information found",
    width: 12,
    list: YES_NO,
    about:
      "Yes if the review found anything from a contract: a drawing or model in the photo, a part number, a customer's program name, a PO.",
  },
  {
    key: "outcome",
    header: "Outcome",
    width: 18,
    list: POST_OUTCOMES,
    about:
      "Posted as is, Changed, then posted (the contract detail cropped or cut), Not posted, or Taken down (found after it went up).",
  },
  {
    key: "takenDown",
    header: "Taken down on",
    width: 12,
    date: true,
    about: "For Taken down: the date it was removed.",
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first gap on the row, or In order.",
  },
  {
    key: "notes",
    header: "Notes",
    width: 28,
    wrap: true,
    about:
      "Anything else. For a takedown, who was told (the customer, if their information went up).",
  },
];

export const BOUNDARY_COLUMNS = [
  {
    key: "boundary",
    header: "Boundary",
    width: 20,
    about: "A name for it: Internet edge, Office to shop floor, Guest Wi-Fi, Web server.",
  },
  {
    key: "kind",
    header: "Kind",
    width: 20,
    list: BOUNDARY_KINDS,
    about:
      "External (internet edge): where your network meets the internet. Key internal: between parts of your own network you keep apart. Public-facing subnetwork: where anything the public can reach sits.",
  },
  {
    key: "between",
    header: "Between",
    width: 26,
    wrap: true,
    about:
      "What it separates: the office network and the internet; the CNC network and the office.",
  },
  {
    key: "device",
    header: "Enforced by",
    width: 20,
    about:
      "The device that enforces it: the business router or firewall, a managed switch, the Wi-Fi access point.",
  },
  {
    key: "monitored",
    header: "How it is monitored",
    width: 26,
    wrap: true,
    about:
      "The firewall's logs and alerts, and who looks at them (the IT provider's monthly report).",
  },
  {
    key: "controlled",
    header: "How it is controlled",
    width: 26,
    wrap: true,
    about:
      "The rules: nothing inbound unless needed, which ports are open and why, guest devices kept off the office network.",
  },
  {
    key: "protected",
    header: "How it is protected",
    width: 26,
    wrap: true,
    about:
      "What keeps the traffic and the device safe: the admin login changed from the default, firmware kept current, a VPN for remote access, WPA2 or WPA3 on Wi-Fi.",
  },
  {
    key: "components",
    header: "Public components on it",
    width: 24,
    wrap: true,
    about:
      "For a public-facing subnetwork: what the public can reach there (guest Wi-Fi users, a web server, a camera system).",
  },
  {
    key: "separated",
    header: "Separated from internal networks",
    width: 18,
    list: SEPARATIONS,
    about:
      "For a public-facing subnetwork: Physically (its own network), Logically (a VLAN or the router's guest network), or Not separated.",
  },
  {
    key: "reviewed",
    header: "Settings last reviewed",
    width: 12,
    date: true,
    about: `The last date someone read the device's settings against this row. The sheet asks again after ${REVIEW_MONTHS} months (our default).`,
  },
  {
    key: "check",
    header: "Check",
    width: 34,
    check: true,
    about: "Worked out: the first gap on the row, or In order.",
  },
  {
    key: "notes",
    header: "Notes",
    width: 28,
    wrap: true,
    about: "Anything else. Where the network diagram is kept.",
  },
];

const colMap = (cols) => Object.fromEntries(cols.map((c, i) => [c.key, letter(i)]));
export const ECOL = colMap(EXTERNAL_COLUMNS);
export const PCOL = colMap(PUBLISHER_COLUMNS);
export const RCOL = colMap(POST_COLUMNS);
export const BCOL = colMap(BOUNDARY_COLUMNS);
const LAST = {
  [EXTERNAL_SHEET]: FIRST + EXTERNAL_ROWS - 1,
  [PUBLISHER_SHEET]: FIRST + PUBLISHER_ROWS - 1,
  [POST_SHEET]: FIRST + POST_ROWS - 1,
  [BOUNDARY_SHEET]: FIRST + BOUNDARY_ROWS - 1,
};
const range = (sheet, col) => `'${sheet}'!$${col}$${FIRST}:$${col}$${LAST[sheet]}`;

export const EXTERNAL_TEXT = {
  noKind: "Choose a kind",
  ended: "Ended",
  notInUse: "Not in use: end the connection",
  noHow: "Say if it is a connection or use",
  noPurpose: "Say what it is for",
  noFci: "Say if contract information is on it",
  personalFci: "Contract information in a personal account",
  noVerify: "Say how it was verified",
  noLimit: "Say how its use is limited",
  noApproval: "Say who approved it",
  never: "Never reviewed",
  due: "Review due",
  inOrder: "In order",
};
export const PUBLISHER_TEXT = {
  noWhere: "Say where they may post",
  removed: "Removed",
  notAuthorized: "No longer authorized: remove their access",
  noAuth: "Say who authorized them",
  noRule: "Tell them what may not be posted",
  authorized: "Authorized",
};
export const POST_TEXT = {
  noWhat: "Say what was posted",
  noWhere: "Say where",
  noPoster: "Say who posted it",
  notPublisher: "Posted by someone not authorized on Publishers",
  noReview: "Not reviewed",
  late: "Reviewed after it went up",
  noFound: "Say if contract information was found",
  fciPosted: "Contract information posted: take it down",
  noOutcome: "Choose an outcome",
  noTakedown: "Say when it was taken down",
  inOrder: "In order",
};
export const BOUNDARY_TEXT = {
  noKind: "Choose a kind",
  noBetween: "Say what it separates",
  noDevice: "Name the device that enforces it",
  noMonitor: "Say how it is monitored",
  noControl: "Say how it is controlled",
  noProtect: "Say how it is protected",
  noComponents: "List the public components on it",
  noSeparation: "Say how it is separated",
  notSeparated: "Public systems on the internal network: separate them",
  never: "Never reviewed",
  due: "Review due",
  inOrder: "In order",
};

function fcell(ref, f, style, cached) {
  if (!cached) return cell(ref, { f }, style);
  return `<c r="${ref}" s="${style}" t="str"><f>${xml(f)}</f><v></v></c>`;
}

const chain = (pairs, last) =>
  pairs.reduceRight((acc, [cond, text]) => `IF(${cond},"${text}",${acc})`, `"${last}"`);
const reviewPairs = (c, text) => [
  [`NOT(ISNUMBER(${c("reviewed")}))`, text.never],
  [`EDATE(${c("reviewed")},${REVIEW_MONTHS})<=TODAY()`, text.due],
];
const helpers = (map, r) => {
  const c = (k) => `${map[k]}${r}`;
  return { c, blank: (k) => `TRIM(${c(k)})=""` };
};

export function externalFormula(r) {
  const { c, blank } = helpers(ECOL, r);
  const T = EXTERNAL_TEXT;
  const body = chain(
    [
      [blank("kind"), T.noKind],
      [`ISNUMBER(${c("ended")})`, T.ended],
      [`${c("inUse")}="No"`, T.notInUse],
      [blank("how"), T.noHow],
      [blank("purpose"), T.noPurpose],
      [blank("fci"), T.noFci],
      [`AND(${c("kind")}="${EXTERNAL_KINDS[5]}",${c("fci")}="Yes")`, T.personalFci],
      [blank("verified"), T.noVerify],
      [blank("limits"), T.noLimit],
      [blank("approvedBy"), T.noApproval],
      ...reviewPairs(c, T),
    ],
    T.inOrder,
  );
  return `IF(${blank("system")},"",${body})`;
}

export function publisherFormula(r) {
  const { c, blank } = helpers(PCOL, r);
  const T = PUBLISHER_TEXT;
  const body = chain(
    [
      [blank("where"), T.noWhere],
      [`ISNUMBER(${c("removed")})`, T.removed],
      [`${c("still")}="No"`, T.notAuthorized],
      [blank("authorizedBy"), T.noAuth],
      [`${c("knowsRule")}<>"Yes"`, T.noRule],
    ],
    T.authorized,
  );
  return `IF(${blank("person")},"",${body})`;
}

const PUB_PERSON = range(PUBLISHER_SHEET, PCOL.person);
const PUB_CHECK = range(PUBLISHER_SHEET, PCOL.check);

export function postFormula(r) {
  const { c, blank } = helpers(RCOL, r);
  const T = POST_TEXT;
  const posted = `ISNUMBER(${c("postedOn")})`;
  const body = chain(
    [
      [blank("what"), T.noWhat],
      [blank("where"), T.noWhere],
      [blank("postedBy"), T.noPoster],
      [
        `COUNTIFS(${PUB_PERSON},${c("postedBy")},${PUB_CHECK},"${PUBLISHER_TEXT.authorized}")=0`,
        T.notPublisher,
      ],
      [`OR(${blank("reviewedBy")},NOT(ISNUMBER(${c("reviewedOn")})))`, T.noReview],
      [`AND(${posted},${c("reviewedOn")}>${c("postedOn")})`, T.late],
      [blank("fciFound"), T.noFound],
      [`AND(${c("fciFound")}="Yes",${c("outcome")}="${POST_OUTCOMES[0]}")`, T.fciPosted],
      [blank("outcome"), T.noOutcome],
      [`AND(${c("outcome")}="${POST_OUTCOMES[3]}",NOT(ISNUMBER(${c("takenDown")})))`, T.noTakedown],
    ],
    T.inOrder,
  );
  return `IF(AND(${blank("what")},${blank("where")},${blank("postedBy")}),"",${body})`;
}

export function boundaryFormula(r) {
  const { c, blank } = helpers(BCOL, r);
  const T = BOUNDARY_TEXT;
  const isPublic = `${c("kind")}="${BOUNDARY_KINDS[2]}"`;
  const body = chain(
    [
      [blank("kind"), T.noKind],
      [blank("between"), T.noBetween],
      [blank("device"), T.noDevice],
      [blank("monitored"), T.noMonitor],
      [blank("controlled"), T.noControl],
      [blank("protected"), T.noProtect],
      [`AND(${isPublic},${blank("components")})`, T.noComponents],
      [`AND(${isPublic},${blank("separated")})`, T.noSeparation],
      [`AND(${isPublic},${c("separated")}="${SEPARATIONS[2]}")`, T.notSeparated],
      ...reviewPairs(c, T),
    ],
    T.inOrder,
  );
  return `IF(${blank("boundary")},"",${body})`;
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
    ...(dates
      ? [
          `<dataValidation type="date" operator="greaterThan" allowBlank="1" showErrorMessage="1" errorTitle="Date" error="Enter a date, such as 2026-03-15." sqref="${dates}"><formula1>1</formula1></dataValidation>`,
        ]
      : []),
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
      validation: v.length
        ? `<dataValidations count="${v.length}">${v.join("")}</dataValidations>`
        : "",
    },
  );
}

// ---- Summary ----

/** Summary lines: [label, value or formula, style]. Row numbers are fixed (SUMMARY). */
export function summaryLines() {
  const ck = (sheet, map) => range(sheet, map.check);
  const e = (t) => `COUNTIF(${ck(EXTERNAL_SHEET, ECOL)},"${t}")`;
  const p = (t) => `COUNTIF(${ck(PUBLISHER_SHEET, PCOL)},"${t}")`;
  const r = (t) => `COUNTIF(${ck(POST_SHEET, RCOL)},"${t}")`;
  const b = (t) => `COUNTIF(${ck(BOUNDARY_SHEET, BCOL)},"${t}")`;
  const kind = (k) =>
    `COUNTIFS(${range(BOUNDARY_SHEET, BCOL.kind)},"${k}",${ck(BOUNDARY_SHEET, BCOL)},"?*")`;
  const E = EXTERNAL_TEXT;
  const B = BOUNDARY_TEXT;
  return [
    ["External systems and boundaries: summary", "", S.title],
    ["Today", { f: "TODAY()" }, S.date],
    ["External systems on the list", { f: `COUNTIF(${ck(EXTERNAL_SHEET, ECOL)},"?*")` }, S.int],
    ["In use (not ended)", { f: `B3-${e(E.ended)}` }, S.int],
    ["External systems in order", { f: e(E.inOrder) }, S.int],
    ["No longer used but still connected", { f: e(E.notInUse) }, S.int],
    ["Not verified, or no limit on their use", { f: `${e(E.noVerify)}+${e(E.noLimit)}` }, S.int],
    ["Personal accounts holding contract information", { f: e(E.personalFci) }, S.int],
    ["People authorized to post publicly", { f: p(PUBLISHER_TEXT.authorized) }, S.int],
    ["Items reviewed before posting", { f: `COUNTIF(${ck(POST_SHEET, RCOL)},"?*")` }, S.int],
    [
      "Not reviewed, or reviewed after it went up",
      { f: `${r(POST_TEXT.noReview)}+${r(POST_TEXT.late)}` },
      S.int,
    ],
    ["Posted by someone not authorized", { f: r(POST_TEXT.notPublisher) }, S.int],
    ["Contract information still posted", { f: r(POST_TEXT.fciPosted) }, S.int],
    ["Boundaries on the list", { f: `COUNTIF(${ck(BOUNDARY_SHEET, BCOL)},"?*")` }, S.int],
    ["External boundaries (internet edge)", { f: kind(BOUNDARY_KINDS[0]) }, S.int],
    ["Key internal boundaries", { f: kind(BOUNDARY_KINDS[1]) }, S.int],
    ["Public-facing subnetworks", { f: kind(BOUNDARY_KINDS[2]) }, S.int],
    ["Public systems not separated from internal networks", { f: b(B.notSeparated) }, S.int],
    [
      "Boundaries with no monitoring, control, protection or device stated",
      { f: `${b(B.noDevice)}+${b(B.noMonitor)}+${b(B.noControl)}+${b(B.noProtect)}` },
      S.int,
    ],
    [
      "External systems or boundaries due for a review or never reviewed",
      { f: `${e(E.due)}+${e(E.never)}+${b(B.due)}+${b(B.never)}` },
      S.int,
    ],
    [
      "What an assessor would ask about first",
      {
        f: `IF(B15=0,"No external boundary listed: start with the internet edge",IF(B13>0,"Contract information still posted publicly",IF(B18>0,"Public systems on the internal network",IF(B8>0,"Contract information in personal accounts",IF(B6>0,"Outside systems no longer used but still connected",IF(B19>0,"Boundaries with no monitoring, control or protection stated",IF(B7>0,"External systems not verified or not limited",IF(B3=0,"No external systems listed: add the cloud services, portals and remote access you use",IF(B9=0,"Nobody named as allowed to post publicly",IF(B11+B12>0,"Posts that skipped the review",IF(B20>0,"External systems or boundaries due for a review","Nothing open today")))))))))))`,
      },
      S.bold,
    ],
    ["", "", S.text],
    [
      `Evidence for CMMC Level 1 requirements ${REQUIREMENTS.join(", ")} (FAR 52.204-21(b)(1)(iii), (iv), (x) and (xi)) and NIST SP 800-171 3.1.20, 3.1.22, 3.13.1 and 3.13.5 at Level 2. The checks are our reading of what a self-assessment looks for; FAR 52.204-21 and SP 800-171 set no columns or review interval. General information, not legal advice or a certification. Not affiliated with DoD or NIST.`,
      "",
      S.note,
    ],
  ];
}
export const SUMMARY = {
  today: "B2",
  external: "B3",
  inUse: "B4",
  externalInOrder: "B5",
  notInUse: "B6",
  unverified: "B7",
  personalFci: "B8",
  publishers: "B9",
  posts: "B10",
  unreviewed: "B11",
  notPublisher: "B12",
  fciPosted: "B13",
  boundaries: "B14",
  externalBoundaries: "B15",
  internal: "B16",
  public: "B17",
  notSeparated: "B18",
  boundaryGaps: "B19",
  due: "B20",
  verdict: "B21",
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
    `<col min="1" max="1" width="62" customWidth="1"/><col min="2" max="2" width="80" customWidth="1"/>`,
    "",
    {},
  );
}

// ---- Read me ----

/** The four Level 1 requirements, with their FAR text and FCI-read objectives. */
export function requirements() {
  const all = level1Requirements();
  return REQUIREMENTS.map((id) => {
    const r = all.find((x) => x.id === id);
    if (!r) throw new Error(`level1Requirements() has no ${id}`);
    return r;
  });
}

/** Every SP 800-171A objective of the four, in order: { reqId, id: "3.1.20[a]", text }. */
export function objectives() {
  return requirements().flatMap((r) => r.objectives.map((o) => ({ reqId: r.id, ...o })));
}

/** Which sheet shows each objective, in objectives() order. */
export const WHERE = [
  // 3.1.20
  "External systems: every row marked Connection or Both.",
  "External systems: every row marked Use or Both, personal devices and personal accounts included.",
  "External systems: How it was verified, for each connection.",
  "External systems: How it was verified, for each system used, and the yearly review.",
  "External systems: How its use is limited, who approved it, and Ended on for a connection removed.",
  "External systems: How its use is limited (a personal account holding contract information is flagged).",
  // 3.1.22
  "Publishers: each person allowed to post, where, and who authorized them.",
  "Publishers: Told what may not be posted; the rule itself goes in your policy (the Read me suggests one).",
  "Post reviews: Reviewed by and Reviewed on, checked against Posted on (a late review is flagged).",
  "Post reviews: Contract information found, and the Outcome of each review.",
  "Post reviews: Taken down and Taken down on, for anything found after it went up.",
  // 3.13.1
  "Boundaries: the External (internet edge) rows and what each separates.",
  "Boundaries: the Key internal rows.",
  "Boundaries: How it is monitored, on the external rows.",
  "Boundaries: How it is monitored, on the key internal rows.",
  "Boundaries: How it is controlled, on the external rows.",
  "Boundaries: How it is controlled, on the key internal rows.",
  "Boundaries: How it is protected, on the external rows.",
  "Boundaries: How it is protected, on the key internal rows.",
  // 3.13.5
  "Boundaries: Public components on it, for each Public-facing subnetwork row.",
  "Boundaries: Separated from internal networks (Not separated is flagged).",
];

export const READ_ME = [
  "External systems and network boundaries: how to use it",
  `Evidence for four CMMC Level 1 requirements about the edge of your network: ${REQUIREMENTS.join(", ")} (FAR 52.204-21(b)(1)(iii), (iv), (x) and (xi)), which are NIST SP 800-171 3.1.20, 3.1.22, 3.13.1 and 3.13.5 at Level 2. Shaded cells are yours; the Check columns are worked out as you type.`,
  "External systems: one row per outside system your people connect to or use for contract work: Microsoft 365 or Google Workspace, the prime's supplier portal, the IT provider's remote support tool, the VPN, and every personal phone or home PC that reads company email. Say how you verified each and the rule that limits it. A personal account marked as holding contract information is flagged (our reading: keep contract files in company accounts).",
  "Publishers and Post reviews: name who may post to the website and social media, then log each item checked before it goes up. A post by someone not authorized on Publishers, a review dated after the post, and contract information found but posted anyway are flagged. A suggested rule for your policy: nothing from a contract goes on a public site (no drawings or models in photos, no part numbers, program names or purchase orders), and anything found later is taken down the same day.",
  "Boundaries: one row for the internet edge (usually the business router or firewall), one for each key internal boundary you keep (office and shop floor, the CNC network), and one for each public-facing subnetwork (guest Wi-Fi, a web server you host, a camera system reachable from outside). For a public one, say how it is separated from your internal networks. Keep the network diagram with this file.",
  `How often to review the lists is yours to set: FAR 52.204-21 and SP 800-171 name no interval. The sheet asks after ${REVIEW_MONTHS} months (our default, not a rule), and at once when a service, device or rule changes.`,
  `Moving to ${SHORT_NAME}: attach this file as evidence on the four requirements (the free Level 1 plan includes evidence storage). Every file is hashed with SHA-256 as it arrives.`,
  `General information, not legal advice or a certification. Not affiliated with DoD or NIST. Free template from https://marisstella.app/cmmc${BOUNDARY_PATH}`,
];

const SHEET_COLUMNS = () => [
  [EXTERNAL_SHEET, EXTERNAL_COLUMNS],
  [PUBLISHER_SHEET, PUBLISHER_COLUMNS],
  [POST_SHEET, POST_COLUMNS],
  [BOUNDARY_SHEET, BOUNDARY_COLUMNS],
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
        "What an assessment checks (NIST SP 800-171A objectives, read for FCI) and where this file shows it",
        S.bold,
      ),
    ]),
  );
  objectives().forEach((o, i) => {
    at += 1;
    rows.push(row(at, [cell(`A${at}`, `${o.reqId}, ${o.id}: ${o.text} ${WHERE[i]}`, S.wrap)]));
  });
  for (const [name, columns] of SHEET_COLUMNS()) {
    at += 2;
    rows.push(row(at, [cell(`A${at}`, `Columns of the ${name} sheet`, S.bold)]));
    for (const c of columns) {
      at += 1;
      rows.push(row(at, [cell(`A${at}`, `${c.header}: ${c.about}`, S.wrap)]));
    }
  }
  return sheetXml(rows, `<col min="1" max="1" width="140" customWidth="1"/>`, "", {});
}

export const SHEETS = [
  EXTERNAL_SHEET,
  PUBLISHER_SHEET,
  POST_SHEET,
  BOUNDARY_SHEET,
  "Summary",
  "Read me",
];
const filterName = (i, sheet, cols) =>
  `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${xml(`'${sheet}'!$A$1:$${letter(cols.length - 1)}$${LAST[sheet]}`)}</definedName>`;
const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${SHEETS.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView activeTab="0"/></bookViews><sheets>${SHEETS.map((n, i) => `<sheet name="${xml(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames>${SHEET_COLUMNS()
  .map(([s, c], i) => filterName(i, s, c))
  .join("")}</definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${SHEETS.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${SHEETS.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;

/**
 * The workbook as bytes. `external`, `publishers`, `posts` and `boundaries` (tests): rows keyed by
 * column keys (dates as Excel day numbers). `cached` (default true) writes an empty cached result in
 * every formula cell; tests pass false so LibreOffice calculates every cell. The published template
 * is blank.
 */
export function buildBoundaryWorkbook({
  external = [],
  publishers = [],
  posts = [],
  boundaries = [],
  cached = true,
} = {}) {
  for (const [rows, max, what] of [
    [external, EXTERNAL_ROWS, "external systems"],
    [publishers, PUBLISHER_ROWS, "publishers"],
    [posts, POST_ROWS, "posts"],
    [boundaries, BOUNDARY_ROWS, "boundaries"],
  ])
    if (rows.length > max) throw new Error(`at most ${max} ${what}`);
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["xl/workbook.xml", WORKBOOK],
    ["xl/_rels/workbook.xml.rels", WORKBOOK_RELS],
    ["xl/styles.xml", STYLES],
    [
      "xl/worksheets/sheet1.xml",
      recordSheet(EXTERNAL_COLUMNS, EXTERNAL_ROWS, external, externalFormula, cached),
    ],
    [
      "xl/worksheets/sheet2.xml",
      recordSheet(PUBLISHER_COLUMNS, PUBLISHER_ROWS, publishers, publisherFormula, cached),
    ],
    ["xl/worksheets/sheet3.xml", recordSheet(POST_COLUMNS, POST_ROWS, posts, postFormula, cached)],
    [
      "xl/worksheets/sheet4.xml",
      recordSheet(BOUNDARY_COLUMNS, BOUNDARY_ROWS, boundaries, boundaryFormula, cached),
    ],
    ["xl/worksheets/sheet5.xml", summarySheet()],
    ["xl/worksheets/sheet6.xml", readMeSheet()],
  ]);
}

// ---- the page ----

/** "AC.L1-b.1.iii" -> "/ac-l1-b-1-iii" */
const reqPath = (id) => `/${id.toLowerCase().replaceAll(".", "-")}`;
/** The Level 2 pages these four match. */
export const LEVEL2_PAGES = [
  ["3.1.20", "/ac-l2-3-1-20"],
  ["3.1.22", "/ac-l2-3-1-22"],
  ["3.13.1", "/sc-l2-3-13-1"],
  ["3.13.5", "/sc-l2-3-13-5"],
];

/**
 * @param {{ cite: (id: string, text?: string) => string, statusBox: () => string,
 *   sourcesList: (ids: string[]) => string, cta: string }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function boundaryPage({ cite, statusBox, sourcesList, cta }) {
  const reqs = requirements();
  const obj = objectives();
  const faq = [
    {
      q: "What counts as an external system for CMMC Level 1?",
      a: `Any system your shop uses or connects to that you do not own and control: Microsoft 365 or Google Workspace, a prime's supplier portal, the IT provider's remote support tool, and personal phones or home computers that open company email. ${reqs[0].id} (FAR 52.204-21(b)(1)(iii)) asks you to verify and control or limit those connections and that use. A list with how each is checked and the rule that limits it is the usual evidence.`,
    },
    {
      q: "Can employees read company email on personal phones?",
      a: "FAR 52.204-21 does not ban it; it asks that the use is controlled and limited. Our reading: write the rule (the company email app only, a screen lock, the phone wiped from the account when someone leaves), list the phones on the External systems sheet, and keep contract files out of personal email and personal cloud storage.",
    },
    {
      q: "Do I need a firewall for CMMC Level 1?",
      a: `${reqs[2].id} ((b)(1)(x)) asks you to monitor, control and protect communications at the external boundary and key internal boundaries. It names no product. In most small shops the business router or firewall between the office and the internet does that job, with inbound traffic blocked unless needed, its admin password changed, its firmware current and its logs looked at. Write down how, on the Boundaries sheet.`,
    },
    {
      q: "Does guest Wi-Fi count as a public subnetwork?",
      a: `Our reading: yes. ${reqs[3].id} ((b)(1)(xi)) asks that publicly accessible system components sit on subnetworks physically or logically separated from internal networks. Visitors on your Wi-Fi are the public reaching your network, so a guest network kept apart from the office and shop-floor PCs (the router's guest network or a VLAN) is the usual answer. A web server or camera system reachable from the internet belongs on its own subnetwork too. If your website is hosted elsewhere, it is an external system, not a subnetwork of yours.`,
    },
    {
      q: "What does 'control information posted on publicly accessible systems' mean for a machine shop?",
      a: `${reqs[1].id} ((b)(1)(iv)) is about your website, social media and anything else the public can read. Name who may post, check each item for contract information before it goes up (a customer's part visible in a photo, a drawing on the screen behind the machine, a program name in a job ad), and take down anything found later. The Post reviews sheet is that check.`,
    },
    {
      q: "How often should I review these lists?",
      a: `FAR 52.204-21 and SP 800-171 set no interval. The sheet asks after ${REVIEW_MONTHS} months (our default, not a rule), and at once when a service, a device or a rule changes. Choose your own interval in your policy and keep to it.`,
    },
    {
      q: "Does it work in Google Sheets and LibreOffice?",
      a: "It is a plain .xlsx with ordinary formulas (IF, TODAY, EDATE, COUNTIF, COUNTIFS) and drop-down lists, so it opens in Excel, Google Sheets, LibreOffice and Numbers. Our tests recalculate it in LibreOffice.",
    },
  ];
  return {
    path: BOUNDARY_PATH,
    kind: "faq",
    title: `Free CMMC external systems and boundary template (.xlsx) · ${SHORT_NAME}`,
    description:
      "Free CMMC Level 1 template in Excel for AC.L1-b.1.iii/iv and SC.L1-b.1.x/xi: outside systems, public posting reviews and network boundaries, checked per row.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>Free CMMC external systems and network boundary template</h1>
<p class="lead">A list of the outside systems your shop connects to, who may post to your public sites and the review each
post gets, and the boundaries of your network, in Excel: the record four CMMC Level 1 requirements ask for. They are
${reqs.map((r) => `<a href="${reqPath(r.id)}">${r.id}</a>`).join(", ")}
(${cite("far-52-204-21", "FAR 52.204-21(b)(1)(iii), (iv), (x) and (xi)")}), the same as NIST SP 800-171
${LEVEL2_PAGES.map(([n, p]) => `<a href="${p}">${n}</a>`).join(", ")} at Level 2. No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${BOUNDARY_FILE}" download>Download the external systems and boundary template (.xlsx)</a>
<span class="muted">Excel, Google Sheets, LibreOffice or Numbers.</span></p>
${statusBox()}
<h2>The four requirements</h2>
<table>
<thead><tr><th>Requirement</th><th>FAR 52.204-21</th><th>Says</th></tr></thead>
<tbody>
${reqs.map((r) => `<tr><td><a href="${reqPath(r.id)}">${r.id}</a></td><td>${r.farRef}</td><td>${xml(r.text)}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>What is in it</h2>
<ul>
  <li><strong>External systems:</strong> ${EXTERNAL_ROWS} rows for every cloud service, customer or prime portal, remote
  access tool, IT provider connection, personal device and personal account used for contract work: what it is for, whether
  contract information is on it, how it was verified, the rule that limits it, who approved it, and when it ended. A
  <em>Check</em> column names the first gap or says In order.</li>
  <li><strong>Publishers:</strong> who may post to the website and social media, who authorized them, and whether they have
  been told what may not be posted.</li>
  <li><strong>Post reviews:</strong> ${POST_ROWS} rows, one per item checked before it goes up. Its <em>Check</em> flags a
  post by someone not authorized, a review dated after the post, and contract information found but posted anyway.</li>
  <li><strong>Boundaries:</strong> the internet edge, the key internal boundaries and each public-facing subnetwork, with the
  device that enforces it and how traffic is monitored, controlled and protected there. A public subnetwork not separated from
  your internal networks is flagged.</li>
  <li><strong>Summary:</strong> what is open on each sheet, and the first thing an assessor would ask about.</li>
  <li><strong>Read me:</strong> each assessment objective and where the file shows it, then every column.</li>
</ul>
<h2>What a self-assessment checks</h2>
<p>The ${obj.length} assessment objectives for these requirements in ${cite("nist-800-171a", "NIST SP 800-171A")} (read
for FCI at Level 1), and where this file answers each:</p>
<table>
<thead><tr><th>Objective</th><th>Says</th><th>Where it shows</th></tr></thead>
<tbody>
${obj.map((o, i) => `<tr><td>${o.id}</td><td>${xml(o.text.charAt(0).toUpperCase() + o.text.slice(1))}</td><td>${xml(WHERE[i])}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>What a small shop usually misses</h2>
<p>Our reading, not a rule:</p>
<ul>
  <li><strong>The prime's portal.</strong> Drawings downloaded from a customer's supplier portal are use of an external
  system; it belongs on the list with the accounts that may sign in to it.</li>
  <li><strong>The IT provider's remote tool.</strong> The agent installed on every PC is a connection from outside. Say when
  it may be used and who approves a session.</li>
  <li><strong>Photos on social media.</strong> A finished part, or a drawing on the screen behind the machine, can be
  contract information. A review before posting is the control.</li>
  <li><strong>The guest Wi-Fi password on the wall.</strong> If guests join the same network as the office PCs, the public is
  on your internal network. Turn on the router's guest network or a VLAN.</li>
  <li><strong>Machines on the office network.</strong> Many shops keep CNC controls on their own network, apart from email and
  web browsing. If you do, it is a key internal boundary: list it.</li>
</ul>
<h2>Moving it into the workspace</h2>
<p>${SHORT_NAME} tracks the 15 Level 1 requirements free, with the evidence attached to each: attach this workbook to the four
requirements above and it is hashed with SHA-256 as it arrives (the <a href="/cmmc-artifact-hashing">artifact hash list</a>),
beside the SSP and the pass or fail result. The accounts and devices that may connect belong on the free
<a href="/cmmc-user-access-list-template">user access list</a>.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not legal advice or a certification. FAR 52.204-21, 32 CFR part 170 and your contract
govern. Not affiliated with DoD or NIST.</p>
${sourcesList(["far-52-204-21", "nist-800-171a", "nist-800-171r2"])}
${cta}`,
  };
}
