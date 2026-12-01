// The "do I need an LLC" page: its worked self-employment tax goes through the app's own Schedule SE
// function, so the page and the app's quarterly estimates cannot disagree; the IRS and Franchise Tax Board
// wording appears word for word; and the page never sells an LLC as a tax cut.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, NOT_TAX_ADVICE } from "../src/content.mjs";
import { esc } from "../src/html.mjs";
import {
  FTB_ANNUAL_QUOTE,
  FTB_UNTIL_CANCEL_QUOTE,
  LLC_DISREGARDED_QUOTE,
  LLC_EXAMPLE,
  LLC_NO_EIN_QUOTE,
  LLC_PARTNERSHIP_QUOTE,
  LLC_SE_QUOTE,
  LLC_SPOUSES_QUOTE,
  LLC_STATE_QUOTE,
  LLC_W9_QUOTE,
  S_CORP_PAY_QUOTE,
} from "../src/pages.mjs";

let out;
let pages;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const page = () => pages.find((p) => p.path === "/reseller-llc");
const html = () => read(fileFor("/reseller-llc"));
const has = (h, q) => h.includes(esc(q)) || h.includes(q);

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-llc-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the reseller LLC page", () => {
  test("the worked self-employment tax is the app's 2026 Schedule SE figure", async () => {
    const { selfEmploymentTax, SS_WAGE_BASE } = await import(
      "../../seller-books/src/shared/estimated-tax.ts"
    );
    assert.equal(
      selfEmploymentTax(LLC_EXAMPLE.profitCents, SS_WAGE_BASE[2026], 0).tax,
      LLC_EXAMPLE.seTaxCents,
    );
    const h = html();
    for (const f of ["$20,000.00", "$2,825.91", "$800.00", "4%"]) assert.ok(h.includes(f), f);
  });

  test("quotes the IRS and the Franchise Tax Board word for word", () => {
    const h = html();
    for (const q of [
      LLC_DISREGARDED_QUOTE,
      LLC_SE_QUOTE,
      LLC_W9_QUOTE,
      LLC_NO_EIN_QUOTE,
      LLC_PARTNERSHIP_QUOTE,
      LLC_SPOUSES_QUOTE,
      LLC_STATE_QUOTE,
      S_CORP_PAY_QUOTE,
      FTB_ANNUAL_QUOTE,
      FTB_UNTIL_CANCEL_QUOTE,
    ])
      assert.ok(has(h, q), q);
    assert.ok(has(h, NOT_TAX_ADVICE));
    assert.ok(h.includes("invented"));
  });

  test("does not sell an LLC as a tax saving or market on fear", () => {
    const text = page().text.toLowerCase();
    assert.ok(!/loophole|crack ?down|red flag|audit|save thousands/.test(text));
    assert.ok(text.includes("changes almost nothing"));
    // It says plainly what the app does not do.
    assert.ok(text.includes("does not prepare form 1065 or 1120-s"));
  });

  test("is linked from the footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/reseller-llc"`;
    assert.ok(read(fileFor("/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/reseller-llc)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/reseller-llc<`));
    assert.match(read("llms-full.txt"), /# Do I need an LLC to resell\?/);
  });

  test("the no receipts page's IRC 280F quote renders as a quote, not stray entity text", () => {
    const h = read(fileFor("/reseller-no-receipts"));
    assert.ok(h.includes("&ldquo;any passenger automobile&rdquo;"));
    assert.ok(!/[^&]ldquo;|[^&]rdquo;/.test(h));
  });
});
