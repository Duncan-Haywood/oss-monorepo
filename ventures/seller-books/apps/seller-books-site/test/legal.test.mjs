// The Terms, Refund Policy and Acceptable Use pages (src/legal.mjs): each renders the app's own
// document from apps/seller-books/docs/legal, so a payment provider's website review and a customer
// read the same text the app makes an account accept, as plain HTML with no JavaScript.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { llmsTxt } from "../build.mjs";
import { layout } from "../src/html.mjs";
import { withLaunch } from "../src/launch.mjs";
import {
  APP_LEGAL_DIR,
  LEGAL_PATHS,
  legalBodyHtml,
  legalBodyMarkdown,
  legalDoc,
} from "../src/legal.mjs";
import { inline, markdownToHtml, safeHref } from "../src/markdown.mjs";
import { allPages } from "../src/pages.mjs";

const strip = (html) =>
  html
    .replace(/<\/?(strong|em|code|a)\b[^>]*>/g, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");

describe("legal pages", () => {
  const pages = allPages();
  const byPath = new Map(pages.map((p) => [p.path, p]));

  test("every published document is a page, indexed, with a title and short description", () => {
    for (const [key, path] of Object.entries(LEGAL_PATHS)) {
      const page = byPath.get(path);
      assert.ok(page, `${path} missing`);
      assert.ok(!page.noindex, `${path} must be indexable`);
      assert.equal(page.title, legalDoc(key).title);
      assert.ok(page.description.length <= 160, `${path} description too long`);
      assert.match(page.body, /<h1>/);
    }
  });

  test("each page carries every sentence of the app's document, word for word", () => {
    for (const [key, path] of Object.entries(LEGAL_PATHS)) {
      const md = readFileSync(join(APP_LEGAL_DIR, `${key}.md`), "utf8");
      const text = strip(byPath.get(path).body);
      const lines = md
        .split("\n")
        .map((l) =>
          l
            .replace(/^(#+|-) /, "")
            .replace(/\*\*/g, "")
            .replace(/`/g, "")
            .trim(),
        )
        .filter((l) => l && !/^Version \d/.test(l));
      for (const line of lines) {
        // Links render as their label only.
        const plain = line.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ");
        assert.ok(text.includes(plain), `${path} is missing: ${plain.slice(0, 80)}`);
      }
      assert.ok(text.includes(legalDoc(key).version), `${path} shows its version date`);
    }
  });

  test("the refund policy states the 30-day refund the pricing page points to", () => {
    assert.match(strip(byPath.get("/refunds").body), /full refund within 30 days/);
    const pricing = byPath.get("/pricing").body;
    assert.match(pricing, /href="\/seller-books\/refunds"/);
    assert.match(pricing, /href="\/seller-books\/terms"/);
  });

  test("every page's footer links Terms and Refunds; llms.txt lists all three", () => {
    const html = layout(byPath.get("/"));
    assert.match(html, /href="\/seller-books\/terms">Terms</);
    assert.match(html, /href="\/seller-books\/refunds">Refunds</);
    const llms = llmsTxt(pages);
    for (const path of Object.values(LEGAL_PATHS)) {
      assert.ok(llms.includes(`marisstella.app/seller-books${path})`), `llms.txt lacks ${path}`);
    }
  });

  test("the pages ship no script and no raw HTML from the documents", () => {
    for (const path of Object.values(LEGAL_PATHS)) {
      assert.doesNotMatch(byPath.get(path).body, /<script|on\w+=/i);
    }
  });

  test("before launch the page still renders, without app links", () => {
    withLaunch({ appUrl: null }, () => {
      const page = allPages().find((p) => p.path === "/terms");
      assert.doesNotMatch(page.body, /seller-books\.marisstella\.app/);
      assert.match(page.body, /privacy notice/);
    });
  });

  test("the llms-full text is the document without its title and version line repeated", () => {
    const doc = legalDoc("refunds");
    const body = legalBodyMarkdown(doc);
    assert.doesNotMatch(body, /^# /m);
    assert.doesNotMatch(body, /\*\*Version/);
    assert.ok(byPath.get("/refunds").text.includes(body));
    assert.ok(legalBodyHtml(doc).startsWith("<h2>"));
  });

  test("an unknown key is refused", () => {
    assert.throws(() => legalDoc("privacy"), /not a published legal document/);
    assert.throws(() => legalDoc("../../etc/passwd"), /not a published legal document/);
  });
});

describe("markdown renderer", () => {
  test("escapes raw HTML and keeps only safe links", () => {
    assert.equal(inline("<script>x</script>"), "&lt;script&gt;x&lt;/script&gt;");
    assert.equal(
      inline("[a](javascript:alert(1))"),
      "[a](javascript:alert(1))".replace(/[<>]/g, ""),
    );
    assert.equal(safeHref("javascript:alert(1)"), null);
    assert.equal(safeHref("//evil.example"), null);
    assert.equal(safeHref("https://example.com/x"), "https://example.com/x");
    assert.equal(safeHref("mailto:a@b.co"), "mailto:a@b.co");
  });

  test("renders headings, lists, bold and email links", () => {
    const html = markdownToHtml("## A\n\n- one **two**\n- three\n\nmail a@b.co");
    assert.equal(
      html,
      '<h2>A</h2>\n<ul><li>one <strong>two</strong></li><li>three</li></ul>\n<p>mail <a href="mailto:a@b.co">a@b.co</a></p>',
    );
  });

  test("refuses constructs it does not render, so a document edit fails the build", () => {
    assert.throws(() => markdownToHtml("1. numbered"), /does not render/);
    assert.throws(() => markdownToHtml("| a | b |"), /does not render/);
  });
});
