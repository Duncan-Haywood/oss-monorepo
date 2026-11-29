// The Shopify taxes page: its worked example is the app's own two Shopify fixtures, taken through the
// importer's rules, so the page and the importer cannot drift apart.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, NOT_TAX_ADVICE } from "../src/content.mjs";
import {
  IRS_1099K_THRESHOLD_QUOTE,
  SHOPIFY_1099K_GROSS_QUOTE,
  SHOPIFY_1099K_ONLY_QUOTE,
  SHOPIFY_1099K_URL,
  SHOPIFY_ORDERS,
  SHOPIFY_ORDERS_LEFT_OUT,
  SHOPIFY_PAYMENTS_KEPT,
  SHOPIFY_PAYMENTS_LEFT_OUT,
  SHOPIFY_SHOP_PAY_QUOTE,
  SHOPIFY_SHOP_TAX_QUOTE,
  SHOPIFY_SHOP_TAX_URL,
  shopifyLines,
} from "../src/pages.mjs";

let out;
let pages;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const htmlOf = (page) => read(fileFor(page.path));
const page = () => pages.find((p) => p.path === "/shopify-taxes");
const appFile = (rel) =>
  readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");
const quoted = (q) => q.replaceAll("'", "&#39;").replaceAll('"', "&quot;");
const money = (v) => {
  const t = (v ?? "").replace(/[\s$,]/g, "");
  return t ? Math.round(Number(t) * 100) : 0;
};

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-shopify-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

/** The fixtures have no quoted cells. */
const rowsOf = (rel) => {
  const [head, ...lines] = appFile(rel).trim().split("\n");
  const cols = head.split(",");
  return lines.map((l) => Object.fromEntries(l.split(",").map((v, i) => [cols[i], v])));
};

describe("the Shopify taxes page", () => {
  test("the orders are the export's paid USD orders, figure for figure", () => {
    const rows = rowsOf("test/fixtures/shopify-orders-export.csv");
    // importers/shopify.ts: one sale per order name, totals on the order's first row with a Total.
    const heads = new Map();
    for (const r of rows) if (!heads.has(r.Name) && r.Total !== "") heads.set(r.Name, r);
    assert.equal(heads.size, SHOPIFY_ORDERS.length + SHOPIFY_ORDERS_LEFT_OUT.length);
    const unpaid = new Set(["pending", "authorized", "voided", "expired"]);
    const kept = [...heads.values()].filter(
      (r) => r.Currency.toUpperCase() === "USD" && !unpaid.has(r["Financial Status"]),
    );
    assert.equal(kept.length, SHOPIFY_ORDERS.length);
    kept.forEach((r, i) => {
      const o = SHOPIFY_ORDERS[i];
      assert.equal(o.order, r.Name);
      assert.equal(o.totalCents, money(r.Total), o.order);
      assert.equal(o.shippingCents, money(r.Shipping), o.order);
      assert.equal(o.taxCents, money(r.Taxes), o.order);
      assert.equal(o.refundedCents, money(r["Refunded Amount"]), o.order);
    });
    for (const [label] of SHOPIFY_ORDERS_LEFT_OUT) assert.ok(heads.has(label.split(",")[0]), label);
    const imp = appFile("src/worker/services/importers/shopify.ts");
    assert.match(imp, /const items = Math\.max\(0, total - shipping - taxes\)/);
    assert.match(imp, /refundCents: refunded,/);
    assert.match(imp, /UNPAID = new Set\(\["pending", "authorized", "voided", "expired"\]\)/);
  });

  test("the Payments rows kept and left out are the file's 13 rows, by the importer's rules", () => {
    const rows = rowsOf("test/fixtures/shopify-payments-transactions.csv");
    assert.equal(rows.length, SHOPIFY_PAYMENTS_KEPT.length + SHOPIFY_PAYMENTS_LEFT_OUT.length);
    const kept = [];
    for (const r of rows) {
      const type = r.Type.toLowerCase().replace(/_/g, " ");
      const fee = money(r.Fee);
      if (r.Currency !== "USD") continue;
      if (type === "charge" || type === "refund") {
        if (fee) kept.push({ line: "10", cents: fee });
      } else if (type === "chargeback" || type === "chargeback won")
        kept.push({ line: "2", cents: -money(r.Amount) });
      else if (type === "adjustment") kept.push({ line: "10", cents: -money(r.Net) });
      else if (type === "bill payment") kept.push({ line: "27a", cents: -money(r.Net) });
    }
    assert.deepEqual(
      kept,
      SHOPIFY_PAYMENTS_KEPT.map(({ line, cents }) => ({ line, cents })),
    );
    const imp = appFile("src/worker/services/importers/shopify.ts");
    assert.match(imp, /refundCents: -amount,/);
    assert.match(
      imp,
      /type === "bill payment" \|\| type === "bill refund"\) kind = "subscription"/,
    );
    assert.match(
      imp,
      /"marketplace sales tax": "Marketplace sales tax collected and remitted by Shopify"/,
    );
    assert.match(imp, /Unknown transaction type/);
    const sc = appFile("src/worker/services/books/schedule-c.ts");
    assert.match(sc, /gross \+= s\.itemCents \+ s\.shippingChargedCents/);
    assert.match(
      sc,
      /else if \(c\.kind === "subscription"\) add\("27a:software", c\.amountCents\)/,
    );
  });

  test("the Schedule C lines, by hand, on the page", () => {
    assert.deepEqual(shopifyLines(), {
      line1: 16900,
      line2: 2000,
      line10: 1975,
      line27a: 3900,
      tax: 1000,
      net: 9025,
      box1a: 14300,
    });
    const html = htmlOf(page());
    for (const s of [
      "$169.00",
      "$20.00",
      "$19.75",
      "$39.00",
      "$90.25",
      "$143.00",
      "$114.40",
      "$10.00",
    ])
      assert.ok(html.includes(s), s);
    for (const [row] of [...SHOPIFY_ORDERS_LEFT_OUT, ...SHOPIFY_PAYMENTS_LEFT_OUT])
      assert.ok(html.includes(row.replaceAll("'", "&#39;")), row);
  });

  test("Shopify's and the IRS's own words with their sources; the disclaimer", () => {
    const html = htmlOf(page());
    for (const q of [
      IRS_1099K_THRESHOLD_QUOTE,
      SHOPIFY_1099K_GROSS_QUOTE,
      SHOPIFY_1099K_ONLY_QUOTE,
      SHOPIFY_SHOP_TAX_QUOTE,
      SHOPIFY_SHOP_PAY_QUOTE,
    ])
      assert.ok(html.includes(q) || html.includes(quoted(q)), q);
    for (const u of [SHOPIFY_1099K_URL, SHOPIFY_SHOP_TAX_URL])
      assert.ok(html.includes(`href="${u}"`), u);
    assert.ok(html.includes('"@type":"FAQPage"'));
    assert.ok(html.includes(quoted(NOT_TAX_ADVICE)) || html.includes(NOT_TAX_ADVICE));
  });

  test("linked from the Shopify platform page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/shopify-taxes"`;
    assert.ok(htmlOf(pages.find((p) => p.path === "/platforms/shopify")).includes(link));
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/shopify-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/shopify-taxes`));
  });
});
