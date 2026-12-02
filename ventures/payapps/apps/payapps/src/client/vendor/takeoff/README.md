# Takeoff modules (copied)

A copy of `ventures/residential-takeoff/apps/wall-framing-takeoff/planlist.mjs` and every module it
imports, made by `node apps/payapps/scripts/sync-takeoff.mjs`. Do not edit these files here: change
the source and re-run the script. `src/shared/takeoff-vendor-parity.test.ts` fails when the two
differ. Same owner and licence as this app (all rights reserved).

Used by `src/client/lib/takeoff-plan.ts`, loaded only when someone re-runs a plan kept on an
estimate ("Compare a revised takeoff" on the estimates page).

No `.d.mts` beside a module another one imports: TypeScript then reads the declaration instead of the
JavaScript, and the `@ts-check` modules that import it lose its other exports (`platform/pages/typecheck.mjs`
in `ventures-tests.yml` fails; the app's own `tsc` does not see it). Type what you need at the import, as
`src/client/lib/plan-edit.ts` does for `engine.mjs`. `planlist.d.mts` is safe only because no module imports
`planlist.mjs`.
