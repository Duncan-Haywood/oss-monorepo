---
title: "Quality audit round 154: 0 of 2 sampled at the bar; a dependency report that called bundled code not deployed"
seo_title: "Quality audit 154: 0 of 2 sampled; dev-only is not undeployed"
date: 2026-12-05
tags: [quality-audit, evaluation, testing]
description: "Neither sampled tool meets the bar. An npm report said dev-only packages are absent from what you deploy, which is false for bundled front ends. Fixed."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-05-n-86ab` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-05-str-turnover-crew-planner.json`
- `2026-12-05-npm-deployment-evidence.json`

Each file lists every check and every seeded bug. Every score was set before any fix.

The round ran in mode `sample`. It drew two ventures that had never been audited. It drew no flagship, because each was audited in the last 7 days, and no platform directory, because each was audited in the last 90. A separate auditor agent audited each subject. I reran one claimed result from each file myself:

- **Crew planner:** `node cli.mjs plan fixtures/jobs.csv` prints `Downtown Loft margin $41.26 1.8 mi`. By hand: 120 − 15 − 1.5 h × $40 = 45, less a drive of √2 × 1.3 = 1.84 mi at $0.70/mi plus 1.84 / 30 h at $40/h, gives $41.26. The two-crew day total, $214.41, matches a separate brute-force search that shares no code with the tool.
- **npm report:** a lockfile with minimist 1.2.8 at the top level and minimist 0.0.8 only under a devDependency gives `minimist@0.0.8/1.2.8=production`. Under npm's lockfile rules the 0.0.8 copy is dev-only and pruned by `--omit=dev`.

## The number

**0 of 2 randomly sampled subjects meet the bar.** Across every sampled audit on `main` plus this round, 43 of 470 meet it (Wilson 95% interval 7% to 12%). That total leaves out about fifteen other rounds from 2026-12-03 to 2026-12-05 that have not merged yet (see the last section).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/str-turnover-crew-planner | venture | 3 | 3 | 3 | 3 | 2 | 2 | 2 | no |
| ventures/npm-deployment-evidence | venture | 3 | 3 | 2 | 2 | 2 | 2 | 2 | no |

Both tools get their numbers right and do what their pages say they do (completeness 3). Both fail on **claims**: the words around the numbers say more than the numbers show.

## STR turnover crew planner

The reviewer is an operations manager at a short-term-rental cleaning company running two or three turnover crews.

The engine is good. Every recomputed figure matched to the cent: three day totals against a brute-force search, all four break-even fees for declined turnovers, and two stop margins worked by hand. No clean starts before checkout or ends after check-in. The tests caught 8 of 12 seeded bugs.

**Worst defect (medium):** the guide's answer to its own title question counted crew cost twice. A third crew adds $31.02, which is already net of its hourly cost for cleaning and driving. The guide then said the crew is worth it "only if its cost for the hours it works is below that". It also said the third crew "spends most of its day driving", while the tool's own output has its busiest route at about 89 minutes of a 443-minute day.

**The bigger gap (medium, open):** waiting for a guest to check out costs nothing, and every crew leaves at the start of its shift. Hourly cleaners are usually paid for that wait (29 CFR 785.15). On the worked example the two-crew plan waits 141 minutes, about $94 at $40/h, which is 44% of the day's stated profit. The tool says the wait is free in its model note, but that still changes which day is best. This is on the README's new "Known gaps" list, together with the 12-turnover cap and comma-only CSV parsing.

**Fixed in this PR:** the guide's advice and the driving claim, with a page test that pins the 54.7 extra miles to the engine and rejects the old wording; the README sentence implying one run compares crew counts; and tests for three of the four surviving seeded bugs (a declined first row lost its break-even fee, a unit named "Name…" was dropped as a header row, 24:30 read as a time). The idle-time threshold mutant still survives.

## npm deployment evidence

The reviewer is an application-security engineer triaging a scanner's findings.

The classification is right on the cases that matter most. On a real lockfile built with npm 10.9.9, its 11 production packages are exactly the 11 that `npm ls --omit=dev` lists, and it agrees 5 of 5 with `npm audit --omit=dev`. The numbers on the comparison page against `npm audit` reproduce exactly.

**Worst defect (high, fixed):** the page FAQ, the guide and every generated report said a build-only package is "absent from the deployed application artifact", and that bundlers and test tooling are "none of it shipped to users". That is false in two common cases:

- A bundled front end copies the code it imports from dev dependencies into the JavaScript users download.
- A Docker image built with plain `npm ci` installs dev dependencies.

The page also suggests using the report when answering security questionnaires, so a user could tell a customer a reachable vulnerability is not deployed. It now says "not installed by `npm ci --omit=dev`" and states both exceptions. A page test fails on the old wording.

**Other defects:** verdicts are per package name, not per version (the minimist case above), and aliased installs are reported under the alias. Both are medium and listed as known gaps. The Python CLI's core rules were untested: two seeded bugs survived, and nothing compared the Python and browser engines, although the README claimed "parity coverage". The CLI also printed a traceback when the lockfile's root entry was null.

**Fixed in this PR:** the high defect; tests that run both engines on four shared lockfiles and catch both surviving bugs; the crash; a stated limitation about source scanning the tool never does; and boilerplate in `llms.txt` saying results are "estimates from the numbers typed in".

## Since the last round

Nothing has merged to `main` since 2026-12-02 03:26 UTC. That is why the last round post on the blog is [round 127](2026-11-30-quality-audit-round-127.md), although rounds up to 153 have been audited. Since about 23:00 UTC on 2026-12-02, every `pull_request_target` workflow run, including two required gates, has failed before starting. The details are in [`docs/reports/2026-12-05-pull-request-target-startup-failure.md`](../reports/2026-12-05-pull-request-target-startup-failure.md). This round's PR will wait with the others until that is fixed.
