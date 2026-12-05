import { test } from "node:test";
import assert from "node:assert/strict";
import { compute, SAMPLE, SECTORS, summaryText } from "./calc.mjs";

const base = { ...SAMPLE };

test("sample is a limited cost trader at 16.5% and standard wins or loses by the arithmetic", () => {
  const r = compute(base);
  assert.deepEqual(r.errors, []);
  assert.equal(r.isLct, true);
  assert.equal(r.frsRate, 16.5);
  assert.equal(r.grossTurnover, 72000);
  assert.equal(r.frsPayable, 11880);
  assert.equal(r.outputVat, 12000);
  assert.equal(r.inputVat, 860); // (300 + 4000) * 20%
  assert.equal(r.stdNet, 11140);
  assert.equal(r.better, "standard");
});

test("a goods-heavy business above 2% uses the sector rate", () => {
  const r = compute({ ...base, goodsSpend: "5000" });
  assert.equal(r.isLct, false);
  assert.equal(r.frsRate, 14.5);
});

test("first-year discount takes 1 point off the sector rate and off the limited cost rate (SI 2017/295: 15.5%)", () => {
  assert.equal(compute({ ...base, goodsSpend: "5000", firstYear: "yes" }).frsRate, 13.5);
  assert.equal(compute({ ...base, firstYear: "yes" }).frsRate, 15.5);
});

// Quality audit 2026-11-13 (round 67): a first-year limited cost trader on £60k ex VAT pays
// 15.5% x £72,000 = £11,160 against standard £12,000 - £260 = £11,740, so the scheme wins by £580.
test("first-year limited cost trader: verdict uses 15.5%", () => {
  const r = compute({ sector: "6", turnover: "60000", goodsSpend: "300", otherPurchases: "1000", capitalSpend: "0", firstYear: "yes" });
  assert.equal(r.frsNet, 11160);
  assert.equal(r.stdNet, 11740);
  assert.equal(r.better, "frs");
  assert.equal(r.saving, 580);
});

test("catering and the catch-all sector are in the list", () => {
  assert.equal(SECTORS.find((s) => /^Catering services/.test(s.label)).rate, 12.5);
  assert.equal(SECTORS.find((s) => /^Any other activity/.test(s.label)).rate, 12);
  assert.equal(SECTORS[6].label, "Computer and IT consultancy or data processing");
});

test("under £1,000 goods is limited cost even above 2% of a small turnover", () => {
  const r = compute({ ...base, turnover: "10000", goodsSpend: "400" }); // 480 inc VAT, 4% of 12,000
  assert.equal(r.isLct, true);
});

test("capital asset of £2,000+ inc VAT is reclaimable under the scheme", () => {
  const r = compute({ ...base, capitalSpend: "2000" });
  assert.equal(r.capitalReclaim, 400);
  assert.equal(r.frsNet, 11480);
  assert.equal(compute({ ...base, capitalSpend: "1000" }).capitalReclaim, 0);
});

test("join and leave limits are flagged", () => {
  assert.ok(compute({ ...base, turnover: "160000" }).findings.some((f) => /cannot join/.test(f.title)));
  assert.ok(!compute({ ...base, turnover: "149000" }).findings.some((f) => /cannot join/.test(f.title)));
});

test("flat rate wins for a low-cost retailer of food", () => {
  const retail = SECTORS.find((s) => /Retailing food/.test(s.label));
  const r = compute({ ...base, sector: retail.id, goodsSpend: "3000", otherPurchases: "0" });
  assert.equal(r.better, "frs");
});

test("bad input is rejected", () => {
  assert.ok(compute({ ...base, turnover: "" }).errors.length);
  assert.ok(compute({ ...base, sector: "" }).errors.length);
  assert.ok(compute({ ...base, goodsSpend: "-1" }).errors.length);
});

test("summary text carries the disclaimer", () => {
  assert.match(summaryText(compute(base)), /Not tax advice/);
});

