// The column-mapped CSV import (src/shared/column-mapping.ts, importers/mapped.ts). The file below is
// written for the test, not a platform's export: the point of this importer is that no layout is assumed.

import { readFileSync } from "node:fs";
import { type ColumnMapping, mappingProblems, suggestMapping } from "@shared/column-mapping";
import { ImportFormatError } from "@worker/services/importers";
import { headerRow, parseMappedCsv } from "@worker/services/importers/mapped";
import { describe, expect, it } from "vitest";

const FILE = [
  "My sales,,,,,,,",
  "Sold On,Order #,Listing,Sale Price,Shipping Paid,Tax,Commission,Processing,Payout",
  "2026-03-02,G-1001,Vintage denim jacket,120.00,12.00,9.60,-10.80,-3.40,117.80",
  "03/05/2026,G-1002,Wool overcoat,$250.00,0,0,(22.50),(7.30),220.20",
  "2026-03-09,G-1002,Wool overcoat second unit,80.00,0,0,7.20,2.40,70.40",
  "2026-03-20,G-1001,Vintage denim jacket returned,-120.00,-12.00,0,10.80,0,-121.20",
  "not a date,G-1003,Shirt,40.00,0,0,0,0,40.00",
  "",
].join("\n");

const MAPPING: ColumnMapping = {
  date: "Sold On",
  orderId: "Order #",
  title: "Listing",
  itemPrice: "Sale Price",
  shipping: "Shipping Paid",
  salesTax: "Tax",
  net: "Payout",
  fees: [
    { column: "Commission", kind: "commission" },
    { column: "Processing", kind: "payment_processing" },
  ],
};

describe("column-mapped import", () => {
  it("reads sales under a title line, with fees as charges whatever their sign", () => {
    const r = parseMappedCsv(FILE, "grailed", MAPPING);
    expect(r.platform).toBe("grailed");
    expect(r.reportKind).toBe("mapped_csv");
    const [a, b, c, refund] = r.sales;
    expect(a).toMatchObject({
      kind: "order",
      externalId: "G-1001",
      date: "2026-03-02",
      itemCents: 12000,
      shippingChargedCents: 1200,
      salesTaxCents: 960,
      netCents: 11780,
    });
    expect(a?.fees).toEqual([
      { kind: "commission", amountCents: 1080, sourceColumn: "Commission" },
      { kind: "payment_processing", amountCents: 340, sourceColumn: "Processing" },
    ]);
    expect(b).toMatchObject({ date: "2026-03-05", itemCents: 25000, externalId: "G-1002" });
    expect(b?.fees.map((f) => f.amountCents)).toEqual([2250, 730]);
    // The same order number again in one file is a second sale, keyed so a re-import matches it.
    expect(c?.externalId).toBe("G-1002:2");
    // A negative price is a refund: item and shipping back, fees credited (negative).
    expect(refund).toMatchObject({
      kind: "refund",
      refundCents: 13200,
      itemCents: 0,
      externalId: "G-1001:2",
    });
    expect(refund?.fees).toEqual([
      { kind: "commission", amountCents: -1080, sourceColumn: "Commission" },
    ]);
    expect(r.skipped).toEqual([{ line: 7, reason: 'Unreadable date "not a date"' }]);
  });

  it("is stable: the same file twice gives the same external ids", () => {
    const ids = (t: string) => parseMappedCsv(t, "stockx", MAPPING).sales.map((s) => s.externalId);
    expect(ids(FILE)).toEqual(ids(FILE));
  });

  it("refuses a mapping that names a column the file lacks, or one column twice", () => {
    expect(() => parseMappedCsv(FILE, "vinted", { ...MAPPING, net: "Total payout" })).toThrow(
      ImportFormatError,
    );
    const problems = mappingProblems(
      { date: "Sold On", itemPrice: "Sale Price", net: "Sale Price" },
      headerRow(FILE),
    );
    expect(problems.join(" ")).toMatch(/chosen for both/);
    expect(mappingProblems({ date: "", itemPrice: "Sale Price" }, headerRow(FILE))[0]).toMatch(
      /Choose the column for Sale date/,
    );
  });

  it("warns when there is no net column, and adds a refund column's refund beside the sale", () => {
    const text = "Date,Price,Refunded\n2026-04-01,50.00,50.00\n";
    const r = parseMappedCsv(text, "other", {
      date: "Date",
      itemPrice: "Price",
      refund: "Refunded",
    });
    expect(r.sales.map((s) => [s.kind, s.itemCents, s.refundCents])).toEqual([
      ["order", 5000, 0],
      ["refund", 0, 5000],
    ]);
    expect(r.warnings.join(" ")).toMatch(/No net payout column/);
  });

  it("finds the header row below a preamble", () => {
    expect(headerRow(FILE, MAPPING)[0]).toBe("Sold On");
  });

  it("suggests a mapping from header names, fees as fees, each column once", () => {
    const s = suggestMapping(headerRow(FILE));
    expect(s.fields).toMatchObject({
      date: "Sold On",
      orderId: "Order #",
      title: "Listing",
      itemPrice: "Sale Price",
      shipping: "Shipping Paid",
      salesTax: "Tax",
      net: "Payout",
    });
    // "Processing" names no fee, so it is left for the seller to choose rather than guessed.
    expect(s.fees).toEqual([{ column: "Commission", kind: "commission" }]);
    expect(Object.values(s.fields)).not.toContain("Processing");
    expect(suggestMapping(["Date", "Price", "Payment processing fee", "Boost fee"]).fees).toEqual([
      { column: "Payment processing fee", kind: "payment_processing" },
      { column: "Boost fee", kind: "advertising" },
    ]);
  });
});

