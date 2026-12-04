import { test } from "node:test";
import assert from "node:assert/strict";
import { validate, sampleReport, sampleBrokenReport, parseAmount, parseDate, categoryOf, parseMapping, defaultMapping, toXeroJournalCsv, toQboJournalCsv, toIif, journalsCsv, buildReport, parsePayouts } from "./calc.mjs";

const ok = () => validate(sampleReport());

test("the sample reconciles: rows add up to the payout row and every journal balances", () => {
  const r = ok();
  assert.equal(r.findings.filter((f) => f.severity === "error").length, 0);
  assert.equal(r.reconciliation[0].agrees, true);
  assert.equal(r.reconciliation[0].stated, 55954);
  for (const j of r.journals) assert.equal(j.lines.reduce((a, l) => a + l.debit - l.credit, 0), 0);
});

test("a payout spanning a month end becomes two journals dated inside their own months", () => {
  const r = ok();
  assert.deepEqual(r.journals.map((j) => [j.period, j.date]), [["2026-09", "2026-09-30"], ["2026-10", "2026-10-08"]]);
  assert.equal(r.journals[0].clearing + r.journals[1].clearing, 55954);
});

test("gross sales and fees are booked separately, not as the net deposit", () => {
  const sept = ok().journals[0];
  const sales = sept.lines.find((l) => l.category === "sales"), fees = sept.lines.find((l) => l.category === "fees");
  assert.equal(sales.credit, 12999 + 4900 + 1900);
  assert.equal(fees.debit, 397 + 172 + 85);
});

test("split none keeps one journal for the whole payout", () => {
  const r = validate(sampleReport(), { split: "none" });
  assert.equal(r.journals.length, 1);
  assert.equal(r.journals[0].clearing, 55954);
});

test("refunds, disputes, fees and adjustments each get their own line", () => {
  const cats = new Set(ok().journals.flatMap((j) => j.lines.map((l) => l.category)));
  for (const c of ["sales", "refunds", "disputes", "fees", "other", "clearing"]) assert.ok(cats.has(c), c);
});

test("dispute fees land in fees, not disputes", () => {
  const oct = ok().journals[1];
  assert.equal(oct.lines.find((l) => l.category === "disputes").debit, 1900);
});

test("the broken sample names the payout mismatch, the bad amount and the unknown category", () => {
  const titles = validate(sampleBrokenReport()).findings.map((f) => f.title).join("\n");
  assert.match(titles, /rows add up to 561\.97 USD but the payout is 559\.54 USD/);
  assert.match(titles, /Net amount "12\.\.5" is not a number/);
  assert.match(titles, /no rule recognised/);
});

test("unknown categories are journalled to the uncategorised account, never dropped", () => {
  const line = validate(sampleBrokenReport()).journals.flatMap((j) => j.lines).find((l) => l.category === "uncategorised");
  assert.equal(line.credit, 123);
});

test("a row whose gross minus fee is not its net is flagged", () => {
  const csv = sampleReport().replace("129.99,3.97,126.02", "129.99,3.97,120.00");
  assert.ok(validate(csv).findings.some((f) => /Gross minus fee does not equal net/.test(f.title)));
});

test("without a payout row the deposit can be supplied, and a wrong one is an error", () => {
  const bare = buildReport({ items: [["2026-09-10", "charge", 100, 3.2, "x"]], withPayoutRow: false });
  const warn = validate(bare);
  assert.equal(warn.reconciliation[0].agrees, null);
  assert.ok(warn.findings.some((f) => /no payout row and no expected deposit/.test(f.title)));
  assert.equal(validate(bare, { expected: 9680 }).reconciliation[0].agrees, true);
  assert.ok(validate(bare, { expected: 9000 }).findings.some((f) => f.severity === "error"));
});

test("rows with no payout id are grouped apart and warned about", () => {
  const csv = sampleReport().split("\n").map((l, i) => (i === 2 ? l.replace("po_1TESTPAYOUT01", "") : l)).join("\n");
  const r = validate(csv);
  assert.ok(r.findings.some((f) => /have no payout ID/.test(f.title) || /has no payout ID/.test(f.title)));
});

test("amounts parse US, European and thousands-separated forms to cents", () => {
  assert.equal(parseAmount("12.34"), 1234);
  assert.equal(parseAmount("-12,34"), -1234);
  assert.equal(parseAmount("1.234,56"), 123456);
  assert.equal(parseAmount("1,234.56"), 123456);
  assert.equal(parseAmount(""), null);
  assert.ok(Number.isNaN(parseAmount("12..5")));
});

test("dates parse ISO with a time suffix, dotted European, and slashed per the chosen order", () => {
  assert.equal(parseDate("2026-09-28 12:00:00"), "2026-09-28");
  assert.equal(parseDate("28.09.2026"), "2026-09-28");
  assert.equal(parseDate("09/28/2026"), "2026-09-28");
  assert.equal(parseDate("28/09/2026", "dmy"), "2026-09-28");
  assert.equal(parseDate("31.02.2026"), null);
});

