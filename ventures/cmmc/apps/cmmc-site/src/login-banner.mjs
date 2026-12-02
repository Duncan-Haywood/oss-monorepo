// "CMMC login banner": requirement 3.1.9 (AC.L2-3.1.9), privacy and security notices, and a free
// builder that writes a system use notification for a small shop's Windows sign-in screen, its SSH
// servers and a printed notice for machines with no sign-in screen.
//
// Every quotation is in QUOTES and test/login-banner.test.mjs finds it word for word in
// fixtures/banner/ (the 3.1.9 discussion from the NIST SP 800-171 Rev. 2 PDF; Microsoft Learn's page on
// the "Interactive logon: Message text" policy; OpenBSD's sshd_config(5) Banner entry; all read
// 1 Dec 2026; and NIST's macOS Security Compliance Project rules for the Mac login window and SSH
// banners, read 2 Dec 2026 at commit cc1cc8c8; hashes pinned, fixtures/banner/README.md). Requirement text, objectives and points
// come from the same data as the SPRS calculator (sprs.mjs, official-text.json). The banner wording
// and the steps around the quoted settings are ours, and the page says so. It is not legal advice and
// never calls a text approved: both NIST and Microsoft say counsel should approve banner content.

import official from "../../cmmc/src/shared/controls/official-text.json" with { type: "json" };
import {
  BANNER_TITLE,
  buildBanner,
  GPO_LOCATION,
  GPO_TEXT_SETTING,
  GPO_TITLE_SETTING,
  MAC_BANNER_DIR,
  MAC_SSH_BANNER_FILE,
  MAC_SSH_CONFIG_FILE,
  MAC_SSH_CONFIG_LINE,
  MAX_FIELD,
  SSH_BANNER_FILE,
  SSH_CONFIG_LINE,
} from "./login-banner-lib.mjs";
import { SHORT_NAME } from "./site.mjs";
import { deduction, REQUIREMENTS } from "./sprs.mjs";

export const BANNER_PATH = "/cmmc-login-banner";

/** cnc-machines.mjs's CNC_PATH, written out: importing it would close a cycle through requirement-pages.mjs (the test checks they match). */
export const CNC_LINK = "/cmmc-cnc-machines";

/** The date the texts in fixtures/banner/ were read (the macOS rules a day later, MAC_READ). */
export const BANNER_READ = "2026-12-01";
export const MAC_READ = "2026-12-02";

/** The requirement this page is about. */
export const BANNER_ID = "3.1.9";

/** The page script, added by build.mjs on the open build. */
export const BANNER_SCRIPT = '<script type="module" src="./login-banner-page.js"></script>';

