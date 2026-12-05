// Where each marketplace publishes its seller fees, and which fee kinds each importer reads from the
// platform's own report.
//
// Policy: Seller Books never computes a fee from an assumed rate. Every fee in the books comes from a
// column of the platform's own report (or, when the report gives only gross and net, the difference,
// stored as "marketplace_fee" and labelled as derived). So no rates are recorded here. A rate may be added
// only with the marketplace's own page URL, a verbatim quote and the date it was read (see `FeeRule`);
// test/unit/reference.test.ts enforces that shape.
//
// 2026-11-24: the official fee pages below could not be opened from the build environment, so no rate was
// recorded (`rules: []`). docs/RESEARCH-2026-11-24.md lists the unverified figures found by search, for the
// owner to confirm on the live pages.
// 2026-11-26: Mercari's fee page (article 169) and report article (541) rendered in a browser; its selling fee
// is recorded below with the verbatim sentence. eBay's help pages still answer with a bot check.
// 2026-12-02: eBay's selling fees page (id 4822) and reconciliation page (id 4847) opened from the build
// environment; the most-categories rate and the per-order fee are recorded below with their verbatim sentences.
import type { FeeKind, Platform } from "@shared/enums";

export interface FeeRule {
  kind: FeeKind;
  description: string;
  /** Verbatim sentence from the marketplace's own page. */
  quote: string;
  url: string;
  /** YYYY-MM-DD the page was read. */
  checkedOn: string;
}

export interface PlatformFeeSource {
  platform: Platform;
  officialPages: string[];
  /** Fee kinds the importer takes from report columns for this platform. */
  feesFromReport: FeeKind[];
  rules: FeeRule[];
  note: string;
}

