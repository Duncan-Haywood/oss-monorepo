// "FIPS-validated encryption for CMMC": requirement 3.13.11, its partial credit and POA&M exception,
// what "validated" means at NIST's Cryptographic Module Validation Program (CMVP), and the FIPS 140-2
// sunset (every 140-2 certificate placed on CMVP's Historical list on 22 Sep 2026).
//
// Every quotation is in QUOTES and test/fips.test.mjs finds it word for word in fixtures/fips/
// (32 CFR 170.21 and 170.24 from the eCFR versioner API, 2026-11-01 point in time; three CMVP pages on
// csrc.nist.gov; the 3.13.11 discussion from the NIST SP 800-171 Rev. 2 PDF; all read 29 Nov 2026,
// hashes pinned, fixtures/fips/README.md). Requirement text and points come from the same data as the
// SPRS calculator (sprs.mjs, official-text.json), and the score table is computed with its deduction().
// The readings and the checklist are ours, and the page says so. It names no product as validated:
// the module's own CMVP certificate decides. It does not say how an assessor treats a module on the
// Historical list, because no source here does.

import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { SHORT_NAME } from "./site.mjs";
import { CONDITIONAL_MIN_SCORE, deduction, MAX_SCORE, PARTIAL, REQUIREMENTS } from "./sprs.mjs";

export const FIPS_PATH = "/fips-validated-encryption-cmmc";

/** The date the fixtures in fixtures/fips/ were read. */
export const FIPS_READ = "2026-11-29";

/** The requirement this page is about, and the ones where a small shop usually relies on cryptography for CUI. */
export const FIPS_ID = "3.13.11";
/** The app's label for 3.13.11's partial state (apps/cmmc scoring.ts; test/fips.test.mjs checks it). */
export const APP_PARTIAL_LABEL = "Encryption employed to protect CUI, but it is not FIPS-validated";
export const CRYPTO_IDS = ["3.1.13", "3.1.19", "3.8.6", "3.13.8", "3.13.16"];

