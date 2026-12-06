import { test } from "node:test";
import assert from "node:assert/strict";
import { value, factors, sampleText, reportCsv, money, multiple, pct, TYPES } from "./calc.mjs";

const base = { type: "ecommerce", revenue: 500000, sde: 100000, growth: 10, monthlyChurn: 2, topShare: 20, ownerHours: 30, ageMonths: 30, sellingFeePct: 10 };

test("neutral profile lands on the base multiple", () => {
  const r = value({ ...base, growth: 10, topShare: 20, ownerHours: 30, ageMonths: 30 });
  // growth 0, concentration 0, owner -0.2, age 0
  assert.ok(Math.abs(r.sdeMult - (TYPES.ecommerce.sde - 0.2)) < 1e-9);
  assert.equal(Math.round(r.mid), Math.round(100000 * r.sdeMult));
});

test("range brackets the midpoint symmetrically and net applies the fee", () => {
  const r = value(base);
  assert.ok(r.low < r.mid && r.mid < r.high);
  assert.ok(Math.abs((r.high - r.mid) - (r.mid - r.low)) < 1e-6);
  assert.ok(Math.abs(r.netMid - r.mid * 0.9) < 1e-6);
});

test("better fundamentals raise the value", () => {
  const weak = value({ ...base, growth: -20, topShare: 60, ownerHours: 50, ageMonths: 6 });
  const strong = value({ ...base, growth: 60, topShare: 5, ownerHours: 5, ageMonths: 60 });
  assert.ok(strong.mid > weak.mid * 1.5);
});

test("multiple never falls below the floor", () => {
  const r = value({ ...base, type: "agency", growth: -50, topShare: 90, ownerHours: 80, ageMonths: 1 });
  assert.equal(r.sdeMult, 0.8);
});

test("SaaS uses churn and blends SDE and ARR methods", () => {
  const r = value({ ...base, type: "saas", mrr: 20000 });
  assert.ok(r.factors.some((f) => f.key === "churn"));
  assert.ok(r.arrValue && r.sdeValue);
  assert.ok(Math.abs(r.mid - (r.arrValue + r.sdeValue) / 2) < 1e-6);
  assert.ok(value({ ...base, type: "saas", mrr: 20000, monthlyChurn: 8 }).mid < value({ ...base, type: "saas", mrr: 20000, monthlyChurn: 1 }).mid);
});

test("non-SaaS types have no churn factor and ignore MRR", () => {
  const r = value({ ...base, mrr: 20000 });
  assert.ok(!r.factors.some((f) => f.key === "churn"));
  assert.equal(r.arrValue, null);
});

test("levers list only penalised factors, largest first, with correct dollar gain", () => {
  const r = value({ ...base, topShare: 60, ownerHours: 50 });
  assert.deepEqual(r.levers.map((l) => l.key).slice(0, 2), ["concentration", "owner"]);
  assert.equal(r.levers[0].valueGain, Math.round(0.7 * base.sde));
  assert.ok(r.levers.every((l) => l.valueGain > 0));
});

test("SaaS with no earnings falls back to ARR; nothing to price errors", () => {
  const r = value({ ...base, type: "saas", sde: 0, mrr: 10000, revenue: 120000 });
  assert.equal(r.sdeValue, null);
  assert.ok(r.arrValue > 0);
  assert.match(value({ ...base, sde: 0 }).error, /no earnings/);
});

test("input validation", () => {
  assert.match(value({ ...base, revenue: NaN }).error, /revenue/);
  assert.match(value({ ...base, sde: NaN }).error, /profit/);
  assert.match(value({ ...base, sde: 600000 }).error, /larger than revenue/);
  assert.match(value({ ...base, topShare: 120 }).error, /0 and 100/);
  assert.match(value({ ...base, sellingFeePct: 80 }).error, /fee/);
  assert.match(value({ ...base, type: "nope" }).error, /type/);
  assert.match(value({ ...base, growth: "x" }).error, /growth/);
});

test("findings flag concentration, owner load, churn and youth", () => {
  const r = value({ ...base, type: "saas", mrr: 5000, monthlyChurn: 7, topShare: 45, ownerHours: 50, ageMonths: 6, growth: -20 });
  const titles = r.findings.map((f) => f.title).join("|");
  for (const s of [/Concentration/, /Owner dependence/, /Under a year/, /Churn/, /Shrinking/, /not an appraisal/]) assert.match(titles, s);
});

