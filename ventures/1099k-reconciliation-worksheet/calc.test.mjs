import test from "node:test";
import assert from "node:assert/strict";

import { reconcileRow, reconcileAll, toCsv, sampleRows, scheduleCLines, LARGE_NON_INCOME_SHARE } from "./calc.mjs";

test("reconcileRow backs out refunds and marketplace-remitted sales tax before costs", () => {
  const r = reconcileRow({ platform: "Etsy", box1a: "1000", refunds: "100", salesTax: "50", fees: "80", cogs: "300", shipping: "40" });
  assert.equal(r.nonIncomeAdjustments, 150);
  assert.equal(r.adjustedGrossReceipts, 850);
  assert.equal(r.totalExpenses, 420);
  assert.equal(r.estimatedNetProfit, 430);
});

test("blank/missing fields are treated as zero, not skipped", () => {
  const r = reconcileRow({ platform: "eBay", box1a: "500" });
  assert.equal(r.refunds, 0);
  assert.equal(r.adjustedGrossReceipts, 500);
  assert.equal(r.estimatedNetProfit, 500);
});

test("a platform name is required text; a blank one gets a placeholder rather than an empty label", () => {
  assert.equal(reconcileRow({ box1a: "10" }).platform, "Untitled platform");
  assert.equal(reconcileRow({ platform: "  Depop  ", box1a: "10" }).platform, "Depop");
});

test("negative or non-numeric input is floored at zero, never negative", () => {
  const r = reconcileRow({ platform: "Mercari", box1a: "-500", refunds: "abc", salesTax: null });
  assert.equal(r.box1a, 0);
  assert.equal(r.refunds, 0);
  assert.equal(r.adjustedGrossReceipts, 0);
});

test("adjustments exceeding Box 1a show the negative figure (so totals foot) and raise a high-severity finding", () => {
  const r = reconcileRow({ platform: "Whatnot", box1a: "100", refunds: "80", salesTax: "50" });
  assert.equal(r.rawAdjustedGrossReceipts, -30);
  assert.equal(r.adjustedGrossReceipts, -30, "not floored: a floor broke the TOTAL line's arithmetic (audit 2026-11-23, defect 6)");
  const finding = r.findings.find((f) => f.id === "adjustments-exceed-box1a");
  assert.ok(finding, "expected an adjustments-exceed-box1a finding");
  assert.equal(finding.severity, "high");
});

test("a large non-income share (over the disclosed threshold) is flagged but does not exceed Box 1a", () => {
  const share = LARGE_NON_INCOME_SHARE + 0.05;
  const box1a = 1000;
  const refunds = Math.round(box1a * share);
  const r = reconcileRow({ platform: "StockX", box1a: String(box1a), refunds: String(refunds) });
  assert.ok(r.rawAdjustedGrossReceipts > 0);
  const finding = r.findings.find((f) => f.id === "large-non-income-share");
  assert.ok(finding, "expected a large-non-income-share finding");
  assert.equal(finding.severity, "medium");
});

test("a non-income share right at or below the threshold does not fire the large-share finding", () => {
  const r = reconcileRow({ platform: "Reverb", box1a: "1000", refunds: String(LARGE_NON_INCOME_SHARE * 1000) });
  assert.ok(!r.findings.some((f) => f.id === "large-non-income-share"));
});

test("a platform whose costs exceed its adjusted receipts is flagged as an estimated loss, medium severity", () => {
  const r = reconcileRow({ platform: "Depop", box1a: "500", cogs: "700" });
  assert.ok(r.estimatedNetProfit < 0);
  const finding = r.findings.find((f) => f.id === "platform-loss");
  assert.ok(finding);
  assert.equal(finding.severity, "medium");
});

// Quality round 106 (portfolio/quality/audits/2026-11-23-1099k-reconciliation-worksheet.json):
// a closet seller's below-cost sales are personal items, and that loss is not deductible.
test("the loss finding says a personal-item loss is not deductible and goes on Schedule 1 8z/24z", () => {
  const r = reconcileRow({ platform: "Poshmark", box1a: "3000", cogs: "8000" });
  const finding = r.findings.find((f) => f.id === "platform-loss");
  assert.match(finding.detail, /not deductible/);
  assert.match(finding.detail, /line 8z/);
  assert.match(finding.detail, /line 24z/);
  assert.doesNotMatch(finding.detail, /A loss is common/);
});

