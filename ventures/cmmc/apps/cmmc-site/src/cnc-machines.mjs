// "CNC machines and CMMC": the shop floor of a small defense machine shop walked station by station
// (CAM workstation, file share, DNC, program media, the CNC controller, the shop-floor network,
// machine builder remote support, the technician's USB stick, the CMM, paper at the machine and
// machine monitoring), each with the 32 CFR 170.19 table 3 category it usually falls in and the
// NIST SP 800-171 requirements that bite there.
//
// Every quotation is in QUOTES, and test/cnc-machines.test.mjs finds it word for word in the saved
// regulation texts (32 CFR 170.19 and 170.4 in fixtures/cfr170/, eCFR versioner API, 2026-11-01
// point in time, read 30 Nov 2026; hashes pinned). Requirement text, points and POA&M verdicts come
// from requirementEntries() (official-text.json via sprs.mjs and poam-rules.mjs), so nothing here is
// retyped. Which category a station falls in is our reading, and the page says so on every row: the
// category is the shop's decision. The SSP paragraph is an example for an invented shop.

import { ASSET_PATH } from "./asset-inventory.mjs";
import { BOUNDARY_PATH } from "./boundary-register.mjs";
import { CM_PATH } from "./config-management.mjs";
import { MAINTENANCE_PATH } from "./maintenance-log.mjs";
import { MEDIA_LOG_PATH } from "./media-protection.mjs";
import { PATCH_LOG_PATH } from "./patch-antivirus-log.mjs";
import { requirementEntries } from "./requirement-pages.mjs";
import { GUIDES, SHORT_NAME } from "./site.mjs";
import { SSP_PATH } from "./ssp-template.mjs";

export const CNC_PATH = "/cmmc-cnc-machines";
export const CNC_READ = "2026-11-30";

const S19 = "cfr170/cfr-32-170.19.txt";
const S4 = "cfr170/cfr-32-170.4.txt";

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
  specDesc: {
    file: S19,
    text: "Assets that can process, store, or transmit CUI but are unable to be fully secured, including: Internet of Things (IoT) devices, Industrial Internet of Things (IIoT) devices, Operational Technology (OT), Government Furnished Equipment (GFE), Restricted Information Systems, and Test Equipment",
  },
  specInventory: { file: S19, text: "Document in the asset inventory" },
  specSsp: { file: S19, text: "Document asset treatment in the SSP." },
  specManaged: {
    file: S19,
    text: "Show these assets are managed using the contractor's risk-based security policies, procedures, and practices.",
  },
  specDiagram: {
    file: S19,
    text: "Document in the network diagram of the CMMC Assessment Scope.",
  },
  specReview: { file: S19, text: "Review the SSP." },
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
  l1Spec: {
    file: S19,
    text: "Specialized Assets are not part of the Level 1 CMMC Assessment Scope and are not assessed against CMMC security requirements.",
  },
  otDef: {
    file: S4,
    text: "Operational Technology (OT) means programmable systems or devices that interact with the physical environment (or manage devices that interact with the physical environment).",
  },
  otExamples: {
    file: S4,
    text: "Examples include industrial control systems, building management systems, fire control systems, and physical access control mechanisms",
  },
  testDef: {
    file: S4,
    text: "Test Equipment means hardware and/or associated IT components used in the testing of products, system components, and contract deliverables.",
  },
  enduring: {
    file: S4,
    text: "Enduring Exception means a special circumstance or system where remediation and full compliance with CMMC security requirements is not feasible.",
  },
  enduringExamples: {
    file: S4,
    text: "Examples include systems required to replicate the configuration of 'fielded' systems, medical devices, test equipment, OT, and IoT. No operational plan of action is required but the circumstance must be documented within a system security plan.",
  },
  enduringSpec: { file: S4, text: "Specialized Assets and GFE may be enduring exceptions." },
};

/** The five table 3 categories, with the quotation that describes each and how it is assessed. */
export const CATEGORY = {
  cui: { label: "CUI Asset", desc: "cuiDesc", assess: "cuiAssess" },
  spa: { label: "Security Protection Asset", desc: "spaDesc", assess: "spaAssess" },
  crma: {
    label: "Contractor Risk Managed Asset",
    desc: "crmaDesc",
    assess: null,
    note: "The SSP is reviewed; if it raises questions, the assessor can make a limited check (table 3, our summary).",
  },
  specialized: { label: "Specialized Asset", desc: "specDesc", assess: "specAssess" },
  oos: { label: "Out-of-Scope Asset", desc: "oosDesc", assess: null, note: "Not assessed." },
};

