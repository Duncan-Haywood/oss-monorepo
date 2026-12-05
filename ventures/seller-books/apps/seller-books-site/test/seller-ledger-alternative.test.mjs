// The Seller Ledger alternative page: every Seller Ledger fact links its dated source, the page never
// rates the rival, our own prices are the pricing page's, and what it says the app does, the app does.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, NOT_TAX_ADVICE, PLATFORMS, TIERS } from "../src/content.mjs";
import {
  ALTERNATIVES,
  SELLER_LEDGER_CHECKED_ON,
  SELLER_LEDGER_PLANS,
  SELLER_LEDGER_SOURCES,
  stripTags,
} from "../src/pages.mjs";

const PATH = "/seller-ledger-alternative";
let out;
let pages;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const html = () => read(fileFor(PATH));
const app = (rel) => new URL(`../../seller-books/${rel}`, import.meta.url);

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-slalt-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the Seller Ledger alternative page", () => {
  test("Seller Ledger's plans match the compare page's row and link the listing, dated", () => {
    const row = ALTERNATIVES.find((a) => a.name === "Seller Ledger");
    assert.equal(row.source.url, SELLER_LEDGER_SOURCES.listing.url);
    for (const p of SELLER_LEDGER_PLANS) {
      assert.ok(row.price.includes(`$${p.monthly}`), p.name);
      assert.ok(html().includes(`${p.name} $${p.monthly} a month`), p.name);
    }
    for (const s of Object.values(SELLER_LEDGER_SOURCES))
      assert.ok(html().includes(`href="${s.url}"`), s.label);
    assert.match(SELLER_LEDGER_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(
      html().includes(`search excerpts of the linked pages on ${SELLER_LEDGER_CHECKED_ON}`),
    );
    assert.ok(html().includes("does not endorse"));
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
    // Where the sources are silent the page says so rather than guessing.
    assert.ok(html().includes("Not covered by the sources we could read"));
    // It names where the rival fits, including that its listed prices start lower.
    assert.ok(html().includes("its listed plans start lower than ours"));
  });

  test("every platform here is named, Walmart included (imported since 2026-11-30)", () => {
    assert.ok(PLATFORMS.some((p) => /walmart/i.test(p.name)));
    assert.ok(!html().includes("You sell on Walmart"));
    for (const p of PLATFORMS) assert.ok(html().includes(p.name), p.name);
  });

  test("what it says the app does, the app does", () => {
    assert.match(readFileSync(app("src/worker/services/books/lots.ts"), "utf8"), /expected/i);
    assert.ok(existsSync(app("src/worker/services/books/vehicle.ts")));
    assert.ok(existsSync(app("src/shared/reconcile-payouts.ts")));
    assert.ok(existsSync(app("src/worker/services/books/journal.ts")));
    assert.ok(existsSync(app("src/worker/services/books/worksheet-pdf.ts")));
  });

  test("FAQ markup, disclaimer, call to action, and linked from /compare, llms.txt and the sitemap", () => {
    assert.ok(html().includes('"@type":"FAQPage"'));
    assert.ok(html().includes('"@type":"BreadcrumbList"'));
    assert.ok(read("llms-full.txt").includes(NOT_TAX_ADVICE));
    assert.ok(read(fileFor("/compare")).includes(`href="${BASE_PATH}${PATH}"`));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}${PATH})`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}${PATH}<`));
    assert.ok(pages.some((p) => p.path === PATH && p.text.includes("Sources (search excerpts")));
  });
});

describe("stripTags (the page's text version)", () => {
  // A regression guard rather than a fail-without-fix test: with `[^>]+` one pass already
  // leaves no `<` that has a `>` after it, so the loop only makes that hold by construction.
  test("leaves no tag in nested fragments", () => {
    for (const evil of ["a<scr<b>ipt>alert(1)</scr</b>ipt>b", "<<script>script>x", "<<b>b>c"])
      assert.ok(!stripTags(evil).includes("<"), evil);
    assert.equal(stripTags('<a href="/x">Pro</a> $10'), "Pro $10");
  });
});
