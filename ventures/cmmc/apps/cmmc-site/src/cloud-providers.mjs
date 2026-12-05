// "Do you need GCC High for CMMC?": cloud services and outside IT providers in a small shop's CMMC
// scope. Two rules decide it: DFARS 252.204-7012(b)(2)(ii)(D) (a cloud provider that holds covered
// defense information meets the FedRAMP Moderate baseline or its equivalent and the clause's incident
// duties) and table 4 to 32 CFR 170.19(c)(2)(i) (which external service providers are in a Level 2
// assessment's scope, and how).
//
// Quotations come from two places, both checked word for word by test/cloud-providers.test.mjs:
// - file: a regulation text saved in fixtures/ (DFARS 252.204-7012 and FAR 52.204-21, read 27 Nov
//   2026, hashes pinned in test/dfars-clauses.test.mjs);
// - app: a line of 32 CFR 170.19 the workspace itself shows on its Providers tab, ESP_QUOTES in
//   apps/cmmc/src/shared/service-providers.ts (read in full from the eCFR versioner API on
//   2026-11-26; that app's test pins the quotes' hash). The eCFR refused this session (403 at the
//   proxy, 28 Nov 2026), so the page reuses the app's verified lines rather than new ones.
// The service examples and every reading are ours, and the page says so. It names no product as
// meeting or failing the rule: the provider's own authorization or equivalency evidence decides.

import { SHORT_NAME } from "./site.mjs";

export const CLOUD_PATH = "/cmmc-cloud-service-providers";

/** The date the 170.19 lines were read (the app's ESP_QUOTES). */
export const ESP_READ = "2026-11-26";

/** Quotations: `file` is under fixtures/, `app` is a key of the app's ESP_QUOTES. */
export const QUOTES = {
  d7012Csp: {
    file: "dfars/dfars-252.204-7012.txt",
    text: "If the Contractor intends to use an external cloud service provider to store, process, or transmit any covered defense information in performance of this contract, the Contractor shall require and ensure that the cloud service provider meets security requirements equivalent to those established by the Government for the Federal Risk and Authorization Management Program (FedRAMP) Moderate baseline",
  },
  d7012Duties: {
    file: "dfars/dfars-252.204-7012.txt",
    text: "complies with requirements in paragraphs (c) through (g) of this clause for cyber incident reporting, malicious software, media preservation and protection, access to additional information and equipment necessary for forensic analysis, and cyber incident damage assessment",
  },
  d7012OnBehalf: {
    file: "dfars/dfars-252.204-7012.txt",
    text: "Cloud computing services shall be subject to the security requirements specified in the clause 252.239-7010, Cloud Computing Services, of this contract.",
  },
  d7012Rapid: {
    file: "dfars/dfars-252.204-7012.txt",
    text: "Rapidly report means within 72 hours of discovery of any cyber incident.",
  },
  espIntro: { app: "intro" },
  espCspCui: { app: "cspCui" },
  espCui: { app: "espCui" },
  espCspSpd: { app: "cspSpd" },
  espSpd: { app: "espSpd" },
  espNeither: { app: "neither" },
  espDocument: { app: "document" },
};

/**
 * The cell of table 4 to 32 CFR 170.19(c)(2)(i) for what a provider holds and whether it is a cloud
 * service provider. Mirrors espScope() in apps/cmmc/src/shared/service-providers.ts.
 */
export function cellFor(data, csp) {
  if (data === "neither") return "espNeither";
  if (data === "cui") return csp ? "espCspCui" : "espCui";
  if (data === "spd") return csp ? "espCspSpd" : "espSpd";
  throw new Error(`unknown data ${data}`);
}

const OUTCOME = {
  espCspCui: "In scope; FedRAMP Moderate or equivalent",
  espCui: "In scope; assessed as part of yours",
  espCspSpd: "In scope as a Security Protection Asset",
  espSpd: "In scope as a Security Protection Asset",
  espNeither: "Not an ESP",
};

/**
 * Services a small shop commonly uses, with our reading of which table 4 row each falls in.
 * data: "cui", "spd" (Security Protection Data, no CUI) or "neither"; csp: a cloud service or not.
 */
