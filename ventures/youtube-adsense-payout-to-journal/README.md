# YouTube AdSense to Journal

A free browser tool for YouTube creators and their bookkeepers: **drop in the AdSense payments CSV and get a balanced Xero, QuickBooks Online, QuickBooks Desktop (IIF) or plain CSV journal.** The file is read in the browser; nothing is uploaded.

**Live tool:** https://marisstella.app/youtube-adsense-payout-to-journal/

After using this, you can now **book AdSense revenue, the US tax Google withheld (as its own receivable), the bank deposit and the realised FX gain or loss on separate lines, split by month and checked against what reached your bank**, which used to mean booking the net deposit as income.

Files: `calc.mjs` (parser, classifier, FX valuation, journal builders, no DOM, no network), `index.html` (the page), `usage.mjs` (opt-out local counters). Tests: `node --test 'ventures/youtube-adsense-payout-to-journal/**/*.test.mjs'`.

Unverified: column names and importer layouts are from memory of public help documents; no real AdSense export was available.

## Known gaps

From the [2026-12-05 quality audit](../../portfolio/quality/audits/2026-12-05-youtube-adsense-payout-to-journal.json) (round 147). Two were fixed in PR #21647: adjustment rows had been posted to Bank, and the typed bank total misread `1,283.58`. Still open:

- **Export layout not checked against a real download.** The page points to Payments > Transactions. If that export is a balance ledger (earnings credited, payments debited) rather than net payment rows, the earnings rows are read as payments and the journal is wrong. This needs a real AdSense export to settle.
- **Withholding refunds.** Every withholding row is taken as tax withheld (`Math.abs`), so a positive refund or correction is booked as more tax withheld.
- **FX method.** Revenue is booked in the payment month at the previous month's rate, with no receivable in the month it was earned. That is neither accrual (IAS 21 / ASC 830) nor cash basis, so the "realised FX" line is an approximation.
- **Xero date order.** The Xero file takes its date order from the input's "dates written as slashes" setting, which defaults to MM/DD. UK and AU users should check the dates after import.
- **Silent rounding line.** A "Rounding" line to the FX account balances any journal that does not balance, which could hide a future bug.
