// "ITAR vs CMMC": the question a machine shop holding a defense drawing asks first. Two different
// rules with two different jobs: ITAR (22 CFR 120-130, State Department) says who may receive
// technical data; CMMC (DFARS clauses, 32 CFR 170) says how the shop's systems protect CUI. ITAR
// technical data is also CUI (the CUI Registry's Export Controlled category), so a shop on a DoD
// contract usually owes both.
//
// Every quotation is in QUOTES and is checked word for word against a text saved in fixtures/
// (22 CFR 120 and 122.1 and 15 CFR 734 from the eCFR versioner API at the 2026-11-01 point in time,
// read 29 Nov 2026; the CUI Registry's Export Controlled page, read the same day; DFARS 252.204-7012
// from fixtures/dfars/; hashes pinned in test/itar-cmmc.test.mjs). The comparison rows, the
// checklist and every reading are ours, and the page says so. It is not export-control advice: it
// does not classify any item, and names no product as meeting either rule.

import { CLOUD_PATH } from "./cloud-providers.mjs";
import { FCI_CUI_PATH } from "./fci-cui.mjs";
import { FIPS_PATH } from "./fips.mjs";
import { PHYSICAL_PATH } from "./physical-access.mjs";
import { SHORT_NAME } from "./site.mjs";
import { VISITOR_LOG_PATH } from "./visitor-log.mjs";

export const ITAR_PATH = "/itar-vs-cmmc";

/** The date the ITAR, EAR and CUI Registry texts in fixtures/itar/ were read. */
export const ITAR_READ = "2026-11-29";

