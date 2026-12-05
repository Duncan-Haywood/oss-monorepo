import assert from "node:assert/strict";
import { test } from "node:test";
import { importSaleEventsFromCsv, posTimeToUtcIso } from "../importer.js";

const SAMPLE_CSV =
  "receipt_id,closed_at,sku,quantity,unit_price_cents\n" +
  "RCP-1,2026-08-19T10:00:00Z,LEATHER-BAG-01,1,28500\n";

test("importSaleEventsFromCsv assigns a stable event_id for the same receipt", () => {
  const first = importSaleEventsFromCsv(SAMPLE_CSV, "pilot-leather-01");
  const second = importSaleEventsFromCsv(SAMPLE_CSV, "pilot-leather-01");

  assert.equal(first.events.length, 1);
  assert.equal(second.events.length, 1);
  assert.equal(
    first.events[0].event_id,
    second.events[0].event_id,
    "re-importing the same CSV export must produce the same event_id, or a re-synced " +
      "inbox double-counts the sale instead of the INSERT OR REPLACE upsert deduping it",
  );
});

test("importSaleEventsFromCsv gives different receipts different event_ids", () => {
  const csv =
    "receipt_id,closed_at,sku,quantity,unit_price_cents\n" +
    "RCP-1,2026-08-19T10:00:00Z,LEATHER-BAG-01,1,28500\n" +
    "RCP-2,2026-08-19T10:05:00Z,LEATHER-BAG-01,1,28500\n";

  const { events } = importSaleEventsFromCsv(csv, "pilot-leather-01");
  assert.equal(events.length, 2);
  assert.notEqual(events[0].event_id, events[1].event_id);
});

test("importSaleEventsFromCsv gives the same receipt id a different event_id per store", () => {
  const a = importSaleEventsFromCsv(SAMPLE_CSV, "store-a");
  const b = importSaleEventsFromCsv(SAMPLE_CSV, "store-b");

  assert.notEqual(a.events[0].event_id, b.events[0].event_id);
});

test("importSaleEventsFromCsv keeps receipts from different stores separate within one aggregated CSV", () => {
  // Receipt/transaction numbers are commonly per-store sequential counters, so an
  // aggregated multi-store export can legitimately have the same receipt_id recur
  // across stores. Grouping on receipt_id alone would merge these into one basket,
  // dropping store-b's sale and inflating store-a's total with it.
  const csv =
    "receipt_id,closed_at,sku,quantity,unit_price_cents,store_id\n" +
    "RCP-1,2026-08-19T10:00:00Z,LEATHER-BAG-01,1,10000,store-a\n" +
    "RCP-1,2026-08-19T10:05:00Z,LEATHER-BELT-02,1,5000,store-b\n";

  const { events, issues } = importSaleEventsFromCsv(csv, "pilot-leather-01");

  assert.deepEqual(issues, []);
  assert.equal(events.length, 2, "each store's RCP-1 must become its own SaleEvent");

  const byStore = new Map(events.map((event) => [event.store_id, event]));
  const storeA = byStore.get("store-a");
  const storeB = byStore.get("store-b");

  assert.ok(storeA, "store-a's sale must not be dropped");
  assert.ok(storeB, "store-b's sale must not be dropped");
  assert.equal(storeA.line_items.length, 1);
  assert.equal(storeA.total_cents, 10000, "store-a's total must not include store-b's line item");
  assert.equal(storeB.line_items.length, 1);
  assert.equal(storeB.total_cents, 5000, "store-b's total must not include store-a's line item");
  assert.notEqual(storeA.event_id, storeB.event_id);
});

test("importSaleEventsFromCsv rejects a fractional quantity instead of silently truncating it", () => {
  // parseInt("2.5", 10) === 2, so a naive integer parse would drop the row's
  // true quantity to 2 and under-report revenue with no issue reported at all.
  const csv =
    "receipt_id,closed_at,sku,quantity,unit_price_cents\n" +
    "RCP-1,2026-08-19T10:00:00Z,LEATHER-BAG-01,2.5,10000\n";

  const { events, issues } = importSaleEventsFromCsv(csv, "pilot-leather-01");

  assert.equal(events.length, 0, "a row with a fractional quantity must not become a SaleEvent");
  assert.equal(issues.length, 1);
  assert.match(issues[0].reason, /quantity must be a positive integer/);
});

test("importSaleEventsFromCsv rejects a fractional unit_price_cents instead of silently truncating it", () => {
  const csv =
    "receipt_id,closed_at,sku,quantity,unit_price_cents\n" +
    "RCP-1,2026-08-19T10:00:00Z,LEATHER-BAG-01,1,999.9\n";

  const { events, issues } = importSaleEventsFromCsv(csv, "pilot-leather-01");

  assert.equal(events.length, 0, "a row with a fractional unit_price_cents must not become a SaleEvent");
  assert.equal(issues.length, 1);
  assert.match(issues[0].reason, /unit_price_cents must be an integer number of cents/);
});

