// The Terms, Privacy Policy, Refund Policy and Acceptable Use pages (src/legal.mjs): every block of
// the app's own markdown reaches its static page, the pages are linked from every footer and the
// pricing page, and they are in the sitemap and llms.txt. Paddle's website review reads these on the
// merchant domain, so a missing page or a dropped paragraph is a failed verification.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { build, fileFor } from "../src/build.mjs";
import { launchState } from "../src/launch.mjs";
import { inline, LEGAL_DOCS, legalMarkdown, renderMarkdown, versionOf } from "../src/legal.mjs";
import { buildPages } from "../src/pages.mjs";

const open = {
  ...launchState(),
  open: true,
  appUrl: launchState().appUrl ?? "https://cmmc.marisstella.app",
};
const out = mkdtempSync(join(tmpdir(), "cmmc-legal-"));
build({ outDir: out, launch: open });
const read = (f) => readFileSync(join(out, f), "utf8");
const plain = (html) =>
  html
    .replace(/<\/?(?:strong|code|a)\b[^>]*>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&")
    .replace(/\s+/g, " ");

test("the four documents Paddle reads are served, each with its title and version", () => {
  assert.deepEqual(
    LEGAL_DOCS.map((d) => d.path),
    ["/terms", "/refunds", "/privacy-policy", "/acceptable-use"],
  );
  for (const d of LEGAL_DOCS) {
    const md = legalMarkdown(d.key);
    const html = read(fileFor(d.path));
    const title = md.match(/^# (.+)$/m)[1];
    assert.match(html, new RegExp(`<h1>${title}</h1>`), d.path);
    assert.ok(html.includes(`Version ${versionOf(md)}`), `${d.path} shows its version`);
    assert.match(html, /<link rel="canonical"/, `${d.path} is indexable`);
    // platform/pages/check.mjs refuses a description over a search result's 160 characters.
    assert.ok(
      d.description.length <= 160,
      `${d.path} description is ${d.description.length} chars`,
    );
  }
});

test("every heading, list item, table cell and paragraph of the markdown reaches the page", () => {
  for (const d of LEGAL_DOCS) {
    const text = plain(read(fileFor(d.path)));
    const blocks = legalMarkdown(d.key)
      .split("\n")
      .map((l) => l.replace(/^#{1,3} |^[-*] /, "").trim())
      .filter((l) => l && !/^\|?\s*:?-{3,}/.test(l))
      .flatMap((l) => (l.startsWith("|") ? l.split("|").map((c) => c.trim()) : [l]))
      .filter(Boolean)
      .map((l) =>
        l
          .replaceAll("**", "")
          .replaceAll("`", "")
          .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1"),
      );
    assert.ok(blocks.length > 5, d.key);
    for (const b of blocks) assert.ok(text.includes(b), `${d.path} is missing: ${b.slice(0, 80)}`);
  }
});

test("the refund policy states the 30-day refund, and the terms name the operator and the law", () => {
  const refunds = plain(read("refunds.html"));
  assert.match(refunds, /full refund within 30 days/);
  assert.match(refunds, /Paddle/);
  const terms = plain(read("terms.html"));
  assert.match(terms, /Maris Stella Labs LLC/);
  assert.match(terms, /State of Colorado/);
  assert.match(terms, /not a CUI enclave/);
});

test("linked from every page's footer, the pricing page and the privacy notice", () => {
  for (const p of buildPages(open)) {
    const html = read(fileFor(p.path));
    for (const path of ["/terms", "/refunds", "/acceptable-use"])
      assert.ok(html.includes(`href="/cmmc${path}"`), `${p.path} footer links ${path}`);
  }
  const pricing = read("pricing.html");
  assert.ok(pricing.includes('href="/cmmc/refunds">refund policy</a>'));
  const privacy = read("privacy.html");
  assert.ok(privacy.includes('href="/cmmc/privacy-policy"'));
});

test("in the sitemap and llms.txt", () => {
  const sitemap = read("sitemap.xml");
  const llms = read("llms.txt");
  for (const d of LEGAL_DOCS) {
    assert.ok(sitemap.includes(`<loc>https://marisstella.app/cmmc${d.path}</loc>`), d.path);
    assert.ok(llms.includes(`https://marisstella.app/cmmc${d.path})`), d.path);
  }
});

test("the early-access build has no legal pages (they describe the live workspace)", () => {
  const paths = buildPages({ ...open, open: false, appUrl: null }).map((p) => p.path);
  for (const d of LEGAL_DOCS) assert.ok(!paths.includes(d.path), d.path);
});

test("the renderer: lists, continuation lines, tables, inline marks, and escaping", () => {
  const html = renderMarkdown(
    "# T\n\nPara one\ncontinues.\n\n- **a** item\n  wrapped\n- b\n\n| H1 | H2 |\n| --- | --- |\n| x | y |\n\nmail hello@example.com <b>",
  );
  assert.equal(
    html,
    [
      "<h1>T</h1>",
      "<p>Para one continues.</p>",
      "<ul>\n  <li><strong>a</strong> item wrapped</li>\n  <li>b</li>\n</ul>",
      '<div class="table-wrap"><table>\n  <thead><tr><th scope="col">H1</th><th scope="col">H2</th></tr></thead>\n  <tbody>\n    <tr><td>x</td><td>y</td></tr>\n  </tbody>\n</table></div>',
      '<p>mail <a href="mailto:hello@example.com">hello@example.com</a> &lt;b&gt;</p>',
    ].join("\n"),
  );
  assert.equal(inline("[x](javascript:alert(1))"), "[x](javascript:alert(1))", "only https links");
});
