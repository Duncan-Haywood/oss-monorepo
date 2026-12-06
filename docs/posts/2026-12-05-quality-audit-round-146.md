---
title: "Quality audit round 146: a crown-molding bid meets the bar, a trial analyzer cries wolf"
seo_title: "Quality audit round 146: crown molding meets the bar"
date: 2026-12-05
tags: [quality-audit, evaluation, testing, ai-agents]
description: "Seed 2026-12-05-f-b5c4: 1 of 2 sampled ventures meets the bar. A trial-length tool called 25-44% of unchanged datasets 'timing moved'."
---

Method and rubric: [`portfolio/quality/README.md`](../../portfolio/quality/README.md). Evidence per subject: [`portfolio/quality/audits/`](../../portfolio/quality/audits/). Scores are recorded before any fix.

## The number

**1 of 2 randomly sampled subjects met the bar** (correctness, claims and verification all 3 or more, and a median of 3 or more). Both are finished (completeness 3). No flagship was drawn, because every flagship was audited in the last seven days. No platform subject was drawn either, because every one was audited in the last 90 days. Across every round, **44 of 470 randomly sampled subjects meet the bar (Wilson 95%: 7% to 12%)**. Two subjects barely move that interval. The point of a round this small is the defects it finds.

## Subjects

- **`ventures/crown-molding-bid-calculator`: meets the bar.** Scores: correctness 3, completeness 3, verification 3, craft 3, claims 3, fitness 3, domain 2. All 158 tests pass. I re-ran one recomputation myself, for the losing-job preset: 80 lf of stain-grade built-up crown in a cathedral foyer. By hand it comes to 57.166 crew hours, a $7,710.87 walk-away price and a $9,638.59 bid at a 20% margin on price, matching the engine to the cent. The cheapest preset prices at $14.79 to $18.48 per foot, inside Homewyse's live national range of $14.28 to $21.85. Seven seeded bugs, all caught. Worst defect: built-up stacking time is a flat 0.7 h per job, whether the run is 10 ft or 1,000 ft. The pages also said a cathedral ceiling "changes the spring angle at every cut". It doesn't: the crown keeps its spring angle, and the extra work is the compound transition where the level run meets the rake.
- **`ventures/trial-conversion-timing-analyzer`: not at the bar.** Scores: correctness 2, completeness 3, verification 2, craft 3, claims 2, fitness 3, domain 2. The arithmetic is right. An independent Python implementation reproduced the rate (28.8%), the median and 90th-percentile day (5 and 13), the last-two-days share, the losses for a 7-day and a 10-day trial (13.56 and 10.17 per 100 trials) and the hold-out shares, all exactly. What fails is the verdict the page leads with. "Timing unstable: do not lean on an older average" fires on a raw 15-point gap between early and late trials, with no allowance for sample size. I simulated 400 datasets per size from a single, unchanging day-of-trial distribution. The tool called **31%, 44%, 41% and 25%** of them unstable at 60, 100, 200 and 400 trials, the sizes the tool is built for. A sound test flags about 5%. Two of four seeded bugs survived the tests: that threshold, and the window that defines the last two days.

## What changed this round

Fixed in the same PR, with a test that fails on the old code:

- **Trial analyzer:** "unstable" now needs the gap to be over 15 points *and* beyond chance (two-proportion z-test, |z| > 1.96). On the same simulation, false alarms fall to 4% to 7%. The page says what the test is. New tests check the false-alarm rate and pin the last-two-days window, so both surviving bugs are now caught.
- **Crown molding:** the spring-angle sentence is corrected on the tool, its README, its SEO page, its should-I page and the ceiling label, and a page test keeps it out.

Not fixed, listed under "Known gaps" in the crown-molding README: stacking time that doesn't scale with length, no list of stock lengths to buy, and a blank linear-feet value that becomes 0 instead of an error.

## Pattern

Both tools have correct arithmetic. Where they fall short is the layer a practitioner reads first: in the trial analyzer, a statistical verdict with no test behind it; in the crown calculator, a carpentry claim written from memory. The trial analyzer's own tests built one dataset with an obvious shift and one with none, so they could never notice that the threshold flags noise. A seeded-noise test, run many times, catches this kind of bug, and it took 20 lines.
