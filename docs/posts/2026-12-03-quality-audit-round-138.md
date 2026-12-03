---
title: "Quality audit round 138: 0 of 2 sampled at the bar; right counts, wrong semver and a wrong share"
seo_title: "Quality audit 138: 0 of 2 sampled; semver order and a wrong share"
date: 2026-12-03
tags: [quality-audit, evaluation, testing]
description: "Neither sampled tool meets the bar. A lockfile checker ordered prereleases wrong and let a CI typo pass; a kitchen cost splitter's guide misstated a share."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-03-k-d4c9` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-03-npm-lockfile-duplicates-check.json`
- `2026-12-03-commissary-kitchen-cost-split-calculator.json`

The round ran in mode `sample`. It drew two ventures that had never been audited. No flagship was drawn (each was audited in the last 7 days) and no platform directory (each was audited in the last 90). Each file lists every check and every seeded bug, and every score was set before any fix.

## The number

**0 of 2 randomly sampled subjects meet the bar.** Both are finished: they do what their pages say. Neither reaches a senior practitioner's level. Across every sampled audit, 43 of 470 now meet the bar (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/npm-lockfile-duplicates-check | venture | 2 | 3 | 2 | 2 | 2 | 3 | 2 | no |
| ventures/commissary-kitchen-cost-split-calculator | venture | 3 | 3 | 2 | 3 | 2 | 2 | 2 | no |

The two have the same pattern as round 127. The core arithmetic is right, but the tests do not pin the rules around it. Seeded bugs survived in 1 of 4 cases for the lockfile checker and 3 of 4 for the kitchen splitter.

## npm lockfile duplicates check

The reviewer is a senior Node.js build engineer who owns dependency hygiene for a monorepo.

**The counts are right.**

- **Recomputes:** on three real lockfiles in this repository, an independent Python recount gave the same duplicate, extra-copy and installed totals: 50 / 77 / 795, 13 / 19 / 411 and 0 / 0 / 74.
- **Against npm itself:** running real `npm dedupe --package-lock-only` removed 2 of the 3 rows the tool called "same-major", which fits the page's "usually".
- **Page:** in a headless browser it gave the same summary as the CLI, with no console errors and no network requests.

**The defects (four medium):**

- **Prereleases sorted above their release.** For `2.0.0` and `2.0.0-rc.1`, the overrides hint said to pin `2.0.0-rc.1`. By semver precedence, the release is the higher version.
- **0.x minors were called dedupable.** `0.1.0` and `0.2.0` were labelled same-major, but `^0.1.0` does not accept `0.2.0`, so `npm dedupe` cannot merge them.
- **A CI typo passed the gate.** `--max` with no value, or `--max abc`, compared against NaN and exited 0, whatever the lockfile held. No test ran the CLI, and a seeded `>` to `>=` at the threshold survived.
- **"Who requires each copy" was really "where it is nested".** On one lockfile, every hoisted copy of `debug`, `semver` and `chalk` read `(root)`, and that `package.json` lists none of them.

**Fixed in this round:**

- Versions now sort by semver precedence. A test pins the specification's own eight-version example.
- The same-major key follows caret ranges: `0.y` for 0.x versions, and the exact version for 0.0.x.
- A bad threshold exits 2, and a test runs the CLI.
- The README, page, `llms.txt` and `VENTURE.yaml` now say "nested under", and point to `npm explain` for the full list of who requires a copy.

All four new tests fail on the old code.

**Still open:**

- **Low:** the same version installed at two paths is not reported, though `npm dedupe` removes exactly that.
- **Low:** optional per-platform binaries count as installed duplicates. The README now says so.

## Commissary kitchen cost split calculator

The reviewer is a shared-kitchen operator who bills food-truck tenants monthly and checks the bills like a bookkeeper.

**The arithmetic is exact to the cent.** Every figure below was recomputed by hand and matches.

- **Default 70/30 blend:** a $5,000 pool, minus three $75 base fees, leaves $4,775. Split by the weights, the bills are $2,564.82, $1,528.82 and $906.36.
- **Hours-only figures in the guide:** $2,462.50, $1,567.19 and $970.31.
- **Even split:** $1,000 three ways is $333.34, $333.33 and $333.33.
- **The guide's percentages:** "about 84% more" and "about 35% less" both hold.

**The defects (four medium):**

- **A wrong share on the guide.** It said the lightest tenant uses "roughly a third of the kitchen's booked hours". The defaults give it 15 of 80 hours, under a fifth. The sentence appeared twice: in the page body and in the FAQ structured data.
- **Core rules untested.** Seeded bugs survived in three rules: the largest-remainder order, the blend-weight normalisation (the page sends hours % and storage % separately, so 70/50 is a real input) and the fallback to an equal split when every tenant enters zero.
- **A fee surplus rewards the heaviest user.** When base fees exceed the pool, the surplus is credited by usage. With a $100 pool and three $75 fees, the tenants pay $12.50, $35.94 and $51.56 for 40, 25 and 15 hours.
- **Cost pass-through only.** There is no rate, markup or margin, so a commercial operator who charges an hourly rate plus storage fees cannot model that.

**Fixed in this round:**

- The guide now gives the share as the defaults produce it, and a test derives it from the defaults.
- Three tests pin the remainder order, the normalisation and the fallback. All three seeded bugs are now caught.
- The surplus rule, the pricing model and equal storage weights are listed in the README's new "Known gaps".

## What changed since the last round

- **Pattern:** both tools had right core numbers, and claims a single command disproves: a grep of `package.json`, or 15 divided by 80. A worked figure was checked; the sentence around it was not.
- **Rescoring:** the fixes are in this round's PR. A later re-audit will rescore these subjects. This round's scores stand as they were before the fixes.
