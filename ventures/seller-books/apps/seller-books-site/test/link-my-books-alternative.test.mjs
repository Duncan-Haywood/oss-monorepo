// The Link My Books alternative page: every Link My Books fact links one of its own pages or the Capterra
// listing the /compare row cites, dated; the page never rates the rival and quotes no per-tier order cap (the
// excerpts disagree); our prices are the pricing page's; and what it says the app does, the app does.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, FREE_INCLUDES, NOT_TAX_ADVICE, PLATFORMS, TIERS } from "../src/content.mjs";
import {
  ALTERNATIVES,
  LMB_CHANNELS,
  LMB_CHECKED_ON,
  LMB_PRICE,
  LMB_SOURCES,
} from "../src/pages.mjs";

const PATH = "/link-my-books-alternative";
let out;
let pages;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const html = () => read(fileFor(PATH));
const stripped = () => html().replace(/<[^>]+>/g, " ");
const app = (rel) => new URL(`../../seller-books/${rel}`, import.meta.url);

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-lmbalt-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the Link My Books alternative page", () => {
  test("its price matches the compare page's row and every source is linked, dated", () => {
    const row = ALTERNATIVES.find((a) => a.name === "Link My Books");
    assert.equal(row.source.url, LMB_SOURCES.capterra.url);
    assert.ok(row.price.includes(`$${LMB_PRICE.from} to $${LMB_PRICE.to}`));
    assert.ok(html().includes(`About $${LMB_PRICE.from} to $${LMB_PRICE.to} a month`));
    for (const s of Object.values(LMB_SOURCES)) {
      assert.match(
        s.url,
        /^https:\/\/(linkmybooks\.com|help\.linkmybooks\.com|www\.capterra\.com)\//,
        s.url,
      );
      assert.ok(html().includes(`href="${s.url}"`), s.label);
    }
    for (const c of LMB_CHANNELS)
      assert.ok(html().includes(`${c.plan} ${c.channels} channel`), c.plan);
    assert.match(LMB_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(html().includes(`search excerpts of the linked pages on ${LMB_CHECKED_ON}`));
    assert.ok(html().includes("does not endorse"));
    assert.ok(html().includes("disagree on how many orders each tier covers"));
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
    // No order cap per Link My Books tier: the sources disagree.
    assert.doesNotMatch(stripped(), /Link My Books[^.]*\bup to [\d,]+ orders/);
    assert.ok(html().includes("Not covered by the sources we could read"));
    assert.ok(html().includes("the sources we could read are silent: check its own pages"));
    assert.ok(html().includes("Which plans include it: check its own pages."));
    assert.ok(html().includes("Link My Books may fit you if"));
    assert.ok(html().includes("A file you import, not a live connection."));
  });

  test("every platform we read is named", () => {
    for (const p of PLATFORMS) assert.ok(html().includes(p.name), p.name);
  });

  test("what it says the app does, the app does", () => {
    assert.ok(FREE_INCLUDES.some((s) => /cost of goods/i.test(s)));
    assert.match(readFileSync(app("src/worker/services/books/lots.ts"), "utf8"), /expected/i);
    assert.ok(existsSync(app("src/worker/services/books/vehicle.ts")));
    assert.ok(existsSync(app("src/worker/services/books/worksheet-pdf.ts")));
    const journal = readFileSync(app("src/worker/services/books/journal.ts"), "utf8");
    assert.match(journal, /one summary journal per platform per month/);
    assert.match(journal, /QuickBooks Online's journal-entry import/);
    assert.match(journal, /clearing/);
  });

  test("FAQ markup, disclaimer, linked from /compare, A2X, llms.txt and the sitemap", () => {
    assert.ok(html().includes('"@type":"FAQPage"'));
    assert.ok(html().includes('"@type":"BreadcrumbList"'));
    assert.ok(read("llms-full.txt").includes(NOT_TAX_ADVICE));
    assert.ok(read(fileFor("/compare")).includes(`href="${BASE_PATH}${PATH}"`));
    assert.ok(read(fileFor("/a2x-alternative")).includes(`href="${BASE_PATH}${PATH}"`));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}${PATH})`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}${PATH}<`));
    assert.ok(pages.some((p) => p.path === PATH && p.text.includes("Sources (search excerpts")));
  });

  test("the text version (llms-full.txt) carries no HTML entities", () => {
    const text = pages.find((p) => p.path === PATH).text;
    assert.ok(text.includes("per Link My Books' pricing page"));
    assert.doesNotMatch(text, /&(#39|quot|amp|lt|gt);/);
  });
});
