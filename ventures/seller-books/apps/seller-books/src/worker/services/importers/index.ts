// Importer registry: one entry per supported report. `detectReports` says which reports a file fits, so the
// upload form can name the right one when the seller picked another.
import type { Platform } from "@shared/enums";
import { parseAmazonDateRangeReport } from "./amazon";
import { parseCashAppReport } from "./cashapp";
import { parseDepopSales } from "./depop";
import { parseEbayTransactionReport } from "./ebay";
import { parseEtsySoldOrders, parseEtsyStatement } from "./etsy";
import { parseMercariSalesReport } from "./mercari";
import { type ImportParseResult, measureHeaderFit } from "./parse";
import { parsePaypalActivity } from "./paypal";
import { parsePoshmarkSalesReport } from "./poshmark";
import { parseShopifyOrders, parseShopifyPaymentsTransactions } from "./shopify";
import { parseSquareTransactions } from "./square";
import { parseTiktokShopStatement } from "./tiktok";
import { parseVenmoStatement } from "./venmo";
import { parseWalmartReconReport } from "./walmart";
import { parseWhatnotOrdersReport } from "./whatnot";

export type { ImportParseResult, ParsedCharge, ParsedFee, ParsedSale } from "./parse";
export { ImportFormatError } from "./parse";

export const REPORTS = {
  ebay_transaction_report: {
    platform: "ebay",
    label: "eBay: Transaction report (Payments > Reports)",
    parse: parseEbayTransactionReport,
  },
  poshmark_my_sales_report: {
    platform: "poshmark",
    label: "Poshmark: My Sales Report",
    parse: parsePoshmarkSalesReport,
  },
  mercari_sales_report: {
    platform: "mercari",
    label: "Mercari: Gross Sales Report",
    parse: parseMercariSalesReport,
  },
  whatnot_orders_report: {
    platform: "whatnot",
    label: "Whatnot: Seller weekly orders report",
    parse: parseWhatnotOrdersReport,
  },
  depop_sales_download: {
    platform: "depop",
    label: "Depop: sales download",
    parse: parseDepopSales,
  },
  etsy_sold_orders: {
    platform: "etsy",
    label: "Etsy: Orders file (EtsySoldOrders)",
    parse: parseEtsySoldOrders,
  },
  etsy_payment_statement: {
    platform: "etsy",
    label: "Etsy: payment account monthly statement",
    parse: parseEtsyStatement,
  },
  shopify_orders_export: {
    platform: "shopify",
    label: "Shopify: orders export (Orders > Export)",
    parse: parseShopifyOrders,
  },
  shopify_payments_transactions: {
    platform: "shopify",
    label: "Shopify Payments: transactions export (Finance > Payouts > View transactions)",
    parse: parseShopifyPaymentsTransactions,
  },
  amazon_date_range_report: {
    platform: "amazon",
    label: "Amazon: Date Range Report, transaction (Payments > Reports Repository)",
    parse: parseAmazonDateRangeReport,
  },
  tiktok_shop_statement: {
    platform: "tiktok",
    label:
      "TikTok Shop: statement, Order details sheet saved as CSV (Finances > Statements > Export)",
    parse: parseTiktokShopStatement,
  },
  square_transactions: {
    platform: "square",
    label: "Square: Transactions CSV (Transactions > Export), card reader and market sales",
    parse: parseSquareTransactions,
  },
  paypal_activity_download: {
    platform: "paypal",
    label:
      "PayPal: Activity download, CSV (Activity > Statements), sales paid by PayPal off the marketplaces",
    parse: parsePaypalActivity,
  },
  venmo_statement: {
    platform: "venmo",
    label:
      "Venmo: statement, CSV (Statements > Download CSV), sales paid by Venmo off the marketplaces",
    parse: parseVenmoStatement,
  },
  cashapp_activity: {
    platform: "cashapp",
    label:
      "Cash App: activity, CSV (cash.app > Statements > Transactions CSV), sales paid by Cash App off the marketplaces",
    parse: parseCashAppReport,
  },
  walmart_recon_report: {
    platform: "walmart",
    label: "Walmart Marketplace: reconciliation report, CSV (Payments > Statements > Download)",
    parse: parseWalmartReconReport,
  },
} as const satisfies Record<
  string,
  { platform: Platform; label: string; parse: (text: string) => ImportParseResult }
>;

export type ReportKey = keyof typeof REPORTS;
export const REPORT_KEYS = Object.keys(REPORTS) as [ReportKey, ...ReportKey[]];

export interface ReportFit {
  key: ReportKey;
  /** How many of the report's known columns the file's header row has. */
  fit: number;
}

/**
 * The reports a file reads as, best fit first: those whose parser accepts it and finds at least one sale or
 * charge, ranked by how many of the report's known columns the header has. A parser can accept another
 * platform's file (a Cash App activity file has eBay's required Date, Type and Net amount columns, so it
 * reads as one eBay sale and ten charges), so being accepted is not enough: the fit ranks them.
 */
export function detectReports(text: string): ReportFit[] {
  const out: ReportFit[] = [];
  text = headOf(text);
  for (const key of REPORT_KEYS) {
    try {
      const { result, fit } = measureHeaderFit(() => REPORTS[key].parse(text));
      if (result.sales.length + result.charges.length > 0) out.push({ key, fit });
    } catch {
      // Not this report.
    }
  }
  return out.sort((a, b) => b.fit - a.fit);
}

/**
 * Detection reads the start of the file only: the header is in its first 30 rows, and a few hundred data
 * rows are enough to find a sale, so a 5 MB report is not parsed seventeen times.
 */
const DETECT_BYTES = 64 * 1024;
function headOf(text: string): string {
  if (text.length <= DETECT_BYTES) return text;
  const cut = text.lastIndexOf("\n", DETECT_BYTES);
  return text.slice(0, cut > 0 ? cut : DETECT_BYTES);
}

/**
 * The fewest known columns a file must share with a report before it is named as that report. The real
 * reports in test/fixtures fit theirs with 8 to 25 columns; a file from another platform fits a wrong
 * report with 2 to 5 (a Vinted sheet fits Depop's with 4, and belongs in the column-matched import).
 */
export const MIN_REPORT_FIT = 6;

/**
 * The report a file plainly is, when it is not `chosen`: the best fit, provided it shares at least
 * MIN_REPORT_FIT columns with that report and fits strictly better than `chosen` and every other report (a
 * tie names no report, since either could be right).
 */
export function betterReport(text: string, chosen: ReportKey): ReportFit | null {
  const fits = detectReports(text);
  const best = fits[0];
  if (!best || best.key === chosen || best.fit < MIN_REPORT_FIT) return null;
  if (fits[1] && fits[1].fit === best.fit) return null;
  const mine = fits.find((f) => f.key === chosen)?.fit ?? -1;
  return best.fit > mine ? best : null;
}
