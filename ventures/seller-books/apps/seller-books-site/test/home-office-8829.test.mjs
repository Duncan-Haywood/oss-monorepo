// The home office page's Form 8829 example: every figure it shows goes through the app's own form8829
// (apps/seller-books src/worker/services/books/form-8829.ts), so the page and the worksheet cannot drift.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { build, fileFor } from "../build.mjs";
import { BASE_PATH } from "../src/content.mjs";
import { FORM_8829_EXAMPLE as E } from "../src/pages.mjs";

let out;
const html = () =>
  readFileSync(join(out, BASE_PATH.slice(1), fileFor("/home-office-and-equipment")), "utf8");
const engine = () => import("../../seller-books/src/worker/services/books/form-8829.ts");
const usd = (cents) =>
  `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

before(() => {
  out = mkdtempSync(join(tmpdir(), "seller-books-site-8829-"));
  build(out);
});
after(() => rmSync(out, { recursive: true, force: true }));

describe("home office page, Form 8829 example", () => {
  test("the app's form8829 gives the figures the page states", async () => {
    const { form8829 } = await engine();
    const input = {
      itemizes: false,
      mortgageInterestCents: E.mortgageInterestCents,
      realEstateTaxesCents: E.realEstateTaxesCents,
      insuranceCents: E.insuranceCents,
      rentCents: 0,
      repairsCents: E.repairsCents,
      utilitiesCents: E.utilitiesCents,
      otherCents: 0,
      directRepairsCents: 0,
      carryoverOperatingCents: 0,
      carryoverDepreciationCents: 0,
      depreciation: { basisCents: E.basisCents, landCents: E.landCents, firstUsed: E.firstUsed },
    };
    const full = form8829(input, E.officeSqft, E.homeSqft, E.profitCents, E.year);
    assert.equal(full.lines.find((l) => l.line === "27").amount, E.operatingCents);
    assert.equal(full.depreciationCents, E.depreciationCents);
    assert.equal(full.line36Cents, E.line30Cents);
    // The simplified method: 200 sq ft × $5, all 12 months.
    assert.equal(E.officeSqft * 500, E.simplifiedCents);
    const thin = form8829(input, E.officeSqft, E.homeSqft, E.thinProfitCents, E.year);
    assert.equal(thin.line36Cents, E.thinLine30Cents);
    assert.equal(thin.carryoverOperatingCents + thin.carryoverDepreciationCents, E.thinCarryCents);
  });

  test("the page shows them", () => {
    const page = html();
    for (const c of [E.operatingCents, E.depreciationCents, E.line30Cents, E.thinCarryCents])
      assert.ok(page.includes(usd(c)), usd(c));
    assert.match(page, /The regular method: Form 8829/);
    assert.match(page, /about-form-8829/);
  });
});
