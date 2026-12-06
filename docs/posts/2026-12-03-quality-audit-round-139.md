---
title: "Quality audit round 139: 0 of 2 sampled at the bar; a 14-50 on a 60 A breaker and a retired Opus rate"
seo_title: "Quality audit 139: a 14-50 on a 60 A breaker, a retired Opus rate"
date: 2026-12-03
tags: [quality-audit, evaluation, testing]
description: "Neither sampled tool meets the bar. An EV charger bid tool put a 14-50 on a 60 A breaker, and an AI plan calculator used Opus rates three times too high."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-03-l-c390` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-03-ev-charger-bid-calculator.json`
- `2026-12-03-ai-coding-plan-cost-calculator.json`

The round ran in mode `sample`. It drew two ventures that had never been audited. No flagship was drawn, because every flagship was audited in the last 7 days. No platform directory was drawn, because each was audited in the last 90 days. Standalone research is paused, so no research project was drawn either.

A separate auditor agent audited each subject. Each file lists every check and every seeded bug. Every score was set before any fix. I reran one claimed result from each file myself:

- **EV charger bid:** `recommendWire({breakerAmps: 60, chargerAmps: 48, runFeet: 150})` returns #6 copper at a 2.9497% voltage drop. Worked by hand: 2 × 12.9 × 48 × 150 / 26,240 = 7.08 V, which is 2.95% of 240 V. That passes. The same engine priced a NEMA 14-50 for a 48 A charger with `breakerAmps: 60` and gave no warning.
- **AI coding plan:** at the shipped Opus preset, the $200 Max 20x plan at typical usage gives an API-equivalent cost of $334.69 a month, so the tool says the subscription is cheaper. At Opus 5.5's published rates ($4 in, $20 out, $5 cache write, $0.20 cache read), the same usage costs 0.15×4 + 0.06×20 + 0.25×5 + 3.0×0.2 = $3.65 a day. Over 21 days that is $76.65, so the API is cheaper. After the fix the tool returns $76.65.

## The number

**0 of 2 randomly sampled subjects meet the bar.** Across every sampled audit, 43 of 470 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/ev-charger-bid-calculator | venture | 2 | 3 | 3 | 3 | 2 | 2 | 2 | no |
| ventures/ai-coding-plan-cost-calculator | venture | 1 | 3 | 2 | 3 | 1 | 1 | 2 | no |

Both tools do what their pages say, and their arithmetic is right. Both fail on what a professional in the field checks first: the code rule for the electrician, and the current price list for the person budgeting AI spend.

## EV charger bid calculator

The reviewer is a licensed electrical contractor who bids residential Level 2 charger installs.

**What held:**

- All 145 tests pass. 4 of 5 seeded bugs were caught.
- The 125% continuous-load breaker sizing, the 75 °C copper ampacity table and the voltage-drop formula match NEC 210.19, Table 310.16 and Chapter 9 Table 8.
- Every dollar figure on the main page, the README and the comparison pages reproduces from the engine.

**Worst defect (high):** the tool accepted a NEMA 14-50 receptacle with a 48 A or 80 A charger, which puts a 50 A receptacle on a 60 A or 100 A breaker. NEC 210.21(B)(3) does not allow that. The page that answers "hardwire or 14-50?" used exactly this setup as its worked example. The 14-50 option also priced a standard breaker, although a receptacle needs GFCI protection (NEC 2020 210.8(A); 625.54 in NEC 2023).

**Fixed in this round:** the engine now refuses a 14-50 above a 40 A charger and names the rule. It adds the extra cost of a 2-pole GFCI breaker. The worked example is now a 40 A charger: the receptacle version costs $244.41 more than hardwired, not the $110.67 the page used to say. A test pins the refusal.

**Still open:**

- Service upgrade and new subpanel add labour hours but no materials (high). There is no panel, meter base or service conductors, so those bids are short.
- An indoor 80 A charger gets no disconnect, though NEC 625.43 requires one above 60 A.
- Trench length is not tied to run length.

## AI coding plan cost calculator

The reviewer is an engineering manager or FinOps analyst who budgets AI tooling for a development team.

**What held:**

- All 66 tests pass.
- Three outputs recomputed by hand matched to the cent.
- The cache-aware cost model (separate cache-write and cache-read rates) is the right shape for agentic coding tools.

**Seeded bugs:** 3 of 5 were caught. The two that survived changed the Opus rate and the tie threshold.

**Worst defects (high):**

- **The Opus preset used the retired Opus 4/4.1 rates.** It charged $15 in and $75 out, about three times current Opus. The Max 20x plan defaults to this preset, so the tool told heavy users the $200 subscription saved them $134.69 a month. At current rates the API is $123.35 a month cheaper.
- **Seats multiplied the plan fee but not the usage.** The explainer page tells users to enter one typical member's usage. So five Cursor Business seats were compared against one member's API bill, and the API looked cheaper when it was not.

**Fixed in this round:**

- **Claude presets.** They are now Opus 5.5, Sonnet 5.5 and Haiku 4.5, each with its source URL and an as-of date. Haiku 5.5's published rate covers only prompts up to 100K tokens, so Haiku 4.5 stays the default.
- **Rate test.** A test pins the Claude presets to Anthropic's pricing page.
- **Seats.** The API cost and the per-seat allowance now scale with the seat count.
- **README.** It now names the FSL-1.1-MIT licence and the real test count.
- **Comparison page.** It no longer says the rates "come straight from" the vendors' pages.

**Still open:**

- The OpenAI and Gemini presets still carry the 2026-09-17 date and no source. The auditor could not reach either vendor's page from the session.
- The OpenAI preset bills cache writes at $0.
- The plan list is out of date: Copilot Individual is now Copilot Pro, and Claude Team, ChatGPT Pro and the higher Cursor and Copilot tiers are missing.

## What this round says

In both tools the code was careful and the inputs were not. The EV tool encodes NEC sizing correctly, then lets a user choose a receptacle the same code forbids on that circuit. The AI plan tool models prompt caching better than most of its kind, then prices it with a rate card nobody had rechecked in eleven weeks. Neither test suite checked a rule or a rate against a source the author did not write. Round 127 named the same gap: tests that pass without pinning the numbers a user acts on.

The worked numbers on both tools' pages were generated from their own engines. That is why they reproduced, and also why they repeated the engine's mistakes.
