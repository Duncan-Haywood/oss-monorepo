# Nightly contrast check: 4 tabs at a time, eight shards (2026-12-05)

The `contrast` job in `browser-checks-ci.yml` (the WCAG A/AA check, `platform/pages/contrast.mjs`)
took longer than any other job in the agent-changeable runner pool, and it reported nothing.

## Reading (before)

- `python3 platform/ci/ci_profile.py --runs 600 --top 15` on 2026-12-05: "Browser checks" was the
  top agent-changeable workflow, 169.0 job-minutes in 10 jobs (median 596 s).
- Per-job durations of the last two nightlies (`gh api .../actions/runs/<id>/jobs`): `contrast`
  49 min on both 47478683748 (2026-12-05) and 47266612009 (2026-12-04). Its log:
  `timed out after 2700s`, then `FAILED (timed out, exit 124)`. The harness keeps only a timed-out
  check's exit code, so all 49 minutes produced no findings. The nightlies of 12-02 and 12-03
  failed the same way.
- The site: `node platform/pages/build.mjs` gives 14,963 HTML pages (14,960 after 404/offline).
  The check reads each page at 2 widths x 2 colour schemes: 59,840 axe passes.
- One tab (the old loop), `SAMPLE_EVERY=300` (50 pages, 200 page-runs) against a local build on
  this 4-core container: 53.6 s, so **0.27 s per page-run, ~4.5 h for the whole site**.
- Where a page-run's time goes (29 pages, one tab, timestamps around each call): `goto`
  33 ms, `addScriptTag(axe)` 58 ms, `axe.run` 170 ms. axe's own rule work is most of it, and
  that is the measurement itself. The node process sat mostly idle (17 s user of 54 s wall): it
  waits on Chromium, so tabs can overlap.

## Change

- `contrast.mjs` runs a pool of `CONCURRENCY` tabs (default `min(4, cores)`) per
  viewport/scheme run. Each worker takes the next page from a shared cursor and files findings
  under that page's slot. The slots are flattened in run-then-page order, so the report and
  `JSON_OUT` come out in the same order as the one-tab loop. Each worker keeps one tab (one
  browser context) for the whole run, as the old loop kept one tab for all pages.
- **A page that fails to load gets one more try in a fresh tab.** The first full-size shard runs
  showed why. Run A (8 tabs, before this retry) died at page-run 7,400 of 9,976 with an uncaught
  Playwright assertion (`No session with given id`, inside `CRSession._onMessage`). Run B
  finished in 24.2 min, but 753 of its 1,624 findings were `load-failed: Page crashed`: once a
  renderer crashes, every later `goto` in that tab fails. Run C (4 tabs, retry only for crashed
  tabs) recovered one crash but still had 265 `load-failed`, all on `writing/` pages, timeouts and
  interrupted navigations. Forty of those pages, re-run alone at 1 tab and at 4, loaded every time.
  So the retry now covers any load failure, and a page that fails twice is still reported. The
  old one-tab loop had the same weakness: one crash would have failed the rest of its run.
  Default tabs: `min(4, cores)`. 4 and 8 measured the same, and 4 holds less renderer memory.
- `SHARD=i/k` measures every k-th page starting at the i-th. It is printed, it is not a sample,
  and a bad value exits 2.
- `browser-checks-ci.yml`'s plan step expands `contrast` into eight matrix entries,
  `contrast 1/8` to `contrast 8/8`. The job step splits `matrix.check` into `CHECKS` and
  `SHARD`. The value goes through `env:` and is never interpolated into `run:`. Every other check
  is unchanged. The checks lists the harness test compares (`test_every_enumeration_of_the_checks_agrees`)
  are untouched.

## Verification

- Same answers: `SAMPLE_EVERY=300` at `CONCURRENCY=1`, `4` and `8` gave a `JSON_OUT` equal
  (Python `==`, order included) to the old loop's, and the same text report.
