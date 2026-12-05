# Pages build: the changelog's git log runs off the main thread (2026-11-30)

Perf track, `perf/0`. Slug `pages-merge-log-off-thread`.

## Reading

Runner pool (`python3 platform/ci/ci_profile.py --runs 600 --top 25`,
2026-11-30 21:16Z to 21:59Z): 682 jobs, 1,046.8 job-minutes, checkout 351.0.
Largest consumers: CodeQL 297.0 min, Security gate 186.2, Portfolio Pages
161.1 (heaviest step "Test the site builder", 55.8 min). The checkout-heavy
guards (CI policy 87%, Conflict markers 82%, Security gate 59%) are `priv-*`
and owner-gated; `promptctl.py backlog --title perf:` had no agent-workable
item. The site-builder suite had a pass earlier today
(`pages-test-perf-2026-11-30-off-thread-cards-and-gzip.md`), whose ranked
list says its critical path is the shared full build, so the target is the
full build itself, which also runs in every deploy and in agent sessions.

Warm full build (`PAGES_CARD_CACHE` set and warmed by one build first; a cold
one spent 120 s of its 227 s idle while share cards were drawn), CPU profile
of the whole process (`node --cpu-prof platform/pages/build.mjs --out=DIR`),
self time summed per function: 69.8 s total, idle only 5.7 s, so the build is
CPU and disk bound with no large idle window left after the theme-pass fix.
Top self times: `writeFileUtf8` 6.6 s (page writes in the one-walk finish and
the offline layer), GC 5.6 s, **`spawnSync` 3.9 s**, file-handle calls ~8 s
between them.

`spawnSync` by caller:

| caller | s |
|---|---:|
| `loadMerges` < `loadUpdates` < `buildUpdates` (2,500 merges, `--name-only`) | 2.85 |
| `generateVenturePages` (venture generator scripts) | 0.67 |
| other git calls (decisions, `localOnlyPaths`, `historyStart`) | ~0.3 |

The engineering page and the work queue already reuse the updates page's
merges (no second log). The remaining 2.85 s is one `git log` that blocks
the main thread while git walks the history, with three idle cores beside it.

## Change

- `engineering.mjs`: `loadMerges` split into its arguments, the parse
  (`parseMergeLog`) and a new `loadMergesAsync`, the same `git log` through
  `execFile`, resolving to exactly what `loadMerges` returns (`null` on a
  failed log; it never rejects).
- `build.mjs`: `buildSiteInner` starts `loadMergesAsync(REPO_ROOT,
  CHANGELOG_MERGES)` at the top, beside the research page it already starts
  early, and hands the promise to `buildUpdates`.
- `updates.mjs`: `buildUpdates` awaits a `merges` option and `loadUpdates`
  takes it; with no option both behave as before (the CLI and the tests).

## Verification

- Same answers: a full warm build before and after, `diff -rq`: only
  `version.json` differs (its `built_at`), as it does between two builds of
  the same code. A new test pins `loadMergesAsync` deep-equal to `loadMerges`
  on the real repository and `null` in a directory with no git history.
- Interleaved warm full builds, same container, `node platform/pages/build.mjs
  --out=DIR` wall time, the before runs from `git stash` of the change:

| run | wall |
|---|---:|
| after 1 | 63.9 s |
| before 1 | 65.4 s |
| after 2 | 65.0 s |
| before 2 | 68.8 s |
| after 3 | 64.1 s |

Mean 67.1 s before, 64.3 s after: 2.8 s (4%) off every full build, matching
the 2.85 s the profile put on the blocking call. Every after run was below
every before run. The suite builds the site three times per run, so the
site-builder step saves about the same per build there.

## Not changed, ranked for the next run

1. **The theme pass is still a second read and write of every page**
   (`apply.mjs` anon 3.7 s inclusive in this profile). Folding `themePage`
   into `finishPagesInOneWalk` would need it to commute with the audio move,
   `addModulePreloads` (inserts before `</head>`; the boot goes after `<head>`
   and the control script before `</body>`, so textually they should) and
   the analytics beacon, and the deploy's late-page pass kept. A `diff -r` of
   full builds is the check.
2. **Page writes** (`writeFileUtf8` 6.6 s self; 3.0 s from the one-walk
   finish, 3.2 s from the offline layer's `rewritePagesSync`). The 2026-11-12
   measurement found sync writes faster than 32 promises in flight for those
   passes; the one-walk loop now does real CPU work per page
   (`shareTagsFor` 3.2 s), so overlapping writes with it may have changed the
   answer. Worth one interleaved measurement.
3. `generateVenturePages` runs venture generator scripts with `execFileSync`
   one after another (0.67 s); they could run in parallel children if their
   outputs do not overlap.
4. The cold build's 120 s idle is share cards drawn on worker threads; CI
   restores the card cache, so it only bites a fresh local build. Setting
   `PAGES_CARD_CACHE` locally avoids it after the first build.
