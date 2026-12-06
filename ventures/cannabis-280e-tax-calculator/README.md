# Cannabis 280E Tax Calculator

Estimate what IRC section 280E costs a cannabis business: tax on **gross profit** versus tax on
**real profit**, the extra tax, whether tax is owed on a real loss, how tax moves with operating
expenses, and what a cost-of-goods-sold reclassification would be worth per $1,000.

**Live tool:** https://marisstella.app/cannabis-280e-tax-calculator/

[`index.html`](index.html) runs in a browser; nothing is uploaded and the page makes no network
calls. [`280e-vs-ordinary-business-tax-comparison.html`](280e-vs-ordinary-business-tax-comparison.html)
walks one worked example. Rates are the visitor's own assumptions; this is an estimator, not tax advice.

## CLI

```
node cli.mjs --receipts 2400000 --cogs 1300000 --opex 780000 --fed 21 --state 7
node cli.mjs --receipts 2400000 --cogs 1300000 --opex 780000 --no-280e
```

Tests: `node --test tax.test.mjs page.test.mjs`. FSL-1.1-MIT licence.

## Known gaps

From the 2026-12-06 quality audit
([`portfolio/quality/audits/2026-12-06-cannabis-280e-tax-calculator.json`](../../portfolio/quality/audits/2026-12-06-cannabis-280e-tax-calculator.json)):

- The scheduling FAQ only says rescheduling "has been in motion". It should
  state the current federal status for medical and adult-use cannabis with a
  cited source, and the tool should let a mixed licensee split receipts.
- The "ordinary business" baseline does not deduct state income tax on the
  federal return, so it overstates ordinary tax and understates the 280E gap.
- One flat rate only: no graduated brackets for pass-through owners.
- A cleared federal-rate field is read as 0% instead of being rejected.
