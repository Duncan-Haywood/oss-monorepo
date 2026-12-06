// "CMMC timeline": the four implementation phases of 32 CFR 170.3(e), the date each one starts by the
// rule's own arithmetic, what each adds for a small shop, DFARS 204.7504's November 2028 switch, and
// where Phase 2 stands since its suspension.
//
// Every quotation is in QUOTES and is checked word for word against a regulation text saved in fixtures/:
// 32 CFR 170.3 from fixtures/cmmc/ (eCFR versioner API, 2026-11-01 point in time, read 29 Nov 2026; the
// versions API lists one version of 170.3, dated 2024-12-16), DFARS 204.7504 and 252.204-7021 from
// fixtures/dfars/ (read 27 Nov 2026). Phase 1's start is the 48 CFR rule's effective date as the Federal
// Register API gives it (fixtures/cmmc/fr-2025-17359.json). The later phase dates are our arithmetic
// from "one calendar year following", and the page says so: the suspension of Phase 2 means DoD is not
// following that schedule, and the rule text has not been amended to say what replaces it.

import { readFileSync } from "node:fs";
import { SHORT_NAME } from "./site.mjs";

export const TIMELINE_PATH = "/cmmc-timeline";

/** The date the 32 CFR 170.3 text and the Federal Register record in fixtures/cmmc/ were read. */
export const TIMELINE_READ = "2026-11-29";

const FR = JSON.parse(
  readFileSync(new URL("../fixtures/cmmc/fr-2025-17359.json", import.meta.url), "utf8"),
);

/** Phase 1's start: the effective date of the 48 CFR part 204 CMMC acquisition rule. */
export const PHASE1_START = FR.effective_on;
export const FR_CITATION = FR.citation;

/** Quotations, each found word for word in its fixture (test/cmmc-timeline.test.mjs). */
export const QUOTES = {
  phased: {
    file: "cmmc/cfr-32-170.3.txt",
    text: "DoD is utilizing a phased approach for the inclusion of CMMC Program requirements in solicitations and contracts. Implementation of CMMC Program requirements will occur over four (4) phases",
  },
  p1Start: {
    file: "cmmc/cfr-32-170.3.txt",
    text: "Begins on the effective date of the complementary 48 CFR part 204 CMMC Acquisition final rule.",
  },
  p1Self: {
    file: "cmmc/cfr-32-170.3.txt",
    text: "DoD intends to include the requirement for CMMC Statuses of Level 1 (Self) or Level 2 (Self) for all applicable DoD solicitations and contracts as a condition of contract award.",
  },
  p1Option: {
    file: "cmmc/cfr-32-170.3.txt",
    text: "as a condition to exercise an option period on a contract awarded prior to the effective date",
  },
  p1C3pao: {
    file: "cmmc/cfr-32-170.3.txt",
    text: "DoD may also, at its discretion, include the requirement for CMMC Status of Level 2 (C3PAO) in place of the Level 2 (Self) CMMC Status for applicable DoD solicitations and contracts.",
  },
  p2Start: {
    file: "cmmc/cfr-32-170.3.txt",
    text: "Begins one calendar year following the start date of Phase 1.",
  },
  p2C3pao: {
    file: "cmmc/cfr-32-170.3.txt",
    text: "DoD intends to include the requirement for CMMC Status of Level 2 (C3PAO) for applicable DoD solicitations and contracts as a condition of contract award.",
  },
  p2Delay: {
    file: "cmmc/cfr-32-170.3.txt",
    text: "DoD may, at its discretion, delay the inclusion of requirement for CMMC Status of Level 2 (C3PAO) to an option period instead of as a condition of contract award.",
  },
  p3Start: {
    file: "cmmc/cfr-32-170.3.txt",
    text: "Begins one calendar year following the start date of Phase 2.",
  },
  p3All: {
    file: "cmmc/cfr-32-170.3.txt",
    text: "DoD intends to include the requirement for CMMC Status of Level 2 (C3PAO) for all applicable DoD solicitations and contracts as a condition of contract award and as a condition to exercise an option period on a contract awarded after the effective date.",
  },
  p4Start: {
    file: "cmmc/cfr-32-170.3.txt",
    text: "Phase 4, full implementation. Begins one calendar year following the start date of Phase 3.",
  },
  p4All: {
    file: "cmmc/cfr-32-170.3.txt",
    text: "DoD will include CMMC Program requirements in all applicable DoD solicitations and contracts including option periods on contracts awarded prior to the beginning of Phase 4.",
  },
  subs: {
    file: "cmmc/cfr-32-170.3.txt",
    text: "Application of the CMMC Status for subcontractors will be determined in accordance with § 170.23.",
  },
  microPurchase: {
    file: "cmmc/cfr-32-170.3.txt",
    text: "valued at greater than the micro-purchase threshold",
  },
  dfarsUntil: {
    file: "dfars/dfars-204.7504.txt",
    text: "Until November 9, 2028, in solicitations and contracts, task orders, or delivery orders",
  },
  dfarsLevelSet: {
    file: "dfars/dfars-204.7504.txt",
    text: "if the program office or requiring activity determines that the contractor is required to have a specific CMMC level",
  },
  dfarsFrom: {
    file: "dfars/dfars-204.7504.txt",
    text: "On or after November 10, 2028, in solicitations and contracts, task orders, or delivery orders",
  },
  dfarsAnyFciCui: {
    file: "dfars/dfars-204.7504.txt",
    text: "if the program office or requiring activity determines that the contractor is required to use contractor information systems in the performance of the contract, task order, or delivery order to process, store, or transmit FCI or CUI",
  },
  l1Age: {
    file: "dfars/dfars-252.204-7021.txt",
    text: "Not older than 1 year for Final Level 1 (Self)",
  },
  l2Age: {
    file: "dfars/dfars-252.204-7021.txt",
    text: "Not older than 3 years for Final Level 2 (Self) assessments and Final Level 2 (C3PAO) assessments",
  },
  affirmAge: {
    file: "dfars/dfars-252.204-7021.txt",
    text: "A corresponding affirmation of continuous compliance, not older than 1 year, by an affirming official",
  },
};

