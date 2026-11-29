// "CMMC Level 2 self-assessment vs C3PAO certification": 32 CFR 170.16 and 170.17 side by side,
// row by row (who assesses, the method, where results go, what they must include, the POA&M and its
// closeout, re-evaluation, evidence and hashing, how long a status lasts, affirmation), plus which
// one a contract asks for (DFARS 252.204-7021(d)(1), 32 CFR 170.3(d) and (e)) and how a C3PAO
// status covers a Self requirement.
//
// Every quotation is in QUOTES, and test/self-vs-c3pao.test.mjs finds it word for word in the saved
// regulation texts under fixtures/ (170.16 and 170.17 in cfr170/, 170.21 in fips/, 170.3 in cmmc/,
// 252.204-7021 in dfars/; each pinned by its own page's test and again here). The plain readings and
// the preparation checklist are ours, and the page says so. Nothing on the page names a C3PAO, a
// price or a duration the saved texts do not give.

import { HASH_PATH } from "./artifact-hashes.mjs";
import { TIMELINE_PATH } from "./cmmc-timeline.mjs";
import { GUIDES, SHORT_NAME } from "./site.mjs";

export const SELF_VS_C3PAO_PATH = "/cmmc-self-assessment-vs-c3pao";
export const SELF_VS_C3PAO_READ = "2026-11-29";

const S16 = "cfr170/cfr-32-170.16.txt";
const S17 = "cfr170/cfr-32-170.17.txt";
const S21 = "fips/cfr-32-170.21.txt";
const S3 = "cmmc/cfr-32-170.3.txt";
const D21 = "dfars/dfars-252.204-7021.txt";

