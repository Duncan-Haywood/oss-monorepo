// Free CMMC Level 2 System Security Plan template (.docx), built with the site (nothing committed).
// The SSP is requirement 3.12.4: without one there is no SPRS score and it may never sit on a POA&M.
// This Word document lays one out in the order apps/cmmc writes its own SSP
// (src/worker/services/ssp/render.ts: baseline, 1 system description, 2 boundary with the asset
// inventory and the external service providers, 3 environment, 4 connections, 5 self-assessment
// summary, 6 requirement implementation, 7 POA&M, 8 security policies), with every one of the 110
// NIST SP 800-171 Rev. 2 requirements and all 320 SP 800-171A objectives word for word from
// apps/cmmc's official-text.json, each requirement's points (sprs.mjs) and its POA&M verdict
// (poam-rules.mjs). A shop fills in the bracketed grey text; the workspace writes the same plan
// from its own answers.
//
// The .docx is plain WordprocessingML with built-in heading styles (so Word's navigation pane and
// a table of contents work), written with assessment-sheet.mjs's zip. test/ssp-template.test.mjs
// unzips it, checks every requirement, objective, point value and verdict, and converts it with
// LibreOffice (skipped without `soffice`) to prove it opens.

import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { xml, zip } from "./assessment-sheet.mjs";
import { CATEGORY_LABELS } from "./asset-inventory.mjs";
import { POAM_PATH, poamCounts, poamVerdict } from "./poam-rules.mjs";
import { SHORT_NAME } from "./site.mjs";
import {
  CONDITIONAL_MIN_SCORE,
  FAMILIES,
  MAX_SCORE,
  PARTIAL,
  REQUIREMENTS,
  SSP_ID,
} from "./sprs.mjs";

export const SSP_PATH = "/cmmc-ssp-template";
export const SSP_FILE = "cmmc-level-2-ssp-template.docx";
/** Blank rows in the POA&M and revision tables. */
export const POAM_ROWS = 5;

/** The SP 800-171A objectives of every requirement, by NIST id. */
export const OBJECTIVES = new Map(official.level2.map((r) => [r.nistId, r.objectives]));
const SSP_REQ = official.level2.find((r) => r.nistId === SSP_ID);
if (SSP_REQ?.objectives.length !== 8) throw new Error("3.12.4 must have 8 objectives");

/** "3.1.1[a]": SP 800-171A's own notation for an objective. */
export const objectiveRef = (nistId, i) => `${nistId}[${String.fromCharCode(97 + i)}]`;

/**
 * Where in this template each 3.12.4 objective is answered (our mapping, said so on the page).
 * Index = objective order in official-text.json.
 */
export const SSP_OBJECTIVE_MAP = [
  "The whole document, once filled in and approved",
  "Section 2, System boundary (with the asset inventory and the external service providers)",
  "Section 3, Environment of operation",
  "Section 6: each requirement marked Not applicable, with the reason and who approved it",
  "Section 6, How it is implemented, under each requirement",
  "Section 4, Connections to other systems",
  "Plan identification: SSP review frequency",
  "Revision history: one row per review or change",
];

/** The text a status line offers, per requirement. */
export function statusChoices(nistId) {
  const base = ["Met", "Not met", "Not applicable"];
  return PARTIAL[nistId] ? [...base, `Partially met: ${PARTIAL[nistId]} (3 points)`] : base;
}

/** "5", "1", or the SSP's own line. */
export function pointsText(r) {
  if (r.nistId === SSP_ID) return "None, but without this plan there is no score at all";
  return PARTIAL[r.nistId] ? `${r.weight} (3 on partial credit)` : String(r.weight);
}

/** The POA&M row text: allowed or not, and why. */
export function poamText(r) {
  const v = poamVerdict(r);
  const head = {
    yes: "Allowed",
    partial: "Only on partial credit",
    no: "Not allowed",
    never: "Never",
  }[v.status];
  return `${head}: ${v.why.charAt(0).toLowerCase()}${v.why.slice(1)}`;
}

// ---- WordprocessingML ----

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const BOX = "☐";

