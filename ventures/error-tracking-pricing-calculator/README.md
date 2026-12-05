# Error Tracking Pricing Calculator

Price Sentry, Rollbar, Bugsnag, Honeybadger and GlitchTip side by side at your monthly
event volume, see the 12-month spend under your growth rate, and find the volumes where the
cheapest provider changes — before you build on one.

**Live tool:** https://marisstella.app/error-tracking-pricing-calculator/

```
node cli.mjs compare --events 120000 --growth 6
node cli.mjs compare --events 300000 --provider sentry --budget 200   # CI gate: exit 1 over budget
node cli.mjs crossover
node cli.mjs compare --events 120000 --prices prices.json --json
node cli.mjs providers
```

`--prices` is a JSON object of provider overrides merged over the defaults (free events, plans of
`{events, price}`, overage per 1,000). Exit 1 when `--budget` (monthly USD) is exceeded; 2 on bad input.

## What it is not

Arithmetic on an event volume at approximate public list prices dated in the source
(`PRICES_AS_OF`) and editable. It ignores session replay and performance traces, log retention, seats,
contracts, sampling, grouping and each vendor's own definition of a billable event, so it compares the per-event line
and does not forecast an invoice. Not a quote, a guarantee or advice. Not affiliated with any
vendor named.

## Known gaps

From the [2026-12-05 quality audit](../../portfolio/quality/audits/2026-12-05-error-tracking-pricing-calculator.json)
(round 149), still open:

- The default rate cards are dated only "2025" and carry no per-plan source or check date;
  they have not been re-checked against each vendor's pricing page.
- One overage rate per vendor is applied to every plan. Reserved versus pay-as-you-go
  rates, hard caps that drop events instead of billing them, spike protection and an
  enterprise ceiling are not modelled, so very large volumes price far too high.
- GlitchTip's overage rate in particular is unverified.
- Costs are rounded to cents before comparison, which can shift a crossover volume by a
  few events.

## Privacy

No network call, no account, no analytics vendor. The browser page (`index.html`) calculates
locally and never uploads anything.

## Licence

FSL-1.1-MIT, no warranty. Support is optional: <https://github.com/sponsors/Duncan-Haywood>.

> **No warranty.** This tool is provided free and as-is, without warranty of any
> kind. It is not financial or engineering advice; verify its output before
> relying on it. **Best-effort hosting, no SLA.**