/** Quotations, each found word for word in its fixture (test/itar-cmmc.test.mjs). */
export const QUOTES = {
  techData: {
    file: "itar/cfr-22-120.33.txt",
    text: "Information, other than software as defined in § 120.40(g), which is required for the design, development, production, manufacture, assembly, operation, repair, testing, maintenance, or modification of defense articles. This includes information in the form of blueprints, drawings, photographs, plans, instructions, or documentation",
  },
  techDataNot: {
    file: "itar/cfr-22-120.33.txt",
    text: "does not include information concerning general scientific, mathematical, or engineering principles commonly taught in schools, colleges, and universities, or information in the public domain",
  },
  deemedExport: {
    file: "itar/cfr-22-120.50.txt",
    text: "Releasing or otherwise transferring technical data to a foreign person in the United States (a deemed export)",
  },
  deemedAll: {
    file: "itar/cfr-22-120.50.txt",
    text: "Any release in the United States of technical data to a foreign person is deemed to be an export to all countries in which the foreign person has held or holds citizenship or holds permanent residency.",
  },
  releaseVisual: {
    file: "itar/cfr-22-120.56.txt",
    text: "Visual or other inspection by foreign persons of a defense article that reveals technical data to a foreign person",
  },
  releaseOral: {
    file: "itar/cfr-22-120.56.txt",
    text: "Oral or written exchanges with foreign persons of technical data in the United States or abroad",
  },
  releaseAccess: {
    file: "itar/cfr-22-120.56.txt",
    text: "The use of access information to cause or enable a foreign person, including yourself, to access, view, or possess unencrypted technical data",
  },
  usPerson: {
    file: "itar/cfr-22-120.62.txt",
    text: "U.S. person means a person who is a lawful permanent resident as defined by 8 U.S.C. 1101(a)(20) or who is a protected individual as defined by 8 U.S.C. 1324b(a)(3).",
  },
  usEntity: {
    file: "itar/cfr-22-120.62.txt",
    text: "any corporation, business association, partnership, society, trust, or any other entity, organization, or group that is incorporated to do business in the United States",
  },
  foreignEntity: {
    file: "itar/cfr-22-120.63.txt",
    text: "any foreign corporation, business association, partnership, trust, society, or any other entity or group that is not incorporated or organized to do business in the United States",
  },
  encStore: {
    file: "itar/cfr-22-120.54.txt",
    text: "Sending, taking, or storing technical data that is:",
  },
  encE2e: {
    file: "itar/cfr-22-120.54.txt",
    text: "Secured using end-to-end encryption;",
  },
  encFips: {
    file: "itar/cfr-22-120.54.txt",
    text: "Secured using cryptographic modules (hardware or software) compliant with the Federal Information Processing Standards Publication 140-2 (FIPS 140-2) or its successors",
  },
  encAes: {
    file: "itar/cfr-22-120.54.txt",
    text: "other cryptographic means that provide security strength that is at least comparable to the minimum 128 bits of security strength achieved by the Advanced Encryption Standard (AES-128)",
  },
  encCountry: {
    file: "itar/cfr-22-120.54.txt",
    text: "Not intentionally sent to a person in or stored in a country proscribed in § 126.1 of this subchapter",
  },
  e2eDef: {
    file: "itar/cfr-22-120.54.txt",
    text: "The provision of cryptographic protection of data, such that the data is not in an unencrypted form, between an originator (or the originator's in-country security boundary) and an intended recipient (or the recipient's in-country security boundary)",
  },
  e2eNoThird: {
    file: "itar/cfr-22-120.54.txt",
    text: "The means of decryption are not provided to any third party.",
  },
  encAccess: {
    file: "itar/cfr-22-120.54.txt",
    text: "The ability to access technical data in encrypted form that satisfies the criteria set forth in paragraph (a)(5) of this section does not constitute the release or export of such technical data.",
  },
  register: {
    file: "itar/cfr-22-122.1.txt",
    text: "Any person who engages in the United States in the business of manufacturing or exporting or temporarily importing defense articles, or furnishing defense services, is required to register with the Directorate of Defense Trade Controls under § 122.2.",
  },
  registerOnce: {
    file: "itar/cfr-22-122.1.txt",
    text: "engaging in such a business requires only one occasion of manufacturing or exporting or temporarily importing a defense article or furnishing a defense service",
  },
  registerNoExport: {
    file: "itar/cfr-22-122.1.txt",
    text: "A manufacturer who does not engage in exporting must nevertheless register.",
  },
  registerNoRights: {
    file: "itar/cfr-22-122.1.txt",
    text: "Registration does not confer any export rights or privileges.",
  },
  earDeemed: {
    file: "itar/cfr-15-734.13.txt",
    text: "Any release in the United States of “technology” or source code to a foreign person is a deemed export to the foreign person's most recent country of citizenship or permanent residency.",
  },
  earNoThird: {
    file: "itar/cfr-15-734.18.txt",
    text: "the means of decryption are not provided to any third party",
  },
  expt: {
    file: "itar/cui-registry-export-controlled.txt",
    text: "Unclassified information concerning certain items, commodities, technology, software, or other information whose export could reasonably be expected to adversely affect the United States national security and nonproliferation objectives. To include dual use items; items identified in export administration regulations, international traffic in arms regulations (ITAR) and the munitions list; license applications; and sensitive nuclear technology information.",
  },
  exptBanner: {
    file: "itar/cui-registry-export-controlled.txt",
    text: "Banner Marking for Specified Authorities: CUI//SP-EXPT",
  },
  ctiDef: {
    file: "dfars/dfars-252.204-7012.txt",
    text: "technical information with military or space application that is subject to controls on the access, use, reproduction, modification, performance, display, release, disclosure, or dissemination",
  },
};

/**
 * The two rules side by side. Each side is our one-line reading; `quotes` names the quotations on
 * the ITAR side that the reading rests on (the CMMC side links the pages that quote its rules).
 */