/** A run. `ph` marks text the shop replaces (grey italic, the "Placeholder" character style). */
function run(seg) {
  const s = typeof seg === "string" ? { t: seg } : seg;
  const props = [
    s.ph ? `<w:rStyle w:val="Placeholder"/>` : "",
    s.b ? "<w:b/>" : "",
    s.i ? "<w:i/>" : "",
  ].join("");
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ""}<w:t xml:space="preserve">${xml(s.t)}</w:t></w:r>`;
}

/** A paragraph of segments, with an optional paragraph style. */
function p(segs, style = null, { keepNext = false } = {}) {
  const list = Array.isArray(segs) ? segs : [segs];
  const pPr =
    style || keepNext
      ? `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ""}${keepNext ? "<w:keepNext/>" : ""}</w:pPr>`
      : "";
  return `<w:p>${pPr}${list.map(run).join("")}</w:p>`;
}

const ph = (t) => ({ t: `[${t}]`, ph: true });
const h = (level, t) => p(t, `Heading${level}`);

/** A bordered table; `widths` in twentieths of a point, the first row a header when `head`. */
function table(rows, widths, { head = true } = {}) {
  const grid = widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("");
  const body = rows
    .map((cells, ri) => {
      const trPr =
        ri === 0 && head
          ? "<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>"
          : "<w:trPr><w:cantSplit/></w:trPr>";
      const tcs = cells
        .map((c, ci) => {
          const segs = Array.isArray(c) ? c : [c];
          const bold =
            ri === 0 && head
              ? segs.map((s) => (typeof s === "string" ? { t: s, b: true } : { ...s, b: true }))
              : segs;
          const shade =
            ri === 0 && head ? `<w:shd w:val="clear" w:color="auto" w:fill="E7ECF2"/>` : "";
          return `<w:tc><w:tcPr><w:tcW w:w="${widths[ci]}" w:type="dxa"/>${shade}</w:tcPr>${p(bold, "TableText")}</w:tc>`;
        })
        .join("");
      return `<w:tr>${trPr}${tcs}</w:tr>`;
    })
    .join("");
  return `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="${widths.reduce((a, b) => a + b, 0)}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${body}</w:tbl>${p("")}`;
}

/** Two-column field table (label, value). */
const fields = (rows) => table(rows, [2800, 6560], { head: false });

const famName = (code) => FAMILIES.find(([, c]) => c === code)?.[2] ?? code;

