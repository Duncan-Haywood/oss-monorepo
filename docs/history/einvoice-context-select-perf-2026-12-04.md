# E-invoice official-rules engine: rule contexts selected once, not once per node (2026-12-04)

> **Update 2026-12-06 (landing after the CI outage):** PR #21582 landed first with the rooted-context shortcut (`absoluteGroup`) and skipping of contexts that name absent elements (`requiredNames`), so this PR's `rootedContext` was dropped and its blog section replaced by #21582's. What this PR still lands is `descendantContext()`, the `descendant::` rewrite of plain relative contexts, on top of #21582's engine. `plain-schematron.test.mjs` now checks it against `//(...)`, node for node and in order, for the EN 16931, Peppol and XRechnung sets on every example invoice. The timings below were measured before #21582 and are not re-measured on the combined engine.

Perf track, bet #3 (einvoice-pro, and the free einvoice-preflight front door).
The same file, `plain-schematron.mjs`, runs the official EN 16931, XRechnung,
Peppol and national Schematron rules in the visitor's browser and in both
copies' test suites (`ventures/einvoice-preflight/`,
`ventures/einvoice-pro/apps/einvoice-preflight/`).

## Reading

`ci_profile.py --runs 600` (2026-12-04, 22:17Z): `einvoice-preflight CI /
browser-test` was the largest unworked venture step an agent may change,
`node --test` median 145 s on the runner. Locally (4 cores, Node 22,
slimdom 4.3.5 and fontoxpath 3.34.0 installed as CI installs them):

- whole suite `node --test`: 82.7 s wall, 228 s CPU, 2,919 tests;
- per file, timed alone 4 at a time: `rules/rules.test.mjs` 36.7 s (the long
  pole), then a tail of ~30 files at 4 to 11 s, every one of them calling
  `runPlain` (the official-rules route).

## Profile

`node --cpu-prof rules/rules.test.mjs`: 29.9 s, nearly all inside
fontoxpath's evaluator (`next` generators, GC 2.5 s). Wrapping
`evaluateXPathToNodes` and `evaluateXPathToBoolean` to count:

| call | calls | ms | distinct expressions |
|---|---:|---:|---:|
| `evaluateXPathToNodes` (rule contexts) | 65,271 | 17,254 | 515 |
| `evaluateXPathToBoolean` (asserts) | 431,781 | 13,037 | 1,783 |

So selecting each rule's context nodes cost more than running all the asserts.
The runner wrapped every context that does not start with `/` as `//(ctx)`,
which fontoxpath evaluates by running `ctx` from **every node** in the
document. Two shapes made that expensive:

1. Peppol BIS and XRechnung contexts written from the root,
   `(/ubl-invoice:Invoice/cac:TaxTotal/cac:TaxSubtotal | /ubl-creditnote:...)[root(.)/...]`:
   the absolute path *and its predicate* ran once per node, 8.6 ms a call on
   a one-page invoice (top 9 contexts: 3.8 s of the 17 s).
2. Every relative context, `cac:InvoiceLine/cac:Item/cac:ClassifiedTaxCategory[...]`:
   0.25 to 1.3 ms a call, ~1,500 of them.

Not the cause, checked first: fontoxpath's compile cache. A stable namespace
resolver instead of a fresh closure per run changed nothing (bench: 11 vs
11 ms for 115 contexts).

## Change

`contextSelect(context)` in `plain-schematron.mjs` (both copies) picks the
selecting expression:

- starts with `/`: unchanged;
- `rootedContext`: one bracketed union whose branches all start with `/`,
  followed by nothing but predicates. Its value does not depend on the start
  node, so it is evaluated once from the document;
- `descendantContext`: each `|` branch is a plain path whose first step is a
  bare name test (`p:Name`, `p:*` or `*`; no axis, no predicate), with no
  space, operator or multiplication outside brackets, and no `position()`,
  `last()`, variable or comment anywhere. `//(P1/rest)` is the union over
  every node n of n/child::P1/rest, which is `descendant::P1/rest` from the
  document: same nodes, document order. Bench: 0.35 to 0.05 ms a context;
- anything else keeps `//(ctx)`.

## Verification (same answers)

- **Every context, every fixture.** `contextSelect(c)` against `//(c)` for each
  of the 2,279 distinct relative contexts in all shipped rule sets (1,562
  rewritten), on all 97 XML files under `fixtures/` and `examples/`: 151,514
  comparisons, 14,567 non-empty, 0 differences in node identity or order, 0
  differences in error class (cast or other). The pro copy: 153,076
  comparisons, 0 differences. Context-selection time over those comparisons:
  34.2 s to 6.6 s.