export const ROWS = [
  {
    topic: "Who sets it",
    itar: "The State Department's Directorate of Defense Trade Controls (DDTC), for anything on the U.S. Munitions List. No contract is needed for it to apply.",
    cmmc: "DoD, through clauses in your contract (DFARS 252.204-7012, -7019, -7020, -7021) and 32 CFR Part 170.",
    quotes: ["register"],
  },
  {
    topic: "What it controls",
    itar: "Who receives defense articles and technical data: shipping it abroad, or showing it to a foreign person here.",
    cmmc: "How your systems protect FCI and CUI: 15 safeguards at Level 1, the 110 NIST SP 800-171 requirements at Level 2.",
    quotes: ["techData", "deemedExport"],
  },
  {
    topic: "Who may see the data",
    itar: "U.S. persons. A foreign person, even an employee working in your shop, needs a licence or other approval first.",
    cmmc: "Anyone you authorise (3.1.1), after screening (3.9.1). NIST SP 800-171 sets no nationality test.",
    quotes: ["usPerson", "deemedAll", "releaseVisual"],
  },
  {
    topic: "Cloud and email",
    itar: "Storing or sending it encrypted end to end, with FIPS 140-2 or later modules (or AES-128 strength), outside proscribed countries, is not an export. The provider must not hold the means to decrypt.",
    cmmc: "A cloud service holding covered defense information must meet FedRAMP Moderate or its equivalent under DFARS 7012.",
    quotes: ["encStore", "encE2e", "encFips", "e2eNoThird"],
  },
  {
    topic: "Encryption",
    itar: "FIPS 140-2 compliant modules or their successors, or other means at least as strong as AES-128, are one condition of the carve-out.",
    cmmc: "Requirement 3.13.11: FIPS-validated cryptography where it protects CUI (partial credit if encrypted but not validated).",
    quotes: ["encFips", "encAes"],
  },
  {
    topic: "Paperwork you owe",
    itar: "Registration with DDTC if you manufacture a defense article, even once and even if you never export. Licences for each export or foreign-person release.",
    cmmc: "An SSP, a score posted in SPRS, a self-assessment or C3PAO assessment, and an annual affirmation.",
    quotes: ["registerOnce", "registerNoExport"],
  },
  {
    topic: "What it proves",
    itar: "Registration is a precondition for licences, not a grant of any right to export.",
    cmmc: "A current CMMC status shows your systems met the level, not that a given person may receive the data.",
    quotes: ["registerNoRights"],
  },
];

/** Where the two meet: NIST SP 800-171 requirements that also carry an ITAR duty. Ours. */
export const CHECKLIST = [
  {
    req: "AC.L2-3.1.1",
    path: "/ac-l2-3-1-1",
    title: "Authorized users",
    itar: "Mark in your user list who is a U.S. person, and keep foreign persons out of folders, machines and accounts holding ITAR data unless a licence covers them. A shared login defeats this.",
  },
  {
    req: "AC.L2-3.1.3",
    path: "/ac-l2-3-1-3",
    title: "Control the flow of CUI",
    itar: "Block ITAR files from leaving through personal email, consumer file sharing or an overseas supplier's portal.",
  },
  {
    req: "AC.L2-3.1.22",
    path: "/ac-l2-3-1-22",
    title: "Publicly accessible content",
    itar: "No ITAR drawings, part photos or setups on your website, social media or a public quoting marketplace.",
  },
  {
    req: "PS.L2-3.9.1",
    path: "/ps-l2-3-9-1",
    title: "Screen individuals",
    itar: "Record, before access, whether a person meets the ITAR U.S. person definition. The definition rests on two immigration statutes, not on citizenship alone; ask export counsel how to check it lawfully.",
  },
  {
    req: "PE.L2-3.10.1 and 3.10.3",
    path: "/pe-l2-3-10-3",
    title: "Physical access and escorted visitors",
    itar: "A look at a part or a drawing on the bench can be a release. Escort foreign visitors away from ITAR work and log who came in.",
  },
  {
    req: "MP.L2-3.8.1",
    path: "/mp-l2-3-8-1",
    title: "Protect media",
    itar: "Thumb drives and printed travellers carry the same data as the file share. Keep them in the controlled area.",
  },
  {
    req: "SC.L2-3.13.11",
    path: "/sc-l2-3-13-11",
    title: "FIPS-validated cryptography",
    itar: "The same modules can serve both: a validated module meets 3.13.11, and FIPS 140-2 or later is one condition of the ITAR encryption carve-out.",
  },
];

export function itarCounts() {
  return { quotes: Object.keys(QUOTES).length, rows: ROWS.length, checklist: CHECKLIST.length };
}

const esc = (s) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

/** A quotation from QUOTES, marked with its id so the test can find it. */
export function q(id) {
  const x = Object.hasOwn(QUOTES, id) ? QUOTES[id] : null;
  if (!x) throw new Error(`no quote ${id}`);
  return `<q data-quote="${id}">${esc(x.text)}</q>`;
}

