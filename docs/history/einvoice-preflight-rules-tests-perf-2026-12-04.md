# einvoice-preflight: bracketed absolute rule contexts evaluated once (2026-12-04)

Perf track, version 0. einvoice-preflight is bet 3 in `bets.md` (subscription
row 3 of `portfolio/monetization/transition.py`). Its official-rules runner,
`plain-schematron.mjs`, checks every invoice a customer uploads in the CLI and
`report.mjs` (through `plain-node.mjs`) and is the browser page's fallback
route (`official-browser.mjs`, `./plain/`). Its test suite is the slowest step
of `einvoice-preflight CI`.

## Reading (before)

- `ci_profile.py --runs 600 --top 15` (2026-12-04, 00:23 to 03:12 UTC):
  `einvoice-preflight CI` median job 181 s; the heaviest step is `node --test`
  in `browser-test` (125 s).
- `suite_file_times.py einvoice-preflight --jobs 4`: 332 files, 315 s summed,
  100.5 s wall. `rules/rules.test.mjs` alone took **44.6 s**, three times the
  next file (15.1 s): it puts hundreds of variants of the shipped invoices
  through the official XRechnung, EN 16931 and Peppol rules.
- `node --cpu-prof rules/rules.test.mjs`, self time summed per file: 39.0 s of
  45.6 s inside `fontoxpath.js`, 1.0 s parsing (prsc), 0.6 s in our runner.
  Compilation is cached; evaluation is the cost.
- Wrapping `evaluateXPathToNodes` / `evaluateXPathToBoolean` with timers
  (scratch `bench.mjs`, 5 runs after a warm-up): `examples/ubl-invoice.xml`
  (EN 16931 + XRechnung) **104 ms per check**, 55 ms of it selecting rule
  contexts. The single costliest expression was one XRechnung context,
  17 ms over 3 rules.

## Cause

`runRules` selects a rule's nodes with `//(context)` unless the context starts
with `/`. 28 shipped contexts are absolute but open with a bracket:
`(/ubl:Invoice | /cn:CreditNote)[...]` in `xrechnung-ubl` (4),
`peppol-ubl` (11), `peppol-next-ubl` (11) and `extended-ctc-fr-ubl` (2).
`//((/a | /b)[p])` evaluates the absolute expression, predicate included, once
for every node in the document and unions the identical results.

## Change

`absoluteContext(context)` in `plain-schematron.mjs`: true when every
top-level union branch is an absolute path, or a bracketed group of such
branches followed only by steps and predicates. Outside brackets and strings it
admits only name, step and wildcard characters, so `except`, `intersect`, `,`,
`||` and arithmetic fall back to `//(...)`. Such a context is evaluated as
written. Both forms return the same nodes in document order (a union and a
path both sort and de-duplicate), so the "first rule that matches a node owns
it" bookkeeping sees the same sequence.

## Verification

- **Parity**: the old and new runners side by side over all 133 tracked
  `*.xml` files in the venture, default and `profile: "france"` (266 runs, 90
  with rule sets that apply, 289 findings): **0 differences** in the
  `JSON.stringify` of each result.
- `absolute-context.test.mjs` (new, 0.5 s): unit cases for the classifier, and
  for each of the 28 shipped contexts the shortcut takes, `//(c)` and `c`
  select the identical node list on an XRechnung invoice and a Peppol credit
  note. It fails if a non-UBL context starts taking the shortcut without a
  sample of its syntax.
- Full `node --test` in the venture: 2921 tests, 0 failed, 17 skipped (as
  before, plus the 2 new).

## After

| measure | before | after |
|---|---:|---:|
| `rules/rules.test.mjs` alone, wall | 46.0 s | 37.1 s |
| one check of `examples/ubl-invoice.xml` (EN 16931 + XRechnung) | 104 ms | 86 ms |
| runner over the 266-run corpus above | 16.3 s | 10.7 s (-34%) |
| full `node --test`, wall (3 workers, runs) | 99.9, 102.6 s | 100.7, 102.2, 95.1 s |
| full `node --test`, user CPU | 266.6, 269.4 s | 273.9, 278.7, 254.0 s |

The suite as a whole moved inside its run-to-run noise: it is CPU-bound across
three workers, so 9 s of CPU saved is about 3 s of wall, and runs vary by ±5 s.
The real gains are the long-pole file and every customer check of an
XRechnung, Peppol or CTC-FR UBL invoice.

## Not changed, ranked for the next run

1. **Relative contexts under `//(...)`** (still 34 to 56 ms of a ~90 ms check).
   On `peppol-credit-note.xml`, the 76 relative `en16931-ubl` contexts take
   23.6 ms per pass as `//(c)`, 13.4 ms as `descendant::*/(c)` and 25.7 ms as
   `(., descendant::*)/(c)`. `descendant::*` alone misses root-element matches
   (a context of `ubl:Invoice` is matched from the document node) and differs
   for contexts that start with `.`, `..` or an upward axis on text nodes. A
   safe version would rewrite only contexts whose every branch starts with a
   child-axis name step, as `c | descendant::*/(c)` minus the root-only case;
   measure the union's sort before trusting it.
2. **Repeated asserts across a set**: `exists(//cac:TaxCategory[...])` runs
   6 times per check at about 1 ms each (the same test on several VAT-category
   rules). Memoising a context-free test per document would cut it, but only
   for tests proved independent of the context node.
3. `facture-electronique-expert-comptable.test.mjs` (15.1 s) is next in
   `suite_file_times.py`; not profiled.
