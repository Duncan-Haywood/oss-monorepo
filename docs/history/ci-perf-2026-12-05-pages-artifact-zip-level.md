# Pages site build: upload one solid archive, not 22k files (2026-12-05)

Perf track, version 0. No agent-workable `perf:` backlog item, and seventeen
open perf PRs already cover the bets' suites, e2e jobs and einvoice rules, so
this run took a fresh reading of the runner pool instead.

**Result: the job's slowest step went from a 15 s median to 6 s (pack 5 s +
upload 1 s), and the artifact from 86 MB to 54 MB.** One wrong turn on the
way, kept below because the next run would make the same guess.

## Reading

`python3 platform/ci/ci_profile.py --runs 600 --top 20` (08:50 to 10:07Z,
595 jobs, 648 job-minutes): `Portfolio Pages site build` (`pages.yml`) ran
26 jobs for 25.9 job-minutes. `--steps 25` put its slowest step at
**"Upload the built site for inspection"** (`actions/upload-artifact@v4` on
`_site`), median 12 s, above the build itself (10 s). This builder deploys
nothing (the workflow's header says why); the artifact exists so a reviewer
can download the site it produces. Nothing in the tree reads it (grep for
`pages-site-python-builder`).

**Before**, from the GitHub API: that step's duration (`completed_at -
started_at`) in the last 25 successful `pages.yml` runs:

    10 11 12 12 14 14 14 14 14 15 15 15 15 15 16 16 19 19 19 19 19 19 19 19 20

Median **15 s**. Artifact: 86.0 MB. The built site is **304 MB in 21,803
files** (6,493 `.mjs`, 5,384 `.html`, 4,174 `.txt`; `build_pages_site.py`
locally, 10.3 s).

## Attempt 1: `compression-level: 1` (no gain)

Locally, Info-ZIP on the same folder: level 6 took 6.54 s → 87.5 MB; level 1
took 3.33 s → 97.7 MB. On CI, level 1 gave a 15 s step and a 93.8 MB
artifact. The step log showed the blob upload running at ~8 MB/s from start
to finish, and the four level-6 runs before it showed 86 MB in 9.5 to 15.6 s.
At the time this read as **network-bound**, so a bigger archive cancelled out
the faster deflate.

## Attempt 2: one solid `.tar.xz` (the fix)

Per-file zip can't share a dictionary across files, and HTML/JS make up most
of the bytes (35 + 23 MB of the 86 MB zip). A solid archive compresses across
files. Locally: `tar | gzip -6` 71 MB (32 KB window, little gain);
`xz -1 -T0` **54 MB in 3.7 s** on 4 cores (single-threaded: 53 MB in 11.3 s).
Only 4 MB of the site is duplicate file content, so most of the gain comes
from similarity between pages, not from copies.

Change: a `Pack the built site into one archive` step
(`tar -cf - _site | xz -T0 -1 > pages-site.tar.xz`), then the upload step
sends that one file with `compression-level: 0`.

**After** (PR #21651's run 47508589011): pack **5 s**, upload **1 s**,
artifact **54.3 MB**. The downloaded artifact lists 21,822 files
(`tar -tJf`), one more than the level-1 run's log because `main` moved.

So the "network-bound" reading was wrong: the same pipe sent 54 MB in about a
second. The slow part was `upload-artifact` zipping 22k small files while it
streamed, and the upload went only as fast as that zipping produced bytes.
**For any `upload-artifact` of thousands of files, pack them first.**

Reviewer note: the artifact zip now holds `pages-site.tar.xz`; extract with
`tar -xJf pages-site.tar.xz`. The step's comment already called it "the
tarball", so the reviewer story is unchanged.

Savings: about 9 s per job, times ~26 jobs an hour in the profiled window,
about 4 job-minutes an hour, plus 37% less artifact storage.

## Not changed, ranked for the next run

1. **Other `upload-artifact` steps.** Checked on 2026-12-05
   (`grep -n -A5 upload-artifact@ .github/workflows/*.yml`, non-`priv-*`):
   distribute-shorts, payapps-ci, retail-pilot-intel-ci (two small `dist/`
   folders) and shed-designer-fuzz (one JSON file). None uploads thousands of
   files on every PR, so none got the change. `priv-*` are owner tier.
2. **Skip the upload on pull requests.** Would save the last 6 s too, but
   the comment keeps it deliberately for reviewers, and GitHub's API has no
   download count to show it is unused.
3. **`ventures tests`: "node --test in each touched venture"**, 19.6 min over
   13 runs, median 97 s: it is the touched venture's own suite, so the lever
   is per-suite (`run_venture_tests.py --times`, stale since 2026-11-28).
4. **Checkout share** (196 of 648 job-minutes): already tried for Portfolio
   validate and ventures tests (`ci-perf-2026-11-27-validate-media-sparse.md`).
5. **xer-schedule-check suite**: no earlier perf pass, but flat (12.5 s over
   ~90 files, none over 1.2 s; `suite_file_times.py xer-schedule-check`).
