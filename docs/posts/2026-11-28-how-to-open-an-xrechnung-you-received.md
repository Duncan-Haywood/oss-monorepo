---
title: "You received an XRechnung and it opens as code: how to read it"
seo_title: "How to open an XRechnung (XML invoice) you received, free"
date: 2026-11-28
tags: [for-customers, einvoice-preflight, e-invoicing, xrechnung, zugferd, factur-x, germany, france, accountants]
description: "An XRechnung is XML with no page. How to read one you received, field by field, and create one when you must send it, with free browser tools."
---

Since 1 January 2025 every business in Germany must be able to *receive*
e-invoices; issuing them becomes mandatory from 2027 for businesses above
€800,000 prior-year turnover and from 2028 for everyone
([BMF FAQ](https://www.bundesfinanzministerium.de/Content/DE/FAQ/e-rechnung.html)).
So the first e-invoice most small firms meet is one a supplier sends them.
If it is an **XRechnung**, there is no page to look at: it is an XML file,
and a double-click shows angle brackets.

## Two ways to read it, both free

- **The tax administration's viewer.** The BMF names the free
  E-Rechnungsviewer in the ELSTER portal (`e-rechnung.elster.de`) as one way
  to display an XRechnung.
- **Our viewer:** [XRechnung anzeigen](https://duncan-haywood.github.io/oss-monorepo/einvoice-preflight/xrechnung-anzeigen.html)
  (German). Drop the XML, or a ZUGFeRD / Factur-X PDF, and it shows the
  invoice as a page. The file is read by JavaScript in your browser and not
  sent anywhere; no account. Its "Ansicht drucken" button
  prints the invoice; the print dialog can also save it as a PDF.

The printout does not replace the file. Keep the XML you received and ask
your tax adviser how to archive it.

## What you see, and what the field numbers mean

XRechnung and ZUGFeRD both follow the European standard EN 16931, which
numbers every field as a *business term*. Error messages, check reports and
suppliers' support desks name fields by these numbers, so the ones a
receiver meets most are worth knowing:

| Field | Term | What it is |
|---|---|---|
| Invoice number | BT-1 | the supplier's number for this invoice |
| Buyer reference / Leitweg-ID | BT-10 | your reference; for German public bodies, the Leitweg-ID |
| Seller VAT ID | BT-31 | the supplier's USt-IdNr. |
| Payment means | BT-81 | a code: 58 is a SEPA transfer, 59 a SEPA direct debit |
| IBAN | BT-84 | where to pay |
| VAT category | BT-118 | a code: S standard or reduced rate, AE reverse charge, K intra-EU supply |
| Amount due | BT-115 | what is left to pay after any prepayment |

The viewer shows the document type, the payment means and the VAT
category in words rather than as bare codes, and names the format the file
says it follows (XRechnung, Peppol, EN 16931).

The sample XRechnung bundled with the checker (two VAT rates and a part
payment) states 350.00 net, 38.00 VAT at 19% and 10.50 at 7%, 398.50
gross, 98.50 already paid and **300.00 due by 23.09.2026** by SEPA transfer;
the viewer shows those figures as the file states them.

## What it does not do

It is a display, not a check. Amounts appear exactly as the file states
them and nothing is recomputed. If you want to know whether the totals add
up and the file meets the XRechnung rules before you pay or book it, the
page's "Diese Rechnung prüfen" button opens our free checker with the
XRechnung rules selected
([what it checks](https://duncan-haywood.github.io/oss-monorepo/einvoice-preflight/e-rechnung-pruefen.html)).

It reads UBL and CII invoices under EN 16931: XRechnung, Peppol BIS Billing,
ZUGFeRD from 2.0 and Factur-X. It does not read ZUGFeRD 1.0 or national
formats such as Italy's FatturaPA, and says so when given one.

## In France: the same viewer, in French

France's turn came on 1 September 2026: since then every business
established in France must be able to receive e-invoices, through a
certified platform (*plateforme agréée*) it chooses
([impots.gouv.fr](https://www.impots.gouv.fr/professionnel/je-decouvre-la-facturation-electronique)).
Most platforms show the invoices they receive, so the viewer is for the
times you have only the file: an XML exported from a platform or an
accounting program, a Factur-X a foreign supplier emailed, or an invoice a
client or an accounting firm forwards.

[Visualiser une facture électronique](https://duncan-haywood.github.io/oss-monorepo/einvoice-preflight/visualiser-facture-electronique.html)
(added 2026-11-29) is the German viewer's French twin: the same readers and
the same page, with French words and French number and date formats
(1 716,00 EUR, 02/11/2026). It also shows what French invoices carry and
German ones mostly do not:

- the seller's and buyer's **SIREN** (or SIRET), named as such when the file
  gives the identifier with its scheme (ICD 0002 or 0009);
- the **billing framework** (*cadre de facturation*, BT-23) in words for the
  nine codes our French creator writes (S1 "prestation de services", B4
  "livraison de biens, facture définitive après acompte"), and as written for
  the other eleven codes the BR-FR rules allow;
- the **coded notes** the French rules require, with their subject named:
  late-payment penalties (PMD), the €40 recovery fee (PMT) and early-payment
  discount (AAB).

Its "Voir un exemple" button builds the French creator's services invoice in
the browser and shows it. We read all six French creator examples (services,
goods at two rates, a micro-entrepreneur, construction reverse charge, an
intra-EU supply, a credit note), each as CII and as UBL, back through the
viewer in its test: all twelve show the SIREN, the framework and the net
à payer, and none shows a German word. Its "Vérifier cette facture" button
opens the checker with the French BR-FR rules ticked.

The same limits apply: it displays the file and recomputes nothing, and the
printout is a reading aid, not the invoice.

## When it is your turn to send one

From 2027 (2028 for smaller firms) the same file goes the other way: you
send it. The free creator now has a German form,
[XRechnung erstellen](https://duncan-haywood.github.io/oss-monorepo/einvoice-preflight/xrechnung-erstellen.html)
(added 2026-11-29): fill it in, and download an XRechnung as UBL or CII
XML, or a ZUGFeRD PDF that shows a page and carries the XML. Like the
viewer it runs in your browser, with no account and no upload. It starts
from six worked examples, so you do not begin from a blank form: an
invoice at 19% and 7%, one to a public body with a Leitweg-ID, a
Kleinunternehmer invoice (§ 19 UStG), construction work under reverse
charge (§ 13b UStG), an intra-EU supply to Austria and a correcting credit
note.

We wrote each example in all three formats and ran the 18 files through the
official rules, the EN 16931 Schematron and KoSIT's XRechnung Schematron
v2.6.0. All 18 pass now, but the first run did not. The intra-EU supply
failed in every format, on BR-DE-10 and BR-DE-11: XRechnung wants the city
and post code of the deliver-to address, and the creator had written only
the country. Our own built-in checks had not caught it; the official ones
did. The creator now uses the buyer's address when the goods go to the
buyer's country, and warns when they go somewhere else. The same run found
a gap on the other side: the official Schematron does not flag an invoice
with no electronic address for the seller or the buyer (BT-34, BT-49),
although XRechnung 3.0 asks for both. The form warns about it, and a
receiver may still reject the file.

Two things the creator leaves to you: whether § 13b or § 19 really applies
to a sale (ask your tax adviser), and sending and archiving the file.

## For accountants

A paid service for accounting firms, checking many clients' invoices at
once, explaining each broken rule in German, is being built. Nothing is on sale yet.

*Not legal or tax advice. Dates and thresholds as stated in the BMF FAQ
above; check its current wording.*
