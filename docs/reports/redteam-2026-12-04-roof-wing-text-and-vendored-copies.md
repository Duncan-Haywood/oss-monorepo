---
kind: note
date: 2026-12-04
subjects: [residential-takeoff, payapps]
---
# Red team 2026-12-04: roof takeoff cross wing typed as text; vendored copies mismeasured

## Real defect: a text wing listed 2,980 valley jacks

`validateRoof` (residential takeoff, bet #6; also the free `ventures/wall-framing-takeoff` and
payapps' vendored copy) refused a main-roof field typed as text, but not a cross wing's. A wing
`{ width: "144", projection: "240" }` passed every range check (`"144" >= 96` is true in
JavaScript), then `P + e` in `addWing` concatenated strings and the layout listed **2,980 valley
jacks instead of 10**. That kind of plan comes from a JSON file or a shared link. Fixed in all
three copies: `wing`/`wing2` must be objects, and `width`, `projection`, `pitch` and `at` must be
finite numbers. Tests are in `hostile-roof-floor.test.mjs` in both apps. They fail before the fix.

The same campaign showed the 200 ft upper bound on roof length had no test. Both ends of the
length bound are now tested.

## Measurement defect: vendored copies read 0% caught

`payapps/apps/payapps/src/client/vendor/takeoff/` is a byte copy (23 files) kept level by
`scripts/sync-takeoff.mjs --check` (called by `takeoff-vendor-parity.test.ts`). `redteam.py` drew
those files and ran the venture's `*.test.mjs` glob against them. That glob never reaches the
copy, so a campaign on `vendor/takeoff/roof.mjs` read 0 of 8 caught, even though CI's parity
check fails on any edit. `suite_for` now runs the sync check for a `vendor/<name>/` copy that has
a `scripts/sync-<name>.mjs`, and `list_targets` leaves such copies out of the draw, so campaigns
go to the source.

**Four earlier red-team PRs found this same thing and never landed:** PR #21420, PR #21493,
PR #21535 and PR #21555 each patch `redteam.py` differently. On each head the required gates
(`risk-review`, `security-scan`, `adversarial-gate`) never ran, and each session left before
merging. With this fix on `main` their `redteam.py` hunks conflict. What each still holds that
is unique (einvoice-preflight `cii.test.mjs` / `numbers.test.mjs` tests, roof and outline
sheathing tests, a payapps `digest.test.ts` case) is worth re-landing without the `redteam.py`
part: `python3 portfolio/ledger/supersede_check.py <pr>` first.

Lesson for the track: run `python3 platform/ci/roadmap_claim.py redteam --slug <slug>` and search
open `redteam:` PRs before fixing tooling, then **ready the PR early** so the gates run
(`land_pr.py checks --ready --wait 1800`).
