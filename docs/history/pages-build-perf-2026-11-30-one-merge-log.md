# Pages build: one merge log instead of two, ~0.9 s off every build (2026-11-30)

Perf track, version 0. No agent-workable `perf:` backlog item. The pool
reading (`ci_profile.py --runs 600 --top 25`, 547 jobs, 14:08 to 14:40 UTC)
put Security gate (136 job-min), CodeQL (118) and Portfolio Pages (72, its
heaviest step "Test the site builder", 25.8 min) on top; the checkout-heavy
three (Security gate, CI policy, Conflict markers) are `priv-*` and owner
rows. So this run took item 2 of the "Not changed" list in
`pages-test-perf-2026-11-30-off-thread-cards-and-gzip.md`: the engineering
page ran its own `git log --first-parent -m --name-only -n600` when the
updates page runs the same log for 2,500 merges a few steps later.

## Reading

4-core cloud container, shallow clone (1,968 first-parent commits reachable):

| `git log ... --name-only` | run 1 | run 2 | run 3 |
|---|---:|---:|---:|
| `-n600` (engineering page) | 0.89 s | 0.97 s | 0.92 s |
| `-n2500` (updates page) | 2.71 s | 3.06 s | 2.72 s |

`buildEngineeringPage` alone, five alternating runs: **1,327 to 1,465 ms**
with its own log, **423 to 513 ms** with the merges handed in. About 0.9 s
saved per site build: one in the deploy build on every merge, one in every
PR's Pages build, and three in each run of the site builder's tests
(the shared build, the determinism child build and the fixture build).

## Change

- `engineering.mjs`: `loadAll` and `buildEngineeringPage` take an optional
  `merges` (a newest-first `loadMerges` list). Given, it is cut to
  `MERGE_LIMIT` (600); `null` (no history) passes through; omitted, the page
  reads its own log as before. Same pattern `queue.mjs` already uses.
- `build.mjs`: the engineering page now builds right after `buildUpdates` and
  is handed `updatesData.merges`. It writes only `engineering/index.html`,
  is `noindex` and in no sitemap, so nothing between its old and new place
  read it.

## Same answers

`git log -n600` is a prefix of `git log -n2500` on the same HEAD, and
`loadMerges` parses each commit on its own (the 5,000-file boundary rule is
per commit), so the first 600 parsed merges are the same objects. A new test
in `engineering.test.mjs` pins it on the real repository: the page built
from a handed-in longer list is byte-identical to the one built from its own
log, the models are `deepEqual`, and `null` yields "no history". The full
`build.mjs` run after the change finished green (verification in the PR's
run record).

## Not changed, ranked for the next run

1. **`git rev-parse --is-shallow-repository` runs three times per build**
   (engineering, updates, queue). Each is a few milliseconds; not worth an
   interface.
2. **The 2,500-merge log itself (2.7 to 3.1 s).** `--name-only` on a merge
   with `-m` diffs it against the first parent; most of the time is tree
   diffs. The changelog needs the paths for its area tags, so it cannot drop
   them; a cache keyed by commit id (paths per merge never change) would cut
   it to the new merges only, but needs a cache the Pages workflow (a
   `priv-*` file) restores.
3. The items in `pages-test-perf-2026-11-30-off-thread-cards-and-gzip.md`
   other than this one stand as written.
