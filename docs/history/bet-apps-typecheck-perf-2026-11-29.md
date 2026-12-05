# Job Shop Quote, CMMC and Seller Books typecheck on TypeScript 7: 58 s to 15 s, same errors (2026-11-29)

Perf track, version 0. No agent-workable `perf:` backlog item (P063, P064 and
P086 are owner rows). `payapps-typecheck-perf-2026-11-28.md` moved bet #1 to
TypeScript 7.0.2 (24.6 s to 4.7 s) and ranked "the other three bet apps"
first in its "Not changed" list. This run did them: bet #2 (Job Shop Quote,
app and marketing site), CMMC and Seller Books. Each app's CI job
(`jobshop-quote-ci.yml`, `cmmc-ci.yml`, `seller-books-ci.yml`) runs `pnpm
typecheck` on every PR that touches it and every push to main, and so does
every agent session working on those bets.

## Reading

4-core cloud container, warm `node_modules`, `pnpm -s typecheck` from each
project's directory, wall clock including pnpm start-up, one run each:

| project | 5.9.3 | 7.0.2 |
|---|---:|---:|
| jobshop-quote app | 22.48 s | 5.07 s |
| jobshop-site | 2.83 s | 0.77 s |
| jobshop `billing` | 1.58 s | 0.55 s |
| jobshop `cad-features` | 1.40 s | 0.51 s |
| jobshop `qbo-sync` | 1.45 s | 0.50 s |
| cmmc app | 17.33 s | 4.11 s |
| cmmc `billing` | 1.37 s | 0.45 s |
| seller-books app | 13.93 s | 3.03 s |
| seller-books `billing` | 1.33 s | 0.45 s |
| **total** | **63.7 s** | **15.4 s** |

Per CI job: Job Shop Quote `app` about 17 s saved, `site` 2 s, `packages` 3 s;
CMMC `app` 13 s; Seller Books `app` 11 s. The PayApps doc's one-off `tsc`
numbers for these apps (14.8, 11.3, 11.9 s) were raw `tsc` without pnpm and
on a different load; today's 5.9.3 readings are the before that counts here.

## Change

The same two edits as PayApps:

- `typescript` 5.9.3 to 7.0.2 in each workspace root and app `package.json`
  (`jobshop-quote`, `jobshop-quote/apps/jobshop-quote`,
  `jobshop-quote/apps/jobshop-site`, `cmmc`, `cmmc/apps/cmmc`,
  `seller-books`, `seller-books/apps/seller-books`); the packages use the
  root's compiler. Lockfiles regenerated with `pnpm install` (7.0.2 plus its
  optional per-platform binaries).
- `baseUrl` removed from the four app tsconfigs (TS5102 in 7.0), `paths`
  targets that relied on it prefixed with `./`. Without `baseUrl`, `paths`
  resolve from the tsconfig's directory, which `baseUrl: "."` already was.
  jobshop-site's `scripts/build.ts` runs under `tsx`, which reads tsconfig
  `paths`; its build was run to check that.

## Same answers

- **Clean tree:** 5.9.3 and 7.0.2 both exit 0 with no output on the edited
  configs of all four apps, and 7.0.2 on all five packages.
- **Seeded errors:** a throwaway script (scratchpad, not committed) edited 60
  random `.ts`/`.tsx` files under `src/` and `test/` per seed (23 for
  jobshop-site, which has fewer candidates), one type error each: a property
  renamed on a value, a misspelt JSX attribute, a string where a `number`
  default is declared, `return 42` where a boolean was returned. Both
  compilers ran with `--pretty false` and their `file(line,col) TScode` sets
  were compared. Seeds 1 to 4 on each app, 16 runs, **identical every time**:

  | app | errors per seed (1 to 4) |
  |---|---|
  | jobshop-quote | 62, 59, 59, 58 |
  | cmmc | 60, 60, 62, 66 |
  | seller-books | 63, 67, 59, 61 |
  | jobshop-site | 23, 23, 23, 23 |

  The tree was restored after each seed (`git status` clean apart from the
  committed edits).

## Verification

Locally: `biome ci .` and `pnpm build` for the four apps (see the run
record's `notes`). The PR's `jobshop-quote CI`, `cmmc CI` and `seller-books
CI` runs carry the full jobs (typecheck, unit, worker, build, packages).

## Not changed (ranked, for the next run)

1. **`test:worker` and `test:unit`** are now the long steps in each bet
   app's CI job; the worker-tests write-ups for each app (2026-11-27/28)
   list what is left there.
2. **Other ventures on `typescript@^5`** (`local-site-studio`,
   `quick-pick-survey`, `print-atelier`, `vendor-watch`,
   `retail-pilot-intel`, `ai-first-markets`) are not bets and were not
   checked here. Before moving one, check whether anything in its tree
   imports the compiler's JS API (framework type plugins, lint tooling); the
   bet apps had nothing that did. Leave them unless one becomes a bet's
   front door.
