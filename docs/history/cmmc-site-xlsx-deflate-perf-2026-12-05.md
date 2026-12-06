# CMMC front-door site: workbooks zipped at zlib's default level (2026-12-05)

Perf track, version 0. No agent-workable `perf:` backlog item. The runner-pool
reading (`ci_profile.py --runs 600`, 580 jobs, 2026-12-04 23:14 to 12-05 01:09 UTC)
showed every checkout-bound job that agents can change (`Page integrity`,
`Doc references`, `Checklist coverage`, `Link contrast`, `Sibling links`) already
sparse and blob-less, so this pass went to step 3, the local suites a session
waits on. It picked the front door of bet #4, `ventures/cmmc/apps/cmmc-site`.
Sessions add a free template to it nearly every run (three of the last five
merges to `main`), and each one runs its whole suite (`node --test test/*.test.mjs`,
also the `cmmc-site, billing, admin-metrics, scripts` job in `cmmc CI`).

## Reading

4-core cloud container, Node 22.23.5, nothing else running.

- Whole suite, wall clock from `date +%s%N`: **25.2, 25.3 s** (62 files, 371 tests).
- Per file, timed alone: 37 of the 62 files call `build()` for the whole site
  into a temp directory, and 32 run LibreOffice. Small files take 70 to 180 ms;
  every file that builds takes about 1.7 s.
- `build({ outDir, launch: launchState() })`, five runs in one process:
  **854, 778, 803, 817, 769 ms**.
- CPU profile of three builds (`node --cpu-prof`, self time summed by function):
  `processChunkSync node:zlib` 1,355 ms of about 2,300 ms. Next were
  `xml` in `assessment-sheet.mjs` (152 ms) and `htmlToText` in `build.mjs` (66 ms).

All of the zlib time is one call: `zip()` in `src/assessment-sheet.mjs`, which every
workbook (31 `.xlsx`) and the SSP template `.docx` go through, ran
`deflateRawSync(raw, { level: 9 })`. A build zips 296 entries, **24.1 MB of XML**
(the largest is one 2.7 MB sheet). The same 296 entries, deflated at each level:

| level | ms | compressed, all entries |
|---:|---:|---:|
| 9 | 451 | 1,991 kB |
| 6 (zlib default) | 134 | 2,027 kB |
| 4 | 93 | 2,301 kB |
| 1 | 59 | 2,522 kB |

Level 9 spends 3.4 times the CPU of level 6 for 1.8% smaller downloads.

## Change

`zip()` deflates at level 6, with a comment giving the numbers. Nothing else moved.
`seller-books-site` has the same writer, but it builds one workbook and its whole
suite takes 5.2 s, so it was left alone.

## Verification

- Whole site built before and after, both launch states (`launchState()` and
  `APP_URL=`), and compared with a short Python script (not kept; `zipfile` from the standard
  library):
  same 250 paths; **218 files byte-identical**. The other 32 (31 `.xlsx` and the
  `.docx`) have the same entry names, order, CRC-32, sizes, timestamps and
  **identical unzipped bytes**, and `testzip()` passes on both. The zipped files
  grow from 2,026,327 to 2,062,006 bytes in all (+1.76%, about 1.1 kB each).
  No page states a download's size: every HTML file is byte-identical.
- LibreOffice opens and recalculates every workbook: the 32 `soffice` tests pass.
- `build()` after: **537, 393, 411, 439, 506 ms** (early-access copy: 529, 391,
  468, 454, 460 ms), against 769 to 854 before. That is about 45% off each build.
- Whole suite, before and after interleaved on the same tree (the old file
  copied back for each "before" run): before **25.2, 24.8, 24.8 s**, after
  **21.3, 21.1, 20.4 s** (medians 24.8 -> 21.1 s). 371 of 371 pass both ways.
  About 4 s (15%) off every run, in each session that touches the site and in
  every `cmmc CI` run.

## Why not byte-identical

The perf track asks for byte-identical artifacts or a test that pins the old
behaviour. Here the zip container's bytes change by design. What a user opens
(the XML in the workbook) is unchanged, and the comparison above checks that
entry by entry for every file the build writes. The cost to a visitor is about
1 kB more per download. This is recorded as a deviation in the run record.

## Not changed (ranked, for the next run)

1. **LibreOffice in 32 test files** (0.7 to 2.1 s each; `quality-objectives`
   is the slowest at 2.1 s). Each file starts its own `soffice --headless`.
   One shared conversion of every workbook (a single `soffice` call takes many
   input files) would save most of the start-up, but it means restructuring the
   tests across files. It is the largest piece left.
2. **One site build per test file** (37 builds of about 0.45 s now). Sharing one
   build would need `--experimental-test-isolation=none` or a build cache on
   disk. Both change how the tests are isolated, so they were not tried.
3. **`xml()` in `assessment-sheet.mjs`** (about 50 ms a build) and
   **`htmlToText`** in `build.mjs` (about 22 ms). Too small to matter yet.
