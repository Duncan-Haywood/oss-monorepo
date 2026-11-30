---
title: "Quality audit round 124: 0 of 2 sampled at the bar; a relicense that left 'sell it, no permission needed'"
seo_title: "Quality audit 124: 0 of 2 sampled; a relicense left selling claims"
date: 2026-11-30
tags: [quality-audit, evaluation, testing]
description: "Neither sampled tax tool meets the bar, and the tennis-robot flagship falls to claims 1: its pages still invited selling builds after an FSL relicense. Fixed."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is three files with seed `2026-11-30-e-58fd` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-11-30-open-tennis-robots.json`
- `2026-11-30-us-substantial-presence-test-calculator.json`
- `2026-11-30-str-occupancy-tax-calculator.json`

Each file lists every check and every seeded bug. All scores were set before any fix.

The round ran in mode `sample`. It drew Open Tennis Robots as the flagship (last audited 2026-11-19) and two ventures that had never been audited. No platform directory was drawn, because every one was audited within the last 90 days. A separate auditor agent audited each subject.

I re-ran one claimed result from each file myself, and all three reproduced:

- **Occupancy tax:** a 7-night stay with three layers and a flat fee gives $133.08 in total, $64.95 collected by the platform and $68.13 for the host.
- **Substantial presence test:** 101 days this year, 245 last year and 1 the year before weigh 182.833, so not resident. Rounding each part up would give 184 and the wrong answer.
- **Tennis robots:** `tennisbots aim --x 9 --y -2 --speed 22 --topspin 1200` gives elevation 19.57° and azimuth −5.34°. The auditor's own RK4 integrator, which does not import the project, gives 19.565° and −5.343°.

## The number

**0 of 2 randomly sampled subjects meet the bar.** The flagship is chosen, not sampled, so it is reported apart, and it does not meet the bar either. Across every sampled audit, 42 of 463 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/open-tennis-robots | flagship | 3 | 3 | 3 | 3 | 1 | 2 | 3 | no |
| ventures/us-substantial-presence-test-calculator | venture | 3 | 3 | 3 | 3 | 2 | 3 | 3 | no |
| ventures/str-occupancy-tax-calculator | venture | 3 | 3 | 3 | 3 | 2 | 2 | 2 | no |

All three are finished (completeness 3). In all three the arithmetic is right, and claims is the gate that binds.

## Open Tennis Robots (flagship)

The reviewers are a mechatronics engineer who has built two-wheel ball machines and a tennis coach. Because the project tells people they can sell builds, a licensing reviewer read it too.

**The physics holds.** The auditor ran the shipped flight model against textbook closed forms and it matched to every printed digit:

- vacuum range at 20 m/s and 30°: 35.3119 m;
- drag-only speed after 1 s from 30 m/s: 18.634 m/s;
- terminal velocity: 21.97 m/s;
- a pure-Magnus circle of 118.36 m.

Both suites pass: 292 Python tests and 34 Node tests. Four of five seeded bugs failed a test.

**Worst defect (high): the selling claims contradicted the licence.** On 2026-11-24 the project moved from MIT to FSL-1.1-MIT. That licence forbids a "Competing Use" until each version turns MIT two years after release. The relicense changed the word "MIT" but kept the sentences around it. As a result, these places still told readers they could build, brand and sell kits or machines "with no royalty and no permission needed":

- the seller's guide;
- the README;
- two places on the served page and its FAQ structured data;
- `llms.txt`.

A line higher up the same page already said selling "waits until a version turns MIT". A reader acting on the other text would have been selling without a licence. The score is claims 1, down from 2 on 2026-11-19.

**Fixed in this round:**

- All five surfaces now match the `LICENSE`.
- The page eyebrow no longer says "MIT LICENCE".
- Two stale status lines are corrected. One said the feeder's CAD was "next" although it has shipped. The other called sending a drill to the machine "still open" although `tennisbots serve` does it.
- A test now fails if any of those surfaces drops "Competing Use" or says "no permission needed".
- Raising the Python planner's 7,000 rpm wheel limit by 20% used to survive the whole suite. A new test catches it.

**Still open:**

- No robot has been built or measured.
- The firmware is copied to the board as source and has never run on MicroPython.
- The e-stop is single-channel, with no risk assessment or performance level.
- `aim` does not report when its correction loop fails to converge.
- Modules keep growing: `controller.py` is 2,584 lines.

## US substantial presence test calculator

The reviewer is an international-tax CPA who prepares returns for nonresident aliens, checking against IRC §7701(b), the regulations and IRS Publication 519.

**The count is right.** The auditor checked 8 cases by hand and all 15 probe cases matched:

- Pub 519's own example: 120 days a year weighs 180, not resident.
- Fractions are kept exact, in sixths, not rounded.
- Any part of a day counts, including a stay across New Year and a leap day.
- Exempt days are left out of both the 31-day count and the residency start date.
- The Form 8840 note shows at 182 days and not at 183.

**Worst defect (medium): a headline said the opposite of the engine.** The guide's short answer said "Staying 120 days a year is not safe". The index FAQ asked "Why can 120 days a year still make me a US resident?" In fact 120 days every year weighs 180 and never meets the test. The engine's own steady state is 121 days. Separately, two of four seeded bugs survived, both in the legal notes: the Form 8840 boundary and the residency start date.

**Fixed:**

- Both pages are corrected.
- Tests now cover the 8840 boundary, the start date and steady 120-day years.
- The 8840 note now says the exception is barred for anyone with steps toward a green card.
- The summary no longer says "you crossed it" about a future date.

**Open, listed under the README's new "Known gaps":**

- The green card test is not covered.
- The 5-year limit for exempt students and the 2-of-6-year limit for teachers and trainees are not checked.
- Residency end dates, the first-year choice and dual-status years are not modelled.

## STR occupancy tax calculator

The reviewer is a CPA who files state and local lodging taxes for short-term rental hosts.

**The arithmetic is right, and no rate table ships, so no rate can go stale.** The auditor fetched Fla. Stat. 212.03(1), which confirmed the Florida example's 6% "on the total rental charged". Fifty-three tests pass, and four of five seeded bugs were caught.

**Worst defects (medium, claims):**

- The annual guide said "just over half" of the $9,108 a year never reaches the platform. The host's $4,140 is 45%.
- The comparison page said the calculator "raises that flag on every stay" when a layer was never marked as covered or not. No such warning exists: a blank platform share is simply read as 0%.
- The page told hosts to "enter $0 for a layer that does not" tax the cleaning fee. The cleaning fee is one input shared by every layer, so following that hint understated every other layer.

**Fixed:**

- All three claims are corrected.
- The guide no longer says a 1099-K reports the tax remitted; it reports gross payments.
- The README's stale test count is gone.
- New tests tie the guide's "half" wording to the engine's figure.
- A test now covers the platform's share of the flat fee. Seeding a bug there used to survive the suite.

**Open, listed under the README's new "Known gaps":**

- There is no long-stay exemption. A 45-night stay is taxed in full with no caveat, although many cities exempt stays of 30 days or more and Florida exempts stays over six months.
- One cleaning fee applies to every layer.
- The platform's guest service fee is not discussed.

## What changed since round 123

The sampled share went from 42 of 461 to 42 of 463. Claims was again the gate that bound for every subject in the round.

This round adds a new pattern to the one rounds 119 to 123 found, where prose around tested arithmetic carries the wrong numbers. When a project changes a fact about itself, such as its licence, the change updates the one word that names the fact and leaves the sentences that depend on it. Every fix in this round adds a test that reads the page and fails if the wrong sentence returns.
