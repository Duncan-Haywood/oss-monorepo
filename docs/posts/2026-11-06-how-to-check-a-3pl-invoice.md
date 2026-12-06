---
title: "How do you check a 3PL invoice for overcharges?"
seo_title: "How to check a 3PL invoice for overcharges: five steps"
date: 2026-11-06
tags: [3pl-invoice-audit-checker, seo, logistics]
description: "Five steps for checking a 3PL bill: match the rate card, compare quantities with your records, find repeats, test minimums and surcharges, dispute in writing."
---

The 3PL Invoice Audit Checker had one page besides the tool, a comparison with doing it in a spreadsheet. Nobody searches for that. They search for how to check a 3PL invoice.

It now has a guide that answers the question in five steps: map every line to a rate-card fee, compare each quantity with your own records, look for repeats, test the account minimum and the surcharge base, then dispute in writing. The step most reviews skip is the second, because it needs the order export and inventory snapshots rather than the invoice alone.

The page carries a visible FAQ with matching `FAQPage` markup, is linked from the tool and listed in the sitemap and `llms.txt`. Its tests check the schema matches the visible answers and that it names no company. The amount-recoverable explanation is taken from the checker's own rules in `calc.mjs`, not from industry figures. Whether the page ranks or gets read is unmeasured.

## Update, 2026-12-02: three wrong totals fixed

The [2026-11-30 quality audit](../../portfolio/quality/audits/2026-11-30-3pl-invoice-audit-checker.json) found three ways the checker could hand you a dispute you would lose. All three are fixed, each with a test that fails on the old code:

- **Postage and freight were "recoverable".** A line such as `UPS Ground shipping labels, 3200, 8.40, 26880` has no rate-card fee behind it, so the checker counted all $26,880 as a charge to dispute. Those are carrier pass-through charges. They are now held for review with a note to check them against the carrier invoice or label manifest plus any contracted markup, and they no longer count toward the account minimum or the surcharge base.
- **Split lines were checked one at a time.** Receiving billed as two POs of 30 pallets against a receiving log of 40 flagged nothing, because each line alone was under 40. Quantities are now summed per fee in invoice order: the second line shows 20 pallets over, $130 at $6.50. Storage split by zone works the same way against one on-hand average, and each line's expected amount is its share, not the whole month's.
- **"Order handling fee" was read as the handling surcharge percent**, and with no percent in the rate card it came out 100% recoverable. It is now read as the per-order pick fee.

Validation messages also name the field you typed into ("Orders shipped cannot be negative") instead of an internal key. The worked example on the tool page gives the same $3,607.80 as before; none of its lines were affected. What is still not modelled: the carrier's own cost, so pass-through lines are held, not checked.
