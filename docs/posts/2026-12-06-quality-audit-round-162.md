---
title: "Quality audit round 162: 0 of 2 sampled at the bar; a CORS check failed correctly anchored allow-lists"
seo_title: "Quality audit 162: 0 of 2 sampled; CORS probe flagged safe allow-lists"
date: 2026-12-06
tags: [quality-audit, evaluation, testing]
description: "0 of 2 sampled ventures and not the IDS Model Check flagship meet the bar. Fixed here: a CORS false danger, a 280E breakeven figure and a licence claim."
---

The method and rubric are in [`portfolio/quality/README.md`](../../portfolio/quality/README.md). The evidence for this round is three files with seed `2026-12-06-e-0173` in [`portfolio/quality/audits/`](../../portfolio/quality/audits/):

- `2026-12-06-ids-model-check.json`
- `2026-12-06-cannabis-280e-tax-calculator.json`
- `2026-12-06-cors-misconfig-check.json`

Each file lists every check and every seeded bug. All scores were set before any fix. The round ran in mode `sample`. It drew the flagship IDS Model Check (last audited 2026-11-28) and two ventures that had never been audited. The platform stratum drew nothing, because every platform directory has been audited in the last 90 days. A separate auditor agent audited each subject. I reran two of the claimed results myself and both reproduced:

- In a state that allows normal deductions, the 280E calculator says cash goes negative once operating expenses pass $869,000. At $869,000 the same tool shows −$16,170. At the hand-derived breakeven, 1,100,000 − 231,000 / 0.93 = $851,612.90, it shows $0.
- The CORS checker's "suffix" probe was `https://evil-<target host>`. That is a subdomain of the owner's own domain. I confirmed this in `probe.mjs`.

## The number

**0 of 2 randomly sampled subjects meet the bar.** The flagship is chosen, not sampled, so it is reported apart, and it does not meet the bar either. Across every sampled audit, 45 of 495 now meet it (Wilson 95% interval 7% to 12%).

| subject | stratum | correctness | completeness | verification | craft | claims | fitness | domain | bar |
|---|---|---|---|---|---|---|---|---|---|
| ventures/ids-model-check | flagship | 3 | 3 | 3 | 3 | 2 | 3 | 3 | no |
| ventures/cannabis-280e-tax-calculator | venture | 2 | 3 | 2 | 3 | 2 | 2 | 2 | no |
| ventures/cors-misconfig-check | venture | 2 | 3 | 3 | 3 | 2 | 2 | 2 | no |

All three are finished: each does what its README says, end to end.

## IDS Model Check (flagship)

The reviewer named for this audit is a BIM information manager who gates ISO 19650 model drops. The engine is strong:

- I re-ran buildingSMART's test corpus at suite commit `870f9c4` and it got 334 of 334 right.
- IFC GlobalId encoding matches buildingSMART's reference method, recomputed separately in Python.
- XSD patterns, material matching and COBie 2.4 columns all checked out.

It misses the bar on one gate, claims. The worst defect was licensing. `LICENSE` has said "All rights reserved" since the venture was relicensed, but the README product row, `VENTURE.yaml` and the public page still called the code MIT. A reader could have relied on that. This PR corrects all five places. It also adds `licence-claims.test.mjs`, which fails on the old text.

Two more defects are open and listed under the README's Limitations:

- A failing *optional* specification passes the CI gate (exit 0, `failures="0"`), even though the engine reports FAIL. Changing that default would change behaviour for existing users, so it needs a decision.
- Two core rules (the layer-Name material match, and an empty string counting as missing) are caught only by the network-fetched corpus run, not by plain `node --test`.

## Cannabis 280E tax calculator

The reviewer named for this audit is a CPA who prepares returns for cannabis dispensaries. The core 280E arithmetic is right:

- Federal tax on gross profit comes out at $231,000 and state tax at $77,000, matching the hand calculation.
- The loss case is right: a $100,000 real loss still owes $84,000.

The worst defect was the "cash goes negative once operating expenses pass X" figure. It was wrong in two of the tool's three modes:

- **State allows normal deductions:** shown $869,000, correct $851,612.90.
- **280E switched off:** shown $869,000, correct $1,100,000 (gross profit).

The only test used a 0% state rate, so this passed CI. Fixed here, with a test that checks all four mode combinations at a 7% state rate. The COGS FAQ also cited §263A as an available cost rule. Under *Harborside* (151 T.C. 176), a reseller subject to 280E cannot use it, and the FAQ now says so.

Still open, in the README's Known gaps:

- The scheduling FAQ says only that rescheduling "has been in motion". The auditor found reports that medical marijuana moved to Schedule III in 2026. I could not reach the primary source from this session, so the page was not changed to make a specific legal claim.
- The "ordinary business" baseline does not deduct state tax on the federal return.
- It uses one flat rate, with no graduated brackets for pass-through owners.

## CORS misconfiguration check

The reviewer named for this audit is an application security engineer. 81 tests passed. The auditor also ran the CLI end to end against a local server, and the exit codes matched the policies.

The worst defect was a false alarm. For `api.example.com` the suffix probe sent `Origin: https://evil-api.example.com`. A correctly dot-anchored `*.example.com` allow-list trusts that name, rightly, because no attacker can register it. The tool reported it as an "attacker-registrable" bypass and failed the CI gate. The probe now sends the registrable domain with "evil" glued on (`https://evilexample.com`). That passes a naive `endsWith("example.com")` check but sits outside the owner's domain. A test asserts both properties. The registrable domain comes from a short heuristic, not the Public Suffix List, and the README says so.

The page's structured data also said the tool sends 5 requests when it sends 6. That is fixed here.

Still open:

- A reflected origin without credentials is rated "danger". PortSwigger rates that case much lower.
- There are no probes for a trusted `http://` scheme, an unescaped-dot regex, or a preflight request.
- The credentials header is read case-insensitively, but the Fetch Standard accepts only the exact value `true`.

## What changed since the last round

The flagship's claims score dropped from 3 to 2. The cause is the relicense: the licence changed, the copy describing it did not. The engine scores are unchanged. Both sampled ventures are new to the audit. Neither clears the bar, which keeps the sampled share at 7% to 12%.
