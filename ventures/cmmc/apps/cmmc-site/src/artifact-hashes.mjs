// "CMMC artifact hashing": the artifact hash list a Level 2 certification assessment asks the shop
// for (32 CFR 170.17(c)(4)), the six-year retention of the evidence (170.16(c)(4) and 170.17(c)(4)),
// and a free hasher that makes the list in the browser (artifact-hash-page.js with
// artifact-hash-lib.mjs; nothing is uploaded).
//
// Every quotation is in QUOTES, and test/artifact-hashes.test.mjs finds it word for word in
// fixtures/cfr170/ (32 CFR 170.16 and 170.17 from the eCFR versioner API, 2026-11-01 point in time,
// read 29 Nov 2026, flattened to text; file hashes pinned there). The steps and readings are ours,
// and the page says so. It does not describe the DoD hashing guidance document's contents: the rule
// points to it, and this session did not read it.

import { CSV_HEADER } from "./artifact-hash-lib.mjs";
import { SHORT_NAME } from "./site.mjs";

export const HASH_PATH = "/cmmc-artifact-hashing";
export const HASH_READ = "2026-11-29";

/** The page script, on open builds only (the hasher needs the static files beside the page). */
export const HASH_SCRIPT = '<script type="module" src="./artifact-hash-page.js"></script>';

export const QUOTES = {
  hashRule: {
    file: "cfr170/cfr-32-170.17.txt",
    text: "To ensure that the artifacts have not been altered, the OSC must hash the artifact files using a NIST-approved hashing algorithm.",
  },
  listRule: {
    file: "cfr170/cfr-32-170.17.txt",
    text: "The OSC must provide the C3PAO with a list of the artifact names, the return value of the hashing algorithm, and the hashing algorithm for upload into the CMMC instantiation of eMASS.",
  },
  retainC3pao: {
    file: "cfr170/cfr-32-170.17.txt",
    text: "The hashed artifacts used as evidence for the assessment must be retained by the OSC for six (6) years from the CMMC Status Date.",
  },
  retainSelf: {
    file: "cfr170/cfr-32-170.16.txt",
    text: "The artifacts used as evidence for the assessment must be retained by the OSA for six (6) years from the CMMC Status Date.",
  },
  emassJ: {
    file: "cfr170/cfr-32-170.17.txt",
    text: "(J) List of the artifact names, the return value of the hashing algorithm, and the hashing algorithm used.",
  },
  emassF: {
    file: "cfr170/cfr-32-170.17.txt",
    text: "(F) The name, date, and version of the SSP.",
  },
  emassH: {
    file: "cfr170/cfr-32-170.17.txt",
    text: "(H) Assessment result for each requirement objective.",
  },
  guidance: {
    file: "cfr170/cfr-32-170.17.txt",
    text: "Additional guidance for hashing artifacts can be found in the guidance document listed in paragraph (h) of appendix A to this part.",
  },
  reEval: {
    file: "cfr170/cfr-32-170.17.txt",
    text: "A security requirement that is NOT MET (as defined in § 170.24) may be re-evaluated during the course of the Level 2 certification assessment and for 10 business days following the active assessment period if all of the following conditions exist:",
  },
  reEvalA: {
    file: "cfr170/cfr-32-170.17.txt",
    text: "Additional evidence is available to demonstrate the security requirement has been MET;",
  },
};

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

function hasherForm(open) {
  if (!open) return `<p class="muted">The free hasher runs on the open site only.</p>`;
  return `<form id="hash-form" class="tool" aria-labelledby="hash-h">
  <h2 id="hash-h">Make the hash list (free, in your browser)</h2>
  <p>Choose the evidence files, or a whole folder. Each one is read and hashed with SHA-256 on this computer, with the
  browser's own Web Crypto API. <strong>Nothing is uploaded or stored</strong>, so files that hold CUI can be hashed here
  too. Large folders take a moment; the page says how far it has got.</p>
  <p><label>Files <input id="hash-files" type="file" multiple></label></p>
  <p><label>Or a folder <input id="hash-folder" type="file" webkitdirectory multiple></label></p>
  <div id="hash-out" aria-live="polite"></div>
</form>`;
}

