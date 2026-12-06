---
kind: analysis
date: 2026-12-02
---
# Edition drift now lists test cases: first reading (2026-12-02)

For the next run that ports free-edition work into a paid edition.

`platform/ci/edition_drift.py` used to compare only code files (`.mjs`/`.js`,
tests and benches left out). Two sessions (2026-11-30, 2026-12-01) reported
that the paid wall-framing siding test and bench lagged the free ones by a day
and surfaced only when a new test happened to read both
(`friction_rank.py --live --ungated --days 3`, cluster 18).

The report and `--diff` now also list **test cases**: a `test("...")` added
since the freeze to a `.test.mjs` file both editions have, whose title the
paid twin's file lacks. A paid title that starts the same way (4+ words) or
shares 80% of the words counts as present, so a reworded port is not drift
(the siding red-team case, ported as "..., and range edges hold", is not
listed). Test files only the free edition has (its front-door page tests) are
left out: 400+ cases, nearly all page copy the paid edition does not serve.

## First reading, main at 6aa46378f

`python3 platform/ci/edition_drift.py --limit 0`: 16 cases in 7 files for
wall-framing-takeoff, 38 in 19 files for einvoice-preflight. Running each
listed free test file unchanged inside the paid directory (its `./` imports
then load the paid code) gave:

| result | files |
|---|---|
| every case passes on the paid code (coverage gap only: port the test) | 14 |
| a case fails on the paid code | 12 |

The failures read so far:

- **einvoice `checks.test.mjs`**, "a year below 100 is a real date": fails
  because the paid checker deliberately warns on a year before 1900 (a
  two-digit-year typo guard the free copy lacks). The paid copy is better;
  the free test is free-only.
- **wall-framing `allowance-bench.test.mjs`**, "24 ft retry stock is
  priced...": the paid `allowance-bench.mjs` does not return `laidOut` (the
  free bench added it). A real bench lag of the reported kind; port the field
  and both tests.
- Not yet read: wall-framing `bidpackage`, `licence`, `licence-fuzz`,
  `checkout`, `page` (whole-file failures, likely a different import set);
  einvoice `skonto` (bench), `e-invoicing-mandates-by-country`, `auditpack`,
  `br-fr-codes-page` (`cell is not a function`: an export the paid builder
  lacks), `national-sniff`.

A failing file that only differs in imports or page copy is a `free-only`
row in `portfolio/monetization/edition_drift_reviewed.json`, which also
clears its test cases from the listing.

The `--bets` "Port first" count is unchanged (code lines and rule ids only),
so this listing does not send every venture run to port tests; a port run
reads it with `--slug`.