test("buyer payback is price over SDE", () => {
  const r = value(base);
  assert.ok(Math.abs(r.buyerPaybackYears - r.mid / base.sde) < 1e-9);
  // Dead outputs removed (audit 2026-11-13): nothing on the page read them.
  for (const k of ["askingHint", "revenueMult", "buyerAnnualReturn"]) assert.equal(k in r, false);
});

test("factor bands at boundaries", () => {
  const f = (o) => Object.fromEntries(factors({ type: "saas", growth: 10, monthlyChurn: 2, topShare: 20, ownerHours: 30, ageMonths: 30, ...o }).map((x) => [x.key, x.delta]));
  assert.equal(f({ growth: 50 }).growth, 0.6);
  assert.equal(f({ growth: 49.9 }).growth, 0.3);
  assert.equal(f({ monthlyChurn: 3 }).churn, -0.3);
  assert.equal(f({ topShare: 15 }).concentration, 0);
  assert.equal(f({ ownerHours: 10 }).owner, 0.1);
  assert.equal(f({ ageMonths: 36 }).age, 0.2);
});

test("sample, csv and formatters", () => {
  const r = value(sampleText());
  assert.ok(!r.error && r.mid > 100000);
  const csv = reportCsv(r);
  assert.match(csv, /^metric,value\n/);
  assert.match(csv, /value_mid,\d+/);
  assert.match(csv, /factor_growth,/);
  assert.equal(money(1234567), "$1,234,567");
  assert.equal(multiple(3.256), "3.26x");
  assert.equal(pct(0.256), "25.6%");
  assert.equal(money(NaN), "n/a");
});

// Quality audit 2026-11-13 (round 67): a lever's value is the change in the midpoint when
// that factor's penalty is removed, so it averages SDE and ARR and respects the 0.8x floor.
test("SaaS lever value counts both the SDE and the ARR method", () => {
  const r = value({ type: "saas", revenue: 300000, sde: 100000, mrr: 25000, growth: 10, monthlyChurn: 2, topShare: 20, ownerHours: 50, ageMonths: 30 });
  const owner = r.levers.find((l) => l.key === "owner");
  // (0.5 x 100,000 SDE + 0.9 x 0.5 x 300,000 ARR) / 2 methods
  assert.equal(owner.valueGain, 92500);
});

test("a lever at the 0.8x floor reports only the value it actually adds", () => {
  const inp = { type: "agency", revenue: 400000, sde: 100000, growth: -20, topShare: 60, ownerHours: 60, ageMonths: 6 };
  const r = value(inp);
  assert.equal(r.sdeMult, 0.8);
  for (const l of r.levers) {
    const f = r.factors.find((x) => x.key === l.key);
    const base = 2.0 + r.factors.reduce((s, x) => s + (x === f ? 0 : x.delta), 0);
    assert.equal(l.valueGain, Math.round(100000 * Math.max(0.8, base) - r.mid));
  }
  assert.equal(r.levers.find((l) => l.key === "concentration").valueGain, 0);
});

// Quality fix 2026-12-02: absolute values for whole cases, worked by hand from the
// documented method, so a changed band constant or ARR scale fails a test.
test("full SaaS case pinned to a hand-worked midpoint", () => {
  // The shipped sample: growth 32 (+0.3), churn 2.5 (0), top 12 (+0.1), owner 25 (-0.2), age 40 (+0.2): adj +0.4.
  // SDE 96,000 x (3.3 + 0.4) = 355,200; ARR 240,000 x (2.4 + 0.9 x 0.4) = 662,400; mid = 508,800.
  const r = value(sampleText());
  assert.ok(Math.abs(r.sdeMult - 3.7) < 1e-9);
  assert.ok(Math.abs(r.arrMult - 2.76) < 1e-9);
  assert.equal(Math.round(r.mid), 508800);
  assert.equal(Math.round(r.low), Math.round(508800 * 0.78));
  assert.equal(Math.round(r.netMid), 457920);
});

