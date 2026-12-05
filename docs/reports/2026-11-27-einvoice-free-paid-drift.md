---
kind: analysis
date: 2026-11-27
---
# The paid e-invoice checker had drifted from the free one (2026-11-27)

For the next run on bet #3 (`ventures/einvoice-pro`). Claim: `free-fixes-to-paid-repair`.

## What was found

`ventures/einvoice-pro/apps/einvoice-preflight` began as a copy of the free checker
(`ventures/einvoice-preflight`) at `8e9e26d5e5e8` (2026-11-24). Since then both trees have moved:
about 190 shared `.mjs` files now differ, the free side has 9 files the paid side lacks, and the paid
side has 16 of its own (UBL/CII/Factur-X XSD checks, its own BR-CO-17 tolerance). Fixes made by red-team
and quality runs on the free tree do not reach the paid tree on their own.

The worst case, reproduced on the paid code before this PR: a CII invoice whose kept line total is
written with a decimal comma (`960,00`, as a German seller may type it) went through the arithmetic
repair as `repaired: true`. The line was silently dropped, and every total was rewritten from
1,190.00 to 47.60 EUR. The free tree refused that file from 2026-11-26. The paid host serves the free
checker page, which runs this repair in the browser, so a paying customer could reach it. The paid
layer's own safe fixes (`pro/fixes.mjs`) do not use this code.

The paid CI also skipped 134 official-rules tests: `einvoice-pro-ci.yml` never installed slimdom and
fontoxpath, which the free CI does (measured locally: 150 skipped without them, 16 with).

## What this PR changed