export const QUOTES = {
  nistDiscussion: {
    file: "fips/nist-sp-800-171r2-3.13.11.txt",
    text: "Cryptographic standards include FIPS-validated cryptography and/or NSA-approved cryptography.",
  },
  scoring: {
    file: "fips/cfr-32-170.24.txt",
    text: "FIPS-validated encryption (CMMC Level 2 security requirement SC.L2-3.13.11) is required to protect the confidentiality of CUI. If encryption is employed, but is not FIPS-validated, three (3) points are subtracted from the maximum score; if encryption is not employed; five (5) points are subtracted from the maximum score.",
  },
  partialTwo: {
    file: "fips/cfr-32-170.24.txt",
    text: "Two derived security requirements, IA.L2-3.5.3 and SC.L2-3.13.11, can be partially effective even if not completely or properly implemented",
  },
  poam: {
    file: "fips/cfr-32-170.21.txt",
    text: "None of the security requirements included in the POA&M have a point value of greater than 1 as specified in the CMMC Scoring Methodology set forth in § 170.24, except SC.L2-3.13.11 CUI Encryption may be included on a POA&M if encryption is employed but it is not FIPS-validated, which would result in a point value of 3",
  },
  poamFloor: {
    file: "fips/cfr-32-170.21.txt",
    text: "The assessment score divided by the total number of CMMC Level 2 security requirements is greater than or equal to 0.8",
  },
  closeout: {
    file: "fips/cfr-32-170.21.txt",
    text: "The closing of a POA&M must be confirmed by a POA&M closeout assessment within 180-days of the Conditional CMMC Status Date.",
  },
  labs: {
    file: "fips/nist-cmvp-overview.txt",
    text: "Cryptographic and Security Testing Laboratories (CSTLs) verify each module meets a set of testable cryptographic and security requirements.",
  },
  modules: {
    file: "fips/nist-cmvp-validated-modules.txt",
    text: "It is important to note that validation certificates are issued for cryptographic modules.",
  },
  embedded: {
    file: "fips/nist-cmvp-validated-modules.txt",
    text: "A module may either be an embedded component of a product or application, or a complete product in and of itself.",
  },
  askVendor: {
    file: "fips/nist-cmvp-validated-modules.txt",
    text: "If the cryptographic module is a component of a larger product or application, one should contact the product or application vendor in order to determine what products utilize an embedded validated cryptographic module.",
  },
  approvedMode: {
    file: "fips/nist-cmvp-validated-modules.txt",
    text: "Additionally, the descriptions may not necessarily reflect the capabilities of the modules when operated in the FIPS-approved mode.",
  },
  revoked: {
    file: "fips/nist-cmvp-validated-modules.txt",
    text: "If a validation certificate is marked as revoked, the module validation is no longer valid and may not be referenced to demonstrate compliance to the 140 standards.",
  },
  historical: {
    file: "fips/nist-cmvp-validated-modules.txt",
    text: "If a validation certificate is marked as historical, Federal Agencies should not include these in new systems but can be procured for legacy systems.",
  },
  notRevoked: {
    file: "fips/nist-cmvp-validated-modules.txt",
    text: "This does not mean that the overall FIPS-140 certificates for these modules have been revoked",
  },
  riskDetermination: {
    file: "fips/nist-cmvp-validated-modules.txt",
    text: "Agencies may make a risk determination on whether to continue using the modules on the Historical list based on their own assessment of where and how the module is used.",
  },
  sunset: {
    file: "fips/nist-cmvp-overview.txt",
    text: "Modules validated as conforming to FIPS 140-2 can continue to be accepted by the Federal agencies of both countries for the protection of controlled unclassified information (United States) or Designated Information (Canada) through September 21, 2026.",
  },
  afterSunset: {
    file: "fips/nist-cmvp-overview.txt",
    text: "After that time CMVP will place the FIPS 140-2 validated modules on the Historical list, allowing agencies to continue using these modules for existing systems only.",
  },
  schedule: {
    file: "fips/nist-cmvp-fips-140-3-transition.txt",
    text: "September 22, 2026 All FIPS 140-2 certificates are placed on the Historical List",
  },
  activeFive: {
    file: "fips/nist-cmvp-overview.txt",
    text: "Upon validation, modules will be placed on the Active list for 5 years (or 2 years for Interim Validations) and may be used for new and existing systems.",
  },
  noNew1402: {
    file: "fips/nist-cmvp-overview.txt",
    text: "As of April 1, 2022, the CMVP no longer accepted FIPS 140-2 submissions for new validation certificates",
  },
  considerAll: {
    file: "fips/nist-cmvp-fips-140-3-transition.txt",
    text: "CMVP recommends purchasers consider all modules that appear on the Validated Modules Search Page and meet their requirements for the best selection of cryptographic modules, regardless of whether the modules are validated against FIPS 140-2 or FIPS 140-3.",
  },
};

/**
 * Places a small shop's CUI is usually protected by cryptography, with what to write down for each
 * (our checklist, not a rule). `ids` are the requirements the place most often serves.
 */
