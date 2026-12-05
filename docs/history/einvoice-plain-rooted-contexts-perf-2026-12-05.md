# E-invoice official-rules engine: rooted contexts run once (2026-12-05)

Perf track, bet #3 (e-invoice fix-and-explain), slug
`einvoice-plain-rooted-contexts-perf`. The change is in the engine the
browser page and the paid app run (`plain-schematron.mjs`, both copies:
`ventures/einvoice-preflight/` and `ventures/einvoice-pro/apps/einvoice-preflight/`),
so it speeds up a visitor's check as well as CI.

## Reading

- `ci_profile.py --runs 600`: `einvoice-preflight CI / browser-test` median
  140 s per run, the slowest job a bet's front door owns.
- Local, 4 cores: `node --test` in `ventures/einvoice-preflight` 109.2 s
  wall, 2,919 tests. `suite_file_times.py einvoice-preflight --jobs 1`:
  260.4 s summed over 332 files; `rules/rules.test.mjs` alone 42.9 s (16 %),
  next 12.5 s.
- `node --test --test-reporter=spec rules/rules.test.mjs`: every slow test is a
  "pages' claims hold under the official rules" test, i.e. hundreds of
  `runPlain()` calls (VAT categories 8.0 s, Peppol NL 7.9 s, Peppol batch 2
  6.8 s, BR-FR 5.4 s ...).
- `runPlain()` warm, `examples/ubl-invoice.xml` (EN 16931 + XRechnung):
  95 ms; `examples/cii-invoice.xml` 27 ms. A CPU profile was all fontoxpath
  evaluation (compilation is cached and paid once).
- Timing each fontoxpath call by expression (wrapper around
  `evaluateXPathToNodes/Boolean`, 20 warm runs): 4 XRechnung UBL rule
  *contexts* took 5.4 to 5.7 ms each, 22 of the 95 ms. Each is
  `(/ubl:Invoice[...CustomizationID...]/cac:InvoiceLine | /cn:CreditNote[...]/cac:CreditNoteLine)/cac:Item...`.

## Cause

`runRules` selects a rule's nodes with the context itself when it starts with
`/`, and otherwise with `//(context)`, which is the Schematron pattern meaning
for a relative context. A context that begins with `(` holding only absolute
branches got the wrapper, so its absolute path (with its root-level
`CustomizationID` predicate) was evaluated once per node of the document
(213 for the Peppol credit note example, text nodes included) and deduplicated
to the same set every time.

Rule sets with such contexts (`rootedContext` true, not starting with `/`):
peppol-ubl 11, peppol-next-ubl 11, xrechnung-ubl 4, extended-ctc-fr-ubl 2.
CIUS-FR's bracketed contexts are relative (`(ubl:Invoice/cac:InvoiceLine|...)`)
and keep the wrapper.

## Change (same answers)

`rootedContext(context)`: true when every top-level union branch starts with
`/`, or with brackets holding a rooted expression followed by nothing, `/...`
or `[...]` (so `(/a)!b` is refused); any whitespace outside brackets and strings (`and`, `=`, `union`)
makes it false. Such a context is evaluated as written.
The choice is cached per context string. Both copies of the engine got the
identical patch.

## Verification

- Old engine (`git show HEAD:...`) against new over every `*.xml` under each
  venture, each with `{}`, `{ peppolNext: true }` and `{ profile: "france" }`,
  `JSON.stringify` of the whole result compared: einvoice-preflight 133 files,
  399 runs, 0 differ; einvoice-pro 134 files, 402 runs, 0 differ.
- New test `plain-rooted-contexts.test.mjs` (both copies): pins which
  contexts count as rooted, and for every rooted context in the shipped rule
  sets checks that it and `//(context)` select the same nodes in the same
  order on the UBL and Peppol examples.
- Suites: einvoice-preflight `node --test` 2,902 pass, 0 fail, 17 skipped (as
  before); einvoice-pro checker suite 2,550 pass, `pro/` 401, `worker/` 27.

## After

Warm `run()` median of 15 interleaved runs, same process, old and new runner
side by side (Node 22, slimdom 4.3.5, fontoxpath 3.34.0):

| example | preflight old | new | pro old | new |
|---|---:|---:|---:|---:|
| peppol-credit-note.xml (EN 16931 + Peppol BIS) | 149.3 ms | 94.6 ms | 131.9 ms | 76.2 ms |
| ubl-credit-note-with-defects.xml | 150.5 ms | 85.6 ms | | |
| ubl-invoice.xml (EN 16931 + XRechnung) | 94.2 ms | 78.2 ms | 82.9 ms | 60.5 ms |
| nlcius-invoice.xml | 54.5 ms | 53.7 ms | | |
| cii-invoice.xml | 29.0 ms | 27.8 ms | 22.4 ms | 21.8 ms |

`rules/rules.test.mjs` alone: 41.4 s and 44.0 s before, 35.4 s and 35.0 s
after (two runs each). Whole suite: 109.2 s before, 98.9 s after (one run each,
noisy). After the change the per-expression profile of the Peppol credit note
is flat: the top expression is 4.2 ms of 82.5 ms.

## Not changed (for the next run)

1. **Two contexts that start with `/` but have a relative branch**, run as
   written from the document node: CIUS-RO `"/ubl:Invoice | cac:CreditNote"` and
   ZATCA KSA `"/ubl:Invoice/cac:TaxExchangeRate | cbc:DocumentCurrencyCode | cbc:TaxCurrencyCode"`.
   As Schematron patterns, `cbc:DocumentCurrencyCode` matches that element
   anywhere; from the document node it matches nothing, so those rules may
   never fire on the currency codes. That is a correctness question for the
   checker (compare with the Saxon route), not a speed one, and changing it
   changes findings.
2. `rules/rules.test.mjs` is still the longest file (35 s), and it is run as one
   file: it serialises behind the rest of the suite. Splitting its eight
   engine tests into separate files would let `node --test` spread them over
   the cores (wall, not CPU).
3. The relative contexts with a root-level predicate
   (`cac:X[root(.)/(...)CustomizationID = ...]`, about 1.7 ms each in
   XRechnung) re-test the same root condition per matching node; fontoxpath
   does not hoist it. Hoisting would mean rewriting compiled rules.
4. The CI job's 140 s median includes install and checkout; the sparse
   checkout (2026-11-25) already took most of that.