- `repair-cii.mjs`, `repair-ubl.mjs`, `repair-facturx.mjs`, `repair-cli.mjs` copied from the free
  tree (the paid copies differed only by the free side's additions): a decimal comma in a quantity,
  price, kept line total, prepaid or rounding amount, line VAT or prepayment is refused or skipped
  with a reason, and never summed as NaN or dropped; an xref stream whose dictionary passes 4 KB
  is read; `repair-cli` treats a BR-CO-17 warning as sendable, which the paid tree now issues.
- Tests: `repair-cii.test.mjs`, `repair-facturx.test.mjs` from the free tree, the new
  `repair-fuzz.test.mjs` (a decimal comma in every numeric field of every example), and the
  remainder-10 Bulgarian and Czech VAT test in `vat.test.mjs`. The six numbers were re-checked with
  python-stdnum 1.20.
- `einvoice-pro-ci.yml` installs `slimdom@4.3.5` and `fontoxpath@3.34.0` before the checker suite,
  with the same pins as the free CI.

Result, run locally on the paid tree with the two packages installed: 2,403 checker tests with 0
failures and 17 skipped (before: 2,392 tests, 1 failure from this container's pdfdetach stand-in,
150 skipped), plus 298 `pro/` and 27 worker tests passing. The 17 left need `node build-schematron.mjs`,
which clones upstream repositories and runs Saxon; the free CI doesn't run it either.

## 2026-11-28: the checker fixes ported (PR einvoice-pro-free-fixes)

Six of the items below are now in the paid copy, each with the free edition's test appended to the
paid test file of the same name (or, for rounding, `large-amount-rounding.test.mjs` copied whole):

- dates: `period.mjs`'s strict `parseIsoDate` (ASCII digits, years 1-99 kept), now the one copy that
  `terms.mjs` and `checks.mjs` import;
- cents: `numbers.mjs` `roundHalfUpToCents` with the 2026-11-28 reaudit's 10^13-unit fix, imported by
  `checks.mjs`, `adjustment.mjs`, `breakdown.mjs` and `linenet.mjs` instead of four local copies
  (`cfdi.mjs` and `repair-ubl.mjs` keep their own n-decimal roundings, as the free tree does);
- `creditlink.mjs`: the gross read by `parseDecimal`, so hex, binary and 1e15+ add nothing;
- `adjustment.mjs`: a negative invoice may carry its sign on the header base;
- Verifactu: chain findings matched by the whole IDFactura label (F1 no longer takes F10's);
- `server.mjs`: a non-string batch document name is a 400;
- and the blocking INV-038 fix text gives the tax with two decimals (`38.00`, not `38`), so the
  committed `sample-audit-pack.html` was rebuilt.

Probe, the same as above: the free tests for these modules copied into a copy of the paid tree.
On `origin/main` 6 of 125 failed; with the port, 0 (the Python parity test, which needs the free
edition's Python package, left out both times). Paid suites after the port: checker 2,418 pass,
17 skipped, 0 fail; `pro/` and `worker/` 331 of 331.

Still open from the list below: the Python parity tests (`adjustment-parity`, `date-parity`) need
the free tree's Python CLI, which the paid edition does not ship; `mandate-calendar.mjs` and
`whichapplies.mjs` (page and CLI only); the page-only items. `breakdown.mjs`'s BR-CO-17 tolerance
has diverged on both sides on purpose (the paid side scopes it by BT-24 to EN 16931 files, the free
side by `cenRules`), so neither copy was overwritten.

## What is still open: free tests that fail on the paid code

Probe: every free `*.test.mjs` copied into the paid tree and run. Leaving out the expected failures
(the licence line, which is all-rights-reserved on the paid side, and tests of free-only modules),
these fail. Each needs reading before porting, because the paid side may have diverged on purpose:

- dates: `parseIsoDate` against Python's `date.fromisoformat` (signs, spaces, non-ASCII digits,
  years below 100; `date-parity.test.mjs`, `period.test.mjs`, `terms.test.mjs`);
- `creditlink.mjs`: a gross that is hex, binary or 1e15 or more adds nothing;
- a negative invoice whose sign is on the header base (`negative-invoice` red team, 2026-11-26);
- Verifactu: chain records matched by their whole IDFactura, not a number prefix;
- `server.mjs`: a wrong-typed field (a non-string document name in a batch) answers 500, not 400;
- `adjustment.mjs` against Python on header allowances (`adjustment-parity.test.mjs`);
- `mandate-calendar.mjs` month-name parsing, and `whichapplies.mjs`'s CLI on a blank turnover;
- page-only items (the page-engine split, folded code lists, the mandates table): these matter
  only if the paid host keeps serving the free pages.

A one-off copy won't stop new drift. The lasting fix is one shared checker that both editions
import, or a check that fails when a shared file changes on one side only. That is worth a process
item if a third run finds this.

## 2026-11-30: third pass (port-fr-units-rules, PR #20539; einvoice-edition-drift-fr009-fr010-inv069)

`platform/ci/edition_drift.py` (PR #20535) now lists the drift, and two runs read it within minutes
of each other: FR-009, FR-010 and INV-069 were only in the free edition, all three blocking (the
platforms refuse the invoice while the paid workspace's built-in checks passed it). PR #20539 ported
the checks under the slug `port-fr-units-rules`; this run claimed a different slug for the same
list, built the same port, and found the overlap only at merge time. What this run kept is the part
#20539 left: the creator (`generate.mjs`) reading units through `units.mjs` and the BR-DE-8/9
buyer-address warning (`creator-units.test.mjs`).

Lesson: when a tool hands every run the same list, claim slugs collide only when they are spelled
the same. Before building from `edition_drift.py`, run `slug_dupe.py` with the rule ids themselves
(e.g. `INV-069`), not only a slug.

Two traps for the next port: `pro/explain.test.mjs` fails until every emitted id has a template, and
`rule-reference-page.test.mjs` fails until the id has a row on
`what-does-this-e-invoice-error-code-mean.html`. Run the whole root suite, not just the new file.

Still drifted (`edition_drift.py --slug einvoice-preflight --limit 0`): `assertCompleteXml` (truncated
XML) in the UBL/CII readers, and edits to `breakdown.mjs`, `page-engine.mjs` and
`plain-schematron.mjs`. Read each free commit since 2026-11-24 for those files.

## 2026-11-30: fourth pass (port-breakdown-checks-2026-11-30)

Ported, with tests appended to the paid test file of the same name: `assertCompleteXml` (a cut-off
UBL or CII file is refused with a plain message, in both readers; the paid copy finds a cut start tag
with `lastIndexOf` instead of the free side's `/<[^>]*$/`, which backtracks once per `<` on a long
file with no `>`), the decimal-comma XML-VALUE-01 message on the official-rules route, a sign check
on the paid side's BR-CO-17 margin (a row tax with the opposite sign stays blocking; the paid BT-24
scoping is unchanged), the mandate calendar's month names and impossible-day guard, and the
`whichapplies.mjs` CLI's blank-turnover refusal. Paid suites after: checker 2,453 pass, 17 skipped
(the same 17 that need `build-schematron.mjs`), 0 fail; `pro/` and `worker/` 346 of 346.

Left on purpose: `national-sniff.mjs`, `abrasf.mjs`, `facturx.mjs`, `fa3.mjs`, `nfse.mjs` and
`facturae.mjs`, where the paid copies already use the shared `xml-text.mjs` helpers
(`declaresNamespace`, `stripXmlNoise`), so the free lines are the older form; `checks.mjs`'s
`statedBreakdownTax` (the paid `breakdownTotalAgrees` covers the same BR-CO-14 case); the zero-rate
margin (the paid side keeps 0 exact, as BR-Z/E/AE-09 do); the licence lines on page footers (the
editions' licences differ by design); the page builders and `page-engine.mjs`.

Next worth porting: `generate.mjs` (149 lines, the creator's AE exemption-reason and other draft
warnings) and `facturx-pdf.mjs`'s France entry. Note `edition_drift.py --limit 0` prints no files
(it reads 0 as "none", not "all"); use `--limit 100`.
