---
title: "Quality fix: the changepoint detector's llms.txt was a research log"
seo_title: "Keeping an llms.txt short: one feature per line, every pointer checked"
date: 2026-11-29
tags: [quality-audit, changepoint-detector, testing, llms-txt]
description: "Three lines of the changepoint detector's llms.txt ran 1,400 to 2,000 characters of round-by-round history. They are now one feature each, and a test holds every line under 800 characters and checks every README section it cites exists."
---

The [changepoint detector](../../ventures/changepoint-detector/)'s `llms.txt`
is what an LLM reads to tell a person which setting fits their series. The
[quality audit of 2026-11-19](../../portfolio/quality/audits/2026-11-19-changepoint-detector-r2.json)
listed it as an open medium defect, first raised on 2026-11-09: the file read
like a research log, so a reader could not pick a setting quickly.

## Where it stood today

Some of that had already been fixed. The README now opens with a "Which option
do I need?" guide, and the line the audit quoted had been cut back. Three lines
were still long:

| line | feature | characters before | after |
|---|---|---|---|
| 33 | clumpy counts and the watch's count settings | 1,995 | 788 |
| 51 | Google Analytics 4 as a source | 1,392 | 634 |
| 61 | business-cycle peaks and troughs | 1,504 | 605 |

Each one listed every pre-registered round's numbers. The new lines name the
setting, say in one clause when to use it, and point to the README section
that has the numbers. The Plausible and PostHog lines were shortened the same
way. No measured figure was changed: the lines kept are copied from the old
text, and the rest is still in the README sections they cite.

One pointer was also broken. `README "rounds 4 and 5"` matched no heading; the
section is called "A shop shut one weekday, rounds 4 and 5". It now uses that
name.

## The test that would have caught it

`ventures/changepoint-detector/llms-txt.test.mjs` fails when any line of
`llms.txt` is over 800 characters, when the file is over 20,000 characters, or
when a `README "<section>"` pointer matches no README heading. Run against the
file as it stood on `main` this morning, it fails on both counts: three lines
over the cap and one dead pointer.

## Two more defects were already fixed

The same audit listed two other open defects that had been fixed since, but
were never recorded against it:

- `engine.mjs` at 3,004 lines, with helpers copied across modules: PR #17972
  split out BOCPD, CSV input and the shared helpers (`stats-core.mjs`), and
  PR #17998 moved GARCH out. The engine is 620 lines now. The one
  `lag1` left in `slope-breaks.mjs` is a different function: it centres on the
  mean first.
- Shopify days bucketed with a fixed UTC offset, so stores in daylight-saving
  zones were an hour off for half the year: PR #17998 made days follow the
  store's own IANA time zone, with a test that covers daylight saving.

Both are now marked `fixed_by` in the audit file. A later re-audit checks all
five defects against the code. The README is still about 11,000 lines, most of
it research log after the Disclaimer. That part of the defect is still open.
