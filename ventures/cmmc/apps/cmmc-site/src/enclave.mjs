// "CMMC enclave": whether a small shop should put CUI in a separate enclave or bring the whole company
// into its Level 2 scope, worked through one invented 14-person machine shop under three scopes
// (whole company, contractor risk managed office, separated enclave), with the asset counts computed
// from the table below rather than typed.
//
// Every quotation is in QUOTES, and test/enclave.test.mjs finds it word for word in the saved
// regulation texts (32 CFR 170.19 and 170.4 in fixtures/cfr170/, eCFR versioner API, 2026-11-01 point
// in time, read 30 Nov 2026; hashes pinned in test/cnc-machines.test.mjs and again in the enclave
// test). The rule never defines "enclave": the page says so, and every category below is our reading
// for an invented shop. The scope is the shop's decision and its assessor's.

import { ASSET_PATH } from "./asset-inventory.mjs";
import { BOUNDARY_PATH } from "./boundary-register.mjs";
import { CLOUD_PATH } from "./cloud-providers.mjs";
import { CNC_PATH } from "./cnc-machines.mjs";
import { FCI_CUI_PATH } from "./fci-cui.mjs";
import { GUIDES, SHORT_NAME } from "./site.mjs";
import { SSP_PATH } from "./ssp-template.mjs";

export const ENCLAVE_PATH = "/cmmc-enclave";
export const ENCLAVE_READ = "2026-11-30";

const S19 = "cfr170/cfr-32-170.19.txt";
const S4 = "cfr170/cfr-32-170.4.txt";

/** Quotations, each found word for word in its fixture (test/enclave.test.mjs). */
export const QUOTES = {
  scope: {
    file: S19,
    text: "The CMMC Assessment Scope is the set of all assets in the OSA's environment that will be assessed against CMMC security requirements.",
  },
  cuiDesc: { file: S19, text: "Assets that process, store, or transmit CUI" },
  cuiAssess: { file: S19, text: "Assess against all Level 2 security requirements." },
  spaDesc: {
    file: S19,
    text: "Assets that provide security functions or capabilities to the OSA's CMMC Assessment Scope",
  },
  spaAssess: {
    file: S19,
    text: "Assess against Level 2 security requirements that are relevant to the capabilities provided.",
  },
  crmaDesc: {
    file: S19,
    text: "Assets that can, but are not intended to, process, store, or transmit CUI because of security policy, procedures, and practices in place",
  },
  crmaNoSep: {
    file: S19,
    text: "Assets are not required to be physically or logically separated from CUI assets.",
  },
  crmaLimited: {
    file: S19,
    text: "If OSA's risk-based security policies, procedures, and practices documentation or other findings raise questions about these assets, the assessor can conduct a limited check to identify deficiencies.",
  },
  crmaCost: {
    file: S19,
    text: "The limited check(s) shall not materially increase the assessment duration nor the assessment cost.",
  },
  specDesc: {
    file: S19,
    text: "Assets that can process, store, or transmit CUI but are unable to be fully secured",
  },
  specAssess: { file: S19, text: "Do not assess against other CMMC security requirements." },
  oosDesc: {
    file: S19,
    text: "Assets that cannot process, store, or transmit CUI; and do not provide security protections for CUI Assets",
  },
  oosSeparated: {
    file: S19,
    text: "Assets that are physically or logically separated from CUI assets",
  },
  oosJustify: {
    file: S19,
    text: "Prepare to justify the inability of an Out-of-Scope Asset to process, store, or transmit CUI",
  },
  oosNotInScope: {
    file: S19,
    text: "Assets that fall into any in-scope asset category cannot be considered an Out-of-Scope Asset",
  },
  vdi: {
    file: S19,
    text: "An endpoint hosting a VDI client configured to not allow any processing, storage, or transmission of CUI beyond the Keyboard/Video/Mouse sent to the VDI client is considered an Out-of-Scope Asset",
  },
  cspCui: {
    file: S19,
    text: "The CSP shall meet the FedRAMP requirements in 48 CFR 252.204-7012",
  },
  espCui: {
    file: S19,
    text: "The services provided by the ESP are in the OSA's assessment scope and shall be assessed as part of the OSA's assessment.",
  },
  l3Enclave: {
    file: S19,
    text: "a Level 3 data enclave with greater restrictions and protections within a Level 2 data enclave",
  },
  oosDef: {
    file: S4,
    text: "Out-of-Scope Assets means assets that cannot process, store, or transmit CUI because they are physically or logically separated from information systems that do process, store, or transmit CUI, or are inherently unable to do so; except for assets that provide security protection for a CUI asset (see the definition for Security Protection Assets).",
  },
};

