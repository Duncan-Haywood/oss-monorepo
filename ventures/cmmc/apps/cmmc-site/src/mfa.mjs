// "CMMC MFA requirements": the question a small shop asks once it reads 3.5.3 (IA.L2-3.5.3). Does the
// machinist at a shop-floor PC need a second factor? The owner's admin account? The machine builder who
// dials in? The page reads the requirement's own words (local vs network access, privileged vs not), turns
// them into a rule (mfaRule), and walks nine shop situations through it, then shows what 32 CFR 170.24's
// partial credit and 170.21's POA&M limit do to the score (computed by the SPRS calculator's own score()).
//
// Every quotation is in QUOTES and test/mfa.test.mjs finds it word for word in a saved source:
// fixtures/mfa/ (requirement 3.5.3 with its discussion and footnotes, the Appendix B definitions, and 3.7.5,
// from the NIST SP 800-171 Rev. 2 PDF read 3 Dec 2026, hash pinned; fixtures/mfa/README.md) and
// fixtures/fips/ (32 CFR 170.21 and 170.24, pinned by test/fips.test.mjs). Requirement text, objectives
// and points come from the calculator's data (sprs.mjs, official-text.json). The situations table, the
// checklist and every reading are ours, and the page says so. It names no product.

import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import { SHORT_NAME } from "./site.mjs";
import { CONDITIONAL_MIN_SCORE, PARTIAL, poamEligible, REQUIREMENTS, score } from "./sprs.mjs";

export const MFA_PATH = "/cmmc-mfa-requirements";

/** The date fixtures/mfa/ was read. */
export const MFA_READ = "2026-12-03";

/** The requirements the page lists, in the order it lists them. */
export const MFA_IDS = ["3.5.3", "3.5.4", "3.7.5"];

// Same flat path as requirement-pages.mjs requirementPath (that module imports this one).
const requirementPath = (code) => `/${code.toLowerCase().replaceAll(".", "-")}`;

const NIST = "mfa/nist-sp-800-171r2-3.5.3.txt";
const P170_24 = "fips/cfr-32-170.24.txt";
const P170_21 = "fips/cfr-32-170.21.txt";

/** Quotations: `file` is under fixtures/. */
export const QUOTES = {
  factors: {
    file: NIST,
    text: "Multifactor authentication requires the use of two or more different factors to authenticate. The factors are defined as something you know (e.g., password, personal identification number [PIN]); something you have (e.g., cryptographic identification device, token); or something you are (e.g., biometric).",
  },
  physical: {
    file: NIST,
    text: "Multifactor authentication solutions that feature physical authenticators include hardware authenticators providing time-based or challenge-response authenticators and smart cards.",
  },
  appLevel: {
    file: NIST,
    text: "In addition to authenticating users at the system level (i.e., at logon), organizations may also employ authentication mechanisms at the application level, when necessary, to provide increased information security.",
  },
  local: {
    file: NIST,
    text: "Local access is any access to organizational systems by users (or processes acting on behalf of users) where such access is obtained by direct connections without the use of networks.",
  },
  network: {
    file: NIST,
    text: "Network access is access to systems by users (or processes acting on behalf of users) where such access is obtained through network connections (i.e., nonlocal accesses).",
  },
  remote: {
    file: NIST,
    text: "Remote access is a type of network access that involves communication through external networks.",
  },
  networkExamples: {
    file: NIST,
    text: "communicating through a network (e.g., local area network, wide area network, Internet).",
  },
  vpn: {
    file: NIST,
    text: "The use of encrypted virtual private networks for connections between organization-controlled and non-organization controlled endpoints may be treated as internal networks with regard to protecting the confidentiality of information.",
  },
  notPiv: {
    file: NIST,
    text: "The requirement for multifactor authentication should not be interpreted as requiring federal Personal Identity Verification (PIV) card or Department of Defense Common Access Card (CAC)-like solutions.",
  },
  tokens: {
    file: NIST,
    text: "Such solutions may employ hard tokens (e.g., smartcards, key fobs, or dongles) or soft tokens to store user credentials.",
  },
  privilegedAccount: {
    file: NIST,
    text: "privileged account: A system account with authorizations of a privileged user.",
  },
  privilegedUser: {
    file: NIST,
    text: "privileged user: A user that is authorized (and therefore, trusted) to perform security-relevant functions that ordinary users are not authorized to perform.",
  },
  maintenance: {
    file: NIST,
    text: "The authentication techniques employed in the establishment of these nonlocal maintenance and diagnostic sessions reflect the network access requirements in 3.5.3.",
  },
  partial: {
    file: P170_24,
    text: "three (3) points are subtracted from the maximum score if MFA is implemented only for remote and privileged users. Five (5) points are subtracted from the maximum score if MFA is not implemented for any users.",
  },
  firstFor: {
    file: P170_24,
    text: "is typically implemented first for remote and privileged users (since these users are both limited in number and more critical) and then for the general user",
  },
  poam: {
    file: P170_21,
    text: "None of the security requirements included in the POA&M have a point value of greater than 1 as specified in the CMMC Scoring Methodology set forth in § 170.24, except SC.L2-3.13.11 CUI Encryption may be included on a POA&M if encryption is employed but it is not FIPS-validated",
  },
};

