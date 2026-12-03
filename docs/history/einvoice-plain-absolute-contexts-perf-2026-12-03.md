# einvoice-preflight: official-rules runner, absolute contexts evaluated once (2026-12-03)

Perf track, bet #3 (einvoice-preflight). Two changes, one finding.

## The reading

`ci_profile.py --runs 600` (05:04 to 06:57 UTC): `einvoice-preflight CI`
`browser-test` was the second-largest single venture step (9.6 job-minutes in
5 runs, median 126 s), and the same suite runs inside `ventures tests` on any
PR that touches the venture.

`suite_file_times.py einvoice-preflight --jobs 4` on this container (4 cores):
332 files, 323.7 s summed, 101.6 s wall. One file was the tail:

| file | seconds alone |
|---|---:|
| rules/rules.test.mjs | 44.5 |
| facture-electronique-expert-comptable.test.mjs | 15.4 |
| peppol-readiness.test.mjs | 9.0 |
| (329 more) | < 8 each |

Inside it, eight "claims hold under the official rules" tests took 35 of the
39 s, one after another (BR-FR 4.1, BR-TMP 3.1, Peppol batch 2 6.3, core
fields 2.1, allowances 3.5, VAT categories 7.6, code lists 2.1, NL-R 6.3 s).

## The profile

`node --cpu-prof rules/rules.test.mjs`: all of the time is fontoxpath
evaluating XPath (`next` iterators, the GC), none in our code. Wrapping
`evaluateXPathToNodes` / `evaluateXPathToBoolean` and timing each expression
over 20 runs of `examples/ubl-invoice.xml` (XRechnung, 118 ms per run, 1,086
calls) put four rule *contexts* at the top, 6.5 ms each, one call each:
26 ms of the 118. Alone, the same expression took 0.16 ms.

The difference was the runner's wrapper. `plain-schematron.mjs` evaluated
any context that does not start with `/` as `//(context)`, which is right for
a relative pattern (`cac:InvoiceLine`) but not for a bracketed union of
absolute paths:

```
(/ubl:Invoice[...CustomizationID...]/cac:InvoiceLine | /cn:CreditNote[...]/cac:CreditNoteLine)/cac:Item
```

`//(...)` evaluates that whole absolute expression again from every node in
the document (hundreds) and unions the identical results. Across the shipped
rule sets 28 contexts are written this way: Peppol BIS UBL 11, Peppol BIS
next 11, XRechnung UBL 4, Extended-CTC-FR UBL 2. Every Peppol UBL invoice
paid for 11 of them.

## The change

1. `absoluteContext(context)` in `plain-schematron.mjs`: true when every
   top-level union branch is a path from the root, or a bracketed union of
   such paths followed only by steps or predicates. Conservative: whitespace
   outside brackets and strings (an operator such as `union`, `except`) makes
   it false. Such a context is evaluated as written; contexts starting with
   `/` behave exactly as before.
2. `rules/rules.test.mjs` split: its shared setup moved to
   `rules/claims-harness.mjs` (not a test file), and the eight claim tests
   into five files (`rules/claims-*.test.mjs`) the test runner runs side by
   side. Same 21 tests, same assertions, moved line for line.

## Verification

- **Same answers.** Old and new runner, side by side, on all 133 `*.xml`
  files in the venture (examples, fixtures, eval) with three option sets
  (`{}`, `{peppolNext: true}`, `{profile: "france"}`): 399 runs, 0 results
  differ (`JSON.stringify` of the whole result). 20.9 s total before, 14.9 s
  after.
- **Pinned in the suite.** `plain-schematron.test.mjs` gains two tests:
  `absoluteContext` on 15 hand-picked contexts (absolute and not), and every
  bracketed absolute context in the shipped rule sets (28) selects the same
  nodes as `//(context)` on four UBL examples (0.75 s).
- `node --test rules/*.test.mjs`: 21 pass. `node rules/build.mjs` leaves the
  tree unchanged.

## Numbers

Per invoice, the runner alone (median of 30, old and new interleaved, warm):

| example | sets | before ms | after ms |
|---|---|---:|---:|
| ubl-invoice.xml | en16931+xrechnung | 95.9 | 71.7 |
| peppol-credit-note.xml | en16931+peppol | 156.3 | 94.5 |
| ubl-credit-note-with-defects.xml | en16931+peppol | 156.0 | 92.7 |
| peppol-nl-credit-note.xml | en16931+peppol | 129.9 | 89.9 |
| cii-invoice.xml | en16931 | 26.5 | 26.6 |
| xrechnung-cii-invoice.xml | en16931+xrechnung | 39.3 | 39.4 |

This runner is what the page's official-rules check runs in the visitor's
browser (`official-browser.mjs`) and what `server.mjs` runs, so a Peppol UBL
check is about 40 % less compute for the person waiting on it.

The rules tests: 44.5 s as one file; `node --test rules/*.test.mjs` 22.6 s
wall after.

The whole venture suite, `node --test` in `ventures/einvoice-preflight` with
slimdom and fontoxpath installed (the `browser-test` job's command), 4 cores,
a clean worktree at main (before) alternated with this branch (after):

| run | before s | after s |
|---|---:|---:|
| 1 | 110.4 | 89.0 |
| 2 | 103.4 | 84.0 |

About 20 s (19 %) off each run; 2,919 tests before, 2,921 after (the two
new ones), 0 failures either side.

## Not changed (ranked, for the next run)

1. **EN 16931 base rules on UBL** are the rest of the cost (about 70 ms of a
   Peppol run): each assert is a separate `evaluateXPathToBoolean` per
   context node (1,086 calls per XRechnung run). Batching a rule's asserts
   into one XQuery returning the failed ids might halve the call overhead;
   unmeasured, and it touches the cast-error and slack paths.
2. `facture-electronique-expert-comptable.test.mjs` (15.4 s alone) is the
   next tail; not profiled.
3. `eval/nl-vat-r056-2-differential.mjs` and
   `eval/party-id-peppol-differential.mjs` use the same `//(context)` form;
   they are offline eval scripts, not in the suite, so left alone.
