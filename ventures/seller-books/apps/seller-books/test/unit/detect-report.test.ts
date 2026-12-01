// Which supported report a file is, so a file uploaded under the wrong report is named rather than refused
// with "missing required columns" (or, worse, read as the wrong platform).
import { readdirSync, readFileSync } from "node:fs";
import {
  betterReport,
  detectReports,
  MIN_REPORT_FIT,
  REPORTS,
  type ReportKey,
} from "@worker/services/importers";
import { parseEbayTransactionReport } from "@worker/services/importers/ebay";
import { measureHeaderFit, withArticle } from "@worker/services/importers/parse";
import { describe, expect, it } from "vitest";

const dir = new URL("../fixtures/", import.meta.url);
const fixture = (name: string) => readFileSync(new URL(name, dir), "utf8");

// Each report's fixture, and the report it is.
const OWN: Record<string, ReportKey> = {
  "amazon-date-range-report.csv": "amazon_date_range_report",
  "cashapp-report.csv": "cashapp_activity",
  "depop-sales.csv": "depop_sales_download",
  "ebay-transaction-report.csv": "ebay_transaction_report",
  "etsy-sold-orders.csv": "etsy_sold_orders",
  "etsy-statement.csv": "etsy_payment_statement",
  "mercari-sales-report.csv": "mercari_sales_report",
  "paypal-activity-download.csv": "paypal_activity_download",
  "poshmark-my-sales-report.csv": "poshmark_my_sales_report",
  "shopify-orders-export.csv": "shopify_orders_export",
  "shopify-payments-transactions.csv": "shopify_payments_transactions",
  "square-transactions.csv": "square_transactions",
  "tiktok-shop-statement.csv": "tiktok_shop_statement",
  "venmo-statement.csv": "venmo_statement",
  "walmart-recon-report.csv": "walmart_recon_report",
  "whatnot-orders-report.csv": "whatnot_orders_report",
};

describe("detectReports", () => {
  it("covers every report with a fixture", () => {
    expect(new Set(Object.values(OWN))).toEqual(new Set(Object.keys(REPORTS)));
  });

  for (const [name, key] of Object.entries(OWN)) {
    it(`ranks ${name} as ${key}, clear of every other report`, () => {
      const fits = detectReports(fixture(name));
      expect(fits[0]?.key).toBe(key);
      expect(fits[0]?.fit).toBeGreaterThanOrEqual(MIN_REPORT_FIT);
      for (const other of fits.slice(1)) expect(other.fit).toBeLessThan(MIN_REPORT_FIT);
    });

    it(`names ${key} for ${name} whatever report was chosen`, () => {
      const text = fixture(name);
      for (const chosen of Object.keys(REPORTS) as ReportKey[]) {
        expect(betterReport(text, chosen)?.key ?? null).toBe(chosen === key ? null : key);
      }
    });
  }

  it("names no report for a file from a marketplace the list does not have", () => {
    // These go through "Another platform: match the columns yourself". The Vinted sheet is read by the
    // Depop parser, with 4 matching columns: below the bar, so it is not called a Depop download.
    const others = readdirSync(dir).filter((n) => n.endsWith(".csv") && !(n in OWN));
    expect(others).toContain("vinted-sales-sheet.csv");
    for (const name of others) {
      expect(betterReport(fixture(name), "ebay_transaction_report"), name).toBeNull();
    }
  });

  it("reads only the start of a large file", () => {
    const text = fixture("poshmark-my-sales-report.csv");
    const [head, ...rows] = text.trimEnd().split("\n");
    const big = [head, ...Array.from({ length: 3000 }, () => rows).flat()].join("\n");
    expect(big.length).toBeGreaterThan(200_000);
    expect(detectReports(big)[0]?.key).toBe("poshmark_my_sales_report");
  });
});

describe("measureHeaderFit", () => {
  it("counts the known columns the header row has, and nothing outside a measurement", () => {
    const { result, fit } = measureHeaderFit(() =>
      parseEbayTransactionReport(fixture("ebay-transaction-report.csv")),
    );
    expect(result.sales.length).toBeGreaterThan(0);
    expect(fit).toBeGreaterThan(20);
    // Outside a measurement readTable records nothing (a second measurement starts from zero).
    parseEbayTransactionReport(fixture("ebay-transaction-report.csv"));
    expect(measureHeaderFit(() => 1).fit).toBe(0);
  });
});

describe("withArticle", () => {
  it("says an before a vowel", () => {
    expect(withArticle("eBay Transaction report")).toBe("an eBay Transaction report");
    expect(withArticle("Poshmark My Sales Report")).toBe("a Poshmark My Sales Report");
  });
});
