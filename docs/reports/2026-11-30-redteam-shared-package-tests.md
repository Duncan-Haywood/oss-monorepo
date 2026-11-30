---
kind: note
subjects: [jobshop-quote, payapps]
---
# Red team 2026-11-30: shared-package tests drift like shared source

**For the next run:** `platform/ci/check_shared_package_drift.py` now compares
`test/` as well as `src/` across `ventures/*/packages/<pkg>` copies. When you
add a guard test to one copy of `billing`, `admin-metrics` or `qbo-sync`, add
it to every copy in the same PR (or list the file in `KNOWN_DIVERGENT` with a
reason).

## What the campaigns showed

| target | seeded | caught | after fix |
|---|---|---|---|
| payapps lien-waivers `mi.ts` | 8 | 8 | 8 |
| payapps lien-waivers `ma.ts` | 8 | 8 | 8 |
| jobshop-quote billing `period.ts` | 8 | 8 | 8 |
| jobshop-quote qbo-sync `oauth.ts` | 8 | 2 | 6 (+2 equivalent) |

Four `oauth.ts` gaps had no test: a non-2xx token response that still
carries tokens, a missing `expires_in`, the refresh-token expiry at exactly
`now`, and the 401 status on "reconnect QuickBooks". The tests now cover all
four in both copies.

## Why this was a class

`oauth.ts` is byte-identical in jobshop-quote and payapps. The 2026-11-28
red-team run added boundary tests to the payapps copy only, so the
jobshop-quote copy of the same code was less guarded. `costs.test.ts` had
drifted the other way: a test of the fake's date window existed only in
jobshop-quote. The drift check was blind to both because it read `src/` only.
Both test files are now identical across the two copies, and the check fails
if they drift again (verified by reverting the port: it goes red).
