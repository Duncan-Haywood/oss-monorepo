// The Venmo and Cash App taxes page: its worked examples are the app's own Venmo and Cash App fixtures, taken
// through the importers' rules, so the page and the importers cannot drift apart.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, NOT_TAX_ADVICE } from "../src/content.mjs";
import {
  CASHAPP_EXAMPLE,
  CASHAPP_LEFT_OUT,
  IRS_1099K_THRESHOLD_QUOTE,
  IRS_MARK_NON_BUSINESS_QUOTE,
  IRS_PERSONAL_PAYMENTS_QUOTE,
  p2pLines,
  VENMO_EXAMPLE,
  VENMO_LEFT_OUT,
} from "../src/pages.mjs";

let out;
let pages;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const htmlOf = (page) => read(fileFor(page.path));
const page = () => pages.find((p) => p.path === "/venmo-cash-app-taxes");
const appFile = (rel) =>
  readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");
const quoted = (q) => q.replaceAll("'", "&#39;").replaceAll('"', "&quot;");
/** "+ $25.00", "- $1.31", "-$2.75", "$0.55" → cents, signed. */
const money = (v) => {
  const t = (v ?? "").replace(/[\s$,]/g, "");
  return t ? Math.round(Number(t) * 100) : 0;
};

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-venmo-cashapp-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

/** A small CSV reader: quoted cells may hold commas and newlines. */
function csv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") cell += ch;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}
const named = (cols, cells) => Object.fromEntries(cols.map((k, i) => [k, cells[i] ?? ""]));