test("importSaleEventsFromCsv rejects a non-numeric quantity with trailing garbage instead of truncating it", () => {
  // parseInt("5abc", 10) === 5, another silent-corruption path a naive integer parse allows.
  const csv =
    "receipt_id,closed_at,sku,quantity,unit_price_cents\n" +
    "RCP-1,2026-08-19T10:00:00Z,LEATHER-BAG-01,5abc,10000\n";

  const { events, issues } = importSaleEventsFromCsv(csv, "pilot-leather-01");

  assert.equal(events.length, 0);
  assert.equal(issues.length, 1);
  assert.match(issues[0].reason, /quantity must be a positive integer/);
});

// Quality audit 2026-11-19 (defects 4 and 5): a rejected discount line left the
// basket stored at full price, and no test pinned quantity, currency or zero
// quantities.
const HEADER = "receipt_id,closed_at,sku,quantity,unit_price_cents,currency\n";

test("importSaleEventsFromCsv nets a discount line into the receipt total", () => {
  const csv =
    HEADER +
    "R-4,2026-08-19T10:00:00Z,LEATHER-BAG-01,1,30000,EUR\n" +
    "R-4,2026-08-19T10:00:00Z,DISCOUNT-10PCT,1,-3000,EUR\n";
  const { events, issues } = importSaleEventsFromCsv(csv, "pilot-leather-01");
  assert.deepEqual(issues, []);
  assert.equal(events.length, 1);
  assert.equal(events[0].total_cents, 27000);
  assert.equal(events[0].line_items.length, 2);
});

test("importSaleEventsFromCsv drops the whole receipt when one of its rows is rejected", () => {
  const csv =
    HEADER +
    "R-4,2026-08-19T10:00:00Z,LEATHER-BAG-01,1,30000,EUR\n" +
    "R-4,2026-08-19T10:00:00Z,DISCOUNT,1,-3000.5,EUR\n" +
    "R-5,2026-08-19T11:00:00Z,BELT-02,1,9000,EUR\n";
  const { events, issues } = importSaleEventsFromCsv(csv, "pilot-leather-01");
  assert.deepEqual(
    events.map((event) => [event.basket_id, event.total_cents]),
    [["R-5", 9000]],
    "R-4 must not be imported at its 30000 gross when its discount row was rejected",
  );
  assert.equal(issues.length, 2);
  assert.equal(issues[0].rowNumber, 3);
  assert.match(issues[1].reason, /receipt R-4 not imported/);
});

test("importSaleEventsFromCsv reports a refund receipt instead of importing it as a purchase", () => {
  const csv = HEADER + "R-9,2026-08-19T12:00:00Z,LEATHER-BAG-01,1,-28500,EUR\n";
  const { events, issues } = importSaleEventsFromCsv(csv, "pilot-leather-01");
  assert.deepEqual(events, []);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].rowNumber, 2);
  assert.match(issues[0].reason, /refund/);
});

test("importSaleEventsFromCsv multiplies unit price by quantity", () => {
  const csv = HEADER + "R-1,2026-08-19T10:00:00Z,WALLET-03,3,4500,EUR\n";
  const { events } = importSaleEventsFromCsv(csv, "pilot-leather-01");
  assert.equal(events[0].total_cents, 13500);
});

test("importSaleEventsFromCsv rejects a zero quantity", () => {
  const csv = HEADER + "R-1,2026-08-19T10:00:00Z,WALLET-03,0,4500,EUR\n";
  const { events, issues } = importSaleEventsFromCsv(csv, "pilot-leather-01");
  assert.deepEqual(events, []);
  assert.match(issues[0].reason, /positive integer/);
});

test("importSaleEventsFromCsv keeps a valid currency and defaults a missing one to EUR", () => {
  const csv =
    HEADER +
    "R-1,2026-08-19T10:00:00Z,WALLET-03,1,4500,CHF\n" +
    "R-2,2026-08-19T10:00:00Z,WALLET-03,1,4500,\n";
  const { events } = importSaleEventsFromCsv(csv, "pilot-leather-01");
  assert.deepEqual(
    events.map((event) => [event.basket_id, event.currency]),
    [["R-1", "CHF"], ["R-2", "EUR"]],
  );
});