/** Quotations, each found word for word in its fixture (test/login-banner.test.mjs). */
export const QUOTES = {
  banners: {
    file: "banner/nist-sp-800-171r2-3.1.9.txt",
    text: "System use notifications can be implemented using messages or warning banners displayed before individuals log in to organizational systems.",
  },
  humansOnly: {
    file: "banner/nist-sp-800-171r2-3.1.9.txt",
    text: "System use notifications are used only for access via logon interfaces with human users and are not required when such human interfaces do not exist.",
  },
  secondary: {
    file: "banner/nist-sp-800-171r2-3.1.9.txt",
    text: "Based on a risk assessment, organizations consider whether a secondary system use notification is needed to access applications or other system resources after the initial network logon.",
  },
  posters: {
    file: "banner/nist-sp-800-171r2-3.1.9.txt",
    text: "Where necessary, posters or other printed materials may be used in lieu of an automated system banner.",
  },
  counsel: {
    file: "banner/nist-sp-800-171r2-3.1.9.txt",
    text: "Organizations consult with the Office of General Counsel for legal review and approval of warning banner content.",
  },
  msText: {
    file: "banner/ms-interactive-logon-message-text.txt",
    text: "Interactive logon: Message text for users attempting to log on specifies a text message to be displayed to users when they sign in.",
  },
  msTitle: {
    file: "banner/ms-interactive-logon-message-text.txt",
    text: "Interactive logon: Message title for users attempting to log on specifies a title to appear in the title bar of the window that contains the text message.",
  },
  msDialog: {
    file: "banner/ms-interactive-logon-message-text.txt",
    text: "When these policy settings are configured, users will see a dialog box before they can sign in to the server console.",
  },
  msLocation: {
    file: "banner/ms-interactive-logon-message-text.txt",
    text: GPO_LOCATION,
  },
  msRestart: {
    file: "banner/ms-interactive-logon-message-text.txt",
    text: "None. Changes to this policy become effective without a device restart when they're saved locally or distributed through Group Policy.",
  },
  msDefault: {
    file: "banner/ms-interactive-logon-message-text.txt",
    text: "Client Computer Effective Default Settings Not defined",
  },
  sshBanner: {
    file: "banner/openbsd-sshd-config-banner.txt",
    text: "The contents of the specified file are sent to the remote user before authentication is allowed. If the argument is none then no banner is displayed. By default, no banner is displayed.",
  },
  macPolicyBanner: {
    file: "banner/mscp-os_policy_banner_loginwindow_enforce.yaml.txt",
    text: 'The policy banner will show if a "PolicyBanner.rtf" or "PolicyBanner.rtfd" exists in the "/Library/Security" folder.',
  },
  macHint: {
    file: "banner/mscp-os_policy_banner_loginwindow_enforce.yaml.txt",
    text: "Text to be displayed before a user logs in. Avoid special characters and complex formatting for best results.",
  },
  macSsh: {
    file: "banner/mscp-os_policy_banner_ssh_enforce.yaml.txt",
    text: "SSH _MUST_ be configured to display a policy banner.",
  },
  macSshReset: {
    file: "banner/mscp-os_policy_banner_ssh_enforce.yaml.txt",
    text: "NOTE: /etc/ssh/sshd_config will be automatically modified to its original state following any update or major upgrade to the operating system.",
  },
};

/**
 * Where a small shop's people sign in, and what shows the notice there (our list, not a rule).
 * `how` names the mechanism; `evidence` what to keep on 3.1.9.
 */
export const PLACES = [
  {
    place: "Windows PCs and servers in scope (CAM, office, file server)",
    how: `Group Policy, or each machine's local security policy: "${GPO_TITLE_SETTING}" and "${GPO_TEXT_SETTING}".`,
    evidence:
      "A photo or screenshot of the sign-in screen showing the notice, and the policy report (or a screenshot of the two settings) with the date.",
  },
  {
    place: "Macs in scope (design, office or a laptop that opens CUI drawings)",
    how: `A policy banner file in ${MAC_BANNER_DIR}, which the login window shows; with Remote Login on, the text in ${MAC_SSH_BANNER_FILE} and "${MAC_SSH_CONFIG_LINE}" in ${MAC_SSH_CONFIG_FILE}.`,
    evidence:
      "A photo of the login window showing the notice, and the output of the two check commands with the date.",
  },
  {
    place: "Linux servers and network devices reached over SSH",
    how: `The banner text in ${SSH_BANNER_FILE} and "${SSH_CONFIG_LINE}" in sshd_config. Network gear uses its own login banner setting; check its manual.`,
    evidence:
      "The sshd_config line, and a terminal capture of the banner before the password prompt.",
  },
  {
    place: "Remote access (VPN, remote desktop gateway) and cloud services holding CUI",
    how: "The sign-in page's custom notice or terms of use setting, where the service has one. Where it does not, the Windows notice after the remote session opens, and your risk assessment's note on why that is enough.",
    evidence: "A screenshot of the notice in the sign-in flow, or the risk assessment entry.",
  },
  {
    place: "CNC controllers, CMMs and other machines with no sign-in screen",
    how: "Nothing on screen: NIST says the notice is not required where no human logon exists. Where people still handle CUI at the machine, a printed notice at the station.",
    evidence:
      "A photo of the posted notice, and the asset list showing which machines have no logon.",
  },
];

