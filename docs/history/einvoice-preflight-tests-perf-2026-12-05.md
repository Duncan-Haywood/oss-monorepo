# E-invoice checker: absolute rule contexts evaluated once (2026-12-05)

Perf track, bet #3 (einvoice-pro) and its free edition. Slug `einvoice-context-once`.

## Reading

`ci_profile.py --runs 600 --steps 25` (2026-12-05, 600 runs): the
`einvoice-preflight CI / browser-test` job's `node --test` step was the third
largest step agents may change, median 83 s. Locally (4 cores, Node 22,
slimdom 4.3.5 + fontoxpath 3.34.0 as in CI) the free edition's suite took
**79.6 s wall, 218 s user**.

`suite_file_times.py einvoice-preflight --jobs 4` put one file far ahead:
`rules/rules.test.mjs` at 31.1 s, next 10.6 s. Its time is in the tests that run
the official rule sets on page snippets: 489 `runPlain` calls, 454 of them on
distinct XML (no duplicate work to cache), ~60 ms each.

## Profile

`node --cpu-prof rules/rules.test.mjs`: all of it inside fontoxpath's
evaluator, nothing in our code worth naming. So the expression-level tally:
wrapping `evaluateXPathToNodes`/`evaluateXPathToBoolean` with a per-expression
timer (scratch only, not committed). The top seven expressions, ~2.7 s of
27.7 s, were all rule **contexts** of the form

    (/ubl-invoice:Invoice/cac:TaxTotal/cac:TaxSubtotal | /ubl-creditnote:CreditNote/...)[root(.)/... = 'DE' ...]

The runner selects a context as `//(context)` (a Schematron context is a
pattern matched at every node) unless it starts with `/`. These start with
`(`, so `//((/a | /b)[pred])` re-evaluated the same absolute path and its
predicate once for **every node in the invoice**, for the same answer.
28 of the 4,238 contexts in the shipped rule sets have this form; all are in
the XRechnung UBL set.

## Change

`plain-schematron.mjs` (both copies): `contextSelect(context)` evaluates a
context as written when `absoluteContext()` shows it selects the same nodes from
anywhere: a `/` path, a bracketed `|` of such, followed only by predicates or
further steps, or a `|` of those. Anything else (a relative branch, `||`, a
top-level operator after the brackets) keeps `//(context)`.

## Verification

- Scratch equivalence sweep: every shortened context × 51 rule sets × 132 XML
  fixtures and examples, old select vs new: **0 mismatches** (78 non-empty
  selections), same nodes in the same order. Those evaluations took
  5,483 ms the old way, 84 ms the new.
- `context-select.test.mjs` (new, both copies, 0.6 s) pins it: unit cases for
  `absoluteContext`, and the same old-vs-new comparison over every shipped rule
  set on four examples. Two mutants (`every`→`some` in the branch check; always
  unwrapped) each fail it.
- Free edition `node --test`: 2,919 tests, 2,902 pass, 17 skipped, before and
  after (2 more with the new file). Paid copy `node --test --test-concurrency=4
  *.test.mjs`: 2,565 → 2,567 tests, 0 failures.

## After

| measure | before | after |
|---|---:|---:|
| free edition `node --test` wall (4 cores) | 79.6 s | 70.5 s |
| same, user CPU | 218 s | 196 s |
| `rules/rules.test.mjs` alone | 31.1 s | 24.8 s |
| one UBL XRechnung check (`examples/ubl-invoice.xml`, `runPlain`, median of 15 after 2 warm) | 68.5 ms | 52.0 ms (paid copy 50.8) |
| CII XRechnung / plain CII check | 28–31 / 18.9 ms | unchanged (noise) |
| paid copy checker suite wall | 26.2–26.6 s | 24.9–27.0 s (no `rules/` test there; unchanged) |

The user-facing number is the per-check one: the browser checker runs the same
engine (`official-browser.mjs` imports `plain-schematron.mjs` directly), and
the saving grows with the number of nodes in the invoice, since the old form
was O(nodes × rule).

## Not changed (ranked for the next run)

1. The rest of `rules/rules.test.mjs` is ~2,300 distinct expressions, none over
   2% of the time. Asserts such as `exists(//cac:TaxCategory[...])` scan the
   whole document per context node, as the official rules are written;
   hoisting them would mean rewriting the official rule text. Not worth it.
2. `--test-concurrency=4` on the free edition's job: 79.6 → 76.0 s locally. Small;
   the paid job already uses it.
3. `some $code in tokenize('AED AFN ...')` (1,412 calls, 0.2 s): the currency
   list is re-tokenized per node. fontoxpath does not hoist it; a rewrite to a
   `= (...)` sequence comparison would change official rule text.