// Reverb's orders export: its help article lists the fields (Order ID, Order Total, Shipping Cost, Order
// Status, Selling Fee, Reverb Payments Fee, Bump Fee, Shipping Label Fee, Total Fees, Order Payout, Refund
// Status...) but not their exact header text, so these headers are written from that list for the test.
// It is not a Reverb export: the seller confirms every column.
const REVERB_LIKE = [
  "Order ID,Order Date,Title,SKU,Quantity,Order Status,Shipping Provider,Shipping Cost,Tax Amount,Tax Responsible Party,Order Total,Selling Fee,Reverb Payments Fee,Bump Fee,Shipping Label Fee,Total Fees,Order Payout,Refund Status",
  "R-1,2026-05-02,Fender Telecaster,TELE-1,1,Shipped,UPS,40.00,60.00,Reverb,1100.00,52.00,35.00,10.00,38.00,135.00,965.00,",
  "R-2,2026-05-04,Boss DS-1,DS1,1,Cancelled,,8.00,4.00,Reverb,62.00,0,0,0,0,0,0,",
  "R-3,2026-05-06,Pedal case,CASE,1,Delivered,USPS,5.00,0,,25.00,1.25,1.00,0,6.00,8.25,16.75,Refunded",
  "",
].join("\n");

describe("an order-total export like Reverb's", () => {
  it("suggests the parts, never a total-fees column beside them, and no status column as money", () => {
    const s = suggestMapping(headerRow(REVERB_LIKE));
    expect(s.fields).toMatchObject({
      orderId: "Order ID",
      date: "Order Date",
      status: "Order Status",
      shipping: "Shipping Cost",
      salesTax: "Tax Amount",
      shippingLabel: "Shipping Label Fee",
      net: "Order Payout",
      itemPrice: "Order Total",
    });
    expect(s.fields.refund).toBeUndefined();
    expect(Object.values(s.fields)).not.toContain("Shipping Provider");
    expect(Object.values(s.fields)).not.toContain("Tax Responsible Party");
    expect(s.fees).toEqual([
      { column: "Selling Fee", kind: "commission" },
      { column: "Reverb Payments Fee", kind: "payment_processing" },
      { column: "Bump Fee", kind: "advertising" },
    ]);
    expect(s.priceIncludes).toEqual(["shipping", "salesTax"]);
    // A total is still offered when it is the file's only fee column.
    expect(suggestMapping(["Date", "Price", "Total Fees"]).fees).toEqual([
      { column: "Total Fees", kind: "marketplace_fee" },
    ]);
  });

  it("takes shipping and tax out of the total, and leaves cancelled orders out", () => {
    const s = suggestMapping(headerRow(REVERB_LIKE));
    const mapping: ColumnMapping = {
      ...s.fields,
      date: s.fields.date ?? "",
      itemPrice: s.fields.itemPrice ?? "",
      fees: s.fees,
      priceIncludes: s.priceIncludes,
    };
    const r = parseMappedCsv(REVERB_LIKE, "reverb", mapping);
    expect(r.platform).toBe("reverb");
    expect(
      r.sales.map((x) => [x.externalId, x.itemCents, x.shippingChargedCents, x.salesTaxCents]),
    ).toEqual([
      ["R-1", 100000, 4000, 6000],
      ["R-3", 2000, 500, 0],
    ]);
    expect(r.sales[0]?.fees.map((f) => f.amountCents)).toEqual([5200, 3500, 1000]);
    expect(r.sales[0]).toMatchObject({ shippingLabelCents: 3800, netCents: 96500 });
    expect(r.skipped).toEqual([{ line: 3, reason: 'Order status "Cancelled": not a sale' }]);
  });

  it("without the ticks the total is the price, and a tick needs its column", () => {
    const base: ColumnMapping = { date: "Order Date", itemPrice: "Order Total" };
    expect(parseMappedCsv(REVERB_LIKE, "reverb", base).sales[0]?.itemCents).toBe(110000);
    expect(
      mappingProblems({ ...base, priceIncludes: ["shipping"] }, headerRow(REVERB_LIKE)),
    ).toEqual(["The price includes shipping the buyer paid: choose that column too."]);
  });

  it("refunds a negative total without its tax, and skips a total smaller than its parts", () => {
    const text = [
      "Date,Total,Shipping,Tax",
      "2026-06-01,-141.60,12.00,9.60",
      "2026-06-02,10.00,12.00,0",
      "",
    ].join("\n");
    const r = parseMappedCsv(text, "other", {
      date: "Date",
      itemPrice: "Total",
      shipping: "Shipping",
      salesTax: "Tax",
      priceIncludes: ["shipping", "salesTax"],
    });
    expect(r.sales.map((x) => [x.kind, x.refundCents])).toEqual([["refund", 13200]]);
    expect(r.skipped[0]?.reason).toMatch(/more than the total/);
  });
});