/** The document body, in order. Pure: the tests read the same paragraphs. */
export function documentBody() {
  const c = poamCounts();
  const out = [];
  out.push(p("System Security Plan", "Title"));
  out.push(
    p([ph("Organization legal name"), " — ", ph("Name of the system or enclave")], "Subtitle"),
  );
  out.push(p("CMMC Level 2 · NIST SP 800-171 Rev. 2 · requirement 3.12.4", "Subtitle"));
  out.push(
    p(
      [
        { t: "How to use this template. ", b: true },
        "Replace every grey bracketed text with your own and delete what does not apply. Describe what you actually do today; a requirement you do not yet meet is marked Not met and goes in section 7. Delete this paragraph and the notes in italics before you send the plan to a prime or an assessor.",
      ],
      "Note",
    ),
  );
  out.push(
    p(
      `General information, not legal advice. Your senior official decides what is met and affirms it in SPRS. Requirement and objective text: NIST SP 800-171 Rev. 2 and SP 800-171A (public domain). Not affiliated with or endorsed by the DoD or the Cyber AB, and not a NIST publication. Template from ${SHORT_NAME}.`,
      "Note",
    ),
  );

  out.push(h(1, "Plan identification"));
  out.push(
    fields([
      ["Organization", ph("Legal name")],
      ["CAGE code", ph("CAGE code")],
      ["System name", ph("The system or enclave that processes, stores or transmits CUI")],
      ["CMMC level prepared for", "Level 2"],
      ["Plan version and date", ph("1.0, YYYY-MM-DD")],
      ["SSP review frequency", ph("e.g. every 12 months and after any change to the boundary")],
      ["System owner", ph("Name, title, email")],
      ["Prepared by", ph("Name, title")],
      ["Affirming official", ph("Senior official who affirms in SPRS")],
      ["Approved by and date", ph("Name, title, YYYY-MM-DD")],
    ]),
  );

  out.push(h(1, "Requirement baseline"));
  out.push(
    p(
      `This plan covers the ${REQUIREMENTS.length} security requirements of NIST SP 800-171 Rev. 2, assessed against the ${[...OBJECTIVES.values()].reduce((s, o) => s + o.length, 0)} assessment objectives of NIST SP 800-171A and scored by the DoD Assessment Methodology v1.2.1 and 32 CFR 170.24 (start at ${MAX_SCORE}, subtract 5, 3 or 1 per requirement not met).`,
    ),
  );

  out.push(h(1, "1. System description"));
  out.push(
    p(
      ph(
        "What the system is for: the work the company does, the CUI it receives (drawings, specifications, export-controlled data), where that CUI comes from and who uses it",
      ),
    ),
  );

  out.push(h(1, "2. System boundary"));
  out.push(
    p(
      ph(
        "What is inside the assessment scope and what is not: the offices, rooms, networks, computers, machines and cloud services that touch CUI, and how they are separated from everything else",
      ),
    ),
  );
  out.push(h(2, "Asset inventory (32 CFR 170.19(c))"));
  out.push(
    p(
      {
        t: "Summarize here and keep the full list in the asset inventory, attached or referenced. Name the network diagram of the assessment scope.",
        i: true,
      },
      "Note",
    ),
  );
  out.push(
    table(
      [
        ["Asset category", "What is in it", "Where it is listed"],
        ...CATEGORY_LABELS.map((l) => [
          l,
          ph("e.g. 4 office PCs, file server"),
          ph("Inventory sheet or document"),
        ]),
      ],
      [2800, 3780, 2780],
    ),
  );
  out.push(fields([["Network diagram", ph("Title, version and date of the diagram")]]));
  out.push(h(2, "External service providers (32 CFR 170.19(c)(2))"));
  out.push(
    table(
      [
        [
          "Provider",
          "Services",
          "Data it handles",
          "Cloud provider?",
          "FedRAMP basis",
          "CRM on file",
        ],
        ...Array.from({ length: 3 }, () => [
          ph("Name"),
          ph("Email, file share, MSP"),
          ph("CUI / Security Protection Data / neither"),
          ph("Yes / No"),
          ph("Moderate authorization or equivalent"),
          ph("Document and date"),
        ]),
      ],
      [1500, 1600, 1760, 1300, 1700, 1500],
    ),
  );

  out.push(h(1, "3. Environment of operation"));
  out.push(
    p(
      ph(
        "Where and how the system runs: buildings and rooms, who has physical access, operating systems and key software, remote work, the shop floor machines that hold CUI",
      ),
    ),
  );

  out.push(h(1, "4. Connections to other systems"));
  out.push(
    p(
      ph(
        "Every connection that crosses the boundary: internet, customer portals, the prime's file exchange, vendors with remote access, and how each is protected",
      ),
    ),
  );

  out.push(h(1, "5. Self-assessment summary"));
  out.push(
    fields([
      ["Assessment date", ph("YYYY-MM-DD")],
      ["SPRS score", [ph("score"), ` of ${MAX_SCORE} (no score without this plan, ${SSP_ID})`]],
      ["Requirements", [ph("n"), " met · ", ph("n"), " not met · ", ph("n"), " not applicable"]],
      [
        "Status this supports",
        [
          `${BOX} Final (all met) · ${BOX} Conditional (open items on the POA&M, score ${CONDITIONAL_MIN_SCORE} or more) · ${BOX} Neither yet`,
        ],
      ],
      ["Posted in SPRS on", ph("YYYY-MM-DD")],
    ]),
  );

  out.push(h(1, "6. Requirement implementation"));
  out.push(
    p(
      {
        t: "For each requirement: tick its status, name who is responsible and the evidence an assessor can look at, then describe how it is done so that each assessment objective below is answered. A requirement is met only when every objective is.",
        i: true,
      },
      "Note",
    ),
  );
  let family = null;
  for (const r of REQUIREMENTS) {
    if (r.family !== family) {
      family = r.family;
      out.push(h(2, `${famName(r.family)} (${r.family})`));
    }
    out.push(p(`${r.code}`, "Heading3"));
    out.push(p({ t: r.text, i: true }, "Requirement"));
    out.push(
      fields([
        [
          "Status",
          statusChoices(r.nistId)
            .map((s) => `${BOX} ${s}`)
            .join("   "),
        ],
        ["Points if not met", pointsText(r)],
        ["On a POA&M", poamText(r)],
        ["Responsible", ph("Name or role")],
        ["Evidence", ph("Documents, records, screenshots, settings")],
        [
          "External service provider",
          ph("Provider that carries or shares this, from its CRM, or None"),
        ],
      ]),
    );
    out.push(p({ t: "How it is implemented", b: true }, null, { keepNext: true }));
    out.push(
      p(
        ph(
          "How the company meets this today: the setting, the procedure, the tool, who does it and how often",
        ),
      ),
    );
    out.push(
      p({ t: "Assessment objectives (NIST SP 800-171A): determine if", b: true }, null, {
        keepNext: true,
      }),
    );
    OBJECTIVES.get(r.nistId).forEach((o, i) => {
      out.push(p(`${objectiveRef(r.nistId, i)} ${o}`, "Objective"));
    });
  }

  out.push(h(1, "7. Plan of action and milestones (open items)"));
  out.push(
    p(
      {
        t: `Only 1-point requirements may be open for a Conditional status (${c.yes} of ${c.total}, plus 3.13.11 on partial credit), never 3.1.20, 3.1.22, 3.10.3, 3.10.4, 3.10.5 or this plan (3.12.4), and the score with them open must stay at ${CONDITIONAL_MIN_SCORE} or more (32 CFR 170.21). Keep the full POA&M separately; list the open items here.`,
        i: true,
      },
      "Note",
    ),
  );
  out.push(
    table(
      [
        ["Requirement", "Weakness", "Scheduled completion"],
        ...Array.from({ length: POAM_ROWS }, () => [
          ph("3.x.y"),
          ph("What exactly is missing"),
          ph("YYYY-MM-DD"),
        ]),
      ],
      [1800, 5360, 2200],
    ),
  );

  out.push(h(1, "8. Security policies"));
  out.push(
    table(
      [
        ["Family", "Policy and version in force", "Approved", "Next review"],
        ...FAMILIES.map(([, code, name]) => [
          `${name} (${code})`,
          ph("Title, version"),
          ph("YYYY-MM-DD"),
          ph("YYYY-MM-DD"),
        ]),
      ],
      [3200, 3160, 1500, 1500],
    ),
  );

  out.push(h(1, "Revision history"));
  out.push(
    table(
      [
        ["Version", "Date", "What changed", "Approved by"],
        ...Array.from({ length: 3 }, () => [
          ph("1.0"),
          ph("YYYY-MM-DD"),
          ph("First issue / annual review / boundary change"),
          ph("Name"),
        ]),
      ],
      [1200, 1600, 4560, 2000],
    ),
  );

  out.push(h(1, "Where this plan answers 3.12.4"));
  out.push(p({ t: SSP_REQ.text, i: true }, "Requirement"));
  out.push(
    table(
      [
        ["Objective (SP 800-171A)", "Answered in"],
        ...SSP_REQ.objectives.map((o, i) => [
          `${objectiveRef(SSP_ID, i)} ${o}`,
          SSP_OBJECTIVE_MAP[i],
        ]),
      ],
      [5160, 4200],
    ),
  );
  return out;
}

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="100" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="120"/></w:pPr><w:rPr><w:b/><w:color w:val="1F3A5F"/><w:sz w:val="48"/><w:szCs w:val="48"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:rPr><w:color w:val="44546A"/><w:sz w:val="26"/><w:szCs w:val="26"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="360" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="1F3A5F"/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="280" w:after="100"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:color w:val="1F3A5F"/><w:sz w:val="27"/><w:szCs w:val="27"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="60"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:sz w:val="23"/><w:szCs w:val="23"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Note"><w:name w:val="Note"/><w:basedOn w:val="Normal"/><w:pPr><w:pBdr><w:left w:val="single" w:sz="12" w:space="6" w:color="9AA9BC"/></w:pBdr><w:ind w:left="160"/></w:pPr><w:rPr><w:color w:val="44546A"/><w:sz w:val="19"/><w:szCs w:val="19"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Requirement"><w:name w:val="Requirement"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Objective"><w:name w:val="Objective"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="40"/><w:ind w:left="360"/></w:pPr><w:rPr><w:sz w:val="19"/><w:szCs w:val="19"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="TableText"><w:name w:val="Table Text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0"/></w:pPr><w:rPr><w:sz w:val="19"/><w:szCs w:val="19"/></w:rPr></w:style>
<w:style w:type="character" w:styleId="Placeholder"><w:name w:val="Placeholder"/><w:rPr><w:i/><w:color w:val="7F7F7F"/></w:rPr></w:style>
<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="9AA9BC"/><w:left w:val="single" w:sz="4" w:space="0" w:color="9AA9BC"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="9AA9BC"/><w:right w:val="single" w:sz="4" w:space="0" w:color="9AA9BC"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="9AA9BC"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="9AA9BC"/></w:tblBorders><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="80" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
</w:styles>`;

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
const DOC_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
const CORE = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>System Security Plan (CMMC Level 2 template)</dc:title></cp:coreProperties>`;

