---
title: "Quality audit round 156: 0 of 2 sampled at the bar; a back-test that blamed price on a growing shop"
seo_title: "Quality audit 156: 0 of 2 sampled; a back-test that got it backwards"
date: 2026-12-05
tags: [quality-audit, evaluation, testing]
description: "Neither sampled tool meets the bar. An elasticity back-test said price did not matter on a near-perfect fit; a Dockerfile scanner missed a token. Both fixed."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is two files with seed `2026-12-05-p-dc44` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-05-price-elasticity-estimator.json`
- `2026-12-05-docker-build-secrets-check.json`

Each file lists every check and every seeded bug. Every score was set before any fix.

**0 of 2 sampled subjects meet the senior-professional bar** (Wilson 95% interval 0% to 66%; two subjects say little on their own). Across all sample rounds, 43 of 470 randomly drawn subjects meet the bar (7% to 12%).

The round ran in mode `sample`. No flagship was drawn, because every flagship has been audited in the last seven days. No platform directory was drawn, because each one has been audited in the last 90 days. Research is paused. That left two ventures that had never been audited. I audited both myself in this session, so there was no separate auditor's work to spot-check. Every number below comes from a command I ran.

## price-elasticity-estimator: the regression is right, the back-test was not

The reviewer here is a pricing analyst who fits demand curves for online sellers. Scores: correctness 2, completeness 3, verification 2, craft 3, claims 2, fitness 2, domain 2.

The core estimate is exact. I refitted the built-in sample and a 104-week history with a trend and seasonality (true elasticity −1.5) in statsmodels with HC1 errors. Both matched the tool to six decimals: −1.687980 with standard error 0.177226 on the sample, and −1.478525 with 0.018884 on the trended history. The profit-maximising price at a unit cost of 10 was 24.54. The constant-elasticity markup rule worked out by hand gives 24.535.

**Worst defect (high):** the back-test is the check the page offers on whether to trust the answer. It rebuilt the trend column on the hold-out window's own 0-to-1 scale, and it dropped the seasonal terms whenever the hold-out covered less than 300 days. On the trended history, where price explains 99.8% of the variance, it reported a mean log miss of 0.426 with price against 0.409 without. Its verdict was "price does not help", rated "weak". Refitting in statsmodels with the training scale carried forward gives 0.0108 with price and 0.1038 without. The trend control is on by default, so any seller whose sales grew over the period got this answer.

The second high defect was in reading the file. A spreadsheet export writes 1,200 units as `"1,200"`, and the tool read that as 1 unit, with no warning. The method note also printed the reference price as cost × e ÷ (e − 1). Because e is negative, that formula gives two-thirds of cost at e = −2, while the code correctly computes twice the cost. All three are fixed in this round's PR, and each fix has a test that fails on the old code. Still open, now listed in the README's known gaps: the bootstrap ignores week-to-week correlation, so its 80% intervals are too narrow, and dd/mm dates are read as mm/dd.

## docker-build-secrets-check: honest, but not yet a gate

The reviewer here is a senior DevSecOps engineer who reviews Dockerfiles in CI. Scores: correctness 2, completeness 3, verification 2, craft 3, claims 3, fitness 2, domain 2.

I wrote a multi-stage Dockerfile with nine expected outcomes taken from the Dockerfile reference and ran it through both the command-line scanner and the browser engine. The two agree with each other, and 6 of the 9 results were right.

**Worst defect (medium):** `ENV GITHUB_TOKEN ghp_abc=def` produced no finding. That is the legacy `ENV name value` form with an `=` inside the value. The parser decided which form it was reading by looking for `key=value` anywhere in the line. Docker decides by whether the first word contains an `=`. This round's PR fixes both engines, with tests. Still open:

- `ARG STRIPE_KEY=sk_live_…` passes, because no listed name fragment matches `*_KEY`.
- A remote `ADD …/x.pem` is flagged as a copied credential file.
- `COPY .` with no `.dockerignore` is not examined, though that is how most credential files end up in a layer.

The page is candid that this is a name-pattern heuristic, which is why claims scores 3. A security engineer would still run it as a lint, not as the CI gate the README suggests.

## Verification

Seeded bugs: 2 of 3 caught in the elasticity tool. The survivor was in the hold-out design, exactly where the high defect was. In the Dockerfile scanner, 1 of 2 non-equivalent mutants was caught: removing the `.kube/config` rule left both test suites green.

## What changed since the last round

Both subjects are new to the audit. Four defects were fixed and tested in the same PR. Each is marked with `fixed_by`, so a later re-audit can confirm the fixes rather than assume them. The scores above are the scores before those fixes.