// The worked month on the site's /reverb-taxes page (seller-books-site/src/pages.mjs, REVERB_EXAMPLE) is this
// fixture, invented in the same field layout as REVERB_LIKE. Here it goes through the real import with the
// suggested mapping, so the page's figures are what the importer books.
describe("the /reverb-taxes worked month", () => {
  const text = readFileSync(new URL("../fixtures/reverb-orders-like.csv", import.meta.url), "utf8");
  const s = suggestMapping(headerRow(text));
  const r = parseMappedCsv(text, "reverb", {
    ...s.fields,
    date: s.fields.date ?? "",
    itemPrice: s.fields.itemPrice ?? "",
    fees: s.fees,
    priceIncludes: s.priceIncludes,
  });

  it("books three sales, item and shipping apart from Reverb's tax, and skips the cancelled order", () => {
    expect(
      r.sales.map((x) => [x.externalId, x.itemCents, x.shippingChargedCents, x.salesTaxCents]),
    ).toEqual([
      ["R-101", 90000, 6000, 7200],
      ["R-102", 9500, 800, 0],
      ["R-104", 70000, 5000, 5600],
    ]);
    expect(r.skipped).toEqual([{ line: 4, reason: 'Order status "Cancelled": not a sale' }]);
  });

  it("files each fee on its own line and leaves the total-fees column out", () => {
    expect(r.sales.map((x) => x.fees.map((f) => [f.kind, f.amountCents]))).toEqual([
      [
        ["commission", 4800],
        ["payment_processing", 3341],
        ["advertising", 900],
      ],
      [
        ["commission", 515],
        ["payment_processing", 378],
      ],
      [
        ["commission", 3750],
        ["payment_processing", 2620],
      ],
    ]);
    expect(r.sales.map((x) => [x.shippingLabelCents, x.netCents])).toEqual([
      [4500, 82459],
      [950, 8457],
      [5200, 63430],
    ]);
  });
});

