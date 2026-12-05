# PayApps job page: the lien and bond rules load after the page (perf, 2026-11-30)

Bet #1 (`portfolio/monetization/bets.md`). Item 2 of the "not changed" list in
`payapps-project-page-perf-2026-11-30.md`: the project (job) page, the page a subscriber works in
most, still downloaded the `lien-deadline` chunk on first visit. That chunk is
`shared/public-jobs.ts` (118 kB of source: every state's lien, bond-claim and retainage rules) plus
`shared/lien-deadline.ts`, about 27 kB gz, and it is used by one panel near the foot of the page.

## Reading (before)

`pnpm build` in `ventures/payapps/apps/payapps` on main at `a14ff1fe9`, then
`node platform/perf/route-closure.mjs dist/client/assets`: for each lazy route, the gzip -9 bytes
of its whole static import closure (entry and shared chunks included).

- project page: **262,659** bytes gz; `lien-deadline` chunk 29,260 gz of it.
- entry (sign-in page): 119,307.

## Change

1. `pages/project.tsx` loads `LienDeadlinePanel` with `React.lazy` inside a `Suspense` whose
   fallback is a closed card of the same shape ("Lien and bond deadlines (loading)"), so the page
   renders first and the rules arrive in a second request. The panel's code, props and behaviour
   are unchanged; the cash page still imports `lien-deadline` statically, as before.
2. That alone moved 33 kB off the job page but made Rolldown split TanStack Router out of the
   shared `api` chunk into a new `useParams` chunk (the lazy panel needs `lib/api`, not the router):
   every other page grew about 420 bytes gz and gained a request. A `codeSplitting` group in
   `vite.config.ts` (client build only) keeps `lib/api.ts` and the router packages in one `api`
   chunk, as before. With it, every page is slightly *smaller* than the baseline.

## After

Same command, same tree plus the change:

| page | before | after | change |
| --- | ---: | ---: | ---: |
| project (job) | 262,659 | 228,556 | -34,103 (-13%) |
| entry (sign-in) | 119,307 | 118,931 | -376 |
| cash | 170,888 | 170,659 | -229 |
| every other page | | | -310 to -390 each |

All scripts together: 546,945 -> 548,678 bytes gz (65 -> 68 files). The bytes moved, they were
not deleted: a user who opens the lien panel downloads them then. `index.html` modulepreloads two
chunks (runtime, `api`) as before; without the group it was three.

## Verification

- `pnpm build` twice from clean: identical closure table.
- `pnpm typecheck`, `pnpm test:unit` (see the run record's notes for counts).
- `biome check` clean on both changed files.
- `test/unit/lien-deadline-panel.test.tsx` renders the panel directly, so it is untouched.

## Not changed (ranked, for the next run)

1. **The service worker precaches every script on the first visit** (item 1 of the earlier list).
   Still the largest first-visit cost; needs the offline flows checked.
2. **The project chunk itself is 59 kB gz**: two dozen panels (schedule, punch list, closeout,
   insurance requirements, RFIs, SOV import ...) all ship with the page. Most are closed `<details>`
   cards; the same lazy pattern would apply to the heavier ones (`insurance-exhibit` 6 kB,
   `schedule` 6 kB, `rfis` 5.5 kB gz). Each is worth less than this one; measure before splitting.
3. **The cash page** still loads all of `public-jobs.ts`; it needs only the states the org's jobs
   are in. Serving the rules per state from the Worker would cut it, at the cost of a request.
4. **Prefetch on intent** is still open.
