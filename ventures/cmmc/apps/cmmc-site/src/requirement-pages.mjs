// One page per CMMC Level 2 requirement ("/ac-l2-3-1-1" for AC.L2-3.1.1): the searches people
// make by requirement number ("AC.L2-3.1.1", "3.13.11 FIPS", "NIST 800-171 3.5.3"). Each page brings
// together what the site already holds about that one requirement, spread across four pages today:
// the official wording and SP 800-171A objectives (level2-requirements.mjs, from official-text.json),
// the DoD point value and partial credit (sprs.mjs), the 32 CFR 170.21 POA&M verdict (poam-rules.mjs),
// the Level 1 requirement it also serves (level1-requirements.mjs) and its fate in Rev. 3
// (rev2-vs-rev3.mjs, from NIST's OSCAL catalog). Nothing new is asserted here: every fact comes from
// those modules, and test/requirement-pages.test.mjs checks each page against them.
//
// Flat paths, not /requirements/ac-l2-3-1-1: the catalogue copy (platform/pages/cmmc-site.mjs)
// rewrites "/cmmc/x" links to "./x", which only works for pages at the top level.

import { NIST_IDS as ACCESS_IDS, ACCESS_LIST_PATH } from "./access-list.mjs";
import { ASSET_PATH } from "./asset-inventory.mjs";
import { NIST_IDS as AU_IDS, AUDIT_LOG_PATH } from "./audit-log.mjs";
import { AUTH_PATH, NIST_IDS as IA_IDS } from "./authentication.mjs";
import { LEVEL2_PAGES as BOUNDARY_L2, BOUNDARY_PATH } from "./boundary-register.mjs";
import { NIST_IDS as CM_IDS, CM_PATH } from "./config-management.mjs";
import { CUI_EMAIL_PATH, EMAIL_IDS } from "./cui-email.mjs";
import { NIST_IDS as IR_IDS, IR_PLAN_PATH } from "./incident-plan.mjs";
import { NIST_IDS as LP_IDS, LP_PATH } from "./least-privilege.mjs";
import { level1Requirements } from "./level1-requirements.mjs";
import {
  FAMILY_SHOWS,
  familyPath,
  LEVEL2_PATH,
  level2Requirements,
} from "./level2-requirements.mjs";
import { BANNER_ID, BANNER_PATH } from "./login-banner.mjs";
import { NIST_IDS as MA_IDS, MAINTENANCE_PATH } from "./maintenance-log.mjs";
import { MEDIA_LOG_PATH, NIST_IDS as MP_IDS } from "./media-protection.mjs";
import { SANITIZATION_PATH, NIST_IDS as SANITIZE_IDS } from "./media-sanitization.mjs";
import { NIST_IDS as MOBILE_IDS, MOBILE_PATH } from "./mobile-devices.mjs";
import { NIST_ID as OFFBOARDING_ID, OFFBOARDING_PATH } from "./offboarding-checklist.mjs";
import { PATCH_LOG_PATH, NIST_IDS as SI_IDS } from "./patch-antivirus-log.mjs";
import { NIST_IDS as PE_IDS, PHYSICAL_PATH } from "./physical-access.mjs";
import { POAM_PATH } from "./poam-rules.mjs";
import { TEMPLATE_PATH as POAM_TEMPLATE_PATH } from "./poam-template.mjs";
import { NIST_IDS as REMOTE_IDS, REMOTE_PATH } from "./remote-access.mjs";
import { crosswalk, REV3_PATH } from "./rev2-vs-rev3.mjs";
import { NIST_IDS as RA_IDS, RISK_PATH } from "./risk-assessment.mjs";
import { NIST_IDS as SC_IDS, SC_PATH } from "./sc-protection.mjs";
import { NIST_IDS as CA_IDS, CA_PATH } from "./security-assessment.mjs";
import { CONDITIONAL_MIN_SCORE, FAMILIES, MAX_SCORE, PARTIAL } from "./sprs.mjs";
import { NIST_IDS as TRAINING_IDS, TRAINING_PATH } from "./training-records.mjs";
import { NIST_IDS as VISITOR_IDS, VISITOR_LOG_PATH } from "./visitor-log.mjs";

/** "AC.L2-3.1.1" -> "/ac-l2-3-1-1" (the same slug as the Level 2 page's anchor). */
export const requirementPath = (code) => `/${code.toLowerCase().replaceAll(".", "-")}`;

