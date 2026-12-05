import { test } from "node:test";
import assert from "node:assert/strict";
import { compute, changeOrderCsv, requestText, summaryText, sampleLog, SAMPLE_SETTINGS, readRate } from "./allowance.mjs";
import * as colog from "./colog.mjs";

const HEAD = "Item,Allowance,Allowance amount,Actual cost,Billed to date,Status";
const log = (...rows) => [HEAD, ...rows].join("\n");

test("sample: reconciliation matches a hand calculation", () => {
  const r = compute(sampleLog(), SAMPLE_SETTINGS);
  assert.deepEqual(r.errors, []);
  const [lights, hardware, signs] = r.lines;
  // Lights: 31,240 - 25,000 = 6,240 over; 10% markup 624; change order 6,864; line 31,864.
  assert.deepEqual([lights.variance, lights.markup, lights.adjustment, lights.revised, lights.leftToBill], [624000, 62400, 686400, 3186400, 686400]);
  // Hardware: 2,150 unused, no markup on a credit by default; line 9,850, nothing left to bill.
  assert.deepEqual([hardware.variance, hardware.markup, hardware.adjustment, hardware.revised, hardware.leftToBill], [-215000, 0, -215000, 985000, 0]);
  // Signage is open: no change order, line stays at the allowance.
  assert.equal(signs.closed, false);
  assert.equal(signs.revised, 600000);
  const t = r.totals;
  assert.equal(t.netAdjustment, 471400);
  assert.equal(t.addTotal, 686400);
  assert.equal(t.deductTotal, -215000);
  assert.equal(t.revisedClosed, 4171400);
  assert.equal(t.openLeft, 390000);
  assert.deepEqual(r.findings.filter((f) => f.severity === "high"), []);
});

test("the identity revised = allowance + variance + markup holds on every closed line", () => {
  for (const x of compute(sampleLog(), { markup: "7.5", markupOnCredits: true }).lines.filter((l) => l.closed)) assert.equal(x.revised, x.amount + x.variance + x.markup, x.label);
});

test("markup on credits only when ticked, rounded half away from zero", () => {
  const off = compute(log("1,A,1000,999.95,0,closed"), { markup: "10" }).lines[0];
  assert.equal(off.markup, 0);
  const on = compute(log("1,A,1000,999.95,0,closed"), { markup: "10", markupOnCredits: true }).lines[0];
  assert.equal(on.markup, -1); // -$0.05 x 10% = -0.5 cents, rounded to -1
  assert.equal(on.adjustment, -6);
  const add = compute(log("1,A,1000,1000.05,0,closed"), { markup: "10" }).lines[0];
  assert.equal(add.markup, 1);
});

test("the change order rows round-trip through the change order log", () => {
  const r = compute(sampleLog(), SAMPLE_SETTINGS);
  const c = colog.compute(changeOrderCsv(r), { originalContract: "480000", asOf: "2026-12-01" });
  assert.deepEqual(c.errors, []);
  assert.equal(c.lines.length, 2);
  assert.equal(c.totals.pendingNet, r.totals.netAdjustment);
  assert.equal(c.totals.potentialContract, 48000000 + r.totals.netAdjustment);
});

test("flags: open allowance over budget, billing past the allowance, over-billed closed line", () => {
  const r = compute(log("1,Tile,5000,6200,5500,open", "2,Paint,3000,2500,2900,closed"), { markup: "0" });
  const titles = r.findings.map((f) => `${f.severity}:${f.title}`).join("\n");
  assert.match(titles, /high:1 Tile: cost is already \$1,200\.00 over/);
  assert.match(titles, /high:1 Tile: \$5,500\.00 billed against a \$5,000\.00 allowance/);
  assert.match(titles, /high:2 Paint: billed \$2,900\.00, but the reconciled line is \$2,500\.00/);
});

test("bad input is reported, not guessed", () => {
  assert.match(compute("Allowance,Actual cost\nA,1").errors[0], /allowance amount column/);
  assert.match(compute(log("1,A,abc,1,0,closed")).errors[0], /not a dollar figure/);
  assert.match(compute(log("1,A,100,1,0,maybe")).errors[0], /not open or closed/);
  assert.match(compute(log("1,A,100,1,0,closed"), { markup: "150" }).errors[0], /Markup/);
  assert.equal(readRate("10 %"), 0.1);
  assert.equal(readRate("3e1"), null);
});

test("text outputs carry the figures and guard formula cells", () => {
  const r = compute(sampleLog(), SAMPLE_SETTINGS);
  const req = requestText(r, SAMPLE_SETTINGS);
  assert.match(req, /Example Medical Office: allowance reconciliation/);
  assert.match(req, /Change order add: \$6,864\.00/);
  assert.match(req, /Change order deduct: -\$2,150\.00/);
  assert.match(req, /Net change to the contract sum: \$4,714\.00/);
  assert.match(summaryText(r), /Open: \$2,100\.00 spent of \$6,000\.00, \$3,900\.00 left/);
  const evil = compute(log('1,=HYPERLINK("x"),100,150,0,closed'), {});
  assert.match(changeOrderCsv(evil), /"'=HYPERLINK/);
});
