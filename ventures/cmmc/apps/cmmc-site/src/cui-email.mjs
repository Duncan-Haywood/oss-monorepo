// "How to send CUI by email": the question a small shop asks the first week a CUI drawing has to go to
// a heat treater, a plater or the prime's buyer. It walks the rules that decide it (NIST SP 800-171
// 3.13.8 and 3.13.11 for the transmission, 3.1.3 and 3.1.20 for where CUI may flow, DFARS
// 252.204-7012(b)(2)(ii)(D) for a cloud email service that holds it, 32 CFR 2002.20(j) for marking the
// covering email, and 32 CFR 2002.14(d) with 3.8.5/3.8.6 when it goes by post on a drive instead),
// then sorts the usual ways of sending, and receiving, by what each still has to show.
//
// Every quotation is in QUOTES and test/cui-email.test.mjs finds it word for word in a saved source:
// fixtures/cui-email/ (32 CFR 2002.14 from the eCFR versioner API at the 2026-11-01 point in time, and
// the 3.13.8 and 3.1.3 discussions from the NIST SP 800-171 Rev. 2 PDF, both read 1 Dec 2026, hashes
// pinned; fixtures/cui-email/README.md), fixtures/cui/ (2002.4, 2002.20) and fixtures/dfars/ (7012).
// Requirement text and points come from the same data as the SPRS calculator (sprs.mjs,
// official-text.json). The ways-of-sending table, the checklist and every reading are ours, and the
// page says so. It names no product or service as meeting the rules: the provider's own evidence does.

import { SHORT_NAME } from "./site.mjs";
import { POAM_EXCLUDED, REQUIREMENTS } from "./sprs.mjs";

export const CUI_EMAIL_PATH = "/how-to-send-cui-by-email";

/** The date the fixtures in fixtures/cui-email/ were read. */
export const CUI_EMAIL_READ = "2026-12-01";

/** The requirements the page lists, in the order it lists them. */
export const EMAIL_IDS = ["3.13.8", "3.13.11", "3.1.3", "3.1.20", "3.8.5", "3.8.6"];

// Same flat path as requirement-pages.mjs requirementPath (that module imports this one).
const requirementPath = (code) => `/${code.toLowerCase().replaceAll(".", "-")}`;

const NIST = "cui-email/nist-sp-800-171r2-3.13.8-3.1.3.txt";
const P2002_14 = "cui-email/cfr-32-2002.14.txt";

