# einvoice-preflight browser suite: split the 50 s rules file, use every core (2026-12-05)

Perf track, version 0. einvoice-preflight is bet 3 in `portfolio/monetization/bets.md`,
and its `browser-test` job (`node --test` over ~330 files) runs on most of the
product's PRs.

## Reading (before)

`python3 platform/ci/ci_profile.py --runs 600 --steps 25`, window 05:15 to 07:01 UTC:
`einvoice-preflight CI / browser-test`, step "Run node --test", **6 runs, 10.9
job-minutes, median 114 s**. It was the second-largest step an agent may change,
after `ventures tests` (47.3 min over many ventures). The 2026-11-25 sparse-checkout
pass measured that job at 51 s. The suite has grown since, to 2,919 tests.

## Where the time goes

Locally, on a 4-core container with slimdom 4.3.5 and fontoxpath 3.34.0 installed as
CI installs them:

- `suite_file_times.py einvoice-preflight` (one file at a time): 333 s summed over
  332 files. **`rules/rules.test.mjs` 48 s**, then
  `facture-electronique-expert-comptable.test.mjs` 16.5 s, `br-fr.test.mjs` 9.6 s.
- A `node --cpu-prof` of one heavy file: 76% in `fontoxpath.js` (evaluating the
  official rules), 9% in `prsc` (its XPath parser), 8% GC. Our own
  `plain-schematron.mjs` is under 1%.
- Instrumenting `runPlain` (removed again) over a full run: 1,512 calls, 259 s of the
  suite's CPU. 66 first calls per process average 1.0 s (rule-set warm-up), later
  ones 133 ms. Duplicates of the same (xml, opts): 14.7 s within a process, 39 s
  across processes (for example, `skonto.test.mjs` and `skonto-e-rechnung.test.mjs`
  both run the whole Skonto bench, 6.2 s).
- **The timeline** (an `--import` hook logging each file's start and end): at
  `--test-concurrency=4`, every file was done at 79.6 s except
  `rules/rules.test.mjs`, which **started at 62.5 s and ended at 114.5 s**. Node's
  default concurrency is `availableParallelism() - 1` = 3, and the runner starts files
  in path order, so the suite's longest file started late and ran alone for its last
  35 s.

Tried and not kept: one namespace-resolver object per rule set, in case fontoxpath's
compile cache keys on its identity. First run 900 to 751 ms, steady state unchanged
(115 to 118 ms). The cache does not key on it.

## Change

1. `rules/rules.test.mjs` keeps its page tests and the BR-DE, BR-FR and BR-TMP/BR-DEX
   claim tests. Its last six claim tests move, byte for byte, into four files of
   8 to 13 s each:
   `rules-claims-peppol.test.mjs` (Peppol batch 2),
   `rules-claims-en16931.test.mjs` (core-field, allowance/charge, code-list),
   `rules-claims-vat.test.mjs` (VAT category) and
   `rules-claims-peppol-nl.test.mjs` (NL-R). The fixtures they share (the engine,
   `byId`, the failing XRechnung example, `fired`, `part`) move to
   `rules/claims-kit.mjs`, which the runner's file patterns do not pick up.
2. `.github/workflows/einvoice-preflight-ci.yml`: `node --test --test-concurrency="$(nproc)"`.
   The files are CPU-bound, and the parent runner process only collects reports.

## Verification

- Same tests: a script extracting every top-level `test(...)` block from the old file
  and from the five new ones finds 21 and 21, **identical as sets**. The
  rules files alone: 21 pass, 0 fail.
- Whole suite, every run: **2,919 tests, 2,902 pass, 0 fail, 17 skipped**, before and
  after (the 17 skips are the `build-schematron.mjs` ones that need Saxon).

## Before and after

`node --test` in `ventures/einvoice-preflight`, wall time, on the same 4-core container.
Runs were interleaved, so load on the container affected both sides alike:

| | concurrency 3 (default) | concurrency 4 |
|---|---:|---:|
| before (one rules file) | 120, 129 s | 115, 115 s |
| after (split) | 115, 108, 119 s | **102, 100 s** |

So **about 124 s to about 101 s (−19%)** with both changes. Either change alone
gains little. Without the split, concurrency 4 still waits for the late
50 s file. Without the extra worker, the split suite is CPU-bound on three
workers. This PR's own `browser-test` job gives the CI number, which goes in
the PR body.

## Not changed, ranked for the next run

1. **The engine itself**: 76% of the CPU. PR #21598 and PR #21614 (rooted rule contexts
   selected once) are open on it. Re-measure after they land.
2. **Cross-file duplicate bench runs**, 39 s CPU (~15% of runPlain time): page
   tests rerun the bench a feature test already ran (`skonto` pair 6.2 s,
   `facture-electronique-expert-comptable` rerunning five French benches ~14 s).
   Merging the paired assertions into one file would remove these without a cache.
3. **Within-file duplicates**, 14.7 s CPU: a memo in `runPlain` keyed on (xml, opts).
   It is production code, so a memo needs a size bound and copied results. Not worth it
   for 6%.
4. **Per-process warm-up**, ~1 s per file that loads a rule set (66 files). The
   XPath parse (`prsc`) is about a third of a first run. fontoxpath accepts
   XQueryX in place of a string, but whether that is cheaper to load is unmeasured.
5. The same `cores - 1` default applies to every `node --test` in `run_venture_tests.py`
   (the `ventures tests` job). There several suites can run at once, so the right
   setting depends on how many ventures a PR touches. Measure before changing it.
