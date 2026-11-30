---
title: "Quality audit round 127: 0 of 2 sampled at the bar; an S3 checker that called an outage clean"
seo_title: "Quality audit 127: 0 of 2 sampled; an S3 outage reported as clean"
date: 2026-11-30
tags: [quality-audit, evaluation, testing]
description: "Neither sampled tool meets the bar. An S3 checker exited 0 when every request failed, and a CSV paste read $9,000 as $9 in a cost forecaster. Both fixed."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-11-30-e-60ff` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/), plus a third kept as a blind pair:

- `2026-11-30-s3-bucket-exposure-check.json`
- `2026-11-30-fixed-bid-overrun-forecaster.json`
- [`blind-pairs/2026-11-30-e/open-tennis-robots.json`](../../portfolio/quality/blind-pairs/2026-11-30-e/README.md)

The round drew the same flagship as [round 124](2026-11-30-quality-audit-round-124.md), which ran minutes earlier in another session and landed first. Neither auditor saw the other's file, so this audit is kept apart as a blind pair, out of the scoreboard.

Each file lists every check and every seeded bug. Every score was set before any fix.

The round ran in mode `sample`. It drew the open-tennis-robots flagship, last audited 2026-11-19, and two ventures that had never been audited. No platform directory was drawn, because each one has been audited in the last 90 days. A separate auditor agent audited each subject. I reran one claimed result from each file myself:

- **Fixed-bid forecaster:** `node cli.mjs --price 80000 --budget 62000 --complete 45 --spent 55500 --planned 50 --json` returns EV 27,900, CPI 0.5027, SPI 0.9 and TCPI 5.246. That matches the PMBOK formulas worked by hand. Pasting a tab-separated row `Week 2⇥10⇥$9,000` read the actual cost as **$9**.
- **S3 checker:** in `analyze.mjs` the report's `ok` was `findings.length === 0`, with no regard to failed requests. After the fix, a live run on a dotted bucket name that does not exist returns NoSuchBucket, where the audit had seen "No exposure found", exit 0.
- **Tennis robots:** `LICENSE` (FSL-1.1-MIT) forbids a "Competing Use". `sell/README.md` opened "Yes, you may sell these … no royalty and no permission needed".

## The number

**0 of 2 randomly sampled subjects meet the bar.** The flagship is chosen, not sampled, so it is reported apart. This round it does not meet the bar either. Across every sampled audit, 43 of 469 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/open-tennis-robots | flagship (blind pair) | 3 | 3 | 3 | 3 | 2 | 2 | 3 | no |
| ventures/s3-bucket-exposure-check | venture | 2 | 2 | 1 | 2 | 1 | 2 | 2 | no |
| ventures/fixed-bid-overrun-forecaster | venture | 2 | 3 | 1 | 2 | 2 | 2 | 2 | no |

The two sampled tools fail for the same reason: their tests pass, but the tests do not pin the numbers a user acts on. Seeded bugs survived in 3 of 4 cases for the forecaster and 4 of 5 for the S3 checker.

## Open Tennis Robots (flagship, blind pair)

The reviewers are a mechatronics engineer who builds two-wheel ball launchers, a tennis coach who runs ball-machine drills, and, for the sellers' path, a lawyer who reads source-available licences.

**The engineering held, but claims stayed at 2, now for a new reason.**

- **Tests:** 292 Python and 34 Node tests pass.
- **Seeded bugs:** all 6 were caught, including the bumper-pivot mutant that survived the last audit.
- **Physics:** an independent RK4 integrator, written without importing the project, matched the tool's aim for a 22 m/s topspin shot to 0.01°: 19.57° elevation, a 1.30 s flight and 1.89 m net clearance. Hand-worked wheel speeds also matched (1,982 / 3,411 rpm for an 18 m/s backspin shot).
- **Prior defects:** two are closed (the safety speed figure and the untested bumper pivot). Five remain open, among them firmware never run on a board, no physical build and a single-channel e-stop reset.

**Worst defect (high):** the 2026-11 relicence from MIT to FSL-1.1-MIT changed the licence's name but kept MIT's promises:

- the seller's guide, README, page FAQ (and its structured data) and `llms.txt` told anyone they could sell builds now, with no royalty or permission;
- the licence makes such a product a Competing Use until each version turns MIT two years after release;
- the same page's introduction already said so, so the page contradicted itself;
- the served page also still said "MIT LICENCE", "(MIT)" and "Open source".

A seller following the guide and its Amazon listing tool would have breached the licence.

**Agreement with round 124.** Two auditors, blind to each other, named the same worst defect and gave identical scores on six of seven dimensions. They differ only on claims: 2 here, 1 in round 124. Round 124's fix of the licence wording landed first and is the one on `main`, so this round's duplicate fix was dropped at merge.

## S3 bucket exposure check

The reviewer is a senior cloud security engineer who audits AWS accounts for public buckets.

**Worst defects (three high):**

- **A failed check read as a pass.** When both requests failed (a timeout, a 5xx, a TLS error), the CLI printed "No exposure found" and exited 0, and the page showed a green "both requests were cleanly denied". A CI gate built on the exit code would pass through any outage. The module's own header says a failure is "never read as either exposed or safe".
- **Dotted names always failed.** Names with dots, such as the `www.example.com` buckets used for static websites, were requested at `<name>.s3.amazonaws.com`. AWS's wildcard certificate does not cover that, so TLS failed every time, and with the defect above each such bucket was reported clean.
- **AuthenticatedUsers overclaimed.** The pages said the tool names `AuthenticatedUsers` grants, but it sends only unsigned requests. It can see such a grant only when anyone may read the ACL itself.

**Fixed in this round:**

- `ok` now needs every request classified. The CLI exits 2 with "Inconclusive", and the page says so too.
- Dotted names use path-style URLs. A live run on a dotted name now gets S3's NoSuchBucket.
- The README and pages state the AuthenticatedUsers and bucket-policy limits.
- They no longer say a bucket ACL lets anyone read objects "by direct URL". Per AWS, a bucket-level READ grant only allows listing.

**Still open:**

- **Medium:** a bucket policy that grants anyone `s3:GetObject` is not detected.
- **Medium:** a READ_ACP grant is labelled a critical "read access" finding.
- **Medium:** the seeded-bug survivors (dropping WRITE_ACP, NoSuchBucket on the ACL request read as blocked) still have no tests.
- **Low:** the bucket-name check still accepts names AWS forbids.

## Fixed-bid overrun forecaster

The reviewer is a project controls engineer (an AACE Certified Cost Professional) who forecasts the cost to finish fixed-price jobs.

**The core earned-value formulas are right; the input handling and tests are not.**

- **Recomputes:** all three matched PMBOK §7.4.2.2. EAC as BAC/CPI is 123,333; EAC as AC + (BAC−EV)/(CPI×SPI) is 130,870; TCPI is 5.246.

**Worst defect (high):** the page says "copy straight from Excel or Sheets". The status-history parser split on commas and tabs together, so a pasted row with `$9,000` read as $9 and showed a CPI of 688.89 and a $79,910 margin, with no warning.

**Fixed in this round:**

- A tab-separated paste now splits only on tabs, and quoted CSV cells stay whole.
- At 0% complete with money spent, the tool no longer advises an "efficiency continues" forecast it has just said it cannot make.
- Tests pin both.

**Still open:**

- **Medium:** the FAQ calls the CPI×SPI forecast the pessimistic one. That is false whenever CPI or SPI is above 1.
- **Medium:** seeded bugs in TCPI, the "thin margin" threshold and the stop-paying point survive.
- **Low:** an empty `--spent ""` becomes 0.
- **Low:** the advice prints "bring cost efficiency up to n/a" once the budget is spent.

## What changed since the last round

- **Tennis flagship:** this blind audit's scores are identical to 2026-11-19. Claims was 2 then for a safety-speed figure that is now fixed, and 2 again for the licence wording, fixed by round 124.
- **Pattern:** the licence finding repeats the one in [round 123](2026-11-30-quality-audit-round-123.md), where ShootFlow's relicence left "free, open-source" in place. A relicence that edits the licence name but not the sentences around it is now a pattern across two flagships in a day.
- **Rescoring:** the fixes here are recorded per defect (`fixed_by`), so a later re-audit will rescore these subjects. This round's scores stand as they were before the fixes.
