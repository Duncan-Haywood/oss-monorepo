---
kind: note
date: 2026-12-04
---
# Red team 2026-12-04: a HUF credit note rounded the wrong way (einvoice-preflight, bet #3)

**What happened.** Hungarian VAT is stated in whole forints, so `checks.mjs` accepts a HUF tax
total rounded to the unit (`wholeUnitTaxAgrees`). It rounded with `Math.round`, which takes
x.5 up but -x.5 *toward zero*: `Math.round(-283.5)` is -283. Everywhere else the checker rounds
half away from zero (`roundHalfUpToCents`). So for one line of 1,050 HUF at 27 % (283.50 VAT):

| invoice | stated tax | before | after |
|---|---|---|---|
| invoice, +1,050 | 284 | passes | passes |
| invoice, +1,050 | 283 | INV-018 | INV-018 |
| credit note, -1,050 | -284 | **INV-018 (false error)** | passes |
| credit note, -1,050 | -283 | **passes** | INV-018 |

A credit note that mirrors an accepted invoice line for line got a blocking error, and the
inconsistent one passed. The same helper feeds `repair-ubl.mjs` and `repair-cii.mjs`, and the
paid edition's copy (`ventures/einvoice-pro/apps/einvoice-preflight/checks.mjs`) had the same
line. Both are fixed (`sign * Math.round(Math.abs(expected))`); positive invoices are unchanged.

**Guard.** Both `checks.test.mjs` suites now sweep 2,000 half-cent and half-unit ties and assert
that `roundHalfUpToCents` and `wholeUnitTaxAgrees` give a negative amount the mirror of the
positive one. The pro test failed 2 tests on the old code; the free one failed 1.

**Mutants.** 8 seeded in `checks.mjs`, 6 caught (75 %). `n = index - 1` (the "Line 1" in every
line finding) escaped: no test read a line number. Now covered. The other escape, `||` to `&&` in
the tax representative's empty-VAT guard, is equivalent: `inspectPartyVat` returns nothing for
`null` and `""`, so the guard is redundant.

**For the next run.** `Math.round(n * 100)` on signed amounts appears in about 15 einvoice
modules (`taxcurrency.mjs`, `hungary-nav.mjs` `cents`, `verifactu.mjs`, `flux10.mjs`,
`nfe-rtc-events.mjs`, ...). Most read values that already have two decimals, where no half-cent
tie occurs, so I left them alone. One that rounds a computed product (`dsf.mjs:92`,
`nfse.mjs:171`, `abrasf.mjs:179`) on a negative base would show the same asymmetry. The Python CLI
has no whole-forint rule at all, so it reports INV-018 on any HUF invoice rounded to the unit. That
parity gap is not yet listed in `checks.mjs`'s header.
