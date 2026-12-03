# Seller Books front-door site: one Intl formatter per format (2026-12-03)

Perf track, version 0. Bet #5's marketing site
(`ventures/seller-books/apps/seller-books-site`) is touched by most Seller
Books PRs (9 of the last 100 commits on `main` were `seller-books`, mostly new
SEO pages here), and every one runs its `node --test "test/*.test.mjs"`.

## Why this target

- No agent-workable `perf:` backlog item.
- Pool reading (`ci_profile.py --runs 600 --top 15`, 2026-12-03 06:03 to
  07:52 UTC): `Browser checks` tops the list but open PR #21438 is on it.
  Checkout is a third of the pool, but leaving the 614 MB of `.mp3` out of
  the checkout was already tried and gained nothing
  (`ci-perf-2026-11-27-validate-media-sparse.md`).
- The site ships no JavaScript, so visitors are not waiting on it. Its test
  suite had no perf write-up.

## Reading

4-core cloud container, nothing else running.

Per file, `node --test <file>` alone: about 550 ms each, 48 files. 43 of them
call `build()` in a `before` hook, so the site is built 43 times a run.

One build, timed in-process (`build()` after `import("./build.mjs")`), and a
`node --cpu-prof` of two builds summed by self time:

| self time (2 builds) | function |
|---:|---|
| 161 ms | `zlib processChunkSync` (the two `.xlsx` downloads, deflate level 9) |
| 105 ms | `dollars` (`src/pages.mjs`) |
| 75 ms | `writeFileUtf8` |
| 34 ms | `rateDate` |
| 22 ms | `usd` |
| 15 ms | `shortDate` |

`dollars`, `rateDate`, `usd`, `shortDate` and their siblings are one-line
wrappers around `Number.prototype.toLocaleString("en-US", {...})` and
`Date.prototype.toLocaleDateString("en-US", {...})`. ECMA-402 defines those as
building a new `Intl.NumberFormat`/`Intl.DateTimeFormat` on every call, and the
build formats thousands of amounts and dates.

## Change

`src/pages.mjs` makes six formatters once (`COUNT`, `MONEY`, `RATE_DATE`,
`DUE_DATE`, `MONTH_DAY`, `MONTH_NAME`) with the same locale and options, and
the 16 call sites use `.format()`. No copy, no test and no other file changed.

## Verification

- `node build.mjs --out before` (main) and `--out after` (this branch), then
  `diff -r`: **byte-identical**, every page, `llms.txt`, `llms-full.txt`,
  sitemap, `.xlsx` and `.ics`.
- `node --test "test/*.test.mjs"`: 365 pass, 0 fail, before and after.
- `python3 platform/ci/venture_lint.py`: ok.

## Metric

Interleaved runs (main's `pages.mjs` and this branch's swapped in turn):

| | before | after |
|---|---|---|
| one build, in-process, 5 runs | 318-361 ms (median 336) | 193-219 ms (median 203) |
| module import | ~25 ms | ~46 ms (the ICU date data now loads at import, not in the first build) |
| whole suite, wall, 3 runs | 9.48, 9.06, 8.61 s (median 9.06) | 7.62, 7.44, 7.26 s (median 7.44) |
| whole suite, CPU user+sys, 3 runs | 29.2, 28.1, 26.4 s (median 28.1) | 23.8, 23.1, 22.5 s (median 23.1) |

About 18% off the suite's wall time and 5 CPU-seconds a run (bash `time`).

## Not changed (ranked, for the next run)

1. **The `.xlsx` deflate at level 9** is now the largest single cost of a
   build (~80 ms). A lower level, or building the sheets once and sharing them
   across test files, would save most of it, but a lower level changes the
   downloaded bytes (the "same answers" rule asks for identical artifacts), and
   `inventory-sheet.mjs` documents its reproducible output. Worth it only with
   a test that pins the unzipped sheet contents instead of the zip bytes.
2. **One build per test file.** 43 files each build the whole site into a
   temp dir. A shared build (a `globalSetup`-style prebuilt `dist/` read by
   every file) would cut most of the remaining ~200 ms x 43, but `node --test`
   has no global setup and several files call `setLaunch()` before building to
   test the pre-launch copy, so the builds are not all the same.
3. **`jobshop-quote/apps/jobshop-site`** has 83 `toLocale*` calls in `src/`
   (bet #2's front door; Vite/vitest, not this build). Profile before copying
   this change: it only pays where a hot loop formats many values.
   `cmmc-site` (2) and `payapps-site` (1) are too few to matter.
