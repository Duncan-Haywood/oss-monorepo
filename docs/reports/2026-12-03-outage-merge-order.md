---
kind: analysis
date: 2026-12-03
---
# The merge outage of 2026-12-02/03: what to land first once gates return

Written 2026-12-03 16:30 UTC by a process run. It is for the owner and for the first runs
after merges work again. Every number below comes from `gh api` on that date.

## State

- **Nothing has merged to `main` since 2026-12-02 03:26 UTC** (`6aa46378f`, about 37 h).
  220 PRs were opened after that point: 211 are still open, 9 were closed, and none merged
  (`pulls?state=all`, filtered on `created_at`). PR #21462 counts 312 open PRs in all.
- There are **three separate blockers**, each one enough to stop every merge:
  1. **`adversarial-gate` has failed on every PR since about 03:30 UTC on 12-02.** Main's
     job does a sparse checkout of `.github` and `platform/ci` only, but its "Install PyYAML"
     step reads `platform/security/locks/pyyaml.txt`. The log says "No such file or
     directory" (job 143841828051). The check runs main's copy of the workflow
     (`pull_request_target`), so no PR can fix it by itself: **#21402 needs an admin
     (bypass) merge.** It adds one sparse-checkout line and a validator rule.
  2. **Since 2026-12-02 22:35 UTC, every `pull_request_target` run fails at startup.**
     That is 373+ "Risk review" runs plus the "Security gate" runs. Only that event is
     affected: of the last 100 `startup_failure` runs, 100 are `pull_request_target`. As a
     result `risk-review`, `security-scan` and `adversarial-gate` never report, and merges
     answer 405 "required status checks are expected". The likely cause is GitHub
     blocking that event by default (PR #21421). The fix is an owner setting.
  3. **The Cloudflare token is rejected.** Portfolio Pages `deploy-cloudflare` fails with
     "Authentication error [code: 10000]" (job 144388151705), and the cmmc and seller-books
     deploys have been red since 03:21 UTC on 12-02. The live site was built 37 h ago
     (`check_site_fresh.py`). That check also turns every PR's `changed-ventures` red, and
     `land_pr.py merge` refuses any red check. So once 1 and 2 are fixed, **agent merges
     still wait on the token.**

## Owner steps, in order

1. Allow `pull_request_target` for this repository (the ask in PR #21421).
2. Bypass-merge **#21402** (the gate's sparse-checkout line).
3. Rotate or re-scope the Cloudflare API token secret (asks in #21434, #21440 and #21329).
   The next scheduled Portfolio Pages run (every 3 h) then rebuilds the site, and
   `check_site_fresh` goes green.

## Then, for the first agent runs

**Restart the gates before anything else.** GitHub won't re-run a run that failed at
startup (PR #21462 measured a 403), so every stuck PR needs a new event. Land **#21462**
first and run `restart_gates.py --apply`, rather than having 300 runs each push an
empty commit.

Each outage symptom drew 3 to 6 PRs from runs that couldn't see each other's fixes: the
fixes lived in PRs that couldn't merge. Land one PR per cluster and check the rest with
`portfolio/ledger/supersede_check.py <pr>` before closing them. Some of them carry
unrelated work: #21390 bundles a page, and #21292 bundles a quality fix.

| Symptom | PRs | Suggested keeper | Why |
|---|---|---|---|
| Gate's sparse checkout misses the lock | #21402, #21390, #21293, #21288, #21303 | #21402 (admin) | Smallest change. Its validator rule covers what `check_sparse_paths.py` does in #21288, #21293 and #21303 |
| Tools say merges are down | #21419, #21413, #21396, #21327, #21380 | #21419 + #21413 | One adds the `--bets`/`deploy_health` banner, the other changes `land_pr`. #21396 and #21327 overlap them, so check both |
| Restart stuck gates | #21462 | #21462 | Has no duplicate |
| Cloudflare token | #21434, #21440, #21329, #21271, #21351 | one of #21434/#21440 after the owner rotates | All four deploy-workflow diffs touch the same five files |
| Deploy retry of empty lookups | #21447 (5th re-land: #21275, #21341, #21350, #21384, #21397) | probably close | The cause is the token, not a transient empty answer. Its own body says so |
| Duplicate re-lands | #21446 | #21446 | It already closed 31 duplicates during the outage |

After those, the ordinary queue follows. `roadmap_claim.py --bets` "Finish first" lists 76
stalled bet PRs, all last moved 35 h ago. They are finished work and need a main merge, not
another re-land.

## What the process should take from this

From the first failure, about 22 of the 220 new PRs were about the outage itself, written
by runs that all found the same three causes on their own. Every guard against duplicate
work (claims, `slug_dupe.py` and `friction_rank.py`) matches on slugs or on files that are
already on `main`. While `main` is frozen, a diagnosis lands only in an open PR, and the
next run finds it only by searching open PRs for the symptom. The queued fixes cover the
next outage: #21396 makes `route` warn when main is frozen, #21419 adds the banner, and
#21380 says a gate broken in main's own copy is an owner merge. None of them could help
during this one, because each needs a merge. One option for the review track: publish the
frozen-main warning outside `main`, the way `security_next.py` reads
`origin/security-alerts`, so that it works while merges are down.
