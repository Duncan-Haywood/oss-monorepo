# Sibling links: check out only the venture files the gate opens (2026-12-01)

Perf track run. There are no agent-workable `perf:` backlog items
(`promptctl.py backlog --title perf:`), and the security queue was fully
claimed, so this pass took the runner-pool reading.

## Reading

`python3 platform/ci/ci_profile.py --runs 600 --top 25`, 2026-12-01 09:32 to
10:08 UTC: 238 jobs, 257.7 job-minutes, checkout 91.3 (35%).

| workflow | jobs | median job | checkout share | owner |
|---|---:|---:|---:|---|
| CI policy | 16 | 82 s | 87% | `priv-*`, owner-only |
| Conflict markers | 16 | 68 s | 81% | `priv-*`, owner-only |
| Sibling links | 6 | 45 s | 78% | open |
| Link contrast | 7 | 17 s | 58% | open (already `/ventures/*/*.html` only) |

The first two are the biggest checkout cost in the pool but sit under
`/.github/workflows/priv-*` in CODEOWNERS. Sibling links is the largest open one.

## What the gate reads

The 2026-11-25 pass (`ci-perf-2026-11-25-page-sweeps-sparse.md`) cut this
checkout to everything except `research/`, `docs/`, `prompts/` and binary
media: still 45,629 files, 506 MB of them under `ventures/`. But
`siblings.mjs` reads one entry page per venture, not the whole venture.

Traced both CI steps (`node --test platform/pages/siblings.test.mjs` and
`node platform/pages/siblings.mjs --check`) with
`strace -f -e trace=openat,stat,statx,newfstatat,access,readlink,getdents64`.
Under `ventures/`, the only files opened or probed (found or ENOENT) are:

- the entry page at `ENTRY_CANDIDATES` (`index.html`, `site/index.html`) or
  `ENTRY_OVERRIDES` (`tools/index.html`, `store/index.html`);
- what `surfaceKind()` probes for `categoryFor()`: `Dockerfile`,
  `render.yaml`, `fly.toml`, `docker-compose.yml`, `compose.yaml`,
  `cli.mjs`, `cli.py`, `cli.js`;
- four modules that `platform/pages/stories.mjs` imports statically, in
  `hearth-and-horizon/` and `saints-by-candlelight/`. A missing one fails
  loudly at import.

Outside `ventures/`: `platform/` (pages, counter, devlog, theme, analytics,
proposal) and `portfolio/requests/`. Those stay whole (16 MB and 36 MB of blobs).
Narrowing them saves little and would let a
future `existsSync` read go quietly false.

## Change

`.github/workflows/sibling-links-ci.yml`: added `!/ventures/` plus the
listed venture paths to the non-cone sparse pattern. A new test in
`platform/pages/siblings.test.mjs` pins the list to the code. It reads
`ENTRY_CANDIDATES`, `ENTRY_OVERRIDES` and the `has('...')` calls in
`surfaceKind()`, and fails with "add to sibling-links-ci.yml's
sparse-checkout: <name>" when one is missing. Without that test, a probed
path left off the list would drop that tool from the CI count without any
error. A mutation check (deleting the `fly.toml` line) turns the test red.

## Verification

- Same answers: a sparse worktree of HEAD with the workflow's own pattern
  (5,227 files). `surveyTools()` was dumped in full: all 1,440 tools with
  title, category, subcategory and the inbound and outbound link sets, 588 KB
  of JSON. The dump is byte-identical (`cmp`) to the full tree's.
  `siblings.mjs --check` passes in both trees ("0 orphan(s), within the
  committed budget of 0"), and `--json` and the text report are identical. The
  unit tests pass 21/21 sparse (20 old tests and the new one).
- Faster: a fresh `git clone --filter=blob:none --no-checkout --depth=1` from
  GitHub (what `actions/checkout` does), then `git checkout` with each pattern,
  timed twice:

  | pattern | files | run 1 | run 2 | on disk |
  |---|---:|---:|---:|---:|
  | before (2026-11-25) | 45,629 | 35.5 s | 34.3 s | 650 MB |
  | after | 5,227 | 6.2 s | 6.2 s | 110 MB |

  The "before" time matches the pool reading's checkout share (78% of a 45 s
  median job, about 35 s). Expected job: about 45 s down to about 16 s per run.
  The CI number on main is for the next reading to confirm.
- The unit tests take about 5 s in either tree, so checkout was the only cost.

## Not changed, ranked for the next run

1. **CI policy and Conflict markers** (`priv-*`): 82 s and 68 s median jobs,
   87% and 81% checkout, 16 jobs each per 600 runs. Both are the largest
   checkout cost in the pool. They are owner-only, so the work is a proposal
   to the owner, not an edit.
2. **Page integrity**: 61% checkout, but it really does read every page under
   `ventures/`. A `/ventures/**/*.html` + its JS/CSS pattern might work.
   Trace it first, as here.
3. **ai-bookkeeper's suite** is flat (352 files, 116 s summed, 30 s wall on
   4 cores; slowest `cli-flags-once.test.mjs` 3.6 s for ~25 CLI spawns). Moving
   to in-process calls saves about 3 s and stops testing the real argv path.
   Not worth it.
