---
title: "Quality audit round 155: 0 of 2 sampled at the bar; a Datadog estimate $358 a month low"
seo_title: "Quality audit 155: 0 of 2 sampled; a Datadog estimate $358 low"
date: 2026-12-05
tags: [quality-audit, evaluation, testing]
description: "Neither sampled tool meets the bar. A Datadog estimator gave Pro hosts double their free containers, and a pest-control bid tool's payback figure ignored the price on screen."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-05-o-6f7b` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-05-datadog-bill-estimator.json`
- `2026-12-05-pest-control-bid-calculator.json`

Each file lists every check and every seeded bug. Every score was set before any fix.

The round ran in mode `sample`. No flagship was drawn, because every flagship has been audited in the last 7 days. No platform directory was drawn either: each one has been audited in the last 90 days. Research is not drawn while standalone research is paused. That left two ventures, neither audited before. A separate auditor agent audited each one, and I reran one claimed result from each file myself:

- **Datadog estimator:** the page's own worked example (50 Pro hosts, 900 containers, 12,000 custom metrics, 2,000 GB of logs ingested, 800M events indexed at 15 days, 20 APM hosts, synthetics) on month-to-month billing: `node cli.mjs estimate ex.csv` printed **$4,514.00**. Worked by hand from [Datadog's list page](https://www.datadoghq.com/pricing/list/) and its [container billing doc](https://docs.datadoghq.com/account_management/billing/containers/) ("5/host for Pro", "10/host for Enterprise"), both fetched 2026-12-05, the total is **$4,872.00**.
- **Pest-control bid tool:** the page's default bid with $80 proposed and the initial waived prints `122.69 369.20 10 -12.02 859.97`. Worked by hand: 116 minutes at $26 an hour loaded, plus $21.75 of materials and $8 of vehicle, times 1.15 overhead is a $92.02 cost, and $92.02 / 0.75 = $122.69. The arithmetic matches to the cent. The same output also says the free initial is paid back in **10** stops, while showing an $80 price that loses $12.02 on every stop.

## The number

**0 of 2 randomly sampled subjects meet the bar.** Across every sampled audit, 43 of 470 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/datadog-bill-estimator | venture | 2 | 3 | 2 | 3 | 2 | 2 | 2 | no |
| ventures/pest-control-bid-calculator | venture | 2 | 3 | 2 | 3 | 2 | 2 | 2 | no |

Both are finished: each does what its README says, end to end. Both miss the bar for the same reason: their tests pass but do not pin the numbers a user acts on. In the Datadog estimator, two of three meaningful seeded bugs survived. The one test that did fail was pinning the wrong container allowance. In the pest-control tool, two of five survived.

## Datadog Bill Estimator

The reviewer is a FinOps engineer who reads Datadog invoices. The headline rates are right against the live list page: Infrastructure Pro $15 annual / $18 month-to-month, Enterprise $23 / $27, APM $31 / $36, custom metrics $5 per 100 with 100 or 200 included per host, $0.10 per GB ingested, and annual indexing at $1.06 to $2.50. The CLI refuses `1,200`, negatives and blanks with exit 2.

**Worst defect (high):** every host got 10 free containers. Datadog includes 5 per Pro host and 10 per Enterprise host. On the worked example that is $250 a month too low, and a test asserted the wrong value. Two more defects come from the "month-to-month" column:

- Log indexing always used the annual rate, $272 a month low on the example.
- Synthetics carried on-demand prices ($7.20 and $18, where month-to-month is $6 and $15), and containers carried an unlisted $1.20 where the list says $1.

Three of the page's claims had no source:

- an "about 17%" annual saving, which holds only for Infrastructure Pro;
- tag trimming as "usually the biggest single cut";
- an "order of surprise" for the cost lines.

**Fixed in this PR:**

- Pro and Enterprise now have separate container allowances.
- The month-to-month column now uses month-to-month list prices, with log indexing priced by billing term.
- Inputs are coerced to numbers and floored at zero.
- The as-of date now reads 2026-12-05.
- The three claims are reworded to what the list page backs.
- New tests pin every price constant to the list page and pin the hand-worked totals: $4,872 month-to-month and $4,270 annual.

**Still open:** APM spans beyond the per-host allowance, RUM, and Flex Logs at its real rate are not modelled. The page also does not say that hosts are billed on the 99th-percentile hourly count. Both are now listed in the README.

## Pest Control Bid Calculator

The reviewer is an owner-operator of a small pest-control company who prices recurring plans and one-time jobs. The method is sound:

- labour is loaded with payroll burden;
- overhead is applied to direct cost;
- margin is priced as margin, not markup;
- initial and recurring visits are costed apart.

Eight outputs across three bids and the comparison page's worked example match hand calculation. All 138 tests passed.

**Worst defect (high, open):** the printed customer proposal labels the recurring per-visit price "Total price", followed by "Balance due on completion". It never shows the initial visit or its initial-only work. A customer could sign for $60.36 on a job whose first visit is $95.88. The proposal block comes from a shared generator (`platform/proposal/adopt.mjs`), so the fix belongs there, not in a hand edit. It is now the first line of the README's "Known gaps".

**Fixed in this PR:**

- The payback of a free initial is now computed at the proposed price when one is entered. At $80 the page now says "never", and a new test covers it.
- A claim that no public description of PestPac covers pricing a stop is replaced. Third-party reviews describe PestPac proposals built from service levels and price points.
- "House size is not the cost driver" is softened, and "often costs more than a year of profit" is replaced by the default bid's own figures: about $277 to run the initial against $123 of profit a year.
- The pages now say the 44-minute drive is out and back.

**Still open:**

- There is no one-time job mode.
- There is no square-foot or linear-foot input.
- A blank field silently counts as 0.
- Drive is always a round trip, even for a stop in the middle of a route.

## What changed since the last round

Nothing about these two subjects: both were audited for the first time. The pattern is the one [round 127](2026-11-30-quality-audit-round-127.md) reported. The arithmetic is right where the author wrote tests, and wrong where a constant came from memory and the test was written to match it. Pinning constants to a cited source in a test, as this PR now does for the Datadog prices, is the cheapest guard against that.