const esc = (s) =>
  String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

const POAM_TEXT = {
  yes: "May go on a POA&amp;M",
  partial: "On a POA&amp;M only on partial credit",
  no: "Must be met before the assessment",
  never: "Never on a POA&amp;M",
};

/**
 * Every Level 2 requirement with what its page shows.
 * @returns {(ReturnType<typeof level2Requirements>[number] & { path: string, familyName: string,
 *   partial: string | null, level1: { id: string, name: string }[],
 *   rev3: ReturnType<typeof crosswalk>[number], rev3Into: { id: string, title: string | null }[] })[]}
 */
export function requirementEntries() {
  const l1 = level1Requirements();
  const cw = new Map(crosswalk().map((x) => [x.rev2, x]));
  const titleOf = new Map(crosswalk().map((x) => [x.rev3, x.title]));
  return level2Requirements().map((r) => {
    const fam = FAMILIES.find(([, code]) => code === r.family);
    const x = cw.get(r.nistId);
    if (!fam || !x) throw new Error(`no family or Rev. 3 entry for ${r.nistId}`);
    return {
      ...r,
      path: requirementPath(r.code),
      familyName: fam[2],
      partial: Object.hasOwn(PARTIAL, r.nistId) ? PARTIAL[r.nistId] : null,
      level1: l1
        .filter((q) => q.nistIds.includes(r.nistId))
        .map((q) => ({ id: q.id, name: q.name })),
      rev3: x,
      // A Rev. 3 number Rev. 2 never had has no Rev. 2 row, so no title from the crosswalk.
      rev3Into: x.into.map((id) => ({ id, title: titleOf.get(id) ?? null })),
    };
  });
}

function pointsLine(r) {
  if (r.weight === 0)
    return `No points: the score has no value without it, because a self-assessment cannot be completed without a current system security plan.`;
  const base = `${r.weight} point${r.weight === 1 ? "" : "s"} off the ${MAX_SCORE}-point SPRS score if not met.`;
  return r.partial
    ? `${base} Partial credit: 3 points instead of 5 when ${esc(/^[A-Z][a-z]/.test(r.partial) ? r.partial.charAt(0).toLowerCase() + r.partial.slice(1) : r.partial)}.`
    : base;
}

function rev3Line(r) {
  const x = r.rev3;
  const into = r.rev3Into.map((i) => `${i.id}${i.title ? ` (${esc(i.title)})` : ""}`).join(", ");
  if (x.fate === "kept") return `Kept as ${x.rev3}, ${esc(x.title ?? "")}.`;
  if (x.fate === "incorporated") return `Withdrawn; incorporated into ${into}.`;
  if (x.fate === "addressed") return `Withdrawn; addressed by ${into}.`;
  return "Withdrawn.";
}

/** A description for search results: the code, the requirement, then the numbers, within the catalogue check's 160-character budget. */
function describe(r) {
  const verdict = {
    yes: "POA&M allowed",
    partial: "POA&M on partial credit",
    no: "no POA&M",
    never: "never on a POA&M",
  };
  const tail = ` ${r.objectives.length} objective${r.objectives.length === 1 ? "" : "s"}, ${r.weight} SPRS point${r.weight === 1 ? "" : "s"}, ${verdict[r.poam.status]}.`;
  const lead = `CMMC ${r.code}: ${r.text}`;
  const room = 155 - tail.length;
  const cut = lead.length <= room ? lead : `${lead.slice(0, lead.lastIndexOf(" ", room - 2))}…`;
  return `${cut}${tail}`;
}

/**
 * @param {{ cite: (id: string, text?: string) => string, statusBox: () => string,
 *   sourcesList: (ids: string[]) => string, cta: string }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page[]}
 */
