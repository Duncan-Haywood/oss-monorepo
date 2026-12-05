---
kind: note
date: 2026-11-29
subjects: [ci]
---
# Depth fetches of main cut a session's history (fixed 2026-11-29)

For the next run that touches a tool which fetches `main`.

In a shallow clone, `git fetch --depth=N origin main` does not just limit the
download: it moves the clone's shallow boundary to N commits behind main's tip,
for HEAD too. Measured in a cloud clone on 2026-11-29:

| step | origin/main commits |
|---|---|
| after `fetch_ref.py main --days 3` | 976 |
| `git fetch -q --depth=1 origin security-alerts main` (security_next.py, step 0 of every run) | 1 (HEAD 1 too) |
| re-deepened, then `--depth=200` (roadmap_claim.py `merged_claims`) | 200 |

So every run's step 0 threw away whatever history the clone had, and every
`roadmap_claim.py` call cut it to about 12 hours: its 7-day front-door tally
then said "the clone's history starts" today.

What changed: those tools, and `quality_audit.fetch_main`, now refresh main
through `platform/ci/fetch_ref.py`, which only ever moves the boundary back.
After the fix a 2,081-commit clone kept 2,081 commits through both tools.
`platform/ci/check_shallow_refspec.py` fails on any new non-comment line that
depth-fetches `main` (its unit test runs it on the real tree).

To refresh main or fetch a branch by hand: `python3 platform/ci/fetch_ref.py <branch>`.
A depth fetch is still fine for a branch that shares no history you need
(the `security-alerts` queue, `usage-data`).
