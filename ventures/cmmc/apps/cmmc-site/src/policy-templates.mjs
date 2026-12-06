// "CMMC policy templates": what a small shop has to write down for CMMC Level 2, read from the
// assessment objectives themselves rather than from a consultant's list of policy documents.
//
// Data: the 320 NIST SP 800-171A objectives in apps/cmmc's official-text.json (via
// level2Requirements(), tested word for word there). An objective is a "decision to write down" when
// it says something "is/are defined, identified, specified, established, documented, developed or
// assigned" (WRITE_VERBS); EXCLUDED lists the few that match those words but describe doing the work
// (a scan run, a flaw found), each with its reason, and the page shows them. Every count on the page
// is computed here and pinned by test/policy-templates.test.mjs. The template for each requirement is
// the same mapping the requirement pages use: each template module's own NIST_IDS list.
//
// Rev. 3's 03.15.01 statement comes from fixtures/nist-800-171r3/rev3-extract.json (NIST's OSCAL
// catalog, hash pinned in test/rev2-vs-rev3.test.mjs). Grouping and wording are ours, and the page
// says so; it names no number of policies as required, because no rule does.

import rev3 from "../fixtures/nist-800-171r3/rev3-extract.json" with { type: "json" };
import { REQUIREMENTS as ACCESS_L1, ACCESS_LIST_PATH } from "./access-list.mjs";
import { ASSET_PATH } from "./asset-inventory.mjs";
import { NIST_IDS as AU_IDS, AUDIT_LOG_PATH } from "./audit-log.mjs";
import { AUTH_PATH, NIST_IDS as IA_IDS } from "./authentication.mjs";
import { LEVEL2_PAGES as BOUNDARY_L2, BOUNDARY_PATH } from "./boundary-register.mjs";
import { NIST_IDS as CM_IDS, CM_PATH } from "./config-management.mjs";
import { NIST_IDS as IR_IDS, IR_PLAN_PATH } from "./incident-plan.mjs";
import { NIST_IDS as LP_IDS, LP_PATH } from "./least-privilege.mjs";
import { level1Requirements } from "./level1-requirements.mjs";
import { LEVEL2_PATH, level2Requirements } from "./level2-requirements.mjs";
import { BANNER_ID, BANNER_PATH } from "./login-banner.mjs";
import { NIST_IDS as MA_IDS, MAINTENANCE_PATH } from "./maintenance-log.mjs";
import { MEDIA_LOG_PATH, NIST_IDS as MP_IDS } from "./media-protection.mjs";
import { SANITIZATION_PATH, NIST_IDS as SANITIZE_IDS } from "./media-sanitization.mjs";
import { NIST_IDS as MOBILE_IDS, MOBILE_PATH } from "./mobile-devices.mjs";
import { NIST_ID as OFFBOARDING_ID, OFFBOARDING_PATH } from "./offboarding-checklist.mjs";
import { PATCH_LOG_PATH, TEMPLATE_IDS as SI_IDS } from "./patch-antivirus-log.mjs";
import { NIST_IDS as PE_IDS, PHYSICAL_PATH } from "./physical-access.mjs";
import { TEMPLATE_PATH as POAM_TEMPLATE_PATH } from "./poam-template.mjs";
import { NIST_IDS as REMOTE_IDS, REMOTE_PATH } from "./remote-access.mjs";
import { requirementPath } from "./requirement-pages.mjs";
import { csvCell, REV3_PATH } from "./rev2-vs-rev3.mjs";
import { NIST_IDS as RA_IDS, RISK_PATH } from "./risk-assessment.mjs";
import { NIST_IDS as SC_IDS, SC_PATH } from "./sc-protection.mjs";
import { NIST_IDS as CA_IDS, CA_PATH } from "./security-assessment.mjs";
import { SHORT_NAME } from "./site.mjs";
import { FAMILIES } from "./sprs.mjs";
import { SSP_PATH } from "./ssp-template.mjs";
import { NIST_IDS as TRAINING_IDS, TRAINING_PATH } from "./training-records.mjs";
import { NIST_IDS as VISITOR_IDS, VISITOR_LOG_PATH } from "./visitor-log.mjs";

export const POLICY_PATH = "/cmmc-policy-templates";
export const POLICY_FILE = "cmmc-policy-decisions-checklist.csv";

