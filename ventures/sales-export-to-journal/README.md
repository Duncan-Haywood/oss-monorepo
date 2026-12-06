# Sales Export To Journal

Free browser tool: drop any Airbnb, Amazon, eBay, Etsy, Gumroad, YouTube AdSense, PayPal, Shopify, Square or Stripe
sales or payout export and it works out which platform wrote the file, proves the rows add up to the
payout, splits sales, fees and refunds (shipping and tax only where the export carries them separately), and downloads balanced month-split journals
for Xero, QuickBooks Online and QuickBooks Desktop (IIF). One front door for seventeen single-platform
journal tools (Ko-fi, Buy Me a Coffee and Teachable share one export layout, as do Patreon and Lemon
Squeezy); the file is read locally and never uploaded.

**Live tool:** https://marisstella.app/sales-export-to-journal/

## Run it

Open `index.html` in a browser. There is no build step, no account and no API
key; the work happens in your browser and nothing you paste is uploaded.

To run the tests (Node 20 or newer):

```
cd ventures/sales-export-to-journal && node --test '*.test.mjs'
```

## Files

- `index.html`: the tool's page.
- `calc.mjs`: the logic, kept separate from the page so it can be tested.
- `engines/*.mjs`: byte-for-byte copies of the single-platform tools' `calc.mjs`.
  After changing one of those tools, run
  `node ventures/sales-export-to-journal/copy-engines.mjs` (`--check` only
  reports); `engines.test.mjs` fails while any copy is out of step.
- `usage.mjs`: anonymous, opt-in-only usage counters (off by default; see
  `portfolio/usage/README.md` in the monorepo).
- `*.test.mjs`: tests for the logic and the page.

## License

All rights reserved. See `LICENSE`.

## No warranty

This tool is free and as-is. It is not legal, financial, tax or professional
advice and does not replace a qualified professional. You are responsible for
checking its output before relying on it. To the maximum extent permitted by
law, the authors accept no liability for any loss or damage arising from its use.

## Known gaps

From the first quality audit, 2026-12-01 ([audit file](../../portfolio/quality/audits/2026-12-01-sales-export-to-journal.json)):

- **Sales tax in Stripe payouts.** Stripe's payout export carries no tax or shipping amount, so the gross charge is booked to Sales and tax the seller must remit sits in revenue. The page says so. Shopify half closed 2026-12-02: an optional Shopify orders export (second file input) moves each matched order's Taxes to Sales Tax Payable and Shipping to shipping income; refunds and part payments take the order's share pro rata, which is exact for a full refund and an estimate for a partial one, and chargebacks are not split.
- Fixed in PR #21206 (re-audit 2026-12-01, [file](../../portfolio/quality/audits/2026-12-01-sales-export-to-journal-reaudit.json)): the Stripe Balance "all transactions" export is detected as Stripe, grouped by its Transfer payout and proved by its payout row, with chargeback adjustments booked as disputes; Etsy amounts in "Fees & Taxes" follow the row's type (ads, labels, tax, uncategorised) instead of all landing in Fees; Amazon "Cost of Advertising" rows go to advertising; the hub's scoring, confidence threshold and every sample's reconciliation are tested directly.
- The Xero manual-journal export writes account names in `*AccountCode`, which Xero matches by code.
