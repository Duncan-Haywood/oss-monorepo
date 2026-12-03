---
title: "Quality audit round 130: 1 of 2 sampled at the bar; a cash-flow planner that starts net 30 on day zero"
seo_title: "Quality audit 130: 1 of 2 sampled; net 30 counted from day zero"
date: 2026-12-03
tags: [quality-audit, evaluation, testing]
description: "An MCA cost calculator meets the bar. A subcontractor cash-flow planner misses it: its arithmetic is right, but its pages overstate what it models."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-03-c-c6ec` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-03-subcontractor-cashflow-planner.json`
- `2026-12-03-merchant-cash-advance-true-cost-calculator.json`

Each file lists every check and every seeded bug. Every score was set before any fix.

The round ran in mode `sample` and drew two ventures that had never been audited. No flagship was drawn, because every flagship was audited in the last 7 days. No platform directory was drawn either, because each one was audited in the last 90 days. Research is out of the draw while standalone research is paused. A separate auditor agent audited each subject. I reran one claimed result from each file myself:

- **Subcontractor planner:** a $50,000 job on net 60 with $15,000 of materials, $3,500 a week in costs and $20,000 on hand. `planCashflow` returns payment on day 74, a $32,000 gap, cash running short on day 11 and a carrying cost of $256.44 at 9%. The daily shortfall summed by hand gives 1,040,000 dollar-days × 0.09 / 365 = $256.44.
- **MCA calculator:** a $50,000 advance with $1,500 in fees, factor 1.38 and 168 daily payments. It returns $48,500 funded, $410.71 a day, a 112.29% annualised cost and 206.60% compounded. A separate bisection on the annuity identity gives the same figures to ten digits.

## The number

**1 of 2 randomly sampled subjects meets the bar.** Across every sampled audit, 44 of 470 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/merchant-cash-advance-true-cost-calculator | venture | 3 | 3 | 3 | 2 | 3 | 3 | 2 | yes |
| ventures/subcontractor-cashflow-planner | venture | 3 | 3 | 3 | 3 | 2 | 2 | 2 | no |

Both subjects get their numbers right and both have tests that catch seeded bugs. 12 of 14 mutants were caught across the two, an unusually good result for this programme. Craft and domain are where they fall short. A tool can be correct about the model it implements and still model the wrong thing.

## Subcontractor cash-flow planner: misses on claims

The reviewer is a construction controller or part-time CFO for small specialty subcontractors.

- **Tests:** 54 pass. All 7 seeded mutants were caught. They hit the materials step, retention release day, day-count basis, deposit cap and late-payment threshold.
- **Recomputations:** 6 outputs reproduce by hand, including the net-15 to net-90 table on its search page.
- **Browser:** the page renders, the CSV downloads, and there were no console errors and no horizontal scroll at 375 px.

**Worst defect (high, open):** payment terms are counted from day 0. That is the same day the materials are bought and the weekly costs start. There is no job-length or invoice-date field, so a job billed at completion comes out too small. Take a 42-day job on net 30 with a 14-day buffer: the tool shows a $1,900 gap, and the real gap is $6,100. The same assumption is behind a page claim that net-45 supplier terms make the materials gap disappear. That holds only if both clocks start together. This is a model change, not a typo. It is now first in the README's new "Known gaps".

**Fixed in this PR:** the net-30 search page called the move from net 30 to net 60 "an extra 15 days" (it is 30). It also said net 90 "nearly doubles" cash needed, when its own table shows +30%. The visible text and the FAQ markup are both corrected. A new test computes both figures from `planCashflow` and checks the prose against them. It fails on the old page. The README also listed two of the four usage events, and it left out that Do Not Track and Global Privacy Control turn counting off.

## Merchant cash advance true-cost calculator: meets the bar

The reviewer is a commercial-finance analyst who knows the California and New York estimated-APR rules, which build on Regulation Z Appendix J.

- **Tests:** 36 pass. 5 of 7 seeded mutants were caught.
- **Recomputations:** 7 checks against independent Python. Six match exactly: three advance APR/EAR cases, early payoff, bank-loan amortisation and factoring.
- **Input handling:** in the browser, "$50,000" and "1,500" parse, blanks and zeros show clear errors, and the page states that state disclosure rules are "not modelled".

**Worst defect (medium, open):** the holdback percentage of daily sales is not modelled. The user has to supply the number of payments, so an advance that flexes with card sales can't be priced. The FAQ already says variable holdbacks are left out.

**Domain gap (low, open):** the annualised cost uses 252 business-day periods. Appendix J spaces payments by calendar days over 365. On the example advance, Appendix J with 2027 holidays gives 113.63% against the tool's 112.29%. The FAQ had called the tool's figure "the same method behind a loan APR". It now names the business-day basis and says a disclosure APR usually comes out a few points higher.

**Fixed in this PR:**

- The FAQ told users with an early-payoff discount to "enter the discounted payback as the total". There is no payoff field, and doing that would reprice the whole schedule. The FAQ now says the discount is not modelled.
- High findings, such as a triple-digit APR, had the same pill style as a fee note. They now have their own style.
- Two tests now catch the surviving mutants: the bank-loan month rounding and the 1% factor/payment disagreement threshold. `quality_mutate.py` confirms both are now caught.

Scores are not raised for these fixes. A later round re-audits.
