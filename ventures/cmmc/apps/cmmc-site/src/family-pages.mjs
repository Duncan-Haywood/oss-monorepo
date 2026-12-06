// One page per NIST SP 800-171 Rev. 2 family ("/cmmc-access-control-requirements"): the searches
// people make by family ("CMMC access control requirements", "NIST 800-171 audit and accountability",
// "CMMC media protection"). The Level 2 page lists all 14 families on one long page and each
// requirement has its own page; nothing sat between them. Each family page brings together what the
// site already holds about that family: every requirement with its points, POA&M verdict, objectives
// count and Rev. 3 fate (requirement-pages.mjs, which reads level2-requirements.mjs, sprs.mjs,
// poam-rules.mjs, level1-requirements.mjs and rev2-vs-rev3.mjs), the Level 1 requirements drawn from
// it, and the free templates whose requirement lists reach into it. Nothing new is asserted: every
// number is computed from those modules, and test/family-pages.test.mjs recomputes them.

import { ASSET_PATH } from "./asset-inventory.mjs";
import { NIST_IDS as AU_IDS, AUDIT_LOG_PATH } from "./audit-log.mjs";
import { AUTH_PATH, NIST_IDS as IA_IDS } from "./authentication.mjs";
import { LEVEL2_PAGES as BOUNDARY_L2, BOUNDARY_PATH } from "./boundary-register.mjs";
import { NIST_IDS as CM_IDS, CM_PATH } from "./config-management.mjs";
import { NIST_IDS as IR_IDS, IR_PLAN_PATH } from "./incident-plan.mjs";
import { NIST_IDS as LP_IDS, LP_PATH } from "./least-privilege.mjs";
import { LEVEL1_PATH, level1Requirements } from "./level1-requirements.mjs";
import { FAMILY_SHOWS, familyPath, LEVEL2_PATH } from "./level2-requirements.mjs";
import { BANNER_ID, BANNER_PATH } from "./login-banner.mjs";
import { NIST_IDS as MA_IDS, MAINTENANCE_PATH } from "./maintenance-log.mjs";
import { MEDIA_LOG_PATH, NIST_IDS as MP_IDS } from "./media-protection.mjs";
import { SANITIZATION_PATH, NIST_IDS as SANITIZE_IDS } from "./media-sanitization.mjs";
import { NIST_IDS as MOBILE_IDS, MOBILE_PATH } from "./mobile-devices.mjs";
import { NIST_ID as OFFBOARDING_ID, OFFBOARDING_PATH } from "./offboarding-checklist.mjs";
import { PATCH_LOG_PATH, NIST_IDS as SI_IDS } from "./patch-antivirus-log.mjs";
import { NIST_IDS as PE_IDS, PHYSICAL_PATH } from "./physical-access.mjs";
import { POAM_PATH } from "./poam-rules.mjs";
import { NIST_IDS as REMOTE_IDS, REMOTE_PATH } from "./remote-access.mjs";
import { requirementEntries } from "./requirement-pages.mjs";
import { REV3_PATH } from "./rev2-vs-rev3.mjs";
import { NIST_IDS as RA_IDS, RISK_PATH } from "./risk-assessment.mjs";
import { NIST_IDS as SC_IDS, SC_PATH } from "./sc-protection.mjs";
import { NIST_IDS as CA_IDS, CA_PATH } from "./security-assessment.mjs";
import { SHORT_NAME } from "./site.mjs";
import { CONDITIONAL_MIN_SCORE, FAMILIES, MAX_SCORE } from "./sprs.mjs";
import { NIST_IDS as TRAINING_IDS, TRAINING_PATH } from "./training-records.mjs";
import { NIST_IDS as VISITOR_IDS, VISITOR_LOG_PATH } from "./visitor-log.mjs";

const esc = (s) =>
  String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Level 1 requirement ids -> the NIST SP 800-171 numbers they map to (level1-requirements.mjs). */
function l1Nist(ids) {
  const l1 = level1Requirements();
  return ids.flatMap((id) => l1.find((q) => q.id === id)?.nistIds ?? []);
}

/**
 * The free templates, each with the NIST SP 800-171 numbers its own module says it covers.
 * @returns {{ path: string, name: string, ids: string[] }[]}
 */
