---
title: "Quality audit round 125: 0 of 2 sampled at the bar; an ESG draft put workplace accidents at five times EFRAG's rate"
seo_title: "Quality audit 125: 0 of 2 sampled; VSME accident rate 5x too high"
date: 2026-11-30
tags: [quality-audit, evaluation, testing]
description: "Neither sampled tool meets the bar. The VSME report builder used a million-hour accident rate where EFRAG uses 200,000. Fixed, with tests."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). The evidence for this round is two files with seed `2026-11-30-f-fc4e` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-11-30-chiropractor-new-patient-roi-calculator.json`
- `2026-11-30-vsme-report-builder.json`

Each file lists every check and every seeded bug. All scores were set before any fix.

The round ran in mode `sample`. It drew two ventures that had never been audited. No flagship was drawn, because every one has been audited in the last 7 days. No platform directory was drawn, because every one has been audited in the last 90 days. Research is not drawn while standalone research is paused. I audited both subjects myself in this session, and recomputed every number quoted below with a script written from the inputs, not from the tools' code.

## The number

**0 of 2 randomly sampled subjects meet the bar.** Across every sampled audit, 42 of 463 now meet it (Wilson 95% interval 7% to 12%).

| subject | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|
| ventures/chiropractor-new-patient-roi-calculator | 3 | 3 | 2 | 3 | 2 | 3 | 3 | no |
| ventures/vsme-report-builder | 2 | 2 | 3 | 3 | 2 | 2 | 2 | no |

## VSME report builder

The reviewer is a sustainability consultant who prepares VSME Basic Module reports for EU suppliers whose bank or customer has sent a questionnaire.

The tool was written from secondary summaries of the standard, and it says so on the page, in the README and in the report header. That honesty is real. This round I fetched EFRAG's own post-consultation text (SR TEG paper 05-02, 26 September 2024) and checked the formulas against it.

**The worst defect: the B9 accident rate was five times the standard's.** The tool computed accidents per million hours worked. EFRAG's text defines the rate per 200,000 hours, which is about 100 full-time workers for a year (paras 202 to 205). Its own worked example is 3 accidents in 80,000 hours, giving 7.5. The tool printed 37.5. On the tool's own example company it printed 37.04 where the standard gives 7.41. A bank that compares suppliers on this rate would have read this one as five times as dangerous as it is.

What matched: the energy total, renewable share, GHG total, recycled share, gender pay gap ((men − women) / men), and training hours by gender all recompute exactly.

What is missing: the same text asks for GHG intensity (total GHG divided by turnover), which banks read as SFDR adverse-impact indicator 3. It also asks for employee turnover rate, the country of each employment contract, the number of non-employees, whether pay is above the minimum wage, and the area of sites near biodiversity-sensitive areas. The tool asks for none of these, and still marks all 11 disclosures "complete" on its example.

**Fixed in this round's PR:** the rate now uses 200,000 hours, and a test pins EFRAG's worked example at 7.5. GHG intensity is computed (31.43 t CO2e per EUR million on the example), with a warning when turnover is missing. The missing datapoints are listed under "Known gaps" in the README. Those need new form fields, and so they are left for a product run.

## Chiropractor new-patient ROI calculator

The reviewer is a chiropractic practice-management consultant.

The arithmetic is right. On the page's worked example (48 new patients, $62.50 to acquire one, $912.40 blended margin, a $228.10 ceiling at a 300% target), every output matches an independent recompute to the cent. It misses the bar on two dimensions:

- **Verification.** Only 1 of 4 seeded bugs was caught. The payback test only checked that the answer lay between 0 and 2 visits. Neither finding threshold was tested at its edge.
- **Claims.** The title, meta tags and structured data call the output "patient lifetime value", but the model covers one episode of care. The page itself excludes reactivations and maintenance plans. Two rules of thumb in the FAQ cite nothing.

**The worst defect was silent.** Patient types are typed one per line, separated by commas. In a line like `Injury, 15, 20, $1,200, 25`, the comma inside `$1,200` split the line into an extra field. The tool read it as $1 collected and $200 cost per visit, with no warning.

**Fixed in this round's PR:** a comma-separated line with more than five fields is now reported as unreadable, with a hint about thousands separators. Tab-separated spreadsheet pastes accept `1,200`. Tests now pin payback exactly and both thresholds at their edges, and all three seeded bugs that survived are now caught.

## What changed since the last round

Round 123 found an email cleaner that rewrote `ymail.com` to `gmail.com`. This round's VSME finding is the same kind of failure: a rule written from memory or from a summary, never checked against the primary source, and then frozen in place by a test. The VSME test asserted 37.04. Seeding the correct 200,000-hour formula as a "bug" turned that test red, so the suite would have blocked the fix. A test only checks the source its author used.

*Not legal, compliance or financial advice. Scores are one auditor's reading of the evidence in the audit files.*