/** The five table 3 categories, short labels for the comparison table. */
export const CATEGORY = {
  cui: { label: "CUI Asset", short: "CUI", desc: "cuiDesc" },
  spa: { label: "Security Protection Asset", short: "SPA", desc: "spaDesc" },
  crma: { label: "Contractor Risk Managed Asset", short: "CRMA", desc: "crmaDesc" },
  specialized: { label: "Specialized Asset", short: "Specialized", desc: "specDesc" },
  oos: { label: "Out-of-Scope Asset", short: "Out of scope", desc: "oosDesc" },
};

/** The three ways the invented shop could draw its boundary. */
export const SCOPES = [
  {
    id: "whole",
    name: "Whole company",
    plain:
      "CUI may land anywhere: drawings arrive in everyone's email, sit on the one file server, get attached to travelers in the job system and printed on the office printer.",
  },
  {
    id: "crma",
    name: "Same network, CUI kept off the office by policy",
    plain:
      "CUI lives on named systems, and the other office PCs are kept off it by policy, training and settings, on the same network.",
  },
  {
    id: "enclave",
    name: "Separated enclave",
    plain:
      "CUI lives only in a separate set of accounts, cloud tenant, share, printer and shop-floor segment. Four people use it; the rest of the office cannot reach it, and the two who work in both reach it through a virtual desktop.",
  },
];

/**
 * The invented shop: 14 people, 8 CNC machines, one CMM, defense work on some jobs. Each row is a kind
 * of asset, how many the shop has, and the category we would read under each scope (null: the shop
 * does not have that asset under that scope). `why` explains the enclave reading, where the categories
 * differ most. All of it is our reading for this invented shop.
 */
export const ASSETS = [
  {
    id: "laptops",
    name: "Owner's and estimator's laptops",
    qty: 2,
    whole: "cui",
    crma: "cui",
    enclave: "oos",
    why: "They quote CUI jobs, but in the enclave they open drawings only in a virtual desktop that passes keyboard, video and mouse; the rule names that endpoint out of scope.",
  },
  {
    id: "office",
    name: "Other office PCs (accounts, purchasing, front desk, sales)",
    qty: 4,
    whole: "cui",
    crma: "crma",
    enclave: "oos",
    why: "No enclave account and no route to it.",
  },
  {
    id: "tenant",
    name: "Company email and cloud files (14 mailboxes)",
    qty: 1,
    whole: "cui",
    crma: "cui",
    enclave: "oos",
    why: "Customers send drawings to the enclave addresses only; the company tenant handles quotes, invoices and everything else.",
  },
  {
    id: "enclave-tenant",
    name: "Enclave email and files on a FedRAMP Moderate (or equivalent) cloud (4 mailboxes)",
    qty: 1,
    whole: null,
    crma: null,
    enclave: "cui",
    why: "Holds CUI, so it is a CUI Asset, and its provider has to meet DFARS 252.204-7012's FedRAMP requirement.",
  },
  {
    id: "vdi",
    name: "Virtual desktop the owner and estimator use to reach the enclave",
    qty: 1,
    whole: null,
    crma: null,
    enclave: "cui",
    why: "The desktop itself processes CUI; only the endpoint showing it is out of scope.",
  },
  {
    id: "phones",
    name: "Phones with company email",
    qty: 8,
    whole: "cui",
    crma: "crma",
    enclave: "oos",
    why: "They reach only the company tenant, which holds no CUI.",
  },
  {
    id: "server",
    name: "Company file server (quotes, invoices, commercial jobs)",
    qty: 1,
    whole: "cui",
    crma: "crma",
    enclave: "oos",
    why: "No CUI on it, and no route from it to the enclave share.",
  },
  {
    id: "erp",
    name: "Job system and travelers",
    qty: 1,
    whole: "cui",
    crma: "cui",
    enclave: "oos",
    why: "Only if CUI jobs carry a job number and a pointer to the enclave, never the drawing itself. Attach one CUI drawing to a traveler and the job system is a CUI Asset again.",
  },
  {
    id: "printer",
    name: "Office printer and scanner",
    qty: 1,
    whole: "cui",
    crma: "cui",
    enclave: "oos",
    why: "CUI prints go to the enclave printer instead.",
  },
  {
    id: "enclave-printer",
    name: "Enclave printer",
    qty: 1,
    whole: null,
    crma: null,
    enclave: "cui",
    why: "Prints CUI drawings and travelers.",
  },
  {
    id: "cam",
    name: "CAM workstations",
    qty: 2,
    whole: "cui",
    crma: "cui",
    enclave: "cui",
    why: "CAM needs the model on a local graphics card; these PCs are inside the enclave.",
  },
  {
    id: "share",
    name: "CUI job share (models, programs, setup sheets)",
    qty: 1,
    whole: "cui",
    crma: "cui",
    enclave: "cui",
    why: "The heart of the enclave.",
  },
  {
    id: "dnc",
    name: "DNC PC",
    qty: 1,
    whole: "cui",
    crma: "cui",
    enclave: "cui",
    why: "Sends CUI programs to the machines.",
  },
  {
    id: "cnc",
    name: "CNC machine controllers",
    qty: 8,
    whole: "specialized",
    crma: "specialized",
    enclave: "specialized",
    why: "Hold CUI programs and run the builder's system, which the shop cannot fully secure (operational technology).",
  },
  {
    id: "cmm",
    name: "CMM and its computer",
    qty: 1,
    whole: "specialized",
    crma: "specialized",
    enclave: "specialized",
    why: "Test equipment that runs CUI inspection programs.",
  },
  {
    id: "security",
    name: "Firewall, MFA, endpoint protection and log server",
    qty: 4,
    whole: "spa",
    crma: "spa",
    enclave: "spa",
    why: "Protect the CUI Assets, so they are assessed for what they do; in the enclave they protect the enclave only.",
  },
  {
    id: "guest",
    name: "Guest Wi-Fi",
    qty: 1,
    whole: "oos",
    crma: "oos",
    enclave: "oos",
    why: "Its own network with no route to anything that holds CUI.",
  },
  {
    id: "monitoring",
    name: "Machine monitoring sensors",
    qty: 1,
    whole: "oos",
    crma: "oos",
    enclave: "oos",
    why: "Read spindle load and cycle counts only, on their own segment.",
  },
];

