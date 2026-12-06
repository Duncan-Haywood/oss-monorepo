import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { detectKind, buildBooks, sampleFiles, toCsv, summaryText, scheduleWorksheet } from "./books.mjs";

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 0.011, `${msg}: ${a} vs ${b}`);

test("each marketplace's own sample file is recognised as that marketplace", () => {
  const { files } = sampleFiles();
  assert.deepEqual(files.map((f) => detectKind(f.text)), ["ebay", "etsy", "poshmark", "whatnot", "shopify", "shopify-orders", "mercari", "depop", "mileage"]);
});

test("a Whatnot file is not read as a Poshmark file (their parsers accept each other's)", () => {
  const whatnot = sampleFiles().files[3];
  assert.equal(detectKind(whatnot.text), "whatnot");
  const r = buildBooks([whatnot]);
  assert.deepEqual(r.channels.map((c) => c.channel), ["whatnot"]);
});

test("an unrecognised file is named, not guessed at", () => {
  const r = buildBooks([{ name: "notes.csv", text: "a,b\n1,2\n" }]);
  assert.match(r.invalid, /No marketplace file could be recognised/);
  assert.deepEqual(r.unread, ["notes.csv"]);
  assert.equal(detectKind(""), null);
});

test("every month and the total reconcile: sales + refunds + deductions = net", () => {
  const s = sampleFiles();
  const r = buildBooks(s.files, { costs: s.costs });
  assert.equal(r.channels.length, 7);
  for (const m of r.months) near(m.sales + m.refunds + m.deductions, m.net, `month ${m.month}`);
  const t = r.total;
  near(t.sales + t.refunds + t.platformFees + t.labels + t.ads + t.other, t.net, "total");
  for (const c of r.channels) near(c.sales + c.refunds + c.platformFees + c.labels + c.ads + c.other, c.net, c.label);
  near(r.months.reduce((a, m) => a + m.net, 0), t.net, "months sum to total net");
  near(r.months.reduce((a, m) => a + m.sales, 0), t.sales, "months sum to total sales");
});

test("advertising is its own line and is not counted twice inside fees", () => {
  const r = buildBooks(sampleFiles().files);
  const ebay = r.channels.find((c) => c.channel === "ebay");
  assert.ok(ebay.ads < 0);
  near(ebay.platformFees + ebay.ads + ebay.labels + ebay.refunds + ebay.sales + ebay.other, ebay.net, "eBay");
  assert.ok(Math.abs(ebay.other) < 0.011, "nothing unexplained left over");
});

test("profit is blank, not overstated, until every sale on a channel has a cost", () => {
  const files = sampleFiles().files;
  const none = buildBooks([files[0]]);
  assert.equal(none.channels[0].profit, null);
  assert.equal(none.total.profit, null);
  const withCosts = buildBooks([files[0]], { costs: sampleFiles().costs });
  assert.ok(withCosts.channels[0].profit !== null);
  near(withCosts.channels[0].profit, withCosts.channels[0].net - withCosts.channels[0].cogs, "profit = net - cogs");
  const all = buildBooks(files, { costs: sampleFiles().costs });
  assert.equal(all.total.profit, null, "Etsy has no items file here, so the total is withheld");
  assert.match(all.channels.find((c) => c.channel === "etsy").notes.join(" "), /Sold Order Items/);
});

test("an Etsy items file alone is refused with a reason", () => {
  const items = "Sale Date,Item Name,Buyer,Quantity,Price,Order ID,SKU\n05/01/26,Mug,A,1,10,1,M1\n";
  assert.equal(detectKind(items), "etsy-items");
  const r = buildBooks([{ name: "items.csv", text: items }]);
  assert.match(r.invalid, /Payment Account statement/);
});

test("two files from the same marketplace are merged, not double-counted by detection", () => {
  const { files } = sampleFiles();
  const one = buildBooks([files[2]]);
  const two = buildBooks([files[2], { name: "again.csv", text: files[2].text }]);
  assert.equal(two.channels.length, 1);
  assert.equal(two.channels[0].orders, one.channels[0].orders * 2, "the same file given twice is counted twice; the page warns about it");
});

test("the Schedule C worksheet matches the totals, and labels cost of goods as unknown when it is", () => {
  const r = buildBooks(sampleFiles().files);
  const by = Object.fromEntries(r.schedule.map((x) => [x.label, x.amount]));
  near(by["Gross receipts or sales"], r.total.sales, "line 1");
  near(by["Commissions and fees"], -r.total.platformFees, "line 10");
  near(by["Advertising"], -r.total.ads, "line 8");
  assert.equal(by["Cost of goods sold"], null);
  assert.equal(scheduleWorksheet(r.channels, r.total).length, 7);
});