test("the balance-transactions export (Title Case headers, type column) is read too", () => {
  const csv = [
    "id,Type,Source,Amount,Fee,Net,Currency,Created (UTC),Available On (UTC),Description,Automatic Payout ID,Automatic Payout Effective At (UTC)",
    "txn_1,charge,ch_1,100.00,3.20,96.80,usd,2026-09-10 10:00,2026-09-12,Sale,po_9,2026-09-12",
    "txn_2,payout,po_9,-96.80,0.00,-96.80,usd,2026-09-12 00:00,2026-09-12,STRIPE PAYOUT,po_9,2026-09-12",
  ].join("\n");
  const r = validate(csv);
  assert.equal(r.findings.filter((f) => f.severity === "error").length, 0);
  assert.equal(r.reconciliation[0].stated, 9680);
  assert.equal(r.reconciliation[0].agrees, true);
});

test("a file without the payout columns is refused with a pointer to the right report", () => {
  const r = validate("date,amount\n2026-01-01,5\n");
  assert.equal(r.findings[0].severity, "error");
  assert.match(r.findings[0].detail, /Payout reconciliation/);
});

test("two payouts in one file are journalled separately", () => {
  const a = buildReport({ id: "po_1", items: [["2026-09-10", "charge", 10, 0.5, "a"]] });
  const b = buildReport({ id: "po_2", items: [["2026-09-20", "charge", 20, 1, "b"]] });
  const r = validate(a + b.split("\n").slice(1).join("\n"));
  assert.equal(r.payouts.length, 2);
  assert.deepEqual(r.reconciliation.map((x) => x.stated), [950, 1900]);
});

test("categoryOf recognises the common Stripe reporting categories", () => {
  const c = (cat) => categoryOf({ cat });
  assert.equal(c("charge"), "sales");
  assert.equal(c("refund"), "refunds");
  assert.equal(c("dispute"), "disputes");
  assert.equal(c("dispute_reversal"), "disputes");
  assert.equal(c("stripe_fee"), "fees");
  assert.equal(c("network_cost"), "fees");
  assert.equal(c("tax"), "fees");
  assert.equal(c("adjustment"), "other");
  assert.equal(c("something_new"), "uncategorised");
});

test("account mapping overrides names, reports bad lines, and reaches the exports", () => {
  const { mapping, errors } = parseMapping("sales = 200\nbogus = 1\nnot a line\n# note\nclearing = 1200");
  assert.equal(mapping.sales, "200");
  assert.equal(errors.length, 2);
  const j = validate(sampleReport(), { mapping }).journals;
  assert.match(toXeroJournalCsv(j), /,200,Tax Exempt,/);
  assert.match(toIif(j), /\t1200\t/);
  assert.equal(defaultMapping().sales, "Stripe Sales");
});

test("Xero export: debits positive, credits negative, columns as the manual journal import expects", () => {
  const lines = toXeroJournalCsv(ok().journals).trim().split("\r\n");
  assert.equal(lines[0], "*Narration,*Date,Description,*AccountCode,*TaxRate,*Amount");
  assert.match(lines[1], /^Stripe payout po_1TESTPAYOUT01 2026-09,30\/09\/2026,Card and wallet sales \(gross\) \(3 rows\),Stripe Sales,Tax Exempt,-197\.99$/);
  const sum = lines.slice(1).reduce((a, l) => a + Number(l.split(",").pop()), 0);
  assert.ok(Math.abs(sum) < 0.005);
});

test("QuickBooks Online export: debit and credit columns, journal numbers disambiguated by month", () => {
  const lines = toQboJournalCsv(ok().journals).trim().split("\r\n");
  assert.equal(lines[0], "*JournalNo,*JournalDate,*AccountName,Debits,Credits,Description,Name,Currency");
  assert.match(lines[1], /^po_1TESTPAYOUT01-2026-09,09\/30\/2026,Stripe Sales,,197\.99,/);
});

test("IIF export: every transaction's lines sum to zero and end with ENDTRNS", () => {
  const blocks = toIif(ok().journals).split("ENDTRNS").slice(1, -1);
  assert.equal(blocks.length, 2);
  for (const b of blocks) {
    const amounts = b.split("\r\n").filter((l) => /^(TRNS|SPL)\t/.test(l)).map((l) => Number(l.split("\t")[5]));
    assert.ok(Math.abs(amounts.reduce((a, x) => a + x, 0)) < 0.005);
  }
});

test("tabs and newlines in account names cannot break IIF rows", () => {
  const { mapping } = parseMapping("sales = Bad\tName");
  assert.ok(!/Bad\tName/.test(toIif(validate(sampleReport(), { mapping }).journals)));
});

test("generic journals CSV carries category and both columns", () => {
  assert.match(journalsCsv(ok().journals), /^payout,period,date,category,account,debit,credit,memo\r\n/);
});

