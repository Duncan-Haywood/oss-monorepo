# PayApps pay-app and org pages: the state picker stops pulling in every state's lien rules (perf, 2026-12-06)

Bet #1 (`portfolio/monetization/bets.md`). Item 1 of the "not changed" list in
`payapps-lien-notices-lazy-perf-2026-12-04.md`.

## Reading (before)

`pnpm build` in `ventures/payapps/apps/payapps` on main at `72db34137`, then
`node platform/perf/route-closure.mjs dist/client/assets` (gzip -9 bytes of each route's whole static
import closure, entry and shared chunks included).

The pay-app page (256,633 B gz) and the org page (197,599 B gz) both carried the `lien-deadline`
chunk (every state's lien, bond, retainage and Miller Act rules) and `federal-holidays`. They render
no lien deadline. They got the chunk through one import chain: `components/state-select.tsx` →
`shared/us-states.ts` → `isLienDeadlineState` from `shared/lien-deadline.ts`, a test of whether a
code is on a 33-entry list, used to put the counted states first in the picker.

## Change

- New `src/shared/lien-deadline-states.ts` holds `LIEN_DEADLINE_STATES`, `LienDeadlineState` and
  `isLienDeadlineState`. The code is moved unchanged and has no imports.
- `lien-deadline.ts` imports the three and re-exports them, so every existing caller (the cash page,
  the job page's lazy lien panel, the worker, admin coverage, tests) is unchanged.
- `us-states.ts` imports `isLienDeadlineState` from the new module.
- `us-states.test.ts` pins this: `us-states.ts` imports only `./lien-deadline-states`, and that
  module imports nothing. Without the pin, one convenience import would quietly bring the 30 kB back,
  the way the 2026-12-04 pass found the notice panel had undone the 2026-11-30 one.

## After

Same build and command on the branch (all 25 routes compared; only two move):

| route, static closure (B gz) | before | after |
|---|---|---|
| pay-app | 256,633 | **226,163** (−30,470, −11.9%) |
| org | 197,599 | **167,140** (−30,459, −15.4%) |
| project | 222,218 | 222,240 |
| cash (still needs the full rules) | 173,909 | 173,968 |
| entry | 119,341 | 119,351 |
| every other route | | +7 to +10 each |

The small rises are chunk-name and hash bytes. Cash gains 59 B, from one more module boundary: it
still loads the full rules, as it must. The org page is where a subscriber lands after signing in,
and the pay-app page is the one they bill from, so both are now about 30 kB lighter before they can
render. Time to render was not measured. Those pages need a signed-in session and API data, and no
bench drives them yet.

## Verification

- `pnpm typecheck`: clean. `biome check` on the changed files: clean.
- `vitest` `us-states.test.ts` and `lien-deadline*.test.ts` (parity with the free calculator
  included) pass. The `every-module-tested` guard asked for a direct test of the new module; `us-states.test.ts` now checks that its list is the very object `lien-deadline.ts` re-exports and that the membership test still holds. Full `pnpm test:unit` and `pnpm test:worker`: in the run record.

## Not changed (ranked, for the next run)

1. **SOV setup modules on every job page visit:** `sov-import`, `sov-import/opening` and
   `opening-balance` (~32 kB minified) plus the GC export buttons (~29 kB). Carried over from
   2026-12-04.
2. **`xlsx` and `schedule` on the pay-app page** (both appear in its closure). Check whether the
   export path can be an `import()` on click.
3. **Closeout, punch list and job schedule** (~38 kB minified) start collapsed on a new job.
4. The 2026-12-01 items (signed-in service worker precaches every page; prefetch on intent) are
   still open.