test("other marketplace deductions go on line 27b (2025 form on), 27a for 2024 and earlier", () => {
  const r = buildBooks(sampleFiles().files);
  const line = (rows) => rows.find((x) => x.label === "Other marketplace deductions").line;
  assert.equal(line(r.schedule), "27b"); // the sample reports are 2026's
  assert.equal(line(scheduleWorksheet(r.channels, r.total, null, null, 2026)), "27b");
  assert.equal(line(scheduleWorksheet(r.channels, r.total, null, null, 2024)), "27a");
  assert.equal(line(scheduleWorksheet(r.channels, r.total)), "27b");
});

test("CSV and summary exports carry every channel and month", () => {
  const s = sampleFiles();
  const r = buildBooks(s.files, { costs: s.costs });
  const csv = toCsv(r);
  for (const c of r.channels) assert.ok(csv.includes(`"${c.label}"`));
  for (const m of r.months) assert.ok(csv.includes(m.month));
  assert.match(csv, /schedule_c_line/);
  assert.match(summaryText(r), /Reseller books: eBay, Etsy, Poshmark, Whatnot, Mercari, Depop, Shopify/);
});

test("no network calls in the engine or the page", () => {
  for (const f of ["books.mjs", "index.html", "engines/ebay.mjs", "engines/etsy.mjs", "engines/poshmark.mjs", "engines/whatnot.mjs", "engines/shopify.mjs", "engines/mercari.mjs", "engines/depop.mjs", "engines/mileage.mjs", "trips.mjs"]) {
    assert.doesNotMatch(readFileSync(new URL(`./${f}`, import.meta.url), "utf8"), /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource/, f);
  }
});

test("vendored engines are byte-identical to the analyzers they came from (checked while the sources exist)", () => {
  const pairs = {
    "engines/ebay.mjs": "../ebay-transaction-report-analyzer/calc.mjs",
    "engines/etsy.mjs": "../etsy-statement-profit-analyzer/calc.mjs",
    "engines/poshmark.mjs": "../poshmark-sales-report-analyzer/calc.mjs",
    "engines/whatnot.mjs": "../whatnot-sales-report-analyzer/calc.mjs",
    "engines/shopify.mjs": "../shopify-payout-profit-analyzer/calc.mjs",
    "engines/mileage.mjs": "../mileage-log/calc.mjs",
  };
  for (const [copy, src] of Object.entries(pairs)) {
    const srcUrl = new URL(`./${src}`, import.meta.url);
    if (!existsSync(srcUrl)) continue; // deployed on its own
    assert.equal(readFileSync(new URL(`./${copy}`, import.meta.url), "utf8"), readFileSync(srcUrl, "utf8"), `${copy} drifted from ${src}; re-copy it`);
  }
});

test("Shopify: sales tax collected comes out of sales and payout when the Orders export is given", () => {
  const { files, costs } = sampleFiles();
  const [tx, orders] = [files[4], files[5]];
  const withOrders = buildBooks([tx, orders]).channels[0];
  const without = buildBooks([tx]).channels[0];
  assert.equal(withOrders.channel, "shopify");
  assert.ok(without.sales - withOrders.sales > 100, "tax removed from sales");
  near(without.net - withOrders.net, without.sales - withOrders.sales, "the same tax comes out of net");
  near(withOrders.sales + withOrders.refunds + withOrders.platformFees + withOrders.other, withOrders.net, "reconciles");
  assert.match(without.notes.join(" "), /include the sales tax/);
  assert.match(withOrders.notes.join(" "), /sales tax collected/);
  const r = buildBooks([tx, orders], { costs });
  for (const m of r.months) near(m.sales + m.refunds + m.deductions, m.net, `month ${m.month}`);
  const c = r.channels[0];
  near(c.profit, c.net - c.cogs, "profit = net - cogs");
});

test("Shopify: an Orders export alone is refused with a reason", () => {
  const r = buildBooks([sampleFiles().files[5]]);
  assert.match(r.invalid, /Transactions export|No marketplace/);
  assert.match(r.problems.join(" "), /Transactions export/);
});

test("Shopify: Shopify files are not mistaken for another marketplace", () => {
  const { files } = sampleFiles();
  for (const [i, kind] of [[4, "shopify"], [5, "shopify-orders"]]) assert.equal(detectKind(files[i].text), kind);
  for (const i of [0, 1, 2, 3]) assert.ok(!/shopify/.test(detectKind(files[i].text)));
});

