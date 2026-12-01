# CI perf 2026-12-01: `check_page_anchors.py` stops regex-scanning every page (4.8 s -> 0.75 s)

Perf track, `perf/0`. No agent-workable `perf:` backlog item. The ranked lead
from `jobshop-quote-route-chunks-perf-2026-12-01.md` had been claimed 20
minutes earlier (`jobshop-quote-schemas`), and seller-books' route chunks had
just landed (#20954). So the target came from a fresh reading of the runner
pool.

## Reading

Pool (`python3 platform/ci/ci_profile.py --runs 600 --top 25`, 2026-12-01
08:06Z to 08:39Z): 286 jobs, 323.6 job-minutes, 122.7 of them checkout. Median
queue time was 512 to 771 s per workflow. Excluding `priv-*` (CodeQL, CI
policy, Conflict markers: owner-gated), the largest consumer was
`ventures tests`, at 61.6 min across 16 jobs. Its "node --test in each
touched venture" step took 100 to 227 s.

The step logs of all 15 of its jobs in the window (`gh api
.../actions/jobs/<id>/logs`) split that step in two. "Suites" runs from the
step's start to the last venture suite's `ok` line. "Unwired" runs from there
to the summary line: `run_venture_tests.py` prints the summary unflushed, so
its timestamp is when the unwired set finished.

| job | venture suites | suites wall | unwired wall |
|---|---:|---:|---:|
| 142492425719 | 2 | 13 s | 144 s |
| 142492819237 | 2 | 22 s | 120 s |
| 142492896128 | 2 | 19 s | 119 s |
| 142494580165 | 2 | 24 s | 169 s |
| 142495831020 | 2 | 12 s | 120 s |
| 142496284816 | 1 | 4 s | 94 s |
| 142496715628 | 9 | 54 s | 172 s |
| 142496980104 | 3 | 3 s | 177 s |
| 142497392293 | 5 | 85 s | 122 s |
| 142497576635 | 3 | 2 s | 98 s |
| 142498025585 | 3 | 3 s | 176 s |
| 142499670617 | 1 | 7 s | 172 s |
| 142501751445 | 1 | 8 s | 175 s |
| 142501862974 | 2 | 11 s | 121 s |
| 142502367760 | 2 | 10 s | 93 s |

The venture suites a PR touches take a median of 10 s. The unwired tree
checks and suites (`unwired_checks.run_everything`, 265 to 272 items) take
93 to 177 s on every job. That set is the job.

Per item, locally: every item of one real venture diff (the cmmc-site PR at
`6cdce9679`: 188 run, 78 skipped by `unwired_reads`), one at a time, with wall
time and child CPU (`RUSAGE_CHILDREN`), Python 3.13 with pytest and PyYAML.
The total was 389 s wall and 350 s CPU. The largest CPU items:

| item | wall | CPU |
|---|---:|---:|
| test_roadmap_claim.py | 21.1 s | 17.3 s |
| test_research_homepage_publish.py | 4.4 s | 9.2 s |
| platform/distribution/hub/content.test.mjs | 7.4 s | 7.3 s |
| check_js_syntax.py | 3.0 s | 7.1 s |
| check_insecure_refs.py | 6.8 s | 6.8 s |
| check_tag_balance.py | 6.0 s | 5.9 s |
| **check_page_anchors.py** | **5.7 s** | **5.7 s** |
| check_third_party.py | 5.3 s | 5.3 s |
| check_link_names.py | 5.0 s | 4.9 s |
| check_irs_table_figures.py | 4.9 s | 4.9 s |

(`test_check_hidden_unicode.py` took 36.6 s wall but 4.2 s CPU. See
"Not changed", item 1.)

`python3 -m cProfile -s tottime platform/ci/check_page_anchors.py`: 4.33 s of
4.76 s is in `re.Pattern.findall`. On the 5,563 venture pages (109 MB),
`HREF.findall` took 1.7 s and `IDS.findall` 2.9 s. Both patterns start with
`\b`, which gives `re` no literal to skip to, so each is tried at every
character. Only 240 of the 5,563 pages have an in-page `href="#..."` link at
all.

## Change

`platform/ci/check_page_anchors.py`, `missing()`:

- `HREF_HINT = re.compile(r'=\s*["\']#')` first. Every `HREF` match contains
  this text, and the pattern starts with a literal `=`, which `re` skips to
  in C: 0.10 s over the tree, and 348 pages match. `HREF` runs only on those
  pages.
- `IDS` runs only when the page has at least one in-page link. Without one,
  `missing()` returned `[]` whatever the ids were.

The output is unchanged. `test_check_page_anchors.py` pins the hint as a
necessary condition for `HREF` (upper case, tabs, line breaks, unquoted, bare
`#`, links to other pages). It also pins that a page with no in-page link and
an SVG `fill="#fff"` reports nothing.

Neither file is in `.github/CODEOWNERS`. Neither is a gate.

## Verification

- Same answers: `missing()` before (`git show HEAD:` copy) and after on all
  5,563 pages plus six edge strings gave the same result for every page.
  Both versions print `5563 pages, 0 dead in-page anchors`, exit 0.
  `pytest test_check_page_anchors.py`: 6 passed. The new hint test fails
  against the old file.
- Speed, interleaved on this container (4 cores, Python 3.11,
  `python3 platform/ci/check_page_anchors.py --root ventures`):

  | run | before | after |
  |---|---:|---:|
  | 1 | 4.88 s | 0.76 s |
  | 2 | 4.60 s | 0.82 s |
  | 3 | 4.93 s | 0.67 s |

  The mean went from 4.80 s to 0.75 s (-84%), all of it CPU. The item runs on
  every diff that touches `ventures/` or code. That frees about 4 s of the
  ~350 s of CPU the unwired set spends on four cores, roughly 1 s of wall time
  per ventures-tests job. That is small next to the 93 to 177 s phase,
  stated plainly. The rest of the set has no lever this size left (below).
- The edited files' hashes no longer match `unwired_reads.json`, so both items
  run on every diff until the next `unwired_reads.py trace` (fail-open). Now
  they take under a second.

## Not changed, ranked for the next run

1. **`test_check_hidden_unicode.py` cold vs warm.** It took 36.6 s here on a
   cold page cache and 2.4 to 2.6 s warm, run back to back. It reads every
   tracked file in full (2.3 GB, of which MP3s are 614 MB) before looking for
   a NUL byte in the first 8 KB. On a runner, `actions/checkout` has just
   written those files, so they are almost surely in page cache (16 GB RAM).
   The earlier notes' "46 s cold" is probably a cloud-session cost, not a CI
   one. Reading only the head of a binary first would fix the session cost.
   The file is a gate script in `.github/CODEOWNERS`, so that waits for the
   owner.
2. **Overlap the unwired set with the venture suites** (`--since` mode, as
   `start_tree_checks` already does for named local runs). It would save at
   most the suites' idle cores. The suites' median is 10 s, so the saving is
   a few seconds on most jobs, and about 60 s on the rare job with one long
   suite (shed-designer, 85 s). There is also a race risk: a suite writing
   HTML under `ventures/` while a check scans it.
3. **A finer `ventures/*` key in `unwired_reads`** (the file suffixes an item
   opened). It would skip the HTML checks on a `.mjs`-only venture diff. But a
   reference added after the trace (a page that starts linking a `.json`)
   would be missed, so it is only sound with a re-trace on a schedule.
   Not done.
4. **No cheap prefilter for the `html.parser` checks.** For
   `check_insecure_refs.py`, only 62 of 5,563 pages have neither an `&` (which
   could encode `http://`) nor `http:`. `check_tag_balance.py` and
   `check_link_names.py` need every tag. One shared parse across those checks
   remains the only lever (about 20 s CPU), and it needs one process to own
   four checks' parsers.
5. **`check_irs_table_figures.numbers`**: `NUM_FAST.findall` is 2.2 s of its
   2.4 s. Swapping the per-match `re.sub` for `str.replace` saved 0.1 s. Not
   worth a change.
6. **`hub/content.test.mjs`** loads every post three times (`loadPosts`,
   0.45 s each, 6,896 posts). Its every-post test (4.3 s) grows with the blog.
   Sharing one load saves about 0.5 s.
7. **Portfolio validate** (46.7 min, 13 jobs): its time is spread across 120
   steps of about 2 s each, plus a 26 s checkout. No single lever.
8. **The paid e-invoice check pipeline** (`pro/check.mjs` `checkInvoice`,
   validate + explain + fix) takes 2 to 7 ms per invoice warm on the bundled
   examples. Not a lever for paying users.