test("parsePayouts on an empty string reports an error and does not throw", () => {
  assert.equal(parsePayouts("").findings[0].severity, "error");
});

// The Balance "all transactions" export: Title Case columns, the payout id under "Transfer", a
// chargeback written as Type "adjustment". Column order from Stripe's legacy balance export.
const BALANCE = [
  "id,Type,Source,Amount,Fee,Net,Currency,Created (UTC),Available On (UTC),Description,Customer Facing Amount,Customer Facing Currency,Transfer,Transfer Date (UTC),Transfer Group",
  "txn_1A,charge,ch_1A,100.00,3.20,96.80,usd,2026-09-01 10:00,2026-09-03 00:00,Order 1,100.00,usd,po_1X,2026-09-05 00:00,",
  "txn_1B,charge,ch_1B,50.00,1.75,48.25,usd,2026-09-02 10:00,2026-09-04 00:00,Order 2,50.00,usd,po_1X,2026-09-05 00:00,",
  "txn_1C,refund,re_1C,-20.00,0.00,-20.00,usd,2026-09-03 10:00,2026-09-03 10:00,Refund Order 1,,,po_1X,2026-09-05 00:00,",
  "txn_1D,adjustment,du_1D,-15.00,15.00,-30.00,usd,2026-09-03 11:00,2026-09-03 11:00,Chargeback withdrawal for ch_1B,,,po_1X,2026-09-05 00:00,",
  "txn_1E,stripe_fee,,-1.20,0.00,-1.20,usd,2026-09-04 00:00,2026-09-04 00:00,Billing - Usage Fee,,,po_1X,2026-09-05 00:00,",
  "txn_1F,payout,po_1X,-93.85,0.00,-93.85,usd,2026-09-05 00:00,2026-09-05 00:00,STRIPE PAYOUT,,,,,",
].join("\n");

test("Balance export: rows group under the Transfer payout, the payout row proves them, chargebacks are disputes", () => {
  const r = validate(BALANCE);
  assert.equal(r.findings.filter((f) => f.severity === "error").length, 0, JSON.stringify(r.findings));
  assert.deepEqual(r.payouts.map((p) => [p.id, p.stated, p.effective, p.rows.length]), [["po_1X", 9385, "2026-09-05", 5]]);
  assert.equal(r.reconciliation[0].agrees, true);
  const by = Object.fromEntries(r.journals[0].lines.map((l) => [l.category, l.debit - l.credit]));
  assert.equal(by.sales, -15000);
  assert.equal(by.refunds, 2000);
  assert.equal(by.disputes, 1500); // the $15.00 dispute fee in the Fee column is a fee
  assert.equal(by.fees, 320 + 175 + 1500 + 120);
  assert.equal(by.clearing, 9385);
});

// Red-team run of 2026-12-04: with a payout row in the file, the "Deposit in your bank" figure was
// dropped without a word, so a bank deposit that disagreed with Stripe's payout read as agreeing.
test("a bank deposit that disagrees with the file's own payout row is an error", () => {
  const r = validate(sampleReport(), { expected: 50000 });
  const e = r.findings.find((f) => /bank deposit/i.test(f.title));
  assert.equal(e?.severity, "error", JSON.stringify(r.findings));
  assert.match(e.detail, /559\.54 USD/);
  assert.match(e.detail, /500\.00 USD/);
  const same = validate(sampleReport(), { expected: 55954 });
  assert.ok(!same.findings.some((f) => /bank deposit|Expected deposit/i.test(f.title)), JSON.stringify(same.findings));
});

// Red-team run of 2026-12-04 (escaped mutants on calc.mjs).
test("a refused file reports no payouts in its summary", () => {
  assert.deepEqual(parsePayouts("").summary, { rows: 0, payouts: 0 });
  assert.deepEqual(parsePayouts("date,amount\n2026-01-01,5\n").summary, { rows: 0, payouts: 0 });
});

test("a file holding only a payout row still lists that payout", () => {
  const r = parsePayouts(buildReport({ items: [], totalOverride: 12.5 }));
  assert.deepEqual(r.payouts.map((p) => [p.id, p.stated, p.rows.length]), [["po_1TESTPAYOUT01", 1250, 0]]);
});

test("a non-payout row whose source is a po_ id stays out of that payout", () => {
  const csv = [
    "balance_transaction_id,created,currency,gross,fee,net,reporting_category,source_id",
    "txn_1,2026-09-05,usd,93.85,0.00,93.85,payout_reversal,po_1X",
  ].join("\n");
  assert.deepEqual(parsePayouts(csv).payouts.map((p) => p.id), ["(not yet paid out)"]);
});

test("the sample keeps each row's description", () => {
  const rows = parsePayouts(sampleReport()).payouts[0].rows;
  assert.equal(rows[0].desc, "Pro plan, annual");
});
