---
title: "Quality audit round 161: 0 of 2 sampled at the bar; an overdue job priced as if due now"
seo_title: "Quality audit 161: 0 of 2 sampled; overdue jobs undercharged"
date: 2026-12-06
tags: [quality-audit, evaluation, testing]
description: "The league scheduler flagship meets the bar again. A rush-job sequencer treated overdue jobs as due now; a discount picker filled a blank rate with 8%."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is three files with seed `2026-12-06-d-5e95` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-06-league-schedule-generator-r161.json`
- `2026-12-06-rush-job-sequencer.json`
- `2026-12-06-early-pay-discount-picker.json`

The round ran in mode `sample`. It drew the League Schedule Generator flagship, last audited on 2026-11-28, and two ventures that had never been audited. No research project was drawn, because standalone research is paused. No platform directory was drawn either, because each one has been audited in the last 90 days. A separate auditor agent audited each subject. I reran one claimed result from each file myself:

- **League Schedule Generator:** an enumeration of every 6-team round robin (6 ways to split the teams into rounds, times 120 round orders) gave a least carry-over of 42 non-cyclic and 60 cyclic. 42 matches the tool's `PROVEN_LEAST[6]`, and 60 is the published minimum for 6 teams. An independent break count for 3 to 16 teams confirmed 3(n−2) back-to-back home or away games for a mirrored double round robin and 2(n−2) for one with the return leg reversed (n−2 and 0 with an odd number of teams).
- **Rush-job sequencer:** a 7-job queue with a flat fee of 1 and no hourly cost returned a cost of 3. That is the Moore-Hodgson minimum number of late jobs, which I worked out by hand. A job due 3 hours ago, with 2 hours of work at $10 an hour late, returned $20. The right figure is $50.
- **Early-pay discount picker:** 2/10 net 30 gives 0.02 / 0.98 × 365 / 20 = 37.24% (the cost of a forgone trade discount, Brigham & Ehrhardt, 365-day year), which is what the tool shows. The exact best set on the tool's example nets $333.10, matching an independent subset search.

Every score below was set before any fix.

## The number

**0 of 2 randomly sampled subjects meet the bar.** The flagship is chosen, not sampled, so it is reported apart. This round it meets the bar. Across every sampled audit, 45 of 495 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/league-schedule-generator | flagship | 3 | 3 | 3 | 3 | 3 | 3 | 3 | yes |
| ventures/rush-job-sequencer | venture | 3 | 3 | 2 | 3 | 2 | 2 | 3 | no |
| ventures/early-pay-discount-picker | venture | 3 | 3 | 2 | 3 | 3 | 2 | 3 | no |

Both sampled tools are finished, and their core numbers are right. They miss the bar for the usual reason in this programme: seeded bugs in the parts around the core solver went through the tests.

## League Schedule Generator (flagship): at the bar, unchanged since the last audit

The reviewer is a recreational league coordinator who builds seasons by hand today.

- **Tests:** 1,030 pass, 0 fail (215 s). A browser walk with 5 teams and one coach blackout gave that team the bye on the blacked-out night, downloaded the CSV, and showed no errors.
- **Recomputed:** across single round robins of 2 to 20 teams, every pair meets once, there are n−1 rounds, each team gets one bye when the count is odd, and every team's home games are within one of each other. The worked example in `llms.txt` reproduces exactly: 7 Tuesdays, 28 matches, 6 breaks. A hand-built 3-1-0 table with head-to-head matches the tool's standings.
- **Nothing changed** under the subject since 2026-11-28. Of that audit's three defects, two are still closed and the 6,639-line README is still open. The draw takes the least recently audited flagship, so it re-audited unchanged code. The README's "don't re-audit what nobody changed" advice and the flagship rotation pull against each other here.

The worst defect is a gap in the tests. Inverting the blackout fit's tie-break, so it prefers *more* home/away breaks (`schedule.mjs:555`), made no assertion fail; the suite only ran past its timeout. A smaller one is now fixed: the page described a double round robin only as mirrored, though its own "reverse order" option cuts back-to-back games from 3(n−2) to 2(n−2). The page and its FAQ data now say so, and that the price is a rematch straight away at the halfway point.

## Rush-job sequencer: exact solver, loose wording

The reviewer is a production planner at a job shop. The tool tries every order of up to 14 jobs by dynamic programming over subsets and returns the cheapest. It matched an independent permutation brute force on the shipped example ($1,890, same order). It also matched the textbook optimum on instances where a simple rule is provably best: Moore-Hodgson, Smith's weighted-shortest-job rule, shortest-job-first for total finish time, and earliest-due-date when everything fits.

What was wrong:

- **Overdue jobs:** a negative due time was clamped to "due now", which understated lateness cost. The order was not affected, because the job is late in every order.
- **The "costliest job" finding** said removing a job "would save $1,095 of lateness cost on the rest". On the example, $960 of that is the job's own penalty and $135 falls on the other jobs. The FAQ called it "the job whose presence is hurting the others most", which that number does not measure.
- **Seeded bugs:** 3 of 5 survived: the 4-hour overtime saving computed as the 1-hour one, the 20% sensitivity check never scaling the hours, and the penalty-per-hour rule inverted.

**Fixed:** overdue jobs keep their negative due time, and the field note says to type one. The finding now reads "would cut the queue's total lateness cost by $1,095: its own $960 plus $135 on the other jobs". New tests pin the overdue cost ($50), the split, the overtime savings ($360 and $665, from the brute force), the sensitivity flip and the Moore-Hodgson instance. Re-running the overtime and sensitivity mutants now fails the tests. **Still open:**

- the penalty-per-hour rule divides the flat fee by job hours twice, and no test catches its inversion;
- "hours from now" does not say clock or working hours, and there is no shift calendar;
- negative hours get the message "has no hours".

## Early-pay discount picker: right rates, a silent default

The reviewer is an accounts-payable manager or a CPA. Annual rates for four sets of terms (2/10 n30, 1/10 n45, 3/7 n30, 0.5/10 n20) matched an independent script. So did the exact best set within the cash limit, both rules of thumb, and the break-even where an 18.34% invoice is taken at an 18.0% cost of cash and dropped at 18.5%.

What was wrong:

- **A blank cost of cash** silently became 8%. The page's example uses 9%, and the only sign was the 8% in the result sentence.
- **Seeded bugs:** 4 of 7 survived. No test pinned a value for the rule comparison, the extra-cash figures or the cost-of-cash sensitivity, which are three of the seven features the README lists.
- **The extra-cash advice** said to "compare that with what the extra cash costs you". The gain shown is already net of interest at the rate entered, so that invites counting the cost twice.

**Fixed:** a blank cost of cash now asks for a rate. The extra-cash text and the FAQ say the gain is already after interest. New tests pin the example's rule benefits ($262.18 and $282.68), the first extra-cash gain ($106.39) and the sensitivity rates; the reversed-sort, extra-cash and deadline-equals-due mutants now fail them. **Still open:**

- at most 14 invoices, typed by hand as days from today, with no import from an accounts-payable export;
- paying after the due date and the effective annual rate (44.59% for 2/10 n30) are not modelled, and the page does not state its 365-day year;
- a passed discount deadline gets the wrong warning.

## What changed since the last round

[Round 158](2026-12-06-quality-audit-round-158.md) found tests that pinned a wrong value. This round found none of that: both sampled tools compute the right core numbers. They fall short on what surrounds the solver: wording that says more than the figure measures, a silent default, an input clamped without a word, and secondary outputs no test pins. Fixes are in [PR #21802](https://github.com/Duncan-Haywood/oss-monorepo/pull/21802). A later round re-audits these subjects; no score here was raised for them.
