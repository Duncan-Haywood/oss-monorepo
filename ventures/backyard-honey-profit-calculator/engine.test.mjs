import test from "node:test";
import assert from "node:assert/strict";
import { computeHoney, summarize, money, pct } from "./engine.mjs";

const close = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);

test("defaults: 10 hives at 50 lb with 10% lost is 450 lb sold and a 1745 cash cost", () => {
  const r = computeHoney();
  close(r.lbsHarvest, 500);
  close(r.lbsSold, 450);
  close(r.costYear, 1745);
  close(r.hoursYear, 200);
  assert.equal(money(r.costPerLb), "$3.88");
  assert.equal(money(r.profitPerHour), "$13.78");
  assert.equal(money(r.wagePrice), "$12.77");
  assert.equal(r.biggest.key, "jars");
});

test("the wage price leaves exactly the wage; the cash price leaves zero margin", () => {
  const r = computeHoney();
  close(computeHoney({ price: r.wagePrice }).afterWageYear, 0, 1e-6);
  close(computeHoney({ price: r.breakevenPrice }).marginYear, 0, 1e-6);
});

test("a poor crop and a bad winter both raise the price needed", () => {
  const base = computeHoney();
  assert.ok(computeHoney({ yieldLbs: 25 }).wagePrice > base.wagePrice);
  assert.ok(computeHoney({ winterLossPct: 60 }).wagePrice > base.wagePrice);
  assert.ok(computeHoney({ lossPct: 30 }).costPerLb > base.costPerLb);
});

test("a bad year loses money and says so", () => {
  const r = computeHoney({ price: 8, yieldLbs: 25, winterLossPct: 50, lossPct: 15 });
  assert.ok(r.afterWageYear < 0);
  assert.equal(summarize(r).status, "warn");
  assert.match(summarize(r).text, /a loss of/);
});

test("scenarios mark exactly one current row", () => {
  const r = computeHoney();
  for (const k of ["priceScenarios", "yieldScenarios", "winterScenarios"]) assert.equal(r[k].filter((s) => s.current).length, 1, k);
});

test("winter-loss scenarios never exceed 100%", () => {
  for (const s of computeHoney({ winterLossPct: 90 }).winterScenarios) assert.ok(s.winterLossPct <= 100);
});

test("bad input is named, not silently zeroed", () => {
  assert.throws(() => computeHoney({ hives: 0 }), /Hives/);
  assert.throws(() => computeHoney({ yieldLbs: 0 }), /Honey per hive/);
  assert.throws(() => computeHoney({ winterLossPct: 101 }), /100%/);
  assert.throws(() => computeHoney({ lossPct: 100 }), /under 100/);
  assert.throws(() => computeHoney({ hoursPerHive: 0 }), /Hours per hive/);
  assert.throws(() => computeHoney({ price: "abc" }), /Selling price/);
});

test("formatters", () => {
  assert.equal(money(-5), "-$5.00");
  assert.equal(pct(5), "5.0%");
});

// Quality audit 2026-12-03 (round 137): the scenario tables users read had no value tests;
// three seeded bugs in them survived. Values recomputed by hand from the defaults.
test("scenario tables carry hand-checked values", () => {
  const r = computeHoney();
  const p8 = r.priceScenarios.find((s) => s.factor === 0.8);
  assert.equal(money(p8.price), "$8.00");
  assert.equal(money(p8.marginYear), "$1,855.00"); // 450 lb x $8 - $1,745
  assert.equal(money(p8.afterWageYear), "-$2,145.00"); // 1,855 - 200 h x $20
  assert.equal(money(p8.profitPerHour), "$9.28"); // 1,855 / 200 h
  const y20 = r.yieldScenarios.find((s) => s.factor === 0.4);
  close(y20.yieldLbs, 20);
  assert.equal(money(y20.costPerLb), "$8.04"); // (450 + 400 + 250 + 198 + 150) / 180 lb
  const w40 = r.winterScenarios.find((s) => s.factor === 1.6);
  close(w40.winterLossPct, 40);
  assert.equal(money(w40.costPerLb), "$4.48"); // (720 + 400 + 250 + 495 + 150) / 450 lb
  assert.equal(pct(r.biggestShare * 100), "28.4%"); // jars 495 / 1,745
});

test("no cash costs: the summary does not name a largest line at 0%", () => {
  const r = computeHoney({ jarCost: 0, treatCost: 0, equipYear: 0, otherYear: 0, winterLossPct: 0 });
  assert.equal(r.biggestShare, null);
  assert.doesNotMatch(summarize(r).text, /largest cash line/);
  assert.match(summarize(r).text, /no cash costs/);
});

test("hives must be a whole number", () => {
  assert.throws(() => computeHoney({ hives: 2.5 }), /whole number/);
});