export const QUOTES = {
  selfWho: {
    file: S16,
    text: "The OSA must conduct a self-assessment in accordance with the procedures set forth in paragraph (c)(1) of this section and submit assessment results in Supplier Performance Risk System (SPRS).",
  },
  c3Who: {
    file: S17,
    text: "The OSC must obtain a Level 2 certification assessment from an authorized or accredited C3PAO following the procedures outlined in paragraph (c) of this section.",
  },
  selfMethod: {
    file: S16,
    text: "The OSA must conduct a Level 2 self-assessment in accordance with NIST SP 800-171A Jun2018 (incorporated by reference, see § 170.2) and the CMMC Level 2 scoping requirements set forth in §§ 170.19(a) and (c) for the information systems within the CMMC Assessment Scope.",
  },
  c3Method: {
    file: S17,
    text: "An authorized or accredited C3PAO must perform a Level 2 certification assessment in accordance with NIST SP 800-171A Jun2018 (incorporated by reference, see § 170.2) and the CMMC Level 2 scoping requirements set forth in § 170.19(a) and (c) for the information systems within the CMMC Assessment Scope.",
  },
  selfScore: {
    file: S16,
    text: "The Level 2 self-assessment must be scored in accordance with the CMMC Scoring Methodology described in § 170.24 and the OSA must upload the results into SPRS.",
  },
  c3Score: {
    file: S17,
    text: "The Level 2 certification assessment must be scored in accordance with the CMMC Scoring Methodology described in § 170.24 and the C3PAO must upload the results into the CMMC instantiation of eMASS.",
  },
  c3Emass: {
    file: S17,
    text: "The C3PAO must submit the Level 2 certification assessment results into the CMMC instantiation of eMASS, which then provides automated transmission to SPRS.",
  },
  c3Report: {
    file: S17,
    text: "Final results are communicated to the OSC through a CMMC Assessment Findings Report.",
  },
  selfInputScore: {
    file: S16,
    text: "(E) Overall Level 2 self-assessment score ( e.g., 105 out of 110).",
  },
  c3InputSsp: { file: S17, text: "(F) The name, date, and version of the SSP." },
  c3InputObjectives: {
    file: S17,
    text: "(H) Assessment result for each requirement objective.",
  },
  poamBoth: {
    file: S21,
    text: "An OSA is only permitted to achieve the CMMC Status of Conditional Level 2 (Self) or Conditional Level 2 (C3PAO), as appropriate, if all the following conditions are met:",
  },
  poamScore: {
    file: S21,
    text: "The assessment score divided by the total number of CMMC Level 2 security requirements is greater than or equal to 0.8;",
  },
  selfCloseout: {
    file: S16,
    text: "The OSA must remediate any NOT MET requirements, must perform a POA&M closeout self-assessment, and must post compliance results to SPRS within 180 days of the CMMC Status Date associated with the Conditional Level 2 (Self).",
  },
  c3Closeout: {
    file: S17,
    text: "The OSC must remediate any NOT MET requirements, must undergo a POA&M closeout certification assessment from a C3PAO, and the C3PAO must post compliance results into the CMMC instantiation of eMASS within 180 days of the CMMC Status Date associated with the Conditional Level 2 (C3PAO).",
  },
  selfCloseoutWho: {
    file: S21,
    text: "For a Level 2 self-assessment, the POA&M closeout self-assessment shall be performed by the OSA in the same manner as the initial self-assessment.",
  },
  c3CloseoutWho: {
    file: S21,
    text: "For Level 2 certification assessment, the POA&M closeout certification assessment must be performed by an authorized or accredited C3PAO.",
  },
  c3ReEval: {
    file: S17,
    text: "A security requirement that is NOT MET (as defined in § 170.24) may be re-evaluated during the course of the Level 2 certification assessment and for 10 business days following the active assessment period if all of the following conditions exist:",
  },
  c3ReEvalReport: {
    file: S17,
    text: "The CMMC Assessment Findings Report has not been delivered.",
  },
  selfRetain: {
    file: S16,
    text: "The artifacts used as evidence for the assessment must be retained by the OSA for six (6) years from the CMMC Status Date.",
  },
  c3Retain: {
    file: S17,
    text: "The hashed artifacts used as evidence for the assessment must be retained by the OSC for six (6) years from the CMMC Status Date.",
  },
  c3Hash: {
    file: S17,
    text: "To ensure that the artifacts have not been altered, the OSC must hash the artifact files using a NIST-approved hashing algorithm.",
  },
  selfEvery: {
    file: S16,
    text: "the OSA must conduct a Level 2 self-assessment every three years and submit the results in SPRS, within three years of the CMMC Status Date associated with the Conditional Level 2 (Self).",
  },
  c3Every: {
    file: S17,
    text: "the Level 2 certification assessment must be completed within three years of the CMMC Status Date associated with the Conditional Level 2 (C3PAO).",
  },
  selfAffirm: {
    file: S16,
    text: "Affirmation of the Level 2 (Self) CMMC Status is required for all Level 2 self-assessments at the time of each assessment, and annually thereafter.",
  },
  c3Affirm: {
    file: S17,
    text: "Affirmation of the Level 2 (C3PAO) CMMC Status is required for all Level 2 certification assessments at the time of each assessment, and annually thereafter.",
  },
  selfCovers: {
    file: S16,
    text: "Achieving a CMMC Status of Level 2 (Self) also satisfies the requirements for a CMMC Status of Level 1 (Self) detailed in § 170.15 for the same CMMC Assessment Scope.",
  },
  c3Covers: {
    file: S17,
    text: "Achieving a CMMC Status of Level 2 (C3PAO) also satisfies the requirements for a CMMC Statuses of Level 1 (Self) and Level 2 (Self) set forth in §§ 170.15 and 170.16 respectively for the same CMMC Assessment Scope.",
  },
  dibcac: {
    file: S17,
    text: "If the investigative results of a subsequent DCMA DIBCAC assessment show that adherence to the provisions of this part have not been achieved or maintained, these DCMA DIBCAC results will take precedence over any pre-existing CMMC Status.",
  },
  clauseLevel: {
    file: D21,
    text: "Have and maintain for the duration of the contract a current CMMC status at the following CMMC level, or higher:",
  },
  clauseInsert: {
    file: D21,
    text: "[Contracting Officer insert: CMMC Level 1 (Self); CMMC Level 2 (Self); CMMC Level 2 (C3PAO); or CMMC Level 3 (DIBCAC)]",
  },
  currentConditional: {
    file: D21,
    text: "Not older than 180 days for Conditional Level 2 (Self) assessments and Conditional Level 2 (certified third-party assessment organization (C3PAO)) assessments",
  },
  currentFinal: {
    file: D21,
    text: "Not older than 3 years for Final Level 2 (Self) assessments and Final Level 2 (C3PAO) assessments",
  },
  whoPicks: {
    file: S3,
    text: "DoD Program Managers or requiring activities are responsible for selecting the CMMC Status that will apply for a particular procurement or contract based upon the type of information, FCI or CUI, that will be processed on, stored on, or transmitted through a contractor information system.",
  },
  phase1: {
    file: S3,
    text: "DoD intends to include the requirement for CMMC Statuses of Level 1 (Self) or Level 2 (Self) for all applicable DoD solicitations and contracts as a condition of contract award.",
  },
  phase1C3pao: {
    file: S3,
    text: "DoD may also, at its discretion, include the requirement for CMMC Status of Level 2 (C3PAO) in place of the Level 2 (Self) CMMC Status for applicable DoD solicitations and contracts.",
  },
  phase2: {
    file: S3,
    text: "In addition to Phase 1 requirements, DoD intends to include the requirement for CMMC Status of Level 2 (C3PAO) for applicable DoD solicitations and contracts as a condition of contract award.",
  },
};