// Discogs: its help article on transaction history lists the fee statement's columns (order number, the
// fee tax's country, rate and amount, the Discogs fee, the PayPal fee, the payout, each with a currency
// column) but the orders export's exact header text was not seen, so these headers are written for the
// test from that description. It is not a Discogs export: the seller confirms every column.
const DISCOGS_LIKE = [
  "Order Number,Order Date,Item,Status,Item Price,Shipping,Tax Amount,Marketplace Facilitator Tax,Discogs Fee,Fee Tax Country,Fee Tax Rate,Fee Tax Amount,PayPal Fee,PayPal Fee Currency,Total Payout",
  "D-1,2026-06-01,Blue Note LP,Shipped,40.00,6.00,0,3.68,4.14,GB,20,0.83,1.90,USD,39.13",
  "",
].join("\n");

describe("a fee statement like Discogs'", () => {
  it("suggests the tax on the fee as a fee, never as sales tax, and no rate or facilitator tax as money", () => {
    const s = suggestMapping(headerRow(DISCOGS_LIKE));
    expect(s.fields).toMatchObject({
      orderId: "Order Number",
      date: "Order Date",
      status: "Status",
      itemPrice: "Item Price",
      shipping: "Shipping",
      salesTax: "Tax Amount",
      net: "Total Payout",
    });
    expect(s.fees).toEqual([
      { column: "Discogs Fee", kind: "marketplace_fee" },
      { column: "Fee Tax Amount", kind: "other" },
      { column: "PayPal Fee", kind: "payment_processing" },
    ]);
    const suggested = [...Object.values(s.fields), ...s.fees.map((f) => f.column)];
    for (const c of ["Marketplace Facilitator Tax", "Fee Tax Rate", "Fee Tax Country"])
      expect(suggested).not.toContain(c);
  });

  it("files the three fees and keeps the fee tax out of the sale's tax", () => {
    const s = suggestMapping(headerRow(DISCOGS_LIKE));
    const mapping: ColumnMapping = {
      ...s.fields,
      date: s.fields.date ?? "",
      itemPrice: s.fields.itemPrice ?? "",
      fees: s.fees,
    };
    const r = parseMappedCsv(DISCOGS_LIKE, "discogs", mapping);
    expect(r.platform).toBe("discogs");
    expect(
      r.sales.map((x) => [x.externalId, x.itemCents, x.shippingChargedCents, x.salesTaxCents]),
    ).toEqual([["D-1", 4000, 600, 0]]);
    expect(r.sales[0]?.fees.map((f) => [f.kind, f.amountCents])).toEqual([
      ["marketplace_fee", 414],
      ["other", 83],
      ["payment_processing", 190],
    ]);
  });
});

// The worked month on the site's /discogs-taxes page (seller-books-site/src/pages.mjs, DISCOGS_EXAMPLE) is
// this fixture, invented in the same layout as DISCOGS_LIKE. It goes through the real import with the
// suggested mapping, so the page's figures are what the importer books: the tax Discogs collected stays out
// (no column of it is suggested), the cancelled order is skipped, and the fees land on their own lines.
describe("the /discogs-taxes worked month", () => {
  const text = readFileSync(
    new URL("../fixtures/discogs-orders-like.csv", import.meta.url),
    "utf8",
  );
  const s = suggestMapping(headerRow(text));
  const r = parseMappedCsv(text, "discogs", {
    ...s.fields,
    date: s.fields.date ?? "",
    itemPrice: s.fields.itemPrice ?? "",
    fees: s.fees,
    priceIncludes: s.priceIncludes,
  });

  it("books three sales with no sales tax of the seller's, and skips the cancelled order", () => {
    expect(
      r.sales.map((x) => [x.externalId, x.itemCents, x.shippingChargedCents, x.salesTaxCents]),
    ).toEqual([
      ["D-201", 4500, 600, 0],
      ["D-202", 8000, 800, 0],
      ["D-204", 3000, 600, 0],
    ]);
    expect(r.skipped).toEqual([{ line: 4, reason: 'Order status "Cancelled": not a sale' }]);
  });

  it("files the Discogs fee and the PayPal fee, and the payout is the sale less them", () => {
    expect(r.sales.map((x) => x.fees.map((f) => [f.kind, f.amountCents]))).toEqual([
      [
        ["marketplace_fee", 459],
        ["payment_processing", 213],
      ],
      [
        ["marketplace_fee", 880],
        ["payment_processing", 362],
      ],
      [
        ["marketplace_fee", 360],
        ["payment_processing", 166],
      ],
    ]);
    expect(r.sales.map((x) => x.netCents)).toEqual([4428, 7558, 3074]);
  });
});

