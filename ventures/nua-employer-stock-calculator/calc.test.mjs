import { test } from "node:test";
import assert from "node:assert/strict";
import { compute, scenario, parse, SAMPLE, sweep, summaryText, sweepCsv } from "./calc.mjs";

const base = { ...SAMPLE };
const raw = (o = {}) => ({ ...base, ...o });

test("NUA is value minus basis and the basis is taxed as ordinary income now", () => {
  const { input } = parse(raw());
  const s = scenario(input);
  assert.equal(s.nua, 400000);
  // age 56, separated at 55+: no 10% additional tax. 100000 * 32%
  assert.equal(s.penaltyApplies, false);
  assert.equal(s.taxNow, 32000);
});

test("under 59.5 without the separation-at-55 exception adds the 10% tax on the basis", () => {
  const a = scenario(parse(raw({ age: 50, separatedAt55: "no" })).input);
  assert.equal(a.penaltyApplies, true);
  assert.equal(a.taxNow, 42000);
  const b = scenario(parse(raw({ age: 50, separatedAt55: "yes" })).input);
  assert.equal(b.penaltyApplies, true, "separation at 55 cannot apply to someone who is 50");
  const c = scenario(parse(raw({ age: 60, separatedAt55: "no" })).input);
  assert.equal(c.penaltyApplies, false);
});

test("zero growth, zero years: NUA net equals value minus tax now minus capital-gains tax on the NUA", () => {
  const s = scenario(parse(raw({ growthPct: 0, years: 0, taxFundPct: 0 })).input);
  assert.equal(s.finalValue, 500000);
  assert.equal(s.saleTax, 60000); // 400000 * 15%
  assert.equal(s.nuaNet, 500000 - 32000 - 60000);
  // Withdrawn from an IRA at 56: the separation-at-55 exception does not reach
  // IRAs (IRC 72(t)(3)(A)), so 10% more: 500000 * (1 - 24% - 0 state - 10%).
  assert.equal(s.iraPenaltyApplies, true);
  assert.equal(s.iraNet, 500000 * 0.66);
  assert.ok(s.advantage > 0);
});

test("growth within a year is taxed as ordinary income, after a year as long term", () => {
  const short = scenario(parse(raw({ years: 1, growthPct: 10 })).input);
  const long = scenario(parse(raw({ years: 2, growthPct: 10 })).input);
  // 1 year is not "more than a year": growth taxed at ordinary 32%
  assert.equal(short.saleTax, round(400000 * 0.15 + 50000 * 0.32));
  assert.equal(long.saleTax, round(400000 * 0.15 + (500000 * 1.21 - 500000) * 0.15));
});
function round(n) { return Math.round(n * 100) / 100; }

test("a high basis share and a thin rate gap make the rollover win and say so", () => {
  const r = compute(raw({ basis: 450000, ordinaryPct: 35, ltcgPct: 20, retirementPct: 22, growthPct: 0, years: 0 }));
  assert.ok(r.s.advantage < 0);
  assert.ok(r.findings.some((f) => f.severity === "high" && /rollover leaves you ahead/.test(f.title)));
  assert.ok(r.findings.some((f) => /Cost basis is 90%/.test(f.title)));
});

test("not a lump sum is flagged as losing NUA treatment", () => {
  const r = compute(raw({ lumpSum: "no" }));
  assert.ok(r.findings.some((f) => f.severity === "high" && /lump-sum/.test(f.title)));
});

test("bad input and basis above value produce errors, not numbers", () => {
  assert.ok(compute(raw({ value: "abc" })).errors.length);
  assert.ok(compute(raw({ age: 5 })).errors.length);
  const r = compute(raw({ basis: 600000 }));
  assert.match(r.errors[0], /no net unrealized appreciation/);
});

test("sweep covers six basis shares and the advantage falls as basis rises", () => {
  const sw = sweep(parse(raw()).input);
  assert.equal(sw.length, 6);
  for (let k = 1; k < sw.length; k++) assert.ok(sw[k].advantage <= sw[k - 1].advantage);
});

test("summary and csv render", () => {
  const r = compute(raw());
  assert.match(summaryText(r), /Difference \(NUA minus rollover\)/);
  assert.equal(sweepCsv(r).trim().split("\n").length, 7);
});

// Quality audit 2026-11-30 (portfolio/quality/audits/2026-11-30-nua-employer-stock-calculator.json).
test("a falling stock taxes only the NUA actually realized (Treas. Reg. 1.402(a)-1(b))", () => {
  const s = scenario(parse(raw({ growthPct: -10, years: 5, taxFundPct: 0 })).input);
  // 500000 * 0.9^5 = 295245; gain over the 100000 basis = 195245, all NUA, at 15%.
  assert.equal(s.finalValue, 295245);
  assert.equal(s.saleTax, 29286.75);
  assert.equal(s.nuaNet, 295245 - 29286.75 - 32000);
  // Below basis: no gain to tax (the loss itself is not credited).
  const deep = scenario(parse(raw({ growthPct: -50, years: 3, taxFundPct: 0 })).input);
  assert.equal(deep.saleTax, 0);
});

test("the IRA side carries the 10% only while the withdrawal is before 59.5", () => {
  const early = scenario(parse(raw({ years: 3 })).input); // withdrawn at 59
  const late = scenario(parse(raw({ years: 4 })).input); // withdrawn at 60
  assert.equal(early.iraPenaltyApplies, true);
  assert.equal(late.iraPenaltyApplies, false);
});

test("state tax and a separate tax-fund rate change the answer exactly", () => {
  const s = scenario(parse(raw({ statePct: 5, growthPct: 0, taxFundPct: 2, years: 10 })).input);
  // tax now = 100000 * (32% + 5%) = 37000, grown at 2% for 10 years
  assert.equal(s.taxNow, 37000);
  assert.equal(s.taxNowAtHorizon, Math.round(37000 * 1.02 ** 10 * 100) / 100);
  // IRA at 66: 500000 * (1 - 24% - 5%)
  assert.equal(s.iraNet, 355000);
});

test("out-of-range optional rates are refused, blanks take the default", () => {
  assert.ok(compute(raw({ statePct: -20 })).errors.length > 0);
  assert.ok(compute(raw({ statePct: 150 })).errors.length > 0);
  assert.ok(compute(raw({ growthPct: -150 })).errors.length > 0);
  assert.equal(compute(raw({ statePct: "" })).errors.length, 0);
});
