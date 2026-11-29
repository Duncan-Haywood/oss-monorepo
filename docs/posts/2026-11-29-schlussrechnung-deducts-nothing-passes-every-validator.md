---
title: "A Schlussrechnung that deducts nothing passes every e-invoice validator"
seo_title: "Schlussrechnung als E-Rechnung: Abschläge abgezogen? Kein Validator prüft es"
date: 2026-11-29
tags: [for-customers, einvoice-preflight, e-invoicing, xrechnung, zugferd, germany, construction, accountants]
description: "Measured: a final construction invoice (877) that bills the whole job again, or deducts the progress invoices net instead of gross, passes EN 16931, KoSIT and Peppol. How to catch it."
---

From 2027 a German construction firm above €800,000 prior-year turnover
sends its invoices to business customers as e-invoices, and from 2028
everyone does ([BMF FAQ](https://www.bundesfinanzministerium.de/Content/DE/FAQ/e-rechnung.html)).
For a builder, that means the whole billing cycle of a job goes through a
validator: the progress invoices (Abschlagsrechnung, type code 875) and the
final invoice (Schlussrechnung, 877) that settles them.

## What the validators see, and what they cannot

We wrote one job as real XRechnung files: two progress invoices of 20,000
and 15,000 euro net at 19 % (23,800.00 and 17,850.00 gross), then a final
invoice over the whole 50,000 net, and checked each version of the final
invoice against the official EN 16931 and KoSIT rules
([the measurement and its tables](https://marisstella.app/einvoice-preflight/abschlagsrechnung-e-rechnung.html)):

| Final invoice | Paid in advance (BT-113) | Amount due | Official rules |
|---|---|---|---|
| deducts both progress invoices, gross | 41,650.00 | 17,850.00 | pass |
| deducts them as minus lines, net with 19 % VAT | 0.00 | 17,850.00 | pass |
| deducts nothing: the whole job billed again | 0.00 | 59,500.00 | **pass** |
| deducts them net only | 35,000.00 | 24,500.00 | **pass** |
| enters the prepayment but does not lower the amount due | 41,650.00 | 59,500.00 | rejected (BR-CO-16) |

The rules check that a file agrees with itself: amount due is the gross
total minus what was paid in advance. Whether the progress invoices were
deducted at all, and at gross, is a question about *other* files, and no
rule set reads two files. So a final invoice asking for 41,650 euro too
much, or 6,650 euro too much, goes through. Naming the progress invoices in
BT-25 is not required anywhere either.

## Catching it: read the job's invoices together

The paid e-invoice workspace we are building for accountants now does
this. Upload a job's progress invoices together with its final invoice,
and after each file's own check the final invoice is read against the
others:

- it deducts nothing, while the progress invoices in the batch billed
  41,650.00 euro;
- it deducts 35,000.00, their net amount; gross is 41,650.00, so 6,650.00
  too much is still asked for;
- it deducts some other amount (both figures and the difference, since a
  short payment or a cash discount can explain one);
- it names a progress invoice that was not uploaded, or one was uploaded
  and not named;
- or the deduction matches, as paid in advance or as minus lines.

These are warnings for the accountant to judge, never a "fail": each file's
own verdict stays the official rules'. The arithmetic runs on the amounts
in the files (BT-109, BT-112, BT-113, BT-115 and the line amounts), with no
AI involved. How the progress payments and their VAT must be shown on a
final invoice is § 14 (5) UStG; which form fits a given client is a
question for their tax adviser, not for a checker.

The workspace is not on sale yet. The free checker and the invoice creator,
which writes 875, 876 and 877 with every BT-25 reference, are at
[marisstella.app/einvoice-preflight](https://marisstella.app/einvoice-preflight/);
early access for accountants is at
[marisstella.app/industries/eu-e-invoicing](https://marisstella.app/industries/eu-e-invoicing/).

*Invented job, real files and real rule sets. Not tax or legal advice.*
