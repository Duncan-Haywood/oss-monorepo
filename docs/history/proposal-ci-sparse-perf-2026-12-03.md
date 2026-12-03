# proposal module CI: sparse checkout (2026-12-03)

Perf track run. `proposal-module-ci.yml` runs the canonical customer-proposal
module's tests and checks that every venture's vendored copy matches it.

## Reading

`python3 platform/ci/ci_profile.py --runs 400 --top 15` (400 runs, one hour
on 2026-12-03) listed it as the one workflow that "spends half or more of a
minute-plus job before its first real step": median job 60 s, checkout 49 s.

Twelve recent successful runs, from the jobs API (step start and end times):

| | median | range |
|---|---:|---:|
| job | 54 s | 44-76 s |
| `actions/checkout` | 45 s | 39-67 s |
| `node --test` | 3 s | 2-4 s |

The checkout was a full depth-1 clone of the 2.4 GB working tree
(`git ls-files` sizes), 91,561 files, for a suite that reads a fraction of it.

## What the suite reads

`strace -f -e trace=openat,statx,newfstatat,stat,lstat,access node --test`
from `platform/proposal/`, paths under the repository, grouped:

- `platform/proposal/*` (the module, its tests, `trades.json`, `README.md`);
- `ventures/*/index.html`, and per venture `proposal.mjs`, `proposal.test.mjs`,
  `proposal-terms.mjs`, `proposal-terms.test.mjs`, `share.mjs` (probed in every
  venture, present in some), `calc.mjs` (92) and `usage.mjs` (4).

Nothing deeper than one level under a venture, nothing else under the repo.

## Change

Non-cone sparse checkout with `filter: blob:none`, the shape
`link-contrast-ci.yml` (P048), `doc-refs-ci.yml` and `checklist-coverage.yml`
already use:

```
/platform/proposal/
/ventures/*/index.html
/ventures/*/*.mjs
```

`ventures/*/*.mjs` is wider than the list above on purpose: a venture's
`proposal.mjs` may import any sibling module, and the extra files cost little.
14,076 files, 165 MB (7% of the tree).

## Verification

Copied exactly those 14,076 tracked files into an empty directory and ran
`node --test` in its `platform/proposal/`: 116 tests, 116 pass, 0 skipped, and
the sorted `ok` lines (all nesting levels) are identical to the full tree's
run. Same answers; the tests are unchanged.

A first attempt at verifying with a local `git clone --filter=blob:none` from
the shallow session clone lazy-fetched blobs one process at a time (over 2,000
`git` processes) and hit the container's memory limit; copying the files is
the cheaper equivalent.

## After

This PR's own `proposal module CI` run (47226578886; the PR touches the
workflow, so it triggers), timed the same way from the jobs API:

| | before (median of 12) | after |
|---|---:|---:|
| job | 54 s | 18 s |
| `actions/checkout` | 45 s | 10 s |
| `node --test` | 3 s | 3 s (116 tests, 116 pass, 0 skipped in the log) |

One run, so a single sample; the next `ci_profile.py` reading will show the
spread. About 36 s saved per job.

## Not changed, ranked for the next run

1. **The red-team `targets` listing** (`prompts/redteam.py uninstalled_apps`),
   20 s of the 36 s Prompts suite through
   `test_targets_probe_times_each_suite_once`: three open PRs fix it (PR #21282,
   PR #21365, PR #21471) and a re-land claim exists. Landing one of them is
   worth more than a fourth.
2. **payapps CI's `playwright install --with-deps`**: PR #21407 is open for it.
3. **Page integrity** (checkout 64% of its job) and **Doc references** (53%):
   already sparse; the remaining checkout is mostly the fixed cost of a fetch.