/** Mailboxes that must sit on a cloud meeting the FedRAMP requirement, per scope. */
export const FEDRAMP_MAILBOXES = { whole: 14, crma: 14, enclave: 4 };

/** Per scope: how many devices and services fall in each category, from ASSETS. */
export function scopeTotals() {
  const out = {};
  for (const s of SCOPES) {
    const t = { cui: 0, spa: 0, crma: 0, specialized: 0, oos: 0 };
    for (const a of ASSETS) {
      const c = a[s.id];
      if (c === null) continue;
      if (!Object.hasOwn(t, c)) throw new Error(`${a.id}: no category ${c}`);
      t[c] += a.qty;
    }
    t.inScope = t.cui + t.spa + t.crma + t.specialized;
    t.mailboxes = Object.hasOwn(FEDRAMP_MAILBOXES, s.id) ? FEDRAMP_MAILBOXES[s.id] : 0;
    out[s.id] = t;
  }
  return out;
}

/** What breaks an enclave in practice: the paths CUI takes out of it (our list). */
export const LEAKS = [
  {
    what: "Email",
    how: "A customer or prime keeps sending drawings to the estimator's usual address. That mailbox, and every device that syncs it, now holds CUI.",
    fix: "Tell customers in writing which address takes CUI, ask them to update their RFQ lists, and set a mail rule that flags CUI markings arriving at the company tenant.",
  },
  {
    what: "The job system",
    how: "Someone attaches the drawing to the traveler or the quote so the floor can see it.",
    fix: "CUI jobs carry a job number and a pointer to the enclave share. Write it into the procedure and check a sample of travelers every month.",
  },
  {
    what: "Printers and scanners",
    how: "A drawing printed or scanned on the office machine leaves a copy in its memory and a print outside the controlled area.",
    fix: "One enclave printer inside the controlled area; block the enclave from every other printer.",
  },
  {
    what: "USB sticks",
    how: "A program walked from the CAM PC to a machine on a stick that also visits the office.",
    fix: "Numbered enclave sticks that never leave the shop floor, recorded in the media log.",
  },
  {
    what: "Backups",
    how: "The enclave share is backed up to the same service as the company server.",
    fix: "The backup holds CUI, so it is a CUI Asset or the backup service is in scope; keep the enclave's backup separate and encrypted.",
  },
  {
    what: "The virtual desktop",
    how: "Clipboard, file transfer or printing is left on, so CUI can reach the laptop.",
    fix: "Turn off clipboard, drive mapping, local printing and file transfer in the virtual desktop's policy, and keep a screenshot of that setting as evidence.",
  },
];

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