export function itarPage({ cite, statusBox, sourcesList, cta }) {
  const n = itarCounts();
  const faq = [
    {
      q: "Is ITAR the same as CMMC?",
      a: "No. ITAR, run by the State Department, decides who may receive defense articles and technical data: no export, and no showing it to a foreign person in the United States, without authorisation. CMMC, run by DoD through your contract, decides how well your systems protect the information. A shop can meet one and break the other: a perfect SPRS score does not license a foreign national on your staff to open an ITAR drawing.",
    },
    {
      q: "Is ITAR technical data CUI?",
      a: "When it comes to you under a DoD contract, it is. The CUI Registry's Export Controlled category names items in the ITAR and the munitions list, with the banner CUI//SP-EXPT, and a drawing with a distribution statement is controlled technical information under DFARS 252.204-7012. That puts the systems holding it in CMMC Level 2 scope where the contract asks for CMMC. Read the markings and ask the sender when they are missing.",
    },
    {
      q: "Does a machine shop that never exports need to register under ITAR?",
      a: "If it manufactures defense articles, 22 CFR 122.1(a) says yes: one occasion of manufacturing is enough, and 'A manufacturer who does not engage in exporting must nevertheless register.' Building to an ITAR drawing is often that. Whether your part is a defense article is a classification question for the drawing's owner and your export counsel, not this page.",
    },
    {
      q: "Do I need GCC High for ITAR?",
      a: "The ITAR does not name a product. 22 CFR 120.54(a)(5) says sending or storing unclassified technical data is not an export if it is encrypted end to end with FIPS 140-2 or later modules (or AES-128 strength), the means of decryption are not provided to any third party, and it is not stored in a proscribed country. Many cloud services hold the keys themselves, which fails the third-party condition; that is why shops look for sovereign US-person-staffed clouds or client-side encryption. DFARS 7012's separate FedRAMP Moderate rule for CUI applies on top.",
    },
    {
      q: "Can a green-card holder work on ITAR parts?",
      a: "The ITAR's U.S. person definition starts with lawful permanent residents and protected individuals (22 CFR 120.62), so a 'U.S. citizens only' rule is narrower than the regulation and can raise employment-discrimination questions. Ask export and employment counsel how to verify status before you write the policy.",
    },
    {
      q: "What about EAR and 600-series parts?",
      a: "The Export Administration Regulations work the same way for 'technology': a release to a foreign person in the United States is a deemed export (15 CFR 734.13(b)), and 15 CFR 734.18(a)(5) has a similar encryption carve-out. EAR-controlled data is also in the CUI Export Controlled category, so the CMMC side does not change.",
    },
  ];
  const row = (r) =>
    `    <tr><th scope="row">${esc(r.topic)}</th><td>${esc(r.itar)}</td><td>${esc(r.cmmc)}</td></tr>`;
  const item = (c) =>
    `  <li><a href="${c.path}">${esc(c.req)}</a>, ${esc(c.title.toLowerCase())}: ${esc(c.itar)}</li>`;
  return {
    path: ITAR_PATH,
    kind: "faq",
    title: `ITAR vs CMMC: what a shop with ITAR drawings owes · ${SHORT_NAME}`,
    description:
      "ITAR vs CMMC for machine shops: who may see technical data vs how your systems protect it, registration, the cloud encryption rule and where the two overlap.",
    changefreq: "monthly",
    priority: 0.9,
    faq,
    body: `<h1>ITAR vs CMMC: two rules, two jobs, and a shop with an ITAR drawing usually owes both</h1>
<p class="lead">ITAR decides <strong>who</strong> may receive a defense drawing. CMMC decides <strong>how well your systems
protect it</strong>. Passing one says nothing about the other. This page quotes the ITAR definitions, its registration rule and
its cloud encryption rule word for word (22 CFR Parts 120 and 122, read on the eCFR ${humanDateShort(ITAR_READ)}), shows why
ITAR data on a DoD job is also CUI, and lists the NIST SP 800-171 requirements where the two meet. The comparison and the
checklist are our reading, not export-control advice: we do not classify any part, and the drawing's owner, the contract and
your counsel decide.</p>
${statusBox()}
<h2>What the ITAR covers</h2>
<p>Technical data (${cite("itar-120", "22 CFR 120.33(a)(1)")}) is ${q("techData")}. It ${q("techDataNot")}.</p>
<p>The rule is about who gets it. An export includes ${q("deemedExport")} (120.50(a)(2)), and ${q("deemedAll")} Technical data is
released through ${q("releaseVisual")}, through ${q("releaseOral")}, and through ${q("releaseAccess")} (120.56(a)). For a shop
that means a foreign visitor walking past the machine, a call with an overseas supplier about the print, or a login handed to
someone who is not a U.S. person.</p>
<p>A U.S. person is defined this way: ${q("usPerson")} It also means ${q("usEntity")} (120.62). A foreign person includes
${q("foreignEntity")} (120.63), so an overseas plater or a supplier's offshore engineering team is a foreign person too.</p>
<h2>Why ITAR data on a DoD job is also CUI</h2>
<p>The ${cite("cui-registry-expt", "CUI Registry")} describes its Export Controlled category as ${q("expt")}
${q("exptBanner")}. DFARS 252.204-7012 separately calls ${q("ctiDef")} controlled technical information. So an ITAR drawing
that reaches you under a DoD contract is CUI, and where the contract asks for CMMC, the systems that hold it are in Level 2
scope. How to read the markings is on <a href="${FCI_CUI_PATH}">FCI vs CUI</a>.</p>
<h2>Side by side</h2>
<div class="table-wrap"><table>
  <caption>${n.rows} differences, our reading of the quoted texts</caption>
  <thead><tr><th scope="col">Topic</th><th scope="col">ITAR (22 CFR 120-130)</th><th scope="col">CMMC (DFARS and 32 CFR 170)</th></tr></thead>
  <tbody>
${ROWS.map(row).join("\n")}
  </tbody>
</table></div>
<h2>Registration: the step machine shops miss</h2>
<p>${q("register")} The rule adds that ${q("registerOnce")}, and ${q("registerNoExport")} (${cite("itar-122-1", "22 CFR 122.1(a)")}).
It is also clear about what registering does not do: ${q("registerNoRights")} (122.1(c)). CMMC never asks about it, so a shop
can hold a CMMC status and still owe DDTC a registration.</p>
<h2>The cloud and email rule</h2>
<p>The ITAR does not list approved products. It says one activity is not an export: ${q("encStore")} unclassified,
${q("encE2e")} ${q("encFips")}, supplemented by key management under NIST guidance, or by ${q("encAes")}; and
${q("encCountry")} (${cite("itar-120", "22 CFR 120.54(a)(5)")}). End-to-end encryption means ${q("e2eDef")}, and
${q("e2eNoThird")} (120.54(b)(1)). If those hold, ${q("encAccess")} (120.54(c)).</p>
<p>The test that catches shops is the third party: a cloud drive or mail service that can decrypt your files itself holds the
means of decryption. On the CMMC side DFARS 7012 asks something different, FedRAMP Moderate or its equivalent for a cloud
service holding CUI; both can apply at once. Which cloud fits is on <a href="${CLOUD_PATH}">do you need GCC High?</a>, and what
FIPS-validated means is on <a href="${FIPS_PATH}">FIPS-validated encryption</a>. The EAR has the same idea for dual-use and
600-series technology: ${q("earDeemed")} (${cite("ear-734", "15 CFR 734.13(b)")}), and its carve-out also requires that
${q("earNoThird")} (734.18(b)).</p>
<h2>Where the two meet in NIST SP 800-171</h2>
<p>${n.checklist} requirements where doing the CMMC work well also covers an ITAR duty (our reading). Each links to the
requirement's own page.</p>
<ul>
${CHECKLIST.map(item).join("\n")}
</ul>
<p>The <a href="${PHYSICAL_PATH}">physical access list template</a> covers who may enter where, the
<a href="${VISITOR_LOG_PATH}">visitor log template</a> the escort and log; the
<a href="/cmmc-level-2-requirements">110 requirements</a> and the <a href="/sprs-score-calculator">SPRS score calculator</a>
cover the rest of Level 2.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${esc(f.a)}</p></details>`).join("\n")}
<section class="sibling">
  <h2>Keep both answers in one place</h2>
  <p>${SHORT_NAME} keeps the SSP boundary around the systems that hold CUI, including ITAR data, each requirement's owner
  and evidence, and the supplier register that records what each order sends. It does not track ITAR registration or
  licences and does not classify parts. See <a href="/what-it-does">what it does</a>.</p>
</section>
${sourcesList(["itar-120", "itar-122-1", "ear-734", "cui-registry-expt", "dfars-7012", "cfr-170"])}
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
