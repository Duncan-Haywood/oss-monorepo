import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { compute, continuationCsv, changeOrderCsv, summaryText, sampleLog, SAMPLE_SETTINGS, extendCents, parseQuantity, parseUnitPrice, formatQuantity, formatUnitPrice } from "./unitprice.mjs";
import * as colog from "./colog.mjs";

const HEAD = "Item,Description,Unit,Unit price,Contract quantity,Previous quantity,This period quantity";
const log = (...rows) => [HEAD, ...rows].join("\n");

test("sample: every figure matches a hand calculation", () => {
  const r = compute(sampleLog(), SAMPLE_SETTINGS);
  assert.deepEqual(r.errors, []);
  const [mob, exc, pipe, cb, base, curb] = r.lines;
  assert.deepEqual([mob.scheduled, mob.period, mob.completed, mob.balance], [1850000, 0, 1850000, 0]);
  // 12,400 CY x $6.85 = $84,940; 3,420 x 6.85 = $23,427; 11,570 x 6.85 = $79,254.50.
  assert.deepEqual([exc.scheduled, exc.period, exc.completed, exc.balance], [8494000, 2342700, 7925450, 568550]);
  // 1,860 LF x $62.40 = $116,064; 560 x 62.40 = $34,944.
  assert.deepEqual([pipe.scheduled, pipe.period, pipe.completed], [11606400, 3494400, 10483200]);
  // 15 catch basins against 14: 1 EA over, $3,150; balance goes negative.
  assert.deepEqual([cb.toDateQty, cb.overrunQty, cb.overrunValue, cb.balance], [15000, 1000, 315000, -315000]);
  // 1,873.42 TON x $28.75 = $53,860.825, rounded half away from zero to $53,860.83.
  assert.equal(base.period, 5386083);
  assert.equal(curb.completed, 0);
  const t = r.totals;
  assert.equal(t.scheduled, 49504400);
  assert.equal(t.period, 14058183);
  assert.equal(t.periodRetainage, 1405818);
  assert.equal(t.currentDue, 14058183 - 1405818);
  assert.equal(t.overrunValue, 315000);
  assert.equal(t.forecastChange, 479500); // (13,100 - 12,400) x 6.85
  assert.equal(t.balance, t.scheduled - t.completed);
});

test("the free page rounds exactly as PayApps does", () => {
  const src = readFileSync(new URL("../payapps/apps/payapps/src/shared/unit-price.ts", import.meta.url), "utf8");
  assert.match(src, /rounded half away from zero to the cent/);
  // The cases PayApps' unit-price.test.ts pins, run through this page's copy.
  assert.equal(extendCents(1_200_000, 145_500_000), 17_460_000);
  assert.equal(extendCents(12_500, 18_250_000), 22_813);
  assert.equal(extendCents(3_000, 875_000), 263);
  assert.equal(extendCents(-12_500, 18_250_000), -22_813);
  assert.equal(extendCents(-1_000, 1_000_000), -100);
  assert.equal(extendCents(1_000_000_000, 9_999_999_999), 999_999_999_900);
});

test("rounding each period drifts from the to-date quantity, and the page says so", () => {
  // Three periods of 1.001 units at $0.005: each rounds to 1 cent, but 3.003 x 0.005 = 1.5 cents -> 2.
  const r = compute([HEAD + ",Previously billed", "1,Widgets,EA,0.005,10,2.002,1.001,0.02"].join("\n"), {});
  const x = r.lines[0];
  assert.equal(x.completed, 3);
  assert.equal(x.expected, 2);
  assert.equal(x.drift, 1);
  assert.ok(r.findings.some((f) => /drifts from the to-date quantity/.test(f.title)));
});

test("a scheduled value that is not quantity x unit price is flagged", () => {
  const r = compute([HEAD + ",Scheduled value", "1,Curb,LF,24.10,3400,0,100,82000"].join("\n"), {});
  assert.match(r.findings[0].title, /is \$81,940\.00, but the scheduled value says \$82,000\.00/);
  assert.equal(r.findings[0].severity, "high");
});

test("overruns round-trip through the change order log", () => {
  const r = compute(sampleLog(), SAMPLE_SETTINGS);
  const c = colog.compute(changeOrderCsv(r), { originalContract: "495044", asOf: "2026-12-01" });
  assert.deepEqual(c.errors, []);
  assert.equal(c.totals.pendingNet, r.totals.overrunValue);
});

test("negative period quantity is a correction, and below zero to date is an error", () => {
  const r = compute(log("1,Base,TON,28.75,100,40,-5"), {});
  assert.equal(r.lines[0].period, -14375);
  assert.ok(r.findings.some((f) => /negative quantity/.test(f.title)));
  const bad = compute(log("1,Base,TON,28.75,100,4,-5"), {});
  assert.ok(bad.findings.some((f) => /below zero/.test(f.title)));
});

test("bad input is reported, not guessed", () => {
  assert.match(compute("Item,Contract quantity,This period\n1,1,1").errors[0], /unit price column/);
  assert.match(compute(log("1,A,EA,abc,1,0,1")).errors[0], /unit price/);
  assert.match(compute(log("1,A,EA,1,1.2345,0,1")).errors[0], /at most 3 decimals/);
  assert.match(compute(log("1,A,EA,1,0,0,1")).errors[0], /more than zero/);
  assert.match(compute(log("1,A,EA,1,1,0,1"), { retainage: "150" }).errors[0], /Retainage/);
  assert.equal(parseQuantity("1,200.5"), 1200500);
  assert.equal(parseUnitPrice("$0.875"), 875000);
  assert.equal(parseUnitPrice("-1"), null);
  assert.equal(formatQuantity(1873420), "1,873.42");
  assert.equal(formatUnitPrice(875000), "$0.875");
});

test("text outputs carry the figures and guard formula cells", () => {
  const r = compute(sampleLog(), SAMPLE_SETTINGS);
  assert.match(summaryText(r, SAMPLE_SETTINGS), /Due this period before any other deductions: \$126,523\.65/);
  const csv = continuationCsv(r).split("\n");
  assert.equal(csv.length, 1 + 6 + 1);
  assert.match(csv[5], /^5,Aggregate base course,TON,28\.75,5200,149500\.00,0,1873\.42,1873\.42,0\.00,53860\.83,/);
  const evil = compute(log('1,=HYPERLINK("x"),EA,10,1,0,2'), {});
  assert.match(continuationCsv(evil), /"'=HYPERLINK/);
  assert.match(changeOrderCsv(evil), /"'=HYPERLINK/);
});
