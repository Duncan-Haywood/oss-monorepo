# CI perf 2026-12-03: the unwired read map had gone stale (docs-only pool 168 -> 107 items, 58.6 s -> 40.2 s)

Perf track, `perf/0`. Target picked from a fresh runner-pool reading.

## Reading

Pool (`python3 platform/ci/ci_profile.py --runs 600 --top 25`, 2026-12-03
12:27Z to 15:08Z): 582 jobs, 792.2 job-minutes. The largest consumer an
agent may change was `ventures tests`, 68.8 min over 27 jobs; its heaviest
step, "node --test in each touched venture", took 40.3 min.

Eight job logs from that window (runs 47105937839 to 47133745592) all show
the same thing. The venture suites the PR touched finished within 1 to 107 s
of the step's start, usually within 5 s. The step then ran another
**about 150 s** on the unwired pool (`unwired_checks.run_everything`) before
it printed "265/266 unwired tree checks and tests pass ... 78 not run, since
they read none of the N changed path(s)". That held even for a PR with one
changed path.

Only 76 to 79 of 344 items were skipped. `unwired_reads.selector` keeps any
item the map cannot answer for. The map was taken on 2026-11-26 at
0b48f5029, and a week of merges had made 97 of the 344 pool items
unanswerable:

- 49 were added to the pool after the trace;
- 48 had their source edited since the trace (sha256 mismatch). Most of
  those edits were earlier perf passes, which say so ("they run on every
  diff until the next `unwired_reads.py trace`").

Each one fails open and runs on every PR, whatever the PR touches. Nothing
reported this, so the skip quietly wore away.

## Change

1. **Re-traced the map** (`python3 platform/ci/unwired_reads.py trace
   --jobs 4`, 5 min 52 s on a 4-core container, Python 3.13 with pytest and
   PyYAML, node 22): 344 items, 101 read everything. One item was red during
   the trace: `check_site_fresh.py`, which is right to be red (see "Found on
   the way"). Its read set (`platform`, `platform/ci`) is the same as in the
   old map.
2. **Made staleness visible.** `unwired_reads.is_stale()` is the old inline
   test, and the selector exposes it as `needed.stale(name)`.
   `run_everything(stale=[...])` lists the kept items the map cannot answer
   for, and the CI summary line in `run_venture_tests.py` now ends with
   "; K ran because the map is stale for them (added or edited since the
   trace; `python3 platform/ci/unwired_reads.py trace` refreshes it)".
   `unwired_reads.py show` prints the same count. When K climbs, the next
   perf run can see it in any `ventures tests` log without redoing this
   analysis. Re-tracing on a schedule would need an unattended workflow
   that pushes commits, which `CLAUDE.md` rules out without owner approval,
   so a visible counter is the right size.

Selection is unchanged in kind: same selector, same fail-open rules, fresh
data.

## Verification

Items selected, per changed path, old map against new (pool of 344):

| changed path | old map runs (stale) | new map runs (stale) |
|---|---:|---:|
| `docs/reports/x.md` + `prompts/runs/r.yaml` | 168 (97) | 107 (0) |
| `docs/posts/x.md` | 169 (97) | 106 (0) |
| `portfolio/ledger/asks.yaml` | 167 (97) | 106 (0) |
| `ventures/einvoice-pro/.../x.mjs` | 264 (97) | 241 (0) |

Wall clock of `run_everything(changed=[docs/reports/x.md, prompts/runs/r.yaml])`
on the same container, interleaved (before = the committed old map loaded in
place of the new one, same code):

| run | wall | items run |
|---|---:|---:|
| before 1 / 2 | 58.7 / 58.5 s | 168 |
| after 1 / 2 / 3 / 4 / 5 / 6 / 7 | 41.5 / 40.3 / 41.7 / 38.5 / 40.7 / 38.4 / 40.2 s | 107 |

Mean 58.6 s -> 40.2 s (-31%) locally. On the runner the same pool took
about 150 s, so a docs-only PR should save about 45 s of that step, and a
venture PR somewhat less. A code PR (anything under `platform/`, `.github/`
or a root file) still runs everything, as before. `ci_profile.py` after a
day of runs will show the real figure.

Unit tests: `test_unwired_reads.py` (two new tests for `stale`),
`test_unwired_checks.py` and `test_run_venture_tests.py` pass.

**A flake surfaced and is fixed.** `test_unwired_checks.py` was red in 2 of
8 "after" pool runs and green alone (it reads `*`, so it was in both sets;
the two "before" runs and the CI logs read were green by luck). The failing
test, `test_run_everything_runs_every_kind_in_one_pool_with_its_own_runner`,
mocked `run_suite` to time out *the first call overall* and expected
`test_b.py` to be re-run. `portfolio/d/test_d.py` goes through the same
runner, and under load the pool sometimes called it first, so the wrong item
timed out ("1 != 2"). The mock now times out `test_b.py` by name. That test,
run 40 times 8-way parallel: 40 OK. Its map entry reads `*`, so only its
sha256 was updated by hand after the edit (behaviour unchanged: it runs on
every PR either way), and the staleness count starts at 0.

## Found on the way

`check_site_fresh.py` was red during the trace: the live site was built
36.6 h ago. Every production deploy on `main` has failed since 2026-12-02
about 03:13Z at "Deploy the shard Worker", with Cloudflare "Invalid access
token [code: 9109]". The last success was 2026-12-02 02:13Z. Only the owner
can rotate that secret. Open PRs #21434 and #21440 already file it as an
owner ask, so this PR does not add a third.

Separately, no PR has merged since 2026-12-02 03:26Z. GitHub now blocks
`pull_request_target` by default, so the required `risk-review` and
`security-gate` workflows end in `startup_failure` (PR #21421 has the owner
ask). This PR waits on that like every other.

## Not changed, ranked for the next run

1. **The 101 items that read `*`** (most of them list the root or run
   `git`) are now most of the docs-only set. An item that runs `git ls-files`
   only to enumerate `*.py` under `platform/` could take a narrower pathspec
   and get a narrower trace.
2. **Earlier lists still apply**: `test_roadmap_claim.py` setup
   (`ci-perf-2026-12-01-unwired-covered-checks.md`, item 2), the `main([])`
   form for more tree tests (item 3), and `check_irs_underpayment_rates.py`
   fetching irs.gov on every PR.
3. `check_cli_bad_input_exit.py` now traces as reading 64 root-level
   `*-calculator-N.json` names (temp outputs a CLI probes relative to the
   root). They are harmless, since any root path counts as code and runs
   everything, but they bloat the map. A `tempfile` cwd would drop them.