/** word/document.xml: US Letter, 1-inch margins (text width 9360 twips, the tables' total). */
export function documentXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="${W}"><w:body>${documentBody().join("")}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`;
}

/** The .docx as bytes. */
export function buildSspDocx() {
  return zip([
    ["[Content_Types].xml", CONTENT_TYPES],
    ["_rels/.rels", ROOT_RELS],
    ["docProps/core.xml", CORE],
    ["word/_rels/document.xml.rels", DOC_RELS],
    ["word/styles.xml", STYLES_XML],
    ["word/document.xml", documentXml()],
  ]);
}

// ---- the page ----

/**
 * @param {{ cite: (id: string, text?: string) => string, statusBox: () => string,
 *   sourcesList: (ids: string[]) => string, cta: string, paidOn: boolean }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function sspTemplatePage({ cite, statusBox, sourcesList, cta, paidOn }) {
  const nObj = [...OBJECTIVES.values()].reduce((s, o) => s + o.length, 0);
  const faq = [
    {
      q: "Is there a free CMMC SSP template?",
      a: `Yes: this Word document is free and needs no sign-up. It has the sections a System Security Plan needs (boundary, environment of operation, connections, how each requirement is implemented) and all ${REQUIREMENTS.length} NIST SP 800-171 Rev. 2 requirements with their ${nObj} SP 800-171A assessment objectives, the points each costs if not met and whether it may sit on a POA&amp;M.`,
    },
    {
      q: "What must a System Security Plan include for NIST SP 800-171?",
      a: `Requirement ${SSP_ID} reads: "${xml(SSP_REQ.text)}" Its eight SP 800-171A objectives add two things the requirement's wording leaves implicit: the requirements marked not applicable must be identified, and the plan must say how often it is updated, and then be updated that often.`,
    },
    {
      q: "Can the SSP go on a POA&M?",
      a: `No. ${SSP_ID} is one of the six requirements 32 CFR 170.21 never allows on a POA&amp;M, and without it the DoD Assessment Methodology gives no score at all. It is the first thing to finish.`,
    },
    {
      q: "Do I need an SSP for CMMC Level 1?",
      a: "Level 1 (FAR 52.204-21's 15 requirements) does not include 3.12.4, so no SSP is required, though writing down how each requirement is met helps when the senior official affirms. This template is for Level 2.",
    },
    {
      q: "Does it open in Google Docs and LibreOffice?",
      a: "Yes. It is a plain .docx with Word's built-in heading styles and no macros, so it opens in Word, Google Docs, LibreOffice and Pages, and Word's navigation pane lists every family and requirement. Our tests open it in LibreOffice on every build.",
    },
  ];
  return {
    path: SSP_PATH,
    kind: "faq",
    title: `Free CMMC SSP template (Word): all 110 requirements and 320 objectives · ${SHORT_NAME}`,
    description: `Free CMMC Level 2 System Security Plan template in Word: boundary, environment, connections and all 110 NIST SP 800-171 requirements with their 320 objectives.`,
    changefreq: "monthly",
    priority: 0.9,
    faq,
    body: `<h1>Free CMMC SSP template</h1>
<p class="lead">A System Security Plan for a CMMC Level 2 self-assessment, laid out as a Word document: every one of the
${REQUIREMENTS.length} NIST SP 800-171 Rev. 2 requirements word for word, with its SP 800-171A assessment
objectives (${nObj} in all), the points it costs if not met and whether it may sit on a POA&amp;M. You fill in the grey bracketed
text. No sign-up, no macros.</p>
<p class="cta"><a class="button" href="/${SSP_FILE}" download>Download the SSP template (.docx)</a>
<span class="muted">Word, Google Docs, LibreOffice or Pages.</span></p>
${statusBox()}
<h2>Why the SSP comes first</h2>
<p>Requirement ${SSP_ID} is the plan itself. It has no point value, but the ${cite("dod-methodology", "DoD Assessment Methodology")}
gives no score without it, and ${cite("cfr-170-21", "32 CFR 170.21")} never lets it sit on a POA&amp;M. Every other gap can be scored
and planned; a missing SSP stops the assessment.</p>
<h2>What is in it</h2>
<ul>
  <li><strong>Plan identification:</strong> the organization, CAGE code, system, version, review frequency, owner, affirming official and approval.</li>
  <li><strong>Sections 1 to 4:</strong> system description, the boundary (with an asset summary by the five 32 CFR 170.19 categories, the
  network diagram and a table of external service providers with their FedRAMP basis and customer responsibility matrix), the
  environment of operation and the connections to other systems.</li>
  <li><strong>Section 5:</strong> the self-assessment summary: date, SPRS score, counts and the status it supports.</li>
  <li><strong>Section 6:</strong> all ${REQUIREMENTS.length} requirements, family by family, each with a status line (Met, Not met, Not
  applicable, and partial credit for the two that allow it), points if not met, the POA&amp;M rule, responsible, evidence, external
  provider, a space for how it is implemented and its assessment objectives numbered as SP 800-171A numbers them (3.1.1[a]).</li>
  <li><strong>Sections 7 and 8:</strong> the open POA&amp;M items and the security policy in force for each of the 14 families, then a
  revision history.</li>
</ul>
<h2>Where it answers each 3.12.4 objective</h2>
<p>An assessor checks ${SSP_ID} against its eight objectives in ${cite("nist-800-171a", "NIST SP 800-171A")}. This is where the template answers
each (our mapping; the last page of the document has the same table):</p>
<table>
<thead><tr><th>Objective</th><th>Answered in</th></tr></thead>
<tbody>
${SSP_REQ.objectives.map((o, i) => `<tr><td>${objectiveRef(SSP_ID, i)} ${xml(o)}</td><td>${xml(SSP_OBJECTIVE_MAP[i])}</td></tr>`).join("\n")}
</tbody>
</table>
<h2>Writing an implementation statement an assessor can follow</h2>
<p>Say what is done, by whom, with what and how often, and answer each objective. "We use strong passwords" answers nothing;
"Every account on the CUI file server and the three CAD PCs signs in with a Microsoft 365 account and an authenticator app; the
office manager reviews the account list each quarter" gives an assessor something to check against 3.5.3's objectives. (That example is ours, not from a
rule.) A requirement you do not meet yet is marked Not met, costs its points and goes in section 7, which is honest and scores the
same as leaving it blank.</p>
<h2>The other templates it works with</h2>
<p>Keep the long lists outside the plan and reference them: the free <a href="/cmmc-asset-inventory-template">asset inventory template</a>,
the <a href="/cmmc-poam-template">POA&amp;M template</a> (which checks the 170.21 rules as you type), the
<a href="/cmmc-self-assessment-spreadsheet">self-assessment spreadsheet</a> for the score, and the
<a href="/cmmc-incident-response-plan-template">incident response plan</a>. Which requirements may stay open is on
<a href="${POAM_PATH}">which CMMC requirements can go on a POA&amp;M</a>.</p>
<h2>Or let the workspace write it</h2>
<p>${SHORT_NAME} writes the same plan, in the same order, from what you record: each requirement's status, owner and evidence, the
asset inventory, the external service providers and their responsibility matrices, the POA&amp;M and the policies. Only implementation
statements a person has accepted are printed; the score, counts and open items are filled in for you and stay current as you work.
It downloads as a Word document (.docx) you can send to a prime or an assessor, or as Markdown.
The SSP on Level 2 needs the Level 2 plan${paidOn ? "" : " (not on sale yet)"}.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<p class="muted">General information, not legal advice. Your senior official decides what is met and affirms it in SPRS; the
template submits nothing. Not affiliated with or endorsed by the DoD or the Cyber AB, and not a NIST publication.</p>
${sourcesList(["nist-800-171r2", "nist-800-171a", "dod-methodology", "cfr-170-21", "cfr-170-19"])}
${cta}`,
  };
}
