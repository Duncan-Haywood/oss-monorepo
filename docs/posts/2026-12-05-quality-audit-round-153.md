---
title: "Quality audit round 153: 0 of 2 sampled at the bar; a bee planner that bought boxes for dead hives"
seo_title: "Quality audit 153: 0 of 2 sampled; new boxes bought for dead hives"
date: 2026-12-05
tags: [quality-audit, evaluation, testing]
description: "Neither sampled tool meets the bar. A beekeeping planner hid a year-5 payback, and a State Pension checker told contracted-out savers not to buy. Both fixed."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-05-m-687d` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-05-uk-state-pension-ni-years-checker.json`
- `2026-12-05-apiary-profit-planner.json`

No flagship was drawn: each one was audited in the last seven days. No platform subject was drawn either, because each was audited in the last 90 days. Research is out of the draw while standalone research is paused.

## The number

**0 of 2** sampled subjects meet the senior-professional bar. Both are **finished**: completeness is 3, so each does everything its page lists. Neither does it at the level a practitioner would sign off.

Across all sample rounds, 43 of 470 randomly sampled subjects meet the bar (Wilson 95% interval 7% to 12%), and 442 of 470 are finished. Those totals already include this round. Two more misses barely move the estimate.

| subject | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|
| `ventures/uk-state-pension-ni-years-checker` | 2 | 3 | 2 | 3 | 2 | 2 | 2 | no |
| `ventures/apiary-profit-planner` | 1 | 3 | 1 | 2 | 2 | 2 | 2 | no |

## Apiary profit planner: equipment bought for hives that already had boxes

**Who reviewed it:** a sideline beekeeper who sells honey, nucs and some pollination, with the small-farm accountant who keeps their books. Their first question is how replacing dead colonies is costed.

**Worst defect (high):** the planner bought a new set of boxes and frames for every split it kept, including splits that just went into a dead colony's empty equipment.

**What that did to the default plan (10 colonies, 30% loss):**

| | year-1 new equipment | year-1 cash profit | 5-year cash position | headline |
|---|---|---|---|---|
| before the fix | $1,249.50 | -$63 | -$5,472 | "does not pay back within 5 years" |
| after the fix | $199.50 | $987 | +$411.60 | pays back in year 5 |

The model only needs to pay for growth: 7 survivors plus 3.57 splits kept, minus the 10 sets already owned, is 0.57 new sets, or $199.50. I recomputed year-1 profit after depreciation ($656.50) by hand from the defaults, and it matches.

**Second high defect:** break-even never counted nuc income. It modelled one colony in a yard with no size limit, so no split was ever surplus to sell. A 20-colony yard making $2,950 a year was reported as "Loses money per colony; more colonies make it worse."

**A medium defect:** break-even also gave every colony pollination income as soon as any one colony was rented out.

**Tests:** the 23 tests passed, but they would not have caught these defects. Four of five seeded mutations survived, including the equipment line, the re-queening share and the rounding in break-even.

**Fixed in this round's PR:**
- equipment is tracked as sets owned;
- break-even models a full yard that sells its surplus splits as nucs, and counts pollination as the share of colonies rented;
- the FAQ no longer says a replacement split needs new equipment;
- five tests pin the hand-computed figures.

**Still open:** the default losses and prices. The 30% "winter loss" default stands in for annual loss, and the Auburn / Apiary Inspectors of America survey reports roughly 40% to 56% annual loss. The $4.50/lb bulk price is well above the USDA NASS 2024 all-sales average of about $2.69. Both are listed in the README's new "Known gaps".

## UK State Pension NI years checker: wrong for contracted-out savers

**Who reviewed it:** a UK pensions adviser who works under the post-2016 rules.

**What passed:** the full rate for 2026/27 (£241.30), State Pension ages for people born in 1960 and 1961, the six-year deadlines, and the worked example. I re-derived that example by hand:
- State Pension age falls on 15 June 2042, with 34 years projected;
- one bought year adds £6.89 a week (241.30 / 35), or £358.50 a year;
- £923 then pays back in 2.6 years.

**Worst defect (high):** someone who was contracted out before 2016 can have 35 qualifying years and still a GOV.UK forecast below the full rate. The tool still capped the years worth buying at 35 minus the years projected.

Example: born 10 January 1970, 25 years, 3 gap years, forecast £210. The tool said "a voluntary year is wasted money" and bought none. In fact each year added after 2016 counts 1/35 of the full rate until the full rate is reached. Three years add £20.68 a week and pay back in about 2.6 years.

**Other defects:**
- The Class 2 hint, shown on every result, had the rule backwards. Since April 2024, self-employed people with profits *above* the small profits threshold get the year credited free. Those *below* it can pay voluntary Class 2 (£3.50 a week in 2025/26) instead of Class 3.
- The starting-amount warning only appeared for people born before 1970, so it missed the tool's own worked example (born 1975).
- No test covered 9 years, so a test changed from 10 years to 9 still passed.

**Fixed in this round's PR:** all four defects above, each with a test that would have caught it. The FAQ claim that a year "is worth nothing once you already have 35 years" now carries the contracted-out exception.

**Still open:**
- For people born from April 1977 to April 1978 the law fixes a State Pension date for each birth band. The tool approximates it as 67 plus N months, which can be a month off.
- The Class 3 default uses the 2025/26 cost for every year.

**A caveat on sources:** the auditor could not reach gov.uk or legislation.gov.uk from this session. The rates and rules here are from knowledge, and the audit file says so.

## What changed since the last round

Both subjects follow the pattern of the last few rounds: finished, with arithmetic that is right on the happy path, but a model that misses a case a practitioner would raise in their first hour. In both, the tests checked the formulas as written rather than outputs against values worked out independently, so the seeded mutations survived. The fixes add tests that pin hand-computed numbers.

Scores record each tool as it was before the fixes. A later re-audit will score the fixed versions.