/** Add whole calendar years to an ISO date (the rule's "one calendar year following"). */
export function addYears(iso, years) {
  const [y, m, d] = iso.split("-").map(Number);
  const out = new Date(Date.UTC(y + years, m - 1, d));
  return out.toISOString().slice(0, 10);
}

/** The four phases with the start date the rule's text gives (Phase 1) or implies (2 to 4). */
export function phases() {
  return [
    {
      n: 1,
      start: PHASE1_START,
      byRule: true,
      status: "In effect",
      adds: "Level 1 (Self) or Level 2 (Self) as a condition of award where a contract names a level; Level 2 (C3PAO) at DoD's discretion.",
      quotes: ["p1Start", "p1Self", "p1C3pao"],
    },
    {
      n: 2,
      start: addYears(PHASE1_START, 1),
      byRule: false,
      status: "Suspended 13 Jul 2026, no new date announced",
      adds: "Level 2 (C3PAO), a third-party certification, as a condition of award on applicable contracts; DoD may push it to an option period.",
      quotes: ["p2Start", "p2C3pao", "p2Delay"],
    },
    {
      n: 3,
      start: addYears(PHASE1_START, 2),
      byRule: false,
      status: "Not started; follows Phase 2",
      adds: "Level 2 (C3PAO) on all applicable contracts, at award and at option periods; Level 3 (DIBCAC) where named.",
      quotes: ["p3Start", "p3All"],
    },
    {
      n: 4,
      start: addYears(PHASE1_START, 3),
      byRule: false,
      status: "Not started; follows Phase 3",
      adds: "CMMC in every applicable solicitation and contract, including option periods on contracts awarded before it.",
      quotes: ["p4Start", "p4All"],
    },
  ];
}

