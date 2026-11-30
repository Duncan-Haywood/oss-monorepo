// The My Reseller Genie alternative page: every My Reseller Genie fact links its dated source, the page
// never rates the rival or quotes a dollar price the sources disagreed on, our own prices are the pricing
// page's, and what it says the app does, the app does.
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, NOT_TAX_ADVICE, PLATFORMS, TIERS } from "../src/content.mjs";
import { ALTERNATIVES, MRG_CHECKED_ON, MRG_SOURCES } from "../src/pages.mjs";

const PATH = "/my-reseller-genie-alternative";
let out;
let pages;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const html = () => read(fileFor(PATH));
const app = (rel) => new URL(`../../seller-books/${rel}`, import.meta.url);

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-mrgalt-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the My Reseller Genie alternative page", () => {
  test("every source is linked and dated, and the compare row cites one of them", () => {
    for (const s of Object.values(MRG_SOURCES))
      assert.ok(html().includes(`href="${s.url}"`), s.label);
    assert.match(MRG_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(html().includes(`search excerpts of the linked pages on ${MRG_CHECKED_ON}`));
    assert.ok(html().includes("does not endorse"));
    const row = ALTERNATIVES.find((a) => a.name === "My Reseller Genie");
    assert.ok(Object.values(MRG_SOURCES).some((s) => s.url === row.source.url));
  });

  test("quotes no rival dollar price beyond the sourced entry figure", () => {
    // The table's first data cell in each row is My Reseller Genie's.
    const rows = html().match(/<tr><th scope="row">[\s\S]*?<\/tr>/g);
    const theirs = rows.map((r) => r.match(/<td>([\s\S]*?)<\/td>/)[1]).join(" ");
    assert.deepEqual(theirs.match(/\$\d+(\.\d+)?/g), ["$10"]);
    assert.ok(html().includes("check its pricing page"));
  });

  test("our prices are the pricing page's tiers and the free plan", () => {
    for (const t of TIERS) assert.ok(html().includes(`${t.name} $${t.monthly} a month`), t.name);
    assert.ok(html().includes("Free for 1 platform and up to 25 orders a month"));
    assert.ok(html().includes(`href="${BASE_PATH}/pricing"`));
    // Its listed entry is below our cheapest paid plan, which is what the page says.
    assert.ok(Math.min(...TIERS.map((t) => t.monthly)) > 10);
    assert.ok(html().includes("starts lower than our paid plans"));
  });

  test("rates no rival and claims nothing it cannot source", () => {
    const h = html().toLowerCase();
    for (const banned of ["stars", "rating", "worse than", "better than", "cheapest", "number one"])
      assert.ok(!h.includes(banned), banned);
    assert.ok(html().includes("Not covered by the sources we could read"));
  });

  test("the platforms it names as ours are ours", () => {
    for (const p of PLATFORMS) assert.ok(html().includes(p.name), p.name);
    const names = PLATFORMS.map((p) => p.name);
    for (const n of ["Amazon", "Shopify", "TikTok Shop", "Square"]) assert.ok(names.includes(n), n);
  });

  test("what it says the app does, the app does", () => {
    assert.match(readFileSync(app("src/worker/services/books/lots.ts"), "utf8"), /expected/i);
    for (const f of [
      "src/worker/services/books/vehicle.ts",
      "src/shared/reconcile-payouts.ts",
      "src/worker/services/books/journal.ts",
      "src/worker/services/importers/paypal.ts",
      "src/worker/services/importers/venmo.ts",
      "src/worker/services/importers/cashapp.ts",
    ])
      assert.ok(existsSync(app(f)), f);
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