const esc = (s) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

export const q = (id) => {
  const x = Object.hasOwn(QUOTES, id) ? QUOTES[id] : null;
  if (!x) throw new Error(`no quote ${id}`);
  return `<q data-quote="${id}">${esc(x.text)}</q>`;
};

/**
 * The comparison, row by row. Each side is a list of quotation ids (word for word) and an optional
 * note of ours, shown in a lighter style. `same` marks a row where the two rules say the same thing
 * apart from who acts; `differs` is the one-line difference, ours.
 */
export const ROWS = [
  {
    topic: "Who assesses",
    self: { quotes: ["selfWho"] },
    c3pao: { quotes: ["c3Who"] },
    differs: "You assess your own shop, or a C3PAO you hire does.",
  },
  {
    topic: "Method and scoring",
    self: { quotes: ["selfMethod"] },
    c3pao: { quotes: ["c3Method"] },
    same: true,
    differs:
      "The same: NIST SP 800-171A's objectives, the same scoping rules and the same scoring method (170.24).",
  },
  {
    topic: "Where the results go",
    self: { quotes: ["selfScore"] },
    c3pao: { quotes: ["c3Score", "c3Emass", "c3Report"] },
    differs:
      "Self: you enter the score in SPRS. C3PAO: the assessor uploads to eMASS, which feeds SPRS, and you get a findings report.",
  },
  {
    topic: "What the results record",
    self: {
      quotes: ["selfInputScore"],
      note: "Plus the level, status date, scope, CAGE codes and POA&M use (170.16(a)(1)(i)).",
    },
    c3pao: {
      quotes: ["c3InputSsp", "c3InputObjectives"],
      note: "Plus the assessors, the CAGE codes, POA&M use and the artifact hash list (170.17(a)(1)(i)).",
    },
    differs:
      "A self-assessment posts one score; a certification records a result for every objective and names the SSP's version.",
  },
  {
    topic: "Conditional status with a POA&M",
    self: { quotes: ["poamBoth", "poamScore"] },
    c3pao: { quotes: ["poamBoth", "poamScore"] },
    same: true,
    differs:
      "The same rule for both (32 CFR 170.21(a)(2)): a score of at least 88 of 110 and only eligible requirements open.",
  },
  {
    topic: "POA&M closeout",
    self: { quotes: ["selfCloseout", "selfCloseoutWho"] },
    c3pao: { quotes: ["c3Closeout", "c3CloseoutWho"] },
    differs:
      "180 days either way. Self: you re-assess the open items. C3PAO: a C3PAO comes back for them, so book it well inside the 180 days.",
  },
  {
    topic: "Fixing a NOT MET during the assessment",
    self: {
      quotes: [],
      note: "170.16 has no re-evaluation window: you assess until you post.",
    },
    c3pao: { quotes: ["c3ReEval", "c3ReEvalReport"] },
    differs:
      "Only a certification has the 10-business-day window, and only before the findings report.",
  },
  {
    topic: "Evidence",
    self: { quotes: ["selfRetain"] },
    c3pao: { quotes: ["c3Retain", "c3Hash"] },
    differs: "Six years either way; a certification also asks for the artifacts hashed.",
  },
  {
    topic: "How long the status lasts",
    self: { quotes: ["selfEvery"] },
    c3pao: { quotes: ["c3Every"] },
    same: true,
    differs:
      "Three years either way, counted from the Conditional status date where there was one.",
  },
  {
    topic: "Affirmation",
    self: { quotes: ["selfAffirm"] },
    c3pao: { quotes: ["c3Affirm"] },
    same: true,
    differs: "The same: at each assessment and every year, by your affirming official, in SPRS.",
  },
  {
    topic: "What it also covers",
    self: { quotes: ["selfCovers"] },
    c3pao: { quotes: ["c3Covers"] },
    differs:
      "A C3PAO status also satisfies a Level 2 (Self) requirement; a Self status never satisfies a C3PAO one.",
  },
];

