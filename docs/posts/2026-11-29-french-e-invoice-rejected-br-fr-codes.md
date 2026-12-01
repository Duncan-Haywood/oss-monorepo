---
title: "Your French e-invoice was rejected with a BR-FR code: what 13 of them check, and two they let through"
seo_title: "BR-FR-05, BR-FR-08, BR-FR-12, BR-FR-21: French e-invoice rejections"
date: 2026-11-29
tags: [for-customers, einvoice-preflight, e-invoicing, factur-x, france, accountants]
description: "Thirteen of France's BR-FR rules explained in French and English from FNFE-MPE's own tests, with what each lets through, checked on FNFE's example invoice."
---

Since 1 September 2026 every French business must be able to receive
e-invoices through an approved platform (plateforme agréée), and large
companies and ETIs must issue them. Each platform checks every invoice
against FNFE-MPE's BR-FR rules. A rejection quotes a code such as
`BR-FR-12_BT-49` and one line of French. Until today the free checker had
[one long table](https://marisstella.app/einvoice-preflight/br-fr-error-codes.html)
of all 195 codes, with an English translation, but no page per code.

There are now 13 pages, in French and English, for the rules that ask for
things EN 16931 alone does not require:

| Code | What it rejects |
|---|---|
| [BR-FR-01](https://marisstella.app/einvoice-preflight/rules/fr/br-fr-01.html), [-02](https://marisstella.app/einvoice-preflight/rules/fr/br-fr-02.html) | an invoice number over 35 characters, or with anything but letters, digits and `+ - _ /` |
| [BR-FR-04](https://marisstella.app/einvoice-preflight/rules/fr/br-fr-04.html) | a document type code outside France's 16 |
| [BR-FR-05](https://marisstella.app/einvoice-preflight/rules/fr/br-fr-05.html) | a missing PMT, PMD or AAB note (recovery fee, late penalties, discount) |
| [BR-FR-08](https://marisstella.app/einvoice-preflight/rules/fr/br-fr-08.html) | no billing framework (cadre de facturation, BT-23), or one not on the list |
| [BR-FR-10](https://marisstella.app/einvoice-preflight/rules/fr/br-fr-10.html), [-11](https://marisstella.app/einvoice-preflight/rules/fr/br-fr-11.html) | no 9-digit seller SIREN; no buyer SIREN on an invoice marked B2B |
| [BR-FR-12](https://marisstella.app/einvoice-preflight/rules/fr/br-fr-12.html), [-13](https://marisstella.app/einvoice-preflight/rules/fr/br-fr-13.html), [-21](https://marisstella.app/einvoice-preflight/rules/fr/br-fr-21.html) | no buyer or seller electronic address; a B2B buyer address that is not scheme 0225 and does not start with the buyer's SIREN |
| [BR-FR-CO-04](https://marisstella.app/einvoice-preflight/rules/fr/br-fr-co-04.html), [-CO-05](https://marisstella.app/einvoice-preflight/rules/fr/br-fr-co-05.html), [-CO-07](https://marisstella.app/einvoice-preflight/rules/fr/br-fr-co-07.html) | a corrected invoice without exactly one earlier invoice; a credit note without the invoice it credits and its date; a due date before the invoice date |

Each page quotes FNFE's French messages for UBL and CII, says what the rule
checks, the usual causes and how to fix it, and gives a corrected XML
snippet. The checker now links a BR-FR finding straight to its page.

## How the pages were checked

Each explanation was written from the rule's test expression in FNFE's
Schematron (version 1.4.0.04), not from its message. Then FNFE's own
example invoice was put through the official rules with one thing changed
at a time, 24 changes in all. The page's claims had to match what fired. Two
of the first drafts did not:

- **BR-FR-21 passes a SIRET.** The rule asks that the buyer's address
  "start with" the SIREN. A 14-digit SIRET starts with the SIREN, so a buyer
  address set to the SIRET under scheme 0225 passes. The first draft listed
  it as a cause of the error, and it is not one.
- **BR-FR-21 passes when the buyer's SIREN is missing.** Every string starts
  with an empty one. On a B2B invoice the missing SIREN is caught by
  BR-FR-11 instead, so the invoice is still rejected, but under the other
  code.

One more: a due date earlier than the invoice date is allowed on an
invoice that was already paid (framework B2, S2 or M2). Switching to S2
then brings in BR-FR-CO-09, which asks for a prepaid amount equal to the
total and nothing left to pay. The BR-FR-CO-07 page says so.

Fifteen of those cases, both surprises among them, are now a test. If a later FNFE release changes what fires,
the test fails before a page goes wrong.

## Credit notes (avoirs): what got rejected, and what passed

Two of those codes, BR-FR-CO-04 and BR-FR-CO-05, are about corrections, so
we measured them on their own. We took the creator's French example credit
note (one hour of training billed twice, 144.00 euros including VAT, citing
invoice `F-2026-0101` of 2 November 2026) and broke one thing per file:
the type code, the reference to the original invoice, or the sign of the
amounts. That gave fourteen files, eleven in CII (the XML inside a
Factur-X) and three in UBL
([Avoir et facture électronique](https://marisstella.app/einvoice-preflight/avoir-facture-electronique.html),
in French, with the full table).

- **Rejected:** a credit note with no reference, *or with the number but
  not the date* of the original invoice (BR-FR-CO-05); a corrective invoice
  (384) with no reference (BR-FR-CO-04); a debit note (383), which is not
  on France's list (BR-FR-04).
- **Passed every rule:** a credit note with negative amounts, which tells
  the customer the opposite of what was meant, and a negative invoice (380)
  that cites no invoice at all. French tax doctrine still asks a credit
  note or a corrective invoice to "faire référence de manière explicite à
  la facture initiale (numéro et date de la facture)"
  ([BOI-TVA-DECLA-30-20-20-20](https://bofip.impots.gouv.fr/bofip/142-PGP.html/identifiant%3DBOI-TVA-DECLA-30-20-20-20-20190925), § 220).

The measurement also found gaps in our own checker. Its built-in checks
did not flag the missing date or the 384 with no reference; only the
official rules did. It now flags them as `FR-011` and `FR-012`. It also
wrongly flagged a valid self-billed credit note (261) in CII as a
type mismatch, because the CII reader treated only 381 as a credit note.
That is fixed in the free checker and in the paid copy.

## What the rules do not see

These rules check the form, not whether it is the right choice. Nothing
tells you that a supply-and-fit job coded B1 should have been M1, or that
the SIREN on the invoice is the right company's. The pages say what makes
the file pass. They do not say which VAT treatment applies; that is a
question for your accountant.

## Which platform checks your invoice? (added 2026-12-01)

The rules above are applied by your plateforme agréée, so the first
question is which one. The DGFiP publishes the list. We counted the
spreadsheet behind it on 1 December 2026 (page modified 23 November):
159 operators have passed every condition, interoperability tests
included; 116 have a French address and 43 are based abroad (8 in Germany, 6 each
in Italy and Spain, 5 in Belgium). 147 of them had their
registration number by 1 September 2026, most in two waves (58 in
December 2025, 46 in January 2026); 12 more have joined since. A second
list, of complete files still waiting for their interoperability tests,
would not download, so it is not in these numbers.
[Plateformes agréées : la liste officielle comptée](https://marisstella.app/einvoice-preflight/plateforme-agreee-facture-electronique.html)
gives the counts by month, what a platform does in the DGFiP's own
words, how it differs from a "solution compatible", and what to ask one
before choosing. We do not rank operators or copy the list; the page
links to it.

## Rejetée (213) or refusée (210): the reason codes, run through FNFE's rules (added 2026-12-01)

A BR-FR code is what a platform's validator says about the file. The
answer you actually get back is a life-cycle status: 213 Rejetée from a
platform, or 210 Refusée, 207 En litige and the rest from the buyer, each
carrying a reason code such as `DOUBLON`. FNFE-MPE's BR-FR-CDV rules list
51 reason codes and say which ones each status accepts. Rather than copy
those lists by hand, we took FNFE's own example 213 message, swapped in
every code with every status that has its own list (51 × 9 = 459 runs)
and ran the official rules. What came out:

- **A platform does not reject for a VAT rate.** `TX_TVA_ERR` is accepted
  only with 210, 207 and the public-sector refusal. A 213 carries one of
  12 codes: amounts, calculations, duplicates, the address, and seven
  `REJ_…` codes of the platform's own checks.
- **`CONTACT_ACHTR` is accepted by no status.** It is in the general list
  and named in the message of the public-sector refusal rule, which lists
  21 codes, but that rule's test accepts only 20 and leaves it out. A
  public-sector refusal sent with it fails the rule that says it is allowed.
- **Few codes have a published label.** FNFE's examples label two
  (`DOUBLON`, `TX_TVA_ERR`). For 21 more we used the labels OVHcloud's
  help page gives from annex A of AFNOR XP Z12-012. For the rest, the
  `REJ_…` codes included, we found no label in the sources we read and
  left the cell empty.

[Facture électronique rejetée ou refusée](https://marisstella.app/einvoice-preflight/facture-electronique-rejetee-refusee.html)
(in French) has the full table. For each code it also says whether a check
of the file can catch it before sending: calculation errors yes, the
address and identifiers only in form, duplicates and order disputes not
at all. A test ties the table to FNFE's rule file, so a new FNFE release
that changes a list fails the build before the page goes stale. We have
not compared these lists with a real platform's messages.

Check a file against the French rules for free, in the browser, with
nothing uploaded:
[Vérifier une facture électronique](https://marisstella.app/einvoice-preflight/verifier-facture-electronique.html).
A paid service for accountants and invoicing teams, with every failed rule
explained and a corrected file proposed, is in development. Nothing is on
sale yet: [early access](https://marisstella.app/industries/eu-e-invoicing/).
