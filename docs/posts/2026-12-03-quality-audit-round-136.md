---
title: "Quality audit round 136: 1 of 2 sampled at the bar; a scan file that read as zero violations"
seo_title: "Quality audit 136: 1 of 2 sampled; a scan file read as clean"
date: 2026-12-03
tags: [quality-audit, evaluation, testing]
description: "A DAC7 seller checker meets the bar. An ADA Title II tool gave school districts the wrong deadline and read a saved axe-core file as clean. Both fixed."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-03-i-898e` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-03-ada-title-ii-evidence.json`
- `2026-12-03-dac7-seller-reporting-checker.json`

The round ran in mode `sample`. It drew two ventures that had never been audited. No flagship was drawn, because every flagship has been audited in the last 7 days. No platform directory was drawn, because each one has been audited in the last 90 days. Research is out of the draw while standalone research is paused. A separate auditor agent audited each subject, and I reran one claimed result from each file myself:

- **ADA Title II evidence:** `buildReport([{url, violations:[{id:"image-alt", tags:["wcag2a"], nodes:[{}]}]}])` returned `{"violations":0,"requiredViolations":0,...}`. The array is the shape `@axe-core/cli --save` writes.
- **DAC7 checker:** 29 sales at EUR 2,000.00 is not reported. 30 sales at EUR 2,000 is reported, and so is 29 sales at EUR 2,000.01. 29 sales at EUR 1,999.99 showed headroom of `EUR 0.009999999999990905`.

Every score was set before any fix.

## The number

**1 of 2 randomly sampled subjects meets the bar.** Across every sampled audit, 44 of 470 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/dac7-seller-reporting-checker | venture | 3 | 3 | 3 | 3 | 3 | 3 | 2 | yes |
| ventures/ada-title-ii-evidence | venture | 2 | 3 | 2 | 3 | 1 | 2 | 2 | no |

## DAC7 seller reporting checker: meets the bar

The reviewer is an EU indirect-tax specialist who handles platform compliance. The tool tells an online seller whether a platform will report them under Directive (EU) 2021/514. Every threshold boundary we tried was right. The 30-sale / EUR 2,000 de minimis applies to goods only. Excluded sellers (government bodies and listed entities) are not reported. The deadline is 31 January. Four of five seeded bugs were caught. The auditor checked the directive from memory, not from a fetched copy, and the audit file says so on every row.

**Worst defect (medium):** a business that rents out one property listing more than 2,000 times a year, such as a hotel, is an excluded seller under Annex V, but the tool told it "Likely reported". The FAQ said rentals are reported "even for a single transaction", with no caveat. The tool still does not model this case. The FAQ now names it and says the tool does not check it.

Also fixed in this PR:

- The "what is sent" text for transport listed property fields, and it now follows Annex V Section III(B).
- Headroom is rounded to the cent.
- Blank or hex input is rejected.
- The consideration field now says "after platform fees".
- Changing the 31 January deadline used to leave every test green; a new test pins it.

## ADA Title II evidence: not at the bar

The reviewer is an ADA coordinator for a city or a school district. The tool looks up a public entity's web-accessibility compliance date and turns an axe-core scan into a dated evidence record. The dates match the Department of Justice's April 2026 interim final rule (91 FR 20902): 2027-04-26 for 50,000 people or more, and 2028-04-26 for smaller entities and special district governments.

**Worst defects (both high):**

1. **School districts got the wrong date.** The page treated every school district as a special district and gave it 2028 "regardless of population". 28 CFR 35.104 excludes independent school districts from "special district government", so a school district with 50,000 or more people is due **2027-04-26**, a year earlier. The FAQ answered "Yes" to "Does a school district get the small-entity deadline automatically?"
2. **A false clean record.** The FAQ points users to the axe-core CLI. A results file saved by the CLI is a JSON array, and the tool read it as "Violations: 0 rules". That is a clean record on a site that may be failing.

Claims scored 1. The accessiBe comparison page described a named competitor's product "based on accessiBe's own public site" and linked nothing. Two seeded bugs out of four survived. One removed WCAG 2.1 AA from the required set, and the other was an off-by-one on the deadline day.

All of these are fixed in this PR, each with a test:

- School districts now use their own population, and the option labels, FAQ, JSON-LD and README say so.
- The tool reads a one-page CLI array and rejects a multi-page one.
- The accessiBe statements link to the pages they come from.
- The `llms.txt` line describing it as an "estimate from numbers typed in" now says what the tool does.

Still open, in the README's known gaps: the pages don't list the 28 CFR 35.201 exceptions (archived content, preexisting documents, third-party content), and an unknown entity type is not rejected.

## What this round shows

Both tools passed their own suites (25 and 34 tests). The high-severity defects were in the parts the authors had not looked up:

- the exact legal definition of "special district";
- the file format the recommended scanner actually writes.

Neither defect turns up by re-reading your own code. The first needed the regulation's definitions section, and the second needed the CLI's source. A later round re-audits both subjects; these scores stay as recorded.
