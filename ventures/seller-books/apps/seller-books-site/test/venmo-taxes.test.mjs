// The Venmo taxes page: its worked example is the app's own Venmo fixture, taken through the importer's
// rules, so the page and the importer cannot drift apart.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, NOT_TAX_ADVICE } from "../src/content.mjs";
import {
  IRS_1099K_THRESHOLD_QUOTE,
  IRS_MARK_NON_BUSINESS_QUOTE,
  IRS_PERSONAL_PAYMENTS_QUOTE,
  VENMO_CHECKED_ON,
  VENMO_EXAMPLE,
  VENMO_LEFT_OUT,
  VENMO_PERIOD_FEES_CENTS,
  venmoLines,
} from "../src/pages.mjs";

let out;
let pages;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const htmlOf = (page) => read(fileFor(page.path));
const page = () => pages.find((p) => p.path === "/venmo-taxes");
const appFile = (rel) =>
  readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");
const quoted = (q) => q.replaceAll("'", "&#39;").replaceAll('"', "&quot;");

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-venmo-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

/** A small CSV reader (quoted cells may hold commas and line breaks), enough for the fixture. */
function csv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let q = false;
  const endCell = () => {
    row.push(cell);
    cell = "";
  };
  const endRow = () => {
    endCell();
    rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") endCell();
    else if (ch === "\n") endRow();
    else if (ch !== "\r") cell += ch;
  }
  if (cell || row.length) endRow();
  return rows;
}
/** "+ $63.50" -> 6350, "- $1.31" -> -131, "" -> 0. */
const money = (v) => {
  const m = /^([+-])?\s*\$?([\d,]+(?:\.\d+)?)$/.exec((v || "").trim());
  if (!m) return 0;
  return (m[1] === "-" ? -1 : 1) * Math.round(Number(m[2].replaceAll(",", "")) * 100);
};

function fixture() {
  const rows = csv(appFile("test/fixtures/venmo-statement.csv"));
  const h = rows.findIndex((r) => r.includes("Datetime"));
  const cols = rows[h];
  const recs = rows
    .slice(h + 1)
    .map((r) => Object.fromEntries(cols.map((k, i) => [k, r[i] ?? ""])));
  return {
    transactions: recs.filter((r) => r.Datetime || r.Type),
    closing: recs.at(-1),
  };
}

describe("the Venmo taxes page", () => {
  test("the example is the fixture's kept rows, in file order, figure for figure", () => {
    const { transactions, closing } = fixture();
    assert.equal(transactions.length, VENMO_EXAMPLE.length + VENMO_LEFT_OUT.length);
    // The importer's rules (importers/venmo.ts): card activity and transfers out first, then complete only;
    // a refund kept when sent; a payment or charge kept when received.
    const kept = transactions.filter((r) => {
      if (/credit card|debit card|venmo card|reward|cashback|merchant transaction/i.test(r.Type))
        return false;
      if (/transfer|add funds|cash ?out|withdraw|deposit|bank/i.test(r.Type)) return false;
      if (!/^complete(d)?$/i.test(r.Status.trim())) return false;
      const total = money(r["Amount (total)"]);
      if (/refund|reversal|chargeback|dispute/i.test(r.Type)) return total < 0;
      return /payment|charge/i.test(r.Type) && total > 0;
    });
    assert.equal(kept.length, VENMO_EXAMPLE.length);
    kept.forEach((r, i) => {
      const ex = VENMO_EXAMPLE[i];
      assert.equal(ex.type, r.Type, ex.title);
      assert.equal(ex.kind, /refund/i.test(r.Type) ? "refund" : "sale", ex.title);
      assert.equal(ex.totalCents, money(r["Amount (total)"]), ex.title);
      assert.equal(ex.tipCents, money(r["Amount (tip)"]), ex.title);
      // Venmo signs the fee from the seller's side: "- $1.31" charged, "+ $0.43" given back.
      assert.equal(ex.feeCents, 0 - money(r["Amount (fee)"]) || 0, ex.title);
    });
    // The fees add up to the statement's own period total.
    assert.equal(VENMO_PERIOD_FEES_CENTS, money(closing["Statement Period Venmo Fees"]));
    assert.equal(venmoLines().line10, VENMO_PERIOD_FEES_CENTS);
    // The importer's own rules the example relies on.
    const imp = appFile("src/worker/services/importers/venmo.ts");
    assert.match(imp, /itemCents: Math\.max\(0, total - tax\)/);
    assert.match(imp, /refundCents: Math\.max\(0, Math\.abs\(total\) - tax\)/);
    assert.match(imp, /amountCents: -Math\.abs\(feeRaw\)/);
    assert.match(imp, /amountCents: Math\.abs\(feeRaw\)/);
    assert.match(imp, /const COMPLETE = \/\^complete\(d\)\?\$\/i/);
    const sc = appFile("src/worker/services/books/schedule-c.ts");
    assert.match(sc, /gross \+= s\.itemCents \+ s\.shippingChargedCents/);
    assert.match(sc, /else returns \+= s\.refundCents/);
  });

  test("the Schedule C lines, by hand", () => {
    assert.deepEqual(venmoLines(), { line1: 12850, line2: 2000, line10: 174, tips: 500 });
    const html = htmlOf(page());
    for (const s of ["$128.50", "$20.00", "$1.74", "$106.76", "$5.00", "$0.43", "$1.31", "$0.86"])
      assert.ok(html.includes(s), s);
    for (const [row] of VENMO_LEFT_OUT) assert.ok(html.includes(row), row);
  });

  test("the IRS's own words, quoted with the source and the dated check; nothing quoted from Venmo", () => {
    const html = htmlOf(page());
    assert.match(VENMO_CHECKED_ON, /^\d{4}-\d{2}-\d{2}$/);
    for (const q of [
      IRS_1099K_THRESHOLD_QUOTE,
      IRS_PERSONAL_PAYMENTS_QUOTE,
      IRS_MARK_NON_BUSINESS_QUOTE,
    ])
      assert.ok(html.includes(q) || html.includes(quoted(q)), q);
    assert.ok(
      html.includes('href="https://www.irs.gov/businesses/understanding-your-form-1099-k"'),
    );
    assert.ok(html.includes('"@type":"FAQPage"'));
    assert.ok(!/venmo\.com/.test(html), "no Venmo page was readable, so none is cited");
    assert.ok(!/\d(\.\d+)?\s?%/.test(html), "no fee rate stated");
    assert.ok(html.includes(quoted(NOT_TAX_ADVICE)) || html.includes(NOT_TAX_ADVICE));
  });

  test("linked from the Venmo platform page, the PayPal page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/venmo-taxes"`;
    const plat = htmlOf(pages.find((p) => p.path === "/platforms/venmo"));
    assert.ok(plat.includes(link));
    assert.ok(
      plat.includes("one month&#39;s statement worked through") ||
        plat.includes("one month's statement worked through"),
    );
    assert.ok(htmlOf(pages.find((p) => p.path === "/paypal-taxes")).includes(link));
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/venmo-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/venmo-taxes`));
  });
});