/** The words that make an objective a decision you must be able to show in writing. */
export const WRITE_VERBS = [
  "defined",
  "identified",
  "specified",
  "established",
  "documented",
  "developed",
  "assigned",
];
const WRITE_RE = new RegExp(`\\b(?:is|are) (${WRITE_VERBS.join("|")})\\b`);

/**
 * Objectives that contain one of WRITE_VERBS but describe doing the work, not deciding it.
 * Shown on the page with the reason, so the rule's edges are visible.
 */
export const EXCLUDED = {
  "3.6.2[b]": "a record of each incident as it happens, not a decision made in advance",
  "3.11.2[d]": "running a scan when a new vulnerability is identified, not deciding anything",
  "3.11.2[e]": "running a scan when a new vulnerability is identified, not deciding anything",
  "3.11.3[a]": "finding vulnerabilities, the work the scan does",
  "3.13.10[a]": "creating cryptographic keys, a technical step",
  "3.14.1[b]":
    "finding flaws within the time frame, the work itself; setting the time frame is 3.14.1[a]",
};

/** Every free template on the site, with the Rev. 2 requirements it covers. */
export function templates() {
  const l1 = level1Requirements();
  const accessIds = [
    ...new Set(l1.filter((r) => ACCESS_L1.includes(r.id)).flatMap((r) => r.nistIds)),
  ];
  return [
    { path: ACCESS_LIST_PATH, name: "user access list", ids: accessIds },
    { path: LP_PATH, name: "least privilege and separation of duties", ids: LP_IDS },
    { path: REMOTE_PATH, name: "remote access and wireless", ids: REMOTE_IDS },
    { path: MOBILE_PATH, name: "mobile device and BYOD register", ids: MOBILE_IDS },
    { path: BANNER_PATH, name: "login banner builder", ids: [BANNER_ID] },
    {
      path: BOUNDARY_PATH,
      name: "external systems and boundary",
      ids: BOUNDARY_L2.map(([n]) => n),
    },
    { path: TRAINING_PATH, name: "training records", ids: TRAINING_IDS },
    { path: OFFBOARDING_PATH, name: "offboarding checklist", ids: [OFFBOARDING_ID] },
    { path: AUDIT_LOG_PATH, name: "audit log review", ids: AU_IDS },
    { path: CM_PATH, name: "configuration management", ids: CM_IDS },
    { path: ASSET_PATH, name: "asset inventory", ids: ["3.4.1"] },
    { path: AUTH_PATH, name: "identification and authentication", ids: IA_IDS },
    { path: IR_PLAN_PATH, name: "incident response plan", ids: IR_IDS },
    { path: MAINTENANCE_PATH, name: "maintenance log", ids: MA_IDS },
    { path: MEDIA_LOG_PATH, name: "removable media log", ids: MP_IDS },
    { path: SANITIZATION_PATH, name: "media sanitization log", ids: SANITIZE_IDS },
    { path: PHYSICAL_PATH, name: "physical access list", ids: PE_IDS },
    { path: VISITOR_LOG_PATH, name: "visitor log", ids: VISITOR_IDS },
    { path: RISK_PATH, name: "risk assessment", ids: RA_IDS },
    { path: CA_PATH, name: "security assessment and continuous monitoring", ids: CA_IDS },
    { path: POAM_TEMPLATE_PATH, name: "POA&M", ids: ["3.12.2"] },
    { path: SSP_PATH, name: "system security plan (Word)", ids: ["3.12.4"] },
    { path: SC_PATH, name: "system and communications protection", ids: SC_IDS },
    { path: PATCH_LOG_PATH, name: "patch, antivirus and security alert log", ids: SI_IDS },
  ];
}

/** The templates that cover one requirement. */
export function templatesFor(nistId) {
  return templates().filter((t) => t.ids.includes(nistId));
}

/** The verb that makes an objective a written decision, or null. */
export function writeVerb(objective) {
  if (Object.hasOwn(EXCLUDED, objective.id)) return null;
  const m = WRITE_RE.exec(objective.text);
  return m ? m[1] : null;
}

/**
 * Every objective that is a decision to write down, with its requirement and templates.
 * @returns {{ id: string, text: string, verb: string, nistId: string, code: string, family: string,
 *   path: string, templates: { path: string, name: string }[] }[]}
 */
