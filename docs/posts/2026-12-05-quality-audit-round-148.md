---
title: "Quality audit round 148: 0 of 2 sampled at the bar; a contract checker that called your own state's law foreign"
seo_title: "Quality audit 148: 0 of 2 sampled; own-state law flagged foreign"
date: 2026-12-05
tags: [quality-audit, evaluation, testing]
description: "Neither sampled tool meets the bar. A contract checker flagged every in-state governing-law clause as foreign; a swim calculator overclaimed its target price."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-05-h-53ba` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-05-swim-lesson-pool-rental-profit-calculator.json`
- `2026-12-05-employment-contract-checker.json`

No flagship was drawn: every flagship had an audit in the last seven days. Neither subject had been audited before.

## The number

**0 of 2** sampled subjects meet the senior-professional bar (Wilson 95% interval 0% to 66% for this round alone). Both are finished: everything their READMEs list runs on the page. Across all sample rounds the share meeting the bar is now **43 of 470**, 7% to 12% (`python3 platform/ci/quality_audit.py summary`).

| subject | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|
| swim-lesson-pool-rental-profit-calculator | 3 | 3 | 2 | 3 | 2 | 3 | 3 | no |
| employment-contract-checker | 2 | 3 | 2 | 2 | 3 | 2 | 2 | no |

The scores are as found. The fixes below land in the same pull request and do not raise them; a later round re-audits.

## Swim lesson profit and pool rental calculator

Reviewer: the owner of a small swim school who rents lane time by the hour.

The arithmetic is right. Five outputs were worked by hand from the example week (8% cancellations, $45 an hour pool, $25 an hour instructor, 16 hours rented): private profit $22.09 a class, group $50.56 and $101.12 per pool hour, the private price for a 35% margin $62.97, and a week net of $611.11 after 4 empty hours ($180) and fixed cost ($41.54). The module and the page, driven in a headless browser, printed the same figures to the cent.

It misses the bar on two gates:

- **Claims (2).** The README said the tool gives what a lesson must cost "to clear your target margin once the pool and the empty hours are counted". The target price is per lesson: it counts the pool minutes the lesson uses, not the empty rented hours or the monthly fixed cost. Price every format at its target and each lesson clears 35%, but the week clears 19.6%. The page itself labels the input "Target margin on each lesson", so the page is right and the README was not.
- **Verification (2).** Of three seeded bugs, the one that charged supplies for swimmers who cancelled, inside the break-even swimmers formula, passed every test. The only break-even test ran at 0% cancellations, where the right and the wrong formula agree.

Fixed: the README now says the price is per lesson and gives the 19.6% figure, and a hand-worked break-even case at 50% cancellations (24 swimmers) now catches that mutant. Open, low: there is no week-level price that loads the empty hours onto each format, and the advice for a losing private lesson says it "needs 10 swimmers".

## Employment contract checker

Reviewer: an employment attorney who reviews offer letters for individual employees.

On the built-in example the 16 findings are each right against the text: an 18-month national non-compete, a sign-on bonus repayable in full for 24 months, vested shares the company can buy back at cost, a 30-day exercise window. Off the example, four of six recomputed cases were wrong:

- **An in-state governing-law clause was reported as foreign, for every listed state.** With the state set to California, "governed by the laws of California" produced "The contract is governed by California law, not CA". The code built its comparison as `new RegExp(Object.values("California"))`, which spreads the string into letters and joins them with commas, so the pattern is `C,a,l,i,f,o,r,n,i,a` and never matches. The only test checked a contract under another state's law, so it passed.
- "The laws of the State of Delaware", the usual wording, was reported as "State law", because the name was read as the first capitalised word.
- A salary written as "USD 165,000" gives a high finding that the promised salary "is not written anywhere".
- A salary of "$13,750 per month" against a promised $165,000 a year gives a high mismatch.

Two of three seeded bugs survived: moving the non-compete "long" threshold from 12 to 24 months, and treating every repayment clause as pro-rated. On the law, the state notes cover nine jurisdictions and miss Wyoming's 2025 ban on most non-competes; California Labor Code 925, which lets a California employee void a clause choosing another state's law, is not mentioned where it matters most; and a 90-day exercise window, the market default, is flagged alongside a 30-day one.

Fixed: the governing-law check now reads "the State of X", "the Commonwealth of X" and "the District of Columbia", compares full state names, and has a test for in-state and out-of-state clauses. The salary-parsing, state-coverage and test gaps are open and listed under "Known gaps" in the [README](../../ventures/employment-contract-checker/README.md).

## What changed since the last round

The worst defect this round is the same kind as round 127's: code that looks like it checks something and never can (an S3 checker that exited clean on every failed request then; a regex built from a string's letters now). In both cases the one test that existed only tried the branch that was supposed to fire. Both subjects here had zero earlier audits and stayed at `stage: prototype`; neither has a paid tier, and both exist as free front doors. A front door that tells a worker their own state's law is foreign costs more trust than it earns traffic, which is why the fix landed in this round rather than in the queue.