test("full content case pinned, every band away from neutral", () => {
  // growth -15 (-0.6), top 35 (-0.4), owner 8 (+0.3), age 18 (-0.2): 3.0 - 0.9 = 2.1x on 50,000 = 105,000.
  const r = value({ type: "content", revenue: 80000, sde: 50000, growth: -15, topShare: 35, ownerHours: 8, ageMonths: 18 });
  assert.ok(Math.abs(r.sdeMult - 2.1) < 1e-9);
  assert.equal(Math.round(r.mid), 105000);
  assert.equal(Math.round(r.high), 131250);
});

test("every band edge takes the next band", () => {
  const f = (o) => Object.fromEntries(factors({ type: "saas", growth: 10, monthlyChurn: 2, topShare: 20, ownerHours: 30, ageMonths: 30, ...o }).map((x) => [x.key, x.delta]));
  assert.equal(f({ growth: -10 }).growth, -0.2);
  assert.equal(f({ growth: -10.1 }).growth, -0.6);
  assert.equal(f({ growth: 5 }).growth, 0);
  assert.equal(f({ growth: 25 }).growth, 0.3);
  assert.equal(f({ monthlyChurn: 1.5 }).churn, 0);
  assert.equal(f({ monthlyChurn: 1.4 }).churn, 0.3);
  assert.equal(f({ monthlyChurn: 5 }).churn, -0.6);
  assert.equal(f({ topShare: 14 }).concentration, 0.1);
  assert.equal(f({ topShare: 30 }).concentration, -0.4);
  assert.equal(f({ topShare: 50 }).concentration, -0.7);
  assert.equal(f({ ownerHours: 9 }).owner, 0.3);
  assert.equal(f({ ownerHours: 20 }).owner, -0.2);
  assert.equal(f({ ownerHours: 40 }).owner, -0.5);
  assert.equal(f({ ageMonths: 11 }).age, -0.5);
  assert.equal(f({ ageMonths: 12 }).age, -0.2);
  assert.equal(f({ ageMonths: 24 }).age, 0);
});

test("churn of exactly 5% gets both the heaviest band and the finding", () => {
  const r = value({ ...base, type: "saas", mrr: 20000, monthlyChurn: 5 });
  assert.equal(r.factors.find((f) => f.key === "churn").delta, -0.6);
  assert.ok(r.findings.some((f) => /Churn is above/.test(f.title)));
  assert.ok(!value({ ...base, type: "saas", mrr: 20000, monthlyChurn: 4.9 }).findings.some((f) => /Churn is above/.test(f.title)));
});

test("out-of-range inputs are refused, not rewarded", () => {
  assert.match(value({ ...base, type: "saas", mrr: 20000, monthlyChurn: -50 }).error, /churn/i);
  assert.match(value({ ...base, type: "saas", mrr: 20000, monthlyChurn: NaN }).error, /churn/i);
  assert.match(value({ ...base, ageMonths: -3 }).error, /age/i);
  assert.match(value({ ...base, growth: -150 }).error, /growth/i);
  // Churn does not apply to non-SaaS types, so its range is not checked there.
  assert.equal(value({ ...base, monthlyChurn: -1 }).error, undefined);
});

test("MRR far above trailing revenue is refused", () => {
  // The audit's case: revenue 10,000 with MRR 100,000 priced at $1.29m.
  assert.match(value({ type: "saas", revenue: 10000, sde: 5000, mrr: 100000, growth: 10, monthlyChurn: 2, topShare: 10, ownerHours: 20, ageMonths: 24 }).error, /three times/);
  // A fast grower whose run-rate is up to 3x trailing revenue is still priced.
  assert.equal(value({ ...base, type: "saas", revenue: 100000, sde: 30000, mrr: 25000 }).error, undefined);
});

test("your own base multiples replace the defaults before adjustments", () => {
  const def = value(base);
  const mine = value({ ...base, baseSde: 4 });
  assert.equal(def.baseSource, "default");
  assert.equal(mine.baseSource, "yours");
  assert.ok(Math.abs(mine.sdeMult - def.sdeMult - (4 - 2.6)) < 1e-9);
  const saas = value({ ...base, type: "saas", mrr: 20000, baseArr: 3 });
  assert.equal(saas.arrBase, 3);
  assert.equal(saas.sdeBase, 3.3);
  assert.match(value({ ...base, baseSde: 0.1 }).error, /base SDE multiple/);
  assert.match(value({ ...base, baseSde: NaN }).error, /base SDE multiple/);
  assert.match(reportCsv(mine), /base_sde_multiple,4\nbase_arr_multiple,\nbase_source,yours/);
});