describe("the Venmo and Cash App taxes page", () => {
  test("the Venmo example is the fixture's kept transactions, and its fees are the statement's own total", () => {
    const all = csv(appFile("test/fixtures/venmo-statement.csv"));
    const head = all[2];
    const rows = all.slice(3).map((c) => named(head, c));
    const txns = rows.filter((r) => r.Datetime && r.Type);
    assert.equal(txns.length, VENMO_EXAMPLE.length + VENMO_LEFT_OUT.length);
    // importers/venmo.ts: card and transfer types out, complete only, refunds sent and payments received in.
    const kept = txns.filter((r) => {
      if (/credit card|debit card|venmo card|reward|cashback|merchant transaction/i.test(r.Type))
        return false;
      if (/transfer|add funds|cash ?out|withdraw|deposit|bank/i.test(r.Type)) return false;
      if (!/^complete(d)?$/i.test(r.Status)) return false;
      return money(r["Amount (total)"]) < 0 ? /refund/i.test(r.Type) : !/refund/i.test(r.Type);
    });
    assert.equal(kept.length, VENMO_EXAMPLE.length);
    kept.forEach((r, i) => {
      const ex = VENMO_EXAMPLE[i];
      assert.equal(ex.kind, /refund/i.test(r.Type) ? "refund" : "sale", ex.title);
      assert.equal(ex.amountCents, money(r["Amount (total)"]), ex.title);
      assert.equal(ex.tipCents, money(r["Amount (tip)"]), ex.title);
      // Venmo signs the fee against the seller; a fee given back on a refund is a credit.
      assert.equal(ex.feeCents, 0 - money(r["Amount (fee)"]) || 0, ex.title);
    });
    const closing = rows.find((r) => !r.Datetime && r["Statement Period Venmo Fees"]);
    assert.equal(p2pLines(VENMO_EXAMPLE).line10, money(closing["Statement Period Venmo Fees"]));
    const imp = appFile("src/worker/services/importers/venmo.ts");
    assert.match(imp, /itemCents: Math\.max\(0, total - tax\)/);
    assert.match(imp, /refundCents: Math\.max\(0, Math\.abs\(total\) - tax\)/);
    assert.match(imp, /amountCents: -Math\.abs\(feeRaw\)/);
    assert.match(imp, /const COMPLETE = \/\^complete\(d\)\?\$\/i/);
  });

  test("the Cash App example is the fixture's kept rows, in file order, figure for figure", () => {
    const [head, ...cells] = csv(appFile("test/fixtures/cashapp-report.csv").trim());
    const rows = cells.map((c) => named(head, c));
    assert.equal(rows.length, CASHAPP_EXAMPLE.length + CASHAPP_LEFT_OUT.length);
    // importers/cashapp.ts: notices, investing, card and transfers out; complete only; sent payments out.
    const kept = rows.filter((r) => {
      const t = r["Transaction Type"];
      if (/notification/i.test(t) || r["Asset Type"]) return false;
      if (/bitcoin|btc|stock|dividend|boost|round ?up|interest/i.test(t)) return false;
      if (/cash card|card purchase|card debit|atm/i.test(t)) return false;
      if (
        /deposit|withdrawal|cash ?out|cash ?in|transfer|paper money|direct deposit|paycheck/i.test(
          t,
        )
      )
        return false;
      if (!/^complete(d)?$/i.test(r.Status)) return false;
      const amount = money(r.Amount);
      if (/refund/i.test(t)) return amount < 0;
      return amount > 0 && !/sent/i.test(t);
    });
    assert.equal(kept.length, CASHAPP_EXAMPLE.length);
    kept.forEach((r, i) => {
      const ex = CASHAPP_EXAMPLE[i];
      assert.equal(ex.kind, /refund/i.test(r["Transaction Type"]) ? "refund" : "sale", ex.title);
      assert.equal(ex.amountCents, money(r.Amount), ex.title);
      assert.equal(ex.feeCents, 0 - money(r.Fee) || 0, ex.title);
      assert.equal(ex.netCents, money(r["Net Amount"]), ex.title);
      assert.equal(ex.amountCents - ex.feeCents, ex.netCents, ex.title);
    });
    const imp = appFile("src/worker/services/importers/cashapp.ts");
    assert.match(imp, /itemCents: amount,/);
    assert.match(imp, /refundCents: Math\.abs\(amount\)/);
    assert.match(imp, /if \(amount < 0 \|\| \/sent\/i\.test\(type\)\)/);
    const sc = appFile("src/worker/services/books/schedule-c.ts");
    assert.match(sc, /gross \+= s\.itemCents \+ s\.shippingChargedCents/);
    assert.match(sc, /else returns \+= s\.refundCents/);
  });

  test("the Schedule C lines, by hand, on the page", () => {
    assert.deepEqual(p2pLines(VENMO_EXAMPLE), {
      line1: 12850,
      line2: 2000,
      line10: 174,
      net: 10676,
    });
    assert.deepEqual(p2pLines(CASHAPP_EXAMPLE), {
      line1: 17500,
      line2: 2000,
      line10: 220,
      net: 15280,
    });
    assert.equal(
      p2pLines(CASHAPP_EXAMPLE).net,
      CASHAPP_EXAMPLE.reduce((a, r) => a + r.netCents, 0),
    );
    const html = htmlOf(page());
    for (const s of [
      "$128.50",
      "$1.74",
      "$106.76",
      "$175.00",
      "$2.20",
      "$152.80",
      "$0.43",
      "$0.55",
      "$5.00",
    ])
      assert.ok(html.includes(s), s);
    for (const [row] of [...VENMO_LEFT_OUT, ...CASHAPP_LEFT_OUT])
      assert.ok(html.includes(row), row);
  });

  test("the IRS's own words with the source; nothing quoted from Venmo or Cash App; the disclaimer", () => {
    const html = htmlOf(page());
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
    assert.ok(
      !/venmo\.com|cash\.app\/help/.test(html),
      "neither app's help pages were readable, so none is cited",
    );
    assert.ok(html.includes(quoted(NOT_TAX_ADVICE)) || html.includes(NOT_TAX_ADVICE));
  });

  test("linked from both platform pages, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/venmo-cash-app-taxes"`;
    for (const slug of ["venmo", "cash-app"])
      assert.ok(htmlOf(pages.find((p) => p.path === `/platforms/${slug}`)).includes(link), slug);
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/venmo-cash-app-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/venmo-cash-app-taxes`));
  });
});