// The worked month on the site's /grailed-taxes page (seller-books-site/src/pages.mjs, GRAILED_EXAMPLE) is
// this fixture: an invented sheet of sold listings, since Grailed offers no sales export (docs/IMPORTERS.md).
// It goes through the real import with the suggested mapping, so the page's figures are what the importer
// books: the tax Grailed collected stays out (no column of it is suggested), the cancelled order is skipped,
// the commission and processing fee land on their own lines and the label is postage.
describe("the /grailed-taxes worked month", () => {
  const text = readFileSync(
    new URL("../fixtures/grailed-sales-sheet.csv", import.meta.url),
    "utf8",
  );
  const s = suggestMapping(headerRow(text));
  const r = parseMappedCsv(text, "grailed", {
    ...s.fields,
    date: s.fields.date ?? "",
    itemPrice: s.fields.itemPrice ?? "",
    fees: s.fees,
    priceIncludes: s.priceIncludes,
  });

  it("suggests every column but the tax Grailed collected", () => {
    expect(s.fields).toEqual({
      orderId: "Order ID",
      date: "Sold Date",
      title: "Item",
      status: "Status",
      itemPrice: "Sold Price",
      shipping: "Shipping",
      shippingLabel: "Shipping Label",
      net: "Payout",
    });
    expect(s.fees).toEqual([
      { column: "Grailed Commission", kind: "commission" },
      { column: "Processing Fee", kind: "payment_processing" },
    ]);
    expect(s.priceIncludes).toEqual([]);
  });

  it("books three sales with no sales tax of the seller's, and skips the cancelled order", () => {
    expect(
      r.sales.map((x) => [
        x.externalId,
        x.itemCents,
        x.shippingChargedCents,
        x.salesTaxCents,
        x.shippingLabelCents,
      ]),
    ).toEqual([
      ["G-301", 14000, 1500, 0, 950],
      ["G-302", 9500, 1200, 0, 875],
      ["G-304", 38000, 0, 0, 1420],
    ]);
    expect(r.skipped).toEqual([{ line: 4, reason: 'Order status "Cancelled": not a sale' }]);
  });

  it("files the commission and the processing fee, and the payout is the sale less them and the label", () => {
    expect(r.sales.map((x) => x.fees.map((f) => [f.kind, f.amountCents]))).toEqual([
      [
        ["commission", 1260],
        ["payment_processing", 590],
      ],
      [
        ["commission", 570],
        ["payment_processing", 420],
      ],
      [
        ["commission", 3420],
        ["payment_processing", 1375],
      ],
    ]);
    expect(r.sales.map((x) => x.netCents)).toEqual([12700, 8835, 31785]);
  });
});

// The worked month on the site's /offerup-taxes page (seller-books-site/src/pages.mjs, OFFERUP_EXAMPLE) is
// this invented sheet of shipped OfferUp sales: OfferUp documents no sales export, so it is the kind of sheet a
// seller keeps. With the suggested mapping, the tax OfferUp collected is left out, the service fee is a fee
// (line 10) and the cancelled order is skipped. seller-books-site/test/offerup-taxes.test.mjs re-reads it.
describe("the /offerup-taxes worked month", () => {
  const text = readFileSync(
    new URL("../fixtures/offerup-shipped-sales.csv", import.meta.url),
    "utf8",
  );
  const s = suggestMapping(headerRow(text));
  const r = parseMappedCsv(text, "offerup", {
    ...s.fields,
    date: s.fields.date ?? "",
    itemPrice: s.fields.itemPrice ?? "",
    fees: s.fees,
    priceIncludes: s.priceIncludes,
  });

  it("suggests every column but the tax OfferUp collected", () => {
    expect(s.fields).toEqual({
      orderId: "Order ID",
      date: "Sold Date",
      title: "Item",
      status: "Status",
      itemPrice: "Sale Price",
      net: "Payout",
    });
    expect(s.fees).toEqual([{ column: "Service Fee", kind: "marketplace_fee" }]);
    expect(s.priceIncludes).toEqual([]);
  });

  it("books three sales with no sales tax of the seller's, and skips the cancelled order", () => {
    expect(r.platform).toBe("offerup");
    expect(r.sales.map((x) => [x.externalId, x.itemCents, x.salesTaxCents, x.netCents])).toEqual([
      ["O-501", 8500, 0, 7520],
      ["O-502", 6400, 0, 5655],
      ["O-504", 15000, 0, 13180],
    ]);
    expect(r.sales.map((x) => x.fees.map((f) => [f.kind, f.amountCents]))).toEqual([
      [["marketplace_fee", 980]],
      [["marketplace_fee", 745]],
      [["marketplace_fee", 1820]],
    ]);
    expect(r.skipped).toEqual([{ line: 4, reason: 'Order status "Cancelled": not a sale' }]);
  });
});

