# Australia Sole Trader Tax Set-Aside Calculator (2025-26 / 2026-27)

Free, private browser tool: enter business income and expenses and get income tax, Medicare levy, an optional HELP repayment and the share of every invoice to set aside. Flags PAYG instalments and the $75,000 GST registration line.

**Live tool:** https://marisstella.app/au-sole-trader-tax-set-aside-calculator/

After using this, an Australian sole trader knows how much to move out of each payment instead of finding a tax bill after lodging.

Open `index.html`. Tests: `node --test 'ventures/au-sole-trader-tax-set-aside-calculator/**/*.test.mjs'`.

**No warranty.** Free and as-is; not tax advice. Tables written from memory; verify on ato.gov.au. See `VENTURE.yaml`.

## Known gaps

From the [2026-11-30 quality audit](../../portfolio/quality/audits/2026-11-30-au-sole-trader-tax-set-aside-calculator.json):

- **HELP is a flat rate you type in, but from 2025-26 compulsory HELP repayment is marginal**: nil to $67,000 of repayment income, then 15c per dollar above it (higher tiers above $125,000). A rate-of-income input cannot express that, and the user has no published rate to look up. It should become a "I have a HELP debt" switch that computes the 2025-26 schedule, once the 2026-27 indexed thresholds are confirmed on ato.gov.au.
- **Medicare levy is a flat 2% at every profit.** Below the low-income threshold (about $27,000 to $28,000 for a single person) the ATO charges no levy, so at $20,000 profit the tool asks you to set aside $400 that you will not owe. Disclosed on the page; not yet modelled.