/**
 * The shop floor, in the order a CUI drawing travels through it. `usually` is the category we read
 * for the common case and `unless` when it changes (both ours); `reqs` are the requirements that do
 * the work at that station (NIST ids, looked up in requirementEntries()); `do` is our suggestion;
 * `link` an optional free template on this site.
 */
export const STATIONS = [
  {
    id: "cam",
    name: "CAM workstation",
    what: "Opens the customer's model and drawing, programs the part and posts the G-code.",
    usually: "cui",
    unless: null,
    reqs: ["3.5.3", "3.14.2", "3.4.8", "3.8.7"],
    do: "Treat it like any office PC that holds CUI: its own named login with MFA, antivirus, only the software you approved, and USB ports limited to the drives you issue.",
    link: { path: PATCH_LOG_PATH, text: "patch and antivirus log" },
  },
  {
    id: "share",
    name: "File share or PDM vault",
    what: "Holds models, drawings, setup sheets and the program library.",
    usually: "cui",
    unless: null,
    reqs: ["3.1.1", "3.1.2", "3.3.1", "3.13.16", "3.8.9"],
    do: "Give CUI jobs their own folder with access by name, keep the logs, encrypt it at rest and keep the backups as protected as the share itself.",
    link: null,
  },
  {
    id: "dnc",
    name: "DNC server or DNC PC",
    what: "Sends programs to the machines and often receives edited programs back.",
    usually: "cui",
    unless:
      "If it is a vendor-locked box you cannot patch or harden, it reads as Operational Technology, a Specialized Asset, and the SSP says how you manage it instead.",
    reqs: ["3.14.1", "3.4.2", "3.4.7", "3.13.1"],
    do: "A DNC PC that runs ordinary Windows can usually be fully secured, so plan on securing it: patches, a hardened baseline, nothing on it but the DNC software, and a firewall rule that lets it talk to the machines and the file share only.",
    link: { path: CM_PATH, text: "configuration management template" },
  },
  {
    id: "media",
    name: "USB sticks, memory cards and floppy emulators",
    what: "Carry programs to machines with no network, and come back with edited ones.",
    usually: "cui",
    unless: null,
    reqs: ["3.8.1", "3.8.7", "3.8.8", "3.8.3", "3.8.4"],
    do: "Number and issue the sticks (no loose ones in a drawer), keep them in a controlled place between jobs, mark the ones that carry CUI, and wipe or destroy them when they are retired.",
    link: { path: MEDIA_LOG_PATH, text: "removable media log" },
  },
  {
    id: "cnc",
    name: "CNC machine controller",
    what: "Stores and runs the program. Many run an embedded or old operating system the machine builder controls.",
    usually: "specialized",
    unless:
      "If the controller never holds a CUI program (every CUI job runs from a drip feed that keeps nothing), you could argue it cannot store CUI; most controllers keep programs in memory, so plan on Specialized.",
    reqs: [],
    do: "List each controller in the inventory, the SSP and the network diagram, and write down how you manage it: which network segment, how programs reach it, when programs are deleted, who may touch the control, and how the builder gets in for service.",
    link: { path: ASSET_PATH, text: "asset inventory template" },
  },
  {
    id: "network",
    name: "Shop-floor network",
    what: "The switch, VLAN and firewall rules between the machines, the DNC and the office.",
    usually: "spa",
    unless: null,
    reqs: ["3.13.1", "3.13.6", "3.1.20"],
    do: "Put the controllers on their own segment that cannot reach the internet, allow only the DNC and the file share in, and deny everything else by default. The firewall or switch doing that provides a security function, so it is assessed for that function.",
    link: { path: BOUNDARY_PATH, text: "external systems and boundary template" },
  },
  {
    id: "remote",
    name: "Machine builder remote support",
    what: "A modem, VPN or remote desktop the builder or dealer uses to diagnose a machine.",
    usually: "spa",
    unless:
      "The controller stays a Specialized Asset; the connection crosses your boundary and remote access tools, which are assessed.",
    reqs: ["3.7.5", "3.1.12", "3.7.6"],
    do: "Keep it off by default, turn it on for one session with MFA, watch it, and turn it off when the session ends. Log each session.",
    link: { path: MAINTENANCE_PATH, text: "maintenance log template" },
  },
  {
    id: "tech-usb",
    name: "The service technician's laptop and USB stick",
    what: "Diagnostic software and firmware updates brought in for a repair.",
    usually: null,
    unless: null,
    reqs: ["3.7.4", "3.7.6"],
    do: "Scan the technician's media before it touches a machine that holds CUI, and keep someone with them while they work.",
    link: { path: MAINTENANCE_PATH, text: "maintenance log template" },
  },
  {
    id: "cmm",
    name: "CMM and its computer",
    what: "Measures the part against the customer's model; the inspection program and reports can carry CUI.",
    usually: "specialized",
    unless:
      "Test Equipment that cannot be fully secured is Specialized. If the CMM's computer is an ordinary PC you can patch and log into by name, it is simpler to secure it as a CUI Asset.",
    reqs: [],
    do: "Decide which it is and write it down. If Specialized, say in the SSP how the model files get there and are removed, and keep the PC off the internet.",
    link: { path: ASSET_PATH, text: "asset inventory template" },
  },
  {
    id: "paper",
    name: "Printed drawings, travelers and setup sheets",
    what: "The paper copy at the machine is media containing CUI too.",
    usually: "cui",
    unless: null,
    reqs: ["3.8.1", "3.8.4", "3.10.1", "3.8.3"],
    do: "Keep CUI prints marked, inside the controlled area, put away at the end of the shift, and shredded when the job is done.",
    link: null,
  },
  {
    id: "monitoring",
    name: "Machine monitoring sensors",
    what: "Spindle load, cycle counts and alarms sent to a dashboard.",
    usually: "oos",
    unless:
      "If the system can pull program names or files from the controller, or sits on the controllers' segment, read it as an Industrial IoT Specialized Asset.",
    reqs: [],
    do: "Write down why it cannot carry CUI (what data it reads) and how it is separated from the CUI assets. An out-of-scope asset needs that justification ready.",
    link: null,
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

/** The requirements STATIONS name, each with its page, text and points, in first-mention order. */
export function stationRequirements() {
  const byId = new Map(requirementEntries().map((r) => [r.nistId, r]));
  const out = new Map();
  for (const s of STATIONS)
    for (const id of s.reqs) {
      const r = byId.get(id);
      if (!r) throw new Error(`${s.id}: no requirement ${id}`);
      out.set(id, r);
    }
  return [...out.values()];
}

/** Counts the test pins. */
export function cncCounts() {
  const reqs = stationRequirements();
  return {
    stations: STATIONS.length,
    requirements: reqs.length,
    points: reqs.reduce((s, r) => s + r.weight, 0),
    specialized: STATIONS.filter((s) => s.usually === "specialized").length,
  };
}

function reqList(s, byId) {
  if (!s.reqs.length)
    return `<p class="muted">No requirement checked on the asset itself; it is documented and managed (table 3, above).</p>`;
  return `<ul class="reqs">${s.reqs
    .map((id) => {
      const r = byId.get(id);
      return `<li><a href="${r.path}">${r.code}</a> (${r.weight} point${r.weight === 1 ? "" : "s"}): ${esc(r.text)}</li>`;
    })
    .join("")}</ul>`;
}

function stationsHtml() {
  const byId = new Map(stationRequirements().map((r) => [r.nistId, r]));
  return STATIONS.map(
    (s, i) => `<section class="station" id="${s.id}">
  <h3>${i + 1}. ${esc(s.name)}</h3>
  <p>${esc(s.what)}</p>
  <p>${s.usually && Object.hasOwn(CATEGORY, s.usually) ? `<strong>Usually a ${CATEGORY[s.usually].label}</strong> (our reading).` : "<strong>Not an asset in your inventory</strong> (our reading): what is assessed is your maintenance process around it."}${s.unless ? ` ${esc(s.unless)}` : ""}</p>
  ${reqList(s, byId)}
  <p><strong>What we would do:</strong> ${esc(s.do)}${s.link ? ` Free: the <a href="${s.link.path}">${esc(s.link.text)}</a>.` : ""}</p>
</section>`,
  ).join("\n");
}

function categoryTable(cite) {
  const rows = Object.entries(CATEGORY)
    .map(([key, c]) => {
      const here = STATIONS.filter((s) => s.usually === key)
        .map((s) => `<a href="#${s.id}">${esc(s.name)}</a>`)
        .join(", ");
      const assess = c.assess ? q(c.assess) : `<span class="muted">${esc(c.note)}</span>`;
      return `<tr><th scope="row">${c.label}</th><td>${q(c.desc)}</td><td>${assess}</td><td>${here || '<span class="muted">None usually; it fits an office PC kept off CUI by policy.</span>'}</td></tr>`;
    })
    .join("\n    ");
  return `<div class="table-wrap"><table class="compare">
  <caption>The five Level 2 asset categories (${cite("cfr-170-19", "table 3 to 32 CFR 170.19(c)(1)")}, quoted) and the
  stations below that usually fall in each (our reading)</caption>
  <thead><tr><th scope="col">Category</th><th scope="col">The rule's description</th><th scope="col">How it is assessed</th><th scope="col">On the shop floor</th></tr></thead>
  <tbody>
    ${rows}
  </tbody>
</table></div>`;
}

/** An example SSP entry for a controller, for an invented shop. */
export const SSP_EXAMPLE = [
  "Asset: VMC-3 machine controller (Operational Technology). Category: Specialized Asset.",
  "Why: the controller stores part programs posted from CUI drawings and runs a builder-supplied operating system we cannot patch, configure or log into by name.",
  "Network: on the machine VLAN (diagram, sheet 2). The firewall allows only the DNC PC to reach it, on the DNC port; it has no internet route.",
  "Programs: arrive from the DNC PC or on numbered USB sticks from the media log; operators delete CUI programs from the control when the job closes, and the lead checks the directory weekly.",
  "Physical: inside the controlled shop area; visitors escorted.",
  "Service: builder remote support is unplugged except during a scheduled session the maintenance lead enables with MFA and supervises; technician media is scanned first. Each session is in the maintenance log.",
];

export function cncPage({ cite, statusBox, sourcesList, cta }) {
  const counts = cncCounts();
  const faq = [
    {
      q: "Do CNC machines have to meet CMMC?",
      a: `Not requirement by requirement, in most shops. A controller that stores programs made from a CUI drawing can store CUI, and one running a builder's locked-down system cannot be fully secured, which is what table 3 to 32 CFR 170.19(c)(1) calls a Specialized Asset (Operational Technology). Specialized Assets go in the asset inventory, the SSP and the network diagram, with how your risk-based practices manage them, and the rule says not to assess them against the other security requirements. The PCs, network and media around the machine are assessed in full.`,
    },
    {
      q: "Are CNC controllers in scope for CMMC Level 1?",
      a: "No. 32 CFR 170.19(b)(2)(ii) says Specialized Assets are not part of the Level 1 CMMC Assessment Scope and are not assessed against CMMC security requirements. The CAM workstation, email and file share that handle FCI still are.",
    },
    {
      q: "Is a DNC system a Specialized Asset?",
      a: "It depends on whether it can be fully secured. A DNC that runs on an ordinary Windows PC can be patched, hardened and logged into by name, so in our reading it is a CUI Asset assessed against all 110 requirements. A sealed vendor box you cannot secure reads as Operational Technology, a Specialized Asset. The category is your decision; write the reason down.",
    },
    {
      q: "Does a controller running Windows XP or Windows 7 fail CMMC?",
      a: "Not by itself. If it cannot be patched or fully secured, it reads as a Specialized Asset, which is managed and documented rather than assessed against 3.14.1. 32 CFR 170.4 also says Specialized Assets may be enduring exceptions, documented in the SSP with no plan of action. What would fail is that same PC reaching the internet or the office network unprotected: the boundary around it is assessed.",
    },
    {
      q: "Do USB sticks for programs count?",
      a: `Yes. A stick carrying a program made from a CUI drawing is system media containing CUI: it falls under 3.8.1 (protect and store), 3.8.7 (control removable media), 3.8.8 (no portable storage without an identifiable owner) and 3.8.3 (sanitize or destroy before reuse or disposal). Numbering and issuing them is the simplest way to show an owner for each.`,
    },
    {
      q: "Is a CMM test equipment for CMMC?",
      a: "32 CFR 170.4 defines Test Equipment as hardware and associated IT components used in the testing of products, system components and contract deliverables, which describes a CMM. It is a Specialized Asset only if it can process CUI and cannot be fully secured; a CMM computer you can patch and log into by name is simpler to secure as a CUI Asset. That is our reading.",
    },
  ];
  return {
    path: CNC_PATH,
    kind: "faq",
    title: `CNC machines and CMMC: the shop floor, station by station · ${SHORT_NAME}`,
    description:
      "Do CNC controllers, DNC, CAM PCs, USB sticks and CMMs need CMMC? Each station's 32 CFR 170.19 asset category and the NIST 800-171 requirements that apply.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>CNC machines and CMMC: the shop floor, station by station</h1>
<p class="lead">A CUI drawing does not stop at the office. It becomes a CAM model, a program on a share, a file on a
DNC PC or a USB stick, a program in a controller, a CMM routine and a print taped to the machine. This page walks
those ${counts.stations} stations in order and says, for each, which asset category of 32 CFR 170.19 it usually falls
in and which NIST SP 800-171 requirements do the work there (${counts.requirements} requirements in all). The rule's
words are quoted from the eCFR as read on ${humanDateShort(CNC_READ)}; which category a station falls in is our reading,
and the category is your decision.</p>
${statusBox()}
<h2>The short answer</h2>
<p>The controller is usually not the problem. Table 3 to ${cite("cfr-170-19", "32 CFR 170.19(c)(1)")} describes
Specialized Assets as ${q("specDesc")}. For those the shop must ${q("specInventory")}, ${q("specSsp")}
${q("specManaged")} ${q("specDiagram")} The assessor will ${q("specReview")} ${q("specAssess")}</p>
<p>A CNC controller fits the rule's definition of operational technology (${cite("cfr-170-4", "32 CFR 170.4")}):
${q("otDef")} ${q("otExamples")}, so a controller that holds CUI programs and cannot be fully secured is, in our
reading, a Specialized Asset. Everything that feeds it (the CAM PC, the share, the DNC, the sticks, the network and the
paper) is assessed in full, and that is where most shop-floor findings come from.</p>
<p>At Level 1 the controllers drop out entirely: ${q("l1Spec")}</p>
<h2>The five categories, and where the shop floor lands</h2>
<p>The scope is the set the rule defines: ${q("scope")} An asset leaves it only as an Out-of-Scope Asset, which table 3
also describes as ${q("oosSeparated")}; for each one the shop must ${q("oosJustify")}.</p>
${categoryTable(cite)}
<h2>Station by station</h2>
<p>Points are what each requirement takes off the 110-point SPRS score if not met (the DoD Assessment Methodology,
the same as the <a href="/sprs-score-calculator">SPRS score calculator</a>). The ${counts.requirements} requirements listed
below add up to ${counts.points} points.</p>
${stationsHtml()}
<h2>An example SSP entry for a controller</h2>
<p>For an invented shop, to show the level of detail table 3's "show these assets are managed" asks for. Write your
own from what your shop really does.</p>
<blockquote class="example">${SSP_EXAMPLE.map((l) => `<p>${esc(l)}</p>`).join("")}</blockquote>
<p>The free <a href="${SSP_PATH}">SSP template</a> has the boundary and asset sections this goes in, and the
<a href="${GUIDES.url}cmmc-scoping-worksheet.html">scoping worksheet</a> sorts your own assets into the five categories. Whether to put the office in scope or keep CUI in a separate enclave: <a href="/cmmc-enclave">CMMC enclave or whole company</a>.</p>
<h2>Old controllers and enduring exceptions</h2>
<p>${cite("cfr-170-4", "32 CFR 170.4")} defines ${q("enduring")} ${q("enduringExamples")} ${q("enduringSpec")}
It also defines ${q("testDef")} In our reading this is what lets a twenty-year-old control run CUI jobs: it is not
patched to pass 3.14.1, it is documented, fenced off and managed, and the SSP says how.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<section class="sibling">
  <h2>Keeping it in ${SHORT_NAME}</h2>
  <p>The workspace keeps the asset inventory by the five table 3 categories (with the kind of each Specialized Asset and
  how it is managed), the 110 requirements with their status and evidence, and writes the SSP and POA&amp;M from them.
  It does not assess or certify you and does not decide your scope. See <a href="/what-it-does">what it does</a>.</p>
</section>
${sourcesList(["cfr-170-19", "cfr-170-4", "nist-800-171r2", "dod-methodology"])}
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