// The worked month on the site's /bonanza-taxes page (seller-books-site/src/pages.mjs, BONANZA_EXAMPLE) is
// this invented sheet: Bonanza publishes no sales export header text, so it is the kind of sheet a seller
// keeps. Bonanza collects the tax itself in the marketplace facilitator states and the seller's own tax rules
// apply in the rest (docs/IMPORTERS.md, "Bonanza"), so the sheet has both columns. The suggester leaves out
// "Tax Collected by Bonanza" and takes "Your Sales Tax", the seller's own. seller-books-site/test/bonanza-taxes.test.mjs
// re-reads the file.
describe("the /bonanza-taxes worked month", () => {
  const text = readFileSync(
    new URL("../fixtures/bonanza-sales-sheet.csv", import.meta.url),
    "utf8",
  );
  const s = suggestMapping(headerRow(text), "bonanza");
  const r = parseMappedCsv(text, "bonanza", {
    ...s.fields,
    date: s.fields.date ?? "",
    itemPrice: s.fields.itemPrice ?? "",
    fees: s.fees,
    priceIncludes: s.priceIncludes,
  });

  it("suggests the seller's own tax column, not the tax Bonanza collected", () => {
    expect(s.fields).toEqual({
      orderId: "Order Number",
      date: "Sold On",
      title: "Listing Title",
      status: "Order Status",
      itemPrice: "Sale Price",
      shipping: "Shipping Charged",
      salesTax: "Your Sales Tax",
      net: "Payout",
    });
    expect(s.fees).toEqual([{ column: "Bonanza Fee", kind: "marketplace_fee" }]);
  });

  it("books three sales, the seller's tax only where their own rule charged it, and skips the cancelled order", () => {
    expect(r.platform).toBe("bonanza");
    expect(
      r.sales.map((x) => [
        x.externalId,
        x.itemCents,
        x.shippingChargedCents,
        x.salesTaxCents,
        x.netCents,
      ]),
    ).toEqual([
      ["B-701", 4800, 950, 0, 5140],
      ["B-702", 3600, 800, 243, 4223],
      ["B-704", 9500, 1200, 0, 9525],
    ]);
    expect(r.sales.map((x) => x.fees.map((f) => [f.kind, f.amountCents]))).toEqual([
      [["marketplace_fee", 610]],
      [["marketplace_fee", 420]],
      [["marketplace_fee", 1175]],
    ]);
    expect(r.skipped).toEqual([{ line: 4, reason: 'Order status "Cancelled": not a sale' }]);
  });
});

describe("a tax column that says who collected it", () => {
  const tax = (h: string) => suggestMapping(["Date", "Price", h]).fields.salesTax;
  it("is the marketplace's when it names anyone but the seller", () => {
    expect(tax("Tax Collected by Bonanza")).toBeUndefined();
    expect(tax("Sales tax remitted by marketplace")).toBeUndefined();
  });
  it("is the seller's when it names the seller", () => {
    expect(tax("Tax collected by seller")).toBe("Tax collected by seller");
    expect(tax("Sales tax collected by you")).toBe("Sales tax collected by you");
    expect(tax("Sales Tax")).toBe("Sales Tax");
  });
});