export const PLACES = [
  {
    place: "Laptops and desktops that open CUI drawings",
    ids: ["3.13.16"],
    note: "The full-disk encryption built into the operating system or a third-party tool. Record the module the vendor names for it and the setting that turns on its approved mode, where its Security Policy asks for one.",
  },
  {
    place: "The file server or NAS holding CUI",
    ids: ["3.13.16"],
    note: "Disk or volume encryption on the server, or the storage appliance's own. Appliances often name a module in their documentation; ask for the certificate number if they do not.",
  },
  {
    place: "Remote access into the CUI systems (VPN, remote desktop gateway)",
    ids: ["3.1.13", "3.13.8"],
    note: "The VPN or gateway's cryptographic module, on both ends where the client does its own encryption.",
  },
  {
    place: "Email and file transfer that carry CUI",
    ids: ["3.13.8"],
    note: "The service's encryption in transit and at rest. A cloud service holding CUI also has the FedRAMP question (see the cloud providers page); keep its answer on the module beside that.",
  },
  {
    place: "USB drives and other media that carry CUI out of the shop",
    ids: ["3.8.6"],
    note: "An encrypted drive's own module, or file encryption applied before copying. 3.8.6 allows alternative physical safeguards instead; write down which you use.",
  },
  {
    place: "Phones and tablets that can reach CUI",
    ids: ["3.1.19"],
    note: "The device's storage encryption, and the app or container the CUI is opened in if that does its own.",
  },
  {
    place: "Backups of CUI, on site or in the cloud",
    ids: ["3.13.16"],
    note: "The backup tool's encryption of the copies. A cloud backup holding CUI is a cloud service holding CUI.",
  },
];

const BY_ID = new Map(REQUIREMENTS.map((r) => [r.nistId, r]));
function req(id) {
  const r = BY_ID.get(id);
  if (!r) throw new Error(`no requirement ${id}`);
  return r;
}

/** The three ways 3.13.11 can stand, and what each subtracts (from sprs.mjs, the calculator's rules). */
export function fipsScoring() {
  const none = { notMet: new Set(), partial: new Set() };
  return {
    validated: deduction(FIPS_ID, none),
    notValidated: deduction(FIPS_ID, { notMet: new Set([FIPS_ID]), partial: new Set([FIPS_ID]) }),
    notEncrypted: deduction(FIPS_ID, { notMet: new Set([FIPS_ID]), partial: new Set() }),
  };
}

export function fipsCounts() {
  return {
    quotes: Object.keys(QUOTES).length,
    places: PLACES.length,
    cryptoRequirements: CRYPTO_IDS.length,
    cryptoPoints: CRYPTO_IDS.reduce((s, id) => s + req(id).weight, 0),
  };
}

const esc = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

export function quoteText(id) {
  const x = Object.hasOwn(QUOTES, id) ? QUOTES[id] : null;
  if (!x) throw new Error(`no quote ${id}`);
  return x.text;
}

const q = (id) => `<q data-quote="${id}">${esc(quoteText(id))}</q>`;