export const EXAMPLES = [
  {
    service: "Cloud email and file storage where CUI drawings arrive or are saved",
    data: "cui",
    csp: true,
    reading:
      "Holds covered defense information in the cloud, so 7012 asks for the FedRAMP Moderate baseline or its equivalent. Ask the provider which of its plans has that authorization or evidence; the plan you are on is the one that counts.",
  },
  {
    service: "A cloud CAD/CAM or ERP service that saves models, programs or drawing attachments",
    data: "cui",
    csp: true,
    reading:
      "Programs and models made from a CUI drawing are CUI too, so the same test applies. If only POs and schedules are stored there (FCI, no CUI), 7012's cloud paragraph does not reach it.",
  },
  {
    service: "Cloud backup that keeps copies of the file server holding CUI",
    data: "cui",
    csp: true,
    reading:
      "Encrypted or not, it stores CUI in the cloud, so it is in the same row as cloud file storage.",
  },
  {
    service: "A local IT firm (MSP) that administers the CUI computers on site or remotely",
    data: "spd",
    csp: false,
    reading:
      "It handles admin accounts, settings and logs that protect your CUI systems. If its staff also open or store your CUI files, read the CUI row instead.",
  },
  {
    service: "A cloud sign-in and multi-factor service, or a cloud log and alert service",
    data: "spd",
    csp: true,
    reading:
      "It protects the systems that hold CUI without holding CUI itself: assessed for the requirements it carries for you.",
  },
  {
    service: "Payroll, the phone system, the public website host, the shipping account",
    data: "neither",
    csp: true,
    reading:
      "No CUI and nothing that protects the CUI systems. Write one line on why, in case an assessor asks.",
  },
];

export function cloudCounts() {
  const by = (d) => EXAMPLES.filter((e) => e.data === d).length;
  return {
    quotes: Object.keys(QUOTES).length,
    examples: EXAMPLES.length,
    cui: by("cui"),
    spd: by("spd"),
    neither: by("neither"),
  };
}

const esc = (s) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/** A quotation's text: from QUOTES directly, or the 170.19 line ESP_TEXT holds for it. */
export function quoteText(id) {
  const x = Object.hasOwn(QUOTES, id) ? QUOTES[id] : null;
  if (!x) throw new Error(`no quote ${id}`);
  if (x.text) return x.text;
  const t = Object.hasOwn(ESP_TEXT, x.app) ? ESP_TEXT[x.app] : null;
  if (!t) throw new Error(`no ESP text ${x.app}`);
  return t;
}

export function q(id) {
  return `<q data-quote="${id}">${esc(quoteText(id))}</q>`;
}

/**
 * The 170.19 lines the page shows, copied from the app's ESP_QUOTES. The test reads
 * apps/cmmc/src/shared/service-providers.ts and fails if any differs by a character.
 */
export const ESP_TEXT = {
  intro:
    "The OSA must consider whether the ESP is a Cloud Service Provider (CSP) and whether the ESP processes, stores, or transmits CUI and/or Security Protection Data (SPD).",
  cspCui: "The CSP shall meet the FedRAMP requirements in 48 CFR 252.204-7012",
  espCui:
    "The services provided by the ESP are in the OSA's assessment scope and shall be assessed as part of the OSA's assessment.",
  cspSpd:
    "The services provided by the CSP are in the OSA's assessment scope and shall be assessed as Security Protection Assets",
  espSpd:
    "The services provided by the ESP are in the OSA's assessment scope and shall be assessed as Security Protection Assets.",
  neither:
    "A service provider that does not process CUI or SPD does not meet the CMMC definition of an ESP",
  document:
    "The use of an ESP, its relationship to the OSA, and the services provided need to be documented in the OSA's SSP and described in the ESP's service description and customer responsibility matrix (CRM), which describes the responsibilities of the OSA and ESP with respect to the services provided.",
};

const DATA_LABEL = {
  cui: "CUI",
  spd: "Security Protection Data",
  neither: "Neither",
};

