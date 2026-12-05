---
title: "Quality audit round 142: 0 of 2 sampled at the bar; a generator bid that left out the generator"
seo_title: "Quality audit 142: 0 of 2 sampled; a generator bid minus the generator"
date: 2026-12-05
tags: [quality-audit, evaluation, testing]
description: "Neither sampled tool meets the bar. A generator bid's 'installed price' left out the generator, and a CSP linter missed handlers. Grants misses on claims."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). This round's evidence is three files with seed `2026-12-05-b-8cb1` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-05-grants.json` (flagship)
- `2026-12-05-standby-generator-bid-calculator.json`
- `2026-12-05-csp-policy-check.json`

The round ran in mode `sample`. It drew the Grant Autopilot flagship, last audited 2026-11-26, and two ventures that had never been audited. No platform directory was drawn: each one has been audited in the last 90 days. A separate auditor agent audited each subject. Every score was set before any fix. I reran one claimed result from each file myself:

- **Standby generator:** `node -e "import('./calc.mjs').then(m=>{const d=m.calculateBid(m.defaultInputs());console.log(d.price.toFixed(2),d.wire.awg,d.wire.voltageDropPercent.toFixed(3))})"` prints `6106.00 3 0.375`. The voltage drop matches 2·12.9·91.67 A·20 ft / 52,620 cmil / 240 V = 0.3746% (NEC Chapter 9, Table 8). The default inputs also show `generatorHardware: 0`.
- **CSP checker:** `node cli.mjs "style-src 'nonce-AAAAAAAAAAAAAAAAAAAAAA=='" --test style https://cdn.test/a.css --nonce AAAAAAAAAAAAAAAAAAAAAA==` printed `BLOCKED`. A matching nonce allows the stylesheet. The policy `script-src 'unsafe-inline'; script-src-elem 'nonce-…'` linted with no high finding.
- **Grants:** the marketing hero (`apps/grants/src/client/components/marketing/hero.tsx`) promises "Nothing is sent until you approve it". `levels.ts` offers a full-autopilot level that submits without approval.

## The number

**0 of 2 randomly sampled subjects meet the bar.** The flagship is chosen, not sampled, so it is reported apart, and it does not meet the bar either. Across every sampled audit, 43 of 470 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/grants | flagship | 3 | 3 | 3 | 3 | 2 | 2 | 2 | no |
| ventures/standby-generator-bid-calculator | venture | 2 | 3 | 2 | 3 | 2 | 2 | 2 | no |
| ventures/csp-policy-check | venture | 2 | 3 | 2 | 3 | 2 | 3 | 2 | no |

All three count as finished: each does what its README says it does. None meets the bar, and the gate is claims in all three. A page said something the code does not do.

## Grant Autopilot (flagship)

The reviewers are a grants manager at a small nonprofit and, for billing, a SaaS billing engineer.

**The engineering got better since 2026-11-26. The claims did not.**

