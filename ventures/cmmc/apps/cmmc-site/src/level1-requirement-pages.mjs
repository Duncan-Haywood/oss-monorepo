// One page per CMMC Level 1 requirement ("/ac-l1-b-1-i" for AC.L1-b.1.i): the searches people make
// by Level 1 requirement id ("AC.L1-B.1.I", "IA.L1-b.1.vi", "FAR 52.204-21 (b)(1)(iii)"). Level 1 is
// the free plan, and the largest group of defense suppliers, so these pages are its front door the
// way requirement-pages.mjs is for Level 2.
//
// Nothing new is asserted: the FAR text, the mapping, the objectives (CUI read as FCI) and the
// evidence example come from level1-requirements.mjs (itself checked against apps/cmmc's
// official-text.json and level1.ts); the NIST SP 800-171 text and Level 2 points come from
// requirement-pages.mjs. test/level1-requirement-pages.test.mjs checks every page against them.
//
// Paths are the Level 1 page's own anchors, flat for the same reason as the Level 2 pages (the
// catalogue copy rewrites "/cmmc/x" links to "./x").

import { ACCESS_LIST_PATH, REQUIREMENTS as ACCESS_REQS } from "./access-list.mjs";
import { BOUNDARY_PATH, REQUIREMENTS as BOUNDARY_REQS } from "./boundary-register.mjs";
import { LEVEL1_PATH, level1Requirements } from "./level1-requirements.mjs";
import { SANITIZATION_PATH, REQUIREMENT as SANITIZE_REQ } from "./media-sanitization.mjs";
import { PATCH_LOG_PATH, REQUIREMENTS as PATCH_REQS } from "./patch-antivirus-log.mjs";
import { PHYSICAL_PATH, REQUIREMENT as PHYSICAL_REQ } from "./physical-access.mjs";
import { requirementEntries } from "./requirement-pages.mjs";
import { SHORT_NAME } from "./site.mjs";
import { VISITOR_LOG_PATH, REQUIREMENT as VISITOR_REQ } from "./visitor-log.mjs";

/** Free templates that hold a requirement's evidence, by Level 1 id. */
const TEMPLATES = {
  [PHYSICAL_REQ]: `Start from the free <a href="${PHYSICAL_PATH}">physical access list</a> (.xlsx): every room, closet and cabinet holding contract information, how entry to each is limited, and who is allowed in, with a check on each row.`,
  [VISITOR_REQ]: `Start from the free <a href="${VISITOR_LOG_PATH}">visitor log and access device register</a> (.xlsx): escorts, sign-out and every key, badge and code, with a check on each row.`,
  ...Object.fromEntries(
    ACCESS_REQS.map((id) => [
      id,
      `Start from the free <a href="${ACCESS_LIST_PATH}">user access list</a> (.xlsx): every login, service account and device that can connect, the roles that limit what each may do, and a check on each row.`,
    ]),
  ),
  ...Object.fromEntries(
    BOUNDARY_REQS.map((id) => [
      id,
      `Start from the free <a href="${BOUNDARY_PATH}">external systems and network boundary template</a> (.xlsx): outside systems and how each is limited, who may post publicly and the review before each post, and the network's boundaries, with a check on each row.`,
    ]),
  ),
  ...Object.fromEntries(
    PATCH_REQS.map((id) => [
      id,
      `Start from the free <a href="${PATCH_LOG_PATH}">patch and antivirus log</a> (.xlsx): your time frames, each flaw with its fix-by date, and every device's protection, updates and scans, with a check on each row.`,
    ]),
  ),
  [SANITIZE_REQ]: `Start from the free <a href="${SANITIZATION_PATH}">media sanitization log and certificate of sanitization</a> (.xlsx): every drive, phone, card and box of paper wiped or destroyed, with the details NIST SP 800-88 Rev. 2 lists and a check on each row.`,
};

/** "AC.L1-b.1.i" -> "/ac-l1-b-1-i" (the same slug as the Level 1 page's anchor). */
export const level1Path = (id) => `/${id.toLowerCase().replaceAll(".", "-")}`;

const esc = (s) =>
  String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

/** The 15 requirements with the Level 2 requirements they correspond to. */
export function level1Entries() {
  const l2 = new Map(requirementEntries().map((r) => [r.nistId, r]));
  return level1Requirements().map((r) => ({
    ...r,
    path: level1Path(r.id),
    level2: r.nistIds.map((n) => {
      const x = l2.get(n);
      if (!x) throw new Error(`${r.id} maps to unknown Level 2 requirement ${n}`);
      return { nistId: n, code: x.code, path: x.path, text: x.text, weight: x.weight };
    }),
  }));
}

/** A search-result description within the catalogue check's 160 characters. */
function describe(r) {
  const tail = ` ${r.objectives.length} objectives, what a small shop shows, no POA&M.`;
  const lead = `CMMC ${r.id} (FAR 52.204-21${r.farRef}): ${r.text}`;
  const room = 158 - tail.length;
  const cut = lead.length <= room ? lead : `${lead.slice(0, lead.lastIndexOf(" ", room - 2))}…`;
  return `${cut}${tail}`;
}

/**
 * @param {{ cite: (id: string, text?: string) => string, statusBox: () => string,
 *   sourcesList: (ids: string[]) => string, cta: string }} h helpers from pages.mjs
 * @returns {import("./pages.mjs").Page[]}
 */
