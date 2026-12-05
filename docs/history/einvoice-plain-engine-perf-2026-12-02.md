# einvoice-preflight: the official-rules engine stops re-asking two kinds of expression (2026-12-02)

Perf track, version 0, slug `einvoice-plain-engine-perf`. Bet #3 (e-invoice
fix-and-explain): the free checker (`ventures/einvoice-preflight`) and the paid
edition's copy (`ventures/einvoice-pro/apps/einvoice-preflight`) run the official
Schematron rules through `plain-schematron.mjs` on fontoxpath, in the browser
(`official-browser.mjs`) and in Node (`plain-node.mjs`).

## Reading (before)

- `ci_profile.py --runs 600 --steps 25` (window 10:13 to 12:09 UTC):
  `einvoice-preflight CI / browser-test` "Run node --test", median **163 s**
  per job, the largest step of a for-profit product's own workflow.
- `suite_file_times.py einvoice-preflight --jobs 4`: 332 files, **433.7 s summed,
  138.1 s wall**. `rules/rules.test.mjs` alone 61.5 s, then
  `facture-electronique-expert-comptable` 20.9 s, `peppol-readiness` 12.3 s.
- A fontoxpath hook (wrap `evaluateXPathToNodes`/`ToBoolean`, sum time per
  expression) on `rules/rules.test.mjs`: 52.5 s of evaluation over 497,052 calls
  in 489 `runPlain` runs. One expression took **5.7 s over 902 calls**: a Peppol
  rule context.
- Per-expression time on single checks: on `examples/pt-invoice.xml`,
  `matches(.,'^(.{1,200})$')` took **53 % of the whole check** (237 ms per check over
  15 nodes).

## What was slow

1. **Absolute contexts asked at every node.** `runRules` turns a rule context that
   does not start with `/` into `//(context)`, so a relative pattern such as
   `cac:InvoiceLine` is found anywhere. KoSIT's XRechnung UBL and Peppol's UBL sets
   write some contexts as `(/ubl:Invoice[...] | /cn:CreditNote[...])/cac:Item`,
   which start with `(` but select from the root. Under `//( )` fontoxpath
   evaluated the whole absolute path once per node of the file (about 300 on a
   small invoice), 6 to 9 ms a rule, for the same answer each time.
2. **Bounded-repeat regexes.** fontoxpath compiles `.{1,200}` into one automaton
   state per count. A whole-string length test written as a regex cost 16 ms on a
   typical value and **77 ms on a 200-character one**; CIUS-PT has 54 of them
   (`.{1,200}`), 33 `.{1,50}` and others. `rewriteLongRepeat` already turned these
   into `string-length` tests, but only for bounds of 1000 and up (added
   2026-11-11 for the 6,826,666 bound that never finished).

## Change

- `absoluteContext(context)` (exported): true when every top-level `|` branch is
  an absolute path, or a bracketed group of such branches followed only by
  predicates and steps. Such a context is passed to fontoxpath as it is, not under
  `//( )`. `//(E)` is the union of E over every node; E selects the same nodes
  from any node of the document, so the union is E. 28 contexts across
  `xrechnung-ubl`, `peppol-ubl`, `peppol-next-ubl` and `extended-ctc-fr-ubl`
  qualify; ten relative ones (`(ubl:Invoice/cac:InvoiceLine|...)`, CIUS-FR and
  EXTENDED-CTC-FR) are left alone.
- `rewriteLongRepeat` rewrites every bound, not only those of 1000 and up. Both
  forms count code points in fontoxpath 3.34 as Saxon does (`"a😀b"` has
  `string-length` 3 and matches `.{1,3}`, not `.{1,2}`), and `.` excludes only
  `\n` and `\r`, which the rewrite tests for.

Both copies of the engine changed together (free edition and the paid edition's
port).

## Verification (same answers)

- **Findings byte-identical on 89 files**: every shipped example XML except
  FA(3) and FatturaPA (not Schematron) plus every fixture under 200 kB, run
  through the old and the new runner in one process and compared with
  `JSON.stringify` of the full result. 0 differences.
- New tests in `plain-schematron.test.mjs` pin both rewrites:
  `absoluteContext` cases that must and must not qualify; every qualifying
  context in every shipped rule set selects the same nodes alone as under
  `//( )` on five UBL invoices and credit notes; the rewritten length test
  decides 13 edge values (empty, astral character, `\n` and `\r` at the ends,
  no-break space, 199 to 201 characters) the same as the regex at six bounds.
  `official-good-cases.test.mjs` now expects `.{1,200}` rewritten.
- `run_venture_tests.py einvoice-preflight`: ok, 3400 tests (17 skipped, the
  usual "run build-schematron.mjs"). The paid edition's copy, as
  `einvoice-pro-ci.yml` runs it: `pro/*.test.mjs` 401 pass, the checker suite
  2551 pass, 0 fail, 17 skipped.

## After

Per check, old and new runner alternated in one process, 8 runs each, mean ms:

| file | rule sets | before | after |
|---|---|---:|---:|
| pt-invoice.xml | en16931 + cius-pt | 608 | 275 |
| peppol-credit-note.xml | en16931 + peppol | 347 | 183 |
| ubl-credit-note-with-defects.xml | en16931 + peppol | 266 | 155 |
| peppol-nl-credit-note.xml | en16931 + peppol | 244 | 157 |
| ubl-invoice.xml | en16931 + xrechnung | 177 | 131 |
| ubl-invoice-with-defects.xml | en16931 + xrechnung | 200 | 151 |
| cii-invoice.xml, PINT, ZATCA, CIUS-RO/HR, NLCIUS | | unchanged within noise | |

That is the wait a visitor (or an accountant's batch on the paid edition) has
after ticking "official rules" on a Peppol, XRechnung UBL or Portuguese invoice.

**The CI suite did not move**: `suite_file_times.py` after, the same command,
438.9 s summed and 138.5 s wall (before 433.7 s and 138.1 s; run-to-run noise on
this container is about 10 %). The suite's cost is elsewhere (below).

## Not changed, ranked for the next run

1. **Compiling the rule sets once per test process.** The first call of each
   expression parses and annotates it: 1.3 to 5.2 s per test file that loads the
   official rules (`extended-base` 5.2 s of 7.7 s, `br-fr` 3.9 s of 9.0 s). With
   one process per file, every such file pays it again. Running those files in
   fewer processes, or caching fontoxpath's compiled form, is the suite-wide
   lever; neither is a small change.
2. **`rules/rules.test.mjs` (61 s).** 489 checks, mostly EN 16931 base set only,
   about 120 µs per expression, flat (no expression over 3 % after this change).
   Splitting it into four files would shorten the tail of a run on idle cores
   but not the summed CPU, which is what a 4-core runner is bound by (433 s / 3
   workers is about the 138 s wall).
3. **`//(a | b | c)` relative contexts.** Rewriting to `(//a | //b | //c)` was
   measured: 1.3 ms either way, no gain.
4. Per-call floor: fontoxpath takes about 14 µs for a cached trivial
   expression; 1,100 to 1,500 calls a check is 15 to 20 ms of floor.
