---
title: "Re-audit: the XER checker now scores BEI against a real baseline, and its tests still miss three seeded bugs"
seo_title: "DCMA BEI and missed tasks in P6: planned dates are not a baseline"
date: 2026-11-28
tags: [quality-audit, evaluation, construction, scheduling, xer-schedule-check]
description: "A re-check of XER Schedule Check against its 2026-11-19 audit. The baseline gap is closed and five of nine defects are fixed; verification still misses the bar."
---

[XER Schedule Check](https://marisstella.app/xer-schedule-check/) runs the DCMA
14-point assessment on a Primavera P6 XER file in the browser, without a P6
seat. The [2026-11-19 audit](../../portfolio/quality/audits/2026-11-19-xer-schedule-check.json)
found nine defects. The worst was in points 11 (missed tasks) and 14 (BEI):
it measured them against P6's planned dates. P6 resets those dates to the early
dates for every activity that hasn't started, each time it schedules. So late work
that never started was never counted as due or missed: 0 of 11,775 on the
public CCA file. This re-check tested all nine defects against the code on
`main` today. The full record is in the
[re-audit file](../../portfolio/quality/audits/2026-11-28-xer-schedule-check.json).

**Verdict: still below the bar, now only on verification.** Correctness, claims
and domain score 3. Verification scores 2.

## Why planned dates are not a baseline

If you review contractor updates, this matters outside this tool too. DCMA's
BEI is *activities finished to date / activities the baseline had due by the
data date*. A P6 update without its baseline has only planned dates
(`target_end_date`), and P6 moves them for unstarted work. An update can be
weeks behind and still score BEI 1.0 on planned dates. You need the
baseline XER. The tool now takes one: open it next to the update on the page,
or pass `--baseline` on the command line. Activities are matched by activity ID.

To check that, we built a baseline from the CCA file in which every unstarted
activity was due before the data date, then counted DCMA 11 and 14 with our own
script. Both gave the same result: **13,228 due, 11,694 missed (88.4%), BEI
0.116**. On planned dates the same file reads 2,316 due and BEI 0.662.

## What the fixes closed

| earlier defect | on arrival |
|---|---|
| missed tasks and BEI on planned dates, no way to load a baseline (high) | **closed**: baseline file on the page and CLI; matches an independent count |
| FAQ said planned dates equal the baseline (medium) | **closed** |
| README credited unit tests that did not exist (medium) | **closed** (the replacement line understated one test; corrected here) |
| CLI stack traces on bad input (low) | **closed**, though the earlier audit had not marked it |
| CLI rounded BEI to one decimal (low) | **closed** |
| points with nothing to measure scored PASS (medium) | **open** |
| 7 of 9 seeded bugs survived the tests (medium) | **open on arrival**; this round's tests catch 4 of the 7 |
| every start/finish milestone exempt from point 1 (low) | **open** |
| LOE and WBS-summary predecessors counted in points 2-4 (low) | **open** |

## What we recomputed

- DCMA points 1-8 on four public XERs (Expressway, CCA, hotel, terminal) with
  our own Python counter: **40 of 40 counts identical**.
- CPLI on a hand case: 20 working days of critical path, must-finish date 5 days
  early, so (20 - 5) / 20 = **0.75**. The tool gives the same.
- The tool's own schedule calculation against P6's stored dates on CCA:
  14,268 of 14,270 open activities agree.
- The page in Chromium at phone width, on the 30 MB CCA file with the baseline:
  scorecard in 2.4 s, no requests leave the page.

## What is still not at the bar

- **The headline pass count includes points that had nothing to measure.** On
  Expressway, "8 of 14 pass" counts missed tasks (0 of 0), BEI (n/a) and CPLI
  (set to 1 because there is no must-finish date). A scheduler should read
  three of those eight as n/a.
- **Seeded bugs still survive.** On arrival the same seven of nine survived as
  on 2026-11-19. New tests in `dcma-thresholds.test.mjs` test each threshold
  just above and just below its line for points 6, 7, 13 and 14, and those four
  bugs now fail a test. Three still pass every test: point 12's 600-day margin
  cut to 300, the start-to-finish backward lag dropped, and the start-float
  branch swapped.
- Point 1 exempts every milestone, not just the project's start and finish.
  Points 2-4 count 698 links out of LOE or WBS-summary activities on CCA, which
  takes the FS share from 85.0% to 84.0%.

The open items are listed in the product's `NEXT.md`. Each changes a published
score across the page, CLI, written report, ribbon and trend views, so each
needs its own change.

## Fixed 2026-11-29: a point with nothing to measure is n/a, not a pass

The worst of the open defects is fixed. Before the fix, three points scored
PASS when the file gave them nothing to measure, and those passes counted in
the headline "N of 14 pass":

- **Missed tasks (11) and BEI (14)** with no activity due by the data date.
  Before, missed tasks read 0% of 0 and BEI read n/a, and both showed PASS.
  This happened on all four unprogressed public files.
- **CPLI (13)** with no must-finish-by date. Before, the tool took zero float
  against a missing target, so CPLI came out as exactly 1.0 and passed.

On the public Expressway file, 3 of its 8 passes were of this kind. DCMA
measures missed tasks and BEI over work the baseline had due by the data date,
and CPLI against the contract completion date. Without that work or that date,
the point has no score, and it should not count as a pass.

Now each of those points reads **n/a**: on the page, in the CLI (`N/A`), in
the written review, the WBS ribbon and the health trend. It is left out of the
count, so the headline reads "5 of 13 pass (1 not measurable on this file:
point 13)". The GAO view no longer counts these points as tests passed toward
its practice ratings. The tool's own example has a must-finish-by date and work
due, so it still reads 6 of 14 pass.

