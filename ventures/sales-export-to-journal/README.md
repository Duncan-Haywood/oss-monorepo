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

- **Sales tax in Shopify and Stripe payouts.** Their payout exports carry no tax or shipping amount, so the gross charge is booked to Sales and tax the seller must remit sits in revenue. The page now says so; a tax-liability split needs the order export as a second input.
- **Stripe Balance "all transactions" export** (Title Case columns with a Transfer column) is detected as Gumroad in an 80/80/80 tie shown only as "close"; forced to Stripe it does not use Transfer as the payout id (`calc.mjs`, detection).
- **Etsy "Fees & Taxes" rows** go to Fees whatever the row type, so Etsy Ads and shipping labels are booked as fees (`../etsy-statement-to-journal/calc.mjs`, copied into `engines/etsy.mjs`).
- **The hub's detection scoring is weakly tested:** raising the confidence threshold to 0.99 or dropping the error penalty leaves every test green.
- The Xero manual-journal export writes account names in `*AccountCode`, which Xero matches by code.