/** Quotations: `file` is under fixtures/. */
export const QUOTES = {
  paths: {
    file: NIST,
    text: "Communication paths outside the physical protection of controlled boundaries are susceptible to both interception and modification.",
  },
  appliesTo: {
    file: NIST,
    text: "This requirement applies to internal and external networks and any system components that can transmit information including servers, notebook computers, desktop computers, mobile devices, printers, copiers, scanners, and facsimile machines.",
  },
  commodity: {
    file: NIST,
    text: "Organizations relying on commercial providers offering transmission services as commodity services rather than as fully dedicated services (i.e., services which can be highly specialized to individual customer needs), may find it difficult to obtain the necessary assurances regarding the implementation of the controls for transmission confidentiality.",
  },
  compensate: {
    file: NIST,
    text: "If it is infeasible or impractical to obtain the necessary safeguards and assurances of the effectiveness of the safeguards through appropriate contracting vehicles, organizations implement compensating safeguards or explicitly accept the additional risk.",
  },
  flowExport: {
    file: NIST,
    text: "keeping export-controlled information from being transmitted in the clear to the Internet",
  },
  flowBetween: {
    file: NIST,
    text: "limiting information transfers between organizations based on data structures and content",
  },
  d7012Csp: {
    file: "dfars/dfars-252.204-7012.txt",
    text: "If the Contractor intends to use an external cloud service provider to store, process, or transmit any covered defense information in performance of this contract, the Contractor shall require and ensure that the cloud service provider meets security requirements equivalent to those established by the Government for the Federal Risk and Authorization Management Program (FedRAMP) Moderate baseline",
  },
  holder: {
    file: "cui/cfr-32-2002.4.txt",
    text: "Authorized holder is an individual, agency, organization, or group of users that is permitted to designate or handle CUI, in accordance with this part.",
  },
  transmittal: {
    file: "cui/cfr-32-2002.20.txt",
    text: "When a transmittal document accompanies CUI, the transmittal document must include a CUI marking on its face (“CONTROLLED” or “CUI”), indicating that CUI is attached or enclosed.",
  },
  transmittalRemoved: {
    file: "cui/cfr-32-2002.20.txt",
    text: "“When enclosure is removed, this document is Uncontrolled Unclassified Information”",
  },
  packageRecipient: {
    file: "cui/cfr-32-2002.20.txt",
    text: "Address packages that contain CUI for delivery only to a specific recipient.",
  },
  packageOutside: {
    file: "cui/cfr-32-2002.20.txt",
    text: "Do not put CUI markings on the outside of an envelope or package, or otherwise indicate on the outside that the item contains CUI.",
  },
  postUsps: {
    file: P2002_14,
    text: "May use the United States Postal Service or any commercial delivery service when they need to transport or deliver CUI to another entity;",
  },
  postTracking: {
    file: P2002_14,
    text: "Should use in-transit automated tracking and accountability tools when they send CUI;",
  },
  precautions: {
    file: P2002_14,
    text: "Authorized holders must take reasonable precautions to guard against unauthorized disclosure of CUI.",
  },
  nonFederal: {
    file: P2002_14,
    text: "NIST SP 800-171 (incorporated by reference, see § 2002.2) defines the requirements necessary to protect CUI Basic on non-Federal information systems in accordance with the requirements of this part.",
  },
};

/**
 * The usual ways a small shop sends CUI to another company, with our reading of what each still has
 * to show. `ok`: "fits" (can meet the rules with the evidence named), "depends" (only with conditions
 * most shops cannot show), "no" (does not meet them as described). Not a determination.
 */
export const WAYS = [
  {
    way: "A link from a file share that holds CUI, sent in an ordinary email",
    ok: "fits",
    ids: ["3.13.8", "3.13.11", "3.1.3", "3.1.20"],
    reading:
      "The email carries only a link and a CUI notice; the drawing stays in a share you already treat as in scope. Turn on sign-in for the recipient (no 'anyone with the link'), an expiry, and download logging. A cloud share must meet the 7012 cloud paragraph; keep its FedRAMP basis on file.",
  },
  {
    way: "Encrypted email inside a cloud email service that meets the 7012 cloud paragraph",
    ok: "fits",
    ids: ["3.13.8", "3.13.11", "3.1.3"],
    reading:
      "Use the service's message encryption for the recipient, not only the link between mail servers. Keep the provider's FedRAMP Moderate authorization or equivalency evidence for your plan and the module its encryption uses.",
  },
  {
    way: "A file encrypted before it is attached (encrypted archive or document), with the password sent another way",
    ok: "depends",
    ids: ["3.13.8", "3.13.11"],
    reading:
      "Meets 3.13.8 only if the tool's cryptography is FIPS-validated in the mode you use it (3.13.11), and the password travels by a different channel. Ask your assessor whether your mail service still counts as holding CUI; we found no source that settles it, so plan as if it does.",
  },
  {
    way: "A plain attachment from an ordinary business mailbox",
    ok: "no",
    ids: ["3.13.8", "3.13.11", "3.1.3"],
    reading:
      "Encryption between mail servers is often negotiated hop by hop and can fall back to none, and you cannot show which cryptography each hop used. The mailbox also now holds CUI, which puts the service under the 7012 cloud paragraph.",
  },
  {
    way: "The prime's or customer's own portal (upload there, or download from there)",
    ok: "fits",
    ids: ["3.1.20", "3.13.8"],
    reading:
      "Usually the easiest for both sides: the transmission is the portal's. List it as an external system you use, with the accounts that may use it, and keep the files you download inside your CUI boundary.",
  },
  {
    way: "An encrypted USB drive or disc sent by post or courier",
    ok: "fits",
    ids: ["3.8.5", "3.8.6", "3.13.11"],
    reading:
      "32 CFR 2002.14(d) allows the post or a commercial carrier and asks for tracking; 3.8.6 asks for the drive to be encrypted unless it is otherwise protected, and 3.8.5 for a record of it in transit. Address it to a named person, mark the drive inside, not the package.",
  },
];

