# CMMC site: the workbook zipper used deflate level 9, and 40 test files paid for it (2026-12-03)

Perf track, version 0. No agent-workable `perf:` backlog item, and the security queue had nothing
to take. Target: the cmmc-site suite (bet #4's front door, `ventures/cmmc/apps/cmmc-site`), which
`ventures tests` runs on nearly every CMMC PR.

## Reading

`python3 platform/ci/ci_profile.py --runs 600` (10:05 to 12:07Z): `ventures tests` was the largest
agent-changeable consumer (64.2 job-minutes, 30 jobs). Its "node --test in each touched venture" step
alone took 35.3 of them. Six job logs showed which suites ran. `cmmc` took 34.7 s on CI
(382 tests), and CMMC PRs land several times a day (bet #4).

`python3 platform/ci/suite_file_times.py cmmc`: **76.3 s** summed over files. No single file
stood out. Forty cmmc-site test files took 1.9 to 3.5 s each, with a floor of about 2 s, so
something was shared. Forty of the 62 test files call `build()` (the whole static site, 250 files)
to check that their template is served with its page. One build took 760 to 880 ms
(`performance.now()` around `build()`, three calls in one process).

CPU profile of three builds (`node --cpu-prof`, self time summed per function):

| function | ms (3 builds) |
|---|---:|
| `processChunkSync` (node:zlib, deflate) | 1,378 |
| `xml` (assessment-sheet.mjs) | 178 |
| GC | 113 |
| everything else | under 60 each |

The only zlib caller is the minimal zip writer in `src/assessment-sheet.mjs`. All 30 workbooks
and the SSP .docx use it, with `deflateRawSync(raw, { level: 9 })`. Re-deflating every entry
of a built site (296 entries, 23.5 MB of XML), best of three:

| level | ms | downloads, kB |
|---|---:|---:|
| 9 (before) | 497 | 1,945 |
| 8 | 375 | 1,945 |
| 7 | 134 | 1,969 |
| **6 (zlib default, after)** | **110** | **1,979** |
| 5 | 86 | 2,033 |
| 1 | 41 | 2,463 |

The spreadsheet XML is very repetitive. Past level 6, zlib's longer match chains buy 1.8% of size
for 4.5x the time.

## Change

`src/assessment-sheet.mjs`: `zip()` deflates at `DEFLATE_LEVEL = 6`. The comment there gives the
numbers. `test/assessment-sheet.test.mjs` gains a round-trip test: each entry inflates to its exact
input bytes, and the header carries its CRC-32, uncompressed size and name. A mutation (writing the
compressed size into the uncompressed-size field) fails it.

**Trade-off, stated plainly.** The published .xlsx/.docx bytes change. The 32 downloads total
2,013 kB instead of 1,978 kB, about 1 kB more per file. This is not "byte-identical artifacts",
the track's default bar, so it is recorded as a deviation. What a reader opens is unchanged (below).

## Verification

- Whole built site, before vs after (a script comparing the two `dist/` trees): 250 files, same
  list. 218 are byte-identical. The other 32 are the zips, and every entry has the same name, the same
  order and the same inflated bytes. Nothing else differs.
- `node --test test/assessment-sheet.test.mjs`: 8 pass.
- `python3 platform/ci/run_venture_tests.py cmmc --no-unwired`: ok, 1,887 tests including the four pnpm steps of cmmc-ci.yml, site page checks and biome.

## After

| measure | before | after |
|---|---:|---:|
| `node --test --test-concurrency=4 test/*.test.mjs` in cmmc-site, wall, interleaved (stash/pop) on this 4-core container | 23.4, 23.8 (earlier 23.1, 23.6, 23.7) | 18.9, 19.0, 18.8 |
| `suite_file_times.py cmmc`, summed over files | 76.3 s | 62.4 s |
| one `build()` (deflate share) | ~500 ms of ~800 | ~110 ms |

About 4.7 s (20%) off the cmmc-site suite's wall time and 14 s of CPU per run, on every CMMC
PR's `ventures tests` job and in every CMMC session's local run. Each Pages build that builds
cmmc-site saves the same ~390 ms.

## Not changed (ranked, for the next run)

1. **Forty full site builds per suite run.** About 800 → 400 ms each now, so ~16 s of CPU is still
   building the same site over and over. A shared build per run (a temp dir keyed by a hash of every
   module `build.mjs` imports) would remove most of it. It needs a reliable dependency hash, or
   it risks a stale build and a false pass. A cheaper option: let the tests that only check
   "the file is served with its page" build just the pages and that one file.
2. **seller-books-site `inventory-sheet.mjs`** has the same zip writer at level 9 ("the same as
   seller-books-site's", says the cmmc copy). Measure its build's share before changing it.
3. **`xml()` escaping in assessment-sheet.mjs** (~60 ms a build): a regex replace per cell.
   Small.