export function decisions() {
  const out = [];
  for (const r of level2Requirements()) {
    const tpl = templatesFor(r.nistId).map(({ path, name }) => ({ path, name }));
    for (const o of r.objectives) {
      const verb = writeVerb(o);
      if (verb)
        out.push({
          id: o.id,
          text: o.text,
          verb,
          nistId: r.nistId,
          code: r.code,
          family: r.family,
          path: requirementPath(r.code),
          templates: tpl,
        });
    }
  }
  return out;
}

/** The objectives that match the words but were left out, with their text and reason. */
export function excludedObjectives() {
  const all = level2Requirements().flatMap((r) => r.objectives);
  return Object.entries(EXCLUDED).map(([id, why]) => {
    const o = all.find((x) => x.id === id);
    if (!o) throw new Error(`no objective ${id}`);
    if (!WRITE_RE.test(o.text))
      throw new Error(`${id} does not match the rule, so needs no exclusion`);
    return { id, text: o.text, why };
  });
}

/** Rev. 3's policy requirement, from NIST's OSCAL catalog. */
export function rev3Policy() {
  const r = rev3.requirements.find((x) => x.id === "03.15.01");
  if (!r) throw new Error("Rev. 3 has no 03.15.01");
  return { id: r.id, title: r.title, statement: r.statement.map((s) => s.text) };
}

/** Every count the page states, computed from the data (pinned by the test). */
export function policyCounts() {
  const reqs = level2Requirements();
  const d = decisions();
  const byVerb = Object.fromEntries(
    WRITE_VERBS.map((v) => [v, d.filter((x) => x.verb === v).length]),
  );
  const families = FAMILIES.map(([, code, name]) => {
    const f = reqs.filter((r) => r.family === code);
    const fd = d.filter((x) => x.family === code);
    return {
      code,
      name,
      objectives: f.reduce((s, r) => s + r.objectives.length, 0),
      decisions: fd.length,
      requirements: new Set(fd.map((x) => x.nistId)).size,
      templates: [...new Map(fd.flatMap((x) => x.templates).map((t) => [t.path, t])).values()],
    };
  });
  return {
    requirements: reqs.length,
    objectives: reqs.reduce((s, r) => s + r.objectives.length, 0),
    decisions: d.length,
    withDecisions: new Set(d.map((x) => x.nistId)).size,
    covered: d.filter((x) => x.templates.length).length,
    excluded: Object.keys(EXCLUDED).length,
    sayPolicy: reqs.filter((r) => /polic/i.test(r.text)).length,
    objectivesSayPolicy: reqs.flatMap((r) => r.objectives).filter((o) => /polic/i.test(o.text))
      .length,
    byVerb,
    families,
  };
}

/** The checklist as CSV, one row per decision, with blank columns for the shop's answer. Every cell goes
 * through csvCell (rev2-vs-rev3.mjs), which defuses formula injection. */
