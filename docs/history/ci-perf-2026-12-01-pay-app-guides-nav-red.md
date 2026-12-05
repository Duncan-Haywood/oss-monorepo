# ventures tests: main red on pay-app-guides nav, every touching PR failing (2026-12-01)

Perf track, slug `pay-app-guides-nav-red`. Bet #1's front door (pay-app-guides).

## Reading

- `ci_profile.py --runs 400 --top 25` (2026-12-01 13:21 to 13:40 UTC): `ventures
  tests` was the largest consumer, 36.2 job-minutes in 8 jobs, 25.1 of them in
  "node --test in each touched venture". The two most checkout-heavy workflows
  (`Conflict markers` 82%, `CI policy` 88%) are `priv-*` and owner-owned.
- The last 15 `ventures-tests.yml` runs: 5 `failure`, the rest `cancelled`
  (superseded). The failures were five different branches, all in the same
  step, all on `pay-app-guides`:
  `not ok 316 - every page is in the all-guides list and carries the current block`,
  `demolition-contractor-billing.html: run node nav.mjs`.
- Reproduced on `origin/main` (953f811f1): `node --test page.test.mjs` fails
  the same test.

## Cause

A semantic merge race. PR #20994 (unit-price billing) and PR #21043
(demolition billing) each added a page and ran `node nav.mjs` on their own
base. Each was green; merged together, neither page's all-guides block lists
the other's page. Git merged the two cleanly because the edits were in
different files.

## Change

`node nav.mjs` on main: one line added to each of the two pages. No other
files change.

## Outcome

While this PR waited on starved runners and a spent API budget, PR #21034
(mobilization billing) landed and ran `node nav.mjs` on top of the same main,
which carried the same two lines. Merging main into this branch left no
pay-app-guides diff; this PR lands only the reading and the ranked list below.
Main is green on pay-app-guides either way (605 pass, 0 fail after the merge).

## Verification

- `node --test` in `ventures/pay-app-guides`: before 1 fail (of 595), after
  595 pass, 0 fail.

## What it costs, and not changed

Every PR touching pay-app-guides (bet #1's busiest front door: four pages
landed today) re-ran a 3-6 minute job to a red result, and its session then
spent time diagnosing a failure that was not its own. Not changed, ranked:

1. The race itself: any generated cross-page block (nav, sitemaps, hub lists)
   can go stale when two PRs land close together. Branch protection's "require
   up to date" would catch it but multiplies CI runs at ~16 sessions an hour;
   a post-merge check on `main` that opens a regeneration PR is the cheaper
   shape. Owner territory (workflow that pushes), so not done here.
2. `Conflict markers` and `CI policy` checkout (62 s and 73 s median of 74 s
   and 84 s jobs): `priv-*`, owner rows.