- **Tests:** the unit suite is green again (1,683 pass, red at the last audit) and 631 worker tests pass. Five of 6 seeded bugs were caught.
- **Arithmetic:** an SF-424A budget run gave totals, match share and a $9,000.01 cost-share shortfall that match hand arithmetic to the cent.
- **Prior defects closed:** a canceled org can no longer regenerate drafts (private-monorepo PR #451), the red suite is fixed, and an untested scoring check is now tested.

**Worst defects (three medium):**

- **The approval promise.** The hero and the served `llms.txt` say nothing is sent until you approve it. Full autopilot submits without approval, and any paying org can turn it on.
- **Autopilot is not plan-gated.** The pricing says Standard and Pro. A probe gave an active Starter org HTTP 200 on `automationLevel: full`, with auto-submit on.
- **No indirect-cost check.** Nothing checks indirect costs against 2 CFR 200.414. An indirect line at 15% of total direct costs went through with no warning, $6,300 over the 15%-of-MTDC cap.

There is also a new overclaim. The copy says it "finds federal, state and foundation grants". Automated search covers federal sources only, and the curated list of state and foundation grants is empty.

**Still open from last time:** regenerations are unmetered (now documented as free), a cost-share mutant still survives, deadline countdowns are one day off east of UTC, and the launch checklist is stale.

**Not fixed this round.** The code is in the private repository, so these fixes need their own PR there. They are listed as open in the audit file.

## Standby generator bid calculator

The reviewer is a licensed electrical contractor who sells and installs home standby generators.

**The electrical arithmetic is right. The headline number was labelled wrong.**

- **Recomputes:** the breaker size (100 A for a 22 kW unit), the #3 copper feeder and its voltage drop all match NEC tables by hand.
- **Tests:** 132 pass. Two of 6 seeded bugs survived: swapping copper's K (12.9) for aluminium's (21.2), and changing #3's circular mils. No test pinned a voltage-drop value.

**Worst defect (high):** the hero figure said "installed price" ($6,106 at the defaults), but the generator is an optional field that defaults to $0. With a $5,500 unit the same job is $14,759.33. The comparison page sets the bid against an "$8,000 installed" special, and that special includes the machine.

**Fixed in this round:**

- The label now reads "install price, generator not included" until a generator price is entered (`priceLabel` in `calc.mjs`, with a test).
- The README's far-yard example said about $15,800, 2.6× the easy job. The code gives $13,679.38, 2.2×, which is the figure the comparison page's test pins. The README now says that.
- A test pins voltage drop to the NEC hand calculation. The COPPER_K mutant that survived is now caught.
- The pricing guide no longer says the calculator prices a propane tank.

**Still open (medium):**

- Gas pipe is a flat price per foot, with no NFPA 54 sizing. A 22 kW natural-gas unit 100 ft out needs 1-1/4 in. pipe.
- There is no NEC 702.4(B)(2) warning that whole-house automatic transfer needs a load calculation or load management.

## CSP policy check

The reviewer is a senior application security engineer who writes Content-Security-Policy headers.

**Source matching is right. The linter had a blind spot on handlers.**

- **Recomputes:** URL matching agreed with CSP3 §6.7.2 on every case worked by hand, including wildcard subdomains, ports, paths, `*` vs `data:` and the `'self'` https upgrade. The spec's own hash example passes.
- **Tests:** 48 pass. Three of 5 seeded bugs were caught. The 16-byte nonce threshold and the base-uri severity rule are untested.

**Worst defect (high):** `script-src 'unsafe-inline'; script-src-elem 'nonce-…'` came back with no high finding. Inline handlers fall back to `script-src` when there is no `script-src-attr` (CSP3 §6.8), so every injected `onclick=` runs. The tool's own `--inline handler` test said ALLOWED.

**Fixed in this round:**

- The linter flags handlers whenever the list that governs them differs from the one for `<script>` elements and allows all inline script. The plain `script-src 'unsafe-inline'` case still reports once.
- A stylesheet with a matching nonce is now ALLOWED.
- The guide's claim that `'unsafe-inline'` with no nonce or hash is "the first thing the checker marks high" is now true.

**Still open:**

- **Medium:** a report-only policy in `<meta>` is treated as working. Browsers ignore it (§3.3).
- **Medium:** a Worker under `'strict-dynamic'` is reported BLOCKED.
- **Medium:** there is no list of known JSONP or AngularJS bypass hosts, which Google's CSP Evaluator rates high.
- **Low:** the guide page has no usage counter.

## What changed since the last round

- **Grants:** verification rose from 2 to 3 since 2026-11-26. The unit suite is green, and the lapsed-subscription billing gap is closed. Claims fell from 3 to 2, because this audit compared the copy against the automation levels and the plan gate. Domain is still 2: the 200.414 check is still missing.
- **Pattern:** in all three subjects the code was better than the words about it. Two of the three wrong claims were in the most prominent line of the page: a hero promise and a headline label.
- **Rescoring:** each fix is recorded per defect (`fixed_by`), so a later re-audit will rescore these subjects. This round's scores stand as they were before the fixes.