function cell(c) {
  if (c === null) return '<td class="muted">not used</td>';
  if (!Object.hasOwn(CATEGORY, c)) throw new Error(`no category ${c}`);
  return `<td>${CATEGORY[c].short}</td>`;
}

function comparisonTable() {
  const t = scopeTotals();
  const rows = ASSETS.map(
    (a) =>
      `    <tr><th scope="row">${esc(a.name)}${a.qty > 1 ? ` (${a.qty})` : ""}</th>${cell(a.whole)}${cell(a.crma)}${cell(a.enclave)}</tr>`,
  ).join("\n");
  const total = (label, key) =>
    `    <tr class="total"><th scope="row">${label}</th>${SCOPES.map((s) => `<td><strong>${t[s.id][key]}</strong></td>`).join("")}</tr>`;
  return `<div class="table-wrap"><table class="compare">
  <caption>An invented 14-person shop under three scopes (our reading, not a determination). Numbers in brackets are how
  many the shop has; the totals count devices and services.</caption>
  <thead><tr><th scope="col">Asset</th>${SCOPES.map((s) => `<th scope="col">${esc(s.name)}</th>`).join("")}</tr></thead>
  <tbody>
${rows}
${total("Assessed against all 110 requirements (CUI Assets)", "cui")}
${total("Assessed for their security function (SPA)", "spa")}
${total("Documented, limited check only (CRMA)", "crma")}
${total("Documented and managed (Specialized)", "specialized")}
${total("In the inventory, SSP and diagram (all in-scope)", "inScope")}
${total("Out of scope (justification ready)", "oos")}
${total("Mailboxes on a FedRAMP Moderate or equivalent cloud", "mailboxes")}
  </tbody>
</table></div>`;
}

function categoryList(cite) {
  return `<ul>
  <li><strong>CUI Asset:</strong> ${q("cuiDesc")}. ${q("cuiAssess")}</li>
  <li><strong>Security Protection Asset:</strong> ${q("spaDesc")}. ${q("spaAssess")}</li>
  <li><strong>Contractor Risk Managed Asset:</strong> ${q("crmaDesc")}. ${q("crmaNoSep")} The assessor reviews the SSP;
  ${q("crmaLimited")} ${q("crmaCost")}</li>
  <li><strong>Specialized Asset:</strong> ${q("specDesc")} (machine controllers, test equipment). ${q("specAssess")}</li>
  <li><strong>Out-of-Scope Asset:</strong> ${q("oosDesc")}, including ${q("oosSeparated")}. The shop must ${q("oosJustify")},
  and ${q("oosNotInScope")}.</li>
</ul>
<p>The definition in ${cite("cfr-170-4", "32 CFR 170.4")} puts the separation at the centre: ${q("oosDef")}</p>`;
}