/**
 * Requirement 3.5.3 as a rule, read from its text: privileged accounts need MFA for local and network
 * access, non-privileged accounts for network access. Remote access is network access (NIST's discussion).
 */
export function mfaRule({ privileged, access }) {
  if (!["local", "network", "remote"].includes(access)) throw new Error(`access ${access}`);
  return privileged || access !== "local";
}

/**
 * Nine situations in a small shop, with our reading of the access type. `maintenance`: a nonlocal
 * maintenance or diagnostic session over an external network, which 3.7.5 covers as well.
 */
export const SITUATIONS = [
  {
    who: "A machinist signs in to a shop-floor PC at its own keyboard, with an ordinary account",
    privileged: false,
    access: "local",
    reading:
      "Local access to a non-privileged account: 3.5.3 does not ask for a second factor here. If the PC checks the password against a server or cloud directory, decide in writing whether you treat that sign-in as local; we found no source that settles it, so many shops put MFA on every sign-in and avoid the question.",
  },
  {
    who: "The same machinist opens the CUI drawing share on the server from that PC",
    privileged: false,
    access: "network",
    reading:
      "Network access (a local area network counts): the share needs MFA, either at the share itself or by a sign-in to the PC that already used a second factor and carries it to the share. Write down which.",
  },
  {
    who: "The office manager reads mail in the company's cloud email service",
    privileged: false,
    access: "network",
    reading: "Network access to a non-privileged account: a second factor at every sign-in.",
  },
  {
    who: "The owner uses the local administrator account on a PC",
    privileged: true,
    access: "local",
    reading:
      "Privileged account, local access: MFA even at the keyboard. That includes a local admin account kept on every PC for emergencies: list it and give it a second factor too.",
  },
  {
    who: "The owner signs in to the cloud email or file service's admin console",
    privileged: true,
    access: "network",
    reading:
      "Privileged account, network access: MFA. Global admin, domain admin and the firewall's admin login are all privileged.",
  },
  {
    who: "An engineer works from home over the company VPN",
    privileged: false,
    access: "remote",
    reading:
      "Remote access is network access: MFA at the VPN or at the systems behind it. 3.1.12 to 3.1.14 also ask for the session to be monitored, encrypted and routed through managed points.",
  },
  {
    who: "The outside IT provider connects from its office to fix the server",
    privileged: true,
    access: "remote",
    maintenance: true,
    reading:
      "Privileged, remote, and nonlocal maintenance: 3.5.3 and 3.7.5 both ask for MFA, and 3.7.5 for the session to be ended when the work is done. Keep the provider's accounts in your list, not shared with yours.",
  },
  {
    who: "The machine builder's technician dials in to a CNC controller to diagnose a fault",
    privileged: true,
    access: "remote",
    maintenance: true,
    reading:
      "Nonlocal maintenance over an external network: 3.7.5 asks for MFA to set up the session. If the controller cannot take it, the usual answer is to open the connection only on request, through a gateway that does, and close it after. Whether the controller is in scope at all is on the CNC machines page.",
  },
  {
    who: "An operator runs a job at the CNC controller's own panel",
    privileged: false,
    access: "local",
    reading:
      "Local access, not privileged: 3.5.3 asks for no second factor. Identification (3.5.1, 3.5.2) and the controller's place in your scope still apply.",
  },
];