test("an all-zero row (Box 1a not entered yet) raises no loss finding", () => {
  const r = reconcileRow({ platform: "Placeholder" });
  assert.ok(!r.findings.some((f) => f.id === "platform-loss"));
});

test("reconcileAll totals every row and reports an empty-worksheet finding when there are none", () => {
  const result = reconcileAll([]);
  assert.equal(result.rows.length, 0);
  assert.equal(result.totals.box1a, 0);
  assert.ok(result.findings.some((f) => f.id === "no-rows"));
});

test("reconcileAll sums Box 1a, adjustments, and estimated net profit across platforms", () => {
  const result = reconcileAll(sampleRows());
  assert.equal(result.rows.length, 2);
  // Etsy: 9200 - 180 - 410 = 8610 adjusted; costs 540+3100+620=4260; net 4350
  // Poshmark: 5400 - 0 - 0 = 5400 adjusted; costs 1080+2200+0=3280; net 2120
  assert.equal(result.totals.box1a, 14600);
  assert.equal(result.totals.nonIncomeAdjustments, 590);
  assert.equal(result.totals.adjustedGrossReceipts, 14010);
  assert.equal(result.totals.estimatedNetProfit, 6470);
});

test("reconcileAll always raises the not-a-filing disclosure on any non-empty worksheet", () => {
  const single = reconcileAll([{ platform: "Etsy", box1a: "100" }]);
  assert.ok(single.findings.some((f) => f.id === "not-a-filing"));
});

test("reconcileAll only raises the multi-platform summary once two or more rows exist", () => {
  assert.ok(!reconcileAll([{ platform: "Etsy", box1a: "100" }]).findings.some((f) => f.id === "multi-platform-summary"));
  assert.ok(reconcileAll(sampleRows()).findings.some((f) => f.id === "multi-platform-summary"));
});

test("reconcileAll flattens every row's own findings into the worksheet-level list", () => {
  const result = reconcileAll([
    { platform: "A", box1a: "100", refunds: "90", salesTax: "20" }, // adjustments-exceed-box1a
    { platform: "B", box1a: "100", cogs: "200" }, // platform-loss
  ]);
  assert.ok(result.findings.some((f) => f.id === "adjustments-exceed-box1a"));
  assert.ok(result.findings.some((f) => f.id === "platform-loss"));
});

test("toCsv emits one line per row plus headers, and a TOTAL line only when there is more than one row", () => {
  const single = toCsv(reconcileAll([{ platform: "Etsy", box1a: "100" }]));
  assert.equal(single.split("\n\n")[0].split("\n").length, 2, "header + one row, no TOTAL line for a single platform");
  assert.ok(!single.includes("TOTAL"));

  const multi = toCsv(reconcileAll(sampleRows()));
  const lines = multi.split("\n\n")[0].split("\n");
  assert.equal(lines.length, 4, "header + 2 rows + TOTAL");
  assert.ok(lines[3].startsWith("TOTAL,"));
});

test("toCsv quotes a platform name containing a comma", () => {
  const csv = toCsv(reconcileAll([{ platform: 'Sales, LLC', box1a: "10" }]));
  assert.ok(csv.includes('"Sales, LLC"'));
});

test("sampleRows produces a worksheet with no adjustments-exceed-box1a finding, so the example always reads clean", () => {
  const result = reconcileAll(sampleRows());
  assert.ok(!result.findings.some((f) => f.id === "adjustments-exceed-box1a"));
});

// Quality audit 2026-11-23 (portfolio/quality/audits/2026-11-23-1099k-reconciliation-worksheet.json),
// defect 3: three seeded mutants survived because the combined Costs column,
// the combined adjusted receipts and the CSV column order had no test.
test("reconcileAll sums each row's costs into the combined Costs total", () => {
  const result = reconcileAll(sampleRows());
  // Etsy 540+3100+620 = 4260; Poshmark 1080+2200+0 = 3280; combined 7540.
  assert.equal(result.totals.totalExpenses, 7540);
  assert.equal(result.totals.fees, 1620);
  assert.equal(result.totals.cogs, 5300);
  assert.equal(result.totals.shipping, 620);
});

