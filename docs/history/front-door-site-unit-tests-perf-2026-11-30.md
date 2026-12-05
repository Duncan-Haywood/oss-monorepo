# PayApps and Job Shop Quote front-door sites: unit tests share a worker (2026-11-30)

Perf track, version 0. No agent-workable `perf:` backlog item (P063, P064,
P086 are owner rows). The runner-pool reading's biggest checkout-bound jobs
(`Security gate`, `CI policy`, `Conflict markers`) are all `priv-*`
workflows, which wait for the owner. `jobshop-quote CI`'s heaviest step,
`pnpm install`, already uses the pnpm store cache (about 8 s a job).

`payapps-unit-tests-perf-2026-11-28.md` set `isolate: false` on the unit
suites of the four for-profit **apps**. A sweep of every `vitest*.config.*`
under `ventures/` found two bet configs it did not reach: the marketing and
early-access **sites** that sit in front of bet #1 and bet #2,
`payapps/apps/payapps-site` and `jobshop-quote/apps/jobshop-site`. Their
`<app> CI` jobs and every agent session that touches either site run
`pnpm test:unit` before anything else.

## Reading

4-core cloud container, `pnpm install --frozen-lockfile`, cold
(`rm -rf node_modules/.vite` before each run), `npx vitest run --config
vitest.unit.config.ts` in the site directory, nothing else running, wall
clock from `date +%s.%N`, three runs each.

| suite | files | tests | before (s) | after (s) |
|---|---:|---:|---|---|
| payapps-site | 10 | 57 | 1.43, 1.30, 1.27 | 0.93, 0.95, 0.93 |
| jobshop-site | 14 | 208 | 2.99, 2.22, 2.29 | 1.39, 1.41, 1.44 |

Medians 1.30 -> 0.93 s (-28%) and 2.29 -> 1.41 s (-38%): about 1.3 s a run
across the two. Small in absolute terms; the change is two config lines and
mirrors the apps. Vitest's own split for jobshop-site before was `import 54%,
transform 34%, tests 11%`: each file paid a fresh worker and re-imported the
site's page modules, which reusing the worker pays once per core. Through the
real script after the change (`pnpm test:unit`, pnpm start-up included):
1.02 s and 1.50 s, both green.

## Change

`vitest.unit.config.ts` in both sites: `isolate: false`, with the same
comment the apps carry (undo global changes, pass in any order). No test
touched.

## Verification

- Default order: 57 of 57 and 208 of 208 pass, the same counts as before.
- `--sequence.shuffle.files --sequence.seed=1..5` and `--no-file-parallelism`
  (everything in one worker): all green in both suites.
- Leak audit over both sites' unit tests: no `vi.stubGlobal`, `vi.mock`,
  fake timers, `process.env` or `globalThis` writes; the one spy
  (`purge-clock.test.ts`, `console.warn`) is restored in the same test.
- `pnpm exec biome check` on both configs: clean.

## Not changed (ranked, for the next run)

1. **The sites' worker suites** (two files each, about 2.5 s). Timed with
   `--isolate=false`: 2.96 / 2.99 / 3.67 s before, 2.91 / 2.99 / 3.13 s after,
   inside noise. The time is Miniflare start-up plus the first request of each
   file (~460 ms); there is nothing per-file to share yet. Revisit if either
   site's worker suite grows past a handful of files.
2. **Checkout share of `Security gate`, `CI policy`, `Conflict markers`**
   (58-88% of each job; 160 of 428 job-minutes in the 300-run reading of
   2026-11-30). All `priv-*`: owner rows, not agent work.
3. **Job Shop Quote's packages** (`billing` 2.0 s, `cad-features` 1.8 s,
   `qbo-sync` 1.0 s through `pnpm test`): already fast; `cad-features` had its
   own pass on 2026-11-29.
4. **Other unisolated Vitest configs** (`local-site-studio`,
   `quick-pick-survey`, `ai-first-markets`): not bet front doors, so left
   alone under the north-star ordering.
