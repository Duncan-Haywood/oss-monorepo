// The Walmart taxes page: its worked statement is the app's own fixture (test/fixtures/walmart-recon-report.csv),
// which apps/seller-books/test/unit/importers.test.ts runs through the real Walmart importer. Here the page's
// figures are checked against that file by hand, row by row, with the importer's rules.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH } from "../src/content.mjs";
import { WALMART_EXAMPLE, WALMART_SKIPPED, walmartLines } from "../src/pages.mjs";

let out;
let pages;
const read = (rel) => readFileSync(join(out, BASE_PATH.slice(1), rel), "utf8");
const page = () => pages.find((p) => p.path === "/walmart-taxes");
const html = () => read(fileFor(page().path));
const appFile = (rel) =>
  readFileSync(new URL(`../../seller-books/${rel}`, import.meta.url), "utf8");
const cents = (v) => Math.abs(Math.round(Number(v || "0") * 100));
const isoDate = (us) => {
  const [m, d, y] = us.split("/");
  return `${y}-${m}-${d}`;
};

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-walmart-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

/** The fixture's rows grouped as the importer groups them: transaction key (one order line, type and day). */
function fixtureEntries() {
  const [head, ...lines] = appFile("test/fixtures/walmart-recon-report.csv").trim().split("\n");
  const cols = head.split(",");
  const rows = lines.map((l) => Object.fromEntries(l.split(",").map((v, i) => [cols[i], v])));
  const groups = new Map();
  for (const r of rows) {
    const k = r["Transaction Key"];
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  return { rows, groups: [...groups.values()] };
}

describe("the Walmart taxes page", () => {
  test("the example is the fixture, entry for entry and figure for figure", () => {
    const { rows, groups } = fixtureEntries();
    const booked = groups.filter(
      (g) =>
        !["PaymentSummary"].includes(g[0]["Transaction Type"]) &&
        g[0]["Amount Type"] !== "Brand New Amount",
    );
    assert.equal(booked.length, WALMART_EXAMPLE.length);
    assert.equal(
      rows.length,
      WALMART_EXAMPLE.reduce((a, r) => a + r.rows, 0) + WALMART_SKIPPED.length,
    );
    booked.forEach((g, i) => {
      const ex = WALMART_EXAMPLE[i];
      const amt = (type) =>
        g.filter((r) => r["Amount Type"] === type).reduce((a, r) => a + cents(r.Amount), 0);
      const fees = g
        .filter((r) => /^Commission|^WFS/.test(r["Amount Type"]))
        .reduce((a, r) => a + cents(r.Amount), 0);
      const t = g[0]["Transaction Type"];
      assert.equal(ex.date, isoDate(g[0]["Transaction Posted Timestamp"]), ex.what);
      assert.equal(ex.type, t);
      assert.equal(ex.rows, g.length, ex.what);
      if (t === "Sale") {
        assert.equal(ex.line1, amt("Product Price") + amt("Shipping"), ex.what);
        assert.equal(ex.line10, fees, ex.what);
        // The buyer's tax is matched by the same amount withheld, so it nets out of the sale.
        assert.equal(ex.taxCents, amt("Product Tax"), ex.what);
        assert.equal(amt("Product Tax"), amt("Product Tax Withheld"), ex.what);
        assert.equal(ex.totalCents, ex.line1 - ex.line10, ex.what);
      } else if (t === "Refund") {
        assert.equal(ex.line2, amt("Product Price"));
        assert.equal(ex.line10, -fees, "the commission credited back");
        assert.equal(ex.totalCents, -ex.line2 - ex.line10);
      } else {
        // ADJMNT: one signed amount, a charge (negative) or a reimbursement (positive).
        const v = Math.round(Number(g[0].Amount) * 100);
        assert.equal(ex.totalCents, v, ex.what);
        assert.equal(ex.line10, -v, ex.what);
      }
    });
  });

  test("the Schedule C lines, by hand, add back up to the nets", () => {
    const L = walmartLines();
    assert.deepEqual(L, { line1: 7097, line2: 2498, line10: 625, tax: 496, net: 3974 });
    assert.equal(L.line1 - L.line2 - L.line10, L.net);
    const h = html();
    for (const s of ["$70.97", "$24.98", "$6.25", "$39.74", "$4.96", "$18.25", "$12.00"])
      assert.ok(h.includes(s), s);
  });

  test("states no fee rate and quotes no Walmart page", () => {
    // The page's plain-text version (no markup, no JSON-LD) carries every sentence the HTML does.
    assert.ok(!/\d+(\.\d+)?\s?%/.test(page().text), "no percentage");
    const hosts = [...html().matchAll(/href="(https?:[^"]+)"/g)].map((m) => new URL(m[1]).hostname);
    assert.ok(hosts.length > 0);
    for (const host of hosts)
      assert.ok(host !== "walmart.com" && !host.endsWith(".walmart.com"), host);
    assert.ok(html().includes("not a real export"));
  });

  test("linked from the Walmart platform page, every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/walmart-taxes"`;
    assert.ok(read(fileFor("/platforms/walmart")).includes(link));
    assert.ok(read(fileFor("/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/walmart-taxes)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/walmart-taxes`));
  });
});
