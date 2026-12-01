---
title: "Re-audit: the CMMC workspace's SPRS score checked against the Federal Register text of the rule"
seo_title: "SPRS score rules in 32 CFR 170.24: points, POA&M limits, exceptions"
date: 2026-11-28
tags: [quality-audit, evaluation, cmmc]
description: "A second re-check of the CMMC workspace: point values, POA&M rules and enduring exceptions match the published rule; two untested guards now have tests."
---

The [CMMC workspace](https://marisstella.app/cmmc/) is where a small defense
machine shop records its NIST SP 800-171 self-assessment, gets the score it
enters in SPRS, and prints its SSP and POA&M. The
[morning's re-audit](../../portfolio/quality/audits/2026-11-28-cmmc-reaudit.json)
left one gap that held it below the bar on fitness: a shop could not record
an enduring exception or a temporary deficiency, which 32 CFR 170.24(b)(1)
says are assessed as MET. PR #20112 added them. This afternoon's re-check is
[`2026-11-28-cmmc-reaudit-2.json`](../../portfolio/quality/audits/2026-11-28-cmmc-reaudit-2.json).

**Verdict: meets the bar and finished, with all seven dimensions at 3.**
Four of the five earlier defects are closed. The fifth, a stale
`flagships.yaml` line, went stale again when #20112 landed, and this PR
updates it.

## Checked against a source the app did not use

The app's point table comes from a script that extracts it from eCFR. This
time the reviewer was a CMMC Registered Practitioner, and the rule was read
from the Federal Register publication instead (89 FR 83092, 15 October 2024).
The 42 five-point requirements, the 14 three-point ones, the partial credit for
MFA (3.5.3) and FIPS encryption (3.13.11), the 0.8 threshold for Conditional
status, the six requirements that can never go on a POA&M and the 180-day
closeout all match the app line for line.

One thing worth saying plainly: the auditor first typed the point table from
memory, and it disagreed with the app on 11 rows. The published text showed
that the memory was wrong and the app was right. That is the reason the
programme insists on recomputing against a primary source.

Twelve scenarios worked out by hand all scored as the rule says, for example:

| case | by hand | app |
|---|---|---|
| 3.1.1 missing, MFA for remote and privileged users only, encryption not FIPS | 110 − 5 − 3 − 3 = 99 | 99 |
| 3.1.20 missing (1 point, excluded from POA&Ms) | 109, Conditional blocked | 109, blocked |
| 22 eligible 1-point gaps / 23 | 88 eligible / 87 blocked | same |
| temporary deficiency with an operational plan of action on 3.1.1, objective not met | MET, 110 | 110 |
| an exception recorded on 3.12.4, the SSP | no score | no score |

## What was not at the bar

Two of seven seeded bugs survived all 886 tests. The one that matters: if
`conditionalReadiness` skipped 1-point deficiencies, a shop missing 3.1.20,
3.1.22 or one of the three physical-access requirements would have been told
that a score of 109 meets the POA&M rules. Those five requirements carry 1
point each, but 32 CFR 170.21(a)(2)(iii) bars them from a POA&M. The shipped
code is right. No test held it there, though: the exclusions were tested only
one requirement at a time, never through the readiness check the dashboard
shows. This PR adds one test per excluded requirement, plus one for the
second survivor, and both mutants now fail.

What a practitioner would still note: there is no dated list of operational
plans of action with review dates yet, and Level 2 plans cannot be bought
(billing is off until the owner adds the payment provider's keys). The
workspace prepares a self-assessment. It does not certify a shop, and the
page says so.

## 2026-12-01: the cost of bad parts, counted over twelve months, not thirteen

Three days and about twenty merged features later, the workspace was re-checked
again ([`2026-12-01-cmmc-reaudit.json`](../../portfolio/quality/audits/2026-12-01-cmmc-reaudit.json)),
this time with a quality manager in mind as well as the CMMC practitioner:
since the last audit the paid plan has gained a cost per nonconforming-part
report (NCR), evidence files that back several requirements at once, and a
corrective-action log import.

**Verdict: still meets the bar and finished, all seven dimensions at 3.**
The two small defects the 2026-11-28 audits left open are closed (PR #20190
refuses an enduring exception on 3.12.4, the SSP itself, and pins the 32 CFR
170.24(b)(1) wording from eCFR). Five SPRS cases recomputed by hand from the
DoD Assessment Methodology point values came out right, for example 3.5.3
with MFA only for remote and privileged users plus 3.13.11 with encryption
that isn't FIPS-validated: 104, with only 3.5.3 barred from a POA&M. The
suites passed: 880 unit, 267 worker and 295 site tests.

**The defect: "last twelve months" was thirteen.** The NCRs tab totals what
bad parts cost so that a shop can set an objective like "scrap cost under 1%
of sales". It summed from the 1st of the same month a year ago, so on
1 December it covered December 2025 to December 2026: thirteen month rows,
and up to a month's cost more than its heading said. The free NCR log
template counts twelve month rows, so the same log gave two different
twelve-month figures. The template had a smaller mismatch of its own: its
total used a rolling year (`EDATE(TODAY(),-12)`) while its month rows started
eleven months back, so an NCR found on the last day of the month twelve
months back counted in the total but in no month row. No test pinned the
window: widening it to two years left every test green.

Both now use one window, this month and the eleven before it. The app takes
it from one function (`costWindowStart`), and the template's formulas match
it. A LibreOffice recalculation test puts an NCR on the boundary and checks
that the month rows add up to the total. The window mutant is now caught.
No score dropped below 3 for it. The defect sat in a secondary figure,
and the card printed its start date beside it, so it is recorded as a
medium, not as a wrong SPRS number.
