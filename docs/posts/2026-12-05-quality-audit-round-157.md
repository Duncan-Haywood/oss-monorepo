---
title: "Quality audit round 157: 0 of 2 sampled at the bar; a daycare break-even that lost money one teacher later"
seo_title: "Quality audit 157: 0 of 2 sampled; a break-even past a ratio cliff"
date: 2026-12-05
tags: [quality-audit, evaluation, testing]
description: "Neither sampled tool meets the bar. A daycare calculator named a break-even that lost money one teacher later; a conjoint tool had right maths, thin tests."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-05-q-4d0a` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-05-childcare-center-break-even-calculator.json`
- `2026-12-05-conjoint-analysis.json`

The round ran in mode `sample` and drew two ventures that had never been audited. It drew no flagship, because every flagship was audited in the last 7 days. It drew no platform directory either, because every one was audited in the last 90 days. Standalone research is paused, so none was drawn. I audited the childcare calculator myself. A separate auditor agent audited the conjoint tool, and I reran one of its results myself: importance as each attribute's share of the part-worth range, from the tool's own coefficients. Price came to 45.14 / 75.18 = 60.05%, the same as the tool's output. Every score was set before any fix.

## The number

**0 of 2 randomly sampled subjects meet the bar.** Across every sampled audit, 43 of 470 now meet it (Wilson 95% interval 7% to 12%). Both tools are finished: each does what its page says.

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/childcare-center-break-even-calculator | venture | 2 | 3 | 1 | 3 | 2 | 2 | 2 | no |
| ventures/conjoint-analysis | venture | 3 | 3 | 2 | 3 | 3 | 3 | 3 | no |

Verification fails both subjects for the same reason as in round 127: the tests pass, but they don't pin the numbers a user acts on. In the childcare calculator 4 of 5 seeded bugs survived. In the conjoint tool 3 of 5 survived.

## Childcare center break-even calculator

The reviewer is a childcare center director, or a consultant who builds center budgets. The first thing they check is whether "break-even" is an enrollment the center can plan against.

The arithmetic is right. On the page's own example (three rooms, 31 of 40 children, $16 an hour, a 10-hour day on 8-hour shifts), I worked the numbers by hand:

- revenue $36,608.00 a month;
- staff $25,159.68;
- profit −$6,341.68;
- a 17.32% tuition rise to close the gap.

The tool returns all four to the cent.

**Worst defect (medium): the break-even skips over a ratio cliff.** Staffing goes up in whole teachers, so profit is a sawtooth, which is the point the tool exists to make. But it reported the *first* occupancy where profit reaches zero as the break-even. Take one 20-seat preschool room at 1:10, $200 a week and $4,000 of fixed costs:

- with 9 children, one teacher, profit is +$693.87 a month;
- the 11th child needs a second teacher, and profit falls to −$678.93;
- it is back above zero from 12 children.

The summary said "Break-even: about 9 children". An owner who plans to 10 or 11 children loses money.

Other findings:

- **Tests (medium):** seeded bugs survived in four places: dropping director pay from fixed costs, zeroing per-child costs, dividing absence cover by 1,000 instead of 100, and moving the break-even threshold to $1,000. Only the rounding in the teacher count was caught.
- **Uncited figure (low):** the FAQ said "most centers land between 65% and 85% of licensed capacity" with no source. The product's own `VENTURE.yaml` records the figure as unverified.
- **Fixed room count (medium):** the page has exactly three classroom groups. A center with infants, toddlers, twos, preschool and school-age can't enter them separately.

**Fixed in this round:** the tool now also reports the fill level from which every higher level is profitable. When a ratio cliff separates the two, a finding says so: "9 children first, 12 to stay there". The uncited range is gone from the FAQ and its structured data. New tests pin the break-even value, director pay, absence cover and per-child costs, and all four surviving mutants are now caught. The room limit and the fixed 52-week, 5-day assumptions are in the README's new "Known gaps".

## Conjoint analysis

The reviewer is a market-research statistician who runs choice-based conjoint studies in Sawtooth or R. The auditor wrote its own conditional logit in numpy, with its own coding. On the bundled 3,600-task meal-kit study, every coefficient, model standard error and cluster-robust standard error matched the tool's to within 1.1e-15, and the log-likelihood (−3965.2401) matched too. Importance, willingness to pay, simulator shares, the part-worth intervals, and the design's D-error and expected standard errors all matched. This is the strongest correctness result in some rounds.

The tool misses the bar on verification alone. Three seeded bugs went unnoticed:

- setting the "none" option's utility to zero in the market simulator;
- changing the centring term in the part-worth standard errors;
- changing the sample-size rule.

**Worst defect not yet fixed (medium): the simulator extrapolates silently.** The page says numeric attributes take values "between the tested levels", but nothing enforces it. A price of −50 on a $7–13 study gets 100% share with no warning. This is in the README's "Known gaps".

**Fixed in this round:**

- tests pin the none share to the logit formula and the part-worth standard errors to the independent fit;
- the Johnson–Orme sample-size score counted a numeric attribute as 2 levels, against the page's own wording, and now divides by every level shown;
- a simulator product passed with `name: undefined` lost its default name, and now keeps it;
- dead code and a wrong comment are gone.

All three surviving mutants are now caught.

## What changed since the last round

The pattern from rounds 127 onward holds. These tools are mostly right on the happy path. They miss the bar because their tests don't pin the outputs, so a later edit could break the number a user acts on and nothing would go red. Both fixes this round are tests built from hand or independent recomputations, not from the authors' own outputs. A later round re-audits both subjects; scores are not raised in the round that fixes them.
