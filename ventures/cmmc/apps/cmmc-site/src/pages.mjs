// Page content for apps/cmmc-site. Each page: path, title, description, body (HTML for <main>).
// Links inside bodies use site paths ("/pricing"); the build prefixes the base path.
// Copy rules: see the header of site.mjs and docs/CLAIMS.md.

import { ACCESS_LIST_PATH, accessListPage } from "./access-list.mjs";
import { hashPage } from "./artifact-hashes.mjs";
import { assessmentSheetPage } from "./assessment-sheet.mjs";
import { ASSET_PATH, assetInventoryPage } from "./asset-inventory.mjs";
import { AUDIT_LOG_PATH, auditLogPage } from "./audit-log.mjs";
import { auditSchedulePage } from "./audit-schedule.mjs";
import { AUTH_PATH, authPage } from "./authentication.mjs";
import { BOUNDARY_PATH, boundaryPage } from "./boundary-register.mjs";
import { cloudProvidersPage } from "./cloud-providers.mjs";
import { TIMELINE_PATH, timelinePage } from "./cmmc-timeline.mjs";
import { cncPage } from "./cnc-machines.mjs";
import { COMPARE_PATH, comparePage } from "./compare.mjs";
import { CM_PATH, configManagementPage } from "./config-management.mjs";
import { CONTRACT_REVIEW_PATH, contractReviewPage } from "./contract-review.mjs";
import { counterfeitPage } from "./counterfeit-parts.mjs";
import { crmPage } from "./crm-reader.mjs";
import { cuiEmailPage } from "./cui-email.mjs";
import { customerPropertyPage } from "./customer-property.mjs";
import { dfarsClausesPage } from "./dfars-clauses.mjs";
import { documentListPage } from "./document-master-list.mjs";
import { enclavePage } from "./enclave.mjs";
import { familyPages } from "./family-pages.mjs";
import { fciCuiPage } from "./fci-cui.mjs";
import { FIPS_PATH, fipsPage } from "./fips.mjs";
import { gaugeLogPage } from "./gauge-log.mjs";
import { IR_PLAN_PATH, incidentPlanPage } from "./incident-plan.mjs";
import { itarPage } from "./itar-cmmc.mjs";
import { launchState, signinUrl, signupUrl } from "./launch.mjs";
import { LP_PATH, leastPrivilegePage } from "./least-privilege.mjs";
import { legalPages } from "./legal.mjs";
import { level1RequirementPages } from "./level1-requirement-pages.mjs";
import { level1RequirementsPage } from "./level1-requirements.mjs";
import { level2RequirementsPage } from "./level2-requirements.mjs";
import { loginBannerPage } from "./login-banner.mjs";
import { MAINTENANCE_PATH, maintenanceLogPage } from "./maintenance-log.mjs";
import { managementReviewPage } from "./management-review.mjs";
import { MEDIA_LOG_PATH, mediaLogPage } from "./media-protection.mjs";
import { SANITIZATION_PATH, sanitizationPage } from "./media-sanitization.mjs";
import { mfaPage } from "./mfa.mjs";
import { MOBILE_PATH, mobileDevicePage } from "./mobile-devices.mjs";
import { ncrLogPage } from "./ncr-log.mjs";
import { OFFBOARDING_PATH, offboardingPage } from "./offboarding-checklist.mjs";
import { PATCH_LOG_PATH, patchLogPage } from "./patch-antivirus-log.mjs";
import { PHYSICAL_PATH, physicalAccessPage } from "./physical-access.mjs";
import { publicPlans } from "./plans.mjs";
import { poamRulesPage } from "./poam-rules.mjs";
import { poamTemplatePage } from "./poam-template.mjs";
import { POLICY_PATH, policyTemplatesPage } from "./policy-templates.mjs";
import { qualityObjectivesPage } from "./quality-objectives.mjs";
import { remoteAccessPage } from "./remote-access.mjs";
import { requirementPages } from "./requirement-pages.mjs";
import { REV3_PATH, rev2VsRev3Page } from "./rev2-vs-rev3.mjs";
import { RISK_PATH, riskAssessmentPage } from "./risk-assessment.mjs";
import { SC_PATH, scProtectionPage } from "./sc-protection.mjs";
import { CA_PATH, securityAssessmentPage } from "./security-assessment.mjs";
import { SELF_VS_C3PAO_PATH, selfVsC3paoPage } from "./self-vs-c3pao.mjs";
import {
  CONSENT_TEXT,
  GUIDES,
  JOBSHOP,
  SHORT_NAME,
  SITE_NAME,
  SOURCES,
  STATUS_CHECKED,
  source,
} from "./site.mjs";
import { MIN_SCORE, RESULT_MARKER, renderForm } from "./sprs.mjs";
import { SPRS_SUBMIT_PATH, sprsSubmitPage } from "./sprs-submit.mjs";
import { SSP_PATH, sspTemplatePage } from "./ssp-template.mjs";
import { supplierListPage } from "./supplier-list.mjs";
import { TRAINING_PATH, trainingRecordsPage } from "./training-records.mjs";
import { VISITOR_LOG_PATH, visitorLogPage } from "./visitor-log.mjs";