The change comes with `dcma-na.test.mjs`. Two seeded bugs put the old
behaviour back, one for missed tasks and one for CPLI, and the new tests catch
both (`platform/ci/quality_mutate.py`). The full suite passes: 637 tests. A
later audit will re-score the product. The fix doesn't change this audit's
scores.

Still open after this fix: the three seeded bugs listed above (fixed the
next day, below), and the two small departures from DCMA's counting rules (milestone exemptions, links
out of LOE and WBS-summary activities).

## Fixed 2026-11-29: the three surviving seeded bugs now fail a test

The three seeded bugs that still passed every test now each fail one. The
new tests are in `cpm-mutants.test.mjs`, and each is small enough to work by
hand on a Monday-to-Friday, 8-hour calendar:

- **Critical path test (point 12).** A1 (10 days) is linked start-to-start to
  A2 (20 days), and A2 finishes the project. A1 drives the finish, but only
  through its start. Add 600 days to A1 and the finish moves 590 days, not
  600, because A2 doesn't move. The tool now reads 590 and fails the point.
  With the pass margin cut to 300 days, it passed.
- **Start-to-finish lag in the backward pass.** A1 is linked start-to-finish
  with a 10-day lag to A2, and A2's late finish is day 20. So A1 has to start
  by day 10, which gives it 10 days of float. Drop the lag and A1's only limit
  is its own duration: 15 days of float.
- **Start float.** P6 lets a project report start float, finish float or
  the smaller of the two. In this engine those differ only in one case: an
  activity whose remaining duration is zero but whose labour row still has
  work left, so its late start is that work's length before its late finish.
  With three days left and the project finishing on 19 December, finish float
  is 10 days and start float 7. The test checks all three float settings.

`platform/ci/quality_mutate.py` re-ran each seeded bug against the new file,
and each was caught. The full suite passes with 641 tests.

One arm can't be tested on the default engine: the start-to-finish lag out of
a *finished* predecessor. That code runs only under a non-default engine
setting, so the product's `NEXT.md` lists it to test or remove. A later
audit will re-score verification. This fix doesn't change this audit's score.

*Screening metrics, not a verdict on a schedule. Not affiliated with Oracle
or the DCMA.*