export function enclavePage({ cite, statusBox, sourcesList, cta }) {
  const t = scopeTotals();
  const faq = [
    {
      q: "What is a CMMC enclave?",
      a: "A part of your company set apart to hold CUI: its own accounts, cloud tenant or share, devices and network segment, separated so the rest of the company cannot reach it. 32 CFR 170 does not define the word; it mentions a data enclave once, for Level 3. What makes an enclave work under the rule is the Out-of-Scope category: assets physically or logically separated from the CUI assets, which are not assessed once the shop can justify why they cannot hold CUI.",
    },
    {
      q: "Is an enclave cheaper than bringing the whole company into scope?",
      a: `Usually, when few people and few jobs touch CUI. In the invented shop on this page, the devices and services assessed against all 110 requirements drop from ${t.whole.cui} to ${t.enclave.cui}, and the mailboxes that need a FedRAMP Moderate or equivalent cloud from ${t.whole.mailboxes} to ${t.enclave.mailboxes}. It is not free: the enclave is a second set of accounts, a second tenant and a printer, and every path out of it has to stay closed. When most jobs and most people touch CUI, the enclave ends up holding most of the company and the saving shrinks.`,
    },
    {
      q: "What is the difference between a Contractor Risk Managed Asset and an Out-of-Scope Asset?",
      a: "Separation. A Contractor Risk Managed Asset can reach CUI but is kept off it by policy, procedure and practice, and does not have to be separated; it goes in the inventory, the SSP and the network diagram, and the assessor can make a limited check. An Out-of-Scope Asset is physically or logically separated from the CUI assets (or cannot hold CUI at all) and only needs a ready justification. A shop that keeps the office on the same network with a policy gets CRMAs; one that separates it gets Out-of-Scope Assets.",
    },
    {
      q: "Can office PCs reach the enclave through a virtual desktop and stay out of scope?",
      a: "Yes, if the virtual desktop passes only keyboard, video and mouse. Table 3 to 32 CFR 170.19(c)(1) says an endpoint hosting a VDI client configured to not allow any processing, storage or transmission of CUI beyond the keyboard, video and mouse is an Out-of-Scope Asset. Turn off clipboard, drive mapping, local printing and file transfer, and keep evidence of the setting. The virtual desktop itself holds CUI and is in scope.",
    },
    {
      q: "Do I need GCC High for an enclave?",
      a: "The cloud that holds your CUI has to meet the FedRAMP requirements in DFARS 252.204-7012 (table 4 to 32 CFR 170.19(c)(2)(i)). That applies to the enclave's email and files, not to the company tenant that never holds CUI. Microsoft's GCC High is one way; other FedRAMP Moderate or equivalent services are another. Which providers fit is on the cloud service providers page.",
    },
    {
      q: "Are the CNC machines inside the enclave?",
      a: "If they run CUI programs, yes: in our reading they are Specialized Assets inside the boundary, documented in the inventory, SSP and diagram with how you manage them, and not assessed against the other requirements. Put them on their own segment that only the enclave's DNC can reach.",
    },
  ];
  const scopeList = SCOPES.map(
    (s) => `<li><strong>${esc(s.name)}.</strong> ${esc(s.plain)}</li>`,
  ).join("\n  ");
  const whyList = ASSETS.filter((a) => a.enclave !== a.whole || a.enclave === "cui")
    .map((a) => `<li><strong>${esc(a.name)}:</strong> ${esc(a.why)}</li>`)
    .join("\n  ");
  const leaks = LEAKS.map(
    (l) =>
      `<tr><th scope="row">${esc(l.what)}</th><td>${esc(l.how)}</td><td>${esc(l.fix)}</td></tr>`,
  ).join("\n    ");
  return {
    path: ENCLAVE_PATH,
    kind: "faq",
    title: `CMMC enclave or whole company? · ${SHORT_NAME}`,
    description:
      "Should a small shop put CUI in a CMMC enclave? The scoping rule quoted, one invented shop under three scopes counted, and the six ways an enclave leaks.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>CMMC enclave or whole company: which scope a small shop should pick</h1>
<p class="lead">Every device and service that can hold CUI is assessed against the 110 NIST SP 800-171 requirements. So
the cheapest Level 2 is usually the one with the fewest things that can hold CUI. An enclave draws that line on purpose: a
separate set of accounts, files, PCs and printer for CUI work, with the rest of the company kept out. This page quotes
the scoping rule (32 CFR 170.19, read on the eCFR ${humanDateShort(ENCLAVE_READ)}), counts one invented 14-person
machine shop under three scopes, and lists the ways an enclave leaks. The categories are our reading; your scope is
your decision and your assessor's.</p>
${statusBox()}
<h2>The short answer</h2>
<p>The rule never defines an enclave. It defines the scope (${q("scope")}) and five asset categories, and it mentions a
data enclave once, describing Level 3 as ${q("l3Enclave")} (${cite("cfr-170-19", "32 CFR 170.19(e)")}). What an enclave
buys is the fifth category: assets separated from the CUI assets are out of scope and are not assessed. In the invented
shop below, separating CUI work into an enclave takes the devices and services assessed against all 110 requirements
from <strong>${t.whole.cui}</strong> to <strong>${t.enclave.cui}</strong>, and the mailboxes that must sit on a
FedRAMP Moderate or equivalent cloud from <strong>${t.whole.mailboxes}</strong> to <strong>${t.enclave.mailboxes}</strong>.
Keeping the office on the same network and off CUI by policy is a middle road: ${t.crma.cui} CUI Assets and ${t.crma.crma}
Contractor Risk Managed Assets that still go in the SSP.</p>
<h2>The five categories that decide it</h2>
<p>From table 3 to ${cite("cfr-170-19", "32 CFR 170.19(c)(1)")}, quoted:</p>
${categoryList(cite)}
<h2>One shop, three scopes</h2>
<p>An invented shop: 14 people, 8 CNC machines, a CMM, defense work on some jobs. Four people touch CUI: the owner and
the estimator (quotes), the programmer and the quality lead. Three ways it could draw its boundary:</p>
<ol>
  ${scopeList}
</ol>
${comparisonTable()}
<p>Why the enclave column reads as it does (our reading):</p>
<ul>
  ${whyList}
</ul>
<p>Two things do not move. The shop floor is inside every scope, because the machines run CUI programs: the controllers
and the CMM stay Specialized Assets (<a href="${CNC_PATH}">CNC machines and CMMC</a>, station by station). And the
security tools protecting the CUI systems are assessed for their function in all three.</p>
<h2>The cloud that holds CUI</h2>
<p>An enclave usually means a second cloud tenant, because of table 4 to ${cite("cfr-170-19", "32 CFR 170.19(c)(2)(i)")}:
when a cloud provider holds CUI, ${q("cspCui")}. A provider that is not a cloud provider and holds CUI is handled
differently: ${q("espCui")} That is why the whole-company scope puts all ${t.whole.mailboxes} mailboxes on a FedRAMP
cloud and the enclave only ${t.enclave.mailboxes}. Which providers meet it, and what a provider's responsibility matrix
covers: <a href="${CLOUD_PATH}">do you need GCC High?</a></p>
<h2>Reaching the enclave from the office</h2>
<p>The owner and estimator in the example work in both worlds. Table 3 gives them a way to do it without bringing their
laptops into scope: ${q("vdi")}. The virtual desktop they reach is a CUI Asset; the laptop that only shows it is not,
as long as clipboard, drive mapping, local printing and file transfer are off.</p>
<h2>How an enclave leaks</h2>
<p>An Out-of-Scope Asset stays out only while it cannot hold CUI. The usual ways CUI escapes a small shop's enclave, and
what we would do about each (our list):</p>
<div class="table-wrap"><table>
  <caption>${LEAKS.length} ways CUI leaves an enclave</caption>
  <thead><tr><th scope="col">Path</th><th scope="col">How it happens</th><th scope="col">What we would do</th></tr></thead>
  <tbody>
    ${leaks}
  </tbody>
</table></div>
<h2>When the enclave is not worth it</h2>
<ul>
  <li><strong>Most jobs are defense jobs.</strong> If nearly every drawing is CUI and nearly everyone touches one, the
  enclave holds nearly the whole company, and running two of everything costs more than it saves.</li>
  <li><strong>Only FCI, no CUI.</strong> Level 1 scoping (${cite("cfr-170-19", "32 CFR 170.19(b)")}) has no Contractor Risk
  Managed category, and its 15 safeguards are light, so separating the systems that hold FCI saves far less. Check which
  you hold on <a href="${FCI_CUI_PATH}">FCI vs CUI</a>.</li>
  <li><strong>Nobody will keep the paths closed.</strong> An enclave that leaks is the whole-company scope with worse
  records. The middle road (CRMAs on one network, written policy, limited checks) may suit a shop that cannot
  enforce separation.</li>
</ul>
<h2>What to do next</h2>
<ol>
  <li><strong>List every device and service</strong>, and sort each into the five categories under the scope you want.
  The free <a href="${ASSET_PATH}">asset inventory template</a> has a column for the category, and the
  <a href="${GUIDES.url}cmmc-scoping-worksheet.html">scoping worksheet</a> walks a shop through it.</li>
  <li><strong>Draw the boundary</strong>: the network diagram and the connections in and out of the enclave. The
  <a href="${BOUNDARY_PATH}">external systems and boundary template</a> records each connection.</li>
  <li><strong>Write it into the SSP</strong>: what is inside, what is out and why, and how each leak above is closed.
  The free <a href="${SSP_PATH}">SSP template</a> has the sections.</li>
  <li><strong>Work the <a href="/cmmc-level-2-requirements">110 requirements</a></strong> on what is inside, and score
  them with the <a href="/sprs-score-calculator">SPRS score calculator</a>.</li>
</ol>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<section class="sibling">
  <h2>Keeping the boundary in ${SHORT_NAME}</h2>
  <p>The workspace keeps the asset inventory by the five table 3 categories, the boundary and its connections, the 110
  requirements with their status and evidence, and writes the SSP and POA&amp;M from them. It does not draw your scope,
  assess or certify you. See <a href="/what-it-does">what it does</a>.</p>
</section>
${sourcesList(["cfr-170-19", "cfr-170-4", "dfars-7012", "nist-800-171r2"])}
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