test("eBay with only some items costed leaves profit and cost of goods blank (quality audit 2026-11-17)", () => {
  const eb = `Transaction creation date,Type,Order number,Item ID,Item title,Custom label,Quantity,Item subtotal,Shipping and handling,Final Value Fee - fixed,Final Value Fee - variable,Gross transaction amount,Net amount,Description
2026-03-02,Order,O-1,111,Camera,E-1,1,50.00,10.00,-0.40,-8.16,60.00,51.44,
2026-03-05,Order,O-2,222,Lens,E-2,1,100.00,0,-0.40,-13.60,100.00,86.00,
`;
  const partial = buildBooks([{ name: "eb.csv", text: eb }], { costs: "Camera,20" });
  const c = partial.channels[0];
  assert.equal(c.net, 137.44);
  assert.equal(c.profit, null);
  assert.equal(c.cogs, null);
  assert.equal(partial.total.profit, null);
  assert.ok(c.notes.some((n) => /left blank/.test(n)));
  const full = buildBooks([{ name: "eb.csv", text: eb }], { costs: "Camera,20\nLens,30" });
  assert.equal(full.channels[0].cogs, 50);
  assert.equal(full.channels[0].profit, 87.44);
});

test("header found past 15 blank lines, and large exports read the same", () => {
  const { files } = sampleFiles();
  // eBay is found by its preamble in the first 15 lines, so it is left out here.
  for (const f of files.filter((f) => !f.name.startsWith("ebay"))) {
    assert.equal(detectKind("\n".repeat(20) + f.text), detectKind(f.text), f.name);
  }
  const posh = files.find((f) => f.name.startsWith("poshmark"));
  const lines = posh.text.trim().split("\n");
  const big = [lines[0], ...Array(50).fill(lines.slice(1)).flat()].join("\n");
  const one = buildBooks([{ name: "p.csv", text: posh.text }]).channels[0];
  const many = buildBooks([{ name: "p.csv", text: big }]).channels[0];
  assert.equal(many.orders, one.orders * 50);
});

test("Whatnot's Seller Weekly Orders Report is recognised, and a refund in a later week's file comes off its sale", () => {
  // Header in the order of Whatnot's help article 36772664621837; rows authored.
  const head = "Report Start Date,Week Number,Order Placed At UTC,Transaction Completed at UTC,Transaction Type,Transaction Message,Order ID,Listing Title,Listing Description,Product Category,Buy Format,Sale Type,Quantity Sold,SKU,Cost of Goods,Livestream ID,Livestream Title,Buyer Name,Buyer State,Buyer Country,Shipment ID,Transaction Currency,Transaction Amount,Buyer Paid,Original Item Price,Coupon Cost,Post Coupon Price,Shipping Fee,Commission Fee,Payment Processing Fee,Tax on Commission,Tax on Payment Processing Fee,Ledger Transaction ID,Order Refund Shipping Costs,Appealed Order Refund,Appealed Shipping Refund";
  const week1 = [head, "2026-03-02,10,2026-03-02 19:00:00,2026-03-03 14:00:00,Order Earnings,Earnings,wn-1,Booster pack,,Pokemon Cards,Auction,,1,PKM-1,3.00,,Friday rips,b1,OH,US,sh-1,USD,21.77,32.05,25.00,0.00,25.00,0.00,2.00,1.23,0.00,0.00,led-1,,,"].join("\n");
  const week2 = [head, "2026-03-09,11,,2026-03-10 10:00:00,Order Refund,Refund,wn-1,Booster pack,,,,,1,PKM-1,,,,b1,OH,US,sh-1,USD,-10.00,,,,,,,,,,led-2,,,", "2026-03-09,11,,2026-03-11 10:00:00,Order Refund,Refund,wn-0,Older,,,,,1,,,,,b2,OH,US,sh-0,USD,-5.00,,,,,,,,,,led-3,,,"].join("\n");
  assert.equal(detectKind(week1), "whatnot");
  const r = buildBooks([{ name: "week1.csv", text: week1 }, { name: "week2.csv", text: week2 }]);
  const w = r.channels.find((c) => c.channel === "whatnot");
  assert.equal(w.orders, 1);
  assert.equal(w.sales, 25);
  near(w.net, 11.77, "net after the 10.00 refund from week 2");
  assert.ok(w.notes.some((n) => /1 Whatnot refund or shipping charge row\(s\), \$5\.00 in all/.test(n)), JSON.stringify(w.notes));
});