// The worked month on the site's /vinted-taxes page (seller-books-site/src/pages.mjs, VINTED_EXAMPLE) is this
// invented sheet of sold listings: Vinted documents no sales export (docs/IMPORTERS.md). Vinted says sellers pay
// no selling fee and the buyer pays "the Vinted fee" at checkout (vinted.com/help/1653), so the sheet's
// "Vinted Fee" column is the buyer's: imported as Vinted it is not suggested as a fee, the payout is the price,
// and Schedule C line 10 stays empty. seller-books-site/test/vinted-taxes.test.mjs re-reads the file.
describe("the /vinted-taxes worked month", () => {
  const text = readFileSync(new URL("../fixtures/vinted-sales-sheet.csv", import.meta.url), "utf8");
  const s = suggestMapping(headerRow(text), "vinted");
  const r = parseMappedCsv(text, "vinted", {
    ...s.fields,
    date: s.fields.date ?? "",
    itemPrice: s.fields.itemPrice ?? "",
    fees: s.fees,
    priceIncludes: s.priceIncludes,
  });

  it("suggests no fee: the Vinted fee is the buyer's, and the tax Vinted collected stays out", () => {
    expect(s.fields).toEqual({
      orderId: "Order ID",
      date: "Sold Date",
      title: "Item",
      status: "Status",
      itemPrice: "Item Price",
      net: "Payout",
    });
    expect(s.fees).toEqual([]);
    expect(s.buyerFees).toEqual(["Vinted Fee"]);
  });

  it("books three sales at their price, nothing taken off, and skips the cancelled order", () => {
    expect(
      r.sales.map((x) => [x.externalId, x.itemCents, x.salesTaxCents, x.fees.length, x.netCents]),
    ).toEqual([
      ["V-701", 3800, 0, 0, 3800],
      ["V-702", 4500, 0, 0, 4500],
      ["V-704", 6000, 0, 0, 6000],
    ]);
    expect(r.skipped).toEqual([{ line: 4, reason: 'Order status "Cancelled": not a sale' }]);
  });
});

describe("a fee the buyer paid is not suggested as the seller's", () => {
  it("leaves out buyer-protection and buyer fees on any platform, and keeps the seller's own", () => {
    const s = suggestMapping([
      "Date",
      "Price",
      "Buyer Protection Fee",
      "Buyer Fee",
      "Selling Fee",
      "Payout",
    ]);
    expect(s.fees).toEqual([{ column: "Selling Fee", kind: "commission" }]);
    expect(s.buyerFees).toEqual(["Buyer Protection Fee", "Buyer Fee"]);
  });

  it('reads "Vinted Fee" as the buyer\'s only when the file is imported as Vinted', () => {
    expect(suggestMapping(["Date", "Price", "Vinted Fee"], "vinted").fees).toEqual([]);
    expect(suggestMapping(["Date", "Price", "Vinted Fee"], "other").fees).toEqual([
      { column: "Vinted Fee", kind: "marketplace_fee" },
    ]);
    // A Vinted seller's own paid extras are still the seller's cost.
    expect(suggestMapping(["Date", "Price", "Bump Fee"], "vinted").fees).toEqual([
      { column: "Bump Fee", kind: "advertising" },
    ]);
  });
});

// The broker's year on the site's /ticket-resale-taxes page (seller-books-site/src/pages.mjs, BROKER_EXAMPLE)
// is this invented sheet of ticket sales: no ticket site's export is built in, so it comes in as "Another
// marketplace" with its columns matched. The seller fee is a commission (line 10), nothing is taken as sales tax, and
// the cancelled show is skipped. seller-books-site/test/ticket-resale-taxes.test.mjs re-reads the file.
describe("the /ticket-resale-taxes broker's sales", () => {
  const text = readFileSync(
    new URL("../fixtures/ticket-resale-sales.csv", import.meta.url),
    "utf8",
  );
  const s = suggestMapping(headerRow(text));
  const r = parseMappedCsv(text, "other", {
    ...s.fields,
    date: s.fields.date ?? "",
    itemPrice: s.fields.itemPrice ?? "",
    fees: s.fees,
    priceIncludes: s.priceIncludes,
  });

  it("suggests every column, with the seller fee as a commission (line 10)", () => {
    expect(s.fields).toEqual({
      orderId: "Order ID",
      date: "Sold Date",
      title: "Item",
      status: "Status",
      itemPrice: "Sale Price",
      net: "Payout",
    });
    expect(s.fees).toEqual([{ column: "Seller Fee", kind: "commission" }]);
    expect(s.priceIncludes).toEqual([]);
  });

  it("books three sales and skips the cancelled show", () => {
    expect(r.platform).toBe("other");
    expect(r.sales.map((x) => [x.externalId, x.itemCents, x.salesTaxCents, x.netCents])).toEqual([
      ["T-701", 36000, 0, 30600],
      ["T-702", 28000, 0, 23800],
      ["T-704", 90000, 0, 76500],
    ]);
    expect(r.sales.map((x) => x.fees.map((f) => [f.kind, f.amountCents]))).toEqual([
      [["commission", 5400]],
      [["commission", 4200]],
      [["commission", 13500]],
    ]);
    expect(r.skipped).toEqual([{ line: 4, reason: 'Order status "Cancelled": not a sale' }]);
  });
});

