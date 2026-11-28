// "CMMC customer responsibility matrix": what a provider's CRM is under 32 CFR 170.19(c)(2), and a free
// reader that runs in the browser on the matrix an MSP or cloud provider sent (.xlsx or CSV) and says
// which of the 110 Level 2 requirements it gives to the provider, which are shared, which stay with the
// shop, and which the matrix leaves out, with each one's SPRS points.
//
// The reader is the workspace's own: apps/cmmc/src/shared/crm-import.ts (and the sheet and id readers
// it uses), turned into browser modules at build time by stripping the TypeScript types
// (node:module stripTypeScriptTypes, Node 22.13+) and renaming the imports to flat files. So the page
// and the Providers screen of the paid workspace read a matrix the same way, and a fix to one is a
// fix to both. Nothing is uploaded: the file is read in the browser.
//
// Quotations: the 32 CFR 170.19 lines are the app's ESP_QUOTES (apps/cmmc/src/shared/service-providers.ts,
// read in full from the eCFR versioner API on 2026-11-26, file sha256 69465e2b...; its test pins the
// quotes' hash), and test/crm-reader.test.mjs checks each one here is word for word one of those. The
// DFARS 252.204-7012 line is checked against fixtures/dfars/. The readings are ours and the page says so.

import { readFileSync } from "node:fs";
import * as nodeModule from "node:module";
import { dirname, join, posix, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SHORT_NAME } from "./site.mjs";

export const CRM_PATH = "/cmmc-customer-responsibility-matrix";

/** The date the app read 32 CFR 170.19 in full (service-providers.ts ESP_RULE_VERIFICATION.readOn). */
export const CFR_170_19_READ = "2026-11-26";

const HERE = dirname(fileURLToPath(import.meta.url));
const SHARED = resolve(HERE, "../../cmmc/src/shared");

/** Quotations: `app` ones equal an ESP_QUOTES entry; `file` ones are found in a fixture. */
export const QUOTES = {
  document: {
    app: "document",
    text: "The use of an ESP, its relationship to the OSA, and the services provided need to be documented in the OSA's SSP and described in the ESP's service description and customer responsibility matrix (CRM), which describes the responsibilities of the OSA and ESP with respect to the services provided.",
  },
  intro: {
    app: "intro",
    text: "The OSA must consider whether the ESP is a Cloud Service Provider (CSP) and whether the ESP processes, stores, or transmits CUI and/or Security Protection Data (SPD).",
  },
  cspCui: {
    app: "cspCui",
    text: "The CSP shall meet the FedRAMP requirements in 48 CFR 252.204-7012",
  },
  espCui: {
    app: "espCui",
    text: "The services provided by the ESP are in the OSA's assessment scope and shall be assessed as part of the OSA's assessment.",
  },
  cspSpd: {
    app: "cspSpd",
    text: "The services provided by the CSP are in the OSA's assessment scope and shall be assessed as Security Protection Assets",
  },
  espSpd: {
    app: "espSpd",
    text: "The services provided by the ESP are in the OSA's assessment scope and shall be assessed as Security Protection Assets.",
  },
  neither: {
    app: "neither",
    text: "A service provider that does not process CUI or SPD does not meet the CMMC definition of an ESP",
  },
  fedramp: {
    file: "dfars/dfars-252.204-7012.txt",
    text: "the Contractor shall require and ensure that the cloud service provider meets security requirements equivalent to those established by the Government for the Federal Risk and Authorization Management Program (FedRAMP) Moderate baseline",
  },
};

/** The five rows of table 4 to 32 CFR 170.19(c)(2)(i), as the page shows them. */
export const ESP_ROWS = [
  {
    holds: "CUI",
    csp: true,
    quote: "cspCui",
    note: "FedRAMP Moderate, or equivalent (DFARS 252.204-7012(b)(2)(ii)(D))",
  },
  { holds: "CUI", csp: false, quote: "espCui", note: "Its services are assessed with yours" },
  {
    holds: "Security Protection Data only",
    csp: true,
    quote: "cspSpd",
    note: "Assessed as Security Protection Assets",
  },
  {
    holds: "Security Protection Data only",
    csp: false,
    quote: "espSpd",
    note: "Assessed as Security Protection Assets",
  },
  { holds: "Neither", csp: null, quote: "neither", note: "Not an ESP; no CRM needed for CMMC" },
];

