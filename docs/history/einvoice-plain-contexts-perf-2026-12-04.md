# einvoice-preflight: official-rule contexts selected once, or not at all (2026-12-04)

Perf track (`prompts/perf/prompt-0.md`, items 2 to 4). No agent-workable
`perf:` backlog item. einvoice-preflight is bet 3 in
`portfolio/monetization/transition.py`, and the engine changed here,
`plain-schematron.mjs`, runs the official EN 16931, XRechnung, Peppol, PINT
and national Schematron rules in three places: the free page in the visitor's
browser, the paid edition's hosted checker (`ventures/einvoice-pro`, same
file), and the test suites of both. A faster run is a shorter wait for a
visitor who ticks "official rules", less CPU per hosted API check, and a
shorter CI job.

## Reading

- Runner pool (`ci_profile.py --runs 600 --top 25`, 2026-12-04 16:37 to
  18:45Z): `einvoice-preflight CI` browser-test job, step `node --test`,
  median 127 s.
- Locally (4 cores, Node 22, slimdom 4.3.5 and fontoxpath 3.34.0 installed as
  CI installs them): `node --test` in the venture, 82.5 s and 78.6 s wall.
- `suite_file_times.py einvoice-preflight`: `rules/rules.test.mjs` 28.0 s,
  the next file 7.4 s. The suite's long pole is the official-rules engine.
- `node --cpu-prof rules/rules.test.mjs`: 27.7 s of 33.7 s self time inside
  `fontoxpath.js`, so the cost was in what we ask fontoxpath to evaluate.
- Per call, instrumented (`evaluateXPathToNodes` and `evaluateXPathToBoolean`
  wrapped), the shipped UBL example on the EN 16931 base: 104 context
  selections took 26 ms, 928 asserts 38 ms. Per context
  (`examples/ubl-invoice.xml`, mean of 4 warm runs):

  | set | contexts | select nothing | ms, all contexts | ms on the empty ones |
  |---|---:|---:|---:|---:|
  | en16931-ubl | 104 | 71 | 40.0 | 26.8 |
  | en16931-cii | 115 | 71 | 18.8 | 12.2 |
  | xrechnung-ubl | 25 | 17 | 26.5 | 24.7 |
  | peppol-ubl | 99 | 82 | 126.6 | 59.5 |

  The worst single contexts were 5 to 14 ms each, all of one shape:
  `(/ubl-invoice:Invoice/... | /ubl-creditnote:CreditNote/...)[root(.)/...]`.

## Cause

The runner selects a rule's nodes with `//(context)` unless the context
starts with `/`. 38 compiled contexts start with a bracket; 28 of them are
absolute inside it (Peppol 11, Peppol next 11, XRechnung 4, Extended-CTC-FR
2). `//((/a | /b)[pred])` evaluates the whole absolute expression, predicate
included, once for every node of the invoice and unions identical results.

Separately, most contexts select nothing on a given invoice (a card account,
a delivery location, a CreditNote line on an Invoice), and each still walked
the whole document.

## Change

`plain-schematron.mjs`, free and paid copies (identical hunks):

1. `absoluteGroup(context)`: true for a bracketed `|` union whose every
   branch starts with `/` and is a bare path at its top level (no space, no
   operator, `*` only as a name test), followed by nothing but predicates and
   further steps. Such a context is evaluated as written, once. Anything else
   keeps `//(...)`.
2. `requiredNames(context, ns)`: per `|` branch, the prefixed element names
   met before the branch's first predicate. When every branch needs a name
   the document has no element of, the context is not evaluated. Names after
   a predicate do not count, because a predicate can throw on a node and the
   rule must then still be reported as skipped. A branch that is not a bare
   path (axes, kind tests, functions, unprefixed names, an unknown prefix)
   turns the shortcut off for that context. A context is first compiled once
   against a one-element document. A static error turns the shortcut off, so
   the error still marks the rule skipped. The document's element names are
   read once per parsed document (`//*`), shared by every set run on it.
3. Both decisions are cached per rule set and context.

## Verification

- Equivalence of the whole result: the old and new runner side by side on
  every XML file the venture tracks that parses (133), each with `{}`,
  `{ peppolNext: true }` and `{ profile: "france" }`: 399 runs, 356 findings,
  `run()` output deep-equal (findings, order, `skipped`, `sets`, status).
- The 28 bracketed absolute contexts against `//(context)` on all 47 invoice
  and credit-note XML files: 1,316 comparisons with the same nodes in the
  same order (78 non-empty).
- New `plain-contexts.test.mjs`, in both editions, pins this. It holds unit
  cases for both helpers and the same node-for-node comparison over
  `examples/`. Every context the name shortcut skips on three examples is
  checked to select nothing under `//(context)` (over 100 skipped). A context
  with a static error still marks its rule skipped.
- Free edition `node --test`: 2,907 pass, 0 fail, 17 skipped (as before; 5
  new tests). Paid edition: checker suite 2,553 pass, 0 fail; `pro/` 401;
  `worker/` 27.

## After

| measure | before | after |
|---|---:|---:|
| `node --test`, free edition, 4 cores, wall | 82.5 s, 78.6 s | 67.9 s, 68.7 s |
| `rules/rules.test.mjs` alone | 32.4 s, 31.1 s | 28.9 s, 29.2 s |
| 39 shipped examples, one round, interleaved x15 | 1,763 ms | 1,343 ms |
| `peppol-credit-note.xml` (en16931 + peppol) | 127.6 ms | 61.7 ms |
| `ubl-credit-note-with-defects.xml` (en16931 + peppol) | 125.1 ms | 55.1 ms |
| `ubl-invoice.xml` (en16931 + xrechnung) | 67.5 ms | 40.3 ms |
| `cii-invoice.xml` (en16931) | 17.7 ms | 13.9 ms |
| `pt-invoice.xml` (en16931 + cius-pt) | 223.5 ms | 202.5 ms |
| ZATCA examples | 40 to 63 ms | 37 to 60 ms |

Per-invoice figures are Node with slimdom, a warm runner, the mean of two
interleaved blocks of 5. The browser runs the same expressions with the same
fontoxpath on its own DOM, so the ratio should carry over; it was not
measured in a browser here.

## Not changed, ranked for the next run

1. **Asserts on the root node.** The EN 16931 UBL set evaluates 728 checks
   at `/ubl:Invoice`, each a separate `evaluateXPathToBoolean` (about 40 µs
   of fontoxpath overhead apiece, 38 ms per UBL invoice). Batching a rule's
   checks into one XQuery that returns the failing ids would cut the per-call
   overhead. It changes how errors and the 1e-7 money slack are attributed per
   check, so it needs the same deep-equal harness as above.
2. **`pt-invoice.xml` at 200 ms**: CIUS-PT is the slowest set left. Profile
   which contexts or tests dominate before touching it.
3. **`rules/rules.test.mjs` still 29 s**: about 400 sequential `runPlain`
   calls on near-identical invoices, now mostly assert-bound (item 1). Splitting
   the file would only spread it across workers, and the suite already runs 4
   wide with the file as its long pole.
4. **Name-free contexts** (`//*[ends-with(name(), 'Amount')]`, Peppol's
   `//*[not(*) and not(normalize-space())]`) still walk the document every
   time. They usually select nodes, so a shortcut would not help.
