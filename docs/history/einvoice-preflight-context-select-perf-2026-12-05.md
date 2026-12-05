# einvoice-preflight: the official-rules engine stops asking for elements the invoice does not have (2026-12-05)

Perf track. The engine is `plain-schematron.mjs`, which runs the official
EN 16931, XRechnung, Peppol, CIUS and BR-FR Schematron rules in plain
JavaScript (fontoxpath). The same file runs in three places: the free page
(`official-browser.mjs`, in the visitor's browser), the paid edition's hosted
checker (`ventures/einvoice-pro/apps/einvoice-preflight`, ported in the same
PR) and every test that checks a page's claims against the official rules.

## Reading

`python3 platform/ci/ci_profile.py --runs 600 --top 20` (2026-12-05, 600 runs
from 12:15 to 16:06 UTC): `einvoice-preflight CI / browser-test`, step
`node --test`, median 98 s per run, the largest single step an agent may
change after the shared `ventures tests` job.

Locally (4 cores, Node 22.23, slimdom 4.3.5 + fontoxpath 3.34.0 installed as
the workflow does), `node --test` in `ventures/einvoice-preflight`:
**100.9 s** wall, 2,919 tests (2,902 pass, 17 skip).

Timing each of the 297 test files alone (`xargs -P4`) put the bench pages on
top: `facture-electronique-expert-comptable.test.mjs` 12.3 s,
`peppol-readiness` 7.9 s, `br-fr` 7.1 s, `facture-peppol-belgique` 7.0 s,
`extended-base` 6.9 s. Their tests take milliseconds; the time is the
module-level bench run, each case through the official rules.

## Where the time went

A CPU profile of `expert-comptable-bench.mjs`'s `gather()` (10.0 s): 8.9 s in
`runRules`, nearly all inside fontoxpath. Timing each fontoxpath call (a
wrapper around the module passed to `createPlainRunner`) over the 30 shipped
examples, three passes: 10.1 s total, of which **5.0 s choosing context
nodes** (12,606 `evaluateXPathToNodes` calls) and 4.8 s on assertions
(67,191 calls).

Each rule's context is an XSLT pattern, selected as `//(context)`: the
context expression evaluated from every node of the document. Over four UBL
rule sets and the UBL fixtures, **90 % of context time (11.7 of 12.9 s) went
to contexts that came back empty**, most of them naming an element the
invoice does not contain at all (`cac:AdditionalDocumentReference`,
`cac:InvoicePeriod`, the CreditNote half of every Invoice/CreditNote union).
The worst single contexts were XRechnung's
`(/ubl:Invoice | /cn:CreditNote)[...]`: absolute, so `//(...)` re-ran the
whole absolute expression once per node of the document.

## The change (`plain-schematron.mjs`, both editions)

1. **An all-absolute union is evaluated once.** `contextSelect()` returns
   the context itself when every top-level union branch is absolute (starts
   with `/`, or is a bracketed union of absolute paths followed by
   predicates or more steps). `//(/a)` selects the same nodes as `/a`.
2. **Branches naming an absent element are left out.** `contextNames()`
   reads, per top-level union branch, the prefixed element names of the
   leading steps before the first predicate or bracket. One walk of the
   document collects every element's expanded name. A branch whose leading
   steps name an absent element selects nothing and evaluates none of its
   predicates, so it is dropped from the select expression; when no branch
   is left the rule is not asked at all.
3. **Errors stay what they were.** Dropping a branch could hide a static
   error it holds (an unknown function, an unbound prefix), which used to
   make the rule "skipped". So a context is shortened only after
   `compiles()` has evaluated its full expression once against an empty
   document (cached per rule set). An unbound prefix is never treated as a
   name to look for. Predicates on present elements are still evaluated,
   so a cast failure there is still reported (`castFailed`, XML-VALUE-01).
4. `createPlainRunner({ contextShortcuts: false })` keeps the old
   selection, for the before/after comparison and the test that pins it.

## Verification

- **Old against new on every call the suite makes.** For one run of the
  whole suite, `plain-node.mjs` was temporarily wired to run each document
  through both the old engine (from `HEAD`) and the new one and throw on any
  difference (`util.isDeepStrictEqual` on the full result: status, sets,
  findings, skipped, castFailed). All 2,919 tests passed; no mismatch. (The
  wiring was confirmed live: `gather()` alone made 74 compared runs.)
- Every `.xml` in the venture (133 files) through both engines, with and
  without the French profile: 266 runs, 0 differences.
- Over 6 rule sets x 37 UBL/CII fixtures, the new select expressions
  returned the same node arrays (identity, in order) as `//(context)` for all
  156,806 context evaluations, errors included.
- New `context-select.test.mjs` (both editions): the parser on edge cases
  (`||`, a top-level `and`, wildcards, function calls, axes, attributes),
  dropped branches, a static error still skipped, a cast failure on a
  present element still reported, an unbound prefix still skipped, and six
  documents' full reports identical with and without the shortcuts.

## After

Whole suites, same container, before (a worktree at `origin/main`) and after
run alternately:

| suite | before | after |
|---|---:|---:|
| `ventures/einvoice-preflight`, `node --test` (CI `browser-test`), pair 1 | 105.2 s | 79.6 s |
| same, pair 2 | 102.6 s | 77.6 s |
| first reading (separate runs) | 100.9 s | 76.6 s |
| `einvoice-pro/apps/einvoice-preflight`, `node --test --test-concurrency=4 *.test.mjs` (CI "Checker suite") | 30.2 s | 27.6 s |

About **-24 %** on the free edition's suite (the bench pages that run the
official rules dominate it), -9 % on the paid edition's checker suite (fewer
bench pages). Test counts are unchanged except the four new tests; every
run passed. On the engine alone, the 30 examples x 3
passes: context selection 5.0 s -> 2.65 s, assertions unchanged (67,191
calls before and after, which also says the same nodes were visited).

## Not changed, ranked for the next run

1. **Assertions** are now the larger half (~4.8 s of the examples' 8 s).
   Many rules' tests repeat the same sub-expressions per node; caching would
   need per-expression purity analysis. Measure first.
2. **Relative contexts on present elements**, e.g. the BR-CO-* amount
   union `//(cbc:Amount | cbc:BaseAmount | ...)`: still one traversal per rule
   (the top remaining context, ~190 ms over the examples). An element-name
   index could seed `//p:N` steps directly, at the cost of a second path for
   fontoxpath's document-order and dedup semantics.
3. **Cross-file duplicate work**: `expert-comptable-bench.mjs` re-runs five
   other benches' whole tables (74 rows) to show 42; each of those benches'
   own tests runs the same tables in another process. Computing only the
   picked rows needs each bench to expose per-case runs.
4. `rules` contexts with a leading wildcard step (`//*[ends-with(name(), ...)]`)
   cannot be pruned by name.