export function mfaCounts() {
  const needed = SITUATIONS.filter((s) => mfaRule(s)).length;
  return {
    quotes: Object.keys(QUOTES).length,
    situations: SITUATIONS.length,
    needed,
    notNeeded: SITUATIONS.length - needed,
    maintenance: SITUATIONS.filter((s) => s.maintenance).length,
  };
}

/** The listed requirements with their text, points and POA&M answer, from the calculator's data. */
export function mfaRequirements() {
  return MFA_IDS.map((id) => {
    const r = REQUIREMENTS.find((x) => x.nistId === id);
    if (!r) throw new Error(`no requirement ${id}`);
    const poam = poamEligible(id, { notMet: new Set([id]), partial: new Set() });
    return { ...r, path: requirementPath(r.code), poamOk: poam.eligible };
  });
}

/** The 3.5.3 assessment objectives (SP 800-171A), from the official-text extract. */
export function mfaObjectives() {
  const req = official.level2.find((x) => x.nistId === "3.5.3");
  if (!req) throw new Error("official-text.json has no 3.5.3");
  return req.objectives;
}

/**
 * What 3.5.3 alone does to a score that is otherwise 110, at each stage of rollout, from score().
 * `conditional`: whether a Conditional Level 2 status is possible with only this gap open.
 */
export function mfaStages() {
  const stage = (label, notMet, partial) => {
    const s = score({ notMet: new Set(notMet), partial: new Set(partial) });
    return { label, score: s.score, lost: 110 - s.score, conditional: s.conditional.meets };
  };
  return [
    stage("No one has MFA yet", ["3.5.3"], []),
    stage("Remote and privileged users have it; general users do not", ["3.5.3"], ["3.5.3"]),
    stage("Every account the requirement names has it", [], []),
  ];
}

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

const ACCESS_LABEL = { local: "Local", network: "Network", remote: "Remote (network)" };

function pointsCell(r) {
  if (Object.hasOwn(PARTIAL, r.nistId))
    return `${r.weight} (3 when only remote and privileged users have it)`;
  return String(r.weight);
}