export const FEE_SOURCES: PlatformFeeSource[] = [
  {
    platform: "ebay",
    officialPages: ["https://www.ebay.com/help/selling/fees-credits-invoices/selling-fees?id=4822"],
    feesFromReport: [
      "final_value",
      "per_order",
      "regulatory",
      "international",
      "advertising",
      "other",
    ],
    // Recorded for reference only: the importer still takes every fee from the report's own columns.
    rules: [
      {
        kind: "final_value",
        description:
          "13.6% final value fee on the total amount of the sale up to $7,500 per item in most categories (2.35% above; some categories differ)",
        quote: "13.6% on total amount of the sale up to $7,500 calculated per item",
        url: "https://www.ebay.com/help/selling/fees-credits-invoices/selling-fees?id=4822",
        checkedOn: "2026-12-02",
      },
      {
        kind: "per_order",
        description: "Per-order fee of $0.30 on orders of $10.00 or less, $0.40 above",
        quote:
          "For orders $10.00 or less the per order fee is $0.30, for orders over $10.00 the per order fee is $0.40.",
        url: "https://www.ebay.com/help/selling/fees-credits-invoices/selling-fees?id=4822",
        checkedOn: "2026-12-02",
      },
    ],
    note: "The Transaction report itemises each order's final value fee (variable and fixed parts) and other fees; promoted-listing fees arrive as separate “Other fee” rows. Claim and Payment dispute rows can be charges or credits (reconciliation help page id 4847, read 2026-12-02): a credit to the seller reverses the return rather than adding one. eBay's fee credits page (id 4128) answered with a bot check on 2026-12-02, so which fees come back on a refund is taken from the report's columns only.",
  },
  {
    platform: "poshmark",
    officialPages: ["https://support.poshmark.com/s/article/297755057?language=en_US"],
    feesFromReport: ["marketplace_fee", "other"],
    rules: [],
    note: "My Sales Report gives the order price and your net earnings; the difference (less any shipping discount and Texas seller fee tax) is recorded as Poshmark's fee.",
  },
  {
    platform: "mercari",
    officialPages: [
      "https://www.mercari.com/us/help_center/article/169/",
      "https://www.mercari.com/us/help_center/article/541/",
    ],
    feesFromReport: ["commission", "payment_processing", "other"],
    // Recorded for reference only: the importer still takes every fee from the report's own columns.
    rules: [
      {
        kind: "commission",
        description:
          "10% selling fee on item price plus buyer-paid shipping, for listings created or updated from 6 January 2025",
        quote:
          "A 10% selling fee of the combined amount of item price and buyer-paid shipping will be charged to the seller.",
        url: "https://www.mercari.com/us/help_center/article/169/",
        checkedOn: "2026-11-26",
      },
    ],
    note: "The Gross Sales Report itemises the selling fee, any payment processing fee and shipping adjustments; Mercari charges them when an order completes, so only completed orders are booked.",
  },
  {
    platform: "whatnot",
    officialPages: [
      "https://www.whatnot.com/seller/fees",
      "https://help.whatnot.com/hc/en-us/articles/4847069165965-Whatnot-seller-fees",
    ],
    feesFromReport: ["commission", "payment_processing", "other"],
    rules: [],
    note: "The weekly orders report itemises commission, payment processing and the taxes on both per transaction (help article 36772664621837, read 2026-11-26). Commission rates are tiered by four-week sales and category, so no single rate is recorded.",
  },
  {
    platform: "depop",
    officialPages: [
      "https://depophelp.zendesk.com/hc/en-gb/articles/360001791127-Seller-fees-and-charges",
    ],
    feesFromReport: ["payment_processing", "commission", "advertising"],
    rules: [],
    note: "The sales download itemises Depop Payments, selling and boosting fees per sale.",
  },
  {
    platform: "etsy",
    officialPages: ["https://www.etsy.com/legal/fees/"],
    feesFromReport: [
      "payment_processing",
      "transaction",
      "listing",
      "advertising",
      "regulatory",
      "other",
    ],
    rules: [],
    note: "Processing fees come from the Orders file; transaction, listing and ad fees from the payment account statement.",
  },
  {
    platform: "shopify",
    officialPages: [
      "https://help.shopify.com/en/manual/payments/shopify-payments/payouts/pay-periods-and-fees",
      "https://help.shopify.com/en/manual/payments/shopify-payments/payouts/view-details",
    ],
    feesFromReport: ["payment_processing", "other"],
    rules: [],
    note: "The Shopify Payments transactions export gives the fee on every charge (help page “Transaction CSV file columns”, read 2026-11-26); chargebacks, chargeback fees and other adjustments arrive as their own rows. Rates depend on the Shopify plan and card, so none is recorded. The monthly Shopify subscription is on the Shopify bill: add it as an expense unless it was paid from the Payments balance.",
  },
  {
    platform: "amazon",
    officialPages: ["https://sell.amazon.com/pricing"],
    feesFromReport: ["commission", "fulfillment", "regulatory", "advertising", "other"],
    rules: [],
    note: "The Date Range Report (transaction) gives selling (referral) fees, FBA fees and other transaction fees on every order row, and storage, advertising and the selling plan as their own rows. Referral rates vary by category and FBA fees by size tier, so none is recorded. Amazon's help pages could not be opened from the build environment on 2026-11-26.",
  },
  {
    platform: "tiktok",
    officialPages: ["https://seller-us.tiktok.com/university/essay?knowledge_id=2336057241700098"],
    feesFromReport: ["commission", "payment_processing", "advertising", "marketplace_fee", "other"],
    rules: [],
    note: "The statement's Order details sheet gives the referral fee, refund administration fee, transaction fee and affiliate (creator) commissions per order, with adjustments as their own rows. Seller University defines the total settlement amount as net sales + shipping + fees + adjustment amount. Referral rates vary by category and have changed (6% is widely quoted; an 8% rise from 2026-08-04 is reported but not confirmed on TikTok's own pages), so none is recorded. TikTok's help pages could not be opened from the build environment on 2026-11-26.",
  },
  {
    platform: "square",
    officialPages: ["https://squareup.com/help/us/en/article/5200-square-glossary"],
    feesFromReport: ["payment_processing"],
    rules: [],
    note: "The Transactions CSV gives Square's fee on every payment (glossary: \u201cFees: The amount of fees collected at the time of payment processing or service (excludes taxes)\u201d, read 2026-11-26). Rates depend on how the card was taken (tapped, keyed, online) and the seller's plan, so none is recorded. Cash payments carry no fee.",
  },
  {
    platform: "paypal",
    officialPages: ["https://www.paypal.com/us/webapps/mpp/merchant-fees"],
    feesFromReport: ["payment_processing", "other"],
    rules: [],
    note: "The Activity Download gives PayPal's fee on every payment in its Fee column (field reference: \u201cThe localized fee amount that is associated with the transaction\u201d, developer.paypal.com, read 2026-11-27); dispute and chargeback fees arrive as rows of their own. Rates depend on how the buyer paid and the account type, so none is recorded.",
  },
  {
    platform: "venmo",
    officialPages: ["https://help.venmo.com/cs/articles/business-profile-transaction-fees-vhel221"],
    feesFromReport: ["payment_processing"],
    rules: [],
    note: "The statement CSV has an Amount (fee) column per payment (seen empty on a personal statement; not confirmed on a business profile's). Venmo's help centre gives business-profile payments a standard rate of 1.9% + $0.10 of the payment total, deducted from it (read through a search excerpt, 2026-11-27); rates differ for tap-to-pay and personal goods-and-services payments, so none is recorded.",
  },
  {
    platform: "cashapp",
    officialPages: ["https://cash.app/help/us/en-us"],
    feesFromReport: ["payment_processing"],
    rules: [],
    note: "The activity CSV has a Fee column per row, written as a negative amount with Net Amount = Amount + Fee (seen on published exports' Bitcoin rows, read 2026-11-28; no business-account payment with a fee was seen). Cash App's help articles render in the browser and could not be read from this environment, so no rate is recorded: the fee is read from the file.",
  },
  {
    platform: "walmart",
    officialPages: [
      "https://marketplacelearn.walmart.com/guides/Taxes%20&%20payments/Payments/Payment-statements-and-transactions",
    ],
    feesFromReport: ["commission", "fulfillment", "other"],
    rules: [],
    note: "The reconciliation report gives each order line's amounts as rows of their own, each with an Amount Type; the guide lists Commission on product and Commission on shipping among them (read 2026-11-30). WFS fees and Fee/Reimbursement rows are read as fulfillment and other fees. Commission rates depend on the item's Contract Category, so none is recorded: the fee is read from the file.",
  },
];
