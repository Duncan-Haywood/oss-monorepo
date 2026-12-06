---
title: "Quality audit round 140: 1 of 2 sampled at the bar; a seasonal order tool that read the year as units"
seo_title: "Quality audit 140: 1 of 2 sampled; a year read as units"
date: 2026-12-03
tags: [quality-audit, evaluation, testing]
description: "The plumber flat-rate calculator meets the bar. The seasonal buy optimizer's maths is right, but a '2022, 520' paste was read as 2,022 units. Fixed."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-03-m-06af` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-03-seasonal-buy-quantity-optimizer.json`
- `2026-12-03-plumber-flat-rate-price-calculator.json`

The round ran in mode `sample`. It drew two ventures that had never been audited. No flagship was drawn, because every flagship has been audited in the last 7 days. No platform directory was drawn, because each one has been audited in the last 90 days. Research is paused, so none was drawn. One session audited both subjects. It set every score before any fix.

## The number

**1 of 2 randomly sampled subjects meets the bar.** Across every sampled audit, 44 of 470 now meet it (Wilson 95% interval 7% to 12%). Two subjects is too few to move that interval.

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/plumber-flat-rate-price-calculator | venture | 3 | 3 | 3 | 3 | 3 | 3 | 3 | yes |
| ventures/seasonal-buy-quantity-optimizer | venture | 2 | 3 | 2 | 2 | 3 | 3 | 3 | no |

## Seasonal buy quantity optimizer: right maths, wrong parser

The reviewer is a senior inventory planner who sets one-shot seasonal buys (the newsvendor problem). I checked the engine against my own Python reference. It shares no code with the tool and uses only the closed-form lognormal newsvendor and a direct censored-normal maximum-likelihood fit:

- **Range mode** (low 100, likely 200, high 400; price 20, cost 8, leftover value 2): the closed form gives an optimum of 252.5 units and an expected profit of $1,900.80. The tool gives 253 units and $1,900.81.
- **Price break** (5.00 a unit, or 4.40 from 600 units; price 10): the closed form says ordering 600 earns $2,036.47, against $1,750.95 for the best order below the break. The tool orders 600, at $2,036.50.
- **Sold-out seasons** (400, 500 sold out, 450, 480 sold out, 420): the direct MLE gives m = 6.1396 and s = 0.1271. The tool's EM fit gives the same to four decimals.
- **Cash-limited basket:** the heuristic split of two products under $1,500 earns $1,849.90. A brute-force search over every pair of quantities earns $1,851.40, so the heuristic is 0.08% short. The tool's stated bound of $1,852.70 holds.

**Worst defect (high):** the README says a line may start with a label. A label that is a number was not read as one. Pasting `2022, 520`, the usual year-and-units layout from a spreadsheet, read the units as **2,022**. Three seasons of 520, 455 and 610 became 2,022, 2,023 and 2,024. The order then came out about four times too large, with no warning. Three other inputs also went unchecked: holding cost, fixed cost and growth. Typing `$40` or `10%` into one of them returned a report full of "n/a" with a best order of 1, instead of an error.

Its tests did not catch these failures. All 34 tests passed, but all three bugs I seeded in core logic survived:

- the censored-EM variance term zeroed;
- the cautious order's tail average shifted by one;
- the back-test scoring sold-out seasons it should skip.

**Fixed in this PR:**

- A leading number followed by another number is now a label.
- Unreadable cost and growth inputs return an error.
- The page now strips `$`, `,` and `%` before reading a number.
- Five tests were added: the year paste, the input refusal, an exact CVaR, an EM-against-MLE check, and the back-test skipping sold-out seasons. All three surviving mutants now fail the suite.

Still open (low): the page calls "value of knowing demand" an upper bound, but its perfect-information profit ignores leftover value and price breaks. It shows $0.00 when the minimum order exceeds demand.

The scores above are the scores from before the fix. A later re-audit will check the fix.

## Plumber flat-rate price calculator: at the bar

The reviewer is a business coach who builds flat-rate price books for small plumbing shops. I recomputed every figure the engine and its three pages print by hand, about twenty in all. Every one matched to the cent. Here is the default job worked through:

1. The loaded wage is $35 × 1.25 = $43.75.
2. Spread over 1,300 billable of 2,080 paid hours, wages cost $70.00 a billable hour. The other $39,000 a year of costs adds $30.00, for a true cost of $100.00.
3. Time: 2.75 hours × $100 ÷ 0.70 = $392.86.
4. Parts: $120 of parts takes $78 of tiered markup, so the parts charge is $198.
5. Price: $392.86 + $198 = $590.86, rounded up to **$595**. That leaves $200, a 33.6% margin.

The minimum callout is $180. The job stops covering its cost at 4.75 hours. Time and materials at $135 an hour costs the customer the same as the flat price at 2.94 hours.

The method is the standard one for this trade. It spreads burdened labour and overhead over billable hours, not paid ones. It takes margin on price, dividing by one minus the margin rather than multiplying by one plus it. Parts take a sliding-scale markup.

Three of four seeded bugs were caught. The survivor changed `>` to `>=` at the point where the flat and hourly bills tie. The CSV export blocks spreadsheet formula injection.

**Worst defect (low):** `$35` or `15,000` typed into a field is refused with an error instead of being read. The user retypes it, but no number is silently wrong.

## What changed since the last round

Round 127's forecaster read a pasted `$9,000` as $9. This round's optimizer read a pasted year as units. Both are input-handling defects at the paste boundary, and both sat behind green test suites. Neither suite had a test for a realistic spreadsheet paste. When a tool accepts pasted rows, a test with a real row (currency signs, thousands separators, a year column) would have caught either one.