export function policyCsv() {
  const head = [
    "Family",
    "Requirement",
    "CMMC practice",
    "Objective",
    "What must be written down (NIST SP 800-171A)",
    "Free template",
    "Your decision",
    "Where it is written",
    "Owner",
    "Last reviewed",
  ];
  const famName = new Map(FAMILIES.map(([, code, name]) => [code, name]));
  const rows = decisions().map((x) => [
    famName.get(x.family),
    x.nistId,
    x.code,
    x.id,
    x.text,
    x.templates.map((t) => t.name).join("; "),
    "",
    "",
    "",
    "",
  ]);
  return `${[head, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

const esc = (s) =>
  String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const tplLinks = (ts) =>
  ts.length
    ? ts.map((t) => `<a href="${t.path}">${esc(t.name)}</a>`).join(", ")
    : '<span class="muted">none yet: write it in the SSP</span>';

/**
 * @param {{ cite: (id: string, text?: string) => string, statusBox: () => string,
 *   sourcesList: (ids: string[]) => string, cta: string }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page}
 */
export function policyTemplatesPage({ cite, statusBox, sourcesList, cta }) {
  const n = policyCounts();
  const d = decisions();
  const ex = excludedObjectives();
  const r3 = rev3Policy();
  const pct = Math.round((n.decisions / n.objectives) * 100);
  const top = [...n.families].sort((a, b) => b.decisions - a.decisions)[0];
  const faq = [
    {
      q: "Does CMMC require written policies?",
      a: `Not as a set of named documents. CMMC Level 2 assesses the ${n.requirements} requirements of NIST SP 800-171 Rev. 2, and only ${n.sayPolicy} of them use the word policy. What the assessment checks is the ${n.objectives} NIST SP 800-171A objectives, and ${n.decisions} of those (${pct}%) say something must be defined, identified, specified, established, documented, developed or assigned. You cannot show an assessor a decision nobody wrote down, so those ${n.decisions} decisions are what your policies and procedures have to contain, wherever you keep them. The system security plan itself is required by 3.12.4.`,
    },
    {
      q: "How many policies do I need for CMMC Level 2?",
      a: `No rule sets a number. One document per family (14), one combined information security policy, or the answers kept in the SSP and a few logs can all work, as long as each of the ${n.decisions} decisions is written somewhere you can point to and people follow it. The checklist on this page lists every one with the requirement it belongs to.`,
    },
    {
      q: "Which family needs the most written decisions?",
      a: `${top.name} (${top.code}), with ${top.decisions} of its ${top.objectives} objectives. Most are lists: who the authorized users are, which devices may connect, the session lock time, which remote access is allowed. The configuration management family follows, mostly 3.4.7's essential programs, functions, ports, protocols and services.`,
    },
    {
      q: "Is a policy template enough to pass?",
      a: "No. A template that says 'the company limits access to authorized users' answers none of the objectives until it names the users, the devices and the time-outs that apply in your shop, and an assessor also checks that you do what it says. That is why each free template here is a register or log with your own rows, not boilerplate prose.",
    },
    {
      q: "Does NIST SP 800-171 Rev. 3 add a policy requirement?",
      a: `Yes: ${r3.id}, ${r3.title}, says to "${r3.statement[0]}" and to "${r3.statement[1].replace("[Assignment: organization-defined frequency]", "at a frequency you set")}" CMMC Level 2 still assesses Rev. 2 (32 CFR 170.14(c)(3)), so this is not yet checked, but writing your policies this way now costs little.`,
    },
  ];
  const famRow = (f) =>
    `    <tr><th scope="row"><a href="#policy-${f.code.toLowerCase()}">${esc(f.name)} (${f.code})</a></th><td>${f.decisions} of ${f.objectives}</td><td>${f.decisions ? tplLinks(f.templates) : '<span class="muted">nothing to write down</span>'}</td></tr>`;
  const famSection = (f) => {
    const items = d.filter((x) => x.family === f.code);
    if (!items.length)
      return `<h3 id="policy-${f.code.toLowerCase()}">${esc(f.name)} (${f.code})</h3>
<p class="muted">No objective in this family uses those words. Its ${f.objectives} objectives are about doing the work; your SSP describes how.</p>`;
    const byReq = new Map();
    for (const x of items) byReq.set(x.nistId, [...(byReq.get(x.nistId) ?? []), x]);
    return `<h3 id="policy-${f.code.toLowerCase()}">${esc(f.name)} (${f.code}): ${items.length} decision${items.length === 1 ? "" : "s"}</h3>
<ul>
${[...byReq.values()]
  .map(
    (xs) =>
      `  <li><a href="${xs[0].path}">${xs[0].code}</a>: ${xs.map((x) => `<span class="muted">${x.id}</span> ${esc(x.text)}`).join("; ")}${xs[0].templates.length ? ` <span class="muted">(template: ${tplLinks(xs[0].templates)})</span>` : ""}</li>`,
  )
  .join("\n")}
</ul>`;
  };
  return {
    path: POLICY_PATH,
    kind: "faq",
    title: `CMMC policy templates: the ${n.decisions} decisions to write down · ${SHORT_NAME}`,
    description: `CMMC Level 2 policy templates from the objectives: ${n.decisions} of ${n.objectives} NIST 800-171A objectives ask you to define or identify something. Free checklist.`,
    changefreq: "monthly",
    priority: 0.9,
    faq,
    body: `<h1>CMMC policy templates: the ${n.decisions} decisions an assessment expects you to have written down</h1>
<p class="lead">A CMMC policy written in prose that would fit any company answers few of the questions an assessment asks,
because the assessment does not check prose. It checks the ${cite("nist-800-171a", "NIST SP 800-171A")} objectives, and
<strong>${n.decisions} of the ${n.objectives}</strong> say that something in your shop must be defined, identified, specified,
established, documented, developed or assigned: the session lock time, the list of authorized users, the ports you need, who
gets told about an incident. Those are what your policies have to say. This page lists all ${n.decisions}, family by family,
links each to the free template on this site that holds the answer, and gives the whole list as a
<a href="/${POLICY_FILE}" download>CSV checklist</a> with columns for your decision, where it is written and who owns it.</p>
${statusBox()}
<h2>What the rule actually asks for</h2>
<p>CMMC Level 2's requirements are those of NIST SP 800-171 Rev. 2 (${cite("cfr-170-14", "32 CFR 170.14(c)(3)")}). Only
${n.sayPolicy} of the ${n.requirements} requirements mention a policy at all, and ${n.objectivesSayPolicy} of the
${n.objectives} objectives do. None says "write an access control policy". What they do say, again and again, is that a
choice must exist and be knowable: ${n.byVerb.identified} objectives say something "is identified", ${n.byVerb.defined}
"is defined", ${n.byVerb.specified} "is specified", ${n.byVerb.established} "is established", ${n.byVerb.documented}
"is documented", ${n.byVerb.developed} "is developed" and ${n.byVerb.assigned} "is assigned". Those ${n.decisions}
objectives fall under ${n.withDecisions} of the ${n.requirements} requirements. A requirement is met only when every one of its
objectives is (${cite("cfr-170-24", "32 CFR 170.24")}), so a single missing decision fails the requirement it sits under.</p>
<p class="muted">How we counted: an objective is on the list when its text says something "is" or "are" one of those seven
words. ${n.excluded} objectives use the words but describe doing the work, not deciding it, so we left them out:
${ex.map((e) => `${e.id} (${esc(e.why)})`).join("; ")}. The rule and its exceptions are in the page's source and pinned by its
test; the grouping is ours, not NIST's.</p>
<h2>By family</h2>
<div class="table-wrap"><table>
  <caption>Objectives that are decisions to write down, of all the family's objectives, and the free templates that hold them</caption>
  <thead><tr><th scope="col">Family</th><th scope="col">Decisions</th><th scope="col">Free template on this site</th></tr></thead>
  <tbody>
${n.families.map(famRow).join("\n")}
  </tbody>
</table></div>
<p>${n.covered} of the ${n.decisions} decisions sit under a requirement one of the free templates covers. The rest go in the
<a href="${SSP_PATH}">system security plan</a>, which has a section for every requirement.</p>
<h2>The ${n.decisions} decisions, family by family</h2>
<p>Each line is the requirement, then the objective's own words from NIST SP 800-171A. Write your answer next to each in the
<a href="/${POLICY_FILE}" download>CSV checklist</a>, or straight into the template named.</p>
${n.families.map(famSection).join("\n")}
<h2>One policy or fourteen?</h2>
<p>Either. Many small shops keep a short information security policy that states the rules (who may have access, that MFA is
on, that CUI stays in the locked room) and then point to the registers that hold the specifics, because a list of users or a
port list changes far more often than a policy. That is how the templates here are built: each is a workbook with your own
rows and a check on each, so the decision and its evidence are in one place. Whatever you choose, an assessor will
${cite("nist-800-171a", "examine, interview and test")}: the document, the people who follow it and the systems that enforce it.</p>
<p>NIST SP 800-171 Rev. 3 adds a requirement for exactly this, ${r3.id}, ${esc(r3.title)}
(${cite("nist-800-171r3-oscal", "NIST's Rev. 3 catalog")}): ${r3.statement.map((s) => `"${esc(s)}"`).join(" and ")}. CMMC
still assesses Rev. 2; see <a href="${REV3_PATH}">Rev. 2 vs Rev. 3</a>.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${esc(f.a)}</p></details>`).join("\n")}
<section class="sibling">
  <h2>Keep the decisions with the evidence</h2>
  <p>${SHORT_NAME} keeps each requirement's status, owner, implementation statement and evidence next to your SSP and POA&amp;M,
  and prints the SSP from them, so a changed decision is changed in one place. See <a href="/what-it-does">what it does</a>,
  or start with the <a href="${LEVEL2_PATH}">110 Level 2 requirements</a>.</p>
</section>
${sourcesList(["nist-800-171a", "nist-800-171r2", "cfr-170-14", "cfr-170-24", "nist-800-171r3-oscal"])}
${cta}`,
  };
}