export function requirementPages({ cite, statusBox, sourcesList, cta }) {
  const all = requirementEntries();
  return all.map((r, i) => {
    const prev = all[i - 1];
    const next = all[i + 1];
    const siblings = all.filter((s) => s.family === r.family && s.nistId !== r.nistId);
    const l1 = r.level1.length
      ? `Yes: it is part of ${r.level1.map((q) => `<a href="/${q.id.toLowerCase().replaceAll(".", "-")}">${q.id}</a> (${esc(q.name.toLowerCase())})`).join(", ")}, so a Level 1 shop meets it too, reading FCI for CUI.`
      : "No: Level 1 does not include it.";
    const faq = [
      {
        q: `What does ${r.code} require?`,
        a: `${r.text} It is NIST SP 800-171 Rev. 2 requirement ${r.nistId}, a ${r.kind} requirement in the ${r.familyName} family, assessed through ${r.objectives.length} objective${r.objectives.length === 1 ? "" : "s"} in NIST SP 800-171A.`,
      },
      {
        q: `How many points is ${r.nistId} worth in SPRS?`,
        a: pointsLine(r).replaceAll("&amp;", "&"),
      },
      {
        q: `Can ${r.code} go on a POA&M?`,
        a: `${POAM_TEXT[r.poam.status].replaceAll("&amp;", "&")}. ${r.poam.why} (32 CFR 170.21).`,
      },
    ];
    return {
      path: r.path,
      kind: "faq",
      title: `CMMC ${r.code}: NIST 800-171 ${r.nistId} objectives and points`,
      description: describe(r),
      changefreq: "monthly",
      priority: 0.6,
      faq,
      body: `<p class="muted"><a href="${LEVEL2_PATH}">CMMC Level 2 requirements</a> › <a href="${familyPath(r.familyName)}">${r.familyName} (${r.family})</a></p>
<h1>${r.code}: NIST SP 800-171 requirement ${r.nistId}</h1>
<blockquote class="lead"><p>${esc(r.text)}</p></blockquote>
<p class="muted">Word for word from ${cite("nist-800-171r2", "NIST SP 800-171 Rev. 2")}, the text CMMC Level 2 assesses.</p>
<div class="table-wrap"><table>
  <caption>${r.code} at a glance</caption>
  <tbody>
    <tr><th scope="row">Family</th><td>${r.familyName} (${r.family})</td></tr>
    <tr><th scope="row">Kind</th><td>${r.kind === "basic" ? "Basic" : "Derived"} security requirement</td></tr>
    <tr><th scope="row">SPRS points</th><td>${pointsLine(r)} (${cite("dod-methodology", "DoD Assessment Methodology")})</td></tr>
    <tr><th scope="row">POA&amp;M</th><td>${POAM_TEXT[r.poam.status]}. ${esc(r.poam.why)} (${cite("cfr-170-21", "32 CFR 170.21")}; <a href="${POAM_PATH}">all 110 verdicts</a>)</td></tr>
    <tr><th scope="row">Also in Level 1?</th><td>${l1}</td></tr>
    <tr><th scope="row">In NIST SP 800-171 Rev. 3</th><td>${rev3Line(r)} CMMC still assesses Rev. 2 (<a href="${REV3_PATH}">Rev. 2 vs Rev. 3</a>).</td></tr>
  </tbody>
</table></div>
<h2>Assessment objectives (${r.objectives.length})</h2>
<p>${r.code} is met only when every applicable objective below is met, with evidence in final form; an objective that does
not apply counts as met (${cite("cfr-170-24", "32 CFR 170.24")}). Objectives from ${cite("nist-800-171a", "NIST SP 800-171A")},
lettered as there.</p>
<ul>${r.objectives.map((o) => `<li><span class="muted">${o.id}</span> Determine if ${esc(o.text)}</li>`).join("")}</ul>
${REMOTE_IDS.includes(r.nistId) ? `<p>Start from the free <a href="${REMOTE_PATH}">remote access and wireless template</a> (.xlsx): every way in from outside with its access control point, encryption, MFA, session control and monitoring, split tunneling and authorized admin work, and every Wi-Fi network with its authorization, authentication and encryption, with a check on each row.</p>\n` : ""}
<h2>What a small shop usually shows for ${r.familyName}</h2>
<p>${esc(Object.hasOwn(FAMILY_SHOWS, r.family) ? FAMILY_SHOWS[r.family] : "")}</p>
${r.nistId === BANNER_ID ? `<p>Build the notice with the free <a href="${BANNER_PATH}">login banner builder</a>: the text for the Windows sign-in screen, the SSH banner file and a printed notice, where each goes, and the evidence to keep.</p>` : ""}
${r.nistId === OFFBOARDING_ID ? `<p>For each person who leaves or transfers, use the free <a href="${OFFBOARDING_PATH}">offboarding checklist</a> (.xlsx): access removed, shared passwords changed, devices, keys and CUI files back, and a transfer's new access set, each dated, with a check on each row.</p>` : ""}
${ACCESS_IDS.includes(r.nistId) ? `<p>Start from the free <a href="${ACCESS_LIST_PATH}">user access list template</a> (.xlsx): every login with its role and how it signs in, every device allowed to connect and how it is verified, and the functions each role may perform, with a check on each row.</p>\n` : ""}${VISITOR_IDS.includes(r.nistId) ? `<p>Start from the free <a href="${VISITOR_LOG_PATH}">visitor log and access device register</a> (.xlsx): each visit with its escort and sign-out, and every key, badge, fob, alarm code and lock combination with who holds it, with a check on each row.</p>\n` : ""}${r.nistId === "3.12.2" ? `<p>Start from the free <a href="${POAM_TEMPLATE_PATH}">POA&amp;M template</a> (.xlsx): one row per open item with the weakness, the remediation plan, milestones, who is responsible and the completion date, each checked against the 32 CFR 170.21 rules as you type.</p>\n` : ""}${TRAINING_IDS.includes(r.nistId) ? `<p>Start from the free <a href="${TRAINING_PATH}">training records template</a> (.xlsx): training dates with the next due worked out, screening before CUI access and access removed on departure, with a check on each person.</p>\n` : ""}<p class="muted">Our own example for the whole family, not part of the rule: the objectives above are what an assessment checks.</p>
${r.nistId === "3.12.4" ? `<p>Start from the free <a href="/cmmc-ssp-template">SSP template</a> (Word): the boundary, environment and connections sections, and all 110 requirements with their assessment objectives, points and POA&amp;M rule.</p>\n` : ""}${r.nistId === "3.4.1" ? `<p>Start from the free <a href="${ASSET_PATH}">asset inventory template</a> (.xlsx): every asset by its 32 CFR 170.19 scoping category, with make, model, software or firmware version and the date each row was last reviewed.</p>\n` : ""}${RA_IDS.includes(r.nistId) ? `<p>Start from the free <a href="${RISK_PATH}">risk assessment template</a> (.xlsx): a risk register, a log of scheduled and new-vulnerability scans of systems and applications, and each finding with its fix-by date, with a check on each row.</p>\n` : ""}${SANITIZE_IDS.includes(r.nistId) ? `<p>Start from the free <a href="${SANITIZATION_PATH}">media sanitization log and certificate of sanitization</a> (.xlsx): each item wiped or destroyed, the method, tool, verification and who validated it, with a check on each row.</p>\n` : ""}${MP_IDS.includes(r.nistId) ? `<p>Start from the free <a href="${MEDIA_LOG_PATH}">removable media log template</a> (.xlsx): every USB stick, card and drive numbered with a named owner, its CUI marking, encryption, locked place, users and allowed machines, and each trip out of the shop with how it was protected and who received it, with a check on each row.</p>\n` : ""}${MOBILE_IDS.includes(r.nistId) ? `<p>Start from the free <a href="${MOBILE_PATH}">mobile device and BYOD register</a> (.xlsx): every phone, tablet and travelling laptop, company or personal, with what it connects to, who approved it, where its connections are logged and its encryption, plus a dated record of each log review, with a check on each row.</p>\n` : ""}${CM_IDS.includes(r.nistId) ? `<p>Start from the free <a href="${CM_PATH}">configuration management template</a> (.xlsx): a baseline per kind of system with its settings, needed ports and services and what is turned off, a change log with the security impact analyzed before each change, and the software allow-list or deny-list, with a check on each row.</p>\n` : ""}${MA_IDS.includes(r.nistId) ? `<p>Start from the free <a href="${MAINTENANCE_PATH}">maintenance log template</a> (.xlsx): each job on site, remote or off site, who did it and who supervised, scanned diagnostic media, MFA and closed remote sessions, and the approved people and tools, with a check on each row.</p>\n` : ""}${IA_IDS.includes(r.nistId) ? `<p>Start from the free <a href="${AUTH_PATH}">identification and authentication template</a> (.xlsx): your reuse, inactivity and password settings, every account with MFA on local and network sign-in and its last sign-in, and every system's password rules checked against your settings.</p>\n` : ""}${CA_IDS.includes(r.nistId) ? `<p>Start from the free <a href="${CA_PATH}">security assessment and continuous monitoring template</a> (.xlsx): how often you assess each of the 14 families, a log of each assessment with its method, result and the POA&amp;M item a finding went on, and the checks you run in between with their owner and last run, with a check on each row.</p>\n` : ""}${LP_IDS.includes(r.nistId) ? `<p>Start from the free <a href="${LP_PATH}">least privilege and separation of duties template</a> (.xlsx): your privileged and nonsecurity functions with who may perform each and whether it is logged, the duties kept apart and who does each, and every account with why it has admin rights and whether it is used for everyday work, with a check on each row.</p>\n` : ""}${AU_IDS.includes(r.nistId) ? `<p>Start from the free <a href="${AUDIT_LOG_PATH}">audit log review template</a> (.xlsx): every log source with its events, retention, time sync, protection and failure alert, and a dated record of each log review, event types review and alert test, with a check on each row.</p>\n` : ""}${IR_IDS.includes(r.nistId) ? `<p>Start from the free <a href="${IR_PLAN_PATH}">incident response plan template</a> (.xlsx): the lead, the DIBNet reporter, who is told, a procedure for each of the six activities 3.6.1 names, and a dated record of each test.</p>\n` : ""}${BOUNDARY_L2.some(([n]) => n === r.nistId) ? `<p>Start from the free <a href="${BOUNDARY_PATH}">external systems and network boundary template</a> (.xlsx): outside systems and how each is limited, who may post publicly and the review before each post, and the network boundaries with how each is monitored, controlled and protected.</p>\n` : ""}${SI_IDS.includes(r.nistId) ? `<p>Start from the free <a href="${PATCH_LOG_PATH}">patch and antivirus log</a> (.xlsx): your time frames, each flaw with its fix-by date, and every device's malicious code protection, updates and scans, with a check on each row.</p>\n` : ""}${PE_IDS.includes(r.nistId) ? `<p>Start from the free <a href="${PHYSICAL_PATH}">physical access list template</a> (.xlsx): every area holding systems or contract information, how entry is limited, how it is watched and whether its power and network are protected, and who is allowed in, with a check on each row.</p>\n` : ""}${SC_IDS.includes(r.nistId) ? `<p>Start from the free <a href="${SC_PATH}">system and communications protection template</a> (.xlsx): where CUI is sent and stored with its encryption, FIPS certificate and keys, each firewall and VPN with its defaults, split tunneling and session timeouts, webcams and microphones, and written practices for the rest, with a check on each row.</p>\n` : ""}${EMAIL_IDS.includes(r.nistId) ? `<p>Sending CUI to a customer or supplier? <a href="${CUI_EMAIL_PATH}">How to send CUI by email</a> sorts six ways (share link, encrypted email, encrypted file, plain attachment, the customer's portal, an encrypted drive by post) by what each still has to show.</p>\n` : ""}<h2>How it counts in the score</h2>
<p>A Level 2 self-assessment starts at ${MAX_SCORE} and subtracts each requirement not met. A Conditional Level 2 (Self)
status needs at least ${CONDITIONAL_MIN_SCORE} with only POA&amp;M-eligible requirements open, closed out within 180 days.
Work out your own with the free <a href="/sprs-score-calculator">SPRS score calculator</a> or the
<a href="/cmmc-self-assessment-spreadsheet">self-assessment spreadsheet</a>.</p>
${statusBox()}
<h2>Other <a href="${familyPath(r.familyName)}">${r.familyName}</a> requirements</h2>
<ul>${siblings.map((s) => `<li><a href="${s.path}">${s.code}</a> ${esc(s.text)}</li>`).join("")}</ul>
<p>${prev ? `← <a href="${prev.path}">${prev.code}</a>` : ""}${prev && next ? " · " : ""}${next ? `<a href="${next.path}">${next.code}</a> →` : ""}</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("\n")}
<section class="sibling">
  <h2>Track ${r.code} with its evidence</h2>
  <p>The Level 2 plan keeps a status, owner, evidence files and an SSP statement for ${r.code} and the other 109
  requirements, with these objectives beside them, and keeps the SPRS score and POA&amp;M current. It does not decide
  what is met or submit anything to SPRS: your senior official does. See <a href="/what-it-does">what it does</a>.</p>
</section>
${sourcesList(["nist-800-171r2", "nist-800-171a", "dod-methodology", "cfr-170-21", "cfr-170-24", "nist-800-171r3-oscal"])}
${cta}`,
    };
  });
}