export function cloudProvidersPage({ cite, statusBox, sourcesList, cta }) {
  const n = cloudCounts();
  const faq = [
    {
      q: "Do I need Microsoft 365 GCC High for CMMC?",
      a: "Not by name. DFARS 252.204-7012 asks that a cloud service storing, processing or transmitting covered defense information meet the FedRAMP Moderate baseline or its equivalent, and the clause's incident duties; 32 CFR 170.19 repeats that for Level 2 scoping. Neither names a product. GCC High is one common way shops meet it. Another service meets it only if the provider can show FedRAMP Moderate authorization or equivalency evidence for the plan you use. If you keep no CUI in the cloud, the requirement does not apply to that service.",
    },
    {
      q: "Does CMMC Level 1 require FedRAMP?",
      a: "No. Level 1 is FAR 52.204-21's 15 safeguards for Federal Contract Information, and that clause does not mention FedRAMP. The FedRAMP Moderate requirement comes from DFARS 252.204-7012 and applies to cloud services that hold covered defense information, which is CUI.",
    },
    {
      q: "What is an external service provider (ESP) in CMMC?",
      a: "An outside company whose service processes, stores or transmits your CUI or your Security Protection Data (the accounts, settings and logs that protect the CUI systems). A provider that touches neither is not an ESP under the rule. A cloud service is one kind of ESP, a cloud service provider (CSP); a local IT firm is another.",
    },
    {
      q: "Is my IT company (MSP) in my CMMC assessment?",
      a: "If it holds or handles Security Protection Data for the CUI systems, such as admin accounts, remote access or logs, table 4 to 32 CFR 170.19(c)(2)(i) puts its services in your assessment scope as Security Protection Assets. If its staff also process or store CUI, its services are assessed as part of your assessment. Either way it goes in your SSP, with its service description and customer responsibility matrix.",
    },
    {
      q: "What is a customer responsibility matrix (CRM)?",
      a: "The provider's document that says, requirement by requirement, which security requirements it meets for you, which you meet yourself, and which are shared. 32 CFR 170.19(c)(2)(ii) asks for it alongside the provider's service description and your SSP. Ask the provider for the version that matches your plan.",
    },
    {
      q: "Does ITAR data have to be in GCC High?",
      a: "That is an export-control question (ITAR or EAR), not a CMMC one, and this page does not answer it. Export rules can add conditions on who may access the data and where it is kept, which is one reason shops with ITAR drawings choose government cloud tiers. Ask your export-compliance adviser. The ITAR's encryption rule (22 CFR 120.54(a)(5)) is quoted on our ITAR vs CMMC page.",
    },
  ];
  const row = (e) => {
    const cell = cellFor(e.data, e.csp); // throws on an unknown data value
    const label = Object.hasOwn(DATA_LABEL, e.data) ? DATA_LABEL[e.data] : e.data;
    const outcome = Object.hasOwn(OUTCOME, cell) ? OUTCOME[cell] : cell;
    return `    <tr><th scope="row">${esc(e.service)}</th><td>${label}</td><td>${e.csp ? "Yes" : "No"}</td><td>${outcome}</td><td>${esc(e.reading)}</td></tr>`;
  };
  return {
    path: CLOUD_PATH,
    kind: "faq",
    title: `Do you need GCC High for CMMC? Cloud and IT providers`,
    description:
      "GCC High, FedRAMP Moderate and your IT company in a CMMC scope: DFARS 7012 and 32 CFR 170.19's table for cloud and service providers, word for word.",
    changefreq: "monthly",
    priority: 0.9,
    faq,
    body: `<h1>Do you need GCC High for CMMC? Cloud services and IT providers in your scope</h1>
<p class="lead">The question every small shop asks before Level 2 is what to do about email, file storage and the IT
company. Two rules answer it: DFARS 252.204-7012 for any cloud service that holds CUI, and the external service provider
table in 32 CFR 170.19 for what goes into a Level 2 assessment. Both are quoted below word for word (the 170.19 lines as
read on the eCFR ${humanDateShort(ESP_READ)}); the examples and readings are ours. Neither rule names a product.</p>
${statusBox()}
<h2>The cloud rule: FedRAMP Moderate or equivalent</h2>
<p>${cite("dfars-7012", "DFARS 252.204-7012(b)(2)(ii)(D)")}: ${q("d7012Csp")}, and that it ${q("d7012Duties")}.</p>
<p>So three things have to be true of a cloud service that holds covered defense information:</p>
<ol>
  <li><strong>It holds CUI.</strong> If the service only ever sees purchase orders, schedules and invoices (FCI), this
  paragraph does not reach it. <a href="/fci-vs-cui">FCI vs CUI</a> sorts the usual paperwork.</li>
  <li><strong>It meets the FedRAMP Moderate baseline, or the equivalent.</strong> In practice: a FedRAMP Moderate (or
  higher) authorization for the service and plan you use, or the provider's evidence that it is equivalent. Keep that
  evidence; the workspace records it as the provider's "FedRAMP basis".</li>
  <li><strong>It will meet the incident duties</strong> in paragraphs (c) to (g): report, keep images, give DoD access
  for forensics. ${q("d7012Rapid")} Your provider's contract or CRM should say how it does its part.</li>
</ol>
<p>A different clause covers cloud services run for the government itself: ${q("d7012OnBehalf")} (paragraph (b)(1)(i)).
A machine shop using cloud email for its own business is under (b)(2), the paragraph above.</p>
<h2>So, GCC High?</h2>
<p>Microsoft 365 GCC High is one common way shops meet the paragraph above, and the reason it comes up so often. The rule
does not require it by name: any cloud service meets it whose provider can show FedRAMP Moderate authorization or
equivalency evidence for the plan you are on, and that takes on the incident duties. What matters is the plan, not the
brand; providers often sell a commercial tier and a government tier under the same name. Ask for the authorization or
the equivalency evidence and the customer responsibility matrix in writing. If you keep CUI off the cloud entirely
(drawings on a local server, email that never carries CUI), the cloud paragraph has nothing to apply to, though the
systems that do hold CUI still need all 110 requirements.</p>
<p>Export-controlled drawings (ITAR, EAR) can add their own conditions on who may access data and where it is kept. That
is an export-control question, not a CMMC one, and this page does not answer it; the ITAR's own encryption rule is quoted
on <a href="/itar-vs-cmmc">ITAR vs CMMC</a>.</p>
<h2>The scoping table: which providers are in a Level 2 assessment</h2>
<p>${cite("cfr-170-19", "32 CFR 170.19(c)(2)")} sorts every outside provider by what it touches. ${q("espIntro")}</p>
<div class="table-wrap"><table>
  <caption>Table 4 to 32 CFR 170.19(c)(2)(i), the rule's cells word for word</caption>
  <thead><tr><th scope="col">The provider processes, stores or transmits</th><th scope="col">Cloud service provider</th><th scope="col">Other service provider</th></tr></thead>
  <tbody>
    <tr><th scope="row">CUI (with or without Security Protection Data)</th><td>${q("espCspCui")}</td><td>${q("espCui")}</td></tr>
    <tr><th scope="row">Security Protection Data, no CUI</th><td>${q("espCspSpd")}</td><td>${q("espSpd")}</td></tr>
    <tr><th scope="row">Neither</th><td colspan="2">${q("espNeither")}</td></tr>
  </tbody>
</table></div>
<p>Security Protection Data is, in our words, the data that protects the CUI systems: admin accounts, security settings,
logs and alerts. Whatever the row, the rule adds: ${q("espDocument")}</p>
<h2>What a small shop's providers usually are</h2>
<div class="table-wrap"><table>
  <caption>${n.examples} services a small shop commonly uses, with our reading (not a determination)</caption>
  <thead><tr><th scope="col">Service</th><th scope="col">Holds</th><th scope="col">Cloud</th><th scope="col">Table 4 says</th><th scope="col">Our reading</th></tr></thead>
  <tbody>
${EXAMPLES.map(row).join("\n")}
  </tbody>
</table></div>
<h2>What to have on file for each provider</h2>
<ul>
  <li><strong>A line in the SSP</strong>: who the provider is, what it does for you and which systems it touches.</li>
  <li><strong>Its service description and customer responsibility matrix</strong>, the version for your plan.</li>
  <li><strong>For a cloud service holding CUI</strong>: the FedRAMP Moderate authorization or the equivalency evidence,
  and how it meets the 7012 incident duties.</li>
  <li><strong>For a provider that is not an ESP</strong>: one line on why it never touches CUI or Security Protection Data.</li>
  <li><strong>Per requirement</strong>: which ones the provider carries or shares, so the
  <a href="/cmmc-level-2-requirements">110 requirements</a> and the <a href="/sprs-score-calculator">SPRS score</a> count
  them honestly.</li>
</ul>
<p>When a prime flows 7012 down to you, the same questions apply to the cloud services your own suppliers use for the
drawings you send them; <a href="/dfars-cybersecurity-clauses">DFARS cybersecurity clauses explained</a> covers the flow-down.</p>
<p>For the day a CUI drawing has to go to a supplier, <a href="/how-to-send-cui-by-email">how to send CUI by email</a> sorts share links, encrypted email, the customer's portal and the rest.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<section class="sibling">
  <h2>Keep the provider list with the SSP</h2>
  <p>${SHORT_NAME}'s Providers tab sorts each cloud service and IT firm by the same table, quotes the rule's cell, and
  flags a cloud provider holding CUI with no FedRAMP basis on file, a missing service description or CRM, and a
  non-ESP with no reason. "Fill from the matrix" reads the provider's CRM spreadsheet into which requirements it carries
  or shares (try the same reader free on the <a href="/cmmc-customer-responsibility-matrix">customer responsibility matrix
  page</a>), and the Level 2 SSP prints the provider table. It does not decide whether a provider meets FedRAMP
  Moderate: the provider's evidence does. See <a href="/what-it-does">what it does</a>.</p>
</section>
${sourcesList(["dfars-7012", "cfr-170-19", "cfr-170", "far-52-204-21", "nist-800-171r2"])}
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
