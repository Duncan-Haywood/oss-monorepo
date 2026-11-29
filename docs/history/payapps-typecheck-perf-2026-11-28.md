# PayApps typecheck: TypeScript 7's native compiler, 24.6 s to 4.7 s, same errors (2026-11-28)

Perf track, version 0. There was no agent-workable `perf:` backlog item (P063, P064 and
P086 are owner rows). `payapps-unit-tests-perf-2026-11-28.md` ranked "`pnpm
typecheck` (PayApps 24.6 s) is now the slowest local step before the worker
suite" fourth in its "Not changed" list. `payapps CI`'s `app` job runs it on
every PayApps PR and every push to main, and so does every agent session that
touches bet #1.

## Reading

4-core cloud container, warm `node_modules`, `tsc -p tsconfig.json --noEmit
--extendedDiagnostics` in `ventures/payapps/apps/payapps`:

```
Files: 3485   Lines of TypeScript: 180,419   Lines of Definitions: 619,056
Instantiations: 1,708,360   Memory used: 1.69 GB
Parse 2.07 s   Bind 1.44 s   Check 21.37 s   Total 25.71 s
```

The check time had no hot spot. `--generateTrace` split it over 739 files,
the largest 412 ms (`legal.tsx`, `job-cost.tsx`); the slowest single
expressions (~300 ms: the TanStack router tree in `router.tsx`, Better Auth's
session type in `session.ts`) are one-off type builds that later files reuse.
By area: client 10.0 s, worker 6.1 s, shared 2.0 s, tests 3.6 s. No type was
worth rewriting. It was just a lot of typed code checked on one thread.

## Options tried

1. **Two programs in parallel** (client and worker, which import nothing
   from each other). This took 27.1 s down to 20.4 s, because the client
   half alone is 17.9 s. It also showed a trap. In the single program,
   `@types/node` arrives as a global only because `undici-types` references
   it. The worker half, without the client's files, reported four
   `Cannot find module 'node:fs'` errors that the full program does not. So
   a split changes answers unless every half adds `"node"` to `types`.
   Rejected: 25% faster, two more configs, and a coverage invariant to
   guard.
2. **TypeScript 7.0.2**, the native (Go) port of the same compiler, stable
   on npm since 2026-07-08 (`latest` tag; `typescript@5.9.3` was the pin).
   It checks the same 3,485 files on several threads. The only config change
   it forces: `baseUrl` is removed in 7.0 (TS5102), so `paths` targets need a
   leading `./`. 5.9 reads the edited config the same way, because without
   `baseUrl`, `paths` resolve from the tsconfig's own directory, which was
   `"."` anyway.

## Same answers

A speed-up only counts if the compiler reports the same errors. Both
compilers ran on the edited config:

- **Clean tree:** both exit 0, no output (app, site, `billing`,
  `lien-waivers`, `qbo-sync`).
- **Seeded errors:** a throwaway script edited 60 random files per seed, one
  type error each. The edits: a property renamed on an inferred value, a
  misspelt attribute on a JSX element, a string literal where a number is
  declared, and `return 42` where a boolean was returned. A first version also
  dropped call arguments, but that made syntax errors, and tsc then reports
  only syntax errors, so it was removed. For seeds 1 to 4 (240 edited files),
  5.9.3 and 7.0.2 reported **the identical set** of `file(line,col) TScode`:
  62, 57, 68 and 65 errors, with `diff` empty every time. The extra errors
  over 60 are knock-on errors from the same edits. The messages were
  compared by code and position, not by wording. Tree restored with
  `git checkout` after each seed.

So the faster compiler does not infer `any` anywhere the old one inferred a
real type, at least across the route handlers, Drizzle rows, React Query data
and TanStack routes those edits hit.

## Change

- `ventures/payapps/package.json`, `apps/payapps/package.json`,
  `apps/payapps-site/package.json`: `typescript` 5.9.3 to 7.0.2. Nothing in
  the workspace imports the compiler's JS API. The lockfile has no package
  with `typescript` as a peer, and Vite, Vitest, drizzle-kit and wrangler
  bring their own transpilers. The lockfile gains 7.0.2's per-platform
  binary packages (`@typescript/typescript-<os>-<cpu>`, optional, one
  installed).
- `apps/payapps/tsconfig.json`, `apps/payapps-site/tsconfig.json`:
  `baseUrl` dropped, `paths` targets prefixed with `./`.

## After

Same container, `pnpm typecheck` from the app directory (pnpm start-up
included): **4.65 s** (before: 24.6 s). Raw `tsc` for three runs: 4.34, 4.13
and 4.53 s, against 26.0 s for 5.9.3 on the same edited config. The other
projects: site 2.66 s to 0.31 s, `billing` 1.17 s to 0.19 s, `lien-waivers`
0.93 s to 0.10 s, `qbo-sync` 1.26 s to 0.16 s. In total, about 24 s off every
`payapps CI` run and every local check.

Peak memory dropped from 1.69 GB to 0.51 GB (`--extendedDiagnostics`; 7.0's
counter may not measure the same thing).

## Verification

Each job of `payapps-ci.yml` except the browser e2e ran locally on the
changed tree, all green:

- `app`: `biome ci .` (28 warnings, all already on main, exit 0), typecheck,
  `test:unit` 170 files / 1,677 tests (+4 skipped), `test:worker` 100 files /
  642 tests, `build`, the no-source-maps check, `provision.test.mjs` 6/6,
  `drizzle-kit check` plus the drift-check generate ("No schema changes").
- `site`: biome, typecheck, unit 55, worker 11, build.
- `packages`: biome, then typecheck and tests for `billing`, `lien-waivers`
  and `qbo-sync`.

The e2e job doesn't run `tsc`, and the change touches nothing it builds.

## Not changed (ranked, for the next run)

1. **The other three bet apps** (Job Shop Quote, CMMC, Seller Books) use the
   same stack and the same 5.9.3 pin. The 5.9 and 7.0 timings for each are in
   the table below. Each needs the same `baseUrl` edit and its own
   seeded-error parity pass before it moves (the mutation script is
   described above; about 10 minutes per app).

   | app | `tsc` 5.9.3 | `tsc` 7.0.2 (edited config, not committed) | both clean |
   |---|---:|---:|---|
   | jobshop-quote | 14.8 s | 4.0 s | yes |
   | cmmc | 11.3 s | 3.1 s | yes |
   | seller-books | 11.9 s | 2.7 s | yes |

   (One run each, same container. All three have `baseUrl`.)
2. **PayApps' unit-suite environment time** (21% of `test:unit`, see
   `payapps-unit-tests-perf-2026-11-28.md`, item 1).
3. **`test:worker`** (30.5 s, 85% of it tests) is now the longest step in the
   `app` job by far.
