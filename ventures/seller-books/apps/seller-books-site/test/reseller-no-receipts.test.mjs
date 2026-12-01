// The "no receipts" page: its worked year goes through the app's own receipt check (`purchaseProof`, the
// Inventory page's "Receipts for what you paid" panel) at both steps, so the page and the app cannot drift
// apart; the IRS and statute wording appears word for word.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH, NOT_TAX_ADVICE } from "../src/content.mjs";
import { esc } from "../src/html.mjs";
import {
  COMBINATION_QUOTE,
  INCOMPLETE_QUOTE,
  IRC_274D_QUOTE,
  KEEP_PROPERTY_QUOTE,
  NO_RECEIPTS_EXAMPLE,
  noReceiptsInventory,
  noReceiptsSteps,
  PAYMENT_ALONE_QUOTE,
  PURCHASES_DOCS_QUOTE,
  REG_6001_QUOTE,
  STATEMENTS_QUOTE,
} from "../src/pages.mjs";

let out;
let pages;
const base = () => join(out, BASE_PATH.slice(1));
const read = (rel) => readFileSync(join(base(), rel), "utf8");
const page = () => pages.find((p) => p.path === "/reseller-no-receipts");
const html = () => read(fileFor("/reseller-no-receipts"));

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-noreceipts-"));
  ({ pages } = build(out));
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("the no receipts page", () => {
  test("both steps are what the app's receipt check gives", async () => {
    const { purchaseProof } = await import("../../seller-books/src/shared/receipts.ts");
    const { items, before: b, after: a, original } = noReceiptsInventory();
    const [s1, s2] = noReceiptsSteps();
    assert.deepEqual(s1, {
      items: 26,
      covered: 17,
      coveredCents: 45317,
      rebuiltOnly: 0,
      rebuiltOnlyCents: 0,
      zeroCost: 1,
      missing: 8,
      missingCents: 21999,
    });
    assert.deepEqual(s2, {
      items: 26,
      covered: 24,
      coveredCents: 64816,
      // The estate sale's six pieces and the jacket: the two files added in step 2, ticked as rebuilt.
      rebuiltOnly: 7,
      rebuiltOnlyCents: 19499,
      zeroCost: 1,
      missing: 1,
      missingCents: 2500,
    });
    for (const [w, mine] of [
      [b, s1],
      [a, s2],
    ]) {
      const { missingIds, ...app } = purchaseProof(items, w, original);
      assert.deepEqual(app, mine);
      assert.equal(missingIds.length, mine.missing);
    }
    // The page says what the panel says about the rebuilt files.
    assert.ok(
      html().includes("panel also says 7 of those items ($194.99) have only a rebuilt record"),
    );
    assert.ok(read("llms-full.txt").includes("7 of them ($194.99) on rebuilt records only"));
    // Only the record player is left with nothing behind it.
    assert.deepEqual(purchaseProof(items, a).missingIds, ["record-player-1"]);
    // Each lot's items add up to what was paid for it.
    const estate = NO_RECEIPTS_EXAMPLE.purchases.find((p) => p.key === "estate");
    assert.equal(
      estate.itemCents.reduce((s, c) => s + c, 0),
      18000,
    );
  });

  test("quotes the IRS, the regulation and the code word for word, with the figures", () => {
    const h = html();
    for (const q of [
      PURCHASES_DOCS_QUOTE,
      COMBINATION_QUOTE,
      STATEMENTS_QUOTE,
      PAYMENT_ALONE_QUOTE,
      REG_6001_QUOTE,
      IRC_274D_QUOTE,
      INCOMPLETE_QUOTE,
      KEEP_PROPERTY_QUOTE,
    ])
      assert.ok(h.includes(esc(q)) || h.includes(q), q);
    for (const f of ["$453.17", "$219.99", "$648.16", "$25.00"]) assert.ok(h.includes(f), f);
    assert.ok(h.includes("invented"));
    assert.ok(h.includes(esc(NOT_TAX_ADVICE)) || h.includes(NOT_TAX_ADVICE));
  });

  test("never suggests making a seller's receipt or market on audit fear", () => {
    const text = page().text.toLowerCase();
    assert.ok(!/loophole|crack ?down|red flag|penalt/.test(text));
    assert.ok(!/(create|make|write) (a|your own) (fake )?receipt from the seller/.test(text));
    assert.ok(text.includes("reconstruction"));
  });

  test("is linked from the footer, llms.txt and the sitemap", () => {
    const link = `href="${BASE_PATH}/reseller-no-receipts"`;
    assert.ok(read(fileFor("/")).includes(link));
    assert.ok(read("llms.txt").includes(`${BASE_PATH}/reseller-no-receipts)`));
    assert.ok(read("sitemap.xml").includes(`${BASE_PATH}/reseller-no-receipts<`));
    assert.match(read("llms-full.txt"), /# No receipts\? Rebuilding/);
  });
});