export function familyTemplates() {
  return [
    {
      path: "/cmmc-user-access-list-template",
      name: "user access list template",
      ids: l1Nist(["AC.L1-b.1.i", "AC.L1-b.1.ii", "IA.L1-b.1.v", "IA.L1-b.1.vi"]),
    },
    { path: LP_PATH, name: "least privilege and separation of duties template", ids: LP_IDS },
    { path: REMOTE_PATH, name: "remote access and wireless template", ids: REMOTE_IDS },
    { path: MOBILE_PATH, name: "mobile device and BYOD register", ids: MOBILE_IDS },
    { path: BANNER_PATH, name: "login banner builder", ids: [BANNER_ID] },
    {
      path: BOUNDARY_PATH,
      name: "external systems and network boundary template",
      ids: BOUNDARY_L2.map(([n]) => n),
    },
    { path: TRAINING_PATH, name: "training records template", ids: TRAINING_IDS },
    { path: AUDIT_LOG_PATH, name: "audit log review template", ids: AU_IDS },
    { path: CM_PATH, name: "configuration management template", ids: CM_IDS },
    { path: ASSET_PATH, name: "asset inventory template", ids: ["3.4.1"] },
    { path: AUTH_PATH, name: "identification and authentication template", ids: IA_IDS },
    { path: IR_PLAN_PATH, name: "incident response plan template", ids: IR_IDS },
    { path: MAINTENANCE_PATH, name: "maintenance log template", ids: MA_IDS },
    { path: MEDIA_LOG_PATH, name: "removable media log template", ids: MP_IDS },
    { path: SANITIZATION_PATH, name: "media sanitization log", ids: SANITIZE_IDS },
    { path: OFFBOARDING_PATH, name: "offboarding checklist", ids: [OFFBOARDING_ID] },
    { path: PHYSICAL_PATH, name: "physical access list template", ids: PE_IDS },
    { path: VISITOR_LOG_PATH, name: "visitor log template", ids: VISITOR_IDS },
    { path: RISK_PATH, name: "risk assessment template", ids: RA_IDS },
    { path: CA_PATH, name: "security assessment and continuous monitoring template", ids: CA_IDS },
    { path: "/cmmc-ssp-template", name: "SSP template", ids: ["3.12.4"] },
    { path: SC_PATH, name: "system and communications protection template", ids: SC_IDS },
    { path: PATCH_LOG_PATH, name: "patch and antivirus log", ids: SI_IDS },
  ];
}

const POAM_SHORT = {
  yes: "Yes",
  partial: "Only on partial credit",
  no: "No, met before the assessment",
  never: "Never",
};

const REV3_SHORT = {
  kept: "Kept",
  incorporated: "Withdrawn, incorporated",
  addressed: "Withdrawn, addressed",
  withdrawn: "Withdrawn",
};

/** Every family with the figures its page shows, computed from requirementEntries(). */
export function familyEntries() {
  const all = requirementEntries();
  const l1 = level1Requirements();
  const templates = familyTemplates();
  return FAMILIES.map(([num, code, name]) => {
    const reqs = all.filter((r) => r.family === code);
    const ids = new Set(reqs.map((r) => r.nistId));
    const count = (f) => reqs.filter(f).length;
    return {
      num,
      code,
      name,
      path: familyPath(name),
      reqs,
      basic: count((r) => r.kind === "basic"),
      derived: count((r) => r.kind === "derived"),
      objectives: reqs.reduce((s, r) => s + r.objectives.length, 0),
      points: reqs.reduce((s, r) => s + r.weight, 0),
      byWeight: {
        5: count((r) => r.weight === 5),
        3: count((r) => r.weight === 3),
        1: count((r) => r.weight === 1),
        0: count((r) => r.weight === 0),
      },
      poam: Object.fromEntries(
        ["yes", "partial", "no", "never"].map((s) => [s, count((r) => r.poam.status === s)]),
      ),
      rev3Kept: count((r) => r.rev3.fate === "kept"),
      rev3Folded: count((r) => r.rev3.fate === "incorporated" || r.rev3.fate === "addressed"),
      level1: l1.filter((q) => q.nistIds.some((n) => ids.has(n))),
      templates: templates
        .map((t) => ({ ...t, here: t.ids.filter((n) => ids.has(n)) }))
        .filter((t) => t.here.length > 0),
    };
  });
}

/** Search description within the catalogue check's 160-character budget. */
function describe(f) {
  return `CMMC ${f.name} (${f.code}): all ${f.reqs.length} NIST SP 800-171 requirements, ${f.objectives} objectives, ${f.points} SPRS points, POA&M rule and free templates.`;
}

const anchor = (code) => code.toLowerCase().replaceAll(".", "-");

/**
 * @param {{ cite: (id: string, text?: string) => string, statusBox: () => string,
 *   sourcesList: (ids: string[]) => string, cta: string }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page[]}
 */