- **OpenPeppol's own unit tests** (`eval/peppol-unit-tests.mjs` on a clone of
  OpenPEPPOL/peppol-bis-invoice-3): output byte-identical before and after
  (`diff` empty; the 1001/1138 agreement and its exit 1 are pre-existing),
  28.7 s to 12.5 s.
- **Suites:** free copy 2,904 pass / 0 fail / 17 skipped (was 2,902; the two
  new tests); pro copy `node --test --test-concurrency=4 *.test.mjs` 2,550
  pass / 0 fail.
- **New tests** in both `plain-schematron.test.mjs`: the classifier's accepted
  and refused shapes, and the rooted contexts of `peppol-ubl.json` and
  `xrechnung-ubl.json` selecting identical nodes both ways on four examples.

## Result

| measure | before | after | how |
|---|---:|---:|---|
| free suite `node --test`, wall | 80.3 s | 67.2 s | 2 runs each, interleaved, 4 cores |
| free suite, CPU (user) | 221 s | 194 s | same runs |
| `rules/rules.test.mjs` alone | 29.4 s | 23.0 s | median of 3 |
| pro checker suite | 26.7 s | 23.6 s | 1 run each |
| one check, `examples/peppol-credit-note.xml` | 110 ms | 58 ms | `runPlain`, warm, median of 15 |
| one check, same note with 200 lines | 5,125 ms | 1,947 ms | median of 5, same 2 findings |
| one check, `xrechnung-cii-invoice.xml` | 26 ms | 28 ms | unchanged (CII contexts were already absolute) |

The last three are what a visitor waits on after dropping a Peppol invoice
on the page: the old form grew with the square of the invoice's size (each
rooted context × each node), so the long invoices a business actually sends
gained most.

## What this half adds on top of PR #21582 (measured 2026-12-06)

While PR #21598 waited, PR #21582 landed the overlapping half: rooted
contexts (`absoluteGroup`) run once, and a context that names an element the
invoice lacks is skipped. #21598 then landed as `absoluteGroup(c) ? c :
descendantContext(c) ?? //(c)`, so the numbers in "Result" above were taken
against the code before #21582 and most of that gain is #21582's. These
numbers isolate the `descendant::` half. They were taken on a re-land branch
(PR #21770, closed as superseded) whose selection gives the identical
expression to what landed for all 2,409 relative contexts in `plain/`.

Measured 2026-12-06 (4 cores, Node 22, same deps), `main` at that hour against the re-land:

| measure | #21582 only | with `descendant::` | how |
|---|---:|---:|---|
| `rules/rules.test.mjs` alone | 24.6 s, 27.2 s | 22.2 s, 23.0 s | 2 runs each, interleaved |
| one check, `examples/peppol-credit-note.xml` | 61 ms | 48 ms | `runPlain`, warm, median of 15 |
| one check, same note with 200 lines | 2,031 ms | 1,824 ms | median of 5, same 2 findings |

Same answers: every rewritten context (1,566) against `//(ctx)` on every XML
file under `examples/` and `fixtures/`: 151,902 comparisons in the free copy
and 153,468 in the paid copy, 0 differences in nodes, order or whether it
throws. `runPlain` output on all 97 sample files is byte-identical to the code before this half.
Most of the original gain (5.1 s to 1.9 s on the 200-line note) is now
#21582's; this half adds about 10 to 20 percent on top.

## Not changed, ranked for the next run

1. **The asserts themselves:** 431,781 boolean evaluations, 13 s in
   `rules.test.mjs`, ~0.03 ms each. Most are on nodes that cannot fail; a
   per-document cache of `(test, node)` is not possible because tests read
   other nodes. Batching a rule's asserts into one XPath sequence might cut
   per-call set-up; unmeasured.
2. **`//*[ends-with(name(), 'Amount') ...]`** and other contexts that already
   start with `//` but predicate on every element (0.42 ms each).
3. **`rules/rules.test.mjs` is still one serial file** (~23 s of the 67 s
   wall). Splitting its eight official-rules tests into two or three files
   would let them run in parallel; it is a test-layout change, left for a
   run that owns the file.
4. Contexts with a predicate on the first step (`cac:X[cbc:Y = 'S']/...`) keep
   `//(...)`: rewriting needs a positional-predicate check; the bench says
   they are a minority of the remaining time.
