---
title: "Quality audit round 122: 0 of 2 sampled at the bar; a pip.conf the scanner called clean"
seo_title: "Quality audit 122: 0 of 2 sampled; a pip.conf the scanner called clean"
date: 2026-11-30
tags: [quality-audit, evaluation, testing]
description: "Neither sampled product meets the bar; the changepoint detector flagship holds it. A pip.conf scanner missed pip's own syntax. Fixed here, with tests."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). The evidence for this round is three files with seed `2026-11-30-c-4e55` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-11-30-changepoint-detector.json`
- `2026-11-30-nua-employer-stock-calculator.json`
- `2026-11-30-dependency-confusion-check.json`

Each file lists every check and every seeded bug. All scores were set before any fix.

The round ran in mode `sample`. It drew the flagship changepoint detector (last audited 2026-11-19) and two ventures that had never been audited. No platform directory was drawn, because every one has been audited in the last 90 days. A separate auditor agent audited each subject. I reran one claimed result from each file myself, and each reproduced:

- The NUA calculator, with the stock falling 10% a year for 5 years, shows $60,000 of sale tax. By hand it is 15% of the $195,245 actually gained, $29,286.75.
- The dependency-confusion scanner reports `[]` for a `pip.conf` containing `extra-index-url = https://pkgs.internal.example.com/simple/`. `pip config list` shows pip reading that key.
- An independent Bayesian online changepoint run on the Nile gives 0.786 at 1899, the figure the engine prints, and 0.925 summed over the 7-point window its label names.

## The number

**0 of 2 randomly sampled subjects meet the bar.** The flagship is chosen, not sampled, so it is reported apart, and it does meet the bar. Across every sampled audit, 42 of 459 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/changepoint-detector | flagship | 3 | 3 | 3 | 3 | 3 | 3 | 3 | yes |
| ventures/nua-employer-stock-calculator | venture | 2 | 3 | 2 | 2 | 3 | 2 | 2 | no |
| ventures/dependency-confusion-check | venture | 2 | 2 | 2 | 2 | 1 | 2 | 2 | no |

## Changepoint detector (flagship)

The reviewer is an applied statistician who runs changepoint, business-cycle and interrupted-time-series analyses.

**It still meets the bar, and craft rose from 2 to 3.** All 1,216 tests pass in about 5 minutes. Five recomputes this round were new, not replays of the last audit's checks, and all matched to rounding:

- an unpruned Bayesian online changepoint pass (Adams and MacKay) on the Nile and on the coal-mining disasters;
- an exact optimal partition of 1,859 FTSE returns under the mean-and-variance model;
- a Prais-Winsten fit with month dummies for the 1983 UK seat-belt law;
- the business-cycle composite, which dated all 16 NBER peaks and troughs within 3 months.

Four of five seeded bugs were caught. The `engine.mjs` monolith flagged on 11-09 and 11-19 is now 620 lines, with shared helpers in `stats-core.mjs`. The Shopify daylight-saving defect is closed.

**Worst defect (medium):** the figure beside each change was labelled "Bayesian prob. (±3 points)" and described as the "probability on a change within 3 points". It was the largest single-point probability in that window, which understates it: 79% on the Nile against about 92% for the window. The same label was in the paid report.

**Fixed in this round:** the summary, page table, paid report, sample report, `llms.txt` and README now call it the peak at one point. A new test pins 0.786 for the Nile and the wording; narrowing the window had survived all 1,216 tests before.

**Still open (low):**

- the page says BIC splits "roughly one series in ten" of pure noise at n = 300, but 400 seeded series split 5.75%;
- the venture is on the proprietary track but still FSL-1.1-MIT;
- the README is 11,057 lines;
- 273 test files sit flat in the venture root.

## NUA employer stock calculator

The reviewer is a CPA or enrolled agent who advises retiring employees on in-kind distributions of employer stock from a 401(k).

**The sample case is right**: tax now, sale tax, both nets and the $31,592 advantage all match the hand arithmetic. The page works in Chromium, and blank or negative inputs are refused. The net investment income tax is handled correctly: realized NUA is not investment income under Treas. Reg. 1.1411-8(b)(4)(ii), and the page says only post-distribution gain is affected.

**Worst defect (high):** when the stock fell after the distribution, the full NUA was still taxed. Treas. Reg. 1.402(a)-1(b) taxes NUA only to the extent it is realized. At -10% a year for 5 years, the verdict flipped from "NUA ahead by $9,572" to "rollover ahead by $21,141".

Two medium defects came with it. The IRA side never charged the 10% additional tax before 59½, although the separation-at-55 exception does not reach IRAs (IRC 72(t)(3)(A)). And a state rate of -20% was accepted and computed.

**Fixed in this round:**

- sale tax counts only the NUA that is realized, and a sale below basis owes none;
- the IRA side adds the 10% when the withdrawal falls before 59½, with a finding and a FAQ line that say why;
- state, growth and tax-fund rates are range-checked, and blanks take the default;
- four new tests fail on the old engine, including the state-rate and tax-fund cases that let two seeded bugs survive.

**Still open (low):** the age-55 exception is coded on attained age, not the calendar year; with "not a lump sum" the headline still shows the NUA result; the triggering events do not say which apply to employees and which to the self-employed.

## Dependency confusion check

The reviewer is an application-security engineer who does software supply-chain reviews.

**It reads the files it names and makes no network calls**, as it says, and the page escapes pasted text. The npm side and the `--extra-index-url` flag are detected. Its tests passed (59 and 20), but 3 of 6 seeded bugs survived.

**Worst defect (high):** `pip.conf` and `pip.ini` spell the option as a key, `extra-index-url = <url>`, and the scanner only looked for the flag. The configuration file every page lists as supported was reported clean, and `--fail-on-risk` passed. `PIP_EXTRA_INDEX_URL` in a CI `env:` block was missed the same way.

**Claims scored 1.** The pages quoted pip's documentation as saying "people can substitute-attack you with this option". The auditor found that sentence in no pip documentation from 21.0 to 24.0, nor in pip's source. The comparison with Socket said Socket does not read your `requirements.txt` or `package.json`; Socket's own documentation says it does.

**Fixed in this round:**

- both engines match the flag, the config key (any case, `-` or `_`) and the environment variable, and ignore inline comments;
- the pages quote pip's real sentence, "There is no priority in the locations that are searched", with a link;
- the Socket comparison now says Socket reads manifests and lockfiles to analyse the packages, and this tool reads only the configuration;
- "four boxes" is now "three", the number on the page;
- new tests fail on the old regex and on the old wording.

**Still open:** the npm attack path is described as "a machine without that `.npmrc`", where the documented exposures are a registry that also proxies npmjs or an unclaimed scope (medium); the public-registry allow-list and scope skip have no test (medium); `.npmrc` is read first-match rather than last-match, invalid `package.json` shows "No findings.", and a non-UTF-8 `.npmrc` crashes the CLI (low).

## What changed since round 121

The sampled share went from 42 of 457 to 42 of 459. Neither sample met the bar.

Both sampled products were finished, and both got the common case right. Both failed on an input the author never tried:

- a stock that falls;
- the way pip's own configuration file spells the option.

In both, a seeded change to the core logic survived because no test fed that input. Two of the three subjects also quoted or described an outside source in a way the source does not support: a pip sentence that does not exist, a competitor's feature said to be missing. Every fix here adds a test that fails on the old code or the old wording.
