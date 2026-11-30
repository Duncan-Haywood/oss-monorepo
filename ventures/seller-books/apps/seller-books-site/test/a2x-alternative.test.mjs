// The A2X alternative page: every A2X fact links one of A2X's own pages, dated; the page never rates the
// rival; our prices are the pricing page's; and what it says the app does (cost of goods on every plan,
// lots split by expected price, the QuickBooks Online journal CSV), the app does.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, FREE_INCLUDES, NOT_TAX_ADVICE, PLATFORMS, TIERS } from "../src/content.mjs";
import { A2X_CHECKED_ON, A2X_PLANS, A2X_SOURCES, ALTERNATIVES } from "../src/pages.mjs";

const PATH = "/a2x-alternative";
let out;
let pages;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const html = () => read(fileFor(PATH));
const app = (rel) => new URL(`../../seller-books/${rel}`, import.meta.url);

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-a2xalt-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the A2X alternative page", () => {
  test("A2X's plans match the compare page's row and link A2X's own pages, dated", () => {
    const row = ALTERNATIVES.find((a) => a.name === "A2X");
    assert.equal(row.source.url, A2X_SOURCES.ebay.url);
    for (const p of A2X_PLANS) {
      assert.ok(row.price.includes(`$${p.monthly}`), p.name);
      assert.ok(html().includes(`${p.name} $${p.monthly} a month`), p.name);
    }
    for (const s of Object.values(A2X_SOURCES)) {
      assert.ok(s.url.startsWith("https://www.a2xaccounting.com/"), s.url);
      assert.ok(html().includes(`href="${s.url}"`), s.label);
    }
    assert.match(A2X_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(html().includes(`search excerpts of the linked pages on ${A2X_CHECKED_ON}`));
    assert.ok(html().includes("does not endorse"));
    assert.ok(html().includes("higher tiers exist"));
  });

  test("our prices are the pricing page's tiers, the free plan, and the not-on-sale note", () => {
    for (const t of TIERS) assert.ok(html().includes(`${t.name} $${t.monthly} a month`), t.name);
    assert.ok(html().includes("Free for 1 platform and up to 25 orders a month"));
    assert.ok(html().includes(`href="${BASE_PATH}/pricing"`));
  });

  test("rates no rival and claims nothing it cannot source", () => {
    const h = html().toLowerCase();
    for (const banned of ["stars", "rating", "worse than", "better than", "cheapest", "number one"])
      assert.ok(!h.includes(banned), banned);
    assert.ok(html().includes("Not covered by the sources we could read"));
    assert.ok(html().includes("the sources we could read are silent: check its own pages"));
    // It names where the rival fits, and says ours is a file to import, not a live connection.
    assert.ok(html().includes("A2X may fit you if"));
    assert.ok(html().includes("A file you import, not a live connection."));
  });

  test("every platform we read is named", () => {
    for (const p of PLATFORMS) assert.ok(html().includes(p.name), p.name);
  });

  test("what it says the app does, the app does", () => {
    // Cost of goods on the free plan.
    assert.ok(FREE_INCLUDES.some((s) => /cost of goods/i.test(s)));
    assert.match(readFileSync(app("src/worker/services/books/lots.ts"), "utf8"), /expected/i);
    assert.ok(existsSync(app("src/worker/services/books/vehicle.ts")));
    assert.ok(existsSync(app("src/worker/services/books/worksheet-pdf.ts")));
    // The journal entries: one summary per platform per month, CSV for QuickBooks Online's import,
    // with a clearing account and cost of goods only on request.
    const journal = readFileSync(app("src/worker/services/books/journal.ts"), "utf8");
    assert.match(journal, /one summary journal per platform per month/);
    assert.match(journal, /QuickBooks Online's journal-entry import/);
    assert.match(journal, /clearing/);
    assert.match(journal, /only when the seller asks for it/);
  });

  test("FAQ markup, disclaimer, call to action, linked from /compare, Seller Ledger, llms.txt and the sitemap", () => {
    assert.ok(html().includes('"@type":"FAQPage"'));
    assert.ok(html().includes('"@type":"BreadcrumbList"'));
    assert.ok(read("llms-full.txt").includes(NOT_TAX_ADVICE));
    assert.ok(read(fileFor("/compare")).includes(`href="${BASE_PATH}${PATH}"`));
    assert.ok(read(fileFor("/seller-ledger-alternative")).includes(`href="${BASE_PATH}${PATH}"`));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}${PATH})`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}${PATH}<`));
    assert.ok(pages.some((p) => p.path === PATH && p.text.includes("Sources (search excerpts")));
  });

  test("the text version (llms-full.txt) carries no HTML entities", () => {
    const text = pages.find((p) => p.path === PATH).text;
    assert.ok(text.includes("per A2X's eBay pricing page"));
    assert.doesNotMatch(text, /&(#39|quot|amp|lt|gt);/);
  });
});
