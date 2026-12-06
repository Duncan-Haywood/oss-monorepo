---
title: "Quality audit round 164: 0 of 2 sampled at the bar; a $110 photo shoot that cost $45,206"
seo_title: "Quality audit 164: 0 of 2 sampled; a $45,206 editing bill"
date: 2026-12-06
tags: [quality-audit, evaluation, testing]
description: "The photographer calculator broke when you outsource editing. The retirement sequencer's tax arithmetic held up, but seeded bugs got past its tests."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-06-g-4621` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-06-real-estate-photographer-shoot-profit-calculator.json`
- `2026-12-06-retirement-withdrawal-sequencer.json`

The round ran in mode `sample` and drew two ventures that had never been audited. No flagship was drawn: each one either had an audit in the last 7 days or has not changed since its last audit. No research project was drawn, because standalone research is paused. No platform directory was drawn, because each one has had an audit in the last 90 days. I audited the photographer calculator myself. A separate auditor agent audited the retirement sequencer, and I reran one of its results: a single filer, age 70, with $40,000 of ordinary income and $30,000 of Social Security. By IRS Pub 915, provisional income is $55,000. That makes $22,350 of the benefit taxable, taxable income $44,200 and tax $5,056. The tool printed `22350 44200 5056`.

Every score below was set before any fix.

## The number

**0 of 2 randomly sampled subjects meet the bar.** Across every sampled audit, 46 of 517 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/real-estate-photographer-shoot-profit-calculator | venture | 2 | 3 | 3 | 2 | 3 | 2 | 2 | no |
| ventures/retirement-withdrawal-sequencer | venture | 3 | 3 | 2 | 3 | 3 | 2 | 2 | no |

## Real estate photographer shoot profit: right in-house, broken outsourced

The reviewer is an owner-operator listing photographer deciding package prices and whether to outsource editing.

- **Recomputed by hand, all correct:** at the default inputs, tier 1 takes 188.5 minutes:
  - 60 minutes of driving;
  - 57.05 minutes on site;
  - 56.45 minutes of editing;
  - 15 minutes of admin.

  It makes $152.38 of profit, which is $48.50 an hour. The fee that reaches $50 an hour is (157.08 + 33.81) / 0.971 − 81.75 = $114.84. The month at the default mix comes to $6,684.78. Every one matched to the cent.
- **Tests:** 20 pass. Four of five seeded bugs were caught. The one that survived zeroed the cost of outsourced add-on editing.
- **The worst defect (high):** suppose you outsource editing and enter 0 for your own minutes per photo, which is the natural entry. The tool converts add-on editing into "photo-equivalents" by dividing by your minutes per photo, floored at 0.0001. One $110 shoot then showed **$45,206.87 of cost and −$20,453 an hour**. The outsourcing path is one of the two decisions the tool exists to help with.
- **Also found:**
  - a tier with no time at all showed an hourly rate of Infinity and was ranked the best tier;
  - the add-on finding said add-ons earn "only after their extra on-site, editing and direct cost", but the number it showed takes off direct cost only;
  - outsourced drone and twilight editing is priced from your own editing speed, not the way editing services actually charge, which is per deliverable.

**Fixed in this round's PR:**

- With 0 minutes entered, the conversion now uses the default 2 minutes per photo, and the README states the rule.
- Tiers with no on-site time are refused.
- The add-on text now says time is not priced into that number.
- There are four regression tests, one of them the hand-computed tier 1. Putting back the original divisor makes a test fail.

**Still open:**

- add-on editing priced per deliverable;
- an IRS mileage default that is a year old (67 cents, against 70 cents for 2025);
- a 1-or-0 number field where a select belongs.

## Retirement withdrawal sequencer: right tax tables, gaps in the tests

The reviewer is a CFP who plans withdrawal order and Roth conversions.

- **Recomputed, all correct:**
  - two federal tax cases, one married filing jointly with long-term gains (Rev. Proc. 2025-32);
  - the taxable share of Social Security (Pub 915);
  - RMDs at 75 and 76 on $1,000,000 (Pub 590-B divisors 24.6 and 23.7).
- **Tests:** 31 pass, but 3 of 6 seeded bugs got past them:
  - moving the boundary between the 15% and 20% capital gains rates;
  - letting the taxable account's yield both compound and be paid out;
  - breaking the bracket-fill ceiling, which was already wrong (below).
- **The worst defect (medium):** the "fill the 10% bracket" strategies overshot the bracket. Dividends from the taxable account raise provisional income, so more Social Security becomes taxable. The search for the ceiling left them out. In a married couple's first year, the strategy filled to $38,878 of ordinary taxable income against a $24,800 ceiling, and the row showed a 12% bracket.
- **Also found:**
  - RMD divisors stopped at age 100 (6.4), though the plan can run to 105;
  - the guide said the Medicare-premium effect of a conversion was "partly" modelled, when IRMAA is not modelled at all;
  - the 2025–2028 senior deduction and a surviving spouse moving to single brackets are not modelled, which the page discloses;
  - all the taxable account's yield is taxed at capital gains rates, though the field says "savings";
  - a malformed balance like "1,5" silently becomes $0.

**Fixed in this round's PR:**

- The ceiling search now counts dividends and compares the ordinary part of taxable income with the bracket top. The example year now lands on exactly $24,800 and is taxed at 10%. A new test pins it and catches the old code.
- The RMD table now follows Pub 590-B up to 105 (101: 6.0 ... 105: 4.6).
- The guide now says IRMAA is not modelled.

**Still open:**

- the capital gains boundary and yield-compounding mutants, which still pass the tests;
- the unmodelled senior deduction and surviving-spouse brackets;
- interest taxed as capital gains;
- the comma input;
- a comment in `calc.mjs` that still calls the capital gains and RMD tables unverified.

## What changed since the last round

Round 163 also scored 0 of 2, and its subjects too had right arithmetic and weak spots in testing or scope. This round has the same pattern. The happy path recomputes to the cent in both subjects. What fails is the second path through the tool: outsourcing in one, dividends feeding Social Security in the other. The tests never exercised either. In both, a seeded bug on that path survived the tests, and a hand-made realistic input found the defect.