export function mfaPage({ cite, statusBox, sourcesList, cta }) {
  const n = mfaCounts();
  const reqs = mfaRequirements();
  const objectives = mfaObjectives();
  const stages = mfaStages();
  const faq = [
    {
      q: "Does CMMC require MFA for every user?",
      a: "For every account when it is reached over a network, and for privileged (admin) accounts even at the keyboard. NIST SP 800-171 3.5.3 asks for MFA for local and network access to privileged accounts and for network access to non-privileged accounts. An ordinary account signing in at the machine in front of it is the one case the requirement leaves out.",
    },
    {
      q: "Does a machinist at a shop-floor PC need MFA?",
      a: "Not for signing in at that PC's own keyboard with an ordinary account: that is local access to a non-privileged account. But as soon as that account opens a file share, email or a cloud service holding CUI, that is network access and needs a second factor, at the service or carried from a sign-in that used one. Our reading, not a determination.",
    },
    {
      q: "Does a local network count as network access?",
      a: "Yes. NIST's definition of network access gives local area network, wide area network and Internet as examples. Remote access is the narrower case of network access over an external network such as the Internet.",
    },
    {
      q: "Can I put MFA on a POA&M and finish it later?",
      a: "Not for a Conditional status. 32 CFR 170.21 allows only requirements worth 1 point on a POA&M (plus the 3.13.11 FIPS exception), and 3.5.3 is worth 5 points, or 3 with partial credit. The score still counts, but the status waits until MFA is done.",
    },
    {
      q: "Do we need CAC or PIV cards?",
      a: "No. NIST's footnote to 3.5.3 says the requirement should not be read as requiring PIV or CAC-like solutions, and that hard tokens (smart cards, key fobs, dongles) or soft tokens can hold the credential.",
    },
    {
      q: "Is a password plus a security question MFA?",
      a: "No: both are something you know. MFA needs two different factors from something you know, something you have and something you are, so a password with a code from an authenticator app or a hardware key counts, and two passwords do not.",
    },
    {
      q: "What about the machine builder's remote support?",
      a: "Requirement 3.7.5 asks for MFA to set up nonlocal maintenance sessions over external networks and for the connection to be ended when the work is done. If the controller or the builder's tool cannot do MFA, route the session through a gateway that can and open it only on request.",
    },
  ];
  const reqRow = (r) =>
    `    <tr><th scope="row"><a href="${r.path}">${r.code}</a></th><td>${esc(r.text)}</td><td>${pointsCell(r)}</td><td>${r.poamOk ? "Yes (1 point)" : "No"}</td></tr>`;
  const sitRow = (s) =>
    `    <tr><th scope="row">${esc(s.who)}</th><td>${s.privileged ? "Yes" : "No"}</td><td>${Object.hasOwn(ACCESS_LABEL, s.access) ? ACCESS_LABEL[s.access] : esc(s.access)}</td><td>${mfaRule(s) ? "Yes" : "No"}${s.maintenance ? " (and 3.7.5)" : ""}</td><td>${esc(s.reading)}</td></tr>`;
  const stageRow = (s) =>
    `    <tr><th scope="row">${esc(s.label)}</th><td>${s.lost ? `−${s.lost}` : "0"}</td><td>${s.score}</td><td>${s.lost === 0 ? "Not blocked by MFA" : s.conditional ? "Possible" : "No: 3.5.3 may not go on a POA&amp;M"}</td></tr>`;
  return {
    path: MFA_PATH,
    kind: "faq",
    title: "CMMC MFA requirements (3.5.3): who needs it in a small shop",
    description:
      "CMMC multifactor authentication word for word: local vs network access, privileged accounts, partial credit and the POA&M limit, nine shop situations sorted.",
    changefreq: "monthly",
    priority: 0.8,
    faq,
    body: `<h1>CMMC MFA requirements: who needs a second factor in a small shop</h1>
<p class="lead">Requirement 3.5.3 is worth 5 points, and an unfinished rollout cannot go on a POA&amp;M. Who needs MFA comes down to two questions the requirement asks of every sign-in: is the account
privileged, and is the access local or over a network? Below, NIST's own words for both (quoted from a saved copy of
SP 800-171 Rev. 2, read 3 Dec 2026), what partial credit and the POA&amp;M rule do to your score, and ${n.situations}
situations from a machine shop sorted. The sorting and every reading are ours, not a determination, and name no
product.</p>
${statusBox()}
<h2>The requirements</h2>
<p>3.5.3 does the work; 3.5.4 asks for the network sign-in to resist replay, and 3.7.5 applies the same idea to an
outside technician's maintenance session. Points are those the <a href="/sprs-score-calculator">SPRS calculator</a>
subtracts when a requirement is not met.</p>
<div class="table-wrap"><table>
  <caption>NIST SP 800-171 Rev. 2 requirements on multifactor authentication (official text)</caption>
  <thead><tr><th scope="col">Requirement</th><th scope="col">Text</th><th scope="col">Points</th><th scope="col">On a POA&amp;M</th></tr></thead>
  <tbody>
${reqs.map(reqRow).join("\n")}
  </tbody>
</table></div>
<p>An assessor checks 3.5.3 against ${objectives.length} objectives (${cite("nist-800-171a", "SP 800-171A")}):</p>
<ol>
${objectives.map((o) => `  <li>${esc(o)}</li>`).join("\n")}
</ol>
<p>The first is easy to miss: before MFA, a written list of which accounts are privileged.</p>
<h2>Local, network and remote access, in NIST's words</h2>
<p>From the discussion of 3.5.3 (${cite("nist-800-171r2", "SP 800-171 Rev. 2")}): ${q("local")} ${q("network")}
${q("remote")}</p>
<p>The glossary's definition of network access ends ${q("networkExamples")} So the office network counts, not only
the Internet. The discussion also says ${q("vpn")} That sentence is about confidentiality; in our reading it does not
turn a VPN sign-in into local access for 3.5.3.</p>
<h2>Privileged accounts</h2>
<p>From the glossary: ${q("privilegedAccount")} ${q("privilegedUser")} In a small shop that is every
administrator login: the local admin account on each PC, the domain or cloud tenant's admins, the firewall, the
backup console, and the IT provider's accounts. List them; that list is the first objective above.</p>
<h2>The rule, and ${n.situations} situations sorted</h2>
<p>Read straight from the requirement: a privileged account needs MFA for local and network access; any other
account needs it for network access. Only an ordinary account signing in at the machine in front of it is left out.
Of the ${n.situations} situations below, ${n.needed} need a second factor and ${n.notNeeded} do not under 3.5.3.</p>
<div class="table-wrap"><table>
  <caption>${n.situations} sign-ins in a small machine shop, with our reading (not a determination)</caption>
  <thead><tr><th scope="col">Situation</th><th scope="col">Privileged</th><th scope="col">Access</th><th scope="col">MFA under 3.5.3</th><th scope="col">Our reading</th></tr></thead>
  <tbody>
${SITUATIONS.map(sitRow).join("\n")}
  </tbody>
</table></div>
<p>On maintenance, NIST's discussion of 3.7.5 says ${q("maintenance")} The
<a href="/cmmc-maintenance-log-template">maintenance log template</a> records MFA and the closed session for each
remote job, and <a href="/cmmc-cnc-machines">CNC machines and CMMC</a> covers where a controller sits in scope.</p>
<h2>What counts as a second factor</h2>
<p>${q("factors")} ${q("physical")}</p>
<p>NIST's footnote: ${q("notPiv")} ${q("tokens")} In our reading, a password with a code from an authenticator app,
a hardware security key or a smart card counts; a password with a security question does not (both are something you
know). NIST adds that ${q("appLevel")}</p>
<h2>Partial credit, and why it does not buy a Conditional status</h2>
<p>${cite("cfr-170-24", "32 CFR 170.24")} says MFA ${q("firstFor")}, so ${q("partial")}</p>
<p>But ${cite("cfr-170-21", "32 CFR 170.21(a)(2)(ii)")} allows a POA&amp;M only when ${q("poam")}. 3.5.3 is not the
exception, so an unfinished MFA rollout lowers the score and also keeps a Conditional Level 2 status out of reach,
whatever the rest of the score. With every other requirement met, the calculator's own scoring gives:</p>
<div class="table-wrap"><table>
  <caption>3.5.3 alone, at each stage of rollout (computed with the SPRS calculator's rules; Conditional needs ${CONDITIONAL_MIN_SCORE} or more and only POA&amp;M-eligible gaps)</caption>
  <thead><tr><th scope="col">Stage</th><th scope="col">Points</th><th scope="col">Score</th><th scope="col">Conditional status</th></tr></thead>
  <tbody>
${stages.map(stageRow).join("\n")}
  </tbody>
</table></div>
<p>That is why the order 170.24 describes is also a sensible plan: admins and remote access first (they earn 2 of
the 5 points back), then everyone who reaches email, file shares or cloud services.</p>
<h2>What to write down</h2>
<ul>
  <li><strong>The privileged accounts list</strong>: every admin login on every system, whose it is, and how its
  second factor works.</li>
  <li><strong>In the SSP, under 3.5.3</strong>: which sign-ins ask for a second factor (PCs, VPN, email, file share,
  admin consoles), the factors used, and how you treat a shop-floor sign-in at the keyboard.</li>
  <li><strong>For each system</strong>: a screenshot or export of the MFA setting, and the accounts excluded from it
  with the reason (an excluded admin account is a finding).</li>
  <li><strong>For outside technicians</strong>: how their sessions are set up with MFA and ended (3.7.5).</li>
</ul>
<p>The free <a href="/cmmc-identification-authentication-template">identification and authentication template</a>
(.xlsx) has an Accounts sheet for exactly this: every account, privileged or not, local or network sign-in, MFA on
each, with a check that flags a privileged account or a network sign-in without it.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${esc(f.a)}</p></details>`).join("\n")}
<section class="sibling">
  <h2>Keep the answer with the SSP</h2>
  <p>${SHORT_NAME} keeps 3.5.3, 3.5.4 and 3.7.5 with their implementation statements and evidence, scores the SPRS
  total with 3.5.3's partial credit, and prints the Level 2 SSP with them. It does not turn on MFA for you or decide
  whether a sign-in is local or network: your setup and your assessor do. See <a href="/what-it-does">what it
  does</a>.</p>
</section>
${sourcesList(["nist-800-171r2", "nist-800-171a", "cfr-170-24", "cfr-170-21"])}
${cta}`,
  };
}