/** Quotation ids the page shows, in order, each once. */
export function quotesShown() {
  const ids = [];
  for (const r of ROWS) for (const id of [...r.self.quotes, ...r.c3pao.quotes]) ids.push(id);
  return [...new Set(ids)];
}

function side(s) {
  const quotes = s.quotes.map((id) => `<p>${q(id)}</p>`).join("");
  return `${quotes}${s.note ? `<p class="muted">${esc(s.note)}</p>` : ""}`;
}

function comparisonTable(cite) {
  const rows = ROWS.map(
    (r) =>
      `<tr><th scope="row">${esc(r.topic)}</th><td>${side(r.self)}</td><td>${side(r.c3pao)}</td><td>${esc(r.differs)}</td></tr>`,
  ).join("\n    ");
  return `<div class="table-wrap"><table class="compare">
  <caption>Level 2 (Self) and Level 2 (C3PAO) side by side: the rule's words in the middle columns
  (${cite("cfr-170-16", "32 CFR 170.16")}, ${cite("cfr-170-17", "170.17")} and ${cite("cfr-170-21", "170.21")}), our summary on the right</caption>
  <thead><tr><th scope="col"></th><th scope="col">Level 2 self-assessment (170.16)</th><th scope="col">Level 2 certification assessment by a C3PAO (170.17)</th><th scope="col">The difference, in our words</th></tr></thead>
  <tbody>
    ${rows}
  </tbody>
</table></div>`;
}

