// The login banner page (AC.L2-3.1.9): every quotation is word for word in a saved source (fixtures/banner/,
// hashes pinned so a silent edit fails), the points come from the calculator, the builder's text is
// what the page and the browser both use, and the 3.1.9 requirement page and home link here.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { build } from "../src/build.mjs";
import { CNC_PATH } from "../src/cnc-machines.mjs";
import {
  BANNER_ID,
  BANNER_PATH,
  bannerCounts,
  bannerPoints,
  CNC_LINK,
  PLACES,
  QUOTES,
} from "../src/login-banner.mjs";
import {
  bannerParagraphs,
  buildBanner,
  cleanField,
  GPO_TEXT_SETTING,
  GPO_TITLE_SETTING,
  MAC_BANNER_DIR,
  MAC_HEREDOC,
  MAC_SSH_BANNER_FILE,
  MAC_SSH_CONFIG_FILE,
  MAC_SSH_CONFIG_LINE,
  MAX_FIELD,
  macSafe,
  macScript,
  macText,
  plainText,
  windowsText,
  wrap,
} from "../src/login-banner-lib.mjs";
import { buildPages } from "../src/pages.mjs";
import { source } from "../src/site.mjs";
import { poamEligible, REQUIREMENTS } from "../src/sprs.mjs";

const fixture = (f) => readFileSync(new URL(`../fixtures/${f}`, import.meta.url), "utf8");
const flat = (s) => s.replace(/\s+/g, " ");

// sha256 of each saved source (read 1 Dec 2026; fixtures/banner/README.md).
const HASHES = {
  "banner/nist-sp-800-171r2-3.1.9.txt":
    "4a5ef47b617e06f281491243218860f9836b8fb84dd66cb1bc8af5ef1ddf82d8",
  "banner/ms-interactive-logon-message-text.txt":
    "cc511529b54d4cda6f8c4e36fd9a3a490934dc834b2ee0dbb72de397f3244d0b",
  "banner/openbsd-sshd-config-banner.txt":
    "670dac5f3b8d2f6fb9e55e3e0344d51cd7e3a1728f2028907dddccb1b5f112be",
  // NIST macOS Security Compliance Project, commit cc1cc8c8, read 2 Dec 2026.
  "banner/mscp-os_policy_banner_loginwindow_enforce.yaml.txt":
    "68126c72519e551a36310d99280672ff2dc6da854e959a2a0ef68f13f10dc008",
  "banner/mscp-os_policy_banner_ssh_enforce.yaml.txt":
    "c458d0ae3945734d9198e3d924bfc56a3d4ef4a7c5839aeb83a1ddcf743e5f3d",
};

test("the saved sources are the ones read", () => {
  for (const [f, h] of Object.entries(HASHES))
    assert.equal(createHash("sha256").update(fixture(f)).digest("hex"), h, f);
});

test("every quotation is word for word in its source, and the setting names are Microsoft's", () => {
  for (const [id, { file, text }] of Object.entries(QUOTES)) {
    assert.ok(Object.hasOwn(HASHES, file), `${id}: ${file} is not pinned`);
    assert.ok(flat(fixture(file)).includes(flat(text)), `${id} not in ${file}`);
  }
  const ms = fixture("banner/ms-interactive-logon-message-text.txt");
  assert.ok(ms.includes(GPO_TITLE_SETTING));
  assert.ok(ms.includes(GPO_TEXT_SETTING));
});

test("the requirement text is the official extract's, and its points and POA&M rule the calculator's", () => {
  const r = REQUIREMENTS.find((x) => x.nistId === BANNER_ID);
  assert.equal(r.code, "AC.L2-3.1.9");
  assert.ok(fixture("banner/nist-sp-800-171r2-3.1.9.txt").includes(r.text));
  assert.equal(bannerPoints(), 1);
  const open = { notMet: new Set([BANNER_ID]), partial: new Set() };
  assert.equal(poamEligible(BANNER_ID, open).eligible, true);
  assert.equal(CNC_LINK, CNC_PATH);
  assert.deepEqual(bannerCounts(), { quotes: 16, places: 5 });
});

test("the banner text follows the options and never carries a control character", () => {
  const base = bannerParagraphs({ company: "Acme Machine, Inc." });
  assert.match(
    base[0],
    /^You are accessing an information system of Acme Machine, Inc\., provided/,
  );
  assert.ok(base.some((p) => p.includes("Controlled Unclassified Information (CUI)")));
  assert.ok(!base.some((p) => /export controlled/.test(p)));
  assert.ok(base.at(-1).startsWith("By continuing"));
  const noCui = bannerParagraphs({ company: "A", cui: false, exportControlled: true });
  assert.ok(!noCui.some((p) => p.includes("CUI")));
  assert.ok(noCui.some((p) => p.includes("ITAR or EAR")));
  assert.ok(bannerParagraphs({ contact: "it@example.com" }).includes("Questions: it@example.com."));
  assert.match(bannerParagraphs({})[0], /\[Company name\]/);
  assert.equal(cleanField("  a\u0000b\n\tc  "), "a b c");
  assert.equal(cleanField("x".repeat(500)).length, MAX_FIELD);
  assert.ok(!windowsText({}).includes("\n"));
  const plain = plainText({ company: "Acme" });
  assert.ok(plain.startsWith("AUTHORIZED USE ONLY\n\n"));
  for (const line of plain.split("\n")) assert.ok(line.length <= 72, line);
  assert.equal(wrap("aaa bbb ccc", 7), "aaa bbb\nccc");
  assert.equal(wrap("abcdefghij k", 4), "abcdefghij\nk");
  assert.deepEqual(Object.keys(buildBanner()), ["title", "windows", "plain", "sshConfig", "mac"]);
});