test("every TOTAL foots: Box 1a less adjustments is adjusted receipts, less costs is net, even with an impossible row", () => {
  const result = reconcileAll([
    { platform: "A", box1a: "1000", refunds: "130" },
    { platform: "B", box1a: "100", refunds: "80", salesTax: "50" }, // -30, flagged high
  ]);
  const t = result.totals;
  assert.equal(t.box1a, 1100);
  assert.equal(t.nonIncomeAdjustments, 260);
  assert.equal(t.adjustedGrossReceipts, 840);
  assert.equal(t.adjustedGrossReceipts, t.box1a - t.nonIncomeAdjustments);
  assert.equal(t.estimatedNetProfit, t.adjustedGrossReceipts - t.totalExpenses);
});

test("toCsv puts every figure under its own header, row and TOTAL alike", () => {
  const csv = toCsv(reconcileAll([
    { platform: "Etsy", box1a: "1000", refunds: "11", salesTax: "22", fees: "33", cogs: "44", shipping: "55" },
    { platform: "eBay", box1a: "2000", refunds: "1", salesTax: "2", fees: "3", cogs: "4", shipping: "5" },
  ]));
  const [header, etsy, , total] = csv.split("\n").map((l) => l.split(","));
  const at = (line, name) => line[header.indexOf(name)];
  assert.equal(at(etsy, "Refunds/returns"), "11");
  assert.equal(at(etsy, "Marketplace-remitted sales tax"), "22");
  assert.equal(at(etsy, "Platform fees"), "33");
  assert.equal(at(etsy, "Cost of goods sold"), "44");
  assert.equal(at(etsy, "Shipping you paid"), "55");
  assert.equal(at(etsy, "Total costs"), "132");
  assert.equal(at(etsy, "Adjusted gross receipts"), "967");
  assert.equal(at(etsy, "Estimated net profit"), "835");
  assert.equal(at(total, "Platform fees"), "36");
  assert.equal(at(total, "Cost of goods sold"), "48");
  assert.equal(at(total, "Shipping you paid"), "60");
  assert.equal(at(total, "Total costs"), "144");
});

// Defect 4: the CSV had no Schedule C line mapping, so a preparer re-keyed every figure.
test("toCsv ends with a Schedule C block: line 1 is the full box 1a, refunds line 2, COGS line 4, fees line 10", () => {
  const csv = toCsv(reconcileAll(sampleRows()));
  const block = csv.split("\n\n")[1];
  assert.ok(block, "a blank line separates the Schedule C block");
  const amount = (prefix) => {
    const line = block.split("\n").find((l) => l.replace(/^"/, "").startsWith(prefix));
    assert.ok(line, `missing ${prefix}`);
    return Number(line.split(",").at(-1));
  };
  assert.equal(amount("Line 1 Gross receipts"), 14600, "line 1 is not reduced below the 1099-K total");
  assert.equal(amount("Line 2 Returns"), 180);
  assert.equal(amount("Marketplace-remitted sales tax"), 410);
  assert.equal(amount("Line 4 Cost of goods sold"), 5300);
  assert.equal(amount("Line 10 Commissions and fees"), 1620);
  assert.equal(amount("Part V Other expenses"), 620);
  assert.equal(scheduleCLines(reconcileAll(sampleRows()).totals).length, 6);
  assert.ok(!toCsv(reconcileAll([])).includes("Schedule C"), "no block for an empty worksheet");
});

test("amounts typed with thousands separators or a dollar sign are read, not zeroed", () => {
  const r = reconcileRow({ platform: "Etsy", box1a: "$1,200.50", refunds: "1,000" });
  assert.equal(r.box1a, 1200.5);
  assert.equal(r.refunds, 1000);
  assert.equal(reconcileRow({ box1a: "29,99" }).box1a, 0, "a decimal comma is not read as 2999");
  assert.equal(reconcileRow({ box1a: "12,00,000" }).box1a, 0, "commas out of thousands shape are not dropped");
});
