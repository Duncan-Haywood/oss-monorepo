// The CP2000 page: its invented year goes through the app's own 1099-K check (reconcile1099k) and Schedule C
// worksheet (buildScheduleC), so every figure the page prints is the app's; the IRS wording appears word for
// word. The app's modules import with its `@shared/` alias and extensionless paths, so a resolve hook maps them
// for this test only (as in test/reseller-profit-and-loss.test.mjs).
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { registerHooks } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, NOT_TAX_ADVICE } from "../src/content.mjs";
import { esc } from "../src/html.mjs";
import {
  AUDIT_BY_MAIL_QUOTE,
  CP2000_EXAMPLE,
  CP2000_NO_REPLY_QUOTE,
  CP2000_NOT_BILL_QUOTE,
  CP2000_REPLY_QUOTE,
  CP2000_UPLOAD_QUOTE,
  CP2000_WHY_QUOTE,
  cp2000Year,
  PUB_556_SELECTION_QUOTE,
  REPORT_ALL_QUOTE,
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

const PATH = "/irs-cp2000-letter";
let out;
let pages;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const page = () => pages.find((p) => p.path === PATH);
const html = () => read(fileFor(PATH));
const usd = (c) =>
  `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const months = Array.from(
  { length: 12 },
  (_, i) => `${CP2000_EXAMPLE.year}-${String(i + 1).padStart(2, "0")}`,
);

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-cp2000-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the IRS CP2000 letter page", () => {
  test("the app's 1099-K check matches box 1a on item sales plus shipping, and names the refunds", async () => {
    const { reconcile1099k } = await import(new URL("shared/reconcile-1099k.ts", appSrc).href);
    const m = CP2000_EXAMPLE.month;
    const y = cp2000Year();
    const r = reconcile1099k({
      year: CP2000_EXAMPLE.year,
      platform: CP2000_EXAMPLE.platform,
      box1aCents: y.box1a,
      monthsCents: months.map(() => m.itemCents + m.shippingChargedCents),
      books: months.map((month) => ({
        month,
        orders: m.orders,
        itemSalesCents: m.itemCents,
        shippingChargedCents: m.shippingChargedCents,
        salesTaxCollectedCents: 0,
        refundsCents: m.refundCents,
      })),
    });
    assert.equal(r.matches, true);
    assert.equal(r.closest, "items_shipping");
    assert.equal(r.bases.find((b) => b.key === "items_shipping").differenceCents, 0);
    assert.equal(r.refundsCents, y.refunds);
    assert.ok(r.months.every((row) => row.differenceCents === 0));
  });

  test("the books' Schedule C lines are what the app's worksheet gives", async () => {
    const { buildScheduleC } = await import(
      new URL("worker/services/books/schedule-c.ts", appSrc).href
    );
    const m = CP2000_EXAMPLE.month;
    const yr = CP2000_EXAMPLE.year;
    const ws = buildScheduleC({
      year: yr,
      sales: months.flatMap((month) => [
        {
          kind: "order",
          date: `${month}-10`,
          itemCents: m.itemCents,
          shippingChargedCents: m.shippingChargedCents,
          refundCents: 0,
          shippingLabelCents: m.labelCents,
          fees: [{ kind: "final_value", amountCents: m.feeCents }],
        },
        {
          kind: "refund",
          date: `${month}-20`,
          itemCents: 0,
          shippingChargedCents: 0,
          refundCents: m.refundCents,
          shippingLabelCents: 0,
          fees: [],
        },
      ]),
      charges: [],
      expenses: [],
      items: [
        {
          acquiredDate: `${yr}-01-05`,
          costCents: CP2000_EXAMPLE.stockCents,
          status: "sold",
          disposedDate: `${yr}-11-30`,
        },
      ],
      unallocatedLots: [],
      businessMiles: 0,
      mileageRateCents: 70,
    });
    const got = Object.fromEntries(
      [...ws.lines, ...ws.partIII].map((l) => [l.line, l.amountCents]),
    );
    for (const [n, v] of Object.entries(cp2000Year().books)) assert.equal(got[n], v, `line ${n}`);
  });

  test("the figures hold together", () => {
    const y = cp2000Year();
    assert.equal(y.box1a, 1_824_000);
    assert.equal(y.payouts, 1_407_000);
    assert.equal(y.gap, y.refunds + y.fees + y.labels);
    assert.equal(y.gap, 417_000);
    assert.equal(y.books[31], 787_000);
    // Payouts on line 1 with fees and labels left off gives the same profit: the gap is presentation only.
    assert.equal(y.profitChange, 0);
  });

  test("the IRS wording is on the page word for word, with the worked figures", () => {
    const h = html();
    for (const q of [
      CP2000_WHY_QUOTE,
      CP2000_NOT_BILL_QUOTE,
      CP2000_REPLY_QUOTE,
      CP2000_NO_REPLY_QUOTE,
      CP2000_UPLOAD_QUOTE,
      AUDIT_BY_MAIL_QUOTE,
      PUB_556_SELECTION_QUOTE,
      REPORT_ALL_QUOTE,
    ])
      assert.ok(h.includes(esc(q)), q.slice(0, 40));
    const y = cp2000Year();
    for (const c of [y.box1a, y.payouts, y.gap, y.refunds, y.fees, y.labels, y.books[31]])
      assert.ok(h.includes(usd(c)), usd(c));
    assert.ok(h.includes(esc(NOT_TAX_ADVICE)));
    assert.match(h, /invented/);
  });

  test("it is linked, in the sitemap and in llms text", () => {
    assert.ok(page());
    assert.ok(read("sitemap.xml").includes(PATH));
    assert.ok(html().includes(`${BASE_PATH}/1099-k`) || html().includes('/1099-k"'));
    assert.match(page().text, /CP2000/);
  });
});