const BY_ID = new Map(REQUIREMENTS.map((r) => [r.nistId, r]));

/** Points 3.1.9 subtracts when not met, from the calculator's own rules. */
export function bannerPoints() {
  return deduction(BANNER_ID, { notMet: new Set([BANNER_ID]), partial: new Set() });
}

export function bannerCounts() {
  return { quotes: Object.keys(QUOTES).length, places: PLACES.length };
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

function humanDateShort(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
  return `${d} ${months[m - 1]} ${y}`;
}

/** The builder form; the outputs are filled with the default text so the page works without script. */
function renderBuilder() {
  const b = buildBanner();
  return `<form id="banner-form" class="tool" aria-labelledby="banner-h">
  <h2 id="banner-h">Build your banner</h2>
  <p><label>Company name <input id="banner-company" name="company" maxlength="${MAX_FIELD}" autocomplete="organization"></label></p>
  <p><label>Who to ask (optional, a role or shared address) <input id="banner-contact" name="contact" maxlength="${MAX_FIELD}" placeholder="the IT lead, it@example.com"></label></p>
  <p><label><input id="banner-cui" name="cui" type="checkbox" checked> This system may hold CUI</label></p>
  <p><label><input id="banner-expt" name="exportControlled" type="checkbox"> Some of it is export controlled (ITAR or EAR drawings)</label></p>
  <p class="muted">Runs in this browser. Nothing you type is sent or stored.</p>
</form>
<h3>Windows: message title</h3>
<pre id="banner-out-title">${esc(b.title)}</pre>
<h3>Windows: message text</h3>
<pre id="banner-out-windows" class="wrap">${esc(b.windows)}</pre>
<h3>SSH banner file (${SSH_BANNER_FILE}) and printed notice</h3>
<pre id="banner-out-plain">${esc(b.plain)}</pre>
<h3>sshd_config</h3>
<pre id="banner-out-ssh">${esc(b.sshConfig)}</pre>
<h3>macOS: Terminal commands for the login window and Remote Login</h3>
<pre id="banner-out-mac">${esc(b.mac)}</pre>`;
}

export function loginBannerPage({ cite, statusBox, sourcesList, cta }) {
  const r = BY_ID.get(BANNER_ID);
  if (!r) throw new Error(`no requirement ${BANNER_ID}`);
  const objectives = official.level2.find((x) => x.nistId === BANNER_ID)?.objectives ?? [];
  if (objectives.length !== 2) throw new Error(`${BANNER_ID}: expected two objectives`);
  const points = bannerPoints();
  const n = bannerCounts();
  const reqPath = `/${r.code.toLowerCase().replaceAll(".", "-")}`;
  const faq = [
    {
      q: "What does CMMC requirement 3.1.9 (AC.L2-3.1.9) require?",
      a: `"${r.text}" In practice, a system use notification (a login banner) shown before people sign in to the systems that hold CUI. Its two assessment objectives ask that the notices CUI rules require are identified and consistent, and that they are displayed.`,
    },
    {
      q: "How many SPRS points is 3.1.9 worth?",
      a: `${points} point${points === 1 ? "" : "s"}. It has no partial credit, and as a 1-point requirement it may sit on a Level 2 POA&M.`,
    },
    {
      q: "Is there an official CMMC login banner text?",
      a: "No. NIST SP 800-171 does not give wording, and CMMC does not add any. The banner on this page is our starting point. NIST says counsel should review and approve banner content, and Microsoft says legal and HR should approve it.",
    },
    {
      q: "Should a contractor use the DoD Notice and Consent Banner?",
      a: "That banner is written for U.S. Government information systems. A contractor's own systems are not, so its wording does not fit them as written. Use your own text, reviewed by your counsel, unless your contract says otherwise.",
    },
    {
      q: "Do CNC machines need a login banner?",
      a: "Not on screen when they have no sign-in: NIST's discussion says notices are not required where no human logon interface exists. NIST also allows posters or printed materials instead of an automated banner where needed, so a printed notice at a station where people handle CUI drawings is a cheap way to show the objective is met.",
    },
    {
      q: "How do I add a CMMC login banner on a Mac?",
      a: `Put the text in a policy banner file in ${MAC_BANNER_DIR}; the login window shows it before anyone signs in. The builder on this page writes the Terminal commands, after NIST's macOS Security Compliance Project, and a check that prints 1 when the file is there.`,
    },
    {
      q: "Does CMMC Level 1 require a login banner?",
      a: "No. 3.1.9 is a Level 2 requirement for CUI; the 15 Level 1 requirements from FAR 52.204-21 do not include it.",
    },
  ];
  const place = (p) =>
    `    <tr><th scope="row">${esc(p.place)}</th><td>${esc(p.how)}</td><td>${esc(p.evidence)}</td></tr>`;
  return {
    path: BANNER_PATH,
    kind: "faq",
    title: "CMMC login banner (AC.L2-3.1.9): free text and setup",
    description:
      "CMMC 3.1.9 login banner: free builder for the system use notice, where to set it in Windows Group Policy, macOS and SSH, and the evidence to keep.",
    changefreq: "monthly",
    priority: 0.7,
    faq,
    body: `<h1>CMMC login banner: requirement 3.1.9 (AC.L2-3.1.9) and a free banner builder</h1>
<p class="lead">Requirement ${esc(r.code)} asks for a notice before people sign in to the systems that hold CUI. It is
${points} point in the SPRS score and one of the quicker ones to close: write the text once, push it to every Windows machine
with one policy, paste one block into Terminal on each Mac, add one line to each SSH server, and print it for the machines
that have no sign-in. Build the text below. NIST's, Microsoft's and OpenBSD's words are quoted as read on
${humanDateShort(BANNER_READ)} (the macOS rules on ${humanDateShort(MAC_READ)}); the banner wording, the
place-by-place list and the steps around the quoted settings are ours, and so are the macOS commands.</p>
${statusBox()}
<h2>What 3.1.9 asks</h2>
<p>${cite("nist-800-171r2", "NIST SP 800-171 Rev. 2")}: <q>${esc(r.text)}</q> Its two assessment objectives in
${cite("nist-800-171a", "SP 800-171A")}:</p>
<ol>
${objectives.map((o) => `  <li><q>${esc(o)}</q></li>`).join("\n")}
</ol>
<p>The discussion explains what that means: ${q("banners")} ${q("humansOnly")} ${q("secondary")} ${q("posters")}</p>
<p>So the first objective is about the wording (what your CUI and your contracts require it to say), and the second is
seen: an assessor will ask to watch a sign-in. The full requirement, its points and its POA&amp;M rule are on the
<a href="${reqPath}">${esc(r.code)} page</a>.</p>
<h2>Who approves the wording</h2>
<p>Both sources say the text is not for IT alone. NIST: ${q("counsel")} ${cite("ms-logon-message", "Microsoft")} says the same of any warning in the
Windows title or text: your legal and human resources people should sign it off. Treat the builder's output as a draft
for that review. It is not legal advice, and nobody has signed it off until your counsel has.</p>
${renderBuilder()}
<h2>Setting it on Windows</h2>
<p>${cite("ms-logon-message", "Microsoft")} describes two settings that work together: ${q("msTitle")} ${q("msText")}
${q("msDialog")}</p>
<ol>
  <li>Open the Group Policy Object that applies to the machines in scope (on a domain), or the local security policy
  on a stand-alone PC.</li>
  <li>Go to <code>${esc(GPO_LOCATION)}</code> (${q("msLocation")} is Microsoft's location for both settings).</li>
  <li>Set <strong>${esc(GPO_TITLE_SETTING)}</strong> to the title above, and <strong>${esc(GPO_TEXT_SETTING)}</strong>
  to the message text.</li>
  <li>Sign out and back in on one machine to see it. Microsoft on restarts: ${q("msRestart")}</li>
</ol>
<p>Out of the box nothing is shown: Microsoft lists the default as ${q("msDefault")}.</p>
<h2>Setting it for SSH</h2>
<p>${cite("openbsd-sshd-config", "OpenBSD's sshd_config manual")} on the <code>Banner</code> keyword: ${q("sshBanner")}
So save the banner file text above as <code>${SSH_BANNER_FILE}</code>, add <code>${esc(SSH_CONFIG_LINE)}</code> to
<code>sshd_config</code>, and reload the SSH service. Network switches and firewalls have their own login banner
setting; set the same text there.</p>
<h2>Setting it on a Mac</h2>
<p>We read the Mac steps from NIST's ${cite("nist-mscp-banner", "macOS Security Compliance Project")} (written with
Apple; its two banner rules map to ${esc(r.code)}) on ${humanDateShort(MAC_READ)}. Its login window rule:
${q("macPolicyBanner")} On the text: ${q("macHint")} The builder's macOS block above does what that project's own
fix does: it makes <code>${MAC_BANNER_DIR}</code> and has macOS's <code>textutil</code> turn your text into the
<code>TXT.rtf</code> inside it. Paste it into Terminal as an administrator, then lock the screen or sign out to see
the notice. The text sits between quoted <code>&lt;&lt;'…'</code> markers, so the shell copies it as typed.</p>
<p>If an older <code>PolicyBanner.rtf</code> is already there, the check prints 2: remove the one you do not use.
Take the evidence photo at the screen your people actually sign in at.</p>
<p>For Remote Login (SSH), the project says ${q("macSsh")} The block saves the banner as
<code>${MAC_SSH_BANNER_FILE}</code> and puts <code>${esc(MAC_SSH_CONFIG_LINE)}</code> in its own file under
<code>/etc/ssh/sshd_config.d/</code>, as the project's fix does, rather than editing <code>sshd_config</code>, about
which it warns: ${q("macSshReset")} The <code>sshd -G</code> check prints the banner line the server will use; run
it again after a macOS update. Skip the SSH part on Macs with Remote Login off.</p>
<h2>Where it goes in a small shop, and what to keep</h2>
<div class="table-wrap"><table>
  <caption>${n.places} places people sign in, and the evidence for 3.1.9 (our list)</caption>
  <thead><tr><th scope="col">Where</th><th scope="col">What shows the notice</th><th scope="col">Evidence to keep</th></tr></thead>
  <tbody>
${PLACES.map(place).join("\n")}
  </tbody>
</table></div>
<p>The shop-floor side, station by station, is on <a href="${CNC_LINK}">CNC machines and CMMC</a>.</p>
<h2>Common questions</h2>
${faq.map((f) => `<details><summary>${f.q}</summary><p>${f.a}</p></details>`).join("\n")}
<section class="sibling">
  <h2>Keep the screenshots with the requirement</h2>
  <p>In ${SHORT_NAME}, ${esc(r.code)} is one of the 110 requirements with its status, owner and evidence. On the Level 2
  plan, attach the sign-in screenshot, the policy report and the approved text to it, and the SSP and the SPRS score
  follow. "${esc(BANNER_TITLE)}" is only our draft title; the workspace keeps whatever your counsel approved. See
  <a href="/what-it-does">what it does</a>.</p>
</section>
${sourcesList(["nist-800-171r2", "nist-800-171a", "ms-logon-message", "openbsd-sshd-config", "nist-mscp-banner"])}
${cta}`,
  };
}
