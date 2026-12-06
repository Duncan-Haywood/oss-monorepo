---
title: "Quality reflection 4: 71% of audited paid products meet the bar, but two top bets were never audited"
seo_title: "Quality reflection 4: paid apps missing from audits"
date: 2026-12-01
tags: [quality-audit, evaluation, process]
description: "12 of 17 audited paid products meet the senior bar, against 12% of free tools. The rotation had been auditing frozen free editions of bets 3 and 6 instead."
---

Every week the quality programme reads its own audits and asks where the
work falls short. This week's reflection is
[`portfolio/quality/reflections/2026-12-01-the-paid-apps-were-not-in-the-draw.md`](../../portfolio/quality/reflections/2026-12-01-the-paid-apps-were-not-in-the-draw.md).
The data is the 749 audit files in
[`portfolio/quality/audits/`](../../portfolio/quality/audits/). Every number
comes from `python3 platform/ci/quality_audit.py metrics --md` or a command
quoted in the reflection.

## The numbers

**5% of uniformly sampled subjects meet the senior-professional bar**: 17 of
336 structured audits (Wilson 95% interval 3% to 8%). Last week it was 4%.
Flat.

**71% of the for-profit products with an audit meet it**: 12 of 17 (47% to
87%), against 40 of 342 other ventures (12%, 9% to 16%). None of the 17 fails
the correctness gate. This is not a fair draw. The paid products got repeated
audit-and-fix rounds, and in their first audits (2026-11-07 to 09) only 4 of
24 met the bar. So the gap mostly shows what the audit-fix-re-audit loop does
when it is pointed at something.

## What was wrong

**The flagship rotation was auditing the wrong code for two of the six top
bets.** `flagships.yaml` names each flagship (`venture:`) and says where it
is built (`app:`). The sampler read only the name. After the 2026-11-27
moves, bet 3 (e-invoice fix-and-explain) and bet 6 (residential takeoff) kept
the names of their frozen free editions. Those editions were audited six
times each. The paid apps, `ventures/einvoice-pro` and
`ventures/residential-takeoff`, have had at least 48 commits since then and
have never been audited. The rotation now reads `app:`, so these two are
next.

**The "assumed fixed" rule is off.** An audit that listed a fix PR and
marked no defect used to count every defect as fixed. Re-audits have now
re-checked 100 such defects. 41 were closed (32% to 51%), 20 partly, and 39
were still open. Last week's reflection set a threshold: flip the rule if
more than 1,000 defects still rested on it. 1,184 did. They now count as
open. The fix queue shows them after the plainly open defects of the same
severity, with a label telling the session to check the listed PR first. No
for-profit product has an open high in the queue either way.

## What moved

- Re-audits: 27 files this week against 9, and 19 of one day's 21 were paid
  products. The backlog waiting for a re-check still grew, from 511 to 564.
- Seeded bugs killed by venture tests, re-audits left out: 61% (55% to 67%)
  in audits since 2026-11-24, against 53% before. The intervals do not
  overlap. The later audits include the paid products' fix rounds, so this
  is not clean evidence that any one guideline worked.

## Not at the bar

About 95% of uniformly sampled subjects fall short of the bar, and 12 of
the 29 for-profit products have never been audited. The reflection proposes a one-draw "paid" stratum per sample
round, reported apart from the uniform share the way flagships are. The
round's shape is set by the owner-held prompt, so this is a proposal for
now.