export function level1RequirementPages({ cite, statusBox, sourcesList, cta }) {
  const all = level1Entries();
  return all.map((r, i) => {
    const prev = all[i - 1];
    const next = all[i + 1];
    const many = r.level2.length > 1;
    const l2List = r.level2.map((x) => `<a href="${x.path}">${x.code}</a>`).join(", ");
    const faq = [
      {
        q: `What does ${r.id} require?`,
        a: `FAR 52.204-21${r.farRef}: ${r.text} It is one of the 15 CMMC Level 1 requirements, in the ${r.familyName} family, assessed through ${r.objectives.length} objectives taken from NIST SP 800-171A with FCI read for CUI.`,
      },
      {
        q: `Which NIST SP 800-171 requirement${many ? "s match" : " matches"} ${r.id}?`,
        a: `${r.level2.map((x) => `${x.nistId} (${x.code})`).join(", ")}. A shop that meets ${many ? "them" : "it"} for CUI at Level 2 meets ${r.id} too; at Level 1 the same objectives are read for Federal Contract Information.`,
      },
      {
        q: `Can ${r.id} be left open on a POA&M?`,
        a: "No. Level 1 has no POA&M and no points: every one of the 15 requirements must be met, with every objective under it met, before the annual self-assessment is entered in SPRS (32 CFR 170.21 does not allow a POA&M at Level 1).",
      },
    ];
    return {
      path: r.path,
      kind: "faq",
      title: `CMMC ${r.id}: ${r.name}`,
      description: describe(r),
      changefreq: "monthly",
      priority: 0.6,
      faq,
      body: `<p class="muted"><a href="${LEVEL1_PATH}">CMMC Level 1 requirements</a> › ${r.familyName} (${r.family})</p>
<h1>${r.id}: ${esc(r.name)}</h1>
<blockquote class="lead"><p>${esc(r.text)}</p></blockquote>
<p class="muted">Word for word from ${cite("far-52-204-21", "FAR 52.204-21")}${r.farRef}, the clause CMMC Level 1 assesses. The short name above is ours.</p>
<div class="table-wrap"><table>
  <caption>${r.id} at a glance</caption>
  <tbody>
    <tr><th scope="row">FAR 52.204-21</th><td>${r.farRef}</td></tr>
    <tr><th scope="row">Family</th><td>${r.familyName} (${r.family})</td></tr>
    <tr><th scope="row">NIST SP 800-171 Rev. 2</th><td>${l2List}</td></tr>
    <tr><th scope="row">Objectives</th><td>${r.objectives.length}, all of which must be met</td></tr>
    <tr><th scope="row">POA&amp;M</th><td>Not allowed: Level 1 has no POA&amp;M and no points (${cite("cfr-170-21", "32 CFR 170.21")})</td></tr>
    <tr><th scope="row">How often</th><td>Self-assessed every year, with a senior official's affirmation in SPRS (${cite("cfr-170-22", "32 CFR 170.22")})</td></tr>
  </tbody>
</table></div>
<h2>Assessment objectives (${r.objectives.length})</h2>
<p>${r.id} is assessed with the objectives of NIST SP 800-171 ${r.nistIds.join(", ")} in ${cite("nist-800-171a", "NIST SP 800-171A")},
with FCI read wherever they say CUI (${cite("cfr-170-15", "32 CFR 170.15")}). The requirement is met only when every
objective below is met.</p>
<ul>${r.objectives.map((o) => `<li><span class="muted">${o.id}</span> Determine if ${esc(o.text)}</li>`).join("")}</ul>
<h2>What a small shop usually shows</h2>
<p>${esc(r.shows)}</p>
${Object.hasOwn(TEMPLATES, r.id) ? `<p>${TEMPLATES[r.id]}</p>` : ""}
<p class="muted">Our own example, not part of the rule: the objectives above are what an assessment checks, and your senior official decides what is met.</p>
<h2>The same work at Level 2</h2>
<p>${many ? `${r.id} carries the objectives of ${r.level2.length} NIST SP 800-171 requirements` : `${r.id} is NIST SP 800-171 requirement ${r.nistIds[0]}`}, so a shop that later
handles CUI builds on it rather than starting over:</p>
<ul>${r.level2.map((x) => `<li><a href="${x.path}">${x.code}</a> ${esc(x.text)} <span class="muted">(${x.weight} SPRS point${x.weight === 1 ? "" : "s"} at Level 2)</span></li>`).join("")}</ul>
<p>Not sure which level applies? <a href="/fci-vs-cui">FCI vs CUI</a> and <a href="/cmmc-level-1-vs-level-2">Level 1 vs Level 2</a>.</p>
${statusBox()}
<h2>All 15 Level 1 requirements</h2>
<ul>${all.map((s) => (s.path === r.path ? `<li><strong>${s.id}</strong> ${esc(s.name)}</li>` : `<li><a href="${s.path}">${s.id}</a> ${esc(s.name)}</li>`)).join("")}</ul>
<p>${prev ? `← <a href="${prev.path}">${prev.id}</a>` : ""}${prev && next ? " · " : ""}${next ? `<a href="${next.path}">${next.id}</a> →` : ""}</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("\n")}
<section class="sibling">
  <h2>Track ${r.id} in the free Level 1 plan</h2>
  <p>${SHORT_NAME}'s free Level 1 plan keeps a status and evidence for ${r.id} and the other 14 requirements, with these
  objectives beside them, the pass/fail result and the date the next annual affirmation falls due. It does not decide what is
  met or submit anything to SPRS: your senior official does. See <a href="/what-it-does">what it does</a>.</p>
</section>
${sourcesList(["far-52-204-21", "nist-800-171a", "cfr-170-15", "cfr-170-21", "cfr-170-22"])}
${cta}`,
    };
  });
}