- Shards cover the list: `SAMPLE_EVERY=100 COLOR_SCHEMES=light` had 150 pages whole and
  50 + 50 + 50 as `SHARD=1/3`, `2/3`, `3/3`. The pages with findings in the union matched the
  whole run's (13 = 13).
- Recovery: a scratch copy of the script crashed one tab's renderer on purpose (DevTools
  `Page.crash`) before one page. The run printed "1 page-run(s) failed to load and were measured
  once more", had no `load-failed`, and its `JSON_OUT` matched a run without the crash.
- `python3 -m unittest test_browser_checks`: 55 tests OK. I ran the plan step's script on the
  default list, on `contrast` alone and on `sweep, journey`, and checked its output.
- **The check was already timing-sensitive before this change.** On a larger sample
  (`SAMPLE_EVERY=60`, 250 pages), one tab found 72 nodes and two 4-tab runs found 74 each. The
  difference was two `small` labels on `for-leya/pricing.html` (desktop/light). Then four
  back-to-back one-tab runs on `ONLY_SLUGS=for-leya COLOR_SCHEMES=light` found 50, 34, 34 and
  34 nodes: the first run, against a cold server, read pages mid-render. Concurrency did not
  create this, but CPU contention can shift which pages land on a slow render. Next on that
  front: wait for `load` (or for fonts) rather than `domcontentloaded` before measuring. That
  costs time, so it is a separate change with its own reading.

## Result

| | before | after |
|---|---:|---:|
| page-runs per second, 4-core box (`SAMPLE_EVERY=60`, 1,000 runs) | 3.7 (one tab) | 8.0 (4 tabs) |
| whole site, one job | ~4.5 h, timed out at 45 min | ~2.9 h at 4 tabs (6 x 29 min, measured on full-size shards), split eight ways |
| a sixth, full size (`SHARD=1/6`, 2,494 pages, 9,976 runs, 4 tabs, final code) | n/a | 29.0 min, 926 findings, 0 `load-failed`, 8 retries |
| an eighth (the nightly's shard), estimated from the sixth | n/a | ~22 min + ~5 min build and install |
| nightly contrast job-minutes | 49 (no verdict) | ~8 x 27 = ~216 (a verdict on every page) |

The nightly spends more runner minutes on `contrast` than it did, roughly 216 against
49. Eight shards rather than six because a sixth (29 min) left only 16 minutes of the 45-minute timeout for runner variance and site growth. The 49 bought nothing: no finding has come out of the nightly contrast job since the site
grew past what one tab can read in 45 minutes. The eight jobs run in parallel at 04:20 UTC, when
the pool is quiet (`q50` 2-3 s in the reading above).

## Not changed (ranked, for the next run)

1. **`goto` waits for `domcontentloaded`** (see Verification): a `load` wait would make the
   check deterministic, at some cost per page. Measure the flake rate first.
2. **axe injected per page as a 500 kB string** (58 ms of 260). Injecting it as a URL so V8 can
   reuse its code cache failed on these pages (`addScriptTag({url})` rejected, probably by the
   pages' CSP). `page.addInitScript` once per tab would run it before page scripts on every
   navigation, which changes what the page sees. That needs its own check that findings are
   unchanged.
3. **Eight full site builds** (about 2.5 min each), one per shard. Same trade as the other
   checks ("the price of not sharing state", the workflow's job comment). An upload/download
   of the built site would share it, at the cost of an artifact step.
4. The other red nightly checks are defects, not speed: `sweep` exits 2 with "No tools found on
   the hub" in 4 minutes (the built `index.html` carries no `[data-tool]` link any more; the
   `c/for-*/` category pages do, so `sweep.mjs` should read its tool list from those); `journey` reports sitemap URLs that 404
   (`1099-k-threshold-checker/vs-checking-the-threshold-yourself` and others); `optout` reports
   that `stranded-branch-finder` forgets the opt-out after a reload. Each is a task of its own.
