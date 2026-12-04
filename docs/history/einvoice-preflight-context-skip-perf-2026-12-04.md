# einvoice-preflight: skip rule contexts the document cannot match (2026-12-04)

Perf track, bet #3 (e-invoice fix-and-explain) and its free front door, slug
`einvoice-preflight-context-skip-perf`. The change is in the official-rules
runner (`plain-schematron.mjs`), which both editions ship and which the page
runs in the visitor's browser, so it shortens the check a visitor waits on as
well as the CI step.

## Reading

- `ci_profile.py --runs 600 --steps 25` (2026-12-04, 11:03 to 12:48 UTC):
  after the shared `ventures tests` step, the largest single step was
  `einvoice-preflight CI / browser-test / Run node --test`, 11.7 job-minutes
  over 6 runs, median 127 s.
- Locally (4 cores, Node 22, slimdom 4.3.5 + fontoxpath 3.34.0 as CI pins
  them): `node --test` in `ventures/einvoice-preflight`, 2,919 tests,
  117.8 s wall.
- Per-file times (each file alone, 4 at a time): the slowest were the page
  benches that rerun official rules over dozens of generated invoices:
  `facture-electronique-expert-comptable.test.mjs` 14.7 s,
  `peppol-readiness` 9.8 s, `skonto` 8.7 s, `br-fr` 8.2 s.
- `node --cpu-prof` on the slowest file: 10.9 of 12.3 s inside `runRules`,
  almost all of it fontoxpath's iterators. Wrapping fontoxpath's
  `evaluateXPathToNodes` and `evaluateXPathToBoolean` while the bench's
  `gather()` ran: 88,947 calls, 11.9 s. Of those, the **18,422 rule-context
  selections (`//(context)`) took 6.5 s, more than half**, against 3.1 s for
  67,473 assertion tests. Each selection walks the whole document; per-call
  overhead was measured at 1.5 to 8 µs, so it is the walk, not the API.
- 1,916 of those selections (and more once whitespace around `|` was
  allowed) asked for an element the document does not contain at all: a
  CreditNote rule on an invoice, a CII rule on UBL, an add-on's line rule on a
  file with no such line.

## Change (same answers)

`surelyEmpty(context, names)`: the runner collects the document's element
local names once (one DOM walk per document, shared by every rule set run on
it). A context is skipped only when every top-level union branch is a plain
path (name steps, predicates, `/`, `//`) that must pass a name step the
document lacks before any predicate runs. Then fontoxpath would select no
node and evaluate nothing, so neither the nodes nor the errors can differ.
Anything else (axes, wildcards, attributes, functions, operators,
`Q{uri}` names, a nested union) is "not sure" and evaluated as before. Names
are compared by local name only, so a namespace can never make a branch look
empty that is not. A selection is skipped only after it has evaluated once
without error for that rule set, so a static error (an unknown prefix) is
still reported as skipped checks on every run. The parsed guards are cached
per context string. `createPlainRunner({ skipEmpty: false })` keeps the old
path for the comparison.

Same change in the paid edition's copy
(`ventures/einvoice-pro/apps/einvoice-preflight/plain-schematron.mjs`).

## Verification

- Every official run in both suites with both runners, compared as JSON
  (a local wrapper in `plain-node.mjs`, not committed): free edition 1,512
  runs, paid edition 291 runs, all identical; both suites green (2,902 and
  2,551 passed, 17 skipped each, as before).
- New tests in both `plain-schematron.test.mjs` files: `surelyEmpty` on 8
  contexts it must skip and 17 it must not (including `|` and `/` inside a
  predicate's string); a context with an unknown prefix is reported as
  skipped on two runs; and six examples (UBL, CII, NLCIUS, CIUS-RO, PINT SG,
  CII with the French profile) give identical results with and without the
  skip. A mutant that skips every parseable context fails 7 tests.

## Numbers

Same container, 4 cores, interleaved old/new/old/new (the old module swapped in
for the "old" runs).

| measure | before | after |
|---|---|---|
| `node --test`, whole free-edition suite (2 runs each) | 127.2 s, 128.0 s (mean 127.6) | 115.4 s, 120.6 s (mean 118.0) |
| `facture-electronique-expert-comptable.test.mjs` alone (3 runs each) | 12.3 s | 9.2 s |
| `br-fr.test.mjs` alone (2 runs each) | 8.4 s | 7.0 s |
| one warm official check, median of 7, summed over 8 examples (`ubl-*-with-defects`, `xrechnung-cii-invoice`, `nlcius-invoice`, `peppol-credit-note`, `ro-invoice`, `pint-sg-invoice`, `cii-invoice`) | 927 ms | 778 ms (-16%) |

The suite gain (-9.6 s, -7.5%) is understated: in the "old" runs the new
`plain-schematron.test.mjs` failed at import (it needs `surelyEmpty`) and so
skipped about 6 s of tests the "new" runs did. `extended-base` and
`peppol-next` did not move (6.2 to 6.4 s either way): their time is in first
compiles, item 1 below. The warm check is what a visitor waits on after the
rules are loaded, in the page (`official-browser.mjs` runs the same runner).

## Not changed (ranked, for the next run)

1. **First compile of each XPath (prsc).** In `extended-base.test.mjs`
   2.4 of 6.5 s and in `peppol-next.test.mjs` 0.8 of 6.4 s are fontoxpath
   parsing expressions it has not seen in this process. Every test file is a
   new process, so the big rule sets are parsed again in each file that
   touches them. fontoxpath has no serialisable compiled form; grouping the
   heavy bench tests into fewer files would trade test isolation for it.
2. **Contexts guarded by a predicate.** The largest remaining empty
   selections are `(ubl:Invoice/cac:InvoiceLine|cn:CreditNote/cac:CreditNoteLine)/cac:BillingReference[...]`
   and the CIUS-PT `ClassifiedTaxCategory[normalize-space(cbc:ID) = 'K']`
   family (about 1.2 s of 3.5 s left in the bench). Skipping them needs a
   name test after a predicate, which could hide a cast error the predicate
   would throw; not done.
3. **XQuery prolog per test.** Rules with an XQuery prolog are compiled as
   `prolog + test`, so the prolog is parsed once per distinct test (52 such
   expressions, 1.2 s, in the French bench). A module import would parse it
   once; fontoxpath's module API differs between the Node and page bundles.