export function familyPages({ cite, statusBox, sourcesList, cta }) {
  const fams = familyEntries();
  return fams.map((f, i) => {
    const prev = fams[i - 1];
    const next = fams[i + 1];
    const mustMeet = f.reqs.filter((r) => r.poam.status === "never" || r.poam.status === "no");
    const fives = f.reqs.filter((r) => r.weight === 5);
    const onPoam = f.poam.yes + f.poam.partial;
    const faq = [
      {
        q: `How many CMMC Level 2 requirements are in ${f.name}?`,
        a: `${f.reqs.length} (${f.basic} basic, ${f.derived} derived): NIST SP 800-171 Rev. 2 requirements ${f.reqs[0].nistId} to ${f.reqs[f.reqs.length - 1].nistId}, assessed through ${f.objectives} objectives in NIST SP 800-171A.`,
      },
      {
        q: `How many SPRS points is the ${f.name} family worth?`,
        a: `${f.points} of the ${MAX_SCORE}: what the family subtracts from the score if none of its requirements is met. ${[
          5, 3, 1,
        ]
          .filter((w) => f.byWeight[w])
          .map((w) => `${plural(f.byWeight[w], "requirement")} worth ${w}`)
          .join(
            ", ",
          )}${f.byWeight[0] ? `, and ${plural(f.byWeight[0], "requirement")} with no points but no score without it` : ""}.`,
      },
      {
        q: `Which ${f.code} requirements can go on a POA&M?`,
        a: onPoam
          ? `${onPoam} of ${f.reqs.length}${f.poam.partial ? ` (${f.poam.partial} only on partial credit)` : ""}; ${mustMeet.length ? `${mustMeet.map((r) => r.nistId).join(", ")} must be met before the assessment.` : "none has to be met before the assessment, though the score must still reach " + CONDITIONAL_MIN_SCORE + "."} (32 CFR 170.21)`
          : `None: all ${f.reqs.length} must be met before a Conditional Level 2 status (32 CFR 170.21).`,
      },
      {
        q: `Is ${f.name} part of CMMC Level 1?`,
        a: f.level1.length
          ? `Partly: ${f.level1.length === 1 ? "Level 1 requirement" : "Level 1 requirements"} ${f.level1.map((q) => q.id).join(", ")} draw on this family, read for Federal Contract Information instead of CUI.`
          : `No: none of the 15 Level 1 requirements draws on this family.`,
      },
    ];
    const rows = f.reqs
      .map(
        (r) =>
          `    <tr><th scope="row"><a href="${r.path}">${r.code}</a></th><td>${esc(r.text)}</td><td>${r.weight}${r.partial ? " (3 partial)" : ""}</td><td>${POAM_SHORT[r.poam.status]}</td><td>${r.objectives.length}</td><td>${REV3_SHORT[r.rev3.fate]}${r.rev3.fate === "kept" ? ` as ${r.rev3.rev3}` : ""}</td></tr>`,
      )
      .join("\n");
    const templates = f.templates.length
      ? `<ul>${f.templates.map((t) => `<li><a href="${t.path}">Free ${esc(t.name)}</a>, for ${t.here.join(", ")}</li>`).join("")}</ul>`
      : `<p>No template on this site is specific to ${f.code} yet; the free <a href="/cmmc-policy-templates">policy templates</a> cover the written decisions its objectives ask for.</p>`;
    return {
      path: f.path,
      kind: "faq",
      title: `CMMC ${f.name} (${f.code}) requirements: all ${f.reqs.length}, with points · ${SHORT_NAME}`,
      description: describe(f),
      changefreq: "monthly",
      priority: 0.7,
      faq,
      body: `<p class="muted"><a href="${LEVEL2_PATH}">CMMC Level 2 requirements</a> › ${f.name} (${f.code})</p>
<h1>CMMC ${f.name} (${f.code}): ${f.reqs.length} requirements, ${f.objectives} objectives, ${f.points} points</h1>
<p class="lead">${f.name} is family 3.${f.num} of ${cite("nist-800-171r2", "NIST SP 800-171 Rev. 2")}, the list CMMC Level 2 assesses.
Its ${f.reqs.length} requirements carry ${f.points} of the ${MAX_SCORE} SPRS points and are checked through ${f.objectives}
objectives in ${cite("nist-800-171a", "NIST SP 800-171A")}. Below is each one with its points, whether an open one may sit
on a POA&amp;M, and what NIST did with it in Revision 3.</p>
${statusBox()}
<div class="table-wrap"><table>
  <caption>${f.name} at a glance</caption>
  <tbody>
    <tr><th scope="row">Requirements</th><td>${f.reqs.length}: ${f.basic} basic, ${f.derived} derived</td></tr>
    <tr><th scope="row">Assessment objectives</th><td>${f.objectives}</td></tr>
    <tr><th scope="row">SPRS points at stake</th><td>${f.points} (${[5, 3, 1, 0]
      .filter((w) => f.byWeight[w])
      .map((w) => `${f.byWeight[w]} × ${w}`)
      .join(", ")}) (${cite("dod-methodology", "DoD Assessment Methodology")})</td></tr>
    <tr><th scope="row">May go on a POA&amp;M</th><td>${onPoam} of ${f.reqs.length}${f.poam.partial ? `, ${f.poam.partial} of them only on partial credit` : ""} (${cite("cfr-170-21", "32 CFR 170.21")})</td></tr>
    <tr><th scope="row">Also in Level 1</th><td>${f.level1.length ? f.level1.map((q) => `<a href="/${anchor(q.id)}">${q.id}</a>`).join(", ") : "None"}</td></tr>
    <tr><th scope="row">Kept in Rev. 3</th><td>${f.rev3Kept} of ${f.reqs.length}${f.rev3Kept < f.reqs.length ? `; ${f.reqs.length - f.rev3Kept} withdrawn, ${f.rev3Folded} of them into other Rev. 3 requirements` : ""}. CMMC still assesses Rev. 2 (<a href="${REV3_PATH}">Rev. 2 vs Rev. 3</a>)</td></tr>
  </tbody>
</table></div>
<h2>All ${f.reqs.length} ${f.name} requirements</h2>
<p>Requirement text word for word from ${cite("nist-800-171r2", "NIST SP 800-171 Rev. 2")}. Each number opens its own page with
every objective.</p>
<div class="table-wrap"><table>
  <caption>${f.code} requirements, points and POA&amp;M rule</caption>
  <thead><tr><th scope="col">Requirement</th><th scope="col">Text</th><th scope="col">Points</th><th scope="col">On a POA&amp;M?</th><th scope="col">Objectives</th><th scope="col">Rev. 3</th></tr></thead>
  <tbody>
${rows}
  </tbody>
</table></div>
<h2>Where the points are</h2>
<p>${fives.length ? `${plural(fives.length, "requirement")} here ${fives.length === 1 ? "is" : "are"} worth 5 points each: ${fives.map((r) => `<a href="${r.path}">${r.nistId}</a>`).join(", ")}.` : "No requirement here is worth 5 points."}
${mustMeet.length ? `${mustMeet.length === 1 ? "One" : mustMeet.length} cannot wait for a POA&amp;M and must be met before the assessment: ${mustMeet.map((r) => `<a href="${r.path}">${r.nistId}</a>`).join(", ")}.` : "Every requirement here may go on a POA&amp;M if the score still reaches " + CONDITIONAL_MIN_SCORE + "."}
A Conditional Level 2 (Self) status needs a score of at least ${CONDITIONAL_MIN_SCORE} with only eligible requirements open, closed
out within 180 days (<a href="${POAM_PATH}">all 110 POA&amp;M verdicts</a>). Work out your own with the free
<a href="/sprs-score-calculator">SPRS score calculator</a>.</p>
<h2>What a small shop usually shows for ${f.name}</h2>
<p>${esc(Object.hasOwn(FAMILY_SHOWS, f.code) ? FAMILY_SHOWS[f.code] : "")}</p>
<p class="muted">Our own example, not part of the rule: the objectives on each requirement's page are what an assessment checks.</p>
<h2>Free templates for ${f.code}</h2>
${templates}
<p>For every family: the free <a href="/cmmc-ssp-template">SSP template</a>, <a href="/cmmc-poam-template">POA&amp;M template</a> and
<a href="/cmmc-self-assessment-spreadsheet">self-assessment spreadsheet</a>.</p>
<h2>Common questions</h2>
${faq.map((q) => `<details><summary>${esc(q.q)}</summary><p>${esc(q.a)}</p></details>`).join("\n")}
<h2>The other families</h2>
<p>${fams
        .filter((o) => o.code !== f.code)
        .map((o) => `<a href="${o.path}">${o.name} (${o.code})</a>`)
        .join(" · ")}</p>
<p>${prev ? `← <a href="${prev.path}">${prev.name}</a>` : ""}${prev && next ? " · " : ""}${next ? `<a href="${next.path}">${next.name}</a> →` : ""}</p>
<p>Level 1 only? See the <a href="${LEVEL1_PATH}">15 Level 1 requirements</a>.</p>
<section class="sibling">
  <h2>Track all ${f.reqs.length} ${f.code} requirements with their evidence</h2>
  <p>The Level 2 plan keeps a status, owner, evidence files and an SSP statement for each requirement, with its objectives
  beside it, and keeps the SPRS score and POA&amp;M current. It does not decide what is met or submit anything to SPRS: your
  senior official does. See <a href="/what-it-does">what it does</a>.</p>
</section>
${sourcesList(["nist-800-171r2", "nist-800-171a", "dod-methodology", "cfr-170-21", "nist-800-171r3-oscal"])}
${cta}`,
    };
  });
}
