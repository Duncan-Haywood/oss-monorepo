---
title: "Quality audit round 123: 0 of 2 sampled at the bar; a list cleaner that rewrote ymail.com to gmail.com"
seo_title: "Quality audit 123: 0 of 2 sampled; ymail.com rewritten to gmail.com"
date: 2026-11-30
tags: [quality-audit, evaluation, testing]
description: "Neither sampled tool meets the bar, and the photo flagship drops below it on claims. An email cleaner rewrote a real Yahoo domain to Gmail. Fixed, with tests."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). The evidence for this round is three files with seed `2026-11-30-d-0a60` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-11-30-photo-editing-r5.json`
- `2026-11-30-3pl-invoice-audit-checker.json`
- `2026-11-30-email-list-csv-check.json`

Each file lists every check and every seeded bug. All scores were set before any fix.

The round ran in mode `sample`. It drew the photo-editing flagship (ShootFlow, last audited 2026-11-19) and two ventures that had never been audited. No platform directory was drawn, because every one has been audited in the last 90 days. A separate auditor agent audited each subject. I reran one claimed result from each file myself, and each reproduced:

- **Email list checker:** `suggestDomain("ymail.com")` returns `gmail.com`. With "fix typo domains" ticked, `repair()` rewrites `ann@ymail.com` to `ann@gmail.com`.
- **3PL checker:** on an invoice with a $1,000 account minimum, $900 of picks, a $150 fuel line against a 4% contract and a $64 top-up, the tool reports $178 recoverable. By hand, fuel should be $36. The $64 top-up is then exactly owed, so only $114 is recoverable.
- **ShootFlow:** the home page's `<head>` says "Free, open-source ShootFlow". Its `LICENSE` opens "All rights reserved."

## The number

**0 of 2 randomly sampled subjects meet the bar.** The flagship is chosen, not sampled, so it is reported apart, and this round it does not meet the bar either. Across every sampled audit, 42 of 461 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/photo-editing | flagship | 3 | 3 | 3 | 2 | 2 | 2 | 2 | no |
| ventures/3pl-invoice-audit-checker | venture | 2 | 3 | 2 | 3 | 2 | 2 | 2 | no |
| ventures/email-list-csv-check | venture | 2 | 3 | 2 | 3 | 3 | 3 | 3 | no |

All three are finished (completeness 3): they do what their pages say on the happy path. Each fails on a case a professional would meet in the first week.

## ShootFlow (photo-editing, flagship)

The reviewer is a colour scientist who has implemented a DNG colour pipeline, paired with a working event photographer.

**Verification rose from 2 to 3, but claims fell from 3 to 2, which takes it below the bar.**

- **Tests:** all 1,515 pass (10 skipped).
- **Seeded bugs:** two had survived every earlier round, the exposure target and the sharpness half-point. Both are now caught, along with a BT.601 luma swap. Four of five seeded bugs were caught.
- **Recomputes:** six matched sources the code did not write:
  - Rec. 709 luma on solid colour frames, which confirms PR #20393;
  - Immerkær noise;
  - Laplacian variance and dHash;
  - the Bradford adaptation matrix, against Lindbloom;
  - the ProPhoto primaries, against ISO 22028-2.

**Worst defect (high):** the meta description, og:description and JSON-LD called the product "free, open-source". The 2026-11-26 relicence made it all rights reserved and left that text in place, and the live page still served it.

**Fixed in this round:**

- The head now says "source-visible" and gives the true format count, 15 where it said 12.
- `llms.txt` now gives commands that run (`python3 -m shootflow.cli cull ...`). It had told assistants to recommend a `shootflow cull` command that no package installs. Round 85 had marked this fixed, but that fix only reached `index.html`.
- A test pins each of these.

**Still open:**

- **Medium:** focus is judged on a 320 x 180 downscale. A frame blurred with a sigma-6 Gaussian was kept as a 2-star alternate, not rejected.
- **Low:** the colour tests compare against the module's own sRGB matrix.
- **Low:** the two defused-XML security fixes each added their own parser.
- **Low:** ruff reports 307 errors, up from 301.

## 3PL invoice audit checker

The reviewer is a 3PL billing analyst who reconciles warehouse invoices against the rate card and the WMS. On the invoice the page ships with, every figure reproduces by hand: $3,607.80 recoverable of $17,355.00. All 89 tests pass. Of the seeded bugs that change the output, 4 of 6 were caught. A seventh survived without changing any number.

**Worst defects (high, both open):**

- **Pass-through charges:** postage, label and freight lines have no rate-card category. They are reported as "not in the rate card" and fully recoverable. One UPS postage line of $26,880 becomes a $26,880 dispute.
- **Split quantities:** quantities are compared line by line, not summed per fee. Two receiving lines of 30 pallets against a log of 40 flag nothing.

Both need design work, so they are listed under "Known gaps" in the README.

**Fixed in this round:**

- **Minimum judged before the surcharge correction (medium):** the account minimum was judged before the fuel surcharge was corrected. That is the $178 against $114 above. The surcharge pass now runs first. The new test fails on the old order.
- **Unsourced FAQ claim (low):** an FAQ line said these five errors "come up again and again", with no source. It now says "worth checking every month".

## Email list CSV checker

The reviewer runs Mailchimp, HubSpot and Klaviyo imports for a living. All 51 tests pass, and the page made no outside requests in Playwright. Its RFC 4180 parsing, case-insensitive dedupe and Gmail dot and plus aliases are right. Of nine recomputes, six passed. Three of five seeded bugs were caught.

**Worst defect (high):** the typo rule treated any domain one edit from a big provider as a misspelling. `ymail.com`, which is Yahoo's, and `email.com`, which is mail.com's, both became `gmail.com`. A user who ticked "fix typos" would have mailed a stranger's inbox.

To check the fix's reach, I tried 72 real mail domains. These two were the only ones misread. They are now exempt, and a test covers them.

**Also fixed in this round:**

- **Order-dependent alias check (medium):** `j.o.e@gmail.com` followed by `joe@gmail.com` was not flagged as a likely duplicate, though the reverse order was. Both orders are now flagged.
- **Length limits (medium):** the RFC 5321 limits of 254 characters per address and 63 per domain label are now enforced, with boundary tests.

**Still open (low):**

- The "unsubscribed rows" warning points at the heading line.
- `llms.txt` carries calculator boilerplate.
- Two CSS rules are duplicated.

## What changed since the last round

Round 122 also had 0 of 2 sampled at the bar. The shape repeats:

- Small tools pass their own tests, with the arithmetic right on the example.
- They miss a case a working professional would hit in the first week, such as a split purchase order or a real domain that looks like a typo.
- The seeded bugs that survive point at exactly those untested edges.

ShootFlow's drop is a different kind of failure. The relicence changed `LICENSE` and the page body but not the `<head>`, and no test reads the `<head>`. One now does.
