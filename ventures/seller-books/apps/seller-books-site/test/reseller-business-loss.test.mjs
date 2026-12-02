// The "can a reseller deduct a loss" page: its invented first year goes through the app's own buildScheduleC,
// so the lines shown are the worksheet's, and the worksheet adds the line 32 row and the loss warning the page
// describes. The IRS and statute wording appears word for word, and the page does not market on fear.
// The app imports with its `@shared/` alias and extensionless paths, so a resolve hook maps them for this test
// only (as in test/reseller-tax-software.test.mjs).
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
  HOBBY_TIP_BOOKS_QUOTE,
  IRC_183D_QUOTE,
  lossInput,
  lossLines,
  P334_NOL_QUOTE,
  P334_NOT_FOR_PROFIT_QUOTE,
  SC_32A_QUOTE,
  SC_461_QUOTE,
  SC_AT_RISK_QUOTE,
  SC_LOSS_ORDER_QUOTE,
  SC_LOSS_WHERE_QUOTE,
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
const P = "/reseller-business-loss";
const read = (rel) => readFileSync(join(out, BASE_PATH.slice(1), rel), "utf8");
const page = () => pages.find((p) => p.path === P);
const html = () => read(fileFor(P));
const has = (h, q) => h.includes(esc(q)) || h.includes(q);

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-loss-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the reseller business loss page", () => {
  test("its lines are the app's worksheet, which adds line 32 and the loss warning", async () => {
    const { buildScheduleC, lossWarning } = await app("worker/services/books/schedule-c.ts");
    const ws = buildScheduleC(lossInput());
    const all = new Map();
    for (const l of [...ws.lines, ...ws.partIII])
      if (!all.has(l.line)) all.set(l.line, l.amountCents);
    const L = lossLines();
    for (const [n, k] of [
      ["1", "line1"],
      ["4", "line4"],
      ["5", "line5"],
      ["10", "line10"],
      ["22", "line22"],
      ["27b", "line27b"],
      ["28", "line28"],
      ["31", "line31"],
      ["36", "line36"],
      ["41", "line41"],
    ])
      assert.equal(all.get(n), L[k], `line ${n}`);
    assert.ok(L.line31 < 0);
    assert.equal(all.get("32"), null);
    assert.ok(ws.warnings.includes(lossWarning(L.line31)));
    // The figures on the page.
    const h = html();
    for (const f of ["$550.00", "$560.00", "$350.00", "$210.00", "−$193.50", "−$543.50"])
      assert.ok(h.includes(f), f);
  });

  test("quotes the IRS and 26 U.S.C. 183(d) word for word, and says the tip is historical", () => {
    const h = html();
    for (const q of [
      SC_LOSS_ORDER_QUOTE,
      SC_LOSS_WHERE_QUOTE,
      SC_AT_RISK_QUOTE,
      SC_32A_QUOTE,
      SC_461_QUOTE,
      P334_NOT_FOR_PROFIT_QUOTE,
      P334_NOL_QUOTE,
      IRC_183D_QUOTE,
      HOBBY_TIP_BOOKS_QUOTE,
    ])
      assert.ok(has(h, q), q);
    assert.ok(h.includes("historical content"));
    assert.ok(has(h, NOT_TAX_ADVICE));
    assert.ok(h.includes("invented"));
  });

  test("does not market on fear and says what the app does not do", () => {
    const text = page().text.toLowerCase();
    assert.ok(!/loophole|crack ?down|red flag|audit|write it all off|save thousands/.test(text));
    assert.ok(text.includes("does not tick line 32"));
  });

  test("is linked from the footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}${P}"`;
    assert.ok(read(fileFor("/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}${P})`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}${P}<`));
    assert.match(read("llms-full.txt"), /# Can a reseller deduct a loss\?/);
  });
});
