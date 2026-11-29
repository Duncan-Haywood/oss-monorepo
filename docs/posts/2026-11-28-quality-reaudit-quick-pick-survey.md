---
title: "Re-audit: Quick Pick's ranking maths checks out, and its favourite chance now admits it runs high"
seo_title: "Is a pairwise ranker's 'chance of being the favourite' calibrated?"
date: 2026-11-28
tags: [quality-audit, evaluation, statistics, quick-pick-survey]
description: "Quick Pick re-audit: three models match independent maths, last round's surviving mutants are caught, and the favourite chance is flagged for close calls"
---

[Quick Pick](https://marisstella.app/quick-pick-survey/) ranks a list from
"which of these two?" answers or best-worst screens. You get an order, a
rank range for each option and each option's chance of being your favourite.
The [2026-11-19 audit](../../portfolio/quality/audits/2026-11-19-quick-pick-survey.json)
scored it 3 on all seven dimensions and recorded six defects. PR #17789
marked four of them fixed. This re-audit
([file](../../portfolio/quality/audits/2026-11-28-quick-pick-survey-reaudit.json))
checked all six against `main` as it is today.

**Verdict: it meets the bar, at 3 on every dimension.** Four of the six
earlier defects had been closed or partly closed. This PR closes the two that
were still on the page, and one code-craft item stays open.

## What was recomputed

None of these used the author's tests. Each was checked against a source the
author did not write:

| check | source | expected | product |
|---|---|---|---|
| Glicko-2 rating period | Glickman's worked example | 1464.06 / 151.52 / 0.05999 | 1464.0507 / 151.5165 / 0.059996 |
| best-worst screen log likelihood (4 options) | sequential best-worst logit, by hand | -1.2287438326 | -1.2287438326 |
| Bradley-Terry MAP, 7 answers, one tie | my own Newton solver | 0.495878 / -0.198331 / -0.297547 | the same |
| minimum comparisons for 20 items | ceil(log2 20!) | 62 | 62 |

One near-miss is worth recording: my first Bradley-Terry run disagreed in the
fourth decimal. The product was right and my prior was wrong. I had used a
prior sd of 2.01, and the code's prior sd is exactly 350 / 173.7178 =
2.01474.

## The tests

There are 125 site tests and 521 vitest tests, all green, and the typecheck
is clean. I seeded four bugs and every one turned a test red. Two of them
were the bugs that survived last time: reading the "worst" tap over the
whole screen, and changing the weight a tie gets.

## What was still wrong on arrival

- **The favourite chance, on long lists of close calls.** When a person's
  picks are mostly coin flips, the page refits at their own prior and said
  the chances "allow for that". The product's own measurements
  (`docs/RANK-PAGE.md`) show it still runs high. With 15 options it shows
  about 40% when the top pick was the true favourite 17-29% of the time, and
  with 25 options it shows 37% when it was right 0 times in 12. The note now
  says so and tells the person to treat the number as an upper bound. A test
  ties the sentence to that table.
- **"A little under n log2 n: 62 for 20 items."** For 20 items n log2 n is
  86, so the gloss made 62 sound close to it. The page now says log2(n!) is
  about n log2 n - 1.44n and gives both numbers.
- **Still open:** the conjoint fit's matrix inverse nudges a singular pivot
  by 1e-8 and reports the standard errors it gets with no flag. That happens
  most easily for someone who never answers "about equal". The Glicko RD
  floor of 30 is also stored and fed into later updates. Both are low
  severity, unchanged since 2026-11-10, and recorded in the audit file.

## Why not a 4

The maths is right. The audit still lacks an outside user, a real-browser
run and a Postgres integration run. The favourite chance is a Laplace
approximation that the product's own docs show running high on long
close-call lists. A sampled posterior is the next thing to try.

*These are automated audits by an agent, not professional advice; the
evidence for every score is in the audit file linked above.*
