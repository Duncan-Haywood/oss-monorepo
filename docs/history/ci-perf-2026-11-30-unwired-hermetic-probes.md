# CI perf 2026-11-30: two unwired suites stop reaching the network (49 s -> 18 s)

Perf track, `perf/0`. Target picked from a fresh runner-pool reading.

## Reading

Pool (`python3 platform/ci/ci_profile.py --runs 600 --top 25`, 2026-11-30
12:17Z to 12:57Z): 589 jobs, 872.3 job-minutes. CodeQL, Security gate, CI
policy and Conflict markers are `priv-*` (owner-gated); Portfolio Pages' site
suite had its own pass this morning
(`pages-test-perf-2026-11-30-off-thread-cards-and-gzip.md`). Next was
`ventures tests`, 86.6 min, median job 210 s.

The step logs of five of its runs (`gh api .../actions/jobs/<id>/logs`) show
where its "node --test in each touched venture" step goes. On a run that
touched jobshop-quote and machine-shop-guides, the two suites took 3.5 s and
the step took 97 s. The rest is the unwired tree checks and suites
(`unwired_checks.run_everything`, 259 of 339 items run on that diff). Across
the five runs the step took 97 to 257 s and the unwired part was 90 s or more
each time.

Per item, locally (Python 3.12 like the runner, pytest and PyYAML installed
as the workflow does, 4 cores, six at a time, every item timed by wrapping
`run_mixed`'s runners): 108 s wall, 641 s serial. Top items:
`test_roadmap_claim.py` 48.3 s, `test_check_hidden_unicode.py` 34.7 s (cold
cache; about 5 s warm, and in `CODEOWNERS`), `test_security_next.py` 20.7 s.

## What the two suites were waiting on

Both spent most of their time on the network, which a unit test should not
reach.

- **`test_roadmap_claim.py`** (66 tests, 31 s under pytest). `cProfile` of
  one test: 0.41 of its 0.75 s in `egress_line` -> `probe_hosts`, which curls
  three canary hosts (en.wikipedia.org, law.cornell.edu, www.example.com) on
  every listing. `probe_hosts`'s docstring says `ROADMAP_CLAIM_PROBE=off` is
  "for tests", but `ClaimRaceTest` never set it. So every PR's CI sent a few
  hundred requests to those sites, and the suite's time (up to 6 s a probe
  where a host hangs) and the listing's text depended on the network.
- **`test_security_next.py`** (27 tests, 18.5 s). Four tests took 3.5 to
  3.8 s each, all of it in `select.poll`. Since 2026-11-29 `main()` calls
  `fetch_queue_and_main()`, which refreshes `origin/main` through
  `fetch_ref.fetch_ref`. That runs its own `git`, not the test's fake one,
  so `BatchTest._main` and `LostClaimMessageTest._main` fetched the real
  origin, which also moved `origin/main` in whatever clone ran the suite (an
  agent session's included). `test_main_does_not_claim_a_fixed_alert`
  already stubbed `fetch_queue_and_main`, and
  `test_refresh_keeps_main_history` tests that function on its own.

A proxy-less rerun of the whole unwired set (every proxy variable pointed at
`127.0.0.1:9`) turned up one more network item:
`check_irs_underpayment_rates.py`, red offline. That one fetches irs.gov on
purpose, and `main_health.proxy_skip` already handles the cloud proxy's
refusal of it, so it is left alone (see "Not changed").

## Change

Tests only. No product or gate code changed, and none of the files are in
`.github/CODEOWNERS`.

- `platform/ci/test_roadmap_claim.py`: `ClaimRaceTest.setUp` sets
  `ROADMAP_CLAIM_PROBE=off` for each test and `tearDown` restores it. The two
  tests that check probe results (`test_listing_probes_named_hosts`,
  `test_egress_line_only_when_every_canary_is_blocked`) replace
  `probe_hosts` itself, which the setting does not reach. Their assertions
  still pass unchanged.
- `platform/ci/test_security_next.py`: both `_main` helpers stub
  `fetch_queue_and_main`, as the third `main()` test already did.

## Verification

Interleaved on the same container, Python 3.12, before = `git show HEAD:`
copies of the two files, after = this change:

| run | `unittest test_roadmap_claim test_security_next` | tests |
|---|---:|---|
| before 1 / 2 / 3 | 48.7 / 49.2 / 49.5 s | 93, OK |
| after 1 / 2 / 3 | 17.2 / 17.9 / 18.1 s | 93, OK |

The two suites took 49.1 s before and 17.8 s after on the mean (-64%),
with the same 93 tests passing.

The whole unwired pass (all 339 items, six at a time, every item green in
all four runs):

| run | wall | serial sum |
|---|---:|---:|
| before 1 / 2 | 92.8 / 94.8 s | 550.0 / 560.7 s |
| after 1 / 2 | 87.8 / 90.3 s | 518.1 / 533.5 s |

Wall: 93.8 s before, 89.1 s after (-5%). Most of the saved time was spent
waiting on the network rather than on CPU, and the pool is CPU-bound (4
cores, six threads), so wall time moves less than the suites do. On a GitHub runner,
which has no proxy, each probe is faster, but the fetch in
`test_security_next` deepens a fresh depth-limited checkout, so the saving
there may be larger. Read the runner number from `ci_profile.py` after a
few runs.

The two edited test files no longer match their hashes in
`unwired_reads.json`, so they run on every diff until the next
`unwired_reads.py trace` (fail-open, as designed). Both now take seconds.

## Not changed, ranked for the next run

1. **`check_irs_underpayment_rates.py` fetches irs.gov on every PR** that
   starts ventures-tests (an unwired check). This is deliberate, and the cloud
   proxy case is a named skip (`main_health.proxy_skip`). But on a runner,
   irs.gov being down or blocking GitHub's IP ranges would turn every PR red
   with exit 2 ("nothing concluded"). A scheduled run, or treating exit 2 as
   a skip everywhere, would fit a drift check on outside data better. That is
   a reliability call for the check's owner run, not a perf change.
2. **`ClaimRaceTest` still reads the live `portfolio` tasks.yaml** through
   `print_unblockers` on `--bets` listings (0.12 s a call, five calls in the
   slowest test). It is a smaller leak of the real tree into the suite. Point
   it at a fixture once a test needs the unblock list pinned.
3. **`test_roadmap_claim.py` is still the biggest suite item (18 s)**. Its
   time now goes to real git work against a local bare remote (135 `git`
   calls in the slowest test). That is the point of the race tests.
4. From the 2026-11-26 list, still open: the repeated HTML parses in
   `check_insecure_refs.py` (8.9 s here) and `check_tag_balance.py` (6.9 s).