const OK_LABEL = {
  fits: "Can meet the rules, with the evidence named",
  depends: "Only under conditions most shops cannot show",
  no: "Does not meet them as described",
};

export function emailCounts() {
  const by = (k) => WAYS.filter((w) => w.ok === k).length;
  return {
    quotes: Object.keys(QUOTES).length,
    ways: WAYS.length,
    fits: by("fits"),
    depends: by("depends"),
    no: by("no"),
  };
}

/** The listed requirements with their text and points, from the calculator's data. */
export function emailRequirements() {
  return EMAIL_IDS.map((id) => {
    const r = REQUIREMENTS.find((x) => x.nistId === id);
    if (!r) throw new Error(`no requirement ${id}`);
    return { ...r, path: requirementPath(r.code), poamNever: POAM_EXCLUDED.includes(id) };
  });
}

const esc = (s) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

export function q(id) {
  const x = Object.hasOwn(QUOTES, id) ? QUOTES[id] : null;
  if (!x) throw new Error(`no quote ${id}`);
  return `<q data-quote="${id}">${esc(x.text)}</q>`;
}

function pointsCell(r) {
  if (r.nistId === "3.13.11") return "5 (3 when encrypted but not FIPS-validated)";
  return String(r.weight);
}

function poamCell(r) {
  if (r.poamNever) return "Never";
  if (r.weight <= 1) return "Yes (1 point)";
  if (r.nistId === "3.13.11") return "Only the 3-point partial";
  return "No";
}

