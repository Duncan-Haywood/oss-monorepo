# Contrast check perf, 2026-12-03: from never finishing to eight shards

## The reading

`python3 platform/ci/ci_profile.py --runs 600 --top 20` (2026-12-03, 04:33 to
06:19 UTC) put **Browser checks** at the top of the agent-changeable pool:
10 jobs, 153.5 job-minutes. The `contrast` job alone is 48 of them, and the
job history shows why it is worth looking at:

| nightly | contrast job | verdict |
|---|---:|---|
| 2026-10-30 to 2026-12-03 (33 runs) | 46 to 52 min | `timed out after 2700s`, every time |

`browser_checks.py` stops a check at 45 minutes (`--timeout 2700`), so the
only WCAG A/AA check of the whole site has burned ~48 job-minutes a night
for five weeks and **never returned a verdict**. Its findings were never
printed: the harness keeps a check's output and prints only its tail when it
ends, and a timed-out check has no tail.

## The profile

Built the site locally (`node platform/pages/build.mjs`, 2 m 44 s): 14,963
HTML files, 14,960 after the 404 and offline pages are dropped. Four runs
per page (desktop and phone, light and dark) is 59,840 axe passes.

Per page and run, 60 pages sampled every 250th of the sorted list, one
desktop viewport (`prof.mjs`, scratch):

| step | ms |
|---|---:|
| `goto` (domcontentloaded) | 46 |
| `addScriptTag` (axe-core 4.13.0, 560 kB) | 80 |
| `axe.run` (WCAG 2.0/2.1 A + AA) | 220 |

Rule by rule (25 pages): `color-contrast` is 165 ms of it, the rest are 10
to 30 ms each. The time is in the measurement the check exists for, so the
work per page is already minimal; what was left was that it ran one page at
a time on a four-core runner.

## The change

1. **`contrast.mjs` measures `CONCURRENCY` pages at once** (default one per
   CPU, at most 4). Each (run, page) pair is still measured exactly once on
   a browser page of its own viewport and scheme; findings go into a slot by
   index and are flattened in the serial order, so the report is unchanged.
2. **`CONTRAST_SHARD=k/n`** reads every nth page from the (k-1)th. The
   nightly's `plan` job expands `contrast` into eight matrix jobs
   (`browser-checks (contrast 1/8)` ...). A scoped (`only`) dispatch stays
   one job.
3. **`browser_checks.py` never records a shard's pass as a whole-site
   reading** (`_record_reading` drops `contrast` when `CONTRAST_SHARD` is
   set; three tests in `test_browser_checks.py`).

## Verification

Same sample both ways: `SAMPLE_EVERY=150` (100 pages x 4 runs = 400 passes),
`JSON_OUT` written, local `http.server` over the built `dist/`, 4 cores.

| version | wall | findings |
|---|---:|---|
| main (serial) | 142.7 s | 22 violations on 7 pages |
| `CONCURRENCY` 2 | 80.7 s | `cmp`-identical JSON |
| `CONCURRENCY` 4 (default) | 61.9 s, 61.5 s | `cmp`-identical JSON, identical stdout |
| `CONCURRENCY` 8 | 57.4 s | `cmp`-identical JSON |

2.3x on four cores; eight workers add little because axe is CPU-bound in
the renderers. Shards `1/3`, `2/3` and `3/3` of the same sample read 34, 33
and 33 pages and their findings, as a multiset, equal the unsharded run's 22.
`CONTRAST_SHARD=4/3` exits 2.

Projected whole site at 4 workers: 59,840 x 0.155 s = ~155 min on one
runner.

**CI after-number** (`workflow_dispatch` run 47051512374 on this branch,
`checks=contrast`, six shards, GitHub-hosted `ubuntu-latest`):

| shard | build | check | verdict |
|---|---:|---:|---|
| 1/6 | 3.3 min | 40.2 min | 642 violations, 171 pages |
| 2/6 | 2.8 min | 33.0 min | 590 violations, 169 pages |
| 3/6 | 2.3 min | 26.4 min | 526 violations, 174 pages |
| 4/6 | 3.3 min | 39.6 min | 580 violations, 165 pages |
| 5/6 | 2.4 min | 26.2 min | 490 violations, 154 pages |
| 6/6 | 2.3 min | 27.2 min | 581 violations, 171 pages |

Every shard returned a verdict: **3,409 WCAG A/AA violations on 1,004
pages**, the first whole-site reading since the check was split out on
2026-10-30. Whole site: 193 min of checking on CI, slower than the local
projection, and two shards came within 5 min of the 45-minute cut. So the
nightly runs **eight** shards (~24 min each at the same rate, ~29 at the
slowest shard's). Job-minutes move from ~48 a night that bought nothing to
about 8 x 28 = ~225 for a verdict; the nightly's wall time drops from
48 min (contrast was the long pole) to about one shard.

## Not changed, ranked for the next run

0. **The verdict's detail is cut off.** `browser_checks.py` prints only the
   last 25 lines of a check, so a shard's log shows its total and one or two
   rule families (`label`, 116 nodes; `aria-allowed-attr`, 24) and not the
   rest. Writing `JSON_OUT` per shard and uploading it as an artifact would
   make the 3,409 findings workable; that is a fix for the accessibility
   work, not for speed.
1. **axe injected by `addInitScript` once per page object**: 85 to 96 ms
   to an axe-ready page against 131 to 133 ms for `addScriptTag`, ~12% of a
   pass. Not taken: axe would then exist before the page's own scripts run
   and in every frame, which is a different page from the one the check
   reads today, and nothing pins that the verdicts would be equal.
2. **One site build shared by all nightly jobs** (artifact upload, ~3 min x
   14 jobs). Each job building its own site is a decision recorded in the
   workflow header ("the price of not sharing state").
3. **Template dedupe** (3,000+ `writing/` posts share one layout): would cut
   most of the work, but it changes what the check covers; `SKIP_PREFIXES`
   already exists for a by-hand run that wants it.
4. Six other nightly jobs fail on real findings (`journey` 404s on 1099-k
   pages, `sideways` overflow on `cmmc/` control pages, `presets`, `optout`,
   `roundtrip` timing out on `market-garden-bed-planner`, `sweep` finding no
   tools on the hub). Those are defects, not speed, and are left to their
   owners' tracks.