/** A small matrix in the common one-column layout, for "Try an example". Invented, and labelled so. */
export const EXAMPLE_CSV = [
  "Example MSP customer responsibility matrix (invented for this page)",
  "",
  "Requirement,Title,Responsibility,Notes",
  "AC.L2-3.1.1,Authorized access control,Shared,MSP manages the directory; customer approves accounts",
  "AC.L2-3.1.2,Transaction and function control,Shared,",
  "AC.L2-3.1.20,External connections,Customer,",
  "AU.L2-3.3.1,System auditing,Provider,Logs kept in the MSP's SIEM",
  "AU.L2-3.3.2,User accountability,Provider,",
  "CM.L2-3.4.1,System baselining,Shared,",
  "IA.L2-3.5.3,Multifactor authentication,Provider,MFA enforced on every account",
  "IR.L2-3.6.1,Incident handling,Shared,",
  "MA.L2-3.7.5,Nonlocal maintenance,Provider,",
  "MP.L2-3.8.3,Media disposal,Customer,",
  "PE.L2-3.10.1,Limit physical access,Customer,",
  "RA.L2-3.11.2,Vulnerability scan,Provider,Monthly scans",
  "SC.L2-3.13.1,Boundary protection,Provider,",
  "SC.L2-3.13.11,CUI encryption,Inherited,",
  "SI.L2-3.14.1,Flaw remediation,Shared,MSP patches; customer approves reboots",
  "SI.L2-3.14.2,Malicious code protection,Provider,",
  "3.14.3,Security alerts and advisories,Hybrid,",
  "3.12.4,System security plan,Customer,",
].join("\r\n");

// ---- the reader for the browser ----

/** The app files the browser reader needs: entries, and whatever they import (followed below). */
const ENTRIES = ["crm-import.ts", "controls/sheet-import.ts", "xlsx.ts"];

const flatName = (rel) => `crm-lib-${posix.basename(rel, ".ts")}.js`;

/**
 * The workspace's CRM reader as flat ES modules for the browser: { "crm-lib-crm-import.js": src, ... }.
 * Types are stripped (no transform: the app's shared code uses no enums or namespaces), and each relative
 * import is renamed to its flat file. A type-only import vanishes with the types, so service-providers.ts
 * and scoring.ts are not shipped. Throws if two files would share a flat name or an import is not relative.
 */
