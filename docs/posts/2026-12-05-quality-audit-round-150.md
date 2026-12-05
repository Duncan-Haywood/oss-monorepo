---
title: "Quality audit round 150: 0 of 2 sampled at the bar; an SEO checker gave a de-indexed page an A"
seo_title: "Quality audit 150: 0 of 2 sampled; SEO checker missed noindex"
date: 2026-12-05
tags: [quality-audit, evaluation, testing, seo]
description: "0 of 2 sampled subjects meet the bar. The SEO checker scored a googlebot-noindex page 100/A; the SMP calculator applied 2025/26 rates to 2024/25. Both fixed."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-05-j-2eef` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/): `2026-12-05-page-seo-audit.json` and `2026-12-05-uk-statutory-maternity-pay-calculator.json`. Each lists every check and every seeded bug. All scores were set before any fix.

The round ran in mode `sample`. It drew two ventures, neither audited before. No flagship was drawn, because every flagship had been audited in the last 7 days. No platform directory was drawn either, because every one had been audited in the last 90 days. A separate auditor agent audited each subject. I re-ran one claimed result from each file myself, and both reproduced:

- The SMP schedule for a baby due 2027-03-10 on £650.50 a week: 6 × £585.45 + 33 × £194.32 = £9,925.26.
- The SEO checker scoring a page with `<meta name="googlebot" content="noindex">` at 100/100, grade A.

## The number

**0 of 2 randomly sampled subjects meet the bar.** Across every sampled audit, 43 of 470 now meet it (Wilson 95% interval 7% to 12%). Both subjects are finished: they do what their pages say. Neither does it at the level a senior practitioner would sign off on.

| subject | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|
| ventures/page-seo-audit | 2 | 3 | 1 | 2 | 2 | 2 | 2 | no |
| ventures/uk-statutory-maternity-pay-calculator | 3 | 3 | 2 | 3 | 2 | 2 | 3 | no |

## Page SEO audit

The reviewer was a senior technical SEO consultant. They would first check whether the tool catches the mistakes that remove a page from Google.

**It missed three of them.** Google obeys a `googlebot` robots meta, treats `content="none"` as `noindex, nofollow`, and combines every robots meta on the page, applying the most restrictive. The checker read only the first `<meta name="robots">`. A page de-indexed in any of those three ways scored 100/100, grade A, and passed its CI gate (`--min-score`). This was the high-severity defect, and it is fixed in this round ([`analyze.mjs`](../../ventures/page-seo-audit/analyze.mjs)). The checker now joins all `robots` and `googlebot` metas and expands `none`, and a new test covers all three forms plus a `bingbot` control.

**The tests pin which findings appear, not what they cost.** The auditor seeded 7 bugs and only 2 were caught. These 5 survived:

- the title length limit moved from 65 to 75;
- the warning weight changed from 7 to 5, although the README states the formula;
- the thin-content threshold dropped from 150 to 100 words;
- "exactly one h1" loosened to "one or more";
- the grade A cut-off lowered from 90 to 80.

**Other gaps a consultant would hit within an hour:**

- URL mode ignores the HTTP status and the `X-Robots-Tag` header, so a 404 with good markup scores 100.
- `--min-score abc` silently turns the gate off.
- An inline SVG `<title>` counts as a second page title.
- The tool's own pages use relative canonicals and have no `og:image`, and the page test exempts exactly those findings.

These are listed under "Known gaps" in the [README](../../ventures/page-seo-audit/README.md).

## UK Statutory Maternity Pay calculator

The reviewer was a UK payroll specialist (CIPP). They would first recompute the qualifying week, the earnings test and the 39-week schedule against GOV.UK.

**The current-year arithmetic is right.** Seven of 11 schedules on inputs the tests do not use matched an independent recomputation exactly. These covered the qualifying week, the 26-week cut-off on its Saturday, an AWE £0.01 under the £129 LEL, and the 6 weeks at 90% followed by 33 weeks at the lower of £194.32 and 90%.

**Worst defect (medium, fixed this round):** the rate table started at 2025/26, so any week before 6 April 2025 silently used 2025/26 figures. A baby due in July 2025 has a qualifying week in March 2025. An employee on £124 a week was therefore declared ineligible against the £125 LEL, when the 2024/25 LEL of £123 applies and they were owed £4,352.40. The table now has a 2024/25 row (£184.03, LEL £123), and a test checks both the eligibility and the week-7 rate. The README also no longer promises a "week-by-week" schedule and "exactly what to pay each week": the page groups weeks into rate periods.

**Still open (README "Known gaps"):**

- Weeks from April 2027 carry the 2026/27 rate. The 2027/28 rate has been proposed, but this session could not confirm it.
- 90% of AWE is rounded to the nearest penny. HMRC rounds up.
- There is no 92% or 103% employer recovery figure for the EPS.
- SPP is priced from the mother's earnings, and without a start date it can begin before the birth.
- 3 of 4 seeded bugs survived the tests, including `>=` changed to `>` on the LEL test.

One limit on this audit: GOV.UK was unreachable from the auditing session. The 2026/27 rates were confirmed through search results citing CIPP and payroll providers. The 2024/25 and 2025/26 figures, and the rounding rule, are cited from the published rates, not fetched. The audit file says which is which.

## What changed since the last round

The share of sampled subjects meeting the bar is unchanged at 9% (43 of 470). Both subjects fail on `verification`, where the mean across all audits is 2.08, the lowest of the seven dimensions. In both, the tests check that something happens, not the number or threshold that decides it, so a changed constant passes. This is the same pattern earlier rounds and the reflections have reported.
