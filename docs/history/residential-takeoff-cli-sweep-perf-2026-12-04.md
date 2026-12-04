# Residential takeoff: the CLI flag sweep calls `main` in workers instead of 144 child processes (2026-12-04)

Perf track, version 0. The perf backlog had no agent-workable item. Item 2
("a fresh reading of the runner pool"):
`ci_profile.py --runs 300 --top 20` at 2026-12-04 22:15 UTC put
`ventures tests` first among agent-changeable workflows (48.1 job-minutes
in the hour, 30.9 of them in "node --test in each touched venture").
Claimed as `perf --slug cli-sweep-in-process`.

## Reading

Per-venture times from eight `ventures tests` job logs that hour (the
runner prints `ok <slug> (<s>s, <n> tests)`), summed:
`residential-takeoff` 238 s over 2 runs, `wall-framing-takeoff` 198 s over 2,
`shed-designer` 152 s, `einvoice-pro` 119 s, `einvoice-preflight` 101 s.
Suites run side by side on a 4-core runner, so what a suite costs the
others is CPU, not its own wall time.

`suite_file_times.py residential-takeoff`: 214 files, 66.5 s summed, a flat
profile. Top file `cli-sweep.test.mjs` at 3.6 s, then `engine.test.mjs`
3.4 s and the sheathing files (profiled on 2026-11-29). `cli-sweep` was
ranked unprofiled in that write-up's "not changed" list.

`cli-sweep.test.mjs` runs `node cli.mjs <plan> <flag>` for 36 flags × 4
plans = 144 child processes, four at a time. One run, timed alone: 50 to
133 ms per flag. `node --cpu-prof cli.mjs plan.json --budget`: of ~90 ms,
the biggest self times were `boundedKnapsackMulti` 17 ms and
`compileSourceTextModule` 13 ms, plus program/GC overhead: mostly start-up
and module loading, repeated 144 times.

Before (bash `time`, `node --test cli-sweep.test.mjs`, 3 runs, this
container, 4 cores):

| copy | wall | user + sys |
|---|---:|---:|
| `ventures/residential-takeoff/apps/wall-framing-takeoff` | 3.29 to 3.36 s | 11.8 to 12.1 s |
| `ventures/wall-framing-takeoff` (identical test file) | 3.12 to 3.16 s | 11.2 to 11.3 s |

## Change

`cli.mjs` exports `main(argv, readInput)`, the function its own
command-line wrapper calls; it returns `{ code, out, bytes }` and writes
nothing itself (no library module it imports prints either). The sweep now
starts up to four `worker_threads` workers per plan, each importing
`cli.mjs` once and calling `main([plan, flag])` per message. The worker
returns `out`, or `err.stack` when `main` throws: the same text the child's
stdout + stderr carried (an uncaught throw in the child printed its stack).
A run past its 60 s limit terminates its worker (the only way to stop a
synchronous hang) and the next run in that slot starts a fresh one. The
command-line wrapper itself still runs once per file, for `--example`. Both
copies of the test file stay byte-identical.

## After

| copy | wall | user + sys |
|---|---:|---:|
| residential-takeoff | 0.63 to 0.67 s | 1.93 to 2.07 s |
| wall-framing-takeoff | 0.59 to 0.65 s | 1.83 to 1.95 s |

About 10 s of CPU saved per suite run, ~5x on the file's wall time.

## Verification

- Seeded a raw error (`null.boom` at the top of `layoutPaint`): both copies
  fail with `--paint raw error: TypeError: Cannot read properties of null`.
- Seeded a hang (`for(;;){}` in `layoutTrim`, limit temporarily 3 s): the
  residential copy fails with `--trim hung`. Both reverted.
- `run_venture_tests.py residential-takeoff wall-framing-takeoff`: ok,
  1801 and 1549 tests, plus the site page checks and `@ts-check` files.

## Not changed, ranked for the next run

1. Other spawn-per-case test files in these two suites:
   `grep -l "spawnSync\|spawn(" *.test.mjs` lists the CLI tests; each child
   pays ~50 to 100 ms of module loading. The ones that check exit codes or
   stdout/stderr separation test the wrapper and should stay as children.
2. `engine.test.mjs` (3.4 s), still unprofiled.
3. `shed-designer` (152 s in CI that hour, 11 earlier perf passes) and the
   two e-invoice suites (~100 to 120 s each): next by CI cost.
