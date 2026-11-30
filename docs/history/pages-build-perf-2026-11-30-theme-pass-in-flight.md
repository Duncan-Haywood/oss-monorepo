# Pages build perf, 2026-11-30: the theme pass keeps 32 files in flight

Perf track (`prompts/perf/prompt-0.md`). One change to `platform/theme/apply.mjs`,
which every full site build runs (`build.mjs`, `applyTheme(outDir)`), and the
deploy and `publish-branch.sh` run again over late pages. One small fix to
`platform/pages/lab.mjs` turned up on the way.

## Reading

- Security queue: nothing to take. Ideas inbox and website requests: empty.
  Perf backlog: only owner rows (P063, P064, P086).
- Pool (`python3 platform/ci/ci_profile.py --runs 600 --top 25`,
  2026-11-30 01:09Z to 02:08Z): 775 jobs, 1,154 job-minutes. CodeQL 424.6,
  Portfolio Pages 182.9 (heaviest step "Test the site builder", 54.6 min),
  Security gate 151.9, ventures tests 85.8. The checkout-heavy ones are
  `priv-*` workflows (owner-gated). The site-builder suite is the largest
  consumer an agent can change.
- For-profit suites first: `einvoice-pro` (bet #3's paid edition, 0 earlier
  perf passes on its tests) times at 51.7 s summed over 298 files, none over
  1.2 s (`suite_file_times.py einvoice-pro`). Nothing to win there.
- Site-builder suite, this container (4 cores), cold card cache:
  `node --test "*.test.mjs" "cloudflare/*.test.mjs"` in `platform/pages`,
  2,243 tests, **338 s wall**. Its longest test, "no test payload, CLI
  source, or repo bookkeeping is published" (281 s), is the first to await
  the shared full build: the build is the critical path.

## Profile

One full build alone, `buildSite({ outDir, baseUrl })` from a two-line
script, `PAGES_CARD_CACHE` warm (as CI restores it), `node --cpu-prof`:
72 s, of which 13.2 s idle, 6.8 s `writeFileUtf8`, 5.1 s GC. Bucketing the
samples into 2 s windows by the outermost `platform/` frame gave a phase
timeline; one stretch stood out:

| window | on CPU | idle |
|---|---|---:|
| 50 to 62 s | `themePage` (platform/theme/apply.mjs), GC | 53 to 65% |

`applyDir` reads each stylesheet, then each of ~8,000 HTML pages, and
writes the changed ones, one `await` at a time. Each file's work is
independent (the stylesheet cache is filled before any page reads it), so
the wait between awaits was pure latency.

## Change

`applyDir` runs both loops through a small `eachLimit(items, 32, fn)`
pool. The phase order stays (every stylesheet is cached before the first
page), the counters are the same sums, and a failure still rejects the
build.

## Verification

- Same answers: two full builds from the same tree, old `apply.mjs` and new,
  warm card cache, `diff -r` of the two output trees: one difference,
  `version.json`'s `built_at` timestamp. Every page, stylesheet and the
  service worker's cache name are byte-identical.
- `node --test platform/theme/theme.test.mjs`: 15/15 pass. The full
  site-builder suite: see the run record (`prompts/runs/`, this PR).

## Numbers (warm card cache, one full build, interleaved)

| run | old | new |
|---|---:|---:|
| 1 | 70.5 s | 58.9 s |
| 2 | 66.1 s | 60.9 s |
| median | 68.3 s | 59.9 s |

About 8 s (12%) off every full build. The site-builder suite runs one shared
build in-process and one determinism child beside it, so its critical path
gets the same cut; the deploy's full build too.

## Also fixed: `lab.mjs` ran as a CLI when imported

`lab.mjs` decided it was the entry point with
`import.meta.url.endsWith(path.basename(process.argv[1]))`. The profiling
script was called `b.mjs`, and `lab.mjs` ends in `b.mjs`, so every build it
ran also wrote `platform/pages/dist/lab/` into the repository tree. Any
entry script whose name is a suffix of `lab.mjs` would do the same. It now
compares the full file URL, as `platform/theme/apply.mjs` already did.
`node platform/pages/lab.mjs --out=<dir>` still writes the lab.

## Not changed (ranked for the next run)

1. **The theme pass is a second read and write of every page.**
   `finishPagesInOneWalk` (build.mjs) already reads and rewrites every page
   about 25 s earlier; folding `themePage` into it would save the second
   pass entirely (several more seconds). Not done here: several steps run
   between the two (offline support reads the themed pages; late pages are
   written after the walk), so it needs a careful look at ordering, not a
   one-line change.
2. **`loadMerges` runs `git log` twice per build** (updates.mjs with
   `CHANGELOG_MERGES`, engineering.mjs with 600): about 3 s of `spawnSync`
   on the main thread. Different limits, so a memo would need to keep the
   larger and slice; a modest win.
3. **Other idle windows**: 4 to 6 s (`repairLinks`, `copyTree`), 22 s
   (`buildUpdates`), 44 to 48 s (`addModulePreloads`, `flattenWorkerGraphs`,
   28 to 30% idle). Worth the same read-one-at-a-time check.
4. **Output writing itself** (`writeFileUtf8` 6.8 s self, GC 5.1 s): flat,
   as the 2026-11-25 passes found.

## Also fixed: every deploy was failing on the 20,000-file limit

While this PR's checks ran, `check_site_fresh.py` reported the live site
7.0 h stale (built from 300e97b). The cause was `deploy-cloudflare` on main
(run 46341277461): `split.mjs` printed `site: 20177 files, over the free
plan's 20000` and exited 1. Every merge since then built the site and then
failed to deploy it.

The fix follows the guard's own advice: seven non-bet directories joined
`SHARD_DIRS` (router.mjs) and the router's `run_worker_first`
(wrangler.toml): `league-schedule-generator`, `shift-roster-builder`,
`sales-agent`, `clothing-design-studio`, `catholic-shorts`, `monastery-site`
and `open-robot-mower`, about 1,300 files. The bets' front doors stay on the
site Worker, whose static files are served without a metered Worker
invocation.

`split.mjs` on a copy of a full local build: site 18,711 → 17,415 files, shard
13,213 → 14,502. CI's tree holds about 1,470 more files than the local build,
so the deploy should land near 18,900, still above the 90% warning. **Next
step (not done here):** the site grows by about this much in days. A third
asset Worker, or a deploy step that counts files before merging, would stop
this recurring. `cloudflare/*.test.mjs` 21/21 pass.
