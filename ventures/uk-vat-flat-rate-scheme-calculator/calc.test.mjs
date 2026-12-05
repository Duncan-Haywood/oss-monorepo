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

// Quality audit 2026-11-13, defect 2: over the £230,000 leave limit the headline said the scheme "wins".
// Retail food at 4%, £200,000 ex VAT (£240,000 inc VAT), goods £10,000 (£12,000 inc VAT, 5% of turnover so not LCT):
// FRS 4% x £240,000 = £9,600; standard £40,000 - £2,000 = £38,000; the scheme would "win" by £28,400 if it were available.
const retailFood = () => SECTORS.find((s) => /Retailing food/.test(s.label)).id;
test("over the £230,000 leave limit the verdict says the scheme is not available", () => {
  const r = compute({ sector: retailFood(), turnover: "200000", goodsSpend: "10000", otherPurchases: "0", capitalSpend: "0", firstYear: "no" });
  assert.equal(r.grossTurnover, 240000);
  assert.equal(r.eligibility, "must-leave");
  assert.equal(r.saving, 28400);
  assert.match(r.headline, /not available/);
  assert.doesNotMatch(r.headline, /wins/);
  assert.match(summaryText(r), /not available/);
  assert.ok(r.findings.some((f) => /£191,500/.test(f.title)));
  assert.ok(!r.findings.some((f) => f.severity === "high" && /more in your pocket/.test(f.title)));
});

test("between the joining and leave limits: cannot join, a member may stay", () => {
  // £170,000 ex VAT = £204,000 inc VAT: over £150,000, under £230,000. FRS 4% = £8,160; standard £34,000 - £2,000 = £32,000.
  const r = compute({ sector: retailFood(), turnover: "170000", goodsSpend: "10000", otherPurchases: "0", capitalSpend: "0", firstYear: "no" });
  assert.equal(r.eligibility, "cannot-join");
  assert.equal(r.saving, 23840);
  assert.match(r.headline, /cannot join; a current member would be £23,840\.00 a year better off staying/);
  // £230,000 inc VAT exactly has not "passed" the limit.
  assert.equal(compute({ ...base, turnover: "191666.67" }).eligibility, "cannot-join");
  assert.equal(compute({ ...base, turnover: "150000" }).eligibility, "ok");
});

test("boundaries follow VAT Notice 733: 'less than' 2% and £1,000; capital 'of £2,000 or more'", () => {
  // £100,000 ex VAT = £120,000 inc; 2% = £2,400; goods £2,000 = £2,400 inc VAT: not less than, so not LCT.
  assert.equal(compute({ ...base, turnover: "100000", goodsSpend: "2000" }).isLct, false);
  assert.equal(compute({ ...base, turnover: "100000", goodsSpend: "1999" }).isLct, true);
  // £1,000 inc VAT exactly on a small turnover (2% of £12,000 = £240): not under £1,000, so not LCT.
  assert.equal(compute({ ...base, turnover: "10000", goodsSpend: "833.34" }).isLct, false);
  // A capital asset of exactly £2,000 inc VAT is reclaimable.
  assert.equal(compute({ ...base, capitalSpend: "1666.67" }).capitalReclaim, 333.33);
});

test("sector rates spot-checked against the HMRC flat rate table (VAT Notice 733, s. 4.2)", () => {
  const rate = (re) => SECTORS.find((s) => re.test(s.label)).rate;
  assert.equal(rate(/^Accountancy/), 14.5);
  assert.equal(rate(/^General building/), 9.5);
  assert.equal(rate(/^Labour-only/), 14.5);
  assert.equal(rate(/^Management consultancy/), 14);
  assert.equal(rate(/^Hairdressing/), 13);
  assert.equal(rate(/^Pubs/), 6.5);
  assert.equal(rate(/^Post offices/), 5);
});

test("the result says the limited cost test is per VAT return, not annual", () => {
  const ob = compute(base).obligations.find((o) => /Limited cost trader/.test(o.title));
  assert.match(ob.why, /£250 of goods a quarter/);
  assert.match(ob.why, /vehicle parts/);
});