export function fipsPage({ cite, statusBox, sourcesList, cta }) {
  const r = req(FIPS_ID);
  const s = fipsScoring();
  const n = fipsCounts();
  const objectives = official.level2.find((x) => x.nistId === FIPS_ID)?.objectives ?? [];
  if (objectives.length !== 1) throw new Error(`${FIPS_ID}: expected one objective`);
  const objective = objectives[0];
  const faq = [
    {
      q: "What is FIPS-validated encryption for CMMC?",
      a: `Encryption done by a cryptographic module that NIST's Cryptographic Module Validation Program has validated against FIPS 140-2 or FIPS 140-3, and that is used the way its certificate and Security Policy describe. CMMC Level 2 requirement 3.13.11 asks for it wherever cryptography protects the confidentiality of CUI. Encryption that is merely "AES-256" or "FIPS compliant" on a spec sheet, with no certificate behind the module, is not validated.`,
    },
    {
      q: "How many points is 3.13.11 worth in the SPRS score?",
      a: `${s.notEncrypted} points if CUI is not encrypted, ${s.notValidated} if it is encrypted but the encryption is not FIPS-validated (one of the two partial credits in 32 CFR 170.24), and none once it is FIPS-validated.`,
    },
    {
      q: "Can 3.13.11 go on a POA&M?",
      a: `Only when CUI is encrypted but the encryption is not FIPS-validated, which scores ${s.notValidated} points; 32 CFR 170.21(a)(2)(ii) makes that the one exception to the rule that only 1-point requirements may be open. Unencrypted CUI (${s.notEncrypted} points) cannot. The score must still be at least ${CONDITIONAL_MIN_SCORE} of ${MAX_SCORE}, and the POA&M must be closed within 180 days.`,
    },
    {
      q: "Is a FIPS 140-2 module still FIPS-validated after September 21, 2026?",
      a: 'CMVP placed every FIPS 140-2 certificate on its Historical list on September 22, 2026. CMVP says a Historical certificate has not been revoked, that federal agencies should not put such modules in new systems but may keep them in existing ones, and that agencies may make their own risk determination. The CMMC rule says "FIPS-validated" and does not mention the Active or Historical lists, and this page has no DoD statement on how an assessor treats a Historical module. Record each module\'s certificate and status, buy FIPS 140-3 modules on the Active list for anything new, and ask your assessor or prime about the rest before you score it.',
    },
    {
      q: "Does FIPS 140-3 replace FIPS 140-2?",
      a: "Yes. FIPS 140-3 superseded FIPS 140-2 and took effect on September 22, 2019; CMVP stopped accepting FIPS 140-2 submissions for new certificates on April 1, 2022. FIPS 140-3 certificates stay on the Active list for five years (two for interim validations).",
    },
    {
      q: "How do I check whether a product is FIPS-validated?",
      a: "Ask the vendor for the CMVP certificate number of the cryptographic module inside it, then look it up on CMVP's validated modules search. Check the module name and version match what you run, note whether the certificate is FIPS 140-2 or 140-3 and Active, Historical or Revoked, and read the Security Policy linked from the certificate for how to run it in its approved mode. Keep a screenshot or PDF of the certificate page as evidence.",
    },
    {
      q: "Does CMMC Level 1 require FIPS-validated encryption?",
      a: "No. Level 1 is FAR 52.204-21's 15 safeguards for Federal Contract Information, and none of them is 3.13.11. It is a Level 2 requirement, for CUI.",
    },
  ];
  const row = (id) => {
    const x = req(id);
    return `    <tr><th scope="row">${x.code}</th><td>${esc(x.text)}</td><td>${x.weight}</td></tr>`;
  };
  const place = (p) =>
    `    <tr><th scope="row">${esc(p.place)}</th><td>${p.ids.join(", ")}</td><td>${esc(p.note)}</td></tr>`;
  return {
    path: FIPS_PATH,
    kind: "faq",
    title: `FIPS-validated encryption for CMMC (3.13.11) after 140-2`,
    description:
      "CMMC 3.13.11: FIPS-validated encryption, its 3-point partial credit and POA&M exception, and what the FIPS 140-2 move to CMVP's Historical list means.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>FIPS-validated encryption for CMMC: requirement 3.13.11 after the FIPS 140-2 sunset</h1>
<p class="lead">Requirement ${r.code} is worth ${s.notEncrypted} points, has its own partial credit and is the only requirement
above 1 point that may sit on a POA&amp;M. It is also easy to lose points on without noticing:
encryption can be switched on while nothing shows it is <em>validated</em>. And since CMVP's schedule put every FIPS 140-2
certificate on its Historical list on 22 September 2026, a module that was validated last year may now carry a different
status. The rules are quoted below word for word from 32 CFR Part 170, NIST SP 800-171 and NIST's Cryptographic Module
Validation Program, as read on ${humanDateShort(FIPS_READ)}; the readings and the checklist are ours.</p>
${statusBox()}
<h2>What 3.13.11 asks</h2>
<p>${cite("nist-800-171r2", "NIST SP 800-171 Rev. 2")}: <q>${esc(r.text)}</q> Its one assessment objective in
${cite("nist-800-171a", "SP 800-171A")}: <q>${esc(objective)}</q> The discussion adds: ${q("nistDiscussion")}</p>
<p>So the requirement does not ask you to encrypt anything by itself. Other requirements decide where CUI is encrypted;
3.13.11 decides what kind of cryptography counts wherever it is used to keep CUI confidential.</p>
<h2>How it scores</h2>
<p>${cite("cfr-170-24", "32 CFR 170.24(c)(2)(i)(B)(4)(ii)")} names it as one of the two partial credits (${q("partialTwo")}) and
sets the points: ${q("scoring")}</p>
<div class="table-wrap"><table>
  <caption>3.13.11 in the SPRS score, as the free calculator scores it</caption>
  <thead><tr><th scope="col">Where your CUI encryption stands</th><th scope="col">Points subtracted from ${MAX_SCORE}</th></tr></thead>
  <tbody>
    <tr><th scope="row">Not encrypted</th><td>${s.notEncrypted}</td></tr>
    <tr><th scope="row">${esc(PARTIAL[FIPS_ID])}</th><td>${s.notValidated}</td></tr>
    <tr><th scope="row">FIPS-validated cryptography wherever it protects CUI</th><td>${s.validated}</td></tr>
  </tbody>
</table></div>
<p>Tick the partial box for 3.13.11 in the <a href="/sprs-score-calculator">SPRS score calculator</a> to see the same
${s.notValidated} points come off.</p>
<h2>The POA&amp;M exception</h2>
<p>${cite("cfr-170-21", "32 CFR 170.21(a)(2)(ii)")}: ${q("poam")}.</p>
<p>That makes 3.13.11 the one requirement worth more than 1 point that may be open on a Level 2 POA&amp;M, and only in its
partial state. The other conditions still apply: ${q("poamFloor")} (${CONDITIONAL_MIN_SCORE} of ${MAX_SCORE}), and
${q("closeout")} Unencrypted CUI cannot be put on a POA&amp;M at all. Every other requirement's verdict is on the
<a href="/cmmc-poam-eligible-requirements">POA&amp;M eligibility page</a>.</p>
<h2>"Validated" means a certificate for the module</h2>
<p>FIPS validation is done by NIST's ${cite("nist-cmvp", "Cryptographic Module Validation Program")}, run with the
Canadian Centre for Cyber Security. ${q("labs")} From the ${cite("nist-cmvp-modules", "validated modules page")}:
${q("modules")} ${q("embedded")} ${q("askVendor")}</p>
<p>In our reading, three things follow for a shop:</p>
<ol>
  <li><strong>"AES-256" or "FIPS compliant" is not validation.</strong> The algorithm being an approved one does not make
  the module validated. What counts is a CMVP certificate for the module that does the encryption.</li>
  <li><strong>The certificate has to match what you run.</strong> Look up the certificate number the vendor gives you,
  and check the module name and version against your product.</li>
  <li><strong>The module has to be used as validated.</strong> ${q("approvedMode")} The Security Policy linked from each
  certificate says how to run the module in its approved mode; some products need a setting turned on.</li>
</ol>
<h2>The FIPS 140-2 sunset: Active, Historical and Revoked</h2>
<p>From the ${cite("nist-cmvp", "CMVP overview")}: ${q("sunset")} ${q("afterSunset")} The
${cite("nist-cmvp-transition", "FIPS 140-3 transition schedule")} lists: <q data-quote="schedule">${esc(quoteText("schedule"))}</q>.
New FIPS 140-2 certificates stopped long before that: ${q("noNew1402")}. For FIPS 140-3: ${q("activeFive")}</p>
<p>What each status means, from the ${cite("nist-cmvp-modules", "validated modules page")}:</p>
<ul>
  <li><strong>Revoked:</strong> ${q("revoked")}</li>
  <li><strong>Historical:</strong> ${q("historical")} ${q("notRevoked")}. ${q("riskDetermination")}</li>
  <li><strong>Active:</strong> usable for new and existing systems, as quoted above.</li>
</ul>
<p>And on choosing between them: ${q("considerAll")}</p>
<p><strong>What this means for 3.13.11 (our reading).</strong> 32 CFR 170.21 and 170.24 say "FIPS-validated" and do not
mention the Active or Historical lists, and none of the sources on this page says how a CMMC assessor treats a module whose
FIPS 140-2 certificate is now Historical. CMVP's guidance above is written for federal agencies, not for contractors'
assessments. So we would not tell you a Historical module passes or fails. What is safe to do now:</p>
<ul>
  <li>Record, for every module that protects CUI, its certificate number, the standard (140-2 or 140-3) and its status today.</li>
  <li>Buy FIPS 140-3 modules on the Active list for anything new, since Historical modules are not for new systems.</li>
  <li>For a Historical module already in use, write down where it is used and when you expect the vendor's FIPS 140-3
  module, and ask your assessor or your prime how they will score it before you mark 3.13.11 met.</li>
  <li>If a module turns out not to be validated at all, 3.13.11 is the ${s.notValidated}-point partial case, not met.</li>
</ul>
<h2>Where 3.13.11 usually applies in a small shop</h2>
<p>These ${n.cryptoRequirements} requirements are where a shop most often relies on cryptography for CUI. Text and points as
the <a href="/cmmc-level-2-requirements">Level 2 requirements page</a> lists them (together ${n.cryptoPoints} points of
their own, on top of 3.13.11's ${s.notEncrypted}):</p>
<div class="table-wrap"><table>
  <caption>Requirements that use cryptography to protect CUI, from NIST SP 800-171 Rev. 2</caption>
  <thead><tr><th scope="col">Requirement</th><th scope="col">Text</th><th scope="col">Points</th></tr></thead>
  <tbody>
${CRYPTO_IDS.map(row).join("\n")}
  </tbody>
</table></div>
<p>Where 3.8.6 or 3.13.8 is met by alternative physical safeguards instead, cryptography is not what protects the CUI there,
and in our reading 3.13.11 has nothing to apply to in that place.</p>
<h2>A checklist, place by place</h2>
<p>For each place below that holds or carries your CUI, write down the product, the cryptographic module the vendor names,
its CMVP certificate number, FIPS 140-2 or 140-3, its status on the day you checked, and how it is set to run in its
approved mode. Our checklist, not a rule, and it names no product as validated: the certificate does.</p>
<div class="table-wrap"><table>
  <caption>${n.places} places a small shop's CUI is usually encrypted (our list)</caption>
  <thead><tr><th scope="col">Place</th><th scope="col">Requirements</th><th scope="col">What to check</th></tr></thead>
  <tbody>
${PLACES.map(place).join("\n")}
  </tbody>
</table></div>
<p>A cloud service that holds CUI has a second question beside this one, FedRAMP Moderate or equivalent:
<a href="/cmmc-cloud-service-providers">do you need GCC High?</a> covers it.</p>
<p>The commonest place 3.13.11 bites is email: <a href="/how-to-send-cui-by-email">how to send CUI by email</a> covers 3.13.8 in transit and the ways a small shop sends a CUI drawing.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<section class="sibling">
  <h2>Keep the certificates with the requirement</h2>
  <p>In ${SHORT_NAME}, 3.13.11 has its partial state, "${esc(APP_PARTIAL_LABEL)}",
  which scores ${s.notValidated} and lets it onto the POA&amp;M as 32 CFR 170.21 allows, while unencrypted CUI stays off it.
  On the Level 2 plan, attach each module's certificate page as evidence on the requirement, and the SSP and score move as you replace
  modules. It does not decide whether a module is validated: CMVP's certificate does. See
  <a href="/what-it-does">what it does</a>.</p>
</section>
${sourcesList(["nist-800-171r2", "nist-800-171a", "cfr-170-24", "cfr-170-21", "nist-cmvp", "nist-cmvp-modules", "nist-cmvp-transition"])}
${cta}`,
  };
}

function humanDateShort(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  return `${d} ${months[m - 1]} ${y}`;
}
