// The Cash App taxes page: its worked example is the app's own Cash App fixture, taken through the importer's
// rules, so the page and the importer cannot drift apart.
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
  cashAppLines,
  IRS_1099K_THRESHOLD_QUOTE,
  IRS_MARK_NON_BUSINESS_QUOTE,
  IRS_PERSONAL_PAYMENTS_QUOTE,
} from "../src/pages.mjs";

let out;
let pages;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const htmlOf = (page) => read(fileFor(page.path));
const page = () => pages.find((p) => p.path === "/cash-app-taxes");
const appFile = (rel) =>
  readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");
const quoted = (q) => q.replaceAll("'", "&#39;").replaceAll('"', "&quot;");
/** "+ $25.00", "- $1.31", "-$2.75", "$0.55" → cents, signed. */
const money = (v) => {
  const t = (v ?? "").replace(/[\s$,]/g, "");
  return t ? Math.round(Number(t) * 100) : 0;
};

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-cashapp-"));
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

describe("the Cash App taxes page", () => {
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
    assert.deepEqual(cashAppLines(), {
      line1: 17500,
      line2: 2000,
      line10: 220,
      net: 15280,
    });
    assert.equal(
      cashAppLines().net,
      CASHAPP_EXAMPLE.reduce((a, r) => a + r.netCents, 0),
    );
    const html = htmlOf(page());
    for (const s of ["$175.00", "$20.00", "$2.20", "$152.80", "$0.55", "$97.25"])
      assert.ok(html.includes(s), s);
    for (const [row] of CASHAPP_LEFT_OUT) assert.ok(html.includes(row), row);
  });

  test("the IRS's own words with the source; nothing quoted from Cash App; the disclaimer", () => {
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
      !/cash\.app\/help|cash\.app\/legal/.test(html),
      "Cash App's help pages were not readable, so none is cited",
    );
    assert.ok(html.includes(quoted(NOT_TAX_ADVICE)) || html.includes(NOT_TAX_ADVICE));
  });

  test("linked from the Cash App platform page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/cash-app-taxes"`;
    for (const slug of ["cash-app"])
      assert.ok(htmlOf(pages.find((p) => p.path === `/platforms/${slug}`)).includes(link), slug);
    assert.ok(htmlOf(pages.find((p) => p.path === "/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/cash-app-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/cash-app-taxes`));
  });
});
