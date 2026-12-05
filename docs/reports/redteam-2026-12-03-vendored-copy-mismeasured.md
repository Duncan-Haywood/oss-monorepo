---
kind: note
date: 2026-12-03
---
# Red team 2026-12-03: a 0% catch rate that was the tool's suite choice

**What happened.** The campaign drew `ventures/payapps/apps/payapps/src/client/vendor/takeoff/roof.mjs`
(PayApps, bet #1) and read 0 of 8 mutants caught. The suite it ran was
`node --test 'ventures/payapps/**/*.test.mjs'`: 10 tests in two `scripts/` files, neither of which
reaches the file. In CI, `src/shared/takeoff-vendor-parity.test.ts` fails on any byte change to the
copy; applying each of the 8 mutants and running `sync-takeoff.mjs`'s `stale()` (the parity test's
assertion) flagged all 8.

**The class.** `prompts/redteam.py` `suite_for` falls back to the whole-venture `*.test.mjs` glob
when no `.test.mjs` references a venture JS file. In the four pnpm ventures (payapps,
jobshop-quote, seller-books, cmmc) that glob is a couple of top-level script tests, so 23 vendored
takeoff modules and 11 app scripts (`docs/legal/sync-documents.mjs`, `scripts/sync-takeoff.mjs`,
fixtures) were targets whose mutants could never be caught. Any campaign drawing one would have
logged a false 0% into `promptctl.py measure`.

**Fix.** A file under a `vendor/` directory is no longer a target; `campaign --target` on one names
the source it copies (`vendored_source`, same name and bytes outside `vendor/`). A JS file inside an
app with `vitest.unit.config.ts` that no `.test.mjs` reaches is measured by that app's vitest
guards (`_vitest_suite`), or is not a target when vitest isn't installed or nothing imports it.
Two tests in `prompts/test_redteam.py` fail without the change.

**The source, measured.** The same campaign on
`ventures/residential-takeoff/apps/wall-framing-takeoff/roof.mjs` (32 s baseline, 91 suites) caught
5 of 8. Two gaps now have tests in `roof.test.mjs`: a cross wing hanging 16 in past the first
gable wall (the only test put it so far out that a check using a third of the width also failed),
and out-of-range uplift figures (only missing ones were tested). The third escape is equivalent
(`reach.length >= 1` with `reach[1]` undefined compares NaN, so nothing changes).

**For the next run.** Vendored copies are guarded by parity, so measure their sources. If another
copy scheme appears outside `vendor/` (byte-identical files with a sync script), extend
`vendored_source` rather than letting the glob fallback measure it.