export function cuiEmailPage({ cite, statusBox, sourcesList, cta }) {
  const n = emailCounts();
  const reqs = emailRequirements();
  const faq = [
    {
      q: "Can I email CUI?",
      a: "Yes, if the way you send it encrypts it in transit with FIPS-validated cryptography (NIST SP 800-171 3.13.8 and 3.13.11), only goes to someone allowed to have it (3.1.3), and any cloud email or file service that holds it meets DFARS 252.204-7012's FedRAMP Moderate paragraph. A plain attachment from an ordinary mailbox usually cannot show the first or the last.",
    },
    {
      q: "Is TLS on our email enough for CMMC?",
      a: "Only if you can show it is always on and FIPS-validated for every leg the message travels. Encryption between mail servers is usually negotiated per hop and can fall back to none, so most shops cannot show that for mail leaving their own service. That is why the usual answers are a share link or the service's own message encryption. Our reading, not a determination.",
    },
    {
      q: "Do I have to mark the email itself as CUI?",
      a: '32 CFR 2002.20(j) says a transmittal document that accompanies CUI carries a CUI marking ("CONTROLLED" or "CUI") on its face saying CUI is attached, plus a line such as "When enclosure is removed, this document is Uncontrolled Unclassified Information". A covering email is the usual transmittal document. Part 2002 is written for agencies and authorized holders; your contract says how it reaches you.',
    },
    {
      q: "Is a password-protected PDF or ZIP enough?",
      a: "Only if the encryption in the tool you use is FIPS-validated in that mode (3.13.11), the password goes by another channel, and you have decided how your mail service holding the encrypted file is treated. We found no source that settles the last point, so ask your assessor before you rely on it.",
    },
    {
      q: "A customer emailed CUI to our ordinary mailbox. Now what?",
      a: "That mailbox now holds CUI. Move the file into your CUI share, delete it from the mailbox and its deleted-items folder, note what happened, and ask the customer to use its portal or your share link next time. If it keeps happening, the mailbox service is in scope and needs the 7012 cloud paragraph. If the CUI went somewhere it should not, read your incident plan.",
    },
    {
      q: "Can I mail a USB drive with CUI on it?",
      a: "32 CFR 2002.14(d) allows the Postal Service or a commercial carrier and recommends tracking. 3.8.6 asks for the drive to be encrypted unless otherwise protected, and 3.8.5 for accountability while it travels. Address it to a named person and do not mark the outside of the package.",
    },
  ];
  const reqRow = (r) =>
    `    <tr><th scope="row"><a href="${r.path}">${r.code}</a></th><td>${esc(r.text)}</td><td>${pointsCell(r)}</td><td>${poamCell(r)}</td></tr>`;
  const wayRow = (w) =>
    `    <tr><th scope="row">${esc(w.way)}</th><td>${Object.hasOwn(OK_LABEL, w.ok) ? OK_LABEL[w.ok] : esc(w.ok)}</td><td>${w.ids.join(", ")}</td><td>${esc(w.reading)}</td></tr>`;
  return {
    path: CUI_EMAIL_PATH,
    kind: "faq",
    title: "How to send CUI by email (CMMC and NIST 800-171)",
    description:
      "Emailing a CUI drawing under CMMC: NIST 800-171 transmission rules, DFARS 7012 cloud test and CUI marking word for word, and six ways a small shop sends it.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>How to send CUI by email: the rules and the ways that pass</h1>
<p class="lead">A customer's drawing marked CUI has to reach your heat treater, your plater or the prime's buyer. Can it
go by email? Five rules decide it, all quoted below word for word from saved copies (read 1 Dec 2026): the
NIST SP 800-171 requirements on transmission and flow, DFARS 252.204-7012's cloud paragraph, and the CUI marking and
mailing rules in 32 CFR Part 2002. The table of ways to send it and every reading are ours, not a determination, and
name no product.</p>
${statusBox()}
<h2>The requirements that apply</h2>
<p>From the ${reqs.length} requirements below, two do most of the work: 3.13.8 (encrypt it in transit) and 3.13.11
(with FIPS-validated cryptography). The points are those the <a href="/sprs-score-calculator">SPRS calculator</a>
subtracts when a requirement is not met.</p>
<div class="table-wrap"><table>
  <caption>NIST SP 800-171 Rev. 2 requirements a CUI email or transfer touches (official text)</caption>
  <thead><tr><th scope="col">Requirement</th><th scope="col">Text</th><th scope="col">Points</th><th scope="col">On a POA&amp;M</th></tr></thead>
  <tbody>
${reqs.map(reqRow).join("\n")}
  </tbody>
</table></div>
<h2>3.13.8: encrypted in transit, all the way</h2>
<p>NIST's discussion of 3.13.8 (${cite("nist-800-171r2", "SP 800-171 Rev. 2")}): ${q("appliesTo")}
${q("paths")}</p>
<p>Email is the case it warns about next: ${q("commodity")} ${q("compensate")}</p>
<p>In our reading that is the whole problem with a plain attachment. Your mail service may encrypt the first leg, but
the message then crosses servers you do not run, and the encryption on each leg is agreed between those servers at the
time, if at all. You cannot show an assessor that every leg was encrypted, let alone with a FIPS-validated module
(<a href="/fips-validated-encryption-cmmc">what FIPS-validated means</a>). The ways that pass keep the CUI out of the
message (a link to a share that is in scope) or encrypt the message end to end with cryptography you can name.</p>
<h2>3.1.3: only where it is allowed to go</h2>
<p>3.1.3 controls where CUI flows. NIST lists, among flow control restrictions, ${q("flowExport")} and
${q("flowBetween")}. For a small shop that means a written list of who may receive CUI (customers, named suppliers
under a flow-down) and a way of sending that stops it going anywhere else. An email typed to the wrong address is a
flow-control failure as much as an encryption one, which is one reason a share link that asks the recipient to sign in
beats an attachment.</p>
<h2>The cloud email or file service itself</h2>
<p>${cite("dfars-7012", "DFARS 252.204-7012(b)(2)(ii)(D)")}: ${q("d7012Csp")}. A mailbox or share where CUI arrives,
sits or is sent from is storing or transmitting it. The plan you are on decides the answer, not the brand; the
<a href="/cmmc-cloud-service-providers">cloud and IT providers page</a> covers the test and what to keep on file.</p>
<h2>Marking the covering email</h2>
<p>${cite("cfr-2002-20", "32 CFR 2002.20(j)")}: ${q("transmittal")} It goes on to give wording such as
${q("transmittalRemoved")}. A covering email or letter is the usual transmittal document. Part 2002 is written for
agencies and ${q("holder")} How it reaches you is set by your contract and the customer's instructions; the email marking
costs nothing, so most shops do it. The drawing itself keeps its own markings (<a href="/fci-vs-cui">FCI vs CUI</a>
covers banners and designation indicators).</p>
<h2>When email is the wrong tool: post and courier</h2>
<p>${cite("cfr-2002-14", "32 CFR 2002.14(d)")} says authorized holders ${q("postUsps")} and ${q("postTracking")}
For the package, ${cite("cfr-2002-20", "2002.20(i)")}: ${q("packageRecipient")} ${q("packageOutside")} On the
800-171 side, 3.8.6 asks for the drive to be encrypted unless otherwise physically protected, and 3.8.5 for
accountability while it travels (the <a href="/cmmc-removable-media-log-template">removable media log</a> keeps that
record).</p>
<p>Part 2002 sends contractors back to the same standard: ${q("nonFederal")} And it asks of everyone:
${q("precautions")}</p>
<h2>Six ways to send CUI, sorted</h2>
<div class="table-wrap"><table>
  <caption>${n.ways} ways a small shop sends CUI to another company, with our reading (not a determination)</caption>
  <thead><tr><th scope="col">Way</th><th scope="col">Our reading</th><th scope="col">Requirements</th><th scope="col">What it still has to show</th></tr></thead>
  <tbody>
${WAYS.map(wayRow).join("\n")}
  </tbody>
</table></div>
<h2>What to write down</h2>
<ul>
  <li><strong>In the SSP, under 3.13.8 and 3.1.3</strong>: how CUI leaves the shop (which share, which service, which
  portal), who may send it, who may receive it, and that plain attachments are not allowed.</li>
  <li><strong>For each service used</strong>: its FedRAMP basis if it holds CUI in the cloud, and the cryptographic
  module and certificate number for 3.13.11.</li>
  <li><strong>A one-page rule for staff</strong>: "CUI goes by share link or the customer's portal, never as an
  attachment; mark the email; if CUI arrives by email, move it and tell the security lead".</li>
  <li><strong>The recipients list</strong>: customers and the suppliers you flow CUI to, which is also what
  <a href="/approved-supplier-list-template">the approved supplier list</a> tracks.</li>
  <li><strong>For anything posted</strong>: the tracking number, the drive's encryption, and who signed for it.</li>
</ul>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${esc(f.a)}</p></details>`).join("\n")}
<section class="sibling">
  <h2>Keep the answers with the SSP</h2>
  <p>${SHORT_NAME} keeps each of these requirements with its implementation statement and evidence, sorts your email,
  file and portal services on the Providers tab by the 32 CFR 170.19 table (flagging a cloud service holding CUI with
  no FedRAMP basis on file), and prints the Level 2 SSP with them. It does not send or store CUI by email for you, and
  it does not decide whether a service meets the rules: the provider's evidence does. See
  <a href="/what-it-does">what it does</a>.</p>
</section>
${sourcesList(["nist-800-171r2", "dfars-7012", "cfr-2002-14", "cfr-2002-20", "cfr-2002-4"])}
${cta}`,
  };
}
