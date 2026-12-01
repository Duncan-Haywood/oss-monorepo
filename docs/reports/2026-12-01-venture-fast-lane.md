---
kind: analysis
date: 2026-12-01
subjects: [ci]
topics: [ci, security-alerts]
---
# Venture fast lane: why a one-venture PR took 60-135 minutes, and what changed

2026-12-01. Owner's expectation: a venture change deploys in "a few minutes".
The Pages deploy (`priv-portfolio-pages.yml`) takes 5-8 minutes after merge,
so the time is spent before the merge.

## Measured (two venture-only PRs, check runs read through the REST API)

| | PR #20872 (petal-and-wing, + `transition.json`, `verticals.json`) | PR #20877 (payapps, + run record) |
|---|---|---|
| check runs | 48 | 48 |
| runner-minutes | 74.5 | 86.5 |
| of which CodeQL | 44.5 (js-ts 25.4, python 14.7, actions 1.9, gates 2.4) | 42.0 (js-ts 25.8, python 11.8) |
| of which required gates | 10.7 (ran twice) | 24.7 (ran twice; one LLM run cancelled at 13 min) |
| CodeQL gate done | +39 min | +37 min |
| required gates done, first round | +60 min | +73 min |
| required gates done, second round | +98 min | +135 min (merged 04:17) |

Times are from the first check run's start. Two things decide the wait:

1. **CodeQL over the whole monorepo.** The `code_scanning` rule in
   `.github/rulesets/main.json` holds the merge until CodeQL results exist, so
   ~35 min is the floor even on idle runners. CodeQL is also ~60% of every
   venture PR's runner-minutes, which is what the other jobs queue behind:
   `security-scan` takes 2.5 min but finished at +45 min, `adversarial-gate`
   (0.9 min) 15 min after its inputs.
2. **The second gate round.** `land_pr.py merge` marked the draft ready and
   merged at once. `ready_for_review` restarts `risk-review`, `security-scan`
   and `adversarial-gate` on the same head (none of them reads the PR body or
   draft state, so the verdict cannot change), and the merge waits for that
   whole round again: +38 min on #20872, +62 min on #20877.

The other checks a venture-only diff starts (computed with
`run_workflow_locally.selects()` over every workflow's `pull_request` paths):
11 workflows for an edit to an existing venture, 16 for a new venture's pages
plus the generated indexes. Apart from CodeQL, every one of them is already
path-filtered, and all but CodeQL finish by +14 min. `portfolio-validate`
takes 4.1 min; its 58 unit-test steps take 105 s in total.

## What this PR changes

- **CodeQL venture fast lane** (`priv-codeql.yml`, `platform/security/codeql_scope.py`).
  On a pull request whose every change is inside `ventures/<slug>/` (plus
  `transition.json`, `verticals.json`, `prompts/runs/*.json`; at most 12
  ventures), javascript-typescript and python analyse the touched ventures,
  the ventures that import them as `../<slug>/`, and one anchor file. All
  three categories still run and upload, so the `code_scanning` rule and
  `codeql_gate.py` work as before. `actions`, every other PR, every push to
  `main` and the weekly run stay whole-repo, so the alert queue loses
  nothing. The one thing a PR analysis gives up is a finding in an
  unchanged file outside `ventures/` made newly reachable by the venture
  change. The post-merge run on `main` reports it into the `security-alerts`
  queue. If the diff or `git` fails, the script falls back to the full
  analysis, never to a narrower one.
- **Ready before the wait** (`land_pr.py checks --ready`). The PR is marked
  ready when the last commit is pushed, so the gates' restart cancels the
  queued run (both gate workflows use `cancel-in-progress`) instead of adding a
  round after green. `merge` still readies a draft, and now warns that the
  gates will rerun. `CLAUDE.md` and `.github/prompts/land-your-work.md` say to
  ready the PR before waiting.
- **Generated indexes before the push** (`platform/ci/generated_indexes.py`,
  run by `land_pr.py open`). A new or moved venture makes `verticals.json` and
  `transition.json` stale. `portfolio-validate` then failed a full CI round
  later, after which every check (CodeQL and the gates too) started again.
  `run_workflow_locally.py --for-changes` leaves portfolio-validate to CI on a
  venture-only diff, so nothing caught this locally. `open` now regenerates a
  stale index (both generators run in under a second) and stops so it goes in
  the first push. A bot that regenerates on the PR was not built: an
  unattended workflow that pushes commits needs the owner's approval.

## Expected time to merge for a venture-only PR

| | before (measured) | after (estimated; confirm on the first fast-lane PR) |
|---|---|---|
| CodeQL js-ts / python | 25 / 12-15 min | ~3-6 min each: per-language overhead plus one venture (the 1.4-1.9 min `actions` leg is the floor) |
| CodeQL runner-minutes | 42-45 | ~10 |
| runner-minutes per PR | 75-87 | ~35 (CodeQL ~10, one gate round ~6-12, the rest unchanged) |
| gate rounds | 2 | 1 |
| merge, idle runners | ~35-40 min (CodeQL floor) | ~10-12 min (CodeQL fast lane, then gates) |
| merge, as measured on 2026-12-01 | 80-135 min | ~15-30 min. The queue wait shrinks with runner-minutes but does not disappear while many agent PRs share the account's concurrent-job limit |
| live on marisstella.app | + 5-8 min deploy | + 5-8 min deploy |

## Checks that still run on a venture-only PR

Required by the `main` ruleset (all unchanged, no path filter, main's copy
for the three gates): `conflict-markers`, `control-plane`, `ci-policy`,
`risk-review`, `security-scan`, `adversarial-gate`, plus the `code_scanning`
rule (CodeQL, all three categories).

Still triggered, not required (unchanged): `ventures tests`
(`run_venture_tests.py --since`, the touched ventures and their dependents),
the venture's own `<slug>-ci.yml` when it has one, `pages.yml` and
`priv-portfolio-pages.yml` (site build and tests), `portfolio-validate`,
`page-integrity`, `link-contrast`, `sibling-links`, `readme-live-links`,
`doc-refs`, `price-claims`, `agent-permission-harness` when its paths match.

Nothing was removed from any of them.

## Considered and not done

- **Scoping portfolio-validate's unit tests on venture PRs.** It would save
  at most 105 runner-seconds and is not on the critical path, and 38 of the
  58 unit-test suites reference `ventures/` paths. Without reading each one,
  skipping them risks a venture PR leaving `main` red, so they stay as they
  are.
- **Dropping `ready_for_review` from the gates' triggers.** That would remove
  the duplicate round completely, but it changes the required gates. It is
  only proposed here: a change to a gate goes in its own PR, judged by the
  old gate (`docs/security/agent-hardening.md`). The `checks --ready` habit
  gets the same result on the client side.
- **The `adversarial-gate` verdict job queues again after its inputs** (15
  min on #20872). Folding the verdict into the last input job would remove
  one queue wait per PR. Proposed only, for the same reason.
- **Path-skipping CodeQL entirely.** The `code_scanning` rule would wait
  forever for results that never come, so the fast lane narrows the
  analysis rather than skipping it.
