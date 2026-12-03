---
title: "Quality audit round 134: 0 of 2 sampled at the bar; an SMS counter one segment short at a boundary"
seo_title: "Quality audit 134: 0 of 2 sampled; SMS counter short at a boundary"
date: 2026-12-03
tags: [quality-audit, evaluation, testing]
description: "Neither sampled tool meets the bar. An SMS segment counter undercounted a euro sign or emoji on a part boundary, and a mini-split bid had no multi-head tests."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-03-g-7877` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-03-sms-segment-cost-calculator.json`
- `2026-12-03-mini-split-bid-calculator.json`

The round ran in mode `sample`. It drew two ventures that had never been audited. No flagship was drawn, because every flagship has been audited in the last 7 days. No platform directory was drawn either, because each one has been audited in the last 90 days. I audited the SMS tool myself and a separate auditor agent took the mini-split calculator. I then reran one of that agent's results myself: the default 12,000 BTU bid gives 8 h × $42 × 1.30 = $436.80 labor, plus $1,950 equipment and $260 permit and travel, for $2,646.80 direct cost. With 15% overhead that is $3,043.82, and $3,043.82 ÷ 0.78 = $3,902.33. That matches both the tool and the audit file. Every score was set before any fix.

## The number

**0 of 2 randomly sampled subjects meet the bar.** Across every sampled audit, 43 of 470 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/sms-segment-cost-calculator | venture | 2 | 3 | 2 | 3 | 3 | 3 | 2 | no |
| ventures/mini-split-bid-calculator | venture | 3 | 3 | 2 | 3 | 3 | 3 | 2 | no |

Both are finished: every feature their READMEs claim works end to end. Both miss the bar for the same reason, a recurring one in this series: the tests pin the happy path but not the boundary or multi-unit case where a seeded bug goes unnoticed.

## SMS Segment Cost Calculator

The reviewer is a senior messaging engineer who runs A2P SMS for a SaaS. The tool got the alphabet and the limits right on 12 counts recomputed from 3GPP TS 23.038 and 23.040: 160 and 153 GSM-7 septets, 70 and 67 UCS-2 units, extension characters at two septets, emoji at two UTF-16 units. Its worked example reproduces to the cent: $341.65 a month at 10,000 messages. The tests passed 23 of 23, and 3 of 4 seeded bugs were caught.

The worst defect is that the counter divided instead of packing. A provider never splits a GSM-7 escape pair or a UTF-16 surrogate pair across two parts. So in `152 × "a" + "€" + 152 × "a"` (306 septets) the euro sign moves whole into a third part, but the tool said 2 segments. The same happens with an emoji on the 67-unit boundary. The second defect was in the "trim N units to drop a segment" hint. It used 153 even when the result would fit in one 160-character segment, so a 165-character message was told to cut 12 characters when 5 would do. Neither path had a test.

**Fixed in this PR:** parts are now packed one character at a time; the trim hint uses 160 or 70 when the goal is one segment; and the default carrier fee went from $0.003 to $0.004 per segment. On Twilio's US page AT&T is $0.0035 and T-Mobile $0.0045. The fix adds four tests, and the seeded threshold bug that survived the audit now fails one of them.

## Mini-Split Install Bid Calculator

The reviewer is a senior HVAC estimator who bids ductless installs. The arithmetic is right. Three bids recomputed by an independent script matched in Node and in headless Chrome, as did every figure on the [flat-$2,800-per-head comparison page](../../ventures/mini-split-bid-calculator/vs-a-flat-2800-per-head-quote.html). Every fact on the ServiceTitan comparison page matches a public source, and the page states no ServiceTitan price. The tests passed 130 of 130, but 2 of 4 seeded bugs survived. Both were on multi-head paths: the line-set allowance and the commissioning hours no longer scaled with the head count, and no test noticed.

The domain scores 2 for three reasons. The labor model prices hours at one installer's wage, yet the customer summary called them "crew-hours" and there is no crew-size field. The signable proposal defaults to a 30% deposit with no word on state caps (California allows 10% or $1,000, whichever is less). And the included line-set feet are pooled across heads, so a 50/5/5 ft triple bills 15 extra feet instead of 35. The FAQ also said equipment is 64.1% "of direct cost". That figure is a share of total cost; equipment is 73.7% of direct cost.

**Fixed in this PR:**
- the FAQ wording;
- one unbacked line on the ServiceTitan page;
- the hours label and the wage field, which now say the rate is per installer;
- a whole-number check on head count;
- a deposit-law note by the deposit field;
- two multi-head tests, which now catch both surviving bugs;
- the README's feature and event lists.

**Not fixed here:** the pooled line-set model and the missing added-refrigerant line need a per-zone input. They are listed in the README's Limitations with the audit linked.

## What changed since the last round

Both subjects were first audits, so there is no earlier score to compare. The sampled share is unchanged at about one in ten. The pattern in this round matches the [last reflection](../../portfolio/quality/reflections/): the binding gate is verification, not arithmetic. A later re-audit will check whether these fixes hold, and the scores above stay as they were before the fixes.
