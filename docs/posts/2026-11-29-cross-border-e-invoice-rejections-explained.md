---
title: "E-invoice rejected for a missing VAT number, delivery country or wrong document code: what the rule checks"
seo_title: "BR-IC-12, BR-AE-02, BR-S-02, BR-CL-01: e-invoice errors explained"
date: 2026-11-29
tags: [for-customers, einvoice-preflight, e-invoicing, xrechnung, peppol, factur-x, accountants]
description: "EN 16931 rules explained in four languages from the official tests: cross-border, reverse-charge and credit-note rules, and since 30 Nov the mandatory fields."
---

When a portal, a Peppol access point or a customer's system refuses an
e-invoice, it usually quotes a rule id such as `BR-IC-12` and one line of
official English. The free checker's
[rule pages](https://duncan-haywood.github.io/oss-monorepo/einvoice-preflight/rules/) explain each
one: what it checks, the usual causes, how to fix it, and a corrected UBL
(often also CII) snippet, in English, German, French and Dutch. Fifteen
EN 16931 rules were added today, for 89 rules in all, and the checker now
links every official finding that has a page straight to it.

The new ones were picked for the invoices small businesses get wrong once
they sell across a border, switch a line to reverse charge or send a credit
note. Each explanation was written from the rule's own test in the compiled
official rules (EN 16931 validation-1.3.17), not only its message, and
reading the tests turned up a few things the messages do not say.

## Five things the tests say that the messages don't

- **A tax number is enough for a standard-rated invoice, not for an
  intra-community supply.** `BR-S-02` accepts the seller's VAT number
  (BT-31), tax registration number (BT-32, for example a German
  Steuernummer) or tax representative (BT-63). `BR-IC-02`, for category K,
  accepts only VAT numbers: the seller's or representative's, and the
  buyer's (BT-48). A seller who writes only a Steuernummer passes the first
  and fails the second.
- **The delivery country must be written even when it is the buyer's
  country.** `BR-IC-12` reads only the deliver-to address (BT-80), never the
  buyer's. And in an XRechnung, a deliver-to address with only a country
  then fails `BR-DE-10` and `BR-DE-11` (city and post code), which is what
  our own invoice creator got wrong until
  [yesterday's fix](2026-11-28-how-to-open-an-xrechnung-you-received.md).
- **A UBL credit note is its own document.** `BR-CL-01` allows code 381 in a
  UBL `CreditNote` but not in a UBL `Invoice`; CII has one list for both.
  Sending a credit note as an Invoice with 381 fails.
- **A reverse-charge line needs a written 0.** `BR-AE-05` (and `BR-IC-05`
  for K) compares the rate to zero; in UBL a line with no rate at all fails
  too.
- **An empty IBAN fails, a missing one does not (here).** `BR-50` fires only
  when a credit-transfer account element is present but empty. An invoice
  with no account at all passes it; XRechnung's own rules catch that case
  separately.

None of this is tax advice: the pages say what a rule checks and how a file
passes it, never which VAT category applies to a sale.

## The fifteen

`BR-16` (no invoice line), `BR-CO-04` (a line with no VAT category),
`BR-CO-18` (no VAT breakdown), `BR-S-02`, `BR-S-05` (standard rate of zero),
`BR-AE-02`, `BR-AE-05`, `BR-IC-02`, `BR-IC-11` (no delivery date or period),
`BR-IC-12`, `BR-E-01` (exactly one exempt breakdown), `BR-50`, `BR-CL-01`,
`BR-CO-03` (tax point date and its code together) and `BR-CO-19` (an empty
invoicing period).

## What we did not check

The corrected snippets were checked by hand against each rule's test in both
syntaxes, not run through the official engine in this session (it needs two
npm packages the session could not install). The German, French and Dutch
text was written by an agent and has not been read by a native speaker. The
choice of rules is our judgement of common failures, not a measured ranking.

## Update, 2026-11-30: the mandatory fields

Twenty-one more pages, in all four languages, for the rules that say a
required field is there: `BR-01` to `BR-15` (specification id, invoice
number, issue date, type code, currency, the seller's and buyer's name,
address and country, and the four totals) and `BR-21` to `BR-26` (each
line's number, quantity, unit code, net amount, item name and net price).
That makes 81 EN 16931 and Peppol rules with a page. This time every claim
was run through the official rules: a test takes each field out of a clean
UBL or CII invoice and asserts exactly which rules fire, and that the
corrected snippet makes the file clean again. What that turned up:

- **A trading name is not the seller's name.** In UBL, `BR-06` and `BR-07`
  read only `cac:PartyLegalEntity/cbc:RegistrationName`. An invoice that
  names both parties in `cac:PartyName` still fails both.
- **One missing address, one or two errors.** Without the seller's address
  a UBL file draws `BR-08` alone; a CII file draws `BR-08` and `BR-09`,
  because CII checks the country from the document root. The same holds
  for the buyer (`BR-10`, `BR-11`).
- **A CII date needs its format code.** `BR-03` counts only a
  `udt:DateTimeString` with `format="102"`; the date itself can be there
  and still fail.
- **A missing total breaks two rules, a missing totals group only one.**
  Leaving out the amount due fails `BR-15` and the sum rule `BR-CO-16`.
  Leaving out the whole `cac:LegalMonetaryTotal` fails none of `BR-12` to
  `BR-15`, since they run inside it; the validator reports `BR-CO-15` and a
  schema error instead.
- **Line rules come in pairs.** A line with no quantity fails `BR-22` and
  `BR-23` (the unit), one with no price fails `BR-26` and `BR-27`, and one
  with no net amount fails `BR-24`, `BR-CO-10` and the VAT breakdown check
  `BR-S-08`.

The same limits apply: the translations are unreviewed by native speakers,
and the pages say how a file passes a rule, not which VAT treatment fits a
sale.

Try it: drop an invoice into the
[checker](https://duncan-haywood.github.io/oss-monorepo/einvoice-preflight/), tick "Also run the
official EN 16931 Schematron", and each official finding links to its page.
It runs in the browser; the file stays on your machine.