export function selfVsC3paoPage({ cite, statusBox, sourcesList, cta }) {
  const faq = [
    {
      q: "Do I need a C3PAO for CMMC Level 2?",
      a: "Only if the contract says so. DFARS 252.204-7021 has the contracting officer fill in the status the contract needs, and Level 2 (Self) and Level 2 (C3PAO) are separate choices. In Phase 1, in effect since 10 Nov 2025, DoD planned to ask mostly for Level 1 (Self) or Level 2 (Self), with Level 2 (C3PAO) at its discretion; Phase 2, which would have made C3PAO assessments the usual condition of award for applicable contracts, was suspended on 13 Jul 2026. Read the clause in your solicitation or ask your prime in writing.",
    },
    {
      q: "Does a C3PAO certification count when a contract asks for Level 2 (Self)?",
      a: 'Yes. 32 CFR 170.17(a) says Level 2 (C3PAO) also satisfies Level 1 (Self) and Level 2 (Self) for the same assessment scope, and the 7021 clause asks for the named level "or higher". The reverse does not hold: a self-assessment never meets a C3PAO requirement.',
    },
    {
      q: "Is a C3PAO assessment harder than a self-assessment?",
      a: "The bar is the same: the same 110 requirements, the same NIST SP 800-171A objectives, the same scoring and the same POA&M rule. What changes is who decides whether each objective is met and what gets recorded: a certification records a result for every objective and the SSP's version, and the evidence is hashed. In our reading, a shop that scores itself honestly against every objective has done the work a C3PAO checks.",
    },
    {
      q: "Can I fix a gap while the C3PAO is still assessing?",
      a: "Yes, within limits. 170.17(c)(2) lets a NOT MET requirement be re-evaluated during the assessment and for 10 business days after the active assessment period, if more evidence shows it is met, the change does not weaken requirements already scored MET, and the findings report has not been delivered. A self-assessment has no such window because you post when you are ready.",
    },
    {
      q: "What happens if I miss the 180-day POA&M closeout?",
      a: "The Conditional status expires, for a self-assessment and a certification alike. If that happens during a contract, 170.16 and 170.17 say standard contractual remedies apply and the shop cannot win new awards that need that status for the system until it has a new one.",
    },
    {
      q: "Who chooses between Level 2 (Self) and Level 2 (C3PAO)?",
      a: "DoD does, per contract: 32 CFR 170.3(d) puts the choice with the program manager or requiring activity, by the information the contract involves. For a subcontract, the prime flows down the level under 32 CFR 170.23. The shop does not get to pick a self-assessment when the clause says C3PAO.",
    },
  ];
  return {
    path: SELF_VS_C3PAO_PATH,
    kind: "faq",
    title: `CMMC Level 2 self-assessment vs C3PAO certification · ${SHORT_NAME}`,
    description:
      "Level 2 (Self) vs Level 2 (C3PAO), row by row from 32 CFR 170.16 and 170.17: who assesses, results, POA&M closeout, hashing, and which one your contract needs.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>CMMC Level 2: self-assessment vs C3PAO certification</h1>
<p class="lead">Level 2 comes in two kinds: a self-assessment you post in SPRS, and a certification assessment by a
C3PAO (a certified third-party assessment organization). The bar is the same 110 requirements; who assesses, what is recorded and how a POA&amp;M is closed are
not. This page sets the two rules side by side in their own words (32 CFR 170.16 and 170.17, read on the eCFR
${humanDateShort(SELF_VS_C3PAO_READ)}), says which one a contract asks for, and adds our own plain reading.</p>
${statusBox()}
<h2>Which one does your contract ask for?</h2>
<p>The contract names it. Under ${cite("dfars-7021", "DFARS 252.204-7021(d)(1)")} the contractor shall ${q("clauseLevel")}
${q("clauseInsert")}. And ${cite("cfr-170-3", "32 CFR 170.3(d)")}: ${q("whoPicks")}</p>
<p>Which status DoD planned to ask for when is in the phase-in, ${cite("cfr-170-3", "170.3(e)")}. Phase 1: ${q("phase1")}
${q("phase1C3pao")} Phase 2: ${q("phase2")} Phase 2 was suspended on 13 Jul 2026 (the status box above), so for now a
C3PAO assessment is needed where a contract asks for one, not across the board. The dates are on the
<a href="${TIMELINE_PATH}">CMMC timeline</a>.</p>
<p>A C3PAO status also meets a Self requirement: ${q("c3Covers")} The reverse is not in the rule.</p>
<h2>The two rules, row by row</h2>
${comparisonTable(cite)}
<h2>How long each status counts as current</h2>
<p>The 7021 clause says when a status is "current": ${q("currentConditional")}, and ${q("currentFinal")}, each with no
change in compliance since the status date and an affirmation (${cite("dfars-7021", "DFARS 252.204-7021(a)")}). Either kind
can be overtaken: ${q("dibcac")}</p>
<h2>Getting ready for a C3PAO, in our words</h2>
<p>Our suggested order; the rule fixes what is assessed, not how you prepare. What each kind costs a small business, from
DoD's own estimate in the rule, is on the <a href="${GUIDES.url}cmmc-cost.html">CMMC cost page</a>.</p>
<ol>
  <li><strong>Score yourself against every objective first.</strong> The C3PAO uses the same NIST SP 800-171A objectives
  you would. The free <a href="/sprs-score-calculator">SPRS score calculator</a> and the
  <a href="/cmmc-level-2-requirements">110 requirements with their 320 objectives</a> are the place to start.</li>
  <li><strong>Close the items that can never sit on a POA&amp;M</strong>, and anything worth more than 1 point
  (<a href="/cmmc-poam-eligible-requirements">which ones</a>). A score under 88 or one of those open means no Conditional
  status at all.</li>
  <li><strong>Freeze the SSP and name its version.</strong> The C3PAO's results record the SSP's name, date and version.</li>
  <li><strong>Gather and hash the evidence</strong> into one folder you will keep for six years
  (<a href="${HASH_PATH}">the hash list, made free in your browser</a>).</li>
  <li><strong>Keep the 10 business days in mind.</strong> Have the people who can produce more evidence available during
  and just after the assessment.</li>
  <li><strong>If you leave with a POA&amp;M, book the closeout early.</strong> A C3PAO has to assess the open items and
  post the results inside 180 days of the Conditional status date.</li>
</ol>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<section class="sibling">
  <h2>Preparing in ${SHORT_NAME}</h2>
  <p>The workspace keeps each of the 110 requirements with its objectives, status, owner and evidence, scores it as you go
  and says whether your open gaps would allow a Conditional status under 170.21. It exports the SSP and POA&amp;M, lists
  your evidence files with their SHA-256 hashes for the C3PAO, and reminds you of the 180-day closeout and the annual
  affirmation from the dates you record. It does not assess or certify you and is not a C3PAO. See
  <a href="/what-it-does">what it does</a>.</p>
</section>
${sourcesList(["cfr-170-16", "cfr-170-17", "cfr-170-21", "cfr-170-3", "dfars-7021", "cfr-170"])}
${cta}`,
  };
}

function humanDateShort(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  return `${d} ${months[m - 1]} ${y}`;
}
