import { test } from "node:test";
import assert from "node:assert/strict";
import { compute, savingsTax, taxFreeInterest, SAMPLE, summaryText } from "./calc.mjs";

test("basic-rate taxpayer: first £1,000 is free, rest at 20%", () => {
  const t = savingsTax(32000, 3200);
  assert.equal(t.psa, 1000);
  assert.equal(t.tax, 440);
});

test("higher-rate taxpayer: £500 allowance, rest at 40%", () => {
  const t = savingsTax(60000, 2000);
  assert.equal(t.psa, 500);
  assert.equal(t.tax, 600);
});

test("additional-rate taxpayer has no allowance and pays 45%", () => {
  const t = savingsTax(150000, 2000);
  assert.equal(t.psa, 0);
  assert.equal(t.tax, 900);
});

test("low earner: starting rate band plus the PSA", () => {
  // other 12,570 -> no PA left, taxable other 0, SRB 5,000 free, then PSA 1,000.
  const t = savingsTax(12570, 7000);
  assert.equal(t.startingUsed, 5000);
  assert.equal(t.psaUsed, 1000);
  assert.equal(t.tax, 200);
});

test("unused personal allowance covers interest first", () => {
  assert.equal(savingsTax(0, 12570).tax, 0);
  const t = savingsTax(0, 20000);
  // 12,570 PA, 5,000 SRB, 1,000 PSA, 1,430 at 20%
  assert.equal(t.tax, 286);
});

test("tax-free interest ceiling is consistent with savingsTax", () => {
  for (const other of [0, 10000, 12570, 15000, 30000, 50270, 60000, 110000, 150000]) {
    const f = taxFreeInterest(other);
    assert.ok(savingsTax(other, f).tax <= 0.01, `other ${other}`);
    assert.ok(savingsTax(other, f + 50).tax > 0, `other ${other}`);
  }
});

test("compute validates input and sample runs", () => {
  assert.ok(compute({ otherIncome: "x", interest: "1" }).errors.length > 0);
  assert.ok(compute({ otherIncome: "1", interest: "-5" }).errors.length > 0);
  const r = compute(SAMPLE);
  assert.deepEqual(r.errors, []);
  assert.equal(r.tax, 440);
  assert.equal(r.netInterest, 2760);
  assert.match(summaryText(r), /Tax due: £440\.00/);
  assert.ok(r.potFree > 0 && r.potFree < 70000);
});

test("zero interest is zero tax", () => {
  const r = compute({ otherIncome: "40000", interest: "", savingsPot: "", aer: "" });
  assert.equal(r.tax, 0);
  assert.equal(r.effective, 0);
});

// Quality audit round 61 (portfolio/quality/audits/2026-11-13-uk-savings-interest-tax-calculator.json).
// Hand figures: tax on (other + interest) minus tax on other alone, 2026/27 GOV.UK bands.
test("over £100,000 the tax counts the personal allowance the interest removes", () => {
  // £100k + £10k: PA 7,570; taxable 102,430 -> 33,432 - 200 PSA relief = 33,232; other alone 27,432.
  assert.equal(savingsTax(100000, 10000).tax, 5800);
  assert.equal(savingsTax(100000, 10000).taperTax, 2000);
  assert.equal(savingsTax(100000, 500).tax, 100);
  assert.equal(savingsTax(120000, 10000).tax, 5271);
  assert.equal(taxFreeInterest(100000), 0);
  // Below the taper nothing changes.
  assert.equal(savingsTax(60000, 2000).taperTax, 0);
});

test("band edges and whole-pound tax-free ceiling", () => {
  assert.equal(savingsTax(49000, 1500).tax, 246); // PSA drops to £500 once taxable income passes 37,700
  assert.equal(savingsTax(124000, 2000).psa, 0); // taxable 125,860 > 125,140: additional rate, no PSA
  assert.equal(taxFreeInterest(0), 18570);
  assert.equal(taxFreeInterest(30000), 1000);
  assert.equal(taxFreeInterest(16000), 2570);
});

test("GOV.UK worked examples", () => {
  assert.equal(savingsTax(16000, 200).tax, 0);
  assert.equal(savingsTax(30000, 1300).tax, 60);
});

// Quality audit 2026-11-13, defects 2 and 3: the PSA cliff was untested and the ISA saving ignored the £20,000 limit.
test("PSA is £1,000 at exactly the top of the basic band and £500 just above it", () => {
  // other 42,570 -> taxable 30,000; interest 7,700 -> taxable total 37,700 (still basic): (7,700 - 1,000) x 20%
  assert.equal(savingsTax(42570, 7700).tax, 1340);
  assert.equal(savingsTax(42570, 7700).psa, 1000);
  // other 60,000 -> taxable 47,430 (higher): (2,000 - 500) x 40% (GOV.UK, "Tax on savings interest")
  assert.equal(savingsTax(60000, 2000).tax, 600);
});

test("ISA saving counts only one year's £20,000 subscription of a larger pot", () => {
  const r = compute(SAMPLE); // pot 70,000 at 4.5%: 900 of the 3,200 interest can move this year
  assert.equal(r.isaMoved, 900);
  assert.equal(r.tax, 440); // (3,200 - 1,000) x 20%
  assert.equal(r.isaSaving, 180); // 440 - (2,300 - 1,000) x 20%
  assert.ok(/save about £180\.00 a year/.test(r.findings[0].title), r.findings[0].title);
  const small = compute({ ...SAMPLE, savingsPot: "15000" });
  assert.equal(small.isaSaving, small.tax);
});