export function hashPage({ cite, statusBox, sourcesList, cta, open = true }) {
  const faq = [
    {
      q: "Do I have to hash my CMMC evidence?",
      a: "For a Level 2 certification assessment by a C3PAO, yes: 32 CFR 170.17(c)(4) says the OSC must hash the artifact files with a NIST-approved hashing algorithm and give the C3PAO the list of names, hash values and the algorithm, which goes into the CMMC instantiation of eMASS. The Level 2 self-assessment section, 170.16, asks that the artifacts be kept for six years but has no hashing sentence. Hashing a self-assessment's evidence anyway costs nothing and lets you show later that a file is the one you assessed.",
    },
    {
      q: "Which hashing algorithm should I use?",
      a: "The rule says a NIST-approved hashing algorithm and names none. SHA-256, specified in NIST's FIPS 180-4 Secure Hash Standard, is the usual choice, and it is what this page and the workspace use. The rule also points to a DoD guidance document on hashing artifacts (appendix A, paragraph (h), of Part 170); read it, or ask your C3PAO, before the assessment.",
    },
    {
      q: "How long do I keep CMMC evidence?",
      a: "Six years from the CMMC Status Date, for both a Level 2 self-assessment (170.16(c)(4)) and a certification assessment (170.17(c)(4)). Keep the exact files you hashed: a file opened and saved again usually gets a different hash.",
    },
    {
      q: "What counts as an artifact?",
      a: "In our reading, every file you show the assessor as evidence: policies and procedures, the SSP, screenshots of settings, exported configurations and logs, training records, the asset inventory and network diagram, service providers' CRMs. A file you only talk about and never hand over is not on the list.",
    },
    {
      q: "Can I check my copies later?",
      a: "Yes. Download the sha256sum file and, in the folder that holds the files, run <code>sha256sum -c cmmc-artifacts.sha256</code> on Linux or macOS (macOS: <code>shasum -a 256 -c</code>). On Windows, PowerShell's <code>Get-FileHash</code> prints a file's SHA-256 to compare with the list. A line that fails means the file changed since it was hashed.",
    },
    {
      q: "Can I add evidence after the assessment?",
      a: "Within limits. A requirement scored NOT MET may be re-evaluated during the assessment and for 10 business days after the active assessment period, if more evidence shows it is met, the change does not weaken requirements already scored MET, and the findings report has not been delivered (170.17(c)(2)). New evidence is a new artifact: hash it and add it to the list.",
    },
  ];
  return {
    path: HASH_PATH,
    kind: "faq",
    title: "CMMC artifact hashing: the hash list, made in your browser",
    description:
      "32 CFR 170.17(c)(4) asks for each artifact's name, hash and algorithm, kept six years. Hash your CMMC evidence free in the browser: nothing is uploaded.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>CMMC artifact hashing: the hash list a C3PAO asks for</h1>
<p class="lead">Before a Level 2 certification assessment, the shop hashes every evidence file and hands the C3PAO a list:
each file's name, its hash and the algorithm used. This page quotes the rule word for word (32 CFR 170.16 and 170.17,
read on the eCFR ${humanDateShort(HASH_READ)}), explains it in our own words, and makes the list for you in the browser,
with nothing uploaded.</p>
${statusBox()}
<h2>What the rule says</h2>
<p>${cite("cfr-170-17", "32 CFR 170.17(c)(4)")}, artifact retention and integrity: ${q("hashRule")} ${q("listRule")}
${q("retainC3pao")}</p>
<p>The list is one of the items the C3PAO's results in eMASS must include, next to ${q("emassF")} and ${q("emassH")}:
${q("emassJ")} (170.17(a)(1)(i)). ${q("guidance")}</p>
<p>For a Level 2 self-assessment, ${cite("cfr-170-16", "32 CFR 170.16(c)(4)")} asks for the retention but has no hashing
sentence: ${q("retainSelf")}</p>
${hasherForm(open)}
<h2>Making the list, step by step</h2>
<p>Our suggested order; the rule fixes the list's contents, not the method.</p>
<ol>
  <li><strong>Freeze the evidence.</strong> Put the final version of every file you will show into one folder, with names
  that say what each is ("3.5.3 MFA policy export 2026-11.pdf"). A file edited after hashing no longer matches.</li>
  <li><strong>Hash the folder</strong> with the tool above, or with <code>sha256sum</code> or PowerShell's
  <code>Get-FileHash</code>. The CSV's columns are ${CSV_HEADER.slice(0, 3)
    .map((h) => `"${h}"`)
    .join(", ")}, the three things 170.17(c)(4) names, plus the size.</li>
  <li><strong>Fix what the check flags</strong>: two different files with one name, the same file twice, an empty file.</li>
  <li><strong>Send the list to the C3PAO</strong> the way they ask, and keep a copy with the files.</li>
  <li><strong>Keep the folder untouched for six years</strong> from the CMMC Status Date, read-only if you can, with a
  backup. Re-run <code>sha256sum -c</code> once a year when you affirm, to show nothing changed.</li>
</ol>
<h2>When evidence changes during the assessment</h2>
<p>${q("reEval")} ${q("reEvalA")} the other two conditions are that the change cannot weaken requirements already scored
MET, and that the findings report has not been delivered. A new or replaced file is a new artifact: hash it and send the
updated list.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<section class="sibling">
  <h2>Already keeping evidence in ${SHORT_NAME}?</h2>
  <p>Every file uploaded to the workspace is hashed with SHA-256 when it arrives. "Artifact hashes (CSV)" on the
  Controls tab downloads the list with the requirement each file supports and a "keep until" date six years from the
  latest CMMC Status Date on your Affirmations page, and flags one name used for two files; the ".sha256" link beside it
  checks the copies on your own drive. The workspace is not a CUI enclave, so a file that holds CUI stays on your systems:
  on a requirement's page, "Kept on your systems" hashes it in your browser the same way this page does and saves only
  its name, size, hash and where you keep it, so it joins the same list beside the uploads. See
  <a href="/what-it-does">what it does</a>.</p>
</section>
${sourcesList(["cfr-170-17", "cfr-170-16", "fips-180-4", "cfr-170"])}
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
