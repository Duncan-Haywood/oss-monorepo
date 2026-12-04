# exactStock: stop a state's scan at a proven floor, in whole cents (2026-12-04)

Perf track, version 0, item 3 ("the slowest local step an agent session
waits on"). Bet #6 (residential takeoff): the `residential-takeoff` and
`wall-framing-takeoff` suites are the two largest `node --test` steps in
`ventures tests` CI right now (70 to 92 s each in the twelve green runs read on
2026-12-04, `gh api .../actions/jobs/<id>/logs`).

## Reading

`suite_file_times.py residential-takeoff`: 75.5 s over 300-odd files, no
file over 4.0 s. `node --cpu-prof`, self time summed per function:

| file | total | top self time |
|---|---:|---|
| `sheathing-whole-sheets.test.mjs` | 2.7 s | `exactStock` 1,558 ms |
| `engine.test.mjs` | 3.9 s | `exactStock` 1,203 ms, `boundedKnapsackMulti` 797, `lpDualSettle` 608 |
| `sheathing-fuzz.test.mjs` | 3.8 s | `boundedKnapsackMulti` 1,852 ms (604 M table cells, ~3 ns each) |
| `cli-sweep.test.mjs` | 4.0 s | 88% idle: child processes, already run six at a time |

The 2026-11-30 write-up (`stock-lp-scan-perf-2026-11-30.md`) ranked
`exactStock` third and untouched. Counting its DP's pattern visits: 297 M on
`engine.test.mjs` and 417 M on the whole-sheet file, of which **73% and 89%
came after the state's last improvement**. They were spent proving nothing
beats a best already found.

## The change

`exactStock` fills `f[d]`, the cheapest cover of the piece vector `d`, as the
minimum over fitting patterns of `price + f[d - pattern]`, first pattern wins
a tie (`v < best - 1e-12`).

- **Floor.** The true optimum never falls when a piece is added: take the
  piece out of the last cut holding it and the smaller cut fits the same board
  at no higher price (the twin pass keeps the cheapest copy of every count
  vector), or if it was the cut's only piece, the rest costs no more. So
  `f[d] >= max_i f[d - e_i]` over items with `d[i] > 0`, and once the running
  best equals that, no later pattern can pass the strict test. The scan stops,
  leaving `f` and `how` unchanged.
- **Whole cents, so the proof holds in floating point.** With dollar prices
  (7.72) the sums round and the floor is not trustworthy at the 1e-12 tie
  margin. When every price is a whole number of cents (every price the tests and
  the page use), the table runs in integer cents: every sum is exact. The
  returned cost is summed again in dollars along the chosen cuts, in the order
  the dollar table nests them (`price + f[rest]`, so the last cut's price is
  the innermost sum). That makes it the dollar table's value bit for bit
  whenever the chain is the same. Any other price (40 / 3) keeps the old dollar
  path and the full scan.

Same edit in `ventures/residential-takeoff/apps/wall-framing-takeoff/engine.mjs`,
`ventures/wall-framing-takeoff/engine.mjs` (byte-identical `exactStock`), and
the vendored `ventures/open-house-plans/wft-engine.mjs` (`node
vendor-framing.mjs`, `--check` clean). payapps carries a fourth copy
(`ventures/payapps/apps/payapps/src/client/vendor/takeoff/`, re-synced with
`node apps/payapps/scripts/sync-takeoff.mjs`). Its parity test in payapps CI
caught the first push without it.

## Verification

- **Every call in the suite, old against new.** A harness ran both functions
  on every `exactStock` call of the full `residential-takeoff` suite and
  compared `JSON.stringify` of the result and `Object.is` of the cost: 3,712
  solved and 3,039 declined (null), **0 differences**. Also 4,000 random
  instances over eight price sets (whole dollars, cents, a free board, two
  boards at one price): 0 differences.
- **New test, both editions' `engine.test.mjs`:** a plain reference DP (every
  pattern, every state, dollars, no bitsets, no early stop) against
  `exactStock` on 160 random instances, cost compared with `Object.is` and bars
  with `deepEqual`. It fails (`case 4: cost 0.6 vs 0.4`) when the stop is
  loosened to `best <= floor + 100`.
- `run_venture_tests.py residential-takeoff wall-framing-takeoff
  open-house-plans`: all pass (1,802, 1,550 and 43 tests).

## Numbers

`exactStock` time summed over the whole `residential-takeoff` suite (a timing
wrapper, `run_venture_tests.py residential-takeoff --no-unwired`, two runs
each, interleaved): **5,628 / 5,738 ms before, 4,952 / 5,196 ms after**
(−11%, about 0.6 s of CPU per suite run, 6,887 calls).

Per file, five interleaved runs each (ms):

| file | before | after |
|---|---|---|
| `sheathing-whole-sheets.test.mjs` | 2727 2739 2762 2661 2758 | 2163 2174 2077 2074 2081 (−24%) |
| `engine.test.mjs` | 3817 3621 3625 3833 3752 | 3906 3831 3908 4076 3793 (+2 to 4%) |

`engine.test.mjs` pays the floor's per-state lookups (one per item) and gets
little back: its lumber orders have six board lengths at different prices,
so adding a piece usually raises the cost and the floor is rarely reached (visits
297 M to 249 M only). Two cheaper variants failed and were not kept: a
one-lookup floor (`f[d - e_k]`, the odometer's digit) left the whole-sheet
file at its old time, and switching the floor off when the first eighth of
states (at most 4,096) rarely stopped lost the whole-sheet gain too, because
early states (few pieces) almost never stop in either file.

What a customer waits on does not change measurably: `takeoff` plus `sheathe`
on the sample plan is under 1 ms either way. This is a test-time win.

## Not changed, ranked for the next run

1. **`boundedKnapsackMulti`** in column generation: 604 M cells on
   `sheathing-fuzz.test.mjs` alone, at ~3 ns each, so the loop is tight. 3,600
   of that file's 6,366 solves come from `sheathing.mjs:507` (one sheet length),
   where `boardCount`'s first-fit shortcut would answer the count but not the
   same bars (column generation wins a tie with first fit), so it is a
   behaviour change.
2. **A per-window floor switch** for `exactStock` (re-probe every 4,096 states)
   could recover `engine.test.mjs`'s 2 to 4%. Not tried; the possible gain is about 0.1 s.
3. `solveStockMemo`'s 128 entries: on `sheathing-fuzz` 5,253 misses for 4,622
   distinct keys, so a larger memo saves at most ~630 solves.
4. `cli-sweep.test.mjs`: spawn-bound and already parallel (unchanged since
   2026-11-13).