/** "2026-11-24" -> "24 Nov 2026" */
export function humanDate(iso) {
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

/** External link to a registered source. */
export function cite(id, text) {
  const s = source(id);
  return `<a href="${s.url}" rel="noopener" data-source="${s.id}">${text ?? s.publisher}</a>`;
}

/** The dated CMMC status box shown on every page. */
export function statusBox() {
  return `<aside class="status" aria-label="CMMC rollout status">
  <p><strong>CMMC status, checked ${humanDate(STATUS_CHECKED)}:</strong>
  Phase 1 has been in effect since 10 Nov 2025 (${cite("dod-cio-cmmc", "DoD CIO")}).
  Phase 2, planned for 10 Nov 2026, was suspended on 13 Jul 2026 (${cite("war-gov-phase2", "Department of War release")}),
  and Level 1 and Level 2 self-assessments are still required (${cite("crowell-phase2", "Crowell")}, ${cite("wiley-pause", "Wiley")}).
  We found no announced restart date for Phase 2 (${cite("igc-task-force", "latest coverage")}). Rules change: check the DoD CIO page before you rely on this.</p>
</aside>`;
}

const sourcesList = (ids) =>
  `<section class="sources"><h2>Sources</h2><ul>${ids
    .map((id) => {
      const s = source(id);
      return `<li><a href="${s.url}" rel="noopener">${s.title}</a>, ${s.publisher} (cited ${humanDate(s.checked)})${s.note ? `. ${s.note}` : ""}</li>`;
    })
    .join("")}</ul></section>`;

/** Where each page's call to action goes (CTA_MARKER in a body; buildPages fills it per page). */
const CTA_MARKER = "<!--cta-->";
const cta = CTA_MARKER;

/**
 * Stills of the real app (apps/cmmc/scripts/stills.mjs), taken from one invented shop on a fresh
 * local database: 106 of the 110 Level 2 requirements recorded implemented and four 1-point gaps on
 * the POA&M, a score that script asserts on the page before each shot. Width and height are the
 * WebP's own; test/site.test.mjs checks them against the files in assets/.
 */
export const SHOTS = {
  dashboard: {
    file: "shot-dashboard-desktop.webp",
    width: 1280,
    height: 860,
    alt: "The CMMC Workspace dashboard for an invented shop's Level 2 self-assessment: SPRS score 106 of 110, status counts of 106 implemented and 4 not implemented, and a POA&M check saying every open gap may sit on a POA&M and the score is at least 88.",
  },
  dashboardPhone: {
    file: "shot-dashboard-phone.webp",
    width: 390,
    height: 844,
    alt: "The same dashboard on a phone: SPRS score 106 of 110, then the status counts, one card under another.",
  },
  controls: {
    file: "shot-controls-desktop.webp",
    width: 1280,
    height: 860,
    alt: "The Controls page: the Level 2 requirements listed with their point values and status, and requirement AC.L2-3.1.10, session lock, open on the right as not implemented, with its three NIST SP 800-171A assessment objectives and the shop's notes.",
  },
  poam: {
    file: "shot-poam-desktop.webp",
    width: 1280,
    height: 860,
    alt: "The plan of action and milestones: four open items (screen lock, remote session time-out, unencrypted off-site backup drives, safeguards for working from home), each with a due date, a remediation plan and a note that the 1-point requirement may sit on a POA&M.",
  },
};

const attr = (t) => t.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const shotImg = (s) =>
  `<img src="/${s.file}" width="${s.width}" height="${s.height}" alt="${attr(s.alt)}" loading="lazy" decoding="async">`;
const shotLink = (s) => `<a href="/${s.file}">${shotImg(s)}</a>`;

function shotsSection() {
  return `<section class="shots" aria-labelledby="shots-h">
  <h2 id="shots-h">What it looks like in the workspace</h2>
  <p>Screenshots of the app with one made-up shop working through Level 2. The shop, its gaps and its dates are invented; the score is the app's own arithmetic. Level 2 recording needs a paid plan, which is not on sale yet; Level 1 is free.</p>
  <figure class="shot-hero">
    <div class="shot-frame shot-wide">${shotLink(SHOTS.dashboard)}</div>
    <div class="shot-frame shot-phone">${shotLink(SHOTS.dashboardPhone)}</div>
    <figcaption>The dashboard: your SPRS score as you record each requirement, the count by status, and whether your open gaps would allow a conditional status under 32 CFR 170.21.</figcaption>
  </figure>
  <div class="shot-pair">
    <figure>
      <div class="shot-frame">${shotLink(SHOTS.controls)}</div>
      <figcaption>Each requirement in its official wording, its point value and its assessment objectives, with your notes and the statement that goes in the SSP.</figcaption>
    </figure>
    <figure>
      <div class="shot-frame">${shotLink(SHOTS.poam)}</div>
      <figcaption>The POA&amp;M: each open item with a due date, a plan and whether the rule lets it sit on a POA&amp;M at all.</figcaption>
    </figure>
  </div>
</section>`;
}

/** The call to action for one page: the early-access list before launch, the app's sign-up after. */
export function ctaFor(launch, path) {
  if (!launch.open)
    return `<p class="cta"><a class="button" href="/early-access">Join early access</a> <span class="muted">No charge during early access. One confirmation email, nothing else unless you confirm.</span></p>`;
  return `<p class="cta"><a class="button" href="${signupUrl(launch, path)}">Start free with Level 1</a> <span class="muted">Level 1 is free, with no card. ${launch.paidOn ? "Level 2 plans are billed through Paddle." : "Level 2 plans are not on sale yet."} Already have an account? <a href="${signinUrl(launch)}">Sign in</a>.</span></p>`;
}

/**
 * @typedef {{
 *   path: string, title: string, description: string, body: string,
 *   changefreq?: "weekly" | "monthly" | "yearly", priority?: number,
 *   indexable?: boolean, kind?: "home" | "faq" | "pricing" | "article" | "page",
 *   faq?: { q: string, a: string }[]
 * }} Page
 */

const levelFaq = [
  {
    q: "What is the difference between CMMC Level 1 and Level 2?",
    a: "Level 1 protects Federal Contract Information (FCI) with the 15 basic safeguarding requirements of FAR 52.204-21 and is an annual self-assessment. Level 2 protects Controlled Unclassified Information (CUI) with the 110 requirements of NIST SP 800-171 Rev. 2 and is either a self-assessment or a third-party (C3PAO) assessment every three years, as the contract specifies.",
  },
  {
    q: "Which level does my shop need?",
    a: "Your contract decides. If you only receive FCI (for example purchase orders and basic contract information), the requirement is Level 1. If you receive CUI, such as controlled technical drawings marked CUI, it is Level 2. The solicitation states the level; ask your prime or contracting officer if it is unclear.",
  },
  {
    q: "What is an SPRS score?",
    a: "The score you post in the Supplier Performance Risk System from the DoD Assessment Methodology for NIST SP 800-171. It starts at 110 and subtracts 1, 3 or 5 points for each requirement not met, so it ranges from 110 down to -203.",
  },
  {
    q: "Can a Level 1 self-assessment use a POA&M?",
    a: "No. Under 32 CFR 170.21, Level 1 must meet every requirement; plans of action are not allowed. Level 2 may reach a conditional status with a POA&M if the score is at least 88 of 110 and only eligible requirements are open, and the POA&M must be closed within 180 days.",
  },
  {
    q: "Did the Phase 2 suspension remove the requirement?",
    a: `No. As of ${humanDate(STATUS_CHECKED)}, Phase 2 (third-party Level 2 assessments as a general contract condition) is suspended, but Phase 1 remains in effect: Level 1 and Level 2 self-assessments and annual affirmations are still required where contracts call for them, and DFARS 252.204-7012 still applies.`,
  },
];

const sprsFaq = [
  {
    q: "What is a good SPRS score?",
    a: "110 means every requirement is met. For a Conditional Level 2 (Self) status, 32 CFR 170.21 needs at least 88 (80% of 110) with only POA&M-eligible requirements open, and those must be closed within 180 days. Below that, or with a 3- or 5-point requirement open, the open items have to be fixed first.",
  },
  {
    q: "Can my SPRS score be negative?",
    a: "Yes. The DoD Assessment Methodology subtracts up to 313 points from 110, so the lowest possible score is -203.",
  },
  {
    q: "Which requirements can go on a POA&M?",
    a: "Only 1-point requirements, plus 3.13.11 when CUI is encrypted but the encryption is not FIPS-validated. Six can never be on a POA&M: 3.1.20, 3.1.22, 3.12.4, 3.10.3, 3.10.4 and 3.10.5 (32 CFR 170.21(a)(2)). All 110, one by one, are on the POA&M eligibility page.",
  },
  {
    q: "Does a partly met requirement count?",
    a: "No, except for the two partial credits (3.5.3 and 3.13.11). A requirement counts as met only when every one of its NIST SP 800-171A assessment objectives is met.",
  },
  {
    q: "What about a machine that cannot meet a requirement, like an old CNC controller?",
    a: "32 CFR 170.24(b)(1) assesses two cases as met at Level 2: an enduring exception, where full compliance is not feasible (test equipment, a controller on a vendor-locked OS), described with its mitigations in the system security plan; and a temporary deficiency after implementation, addressed in an operational plan of action. The CMMC Workspace records either on an implemented requirement, with its description, and prints both in the SSP. Neither can cover 3.12.4, the SSP itself: an exception has to be described in the SSP, and without an up to date SSP no assessment can be completed. Level 1 has no such exception.",
  },
  {
    q: "Is this score official?",
    a: "No. It applies the published scoring rules to your ticks. Your shop's senior official makes the self-assessment and posts the score and affirmation in SPRS, and the score is only as good as the evidence behind each tick.",
  },
];

/**
 * Every page for one launch state. Open: no early-access pages, sign-up links, the app's real plans.
 * @param {import("./launch.mjs").Launch} [launch]
 * @returns {Page[]}
 */
export function buildPages(launch = launchState()) {
  const open = launch.open;
  /** @type {Page[]} */
  const pages = [
    {
      path: "/",
      kind: "home",
      title: "CMMC Level 1/2 and ISO 9001 workspace for small machine shops",
      description: `Your SSP, POA&M and SPRS score, prepared in-house instead of a $3k–25k consultant job. For small defense and aerospace machine shops. ${open ? "Level 1 is free." : "Early access."}`,
      changefreq: "weekly",
      priority: 1,
      body: `<section class="hero">
  <p class="eyebrow">${open ? "Free Level 1 plan" : "Early access"} · for small defense and aerospace machine shops</p>
  <h1>Your SSP, POA&amp;M and SPRS score, prepared in-house</h1>
  <p class="lead">Outside help to write the System Security Plan and Plan of Action and Milestones is commonly quoted at
  <strong>$3,000–$25,000</strong> (${cite("preveil-costs", "PreVeil's estimate")}, which counts in-house IT time and outside providers;
  ${cite("secureframe-consultant", "Secureframe")} puts consultants for small contractors at roughly $3,500–$20,000).
  ${SHORT_NAME} walks the person who already runs your shop's IT through each requirement, in shop-floor language, and keeps the
  documents, the evidence and the score in one place.</p>
  ${cta}
</section>
${statusBox()}
${open ? shotsSection() : ""}
<section>
  <h2>What you get out of it</h2>
  <ul class="cards">
    <li><h3>System Security Plan</h3><p>An SSP built from your answers about your actual machines, network, people and
    vendors: one entry per requirement, saying how you meet it or that you don't yet.</p></li>
    <li><h3>POA&amp;M</h3><p>Every open item with an owner, a due date and a note on whether it may sit on a POA&amp;M at all
    (${cite("cfr-170-21", "32 CFR 170.21")} lists the ones that can't).</p></li>
    <li><h3>SPRS score</h3><p>Your score under the ${cite("dod-methodology", "DoD Assessment Methodology")}, recalculated as you
    close items, with the point value of each open requirement so you fix the expensive ones first.</p></li>
    <li><h3>ISO 9001 / AS9100 records</h3><p>Document control (start from the free <a href="/document-master-list-template">document master list template</a>), internal audits (start from the free <a href="/internal-audit-schedule-template">internal audit schedule template</a>), corrective actions, the log of nonconforming parts (NCRs) with their disposition and re-inspection (start from the free <a href="/ncr-log-template">NCR log template</a>), the gauge calibration list (start from the free <a href="/gauge-calibration-log-template">gauge calibration log</a>), the approved supplier list (start from the free <a href="/approved-supplier-list-template">approved supplier list template</a>), the review of each purchase order before you accept it (start from the free <a href="${CONTRACT_REVIEW_PATH}">contract review checklist</a>), suspect counterfeit parts and the 60-day report (see <a href="/counterfeit-parts-prevention">counterfeit parts prevention</a>), the material, tooling and drawings your customers lend you (start from the free <a href="/customer-property-log-template">customer property log</a>), a FOD log of area walks, close-out inspections, tool counts and lost tools, with the areas nobody has checked lately, a risk and opportunity register scored 1 to 5 with owners, due dates, a check that each action worked and re-assessment dates, quality objectives with a result per month (start from the free <a href="/iso-9001-quality-objectives-template">quality objectives template</a>), and the
    management review (start from the free <a href="/iso-9001-management-review-template">management review template</a>), its figures filled in from those records and its next date and open actions in your own calendar, next to the security work, because the same people do both in a small shop.</p></li>
  </ul>
</section>
<section>
  <h2>Who it is for</h2>
  <p>Shops of roughly 5 to 100 people that machine or fabricate parts for defense or aerospace primes, have no full-time
  security staff, and need to post a Level 1 or Level 2 self-assessment (and to keep records such as an <a href="${OFFBOARDING_PATH}">offboarding checklist</a> for each person who leaves). DoD estimates ${cite("venable-size", "229,818 small entities")}
  among the 337,968 contractors the CMMC rule affects.</p>
  <p>Not sure which level applies? Read <a href="/cmmc-level-1-vs-level-2">CMMC Level 1 vs Level 2</a>, or go straight to the <a href="/cmmc-level-1-requirements">15 Level 1 requirements</a> (and the free <a href="${ACCESS_LIST_PATH}">user access list template</a> for the four about accounts and devices, the free <a href="${BOUNDARY_PATH}">external systems and boundary template</a> for the four about outside systems, public posting and the network edge, the free <a href="${PATCH_LOG_PATH}">patch and antivirus log</a> for the four about updates and malicious code, the free <a href="${PHYSICAL_PATH}">physical access list template</a> and <a href="${VISITOR_LOG_PATH}">visitor log template</a> for the two physical access ones, and the free <a href="${SANITIZATION_PATH}">media sanitization log</a> for wiping and destroying drives). Handling CUI? Keep the people side of Level 2 in the free <a href="${TRAINING_PATH}">training records template</a> and the systems in the free <a href="${ASSET_PATH}">asset inventory template</a>. Want a number first? Try the free <a href="/sprs-score-calculator">SPRS score calculator</a>. Writing policies? See the <a href="${POLICY_PATH}">CMMC policy decisions checklist</a>. Writing the system security plan? Start from the free <a href="${SSP_PATH}">SSP template</a> (Word). Writing the incident response plan? Start from the free <a href="${IR_PLAN_PATH}">incident response plan template</a>. Assessing risk and scanning for vulnerabilities? Use the free <a href="${RISK_PATH}">risk assessment template</a>. Logging repairs and remote sessions by the IT provider? Use the free <a href="${MAINTENANCE_PATH}">maintenance log template</a>. Setting up MFA and password rules? Use the free <a href="${AUTH_PATH}">identification and authentication template</a>. Taking admin rights off everyday accounts and keeping duties apart? Use the free <a href="${LP_PATH}">least privilege and separation of duties template</a>. Keeping and reviewing audit logs? Use the free <a href="${AUDIT_LOG_PATH}">audit log review template</a>. Numbering USB sticks and logging media that leaves the shop? Use the free <a href="${MEDIA_LOG_PATH}">removable media log template</a>. Phones, tablets and personal devices reading shop email? Use the free <a href="${MOBILE_PATH}">mobile device and BYOD register</a>. Encrypting CUI, setting the firewall to deny by default and turning off VPN split tunneling? Use the free <a href="${SC_PATH}">system and communications protection template</a>. Writing baseline configurations and logging changes? Use the free <a href="${CM_PATH}">configuration management template</a>. Scheduling control assessments and the checks you run in between? Use the free <a href="${CA_PATH}">security assessment and continuous monitoring template</a>. Weighing tools? See <a href="${COMPARE_PATH}">CMMC compliance software compared</a>. Heard about Rev. 3? See <a href="${REV3_PATH}">NIST 800-171 Rev. 2 vs Rev. 3</a>. Wondering when it applies? See the <a href="${TIMELINE_PATH}">CMMC timeline</a>.</p>
</section>
<section>
  <h2>What it is not</h2>
  <p>We are not a C3PAO, not an assessor, and not affiliated with or endorsed by the DoD or the Cyber AB. Using the workspace
  does not certify your shop or guarantee any score or assessment result: your score is what your own evidence supports,
  and your senior official signs the affirmation. See <a href="/what-it-does">what it does and does not do</a>.</p>
</section>
<section class="sibling">
  <h2>From the same team, for the same shops</h2>
  <p><a href="${JOBSHOP.url}">${JOBSHOP.name}</a>: ${JOBSHOP.pitch}</p>
</section>
${cta}`,
    },
    {
      path: "/cmmc-level-1-vs-level-2",
      kind: "faq",
      title: `CMMC Level 1 vs Level 2 for machine shops · ${SITE_NAME}`,
      description:
        "What CMMC Level 1 and Level 2 require, which one your contract triggers, how SPRS scoring and POA&Ms work, and where the rollout stands, in plain language.",
      changefreq: "monthly",
      priority: 0.9,
      faq: levelFaq,
      body: `<h1>CMMC Level 1 vs Level 2, for machine shops</h1>
<p class="lead">The level is set by the information your contract gives you, not by the size of your shop.
Level 1 covers Federal Contract Information; Level 2 covers Controlled Unclassified Information (CUI).</p>
${statusBox()}
<div class="table-wrap"><table>
  <caption>Level 1 and Level 2 side by side (${cite("cfr-170", "32 CFR Part 170")})</caption>
  <thead><tr><th scope="col"></th><th scope="col">Level 1</th><th scope="col">Level 2</th></tr></thead>
  <tbody>
    <tr><th scope="row">Protects</th><td>Federal Contract Information (FCI)</td><td>Controlled Unclassified Information (CUI)</td></tr>
    <tr><th scope="row">Requirements</th><td><a href="/cmmc-level-1-requirements">15 safeguarding requirements</a>, ${cite("far-52-204-21", "FAR 52.204-21")}</td><td><a href="/cmmc-level-2-requirements">110 requirements</a>, ${cite("nist-800-171r2", "NIST SP 800-171 Rev. 2")}</td></tr>
    <tr><th scope="row">Assessment</th><td>Self-assessment every year</td><td>Self-assessment or third-party (C3PAO) assessment every three years, as the contract states (<a href="${SELF_VS_C3PAO_PATH}">self vs C3PAO, row by row</a>)</td></tr>
    <tr><th scope="row">Affirmation</th><td>Annual, by a senior official, in SPRS</td><td>After each assessment and annually, in SPRS</td></tr>
    <tr><th scope="row">POA&amp;M allowed?</th><td>No: every requirement must be met</td><td>Yes, for a conditional status: score of at least 88/110, only eligible items open, closed within 180 days (${cite("cfr-170-21", "32 CFR 170.21")})</td></tr>
    <tr><th scope="row">Score</th><td>Met or not met</td><td>SPRS score from 110 down to -203 (${cite("dod-methodology", "DoD Assessment Methodology")})</td></tr>
  </tbody>
</table></div>
<h2>Which level does my shop need?</h2>
<p>Look at what you receive. Purchase orders, delivery schedules and ordinary contract paperwork are FCI, which means Level 1.
Drawings, specifications or data marked CUI (often with a distribution statement and a CUI banner) mean Level 2.
How to tell the two apart, with the legal definitions and the usual paperwork sorted, is on <a href="/fci-vs-cui">FCI vs CUI</a>.
All 15 Level 1 requirements, with the objectives an assessment checks, are on the <a href="/cmmc-level-1-requirements">Level 1 requirements</a> page.
The solicitation names the level (DFARS 252.204-7025); what each cyber clause on the order asks is on
<a href="/dfars-cybersecurity-clauses">DFARS cybersecurity clauses explained</a>. When in doubt, ask your prime or the contracting officer in writing.</p>
<h2>What is an SPRS score?</h2>
<p>It is the number you post in the Supplier Performance Risk System for a Level 2 self-assessment. Start at 110 and subtract
1, 3 or 5 points for each of the 110 requirements you do not meet. Missing multi-factor authentication or FIPS-validated
encryption can cost 5 points each, and without an SSP the assessment cannot be completed at all. Work yours out with the free
<a href="/sprs-score-calculator">SPRS score calculator</a>.</p>
<h2>What do the SSP and POA&amp;M have to say?</h2>
<p>The System Security Plan describes the boundary of the system that handles FCI or CUI (which machines, people, rooms and
cloud services), and for each requirement how it is met. The Plan of Action and Milestones lists each requirement that is not
met yet, what you will do and by when. Not every requirement may be on it: see
<a href="/cmmc-poam-eligible-requirements">which requirements can go on a POA&amp;M</a>, all 110 listed.</p>
<h2>What usually puts a small shop in Level 2 scope</h2>
<p>CUI rarely stays in one place. A drawing arrives by email, is saved to a shared folder, opened on a CAM workstation, turned
into a program that goes to a machine controller, and printed for the operator and the inspector. Each of those is a system or
a piece of media that may be in scope. Shops often cut the work by keeping CUI in one enclave: one email account or file share
for CUI jobs, a small set of workstations, and a written procedure for prints. Whether that fits your shop is a scoping
decision under 32 CFR 170.19, worth getting right before you write the SSP; the free
<a href="${GUIDES.url}cmmc-scoping-worksheet.html">CMMC scoping worksheet</a> sorts your
assets into its categories, and <a href="/cmmc-enclave">CMMC enclave or whole company</a> counts one shop under both.</p>
<h2>Two common mistakes</h2>
<ul>
  <li><strong>Posting 110 because the policies exist.</strong> A requirement is met when it is implemented and you have
  evidence, not when a template says it is. A senior official affirms the score you post, and a false affirmation carries
  legal risk.</li>
  <li><strong>Treating the Phase 2 suspension as a pause on everything.</strong> DFARS 252.204-7012 and the SPRS score
  requirements of 7019 and 7020 did not stop on 13 Jul 2026.</li>
</ul>
<h2>Where does the rollout stand?</h2>
<p>Phase 1, in effect since 10 Nov 2025, mainly brings Level 1 and Level 2 self-assessments into contracts (${cite("dod-cio-cmmc", "DoD CIO")}).
Phase 2 would have made third-party Level 2 assessments a general contract condition from 10 Nov 2026; it was suspended on
13 Jul 2026 while a reform task force reviews the program (${cite("war-gov-phase2", "release")}). The underlying rule, 32 CFR Part 170, was not repealed,
and the safeguarding duties of ${cite("dfars-7012", "DFARS 252.204-7012")} still apply to CUI. Every phase, its date and the November 2028 switch are on the <a href="${TIMELINE_PATH}">CMMC timeline</a>.</p>
<h2>Where does ISO 9001 fit?</h2>
<p>ISO 9001 (and AS9100 for aerospace) is a quality management standard, separate from CMMC. It does not count toward a CMMC
assessment, but both need controlled documents, records, internal audits and corrective actions, so a small shop can run them
from one place.</p>
<h2>Common questions</h2>
${levelFaq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
${sourcesList(["dod-cio-cmmc", "war-gov-phase2", "crowell-phase2", "wiley-pause", "igc-task-force", "cfr-170", "cfr-170-21", "far-52-204-21", "nist-800-171r2", "dod-methodology", "dfars-7012"])}
${cta}`,
    },
    {
      path: "/what-it-does",
      kind: "page",
      title: `What it does and does not do · ${SITE_NAME}`,
      description:
        "What the workspace does (SSP, POA&M, SPRS score, evidence, ISO 9001 records) and what it does not (certify you, assess you, store CUI or promise a score).",
      changefreq: "monthly",
      priority: 0.8,
      body: `<h1>What it does, and what it does not do</h1>
<p class="lead">A workspace for the person in a small shop who has been handed CMMC on top of their real job.
${open ? 'Everything on the left is in the workspace today; what each plan includes is on the <a href="/pricing">pricing page</a>.' : "It is in early access: the list below is what we are building with the first shops."}</p>
<div class="two-col">
<section>
  <h2>Does</h2>
  <ul class="check">
    <li>Asks plain questions about your shop (machines, network, who has access, which vendors and clouds) and drafts the SSP from your answers only. Anything you have not answered stays marked as a gap; nothing is filled in for you.</li>
    <li>Tracks each of the 15 Level 1 or 110 Level 2 requirements as met, not met or not applicable, with the evidence you attach. Upload a file once and link it to every requirement it backs (the access control policy behind 3.1.1, 3.1.2 and 3.1.5, one training roster behind 3.2.1 and 3.2.2): it shows on each requirement page, counts in each SSP entry, is hashed once and lists every requirement on the artifact hash list.</li>
    <li>Hashes every evidence file with SHA-256 as it arrives and downloads the <a href="/cmmc-artifact-hashing">artifact hash list</a> a C3PAO asks for, with a keep-until date six years from your CMMC Status Date. The dashboard lists every requirement you marked implemented that has no evidence file or recorded hash yet (a cloud or managed service provider's responsibility matrix, linked once, covers the requirements it gives wholly to that provider), and the requirements list filters to them, so the gaps an assessor would find first are a work list before you enter a score in SPRS. A file can also be tagged to the assessment objectives it shows (3.1.1[a], 3.1.1[d]), the way an assessor checks them, and a requirement's page names every objective you marked met that no file backs; the dashboard lists those objectives across all 110 requirements, with a filter for them in the requirements list.</li>
    <li>Imports the self-assessment spreadsheet you already keep: choose the Excel workbook (or a CSV), preview which requirements change, then apply. The workbook is read in your browser and only the assessment sheet is sent. Statuses, owners, notes and implementation statements come across; rows it cannot read are listed by line, not guessed.</li>
    <li>Keeps the Level 2 asset inventory by the five scoping categories of 32 CFR 170.19(c), and imports the asset list you already have (an Excel workbook, a CSV, the CSV from the free scoping worksheet, or the free <a href="${ASSET_PATH}">asset inventory template</a>). The category is your decision: a row without one is listed, not guessed. Link your network diagram of the assessment scope to the inventory, and the SSP names it.</li>
    <li>Records your external service providers (MSP, MSSP, cloud) by table 4 of 32 CFR 170.19(c)(2): what each holds, the FedRAMP basis for a cloud provider with CUI, and which requirements it carries or shares, read from the provider's own customer responsibility matrix (.xlsx or CSV) in your browser. The SSP's provider section is written from it. Try the reader free on <a href="/cmmc-customer-responsibility-matrix">the CRM page</a>.</li>
    <li>Calculates your SPRS score with the DoD Assessment Methodology weights and shows which open items cost the most points.</li>
    <li>Builds the POA&amp;M, flags requirements that may not sit on one, and reminds owners before the 180-day close-out. Already keep one in Excel? Import it: dates written month first (12/31/2026) or day first (31/12/2026) are read in the order the sheet uses, and anything unclear is listed by line, not guessed.</li>
    <li>Keeps the subcontractor and supplier register DFARS 252.204-7021 asks for: what each order sends (CUI, FCI or neither), the level flowed down, the supplier's CMMC status, its date and latest affirmation, and whether the status was checked before award, with the date each stops being current. Imports the approved-supplier list you already keep in Excel (or start from the free <a href="/approved-supplier-list-template">approved supplier list template</a>, whose CMMC columns it reads); what an order sends is never guessed, and an approval column such as "Approved" is never read as a CMMC status. Log each delivery as it comes in (the date the PO promised, the date it arrived, the pieces rejected at receiving and the NCR raised for them) and each supplier's on-time and accepted share over the last year works itself out, worst first, ready for your supplier evaluation (ISO 9001 8.4) and the management review's supplier performance input. The app sets no pass mark; your approved-supplier rules do.</li>
    <li>Reminds the senior official about the annual affirmation and keeps the record of what was affirmed and when.</li>
    <li>Answers the questions primes send their suppliers every year (CMMC level and status, SPRS score and affirmation date, open POA&amp;M items, cloud services holding CUI and their FedRAMP basis, incident reporting, flow-down to your own suppliers) from the records you already keep, each answer naming the tab it came from and "not recorded" where you have nothing, as a Word file for the prime and a CSV with the to-dos.</li>
    <li>Keeps ISO 9001 / AS9100 records (document control, internal audits, corrective actions) beside the CMMC work, and imports the master document list you already keep in Excel (or start from the free <a href="/document-master-list-template">document master list template</a>, whose columns it reads). A revision counts as released only where your list gives its approval date; the rest come in as drafts, listed by line, not guessed. Link the approved file of each revision as its controlled copy: the history keeps its name and SHA-256, so you can show an auditor which file was released. Each internal audit downloads as a report: scope, auditor, findings with what was seen and the corrective action each opened, and what is still open. Already plan your internal audits in a spreadsheet? Import the schedule (or start from the free <a href="/internal-audit-schedule-template">internal audit schedule template</a>, whose columns it reads), one audit per row, or the grid many shops keep with a column per month and an X in each month a process is audited: each needs a planned date (a month will do), the clauses or process and the auditor, an audit counts as done only where the row gives the date it was done, and the programme downloads as CSV in the same columns. Keeps the gauge list too: every caliper, micrometer and pin gauge with its interval, certificate and due date, a recall list of what is overdue or due in 30 days (on the dashboard, and as alarms in your own calendar 60 and 7 days ahead), and, when a gauge is found out of tolerance, a record of what it measured since its last good calibration. Already keep a gauge list in Excel? Import it (or start from the free <a href="/gauge-calibration-log-template">gauge calibration log template</a>, whose columns it reads): a last calibration is recorded only where the list gives its result or you state it, so nothing on the list is a calibration nobody can vouch for. Keeps the log of nonconforming parts (NCRs) too: where they were found, the disposition with who decided it and when, the re-inspection of reworked parts, a corrective action opened from an NCR in one click, the parts that keep coming back, and what the bad parts cost you: enter a cost on each NCR and see the last twelve months by disposition, part and month, ready for a scrap-cost objective and the management review. Already keep a red-tag log in Excel? Import it (or start from the free <a href="/ncr-log-template">NCR log template</a>): your NCR numbers are kept, and a disposition comes in only where the row says who and when. Your corrective-action (CAR or CAPA) log imports the same way: your CAR numbers are kept, open actions keep their owners and due dates, and an action counts as closed only where the row gives the date it was checked. The ISO 9001 checklist's row for customer property (clause 8.5.3) also shows the evidence filed on MP.L2-3.8.1 or AC.L2-3.1.3, since customer drawings are often CUI (start from the free <a href="/customer-property-log-template">customer property log</a>, and upload it as evidence).</li>
    <li>Keeps the receiving log for ISO 9001 8.4: each delivery's promised and received dates and the pieces rejected at receiving, with each supplier's on-time and accepted share over the last year worked out, worst first. Imports the receiving log you already keep in Excel or CSV: suppliers are matched by name to your list, never added from a row, and on time is read only from a promised date, not from an on-time yes or no.</li>
    <li>Keeps your quality objectives (ISO 9001 6.2) as records (or start from the free <a href="/iso-9001-quality-objectives-template">quality objectives template</a>, which counts the months the same way): on-time delivery, returns in ppm, first article passed first time, each with an at-least or at-most target, an owner and a result per month. The management review (or start from the free <a href="/iso-9001-management-review-template">management review template</a>) then fills in its objectives input from those months (met in 8 of 11, the latest result, the months nobody recorded) instead of someone copying figures off a whiteboard, and the results download as a CSV. NCR counts, pieces found wrong and scrap cost can fill their months straight from the NCR log, and calibrations done on time and gauges found out of tolerance straight from the gauge list, and supplier deliveries on time and pieces rejected at receiving straight from the receiving log, so nobody adds them up at month end. On-time delivery comes from the shipments export your ERP already makes (JobBOSS, E2, ProShop or a spreadsheet, with a promised date and a ship date per line): each ended month gets the share of lines shipped on time, for every customer or for one prime, with the late lines named in the month's note. An objective missed two months running offers a corrective action, opened in the log with the missed months already written in.</li>
    <li>Reviews your suppliers the way AS9100D 8.4.1.1 asks: log each delivery and every supplier's on-time and accepted shares over the last year work themselves out. Set your own pass marks (the app suggests none) and a review interval, and each supplier is flagged when it falls below a mark or its review is due. You record the review date and your decision, every review is kept (last year's as well as this year's, for the registrar), and the management review lists the reviews due.</li>
    <li>Keeps the cyber incident register (3.6.1, 3.6.2) with the DFARS 252.204-7012 clocks: the DIBNet report due 72 hours after discovery and images kept at least 90 days after it. Beside it, the incident response plan an assessor asks to see before any incident: who leads, who files on DIBNet and holds the medium assurance certificate (with its expiry in your calendar), who inside and outside the company is told, and your own procedure for each of the six phases 3.6.1 names. Record each tabletop exercise for 3.6.3, with its findings and actions, and the next test date follows from the interval you choose. On every plan, the free one included.</li>
    <li>Keeps personnel and training records for 3.2.1 to 3.2.3 and 3.9.1 to 3.9.2: each person's security awareness, role-based and insider threat training with its refresher date on your interval, screening before CUI access, and the date access was removed when someone left or transferred. Imports a roster or a training provider's completion export (or start from the free <a href="${TRAINING_PATH}">training records template</a>, and keep each departure's steps in the free <a href="${OFFBOARDING_PATH}">offboarding checklist</a>; the training template's columns are the People export's own); a training date never moves backwards, and which requirement a course counts for is your choice, never read from its title.</li>
    <li>Exports the SSP, POA&amp;M and score worksheet as documents you own and can hand to an assessor or prime.</li>
  </ul>
</section>
<section>
  <h2>Does not</h2>
  <ul class="cross">
    <li>Certify your shop. We are not a C3PAO or an assessor, and we are not affiliated with or endorsed by the DoD or the Cyber AB.</li>
    <li>Guarantee a score, an assessment result or a contract award. The score is what your own evidence supports.</li>
    <li>Post to SPRS or sign the affirmation for you. Your senior official does that, in SPRS.</li>
    <li>Fix your network. It tells you what is missing; your IT person or MSP closes the gap.</li>
    <li>Hold CUI. The workspace is for documents <em>about</em> your system, not the controlled drawings themselves (see <a href="/security">security</a>).</li>
    <li>Give legal advice. For contract questions, ask your contracting officer or counsel.</li>
  </ul>
</section>
</div>
${statusBox()}
<h2>Also for the same shops</h2>
<p><a href="${JOBSHOP.url}">${JOBSHOP.name}</a>: ${JOBSHOP.pitch}</p>
${cta}`,
    },
    {
      path: "/security",
      kind: "page",
      title: `Security: how your documents are stored · ${SITE_NAME}`,
      description:
        "How the workspace stores your SSP, POA&M and evidence: encryption, per-shop separation, access, retention and export, and why CUI itself does not belong in it.",
      changefreq: "monthly",
      priority: 0.7,
      body: `<h1>Security: how your documents are stored</h1>
<p class="lead">An SSP is a map of your weak spots, so we treat it like one. ${open ? "This page describes how the workspace stores your documents today; the workspace's own privacy policy is the binding text." : "The workspace is in early access: this page\ndescribes how it is designed to store your documents, and will be updated with the date of each change as it ships."}</p>
<h2>Do not upload CUI</h2>
<p>The workspace is for documents about your system: the SSP, the POA&amp;M, policies, screenshots and records that show a
requirement is met. It is not a CUI enclave and is not FedRAMP authorized, so controlled drawings, specifications and other
CUI stay in the environment you use for CUI. If your prime or your own policy treats your SSP as CUI, keep the signed
copy there too and use the workspace for drafting with the CUI details left out.</p>
<h2>Where and how documents are stored</h2>
<ul>
  <li><strong>Hosting.</strong> The application runs on Cloudflare Workers. Records and evidence files are kept in Cloudflare
  D1 (files may move to Cloudflare R2 as storage grows), which Cloudflare encrypts at rest; every connection uses TLS.</li>
  <li><strong>Separation between shops.</strong> Every record carries your shop's id and every query filters by it; every file key
  starts with your shop's own prefix. Automated tests try to read one shop's records as another shop and must fail.</li>
  <li><strong>Access.</strong> Only people your shop adds can sign in to its workspace, with roles (owner, admin, editor, viewer).
  Our staff do not open your documents unless you ask for support on a specific item.</li>
  <li><strong>AI drafting.</strong> Draft wording is generated only from your own answers and is marked as a draft for you to
  check. Your documents are not used to train AI models.</li>
  <li><strong>Export and deletion.</strong> You can export everything at any time. When you close the account, your documents
  and evidence files are deleted; provider backups and logs roll off on their normal schedules${open ? ` (<a href="/privacy-policy">privacy policy</a>, "Retention")` : ""}.</li>
  <li><strong>Logs.</strong> Request logs record what happened (who, which record, when), not the content of your documents.</li>
</ul>
<h2>What this site stores today</h2>
${
  open
    ? `<p>This marketing site stores nothing that identifies you: no forms and no cookies. Like the rest of marisstella.app it loads
Cloudflare Web Analytics, which counts visits without cookies or an identifier. The free SPRS calculator runs in your browser and
sends nothing. See the <a href="/privacy">privacy notice</a>.</p>`
    : `<p>This marketing site stores only the early-access list: your email address, the level and shop size you chose, the wording you
agreed to, and a salted hash of your IP address for abuse limits. Unconfirmed sign-ups are deleted after 30 days, or once the last
confirmation link has expired if that is later (a link works for 7 days). See the
<a href="/privacy">privacy notice</a>.</p>`
}
<h2>Reporting a security issue</h2>
<p>Reply to any email from us with "security" in the subject. Please do not test against other people's data.</p>
${cta}`,
    },
    {
      path: "/sprs-score-calculator",
      kind: "faq",
      title: `Free SPRS score calculator (NIST SP 800-171) · ${SHORT_NAME}`,
      description:
        "Free SPRS score calculator: tick the NIST SP 800-171 requirements you do not meet yet; get your score, the costliest gaps and whether a POA&M can cover them.",
      changefreq: "monthly",
      priority: 0.9,
      faq: sprsFaq,
      body: `<h1>Free SPRS score calculator</h1>
<p class="lead">Tick the NIST SP 800-171 requirements your shop does not fully meet yet. You get the score you would post in
SPRS under the ${cite("dod-methodology", "DoD Assessment Methodology")}, which gaps cost the most points, and whether the
open items could sit on a POA&amp;M for a Conditional Level 2 (Self) status (${cite("cfr-170-21", "32 CFR 170.21")};
<a href="/cmmc-poam-eligible-requirements">every requirement's POA&amp;M rule</a>).
No sign-up, and nothing you tick is stored. Rather keep it in Excel? The free
<a href="/cmmc-self-assessment-spreadsheet">self-assessment spreadsheet</a> works out the same score.</p>
${statusBox()}
${RESULT_MARKER}
<h2>How the score works</h2>
<p>Start at 110. Each of the 110 requirements you do not fully meet subtracts its point value: 5, 3 or 1. Two requirements
have a partial value of 3 instead of 5: multi-factor authentication (3.5.3) used for remote and privileged users but not yet
for everyone, and encryption of CUI (3.13.11) that is not FIPS-validated (<a href="${FIPS_PATH}">what FIPS-validated means</a>). The system security plan (3.12.4) has no points,
but without one no score can be produced. With every point-bearing requirement open, the score is ${MIN_SCORE}.</p>
${renderForm()}
<h2>Common questions</h2>
${sprsFaq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<h2>Posting the score</h2>
<p>Once you have a number, <a href="${SPRS_SUBMIT_PATH}">how to submit your SPRS score</a> walks the PIEE role, the Basic
Assessment or CMMC self-assessment entry, and the affirmation, from DoD's own SPRS guides.</p>
<section class="sibling">
  <h2>Keep the score current instead of recalculating it</h2>
  <p>${SHORT_NAME} keeps each requirement's status, owner and evidence next to your SSP and POA&amp;M, so the score moves as
  you close items. Read <a href="/what-it-does">what it does</a> or <a href="/pricing">${open ? "the plans" : "the proposed prices"}</a>.</p>
</section>
${sourcesList(["dod-methodology", "cfr-170", "cfr-170-21", "nist-800-171r2", "dfars-7012"])}
${cta}`,
    },
    poamRulesPage({ cite, statusBox, sourcesList, cta }),
    level1RequirementsPage({ cite, statusBox, sourcesList, cta }),
    ...level1RequirementPages({ cite, statusBox, sourcesList, cta }),
    level2RequirementsPage({ cite, statusBox, sourcesList, cta }),
    ...familyPages({ cite, statusBox, sourcesList, cta }),
    ...requirementPages({ cite, statusBox, sourcesList, cta }),
    rev2VsRev3Page({ cite, statusBox, sourcesList, cta }),
    dfarsClausesPage({ cite, statusBox, sourcesList, cta }),
    fciCuiPage({ cite, statusBox, sourcesList, cta }),
    itarPage({ cite, statusBox, sourcesList, cta }),
    policyTemplatesPage({ cite, statusBox, sourcesList, cta }),
    cncPage({ cite, statusBox, sourcesList, cta }),
    enclavePage({ cite, statusBox, sourcesList, cta }),
    timelinePage({ cite, statusBox, sourcesList, cta }),
    crmPage({ cite, statusBox, sourcesList, cta, open }),
    cloudProvidersPage({ cite, statusBox, sourcesList, cta }),
    fipsPage({ cite, statusBox, sourcesList, cta }),
    cuiEmailPage({ cite, statusBox, sourcesList, cta }),
    mfaPage({ cite, statusBox, sourcesList, cta }),
    loginBannerPage({ cite, statusBox, sourcesList, cta }),
    sprsSubmitPage({ cite, statusBox, sourcesList, cta }),
    hashPage({ cite, statusBox, sourcesList, cta, open }),
    selfVsC3paoPage({ cite, statusBox, sourcesList, cta }),
    assessmentSheetPage({ cite, statusBox, sourcesList, cta, paidOn: launch.paidOn }),
    poamTemplatePage({ cite, statusBox, sourcesList, cta, paidOn: launch.paidOn }),
    sspTemplatePage({ cite, statusBox, sourcesList, cta, paidOn: launch.paidOn }),
    gaugeLogPage({ cite, statusBox, sourcesList, cta, paidOn: launch.paidOn }),
    customerPropertyPage({ cite, sourcesList, cta }),
    ncrLogPage({ cite, sourcesList, cta, paidOn: launch.paidOn }),
    contractReviewPage({ cite, sourcesList, cta }),
    auditSchedulePage({ cite, sourcesList, cta, paidOn: launch.paidOn }),
    managementReviewPage({ cite, sourcesList, cta, paidOn: launch.paidOn }),
    qualityObjectivesPage({ cite, sourcesList, cta, paidOn: launch.paidOn }),
    documentListPage({ cite, sourcesList, cta, paidOn: launch.paidOn }),
    supplierListPage({ cite, sourcesList, cta, paidOn: launch.paidOn }),
    counterfeitPage({ cite, sourcesList, cta, paidOn: launch.paidOn }),
    visitorLogPage({ cite, statusBox, sourcesList, cta }),
    physicalAccessPage({ cite, statusBox, sourcesList, cta }),
    remoteAccessPage({ cite, statusBox, sourcesList, cta }),
    accessListPage({ cite, statusBox, sourcesList, cta }),
    boundaryPage({ cite, statusBox, sourcesList, cta }),
    patchLogPage({ cite, statusBox, sourcesList, cta }),
    maintenanceLogPage({ cite, statusBox, sourcesList, cta }),
    authPage({ cite, statusBox, sourcesList, cta }),
    leastPrivilegePage({ cite, statusBox, sourcesList, cta }),
    securityAssessmentPage({ cite, statusBox, sourcesList, cta }),
    auditLogPage({ cite, statusBox, sourcesList, cta }),
    configManagementPage({ cite, statusBox, sourcesList, cta }),
    sanitizationPage({ cite, statusBox, sourcesList, cta }),
    mediaLogPage({ cite, statusBox, sourcesList, cta }),
    mobileDevicePage({ cite, statusBox, sourcesList, cta }),
    scProtectionPage({ cite, statusBox, sourcesList, cta }),
    incidentPlanPage({ cite, statusBox, sourcesList, cta }),
    riskAssessmentPage({ cite, statusBox, sourcesList, cta }),
    trainingRecordsPage({ cite, sourcesList, cta, paidOn: launch.paidOn }),
    offboardingPage({ cite, statusBox, sourcesList, cta }),
    assetInventoryPage({ cite, sourcesList, cta, paidOn: launch.paidOn }),
    comparePage({ cite, statusBox, sourcesList, cta, paidOn: launch.paidOn }),
    open
      ? pricingPage(launch)
      : {
          path: "/pricing",
          kind: "pricing",
          title: `Pricing (proposed, early access) · ${SITE_NAME}`,
          description: `Proposed plans: Level 1 free, Level 2 with SSP, POA&M and SPRS score ${usd(publicPlans().find((p) => p.priceCents > 0).priceCents)}/month, compared with FutureFeed, PreVeil Pass and consultant fees. Free during early access.`,
          changefreq: "monthly",
          priority: 0.8,
          body: `<h1>Pricing</h1>
<p class="lead">Early access is free. These are the prices we propose to charge after launch, billed annually;
they may change before then, and we will tell everyone on the list first.</p>
<ul class="plans">
${publicPlans()
  .map(
    (p) =>
      `  <li${p.key === "level2" ? ' class="featured"' : ""}><h2>${p.name}</h2>${
        p.priceCents === 0
          ? `<p class="price">$0<span>/month</span></p><p class="muted">Free, no card</p>`
          : `<p class="price">${usd(p.priceCents)}<span>/month</span></p><p class="muted">or ${usd(p.annualPriceCents)} a year</p>`
      }
  <ul>${p.features.map((f) => `<li>${f}</li>`).join("")}</ul></li>`,
  )
  .join("\n")}
</ul>
<p>The prices come from the workspace's own plan catalog, so this page and checkout cannot disagree. No plan certifies your shop or guarantees a score.</p>
<h2>How this compares</h2>
<div class="table-wrap"><table>
  <caption>Published prices, checked ${humanDate(STATUS_CHECKED)}</caption>
  <thead><tr><th scope="col">Option</th><th scope="col">Price</th><th scope="col">What it includes</th></tr></thead>
  <tbody>
    <tr><td>${cite("futurefeed-pricing", "FutureFeed")} Innovator + Level 2 add-on</td><td>$99/mo billed annually + $1,008/yr (about $183/mo)</td><td>Compliance platform for shops of 25 or fewer FTEs</td></tr>
    <tr><td>${cite("preveil-pass", "PreVeil Pass")}</td><td>$450/mo for 3 users, 12 months prepaid</td><td>Encrypted email and file sharing for CUI plus a compliance kit; a different scope from ours</td></tr>
    <tr><td>Consultant-written SSP and POA&amp;M</td><td>$3,000–$25,000 (${cite("preveil-costs", "PreVeil")}); $3,500–$20,000 (${cite("secureframe-consultant", "Secureframe")})</td><td>Documents written for you; upkeep usually extra</td></tr>
  </tbody>
</table></div>
<h2>Why these numbers</h2>
<p>Level 1 is 15 requirements and a pass or fail, so it is free. A year of Level 2 costs less than the low end of a consultant
engagement, and the documents stay current as your shop changes. FutureFeed costs less for Level 2 if a compliance checklist
is all you need. If you handle CUI you still need a place to store it; we do not replace that.</p>
${cta}`,
        },
    {
      path: "/early-access",
      kind: "page",
      title: `Join early access · ${SITE_NAME}`,
      description:
        "Join the early-access list for the CMMC Level 1/2 and ISO 9001 workspace for small machine shops. Double opt-in: one confirmation email, nothing more unless you confirm.",
      changefreq: "monthly",
      priority: 0.9,
      body: `<h1>Join early access</h1>
<p class="lead">We are building this with a small group of machine shops. Early access is free; in return we ask for
feedback on what the workspace gets wrong.</p>
<form class="signup" method="post" action="/api/early-access">
  <label for="email">Work email</label>
  <input id="email" name="email" type="email" required maxlength="254" autocomplete="email">
  <label for="level">Which level do your contracts call for?</label>
  <select id="level" name="level">
    <option value="unsure">Not sure yet</option>
    <option value="l1">Level 1 (FCI only)</option>
    <option value="l2">Level 2 (we handle CUI)</option>
  </select>
  <label for="size">People in the shop</label>
  <select id="size" name="size">
    <option value="">Prefer not to say</option>
    <option value="1-9">1–9</option>
    <option value="10-49">10–49</option>
    <option value="50-249">50–249</option>
    <option value="250+">250 or more</option>
  </select>
  <div class="hp" aria-hidden="true"><label for="website">Leave this empty</label><input id="website" name="website" tabindex="-1" autocomplete="off"></div>
  <label class="consent"><input type="checkbox" name="consent" value="yes" required> ${CONSENT_TEXT}</label>
  <button type="submit" class="button">Send me the confirmation email</button>
</form>
<p class="muted">We store what you enter here as described in the <a href="/privacy">privacy notice</a>. No testimonials,
no sales calls unless you ask for one.</p>`,
    },
    ...(open ? legalPages() : []),
    open
      ? privacyPage(launch)
      : {
          path: "/privacy",
          kind: "page",
          title: `Privacy notice for the early-access list · ${SITE_NAME}`,
          description:
            "What the early-access list stores (email, chosen level and shop size, consent wording, hashed IP), why, for how long, and how to leave it.",
          changefreq: "yearly",
          priority: 0.3,
          body: `<h1>Privacy notice for the early-access list</h1>
<p>Last updated ${humanDate(STATUS_CHECKED)}.</p>
<h2>What we store</h2>
<ul>
  <li>Your email address, the CMMC level and shop size you chose (both optional), the page you signed up on and the version of the consent wording you saw.</li>
  <li>A salted hash of your IP address, used only to limit abuse of the form. We never store the raw address.</li>
  <li>When we sent the confirmation email and when you confirmed.</li>
</ul>
<h2>Why</h2>
<p>To send one confirmation email and, once you confirm, early-access news about this product. Nothing is sold or shared
except with the services that run the site (Cloudflare for hosting, the database and email delivery).</p>
<h2>Who can see it</h2>
<p>Only the people who run ${SITE_NAME} can see the list: your email address, the page you signed up on, whether you
confirmed, and the date. Each time they view it, that view is logged.</p>
<h2>How long</h2>
<p>Unconfirmed addresses are deleted after 30 days, or once the last confirmation link has expired if that is later (a link
works for 7 days). Confirmed addresses stay until you leave the list or the early-access
program ends.</p>
<h2>Leaving</h2>
<p>Every email has a link that deletes your entry. You can also reply to any email and ask.</p>
<p>No cookies are used on this site. Cloudflare Web Analytics counts visits without cookies or an identifier for you.</p>`,
        },
    // Utility pages: noindex, left out of the sitemap and llms.txt.
    {
      path: "/early-access/check-email",
      indexable: false,
      title: `Check your email · ${SITE_NAME}`,
      description: "We sent a confirmation link if the address can receive one.",
      body: `<h1>Check your email</h1>
<p class="lead">If that address can receive mail, a confirmation link is on its way. It works for 7 days.</p>
<p>Nothing else is sent unless you confirm. Not there after a few minutes? Check spam, or <a href="/early-access">try again</a> in ten minutes.</p>`,
    },
    {
      path: "/early-access/confirmed",
      indexable: false,
      title: `You're on the list · ${SITE_NAME}`,
      description: "Your early-access sign-up is confirmed.",
      body: `<h1>You're on the list</h1>
<p class="lead">Thanks. We will write when there is a workspace for you to try. Every email has a link to leave the list.</p>
<p>Meanwhile: <a href="/cmmc-level-1-vs-level-2">CMMC Level 1 vs Level 2</a> · <a href="${JOBSHOP.url}">${JOBSHOP.name}</a></p>`,
    },
    {
      path: "/early-access/link-expired",
      indexable: false,
      title: `Link expired · ${SITE_NAME}`,
      description: "That link is not valid any more.",
      body: `<h1>That link is not valid any more</h1>
<p>Confirmation links work once and for 7 days. <a href="/early-access">Sign up again</a> to get a fresh one.</p>`,
    },
    {
      path: "/early-access/invalid",
      indexable: false,
      title: `Check the form · ${SITE_NAME}`,
      description: "The sign-up form was missing something.",
      body: `<h1>Please check the form</h1>
<p>We need a valid email address and your agreement to the wording next to the checkbox. <a href="/early-access">Back to the form</a>.</p>`,
    },
    {
      path: "/early-access/left",
      indexable: false,
      title: `You have left the list · ${SITE_NAME}`,
      description: "Your early-access entry was deleted.",
      body: `<h1>You have left the list</h1>
<p>Your entry is deleted. We will not email you again.</p>`,
    },
  ];
  const visible = open ? pages.filter((p) => !p.path.startsWith("/early-access")) : pages;
  return visible.map((p) => ({
    ...p,
    body: p.body.replaceAll(CTA_MARKER, ctaFor(launch, p.path)),
  }));
}

const usd = (cents) => `$${Math.round(cents / 100).toLocaleString("en-US")}`;

/**
 * The pricing page once the app is open: the app's own plans (plans.mjs, checked against
 * apps/cmmc/src/shared/plans.ts by test/plans.test.mjs), the paid ones "not on sale yet" until
 * checkout is live.
 * @param {import("./launch.mjs").Launch} launch
 * @returns {Page}
 */
export function pricingPage(launch) {
  const plans = publicPlans();
  const paid = plans.filter((p) => p.priceCents > 0);
  const card = (p) => {
    const price =
      p.priceCents === 0
        ? `<p class="price">$0<span>/month</span></p><p class="muted">Free, no card</p>`
        : `<p class="price">${usd(p.priceCents)}<span>/month</span></p><p class="muted">or ${usd(p.annualPriceCents)} a year${launch.paidOn ? "" : " · not on sale yet"}</p>`;
    const action =
      p.priceCents === 0
        ? `<p><a class="button" href="${signupUrl(launch, "/pricing")}">Start free</a></p>`
        : launch.paidOn
          ? `<p><a href="${signupUrl(launch, "/pricing")}">Start on Level 1, then upgrade from Billing</a></p>`
          : `<p class="muted">Start on Level 1 now; upgrade from the Billing tab once Level 2 plans go on sale.</p>`;
    return `<li${p.key === "level2" ? ' class="featured"' : ""}><h2>${p.name}</h2>${price}
  <p>${p.description}</p>
  <ul>${p.features.map((f) => `<li>${f}</li>`).join("")}</ul>${action}</li>`;
  };
  const cheapest = paid[0];
  return {
    path: "/pricing",
    kind: "pricing",
    title: `Pricing · ${SITE_NAME}`,
    description: `Level 1 free; Level 2 with SSP, POA&M and SPRS score ${usd(cheapest.priceCents)}/month, compared with FutureFeed, PreVeil Pass and consultant fees.`,
    changefreq: "monthly",
    priority: 0.8,
    body: `<h1>Pricing</h1>
<p class="lead">Level 1 is free for as long as you use it. ${
      launch.paidOn
        ? "Level 2 plans are billed monthly or yearly through Paddle, our reseller, and you can cancel any time."
        : "Level 2 plans are not on sale yet: the prices below are what they will cost, and you can start on Level 1 today."
    }</p>
<ul class="plans">
${plans.map(card).join("\n")}
</ul>
<p>AI statement drafts are counted per organization per calendar month and are always saved as drafts for you to check.
Drafting is switched on separately from sign-up; until it is, you write each statement yourself and nothing else changes.
No plan certifies your shop or guarantees a score. Refunds and cancellation: the <a href="/refunds">refund policy</a> (a full refund within 30 days of your first payment) and the <a href="/terms">terms</a>.</p>
<h2>How this compares</h2>
<div class="table-wrap"><table>
  <caption>Published prices, checked ${humanDate(STATUS_CHECKED)}</caption>
  <thead><tr><th scope="col">Option</th><th scope="col">Price</th><th scope="col">What it includes</th></tr></thead>
  <tbody>
    <tr><td>${cite("futurefeed-pricing", "FutureFeed")} Innovator + Level 2 add-on</td><td>$99/mo billed annually + $1,008/yr (about $183/mo)</td><td>Compliance platform for shops of 25 or fewer FTEs</td></tr>
    <tr><td>${cite("preveil-pass", "PreVeil Pass")}</td><td>$450/mo for 3 users, 12 months prepaid</td><td>Encrypted email and file sharing for CUI plus a compliance kit; a different scope from ours</td></tr>
    <tr><td>Consultant-written SSP and POA&amp;M</td><td>$3,000–$25,000 (${cite("preveil-costs", "PreVeil")}); $3,500–$20,000 (${cite("secureframe-consultant", "Secureframe")})</td><td>Documents written for you; upkeep usually extra</td></tr>
  </tbody>
</table></div>
<h2>Why these numbers</h2>
<p>Level 1 is 15 requirements and a pass or fail, so it is free. A year of Level 2 (${usd(cheapest.annualPriceCents)}) costs less
than the low end of a consultant engagement, and the documents stay current as your shop changes. FutureFeed costs less for
Level 2 if a compliance checklist is all you need; this workspace adds the POA&amp;M rules, the asset inventory and the
ISO 9001 records in one place. If you handle CUI you still need a place to store it; we do not replace that.
More options, enclaves and consultants included: <a href="${COMPARE_PATH}">CMMC compliance software compared</a>.</p>
${CTA_MARKER}`,
  };
}

/**
 * The privacy notice once the app is open: this site keeps nothing; the app has its own policy.
 * @param {import("./launch.mjs").Launch} launch
 * @returns {Page}
 */
export function privacyPage(launch) {
  const app = signinUrl(launch);
  return {
    path: "/privacy",
    kind: "page",
    title: `Privacy notice for this site · ${SITE_NAME}`,
    description:
      "This site stores nothing that identifies you: no forms, no cookies, only cookieless visit counts. The workspace's own privacy policy covers your account.",
    changefreq: "yearly",
    priority: 0.3,
    body: `<h1>Privacy notice for this site</h1>
<p>Last updated 28 Nov 2026.</p>
<h2>This site</h2>
<p>These pages have no forms or cookies, and keep nothing that identifies you. The free SPRS calculator works out
your score in your browser: the requirements you tick go into the page address only, and nothing is sent to us. The host,
Cloudflare, keeps its usual request logs.</p>
<h2>Visit counts</h2>
<p>Like the rest of marisstella.app, these pages load Cloudflare Web Analytics, which counts page views, the page you came
from and how fast pages load. It sets no cookies and keeps no identifier for you, so the counts are aggregate. Blocking scripts
from <code>static.cloudflareinsights.com</code> stops it and the pages still work. The site's
<a href="https://marisstella.app/privacy/">privacy policy</a> has the details.</p>
<h2>The workspace</h2>
<p>Signing up happens in the workspace at <a href="${app}">${new URL(app).host}</a>, under its own
<a href="/privacy-policy">privacy policy</a> (what it stores, the services it uses, how long, and how to
close your account), its <a href="/terms">terms</a>, <a href="/refunds">refund policy</a> and
<a href="/acceptable-use">acceptable use policy</a>.</p>`,
  };
}

/** @type {readonly Page[]} The pages for the state launch.mjs names. */
export const PAGES = buildPages();

export { SOURCES };
