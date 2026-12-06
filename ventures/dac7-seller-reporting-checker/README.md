# DAC7 Seller Reporting Checker

Free, private browser tool for people who sell goods, rent out property or transport, or sell services through online platforms (Etsy, eBay, Vinted, Airbnb, Amazon and others) in the EU: enter your year's transactions and total received on a platform and see whether the platform will report you to the tax authority under DAC7, how much headroom you have under the 30 sales / EUR 2,000 goods exemption, what gets sent, and the 31 January and tax-number deadlines.

**Live tool:** https://marisstella.app/dac7-seller-reporting-checker/

After using this, you know whether to expect a tax-authority report this year and what to get ready, instead of finding out from a platform email that threatens to close your account.

Use the live tool, or serve this folder (`python3 -m http.server`) and open `index.html`; opened as a local file, the browser blocks the module script. Tests: `node --test 'ventures/dac7-seller-reporting-checker/**/*.test.mjs'`.

**No warranty.** Free and as-is; not legal or tax advice. Rules were written from memory of Directive (EU) 2021/514 and must be verified against the source each result names. See `VENTURE.yaml`.

## Known gaps

From the [2026-12-03 quality audit](../../portfolio/quality/audits/2026-12-03-dac7-seller-reporting-checker.json):

- The exclusion for an entity with more than 2,000 rentals of one property listing (a hotel) is not modelled; such a business is told "Likely reported". The page says so.
- One activity per run: a seller with both goods and services runs it once for each.
