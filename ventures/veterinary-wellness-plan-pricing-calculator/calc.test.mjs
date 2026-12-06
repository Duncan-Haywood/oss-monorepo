import { test } from "node:test";
import assert from "node:assert/strict";
import { parseServices, memberYear, feeForMargin, analyze, toCsv, EXAMPLE_SHARED } from "./calc.mjs";

const S = [{ name: "Exam", qty: 2, price: 100, cost: 30 }, { name: "Dental", qty: 1, price: 400, cost: 200 }];
const P = { discount: 0.1, use: 1, billingFee: 0.04 };

test("member year: list value, cost, fees and margin on a monthly fee", () => {
  const y = memberYear(S, P, 50);
  assert.equal(y.listValue, 600);
  assert.equal(y.planValue, 540);
  assert.equal(y.fullCost, 260);
  assert.equal(y.collected, 600);
  assert.equal(y.fees, 24);
  assert.equal(y.margin, 600 - 24 - 260);
  assert.equal(y.patientSavings, 0);
});

test("members who use less than the full bundle cost less to serve", () => {
  const y = memberYear(S, { ...P, use: 0.5 }, 50);
  assert.equal(y.cost, 130);
  assert.equal(y.margin, 600 - 24 - 130);
});

test("the fee that targets a margin actually produces that margin", () => {
  for (const target of [0.1, 0.35, 0.5]) {
    const fee = feeForMargin(S, P, target);
    const y = memberYear(S, P, fee);
    assert.ok(Math.abs(y.marginPct - target) < 1e-9, String(target));
  }
});

test("impossible targets return null instead of a negative fee", () => {
  assert.equal(feeForMargin(S, P, 0.96), null);
  assert.equal(feeForMargin(S, P, 0.5), feeForMargin(S, P, 0.5));
  assert.equal(feeForMargin(S, { ...P, billingFee: 0.6 }, 0.5), null);
});

test("service lines parse; bad lines, zero quantity and negatives warn", () => {
  const w = [];
  const r = parseServices("Exam, 2, $70, 28\nbad\nNeg, 1, -5, 2\nZero, 0, 5, 2\n\nDental, 1, 450, 190", w);
  assert.equal(r.length, 2);
  assert.equal(w.length, 3);
  assert.deepEqual(r[0], { name: "Exam", qty: 2, price: 70, cost: 28 });
});

test("the example analyses; sweep margin falls as utilisation rises and break-even use is above the planned use", () => {
  const a = analyze(EXAMPLE_SHARED);
  assert.ok(a.ok);
  assert.ok(Math.abs(a.base.marginPct - 0.35) < 1e-9);
  for (let i = 1; i < a.sweep.length; i++) assert.ok(a.sweep[i].margin < a.sweep[i - 1].margin);
  assert.ok(a.breakEvenUse > 0.85);
  assert.equal(a.ladder.length, 5);
  assert.equal(a.lines.length, 6);
});

test("fixed fee mode uses the typed fee and reports the fee that would hit the target", () => {
  const a = analyze({ ...EXAMPLE_SHARED, feeMode: "fixed", monthlyFee: "40" });
  assert.equal(a.fee, 40);
  assert.ok(a.suggested > 0);
  assert.ok(a.base.marginPct < 0.35);
});

test("cohort: annual margin is per-member margin times members less replacement sign-up spend", () => {
  const a = analyze(EXAMPLE_SHARED);
  assert.equal(a.cohort.churned, 24);
  assert.equal(a.cohort.signupSpend, 24 * 40);
  assert.ok(Math.abs(a.cohort.annualMargin - (a.base.margin * 120 - 960)) < 1e-6);
});

test("invalid inputs are reported, not computed", () => {
  assert.equal(analyze({ ...EXAMPLE_SHARED, discountPct: "150" }).ok, false);
  assert.equal(analyze({ ...EXAMPLE_SHARED, services: "" }).ok, false);
  assert.equal(analyze({ ...EXAMPLE_SHARED, feeMode: "fixed", monthlyFee: "abc" }).ok, false);
  assert.equal(analyze({ ...EXAMPLE_SHARED, billingFeePct: "50", targetMarginPct: "60" }).ok, false);
});

test("csv has service rows, a blank line and a summary", () => {
  const lines = toCsv(analyze(EXAMPLE_SHARED)).trim().split("\n");
  assert.equal(lines.length, 1 + 6 + 1 + 1 + 1);
});

// Quality audit 2026-11-12 (portfolio/quality/audits/2026-11-12-veterinary-wellness-plan-pricing-calculator.json):
// the plan discount changed nothing and no test pinned a concrete number.
test("the example's fee, margin, break-even and cohort match a hand calculation", () => {
  // list 950, full cost 370, cost at 85% use 314.5; fee = 314.5 / (1 - 0.035 - 0.35) / 12
  const a = analyze(EXAMPLE_SHARED);
  assert.ok(Math.abs(a.fee - 42.6152) < 1e-4);
  assert.ok(Math.abs(a.base.margin - 178.9837) < 1e-4);
  assert.ok(Math.abs(a.breakEvenUse - 1.33374) < 1e-5);
  assert.ok(Math.abs(a.cohort.annualMargin - 20518.0488) < 1e-3);
  assert.ok(Math.abs(a.base.patientSavings - (950 * 0.85 - a.fee * 12)) < 1e-9);
  assert.ok(Math.abs(a.base.alaCarteMargin - (950 * 0.85 * (1 - 0.035) - 314.5)) < 1e-9);
});

test("a fee far from the entered plan discount is flagged with the fee that would match it", () => {
  const a = analyze(EXAMPLE_SHARED);
  assert.ok(Math.abs(a.discountFee - 950 * 0.85 / 12) < 1e-9);
  assert.ok(Math.abs(a.impliedDiscount - (1 - a.fee * 12 / 950)) < 1e-9);
  assert.ok(a.warnings.some((w) => /not the 15% plan discount/.test(w) && w.includes("$67.29")), a.warnings.join(" | "));
  // a fixed fee at the discount raises no such warning
  const b = analyze({ ...EXAMPLE_SHARED, feeMode: "fixed", monthlyFee: String(950 * 0.85 / 12) });
  assert.ok(!b.warnings.some((w) => /plan discount you entered/.test(w)));
});

test("zero use is flagged instead of a silent $0 fee", () => {
  const a = analyze({ ...EXAMPLE_SHARED, usePct: "0" });
  assert.ok(a.warnings.some((w) => /\$0/.test(w)));
});

// Quality audit 2026-11-12, defects 5 and 6: a la carte margin ignored card fees; cost above list and "1,200" gave no hint.
test("a la carte margin is after the same card fees as the plan margin", () => {
  const y = memberYear(S, P, 50);
  assert.equal(y.alaCarteMargin, 600 * 0.96 - 260); // 316, not 340
  const a = analyze(EXAMPLE_SHARED);
  assert.ok(Math.abs(a.base.alaCarteMargin - 464.7375) < 1e-6);
});

test("cost above list price warns; a thousands comma says why the line was skipped", () => {
  const w = [];
  const r = parseServices("Surgery, 1, 200, 350\nDental, 1, 1,200, 400", w);
  assert.equal(r.length, 1);
  assert.ok(w.some((x) => /above the list price/.test(x)), w.join(" | "));
  assert.ok(w.some((x) => /without thousands commas/.test(x)), w.join(" | "));
  const ok = [];
  parseServices("Exam, 2, 70, 28", ok);
  assert.equal(ok.length, 0);
});