// Quality re-audit 2026-11-28: a closed_at without a UTC offset was read in
// the importing server's zone, so the same export landed on different days on
// a UTC host and a Rome laptop. Expected instants are from Python zoneinfo.
test("importSaleEventsFromCsv reads an offset-less closed_at as the store's wall-clock time", () => {
  const csv =
    "receipt_id,closed_at,sku,quantity,unit_price_cents\n" +
    "S-1,2026-08-19T23:30:00,X,1,1000\n" + // CEST, UTC+2
    "W-1,2026-01-15 09:05,X,1,1000\n" + // CET, UTC+1
    "D-1,2026-03-29T03:15:00,X,1,1000\n" + // the morning clocks went forward
    "E-1,2026-03-29T01:30:00,X,1,1000\n" + // still CET, 30 min before the change: needs the second pass
    "Z-1,2026-08-19T23:30:00Z,X,1,1000\n";
  const { events, issues } = importSaleEventsFromCsv(csv, "pilot-leather-01");
  assert.deepEqual(issues, []);
  assert.deepEqual(
    events.map((e) => e.closed_at),
    ["2026-08-19T21:30:00.000Z", "2026-01-15T08:05:00.000Z", "2026-03-29T01:15:00.000Z", "2026-03-29T00:30:00.000Z", "2026-08-19T23:30:00.000Z"],
  );
  const ny = importSaleEventsFromCsv(csv, "s", { timeZone: "America/New_York" });
  assert.equal(ny.events[0]!.closed_at, "2026-08-20T03:30:00.000Z");
});

test("importSaleEventsFromCsv rejects a closed_at it cannot place, and an unknown zone", () => {
  const csv =
    "receipt_id,closed_at,sku,quantity,unit_price_cents\n" +
    "A-1,19/08/2026 10:00,X,1,1000\n" +
    "B-1,Aug 19 2026 10:00,X,1,1000\n" +
    "C-1,2026-02-30T10:00:00,X,1,1000\n";
  const { events, issues } = importSaleEventsFromCsv(csv, "s");
  assert.equal(events.length, 0);
  assert.equal(issues.filter((i) => /closed_at is not a valid date-time/.test(i.reason)).length, 3);
  assert.throws(() => importSaleEventsFromCsv(csv, "s", { timeZone: "Europe/Atlantis" }), RangeError);
});

test("importSaleEventsFromCsv upper-cases a currency code and rejects one that is not ISO 4217", () => {
  const csv =
    "receipt_id,closed_at,sku,quantity,unit_price_cents,currency\n" +
    "A-1,2026-08-19T10:00:00Z,X,1,1000,usd\n" +
    "B-1,2026-08-19T10:00:00Z,X,1,1000,\n" +
    "C-1,2026-08-19T10:00:00Z,X,1,1000,US$\n" +
    "D-1,2026-08-19T10:00:00Z,X,1,1000,Euro\n";
  const { events, issues } = importSaleEventsFromCsv(csv, "s");
  assert.deepEqual(
    events.map((e) => [e.basket_id, e.currency]),
    [
      ["A-1", "USD"],
      ["B-1", "EUR"],
    ],
  );
  assert.equal(issues.filter((i) => /ISO 4217/.test(i.reason)).length, 2);
});

// 2026-11-19 and 2026-11-28 quality audits: a semicolon export (the usual
// Italian/European till format) imported 0 baskets, every row "missing".
test("importSaleEventsFromCsv reads a semicolon-delimited export with a byte-order mark", () => {
  const csv =
    "\uFEFFreceipt_id;closed_at;sku;quantity;unit_price_cents;description\n" +
    'RCP-1;2026-08-19T10:00:00+02:00;LEATHER-BAG-01;2;28500;"Borsa; pelle"\n' +
    "RCP-1;2026-08-19T10:00:00+02:00;DISC;1;-2000;\n";
  const { events, issues } = importSaleEventsFromCsv(csv, "pilot-leather-01");
  assert.deepEqual(issues, []);
  assert.equal(events.length, 1);
  assert.equal(events[0].total_cents, 2 * 28500 - 2000);
});

test("importSaleEventsFromCsv reports missing header columns once, naming them", () => {
  const csv = "scontrino;data;articolo;qta;prezzo\nR1;2026-08-19 10:00;X;1;285,00\nR2;2026-08-19 11:00;Y;1;90,00\n";
  const { events, issues } = importSaleEventsFromCsv(csv, "pilot-leather-01");
  assert.equal(events.length, 0);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].rowNumber, 1);
  assert.match(issues[0].reason, /missing column\(s\) receipt_id, closed_at, sku, quantity, unit_price_cents; found: scontrino, data/);
});

// Expected values from Python's zoneinfo with fold=0 (Temporal's
// "compatible" rule), not from this code. 2026-12-01 re-audit: Rome 02:30 on
// the autumn night occurs twice and was read as the later one (01:30Z).
test("posTimeToUtcIso reads repeated and skipped wall times like zoneinfo fold=0", () => {
  assert.equal(posTimeToUtcIso("2026-10-25T02:30:00"), "2026-10-25T00:30:00.000Z");
  assert.equal(posTimeToUtcIso("2026-03-29T02:30:00"), "2026-03-29T01:30:00.000Z");
  assert.equal(posTimeToUtcIso("2026-08-19T23:30:00.250"), "2026-08-19T21:30:00.250Z");
  assert.equal(posTimeToUtcIso("2026-11-01T00:30:00", "America/Havana"), "2026-11-01T04:30:00.000Z");
  assert.equal(posTimeToUtcIso("2026-03-08T00:30:00", "America/Havana"), "2026-03-08T05:30:00.000Z");
});