export function timelineCounts() {
  return { quotes: Object.keys(QUOTES).length, phases: phases().length };
}

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function q(id) {
  if (!Object.hasOwn(QUOTES, id)) throw new Error(`no quote ${id}`);
  const x = QUOTES[id]; // own key, checked above
  return `<q data-quote="${id}">${esc(x.text)}</q>`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function day(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export function timelinePage({ cite, statusBox, sourcesList, cta }) {
  const ph = phases();
  const faq = [
    {
      q: "When does CMMC take effect?",
      a: `It already has. Phase 1 began on ${day(PHASE1_START)}, the effective date of the DFARS rule that puts CMMC into contracts (${FR_CITATION}). Since then a DoD solicitation can require CMMC Level 1 (Self) or Level 2 (Self) as a condition of award, and a contracting officer can ask for Level 2 (C3PAO) instead.`,
    },
    {
      q: "Is CMMC Phase 2 delayed?",
      a: "Yes. Phase 2, which by 32 CFR 170.3(e)(2) starts one calendar year after Phase 1 (10 Nov 2026), was suspended by the Department of War on 13 Jul 2026, and we found no announced restart date. The regulation's text has not been amended; the suspension is a DoD decision on what goes into solicitations. Level 1 and Level 2 self-assessments are still required where a contract names them.",
    },
    {
      q: "Does the Phase 2 suspension mean I can stop working on NIST SP 800-171?",
      a: "No. DFARS 252.204-7012 has required NIST SP 800-171 on systems that hold covered defense information since the end of 2017, and DFARS 252.204-7019 and -7020 still require a current SPRS score for award. Phase 2 was about who checks the work (a C3PAO instead of yourself), not whether the work is required.",
    },
    {
      q: "What happens in November 2028?",
      a: "DFARS 204.7504 changes how contracting officers use the CMMC clause, 252.204-7021. Until 9 Nov 2028 they include it where the program office decides a specific CMMC level is required. From 10 Nov 2028 they include it wherever the contractor will process, store or transmit FCI or CUI on its own systems. That date is written in the regulation itself and was not affected by the Phase 2 suspension.",
    },
    {
      q: "How long does a CMMC status last?",
      a: "Under DFARS 252.204-7021, a Final Level 1 (Self) status must be no older than 1 year, a Final Level 2 (Self or C3PAO) no older than 3 years, and a Conditional status no older than 180 days. Every status needs an affirmation of continuous compliance no older than 1 year, so in practice someone affirms in SPRS every year.",
    },
    {
      q: "I am a subcontractor. Do the phases apply to me?",
      a: "Yes, through your prime. 32 CFR 170.3(d) says the level for subcontractors is set under 170.23: generally Level 1 (Self) if only FCI flows down to you, and Level 2 (Self) or Level 2 (C3PAO) if CUI does, matching what the prime's contract requires. The prime's contract and its flow-down clause decide which.",
    },
  ];
  const row = (p) =>
    `    <tr><th scope="row">Phase ${p.n}</th><td>${day(p.start)}${p.byRule ? "" : "*"}</td><td>${esc(p.status)}</td><td>${esc(p.adds)}</td></tr>`;
  return {
    path: TIMELINE_PATH,
    kind: "faq",
    title: `CMMC timeline: the four phases, dates and Phase 2 status · ${SHORT_NAME}`,
    description:
      "CMMC phases from 32 CFR 170.3 word for word: Phase 1 since 10 Nov 2025, Phase 2 suspended, the 2028 DFARS switch, and what a small shop does now.",
    changefreq: "monthly",
    priority: 0.9,
    faq,
    body: `<h1>CMMC timeline: the four phases, their dates, and where Phase 2 stands</h1>
<p class="lead">The CMMC rule phases its requirements into DoD contracts over four years. This page gives the phase text from
${cite("cfr-170-3", "32 CFR 170.3(e)")} word for word (read on the eCFR ${day(TIMELINE_READ)}), the date each phase starts
by the rule's own arithmetic, the November 2028 date written into ${cite("dfars-204-7504", "DFARS 204.7504")}, and what has
actually happened since. The plain readings and the "what to do" list are ours.</p>
${statusBox()}
<h2>The four phases at a glance</h2>
<div class="table-wrap"><table>
  <caption>CMMC implementation phases (32 CFR 170.3(e))</caption>
  <thead><tr><th scope="col">Phase</th><th scope="col">Starts</th><th scope="col">Where it stands</th><th scope="col">What it adds (our summary)</th></tr></thead>
  <tbody>
${ph.map(row).join("\n")}
  </tbody>
</table></div>
<p class="muted">* Our arithmetic: the rule starts each later phase "one calendar year following the start date" of the one before.
Phase 1's date is the effective date of the DFARS rule in the ${cite("fr-2025-17359", "Federal Register")} (${FR_CITATION}). With Phase 2
suspended, DoD is not following this schedule, and no amended rule says what replaces it. Treat the Phase 3 and 4 dates as the
rule's original plan, not as announced dates.</p>
<h2>What the rule says, phase by phase</h2>
<p>${q("phased")} (${cite("cfr-170-3", "32 CFR 170.3(e)")}).</p>
<h3>Phase 1: self-assessments (since ${day(PHASE1_START)})</h3>
<p>Phase 1: ${q("p1Start")} That rule took effect on ${day(PHASE1_START)}. ${q("p1Self")} DoD may also add the requirement
${q("p1Option")}. And ${q("p1C3pao")}</p>
<p><strong>For a small shop:</strong> a solicitation can now ask for a Level 1 or Level 2 self-assessment posted in SPRS
before award, and a prime can flow the same down to you. A few contracts may ask for a third-party Level 2 already.</p>
<h3>Phase 2: third-party Level 2 (planned ${day(addYears(PHASE1_START, 1))}, suspended)</h3>
<p>Phase 2: ${q("p2Start")} ${q("p2C3pao")} ${q("p2Delay")}</p>
<p><strong>What happened:</strong> the Department of War suspended Phase 2 on 13 Jul 2026 (${cite("war-gov-phase2", "release")})
and set up a review; coverage we found reports no new date (${cite("igc-task-force", "Covington")}). Phase 1 continues
(${cite("crowell-phase2", "Crowell")}). The text above is unchanged on the eCFR: the versions list shows one version of
170.3, dated 16 Dec 2024.</p>
<h3>Phase 3: third-party Level 2 everywhere it applies</h3>
<p>Phase 3: ${q("p3Start")} ${q("p3All")} Level 3 (DIBCAC) comes in where DoD names it.</p>
<h3>Phase 4: full implementation</h3>
<p>${q("p4Start")} ${q("p4All")}</p>
<h2>The date that did not move: November 2028</h2>
<p>The DFARS side has its own switch, in ${cite("dfars-204-7504", "DFARS 204.7504(a)")}. ${q("dfarsUntil")}, the
CMMC clause (${cite("dfars-7021", "252.204-7021")}) goes in ${q("dfarsLevelSet")}. ${q("dfarsFrom")}, it goes in
${q("dfarsAnyFciCui")}. In plain terms: until then, CMMC appears where a program chooses a level; from then, on any
contract where FCI or CUI touches your systems. CMMC applies to contracts ${q("microPurchase")}, and buys solely of COTS
items are left out.</p>
<h2>How long a status lasts</h2>
<ul>
  <li><strong>Level 1:</strong> ${q("l1Age")}.</li>
  <li><strong>Level 2:</strong> ${q("l2Age")}.</li>
  <li><strong>Every level:</strong> ${q("affirmAge")} (${cite("dfars-7021", "DFARS 252.204-7021(a)")}; ${cite("cfr-170-22", "32 CFR 170.22")}).</li>
</ul>
<p>So whatever the phase, a shop that holds a CMMC status re-affirms it in SPRS at least once a year. The
<a href="/what-it-does">workspace</a> puts those dates on a calendar.</p>
<h2>Subcontractors</h2>
<p>${q("subs")} (${cite("cfr-170-3", "170.3(d)")}). A prime that must hold Level 2 flows Level 2 down to a sub that gets CUI,
and Level 1 to one that gets only FCI. Which you get is the question on <a href="/fci-vs-cui">FCI vs CUI</a>.</p>
<h2>What to do now, whatever happens to Phase 2</h2>
<ol>
  <li><strong>Find out what you hold.</strong> FCI only means Level 1; CUI means NIST SP 800-171 and Level 2
  (<a href="/cmmc-level-1-vs-level-2">Level 1 vs Level 2</a>).</li>
  <li><strong>Level 1:</strong> meet the <a href="/cmmc-level-1-requirements">15 requirements</a>, post the self-assessment
  in SPRS and affirm it every year.</li>
  <li><strong>Level 2:</strong> work through the <a href="/cmmc-level-2-requirements">110 requirements</a>, write the SSP,
  get a score with the <a href="/sprs-score-calculator">SPRS score calculator</a> and
  <a href="/how-to-submit-sprs-score">post it</a>. That is required for award under DFARS 7019/7020 today, Phase 2 or not
  (<a href="/dfars-cybersecurity-clauses">the clauses explained</a>).</li>
  <li><strong>Plan for a C3PAO.</strong> When Phase 2 restarts, contracts that name Level 2 (C3PAO) will need an assessment
  booked months ahead. Open items allowed on a POA&amp;M are listed on <a href="/cmmc-poam-eligible-requirements">which
  requirements may sit on a POA&amp;M</a>.</li>
</ol>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<section class="sibling">
  <h2>Be ready on the day the date is set</h2>
  <p>${SHORT_NAME} keeps the SSP, the POA&amp;M, the SPRS score and the yearly affirmation dates in one place, so a
  restarted Phase 2 is a booking, not a project. Level 1 is free. It is not a certification and never submits to SPRS for
  you. See <a href="/what-it-does">what it does</a>.</p>
</section>
${sourcesList(["cfr-170-3", "fr-2025-17359", "dfars-204-7504", "dfars-7021", "cfr-170-22", "war-gov-phase2", "crowell-phase2", "igc-task-force", "dod-cio-cmmc"])}
${cta}`,
  };
}
