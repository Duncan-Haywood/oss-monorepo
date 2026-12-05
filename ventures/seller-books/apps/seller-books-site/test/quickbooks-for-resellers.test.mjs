// The QuickBooks for resellers page: its invented March goes through the app's own QuickBooks Online journal
// export (buildJournal, journalCsvRows), so the CSV rows on the page are the rows the app writes. The app
// imports with its `@shared/` alias and extensionless paths, so a resolve hook maps them for this test only (as
// in test/shipping-costs.test.mjs).
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, NOT_TAX_ADVICE } from "../src/content.mjs";
import { QB_ACCOUNTS, QB_MONTH, qbCsvRows, qbFigures, qbJournal } from "../src/pages.mjs";

const appSrc = new URL("../../seller-books/src/", import.meta.url);
registerHooks({
  resolve(spec, ctx, next) {
    let s = spec;
    if (s.startsWith("@shared/")) s = new URL(`shared/${s.slice(8)}`, appSrc).href;
    if ((s.startsWith(".") || s.startsWith("file:")) && !/\.[cm]?[jt]s$/.test(s) && ctx.parentURL) {
      const u = new URL(s, ctx.parentURL);
      if (existsSync(`${fileURLToPath(u)}.ts`)) s = `${u.href}.ts`;
    }
    return next(s, ctx);
  },
});

const PATH = "/quickbooks-for-resellers";
let out;
let pages;
const read = (rel) => readFileSync(join(out, BASE_PATH.slice(1), rel), "utf8");
const html = () => read(fileFor(PATH));
const page = () => pages.find((p) => p.path === PATH);
const appFile = (rel) => readFileSync(new URL(rel, appSrc), "utf8");

/** The month as the app's sales ledger would hold it. */
function ledger() {
  const rows = QB_MONTH.rows.map((r) => ({
    date: r.date,
    platform: r.platform,
    type: "order",
    orderId: null,
    title: r.what,
    sku: null,
    quantity: 1,
    itemSalesCents: r.itemSalesCents,
    shippingChargedCents: r.shippingChargedCents,
    refundCents: r.refundCents,
    revenueCents: r.itemSalesCents + r.shippingChargedCents - r.refundCents,
    feesCents: r.feesCents,
    advertisingCents: r.advertisingCents,
    postageCents: r.postageCents,
    cogsCents: r.cogsCents,
    grossProfitCents: 0,
    subscriptionCents: r.subscriptionCents,
    salesTaxCollectedCents: 0,
    netPerReportCents: null,
    feeDetail: "",
    note: "",
  }));
  return {
    from: `${QB_MONTH.month}-01`,
    to: `${QB_MONTH.month}-31`,
    rows,
    totals: { ordersWithoutCost: 0 },
  };
}

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-quickbooks-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the QuickBooks for resellers page", () => {
  test("its account names are the app's defaults", async () => {
    const { DEFAULT_JOURNAL_ACCOUNTS } = await import(
      new URL("shared/journal-accounts.ts", appSrc).href
    );
    assert.deepEqual(QB_ACCOUNTS, DEFAULT_JOURNAL_ACCOUNTS);
  });

  for (const includeCogs of [false, true]) {
    test(`the month's CSV is the app's export, row for row (cost of goods ${includeCogs ? "on" : "off"})`, async () => {
      const { buildJournal, journalCsvRows } = await import(
        new URL("worker/services/books/journal.ts", appSrc).href
      );
      const { PLATFORM_LABELS } = await import(new URL("shared/enums.ts", appSrc).href);
      const journal = buildJournal(ledger(), {
        accounts: QB_ACCOUNTS,
        includeCogs,
        platformLabel: (p) => PLATFORM_LABELS[p] ?? p,
      });
      const ours = qbJournal(QB_MONTH.rows, { includeCogs });
      assert.deepEqual(qbCsvRows(ours), journalCsvRows(journal));
      for (const e of ours) {
        const d = e.lines.reduce((s, l) => s + l.debitCents, 0);
        const c = e.lines.reduce((s, l) => s + l.creditCents, 0);
        assert.equal(d, c, e.journalNo);
      }
    });
  }

  test("every CSV row is on the page, in the llms text too", () => {
    for (const row of qbCsvRows().slice(1)) {
      for (const cell of row) assert.ok(html().includes(cell.replace(/&/g, "&amp;")), cell);
      assert.ok(page().text.includes(row.join(" | ")), row.join(" | "));
    }
  });

  test("the gap between deposits and sales is fees, labels, the refund, the subscription and what is held", () => {
    const f = qbFigures();
    const held = f.platforms.reduce((s, p) => s + p.held, 0);
    assert.equal(f.gross - f.deposits, f.fees + f.postage + f.refunds + f.subscriptions + held);
    for (const p of f.platforms) assert.ok(p.held >= 0, `${p.label} is not overpaid`);
    // Each clearing account's net is the entry's clearing debit.
    for (const e of qbJournal()) {
      const p = f.platforms.find((x) => x.platform === e.platform);
      assert.equal(e.lines.at(-1).debitCents, p.net);
    }
  });

  test("what it says the app does, the app does", () => {
    const ui = appFile("client/components/quickbooks-export.tsx");
    assert.match(ui, /QuickBooks Online journal entries/);
    assert.match(ui, /Settings, Import data, Journal entries/);
    assert.match(ui, /counted twice/);
    assert.match(ui, /Journal numbers repeat for the same platform and month/);
    const journal = appFile("worker/services/books/journal.ts");
    assert.match(journal, /only when the seller asks for it/);
    assert.match(journal, /Hand-entered expenses and mileage are not here/);
    assert.ok(html().includes("Settings, Import data, Journal entries"));
  });

  test("quotes no Intuit price, plan or rating, and carries the disclaimer", () => {
    const h = html();
    assert.ok(
      !/\$\d+(\.\d\d)? (a|per) month/i.test(
        h.replace(/<div class="wrap"><div class="cta[\s\S]*$/, ""),
      ),
    );
    for (const banned of [
      "Simple Start",
      "Essentials",
      "Plus plan",
      "Solopreneur",
      "stars",
      "rating",
    ])
      assert.ok(!h.includes(banned), banned);
    assert.ok(h.includes("does not endorse"));
    assert.ok(h.includes(NOT_TAX_ADVICE.slice(0, 40)));
    assert.ok(page().text.includes(NOT_TAX_ADVICE));
  });

  test("is in the sitemap, llms.txt and the footer", () => {
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}${PATH}`));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}${PATH}`));
    assert.ok(read(fileFor("/")).includes(`href="${BASE_PATH}${PATH}"`));
  });
});
