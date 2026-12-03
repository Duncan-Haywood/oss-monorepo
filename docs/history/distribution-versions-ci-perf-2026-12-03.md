# Distribution versions CI: sparse checkout (2026-12-03)

Perf track run. Claim `distribution-versions-ci-perf`.

## Reading

`python3 platform/ci/ci_profile.py --runs 600 --top 25` (600 runs,
2026-12-03 18:18 to 22:06 UTC) flagged one agent-changeable workflow under
"Spends half or more of a minute-plus job before its first real step":

| workflow | jobs | job-min | median job | checkout share |
|---|---:|---:|---:|---:|
| Distribution versions | 6 | 6.2 | 68 s | 74 % (median 52 s) |

The job ran a plain depth-1 checkout of the whole tree (91,561 files,
2.35 GB of blobs; 3.7 GB on disk once cloned) to run three Node steps:
`versions.mjs --check` and two `node --test` batches over
`platform/distribution/`.

The bigger rows (ventures tests, Portfolio validate, Pages build, Page
integrity, Doc references) already use depth-1 or sparse blob-less checkouts
from earlier passes; their comments say why.

## What the job reads

`strace -f` over all three steps (openat, stat family, access, readlink,
getdents64) in the full tree: 11,917 repository paths that exist, which come to:

- `docs/posts/` (the hub's drafts quote every post), listed with readdir;
- every venture's **top-level** `index.html`, `README.md`, `LICENSE`,
  `VENTURE.yaml` and the page modules they import (`cli.mjs`, `engine.mjs`,
  ...), but **no file in a venture subdirectory** except the allow-listed
  tools;
- `research/*/README.md` (1,081 of them), through the Pages modules the hub imports;
- `platform/` and `portfolio/` files;
- nothing in `prompts/`, the rest of `docs/`, and no media
  (mp3/png/pdf/gz/zip/stl/...);
- directories listed: `ventures/`, `research/`, `docs/posts/` and
  `ventures/devsec-toolkit/` only. Nothing lists a venture's own directory, so
  dropping unread files inside one changes no listing.

`pypi-packages.mjs` `discover()` asks whether `ventures/<slug>/src` exists
for every venture with a `pyproject.toml`. A first sparse set without
`ventures/*/src/` passed every test but made `discover()` report 8 ventures
as "no src/ tree": no allow-listed tool uses that channel today, so nothing
failed. The set keeps `ventures/*/src/` (20 MB, 1,179 files) so its answer is
identical.

## Change

`.github/workflows/distribution-versions-ci.yml`: `filter: blob:none` with
a non-cone sparse set. It keeps root and top-level files, `docs/posts/`,
top-level files of `research/*/` and of every venture, and `ventures/*/src/`.
It drops venture subdirectories, venture `*.test.mjs`, `sitemap.xml` and
`robots.txt`, `prompts/`, the rest of `docs/` and media by extension. The
allow-listed tools (the workflow's own path list), `platform/distribution/`
and `portfolio/distribution/` come back whole, so their hashes see every file
they ship. Result: 30,697 files, 381 MB on disk (full: 91,561 files).

## Verification (same answers)

- Sparse worktree of HEAD and a fresh `git clone --depth 1 --filter=blob:none`
  from GitHub with the same set: all three steps exit 0;
  `versions.json is current (31 tools)`; 70/70 and 64/64 tests pass, 0
  skipped, the same counts as the full tree.
- `node platform/distribution/versions.mjs` output: md5 identical in both trees
  (`bca59dc0...`).
- `discover()` output (ok and skipped lists): identical in both trees.
- strace of the sparse run: every path the full run touched exists in the
  sparse tree.
- `python3 platform/ci/validate_workflows.py`: all 153 workflows valid;
  `versions.test.mjs` (which checks the trigger paths cover every tool) passes.

## Numbers

Checkout through this container's proxy, wall time, same window:

| checkout | runs (s) | on disk |
|---|---|---:|
| full `--depth 1` (before) | 47.9, 62.6 | 3.7 GB |
| sparse blob-less (after) | 24.5, 28.5, 30.3, 28.8 | 570 MB |

About half the checkout time here.

**On the runner** (this PR's own run, job 144647321847): checkout 24 s, whole
job 38 s, against the 52 s checkout and 68 s job medians before. One run, so
watch the next `ci_profile.py` reading for the median.

The steps themselves: 6.6 s wall in the sparse tree against ~23 s under
strace in the full one (not comparable; strace inflates). They were not the target.

## Not changed (for the next run), ranked

1. **Further file count.** `sparse_checkout_verify.py` notes ~0.7 ms a file
   with blob-less checkout. 26k of the 30.7k files are venture top-level
   files, of which ~3.1k are read. Keeping only `index.html`, `README.md`,
   `LICENSE`, `VENTURE.yaml` and `*.mjs` would cut more, but which `.mjs`
   files the hub imports follows each page's imports, so a narrower list
   would break as pages change. Not worth it for a 6-jobs-per-4-hours workflow.
2. **`docs/posts/` (7,528 files)**: read in full by `content.test.mjs` on purpose.
3. **ventures tests** (62 job-min, checkout 34 %) is the pool's largest
   agent-changeable consumer. Its checkout is already depth 1 plus a one-commit
   fetch. Its heaviest step is `node --test` itself (34 min), which is
   per-venture suite work (`run_venture_tests.py --times`).
4. **Portfolio validate** (60.6 job-min, checkout 24 %): a sparse set was tried
   and was too close to the full tree to help
   (`ci-perf-2026-11-25-validate-sparse.md`).
