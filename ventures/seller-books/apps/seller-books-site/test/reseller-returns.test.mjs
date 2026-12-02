// The returns and refunds page: its invented year goes through the app's own buildScheduleC, so the page's lines
// and the worksheet cannot drift apart. The app's modules import with its `@shared/` alias and extensionless
// paths, so a resolve hook maps them for this test only (as in test/crosslisting-taxes.test.mjs).
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH } from "../src/content.mjs";
import {
  EBAY_CLAIM_CASES,
  EBAY_CLAIM_QUOTE,
  EBAY_DISPUTE_QUOTE,
  EBAY_RECONCILE_URL,
  RETURNS_EXAMPLE,
  returnsInput,
  returnsLines,
} from "../src/pages.mjs";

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
const app = (rel) => import(new URL(rel, appSrc).href);

let out;
let pages;
const P = "/reseller-returns";
const read = (rel) => readFileSync(join(out, BASE_PATH.slice(1), rel), "utf8");
const page = () => pages.find((p) => p.path === P);
const html = () => read(fileFor(P));
const usd = (c) => `$${(c / 100).toFixed(2)}`;

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-returns-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the returns and refunds page", () => {
  test("its lines are what the app's worksheet gives for the year", async () => {
    const { buildScheduleC } = await app("worker/services/books/schedule-c.ts");
    const ws = buildScheduleC(returnsInput());
    const all = Object.fromEntries(
      [...ws.lines, ...ws.partIII].map((l) => [l.line, l.amountCents]),
    );
    const L = returnsLines();
    assert.deepEqual(
      [L.line1, L.line2, L.line3, L.line35, L.line36, L.line41, L.line42, L.line5, L.line10],
      [18200, 7800, 10400, 3000, 1700, 1500, 3200, 7200, 2082],
    );
    for (const n of ["1", "2", "3", "5", "10", "35", "36", "41", "42"])
      assert.equal(all[n], L[`line${n}`], `line ${n}`);
    // Cost of goods sold is the jacket and the lamp once each; the store return nets the mixer to nothing.
    const ex = RETURNS_EXAMPLE;
    assert.equal(L.line42, ex.jacket.costCents + ex.lamp.costCents);
    // No warning: line 36 stays above zero and every sale has its item.
    assert.deepEqual(ws.warnings, []);
  });

  test("the page shows the worked figures and states no platform rate", () => {
    const L = returnsLines();
    const h = html();
    for (const c of [
      L.line1,
      L.line2,
      L.line3,
      L.line35,
      L.line36,
      L.line41,
      L.line42,
      L.line5,
      L.line10,
      L.postage,
      L.net,
    ])
      assert.ok(h.includes(usd(c)), usd(c));
    assert.ok(!/\d+(\.\d+)?\s?%/.test(page().text), "no percentage");
    const hosts = [...h.matchAll(/href="(https?:[^"]+)"/g)].map((m) => new URL(m[1]).hostname);
    assert.ok(hosts.some((host) => host === "www.irs.gov"));
  });

  test("eBay claims and disputes: quoted from eBay, as the app's importer cites it", () => {
    const h = html();
    assert.ok(h.includes(`href="${EBAY_RECONCILE_URL}"`));
    for (const q of [EBAY_CLAIM_QUOTE, EBAY_CLAIM_CASES, EBAY_DISPUTE_QUOTE])
      assert.ok(page().text.includes(q), q.slice(0, 40));
    // The importer's own behaviour (a dispute paid to the buyer, then won: line 2 back to zero) is tested in
    // apps/seller-books/test/unit/importers.test.ts; its parse.ts does not load under Node's type stripping.
    // Here: the importer cites the same eBay definition the page quotes.
    const importer = readFileSync(new URL("worker/services/importers/ebay.ts", appSrc), "utf8");
    assert.ok(importer.includes("help id 4847"));
    assert.ok(importer.includes(`"${EBAY_CLAIM_QUOTE}`));
  });

  test("linked from every footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}${P}"`;
    assert.ok(read(fileFor("/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}${P})`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}${P}`));
  });
});