test("the macOS commands follow NIST's mSCP rules, and nothing typed can end a heredoc early", () => {
  const login = fixture("banner/mscp-os_policy_banner_loginwindow_enforce.yaml.txt");
  const ssh = fixture("banner/mscp-os_policy_banner_ssh_enforce.yaml.txt");
  // Both rules map to this requirement; the paths and the check are the rules' own.
  assert.match(login, /cmmc:\n\s+- AC\.L2-3\.1\.9/);
  assert.match(ssh, /cmmc:\n\s+- AC\.L2-3\.1\.9/);
  assert.ok(login.includes(`/bin/mkdir ${MAC_BANNER_DIR}`));
  assert.ok(login.includes(`-output ${MAC_BANNER_DIR}/TXT.rtf -stdin`));
  assert.ok(login.includes("/bin/ls -ld /Library/Security/PolicyBanner.rtf* | /usr/bin/wc -l"));
  assert.ok(ssh.includes(`banner ${MAC_SSH_BANNER_FILE}`));
  assert.ok(ssh.includes('/usr/sbin/sshd -G | /usr/bin/grep -ic "^banner /etc/banner"'));
  assert.equal(MAC_SSH_CONFIG_LINE, "Banner /etc/banner");
  assert.ok(MAC_SSH_CONFIG_FILE.startsWith("/etc/ssh/sshd_config.d/"));

  const script = macScript({ company: "Acme" });
  assert.ok(script.includes(`<<'${MAC_HEREDOC}'`), "quoted delimiter: no expansion");
  assert.equal(script.split("\n").filter((l) => l === MAC_HEREDOC).length, 2);
  assert.ok(script.includes(macText({ company: "Acme" })));
  assert.ok(macText({ company: "Acme" }).startsWith("AUTHORIZED USE ONLY\n\nYou are accessing"));
  // A field built to land the delimiter alone on a wrapped line cannot close the heredoc.
  const evil = `${"x".repeat(60)} ${MAC_HEREDOC} ${"y".repeat(60)}`;
  for (const o of [{ company: evil }, { contact: evil }, { company: MAC_HEREDOC }]) {
    const lines = macScript(o).split("\n");
    assert.equal(lines.filter((l) => l === MAC_HEREDOC).length, 2, JSON.stringify(o));
    assert.equal(macSafe(o).company.includes(MAC_HEREDOC), false);
  }
  assert.ok(macScript({ company: "A $(id) `id`" }).includes("A $(id) `id`"), "kept as typed");
});

test("the page shows every quotation, says what is ours, and is linked from the 3.1.9 page", () => {
  const pages = buildPages();
  const page = pages.find((p) => p.path === BANNER_PATH);
  assert.ok(page);
  assert.ok(page.title.length <= 70, `title ${page.title.length}`);
  assert.ok(page.description.length <= 160, `description ${page.description.length}`);
  const esc = (x) =>
    x
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  for (const [id, { text }] of Object.entries(QUOTES))
    assert.ok(
      page.body.includes(`data-quote="${id}">${esc(text)}</q>`),
      `${id} missing or altered`,
    );
  for (const id of [
    "nist-800-171r2",
    "ms-logon-message",
    "openbsd-sshd-config",
    "nist-mscp-banner",
  ])
    assert.ok(page.body.includes(source(id).url), id);
  assert.match(
    page.body,
    /banner wording, the\s+place-by-place list and the steps around the quoted settings are ours/,
  );
  assert.match(page.body, /not legal advice/);
  assert.doesNotMatch(page.body, /undefined|NaN/);
  // The default text is in the static page, so it works without script.
  assert.ok(page.body.includes(esc(windowsText())));
  assert.equal((page.body.match(/<tr><th scope="row">/g) ?? []).length, PLACES.length);
  assert.ok(page.faq.length >= 7);
  assert.ok(page.body.includes(esc(macScript())), "the default macOS block is in the static page");
  assert.doesNotMatch(page.body, /could not read Apple/);
  assert.ok(
    pages.find((p) => p.path === "/ac-l2-3-1-9").body.includes(`href="${BANNER_PATH}"`),
    "3.1.9",
  );
  assert.ok(page.body.includes('href="/ac-l2-3-1-9"'));
});

test("the open build ships the builder script, which sends nothing and writes only text", () => {
  const files = build({});
  const html = files["cmmc-login-banner.html"];
  assert.ok(html.includes('src="./login-banner-page.js"'));
  assert.ok(html.includes('id="banner-company"'));
  assert.ok(html.includes('id="banner-out-mac"'));
  assert.ok(files["login-banner-page.js"].includes('"banner-out-mac"'));
  const pageJs = files["login-banner-page.js"];
  for (const m of pageJs.matchAll(/from "\.\/([^"]+)"/g))
    assert.ok(Object.hasOwn(files, m[1]), `${m[1]} not built`);
  const all = pageJs + files["login-banner-lib.js"];
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|localStorage/.test(all));
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML/.test(pageJs), "textContent only");
  assert.ok(!/^import /m.test(files["login-banner-lib.js"]), "the lib has no imports");
  assert.ok(files["sitemap.xml"].includes(BANNER_PATH));
});
