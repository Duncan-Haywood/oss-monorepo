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

// Quality audit round 61, defect 3: the ISA saving ignored the £20,000 yearly
// subscription limit. Hand figures, 2026/27 GOV.UK bands.
test("ISA saving is capped by the £20,000 yearly subscription limit", () => {
  // Higher rate, £60,000 other, £200,000 at 4.5% = £9,000 interest, tax 3,400.
  // Tax-free pot 500 / 0.045 = 11,111.11; move 20,000 -> £900 less interest at 40% = £360.
  const r = compute({ otherIncome: "60000", interest: "9000", savingsPot: "200000", aer: "4.5" });
  assert.equal(r.tax, 3400);
  assert.equal(r.isaMove, 20000);
  assert.equal(r.isaSaving, 360);
  assert.ok(r.isaLeftTaxable > 168000 && r.isaLeftTaxable < 169000);
  assert.ok(r.findings.some((f) => /stays taxable until next year/.test(f.title)));
  assert.ok(!r.findings.some((f) => /same money in a cash ISA/.test(f.title)));
  // Sample: basic rate, £70,000 at 4.5%; tax-free pot 22,222.22, move 20,000 -> £900 at 20% = £180.
  const s = compute(SAMPLE);
  assert.equal(s.isaSaving, 180);
  assert.match(summaryText(s), /move £20,000\.00 this tax year to save about £180\.00/);
});

test("ISA saving when the taxable part fits in one year, and without a pot", () => {
  // £32,000 other, £30,000 at 5% = £1,500, tax 100; tax-free pot 20,000; move 10,000 -> all £500 taxable gone.
  const r = compute({ otherIncome: "32000", interest: "1500", savingsPot: "30000", aer: "5" });
  assert.equal(r.tax, 100);
  assert.equal(r.isaMove, 10000);
  assert.equal(r.isaSaving, 100);
  assert.equal(r.isaLeftTaxable, 0);
  // No pot or rate: no invented saving.
  const n = compute({ otherIncome: "60000", interest: "2000", savingsPot: "", aer: "" });
  assert.equal(n.isaSaving, null);
  assert.ok(n.findings.some((f) => /Enter your savings total and rate/.test(f.title)));
});

test("ISA saving in the £100,000 taper counts the allowance it gives back", () => {
  // £100,000 other, £10,000 interest on £200,000 at 5%: tax 5,800. Move 20,000 -> £1,000 less interest.
  // savingsTax(100000, 9000) = 5,200 by hand (PA 8,070; 0.4 x 8,500 + 0.4 x 4,500 taper), so saving 600.
  const r = compute({ otherIncome: "100000", interest: "10000", savingsPot: "200000", aer: "5" });
  assert.equal(r.tax, 5800);
  assert.equal(r.isaSaving, 600);
});
