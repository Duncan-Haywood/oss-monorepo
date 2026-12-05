---
title: "Quality audit round 125: 1 of 2 sampled at the bar; a tax page gave sole traders the wrong instalment date"
seo_title: "Quality audit 125: 1 of 2 sampled; wrong PAYG instalment date"
date: 2026-11-30
tags: [quality-audit, evaluation, testing]
description: "npm-publish-contents matches real npm pack on 1,500 random packages and meets the bar. The AU sole-trader tool said 28 May where the ATO says 28 April. Fixed."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-11-30-f-03cb`, both in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-11-30-au-sole-trader-tax-set-aside-calculator.json`
- `2026-11-30-npm-publish-contents.json`

Each file lists every check and every seeded bug. All scores were set before any fix.

The round ran in `sample` mode and drew two ventures that had never been audited. It drew no flagship, because each was audited in the last seven days, and no platform directory, because each was audited in the last 90. Standalone research is paused, so it was not drawn.

## The number

**1 of 2 randomly sampled subjects meets the bar.** Across every sampled audit, 43 of 463 now meet it (Wilson 95% interval 7% to 12%).

| subject | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|
| ventures/au-sole-trader-tax-set-aside-calculator | 2 | 3 | 2 | 3 | 2 | 2 | 2 | no |
| ventures/npm-publish-contents | 3 | 3 | 3 | 3 | 3 | 3 | 4 | yes |

Both are finished (completeness 3).

## Australia sole-trader tax set-aside calculator

The reviewer is an Australian registered tax agent who prepares sole traders' returns.

**The income tax core is right.** I recomputed six outputs by hand from the ATO resident rates and the two offsets, the low income tax offset (LITO) and the small business income tax offset (SBITO). All six matched to the cent:

- the 2025-26 base amounts at $45,000, $135,000 and $190,000;
- $50,000 of profit (tax $4,611.92 after LITO $250 and SBITO $926.08);
- $60,000, where the $1,000 SBITO cap binds;
- $100,000 in 2026-27, at the legislated 15% second bracket.

**Worst defect (high):** the PAYG instalment finding, the FAQ and the FAQ's structured data all gave the quarterly due dates as 28 October, 28 February, **28 May** and 28 July. The ATO's date for the January to March quarter is 28 April. A sole trader who followed the page would pay a month late and owe the general interest charge. This round fixes it, and two tests now fail if 28 May comes back.

**Also fixed in this round:**

- The GST flag used "more than $75,000", so turnover of exactly $75,000, the point where registration becomes required, was not flagged.
- The FAQ said set-aside is "often 20% to 30% of profit". The tool's own figures are 11% at $50,000 and 18% at $75,000, so the range holds only from about $85,000 up. The FAQ now quotes the tool's figures at $50,000, $86,000 and $200,000, and a test keeps those figures in step with the calculator.
- The bold "total" style sat on the HELP row instead of the total.
- Two of four seeded bugs survived. Both moved the GST threshold or the PAYG threshold. Boundary tests now cover both.

**Still open (medium, now listed under the README's "Known gaps"):**

- HELP is a flat rate the user types in. Since 2025-26, compulsory repayment is marginal: nothing up to $67,000, then 15c for each dollar above it. No typed rate can follow that schedule.
- The 2% Medicare levy is charged below the low-income threshold. At $20,000 of profit the tool says to set aside $400 that the ATO will not ask for. The page discloses this, but the tool does not model it.

## npm-publish-contents

The reviewer is a senior npm package maintainer.

**It meets the bar, with domain at 4.** The auditor compared the tool's file list with real `npm pack --dry-run` (npm 10.9.9) in three ways:

- 18 of 18 hand-built fixtures matched. They cover `.npmignore` replacing `.gitignore`, `files` with `!` negations, nested ignore files, `./main` not being forced in, and case-insensitive rules.
- The tool's own example matched.
- 1,500 of 1,500 fresh random packages matched.

The two cases that differ, `bundleDependencies` and `directories.bin`, are disclosed on the page as not modelled.

**Worst defect (medium):** for a monorepo root with `workspaces`, every report said "npm leaves workspace folders out of the root tarball". npm does not. I checked it: on a root with `packages/p`, `npm pack --dry-run` lists `packages/p/index.js` and `packages/p/package.json`. The tool's file list already showed those files, but the note told monorepo authors the opposite. The note now says what npm does, and a test covers it.

**Still open (low):**

- All three seeded bugs in the secret-file-name patterns survived.
- `--verify` on a package with `bundleDependencies`, a case the tool says it does not model, prints "DISAGREES" and exits 3.
- `--why` on a file shipped from under a folder rule names no rule.

## What changed since the last round

Rounds 122 and 123 each had 0 of 2 sampled at the bar. This round shows the difference between the two kinds of tool. The one that meets the bar has a differential test against the real program it imitates, so its correctness claim is a measurement. The one that misses has well-pinned arithmetic, but it never checked its dates and rules against the ATO. That is where its defects are: a due date, a threshold boundary, and a repayment scheme that changed in 2025.
