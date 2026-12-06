# Shopify Payout To Journal

Free browser tool that turns a Shopify Payments payout transactions export into balanced accounting
journals for Xero, QuickBooks Online and QuickBooks Desktop (IIF). It proves the transactions add up
to the payout (from a payout row, or a deposit typed in from the bank), books gross order payments,
Shopify fees, refunds, chargebacks and shipping-label purchases separately instead of the net
deposit, splits a payout that straddles a month end into one journal per month, and balances each to
a Shopify clearing account. Rows no rule recognises are journalled to an uncategorised account
rather than dropped. The export is read locally and never uploaded.

**Live tool:** https://marisstella.app/shopify-payout-to-journal/

## Run it

Open `index.html` in a browser. There is no build step, no account and no API
key; the work happens in your browser and nothing you paste is uploaded.

To run the tests (Node 20 or newer):

```
node --test ventures/shopify-payout-to-journal/
```

## Files

- `index.html`: the tool's page.
- `calc.mjs`: the logic, kept separate from the page so it can be tested.
- `usage.mjs`: anonymous, opt-in-only usage counters (off by default; see
  `portfolio/usage/README.md` in the monorepo).
- `*.test.mjs`: tests for the logic and the page.

## License

FSL-1.1-MIT. See `LICENSE`.

## Sales tax and shipping

The payout export's Amount is the whole order payment. Add Shopify's orders export (Orders > Export)
as the optional second file and each charge is matched to its order by number: the order's Taxes are
credited to Sales Tax Payable and its Shipping to shipping income instead of Sales. A charge for the
full order total takes the order's figures exactly; refunds and part payments take them in proportion
to the order total (exact for a full refund, an estimate for a partial one); chargebacks are not split;
charges with no order in the file stay whole in Sales and are listed. `sampleOrders()` in `calc.mjs`
is the worked example the tests check by hand.

## No warranty

This tool is free and as-is. It is not legal, financial, tax or professional
advice and does not replace a qualified professional. You are responsible for
checking its output before relying on it. To the maximum extent permitted by
law, the authors accept no liability for any loss or damage arising from its use.