export function browserCrmModules({ shared = SHARED } = {}) {
  const strip = nodeModule.stripTypeScriptTypes;
  if (typeof strip !== "function")
    throw new Error(
      "Node 22.13 or later is needed to build the CRM reader (module.stripTypeScriptTypes)",
    );
  const out = {};
  const seen = new Map(); // flat name -> relative path
  const queue = [...ENTRIES];
  while (queue.length > 0) {
    const rel = queue.shift();
    const name = flatName(rel);
    if (seen.has(name)) {
      if (seen.get(name) !== rel) throw new Error(`${rel} and ${seen.get(name)} share ${name}`);
      continue;
    }
    seen.set(name, rel);
    const source = readFileSync(join(shared, rel), "utf8");
    const js = strip(source, { mode: "strip" });
    const rewritten = js.replace(
      /(\bfrom\s*|\bimport\s*)(["'])([^"']+)\2/g,
      (_m, kw, quote, spec) => {
        if (!spec.startsWith("."))
          throw new Error(`${rel} imports ${spec}; only relative imports can be shipped`);
        const target = posix.normalize(posix.join(posix.dirname(rel), `${spec}.ts`));
        if (relative(shared, join(shared, target)).startsWith(".."))
          throw new Error(`${rel} imports outside shared/`);
        queue.push(target);
        return `${kw}${quote}./${flatName(target)}${quote}`;
      },
    );
    out[name] =
      `// Built from apps/cmmc/src/shared/${rel} by cmmc-site's build.mjs (types stripped); do not edit.\n${rewritten}`;
  }
  return out;
}

/** The page's script tag (open builds only, like the SPRS calculator's). */
export const CRM_SCRIPT = '<script type="module" src="./crm-page.js"></script>';

// ---- the page ----

const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

export function q(id) {
  const x = Object.hasOwn(QUOTES, id) ? QUOTES[id] : null;
  if (!x) throw new Error(`no quote ${id}`);
  return `<q data-quote="${id}">${esc(x.text)}</q>`;
}

export const CRM_FAQ = [
  {
    q: "What is a customer responsibility matrix (CRM) in CMMC?",
    a: "It is the provider's document that says, for each requirement, who does the work: the provider, your company, or both. 32 CFR 170.19(c)(2)(ii) asks for the provider's service description and CRM whenever an external service provider (an MSP, MSSP or cloud provider) handles CUI or security protection data for you, and for your SSP to describe the relationship.",
  },
  {
    q: "If the matrix says Provider or Inherited, is the requirement done?",
    a: "Not by itself. The provider's part is in your assessment's scope: 32 CFR 170.19(c)(2) says an ESP's services that touch CUI are assessed as part of your assessment, and those that hold only security protection data as Security Protection Assets. Your SSP says how the requirement is met and points to the provider's evidence; the points still count in your SPRS score, and your company's own part of a shared requirement is still yours to do. (Our reading of the rule.)",
  },
  {
    q: "What about requirements the matrix does not list?",
    a: "They are yours. A provider's matrix covers its service; anything it leaves out, your company meets on its own systems or by other means. The reader lists them with their points so the gaps are visible.",
  },
  {
    q: "Does a cloud provider holding CUI need FedRAMP?",
    a: "Yes, under DFARS 252.204-7012(b)(2)(ii)(D): a cloud service provider that stores, processes or transmits covered defense information must meet the FedRAMP Moderate baseline or equivalent security requirements, and table 4 of 32 CFR 170.19 repeats it for CMMC. Record which basis applies (the FedRAMP Moderate authorization, or the provider's evidence of equivalency) next to the provider in your SSP.",
  },
  {
    q: "My provider's matrix uses Rev. 3 numbers (03.01.01). What now?",
    a: "CMMC Level 2 assesses NIST SP 800-171 Rev. 2 (32 CFR 170.14(c)(3)). Ask the provider for its Rev. 2 or CMMC-numbered matrix; the reader says so when it sees Rev. 3 ids instead of guessing a mapping. The Rev. 2 to Rev. 3 crosswalk is on our NIST 800-171 Rev. 2 vs Rev. 3 page.",
  },
  {
    q: "Is my file uploaded?",
    a: "No. The reader runs in your browser: the file is read on your computer and nothing is sent. Closing the page discards it.",
  },
];

export function crmPage({ cite, statusBox, sourcesList, cta, open = true }) {
  const row = (r) =>
    `    <tr><th scope="row">${esc(r.holds)}</th><td>${r.csp === null ? "Either" : r.csp ? "Yes" : "No"}</td><td>${q(r.quote)}</td><td>${esc(r.note)}</td></tr>`;
  const reader = open
    ? `<section class="crm-reader" id="reader" aria-labelledby="reader-h">
<h2 id="reader-h">Read your provider's matrix</h2>
<p>Choose the matrix your MSP, MSSP or cloud provider sent, as .xlsx or CSV. Each row needs a requirement id
(AC.L2-3.1.1, 3.1.1, or an objective such as 3.1.1[a]) and who carries it, either in one responsibility column (Customer,
Provider, Shared, Inherited, Hybrid, or the provider's own name) or in a column per party marked with an X. The file is read in
this browser and never uploaded.</p>
<form id="crm-form">
  <label for="crm-provider">Provider's name (optional: lets "Microsoft" in a cell count as the provider)</label>
  <input id="crm-provider" type="text" maxlength="200" autocomplete="organization">
  <label for="crm-file">Matrix file (.xlsx or .csv)</label>
  <input id="crm-file" type="file" accept=".xlsx,.csv,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">
  <p><button type="button" id="crm-example">Try an example matrix</button> <span class="muted">(a short matrix from an invented MSP)</span></p>
</form>
<div id="crm-out" aria-live="polite"></div>
<noscript><p>The reader needs JavaScript. Without it, the rules below still say what to look for.</p></noscript>
</section>`
    : "";
  return {
    path: CRM_PATH,
    kind: "faq",
    title: `CMMC customer responsibility matrix (CRM): free reader · ${SHORT_NAME}`,
    description:
      "Read your provider's CMMC customer responsibility matrix free: which NIST 800-171 requirements it carries, shares or leaves to you, with SPRS points.",
    changefreq: "monthly",
    priority: 0.9,
    faq: CRM_FAQ,
    body: `<h1>CMMC customer responsibility matrix: what yours says you still own</h1>
<p class="lead">If an MSP, MSSP or cloud provider handles CUI or your security tools, CMMC asks for its customer responsibility
matrix (CRM) and for your SSP to describe the arrangement. A matrix runs to 110 rows, in a layout each provider picks. Drop
it in the reader below and it lists, for every NIST SP 800-171 Rev. 2 requirement, whether the provider carries it, shares
it or leaves it to you, and what each is worth in your SPRS score. Nothing is uploaded. Quotations are from 32 CFR 170.19
(read on the eCFR ${humanDateShort(CFR_170_19_READ)}) and DFARS 252.204-7012; the readings are ours.</p>
${statusBox()}
<h2>What the rule asks for</h2>
<p>${q("document")} (${cite("cfr-170-19", "32 CFR 170.19(c)(2)(ii)")})</p>
<p>Before that, ${q("intro")} The answer sets how the provider's services are assessed:</p>
<div class="table-wrap"><table>
  <caption>Table 4 to 32 CFR 170.19(c)(2)(i), external service providers in a Level 2 assessment</caption>
  <thead><tr><th scope="col">The provider holds</th><th scope="col">Cloud provider?</th><th scope="col">The rule</th><th scope="col">In short (ours)</th></tr></thead>
  <tbody>
${ESP_ROWS.map(row).join("\n")}
  </tbody>
</table></div>
<p>For a cloud provider holding CUI, ${cite("dfars-7012", "DFARS 252.204-7012(b)(2)(ii)(D)")} says ${q("fedramp")}.
Whether that means GCC High for your email and files is on <a href="/cmmc-cloud-service-providers">cloud and IT providers in a CMMC scope</a>.</p>
${reader}
<h2>How to read the result</h2>
<ul>
  <li><strong>Provider.</strong> The provider does the work. Our reading: it is still in your assessment, so your SSP says how it is
  met and points to the provider's evidence (its service description, its own assessment or FedRAMP package). The points count in
  your score as for any other requirement.</li>
  <li><strong>Shared.</strong> Both do part. Write your company's part in the SSP; it is the part most often missed, because the
  matrix's wording sounds finished.</li>
  <li><strong>Yours.</strong> The matrix says the customer carries it, or says nothing about it. A requirement the matrix leaves out
  is yours as much as one it marks "Customer".</li>
  <li><strong>Rows that disagree.</strong> When a matrix splits one requirement's objectives between you and the provider, the
  reader marks the requirement shared and says why.</li>
  <li><strong>Never on a POA&amp;M.</strong> Some requirements cannot be left open for a conditional status, whoever carries them
  (${cite("cfr-170-21", "32 CFR 170.21")}); the <a href="/cmmc-poam-eligible-requirements">POA&amp;M rules page</a> lists them.</li>
</ul>
<h2>Common questions</h2>
${CRM_FAQ.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<section class="sibling">
  <h2>Keep the matrix with the SSP</h2>
  <p>On the Level 2 plan, ${SHORT_NAME}'s Providers screen reads the same file with the same reader into the provider's record,
  keeps the matrix as evidence, shows each requirement's provider on its page, and writes the external service providers section
  of the SSP. It does not judge whether a provider's claims are true: its service description, evidence and assessment do. See
  <a href="/what-it-does">what it does</a>, score the rest with the <a href="/sprs-score-calculator">SPRS calculator</a>, or sort
  what each order sends you with <a href="/fci-vs-cui">FCI vs CUI</a>.</p>
</section>
${sourcesList(["cfr-170-19", "cfr-170-21", "dfars-7012", "nist-800-171r2"])}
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