// Quality audit 2026-11-13, defect 2: a business over the £230,000 leave limit was told
// "Flat Rate Scheme wins" in the headline. Retail food at £200,000 ex VAT is £240,000 inc VAT.
test("over the £230,000 leave limit the headline says the scheme is not open, even when it would win", () => {
  const retail = SECTORS.find((s) => /Retailing food/.test(s.label));
  const r = compute({ ...base, sector: retail.id, turnover: "200000", goodsSpend: "50000", otherPurchases: "0" });
  assert.equal(r.grossTurnover, 240000);
  assert.equal(r.better, "frs");
  assert.equal(r.scheme, "must-leave");
  assert.doesNotMatch(r.headline, /^Flat Rate Scheme wins/);
  assert.match(r.headline, /not open to you/);
  assert.match(summaryText(r), /not open to you/);
  assert.ok(!r.findings.some((f) => /more in your pocket than standard/.test(f.title)));
  assert.ok(r.findings.some((f) => /£191,500/.test(f.title)));
});

test("between the join and leave limits the verdict is for existing members only", () => {
  const r = compute({ ...base, turnover: "170000" }); // £204,000 inc VAT
  assert.equal(r.scheme, "members-only");
  assert.match(r.headline, /^Only if you are already on the scheme/);
  assert.equal(compute({ ...base, turnover: "150000" }).scheme, "open");
  assert.equal(compute({ ...base, turnover: "150000.01" }).scheme, "members-only");
});

test("leave limit boundary: £230,000.00 inc VAT stays, a penny over must leave", () => {
  assert.equal(compute({ ...base, turnover: "191666.67" }).grossTurnover, 230000);
  assert.equal(compute({ ...base, turnover: "191666.67" }).scheme, "members-only");
  assert.equal(compute({ ...base, turnover: "191667" }).scheme, "must-leave");
});

// Audit defect 3: the limited cost and capital boundaries had no test. GOV.UK: limited cost if
// relevant goods are "less than 2% of your turnover" or "more than 2% but less than £1,000 a year";
// capital assets reclaimable at "£2,000 or more including VAT".
test("2% limited cost boundary: exactly 2% is not limited cost, just under is", () => {
  assert.equal(compute({ ...base, turnover: "100000", goodsSpend: "2000" }).isLct, false); // 2,400 of 120,000
  assert.equal(compute({ ...base, turnover: "100000", goodsSpend: "1999" }).isLct, true);
});

test("£1,000 limited cost floor: exactly £1,000 inc VAT is not limited cost, just under is", () => {
  assert.equal(compute({ ...base, turnover: "10000", goodsSpend: "833.34" }).isLct, false); // 1,000.01 inc VAT
  assert.equal(compute({ ...base, turnover: "10000", goodsSpend: "833" }).isLct, true); // 999.60 inc VAT
});

test("capital reclaim boundary at £2,000 including VAT", () => {
  assert.equal(compute({ ...base, capitalSpend: "1666.67" }).capitalReclaim, 333.33); // 2,000.00 inc VAT
  assert.equal(compute({ ...base, capitalSpend: "1666" }).capitalReclaim, 0); // 1,999.20 inc VAT
});

test("sector rates match the GOV.UK flat rate table (spot check)", () => {
  const rate = (re) => SECTORS.find((s) => re.test(s.label)).rate;
  assert.equal(rate(/^Lawyer/), 14.5);
  assert.equal(rate(/^Labour-only building/), 14.5);
  assert.equal(rate(/^Management consultancy/), 14);
  assert.equal(rate(/^General building/), 9.5);
  assert.equal(rate(/^Hairdressing/), 13);
  assert.equal(rate(/^Pubs/), 6.5);
  assert.equal(rate(/^Post offices/), 5);
  assert.equal(rate(/^Retailing food/), 4);
  assert.equal(rate(/^Accountancy/), 14.5);
  assert.equal(rate(/^Wholesaling food/), 7.5);
});
