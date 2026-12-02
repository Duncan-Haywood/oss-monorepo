// The free login banner builder's pure part, shared by the page (login-banner.mjs renders the
// default text into the static HTML) and the browser (login-banner-page.js, copied as
// login-banner-lib.js). No DOM, no imports: everything here is plain string work, so the same
// code runs at build time and in the reader's browser.
//
// The banner wording is ours, a starting point for 3.1.9's "privacy and security notices". NIST SP
// 800-171 says to have counsel review and approve warning banner content, and Microsoft says legal
// and HR should approve it; the page says both, and this file never claims a text is approved.

/** Options the reader can set, with their defaults. */
export const DEFAULTS = Object.freeze({
  company: "",
  cui: true,
  exportControlled: false,
  contact: "",
});

/** Longest company name or contact kept; anything longer is cut, so a paste cannot flood the output. */
export const MAX_FIELD = 120;

/** The title shown above the text (Windows' "Message title"). */
export const BANNER_TITLE = "Authorized use only";

/** Folds whitespace, drops control characters and cuts to MAX_FIELD. */
export function cleanField(value) {
  return (
    String(value ?? "")
      // biome-ignore lint/suspicious/noControlCharactersInRegex: stripping them is the point
      .replace(/[\u0000-\u001f\u007f]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_FIELD)
      .trim()
  );
}

/** The options with defaults filled and fields cleaned. */
export function normalise(opts = {}) {
  return {
    company: cleanField(opts.company) || "[Company name]",
    cui: opts.cui === undefined ? DEFAULTS.cui : Boolean(opts.cui),
    exportControlled: Boolean(opts.exportControlled),
    contact: cleanField(opts.contact),
  };
}

/**
 * The banner as a list of paragraphs. Each paragraph is one sentence group; the Windows text joins
 * them with spaces (one paragraph reads best in its dialog), the SSH and printed versions with
 * blank lines.
 */
export function bannerParagraphs(opts = {}) {
  const o = normalise(opts);
  const p = [
    `You are accessing an information system of ${o.company}, provided for authorized business use only.`,
  ];
  if (o.cui)
    p.push(
      "This system may contain Controlled Unclassified Information (CUI). CUI must be handled, marked, stored and shared only as company policy and the applicable contract require.",
    );
  if (o.exportControlled)
    p.push(
      "Some information on this system may be export controlled (ITAR or EAR). Do not release it to anyone who is not authorized to receive it.",
    );
  p.push(
    "Use of this system may be monitored, recorded and audited. You have no expectation of privacy in anything you create, store, send or receive on it.",
    "Unauthorized or improper use may result in loss of access, disciplinary action and civil or criminal penalties.",
  );
  if (o.contact) p.push(`Questions: ${o.contact}.`);
  p.push("By continuing, you acknowledge that you have read and agree to these terms.");
  return p;
}

/** The text for Windows' "Message text for users attempting to log on": one paragraph. */
export function windowsText(opts = {}) {
  return bannerParagraphs(opts).join(" ");
}

/** The text for an SSH banner file or a printed notice: blank lines between paragraphs, 72 columns. */
export function plainText(opts = {}) {
  const head = `${BANNER_TITLE.toUpperCase()}`;
  return `${[head, ...bannerParagraphs(opts)].map((s) => wrap(s, 72)).join("\n\n")}\n`;
}

/** Greedy word wrap; a word longer than the width stays whole on its own line. */
export function wrap(text, width) {
  const lines = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (!line) line = word;
    else if (line.length + 1 + word.length <= width) line += ` ${word}`;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.join("\n");
}

/** Where each value goes in Group Policy (the location is Microsoft's; the steps around it are ours). */
export const GPO_LOCATION =
  "Computer Configuration\\Windows Settings\\Security Settings\\Local Policies\\Security Options";
export const GPO_TITLE_SETTING = "Interactive logon: Message title for users attempting to log on";
export const GPO_TEXT_SETTING = "Interactive logon: Message text for users attempting to log on";

/** The SSH server lines: the file the banner lives in and the sshd_config line that sends it. */
export const SSH_BANNER_FILE = "/etc/issue.net";
export const SSH_CONFIG_LINE = `Banner ${SSH_BANNER_FILE}`;

/**
 * macOS. The login window shows a policy banner when PolicyBanner.rtf or .rtfd is in /Library/Security,
 * and Remote Login (SSH) reads its banner from /etc/banner: both from NIST's macOS Security Compliance
 * Project rules, quoted on the page. The script is ours, after that project's own fix.
 */
export const MAC_BANNER_DIR = "/Library/Security/PolicyBanner.rtfd";
export const MAC_SSH_BANNER_FILE = "/etc/banner";
export const MAC_SSH_CONFIG_FILE = "/etc/ssh/sshd_config.d/01-banner.conf";
export const MAC_SSH_CONFIG_LINE = `Banner ${MAC_SSH_BANNER_FILE}`;
/** Heredoc delimiter. Quoted in the script, so nothing in the text is expanded by the shell. */
export const MAC_HEREDOC = "BANNER_TEXT_END";

/**
 * The options with MAC_HEREDOC lower-cased inside the typed fields, so no line of either heredoc body
 * can equal the delimiter, however the SSH text wraps (a heredoc delimiter matches case-sensitively).
 */
export function macSafe(opts = {}) {
  const defuse = (v) => cleanField(v).replaceAll(MAC_HEREDOC, MAC_HEREDOC.toLowerCase());
  return { ...opts, company: defuse(opts.company), contact: defuse(opts.contact) };
}

/**
 * The banner for the Mac login window: title, then paragraphs, blank lines between and no hard wraps
 * (the window wraps them).
 */
export function macText(opts = {}) {
  return [BANNER_TITLE.toUpperCase(), ...bannerParagraphs(macSafe(opts))].join("\n\n");
}

/** Terminal commands that write the login window banner and the SSH banner on one Mac (run as an admin). */
export function macScript(opts = {}) {
  const o = macSafe(opts);
  const text = macText(o);
  return [
    "# Login window banner",
    `sudo /bin/mkdir -p ${MAC_BANNER_DIR}`,
    `sudo /usr/bin/textutil -convert rtf -output ${MAC_BANNER_DIR}/TXT.rtf -stdin <<'${MAC_HEREDOC}'`,
    text,
    MAC_HEREDOC,
    "",
    "# Remote Login (SSH) banner, only if Remote Login is on",
    `sudo /usr/bin/tee ${MAC_SSH_BANNER_FILE} >/dev/null <<'${MAC_HEREDOC}'`,
    plainText(o).trimEnd(),
    MAC_HEREDOC,
    `echo '${MAC_SSH_CONFIG_LINE}' | sudo /usr/bin/tee ${MAC_SSH_CONFIG_FILE} >/dev/null`,
    "",
    "# Check: prints 1 if the login window banner is there, then the SSH banner line",
    "/bin/ls -ld /Library/Security/PolicyBanner.rtf* | /usr/bin/wc -l",
    "sudo /usr/sbin/sshd -G | /usr/bin/grep -i '^banner'",
    "",
  ].join("\n");
}

/** Everything the page shows for one set of options. */
export function buildBanner(opts = {}) {
  return {
    title: BANNER_TITLE,
    windows: windowsText(opts),
    plain: plainText(opts),
    sshConfig: SSH_CONFIG_LINE,
    mac: macScript(opts),
  };
}