// The worked month on the site's /antique-mall-booth-taxes page (seller-books-site/src/pages.mjs,
// MALL_EXAMPLE) is this invented antique mall dealer statement: malls use many systems and none publishes a
// layout, so it is imported as "Another marketplace" with the columns the dealer names. The commission and
// the card fee are fees (line 10), the voided ticket is skipped and the return is a refund with its
// commission credited back. A mall that files the sales tax under its own permit: leave "Sales Tax" out, and
// no tax is the dealer's. A dealer who files it: keep it, and the tax handed back on the return lowers it.
// seller-books-site/test/antique-mall-booth-taxes.test.mjs re-reads the file.
describe("the /antique-mall-booth-taxes worked month", () => {
  const text = readFileSync(
    new URL("../fixtures/antique-mall-statement.csv", import.meta.url),
    "utf8",
  );
  const s = suggestMapping(headerRow(text), "other");
  const mapping: ColumnMapping = {
    ...s.fields,
    date: s.fields.date ?? "",
    itemPrice: s.fields.itemPrice ?? "",
    fees: s.fees,
    priceIncludes: s.priceIncludes,
  };
  const { salesTax: _tax, ...mallFiles } = mapping;

  it("suggests the sold price (not the tag), both fees and the net", () => {
    expect(s.fields).toEqual({
      orderId: "Sale No",
      date: "Date",
      title: "Description",
      itemPrice: "Sold Price",
      salesTax: "Sales Tax",
      net: "Dealer Net",
      status: "Status",
    });
    expect(s.fees).toEqual([
      { column: "Commission", kind: "commission" },
      { column: "Card Fee", kind: "payment_processing" },
    ]);
  });

  it("books four sales and a return, skipping the voided ticket", () => {
    const r = parseMappedCsv(text, "other", mallFiles);
    expect(
      r.sales.map((x) => [
        x.kind,
        x.externalId,
        x.itemCents,
        x.refundCents,
        x.salesTaxCents,
        x.netCents,
      ]),
    ).toEqual([
      ["order", "M-1041", 4800, 0, 0, 4176],
      ["order", "M-1057", 8550, 0, 0, 7695],
      ["order", "M-1078", 3600, 0, 0, 3132],
      ["order", "M-1102", 10800, 0, 0, 9396],
      ["refund", "M-1078R", 0, 3600, 0, -3240],
    ]);
    expect(r.sales.map((x) => x.fees.map((f) => [f.kind, f.amountCents]))).toEqual([
      [
        ["commission", 480],
        ["payment_processing", 144],
      ],
      [["commission", 855]],
      [
        ["commission", 360],
        ["payment_processing", 108],
      ],
      [
        ["commission", 1080],
        ["payment_processing", 324],
      ],
      [["commission", -360]],
    ]);
    expect(r.skipped).toEqual([{ line: 4, reason: 'Order status "Voided": not a sale' }]);
  });

  it("a dealer who files the tax keeps the column: collected on sales, handed back on the return", () => {
    const r = parseMappedCsv(text, "other", mapping);
    expect(r.sales.map((x) => [x.kind, x.salesTaxCents, x.refundCents])).toEqual([
      ["order", 336, 0],
      ["order", 599, 0],
      ["order", 252, 0],
      ["order", 756, 0],
      ["refund", 252, 3600],
    ]);
  });
});
