---
title: "ZUGFeRD MINIMUM and BASIC WL are not e-invoices in Germany, and our checker now says so"
seo_title: "Is ZUGFeRD MINIMUM an e-invoice in Germany? No: BASIC WL neither"
date: 2026-11-26
tags: [for-customers, einvoice-preflight, e-invoicing, zugferd, factur-x, xrechnung, leitweg-id, gutschrift, pdf-a-3, credit-note, abschlagsrechnung, reverse-charge, construction, germany, france, accountants]
description: "The BMF counts XRechnung and ZUGFeRD from 2.0.1 as e-invoices except MINIMUM and BASIC WL. How to spot the profile, and what our checker reports."
---

Many German invoicing programs can export a ZUGFeRD PDF. Fewer of them say
which ZUGFeRD *profile* they export. In Germany the profile decides whether
the file counts as an e-invoice at all.

**The rule.** The Federal Ministry of Finance's e-invoice FAQ says that
XRechnung and ZUGFeRD from version 2.0.1 meet the requirements of an
e-invoice, *except the ZUGFeRD profiles MINIMUM and BASIC-WL*
([BMF, "Fragen und Antworten zur Einführung der obligatorischen E-Rechnung"](https://www.bundesfinanzministerium.de/Content/DE/FAQ/e-rechnung.html)).
We read that page through a search restricted to the BMF's site on
2026-11-24, not by opening it directly, so check the current wording there.
MINIMUM and BASIC WL carry header totals and no invoice lines, which is why
they fall short of EN 16931.

**How to tell which profile a file uses.** Inside the XML (the
`factur-x.xml` or `zugferd-invoice.xml` attached to the PDF), the guideline
identifier, business term BT-24, names it:

| BT-24 ends in | Profile | An e-invoice in Germany? |
|---|---|---|
| `:minimum` | MINIMUM | no |
| `:basicwl` | BASIC WL | no |
| `urn:cen.eu:en16931:2017` | EN 16931 (COMFORT) | yes |
| `…#conformant#urn:factur-x.eu:1p0:extended` | EXTENDED | yes |
| `…#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0` | XRECHNUNG | yes |

A plain PDF with no XML attached is not an e-invoice either. During the
transition periods (to the end of 2026, and of 2027 for issuers with
prior-year turnover of at most €800,000) another kind of invoice is still
allowed, but from 2028 every domestic B2B invoice must be an e-invoice.

**What changed in our checker.** The paid e-invoice workspace for
accountants (early access, not yet open) now reports rule `PRO-DE-001` when a
MINIMUM or BASIC WL file comes from a seller whose address is in Germany. It
also reports it when you chose the XRechnung rules. It reads the profile from
the parsed invoice, so a Factur-X PDF gets the same check as bare XML. The
explanation comes in German, French or English. The fix it suggests is to
export the invoice in the EN 16931, EXTENDED or XRECHNUNG profile. It does
not rewrite the file: a MINIMUM file has no lines, so there is nothing to
convert from.

The free [e-invoice preflight](https://marisstella.app/einvoice-preflight/)
does not apply this German rule. It accepts the missing lines in MINIMUM and
BASIC WL as part of those profiles' design.

**Why we wrote this now.** The product site's list of "what is checked"
already promised this check, but the check did not exist yet. On 2026-11-26
we compared that list line by line with the code. We built three promised
checks: this one, a real "detect from the file" choice of national rules,
and the official EN 16931 Schematron in the workspace. Two claims could not
be backed, so we took them off the list: full XSD schema validation (now
listed as *not* checked) and fixes to totals, which the checker never makes.

**Update, later the same day: each profile's own schema.** Since then, the
schema checks have been built. A MINIMUM or BASIC WL file is now checked
against the XSD for its own profile, taken from the Factur-X 1.0.9 package.
It is not checked against the EN 16931 one. This matters even outside
Germany. Both profiles are cut-down versions of the full format. An element
or attribute that is fine in an EN 16931 file can be refused in a BASIC WL
file. Invoice lines are one example. Another is a `listID` attribute on the
currency code, which the BASIC WL schema does not have. A validator that
runs the schema refuses such a file before any business rule. The checker
now reports the element and the reason, under the same rule ids as the
EN 16931 schema check (CII-001 to CII-007). EXTENDED files get their own
schema too.

We compared it with libxml2's validator on the same schemas. We used 12
published sample files and 1,199 copies of them, each altered at random
(elements swapped, removed or duplicated, wrong namespaces, decimal commas,
stray attributes). The checker gave the same verdict on every one.

**Update, also 2026-11-26: France's EXTENDED-CTC-FR.** France's reform has its
own extended profile. Its BT-24 ends in
`#conformant#urn.cpro.gouv.fr:1p0:extended-ctc-fr`. The checker now checks
those files against their own schema too. That schema is not a cut-down
Factur-X one. It is a full UN/CEFACT CrossIndustryInvoice D22B schema,
published with the profile and taken here from the same package. Until now
such a file got no schema check here at all, only the French business rules.
Now it gets the same CII-001 to CII-007 checks.

Two things the D22B schema allows may surprise you:

- The invoice number (BT-1) is optional in the schema itself. The profile's
  business rules require it, and those still run.
- Code elements may carry `listVersionID`.

Neither is reported as a schema error, which is how libxml2 treats them as well.

We tested it on the five EXTENDED-CTC-FR sample invoices that FNFE-MPE
publishes and on 1,499 randomly altered copies of them. The verdict matched
libxml2 on every file. Code lists are still left to the business rules, as
for the other profiles.

**Update, 2026-11-28: XRechnung or ZUGFeRD, measured on one invoice.** The
question we hear next is which of the two formats to send. Both count as an
e-invoice (MINIMUM and BASIC WL aside), so the difference is in the form and
in the fields. We generated the creator's example invoice (a Berlin seller, a
Hamburg buyer, lines at 19% and 7%) as an XRechnung and as ZUGFeRD in the
EN 16931 profile, both in CII, leaving out one field at a time. Then we ran
the official EN 16931 Schematron and, for the XRechnung, KoSIT's XRechnung
rules on each file.

| Left out | As XRechnung | As ZUGFeRD EN 16931 |
|---|---|---|
| nothing | passes | passes |
| buyer reference / Leitweg-ID (BT-10) | fails BR-DE-15 | passes |
| seller contact (BG-6) | fails BR-DE-2 | passes |
| only the seller's phone number (BT-42) | fails BR-DE-6, warning BR-DE-27 | passes |
| payment instructions (BG-16) | fails BR-DE-1 | passes |
| buyer city (BT-52) | fails BR-DE-8 | passes |
| delivery date (BT-72) | information only, BR-DE-TMP-32 | passes |

So five omissions pass the European standard and fail only XRechnung. A
customer or authority that asks for XRechnung can refuse the leaner file even
though it meets EN 16931. A ZUGFeRD PDF in the XRECHNUNG profile has to carry
all five fields. The files differ in size too: 5 KB as XRechnung UBL, 7 KB as
CII, 45 KB as a ZUGFeRD PDF, of which about 23 KB are the two embedded fonts
that PDF/A requires.

This time we read the BMF's FAQ directly. It also says that in a hybrid file
such as ZUGFeRD the XML is the leading part: where the readable PDF page and
the XML differ, the XML counts. The German write-up, with links to each rule's
explanation, is
[XRechnung oder ZUGFeRD?](https://marisstella.app/einvoice-preflight/xrechnung-oder-zugferd.html).
`xrechnung-zugferd-bench.mjs` in the tool's source reproduces the table, and
the page's test fails if the creator or the checker changes a result.

**Update, 2026-11-28: small businesses under § 19 UStG.** A Kleinunternehmer
never has to issue an e-invoice: § 34a UStDV lets their invoices always go
out as an "other" invoice (paper or plain PDF), and the BMF's FAQ lists them
among the exceptions. They have had to be able to *receive* e-invoices since
1 January 2025, where an email inbox is enough, and keep the XML unaltered for
eight years. Some send one anyway because a customer asks, so we built a
Kleinunternehmer invoice (no VAT ID, a Steuernummer, a seller identifier, one
line in category E with "Kleinunternehmer gemäß § 19 UStG" as the exemption
reason) and changed one thing at a time.

| Changed | As XRechnung | As ZUGFeRD EN 16931 |
|---|---|---|
| nothing | passes | passes |
| only the Steuernummer, no seller identifier (BT-29/BT-30) | fails BR-CO-26 | fails BR-CO-26 |
| no exemption reason (BT-120) | fails BR-E-10 | fails BR-E-10 |
| no Steuernummer (BT-32) | fails BR-E-02, BR-DE-16 | fails BR-E-02 |
| category O instead of E | passes (failed BR-DE-14 until 2026-12-05, when the creator began writing the breakdown row's 0 % rate) | passes |
| category Z instead of E, no § 19 note | passes | passes |

Two rows matter most. First, the Steuernummer is enough for VAT law but not
for EN 16931, whose BR-CO-26 wants a seller identifier, a register number or
a VAT ID. Our own free creator wrote invoices like that until this
measurement, and its test called them clean because our built-in checks
missed it; only the official Schematron caught it. The creator now asks for a
seller identifier when there is no VAT ID. Second, a category Z line without
the § 19 note passes every rule, yet it lacks the note § 34a UStDV requires.
No validator can see that. The German page is
[E-Rechnung für Kleinunternehmer](https://marisstella.app/einvoice-preflight/e-rechnung-kleinunternehmer.html),
and `kleinunternehmer-bench.mjs` reproduces the table.

**Received one and can't read it? (added 2026-11-28).** Since 1 January
2025 every German business must be able to receive e-invoices, and an
XRechnung is plain XML: double-clicking it shows code. The free
[XRechnung anzeigen](https://marisstella.app/einvoice-preflight/xrechnung-anzeigen.html)
page (in German) shows an XRechnung (UBL or CII) or the XML inside a
ZUGFeRD or Factur-X PDF as a readable invoice: parties, lines, VAT per rate,
the amount payable and the IBAN. Its header names the profile from BT-24, so a
file that says "ZUGFeRD / Factur-X MINIMUM" and lists no lines is the case the
table above describes. It reads the file in the browser with the same parsers
the checker uses, uploads nothing, recomputes nothing, and links on to the
check. The finance administration's own viewer in the ELSTER portal is the
other free option. Keep the XML (or the PDF with its XML) itself: a printout of
any view is not the e-invoice.

**Update, 2026-11-28: the Leitweg-ID, which the official rules never read.**
An XRechnung to a German public body carries the body's Leitweg-ID as the
buyer reference (BT-10). We took the same example XRechnung (UBL) and put one
common mistake at a time into that field: two digits swapped, one digit
wrong, the hyphen moved, the check digits left off, the hyphens left out,
spaces instead of hyphens, a "Leitweg-ID:" label in front, the order number
instead, nothing at all, and another body's valid id. The official EN 16931
and KoSIT XRechnung rules flagged exactly one of the eleven files: the one
with no buyer reference (BR-DE-15). Every other file passed, because the
rules only ask that BT-10 holds some text.

The id's two check digits are ISO/IEC 7064 MOD 97-10, the IBAN scheme
([KoSIT, Leitweg-ID format specification 2.0.2](https://xeinkauf.de/app/uploads/2022/11/Leitweg-ID-Formatspezifikation-v2-0-2-1.pdf),
read 2026-11-28). Counted on our example id, all 135 single-digit
substitutions and all 9 swaps of neighbouring digits fail them, so our
checker's rule `XR-002` catches every typo of that kind. A moved hyphen does
not: hyphens are not part of the sum, which the specification itself warns
about. For the form slips we added a warning, `XR-012`: a label in front,
spaces or dots where the hyphens go, or a run of digits that passes the check
(which a non-Leitweg number does by chance about 1 time in 97; 104 times in
the 10,000 numbers from 100000 to 109999). The paid workspace explains it in
German, French, Dutch and English. Nothing can tell a valid id that belongs
to someone else; only the public body's order can.

The German page has a check-digit field that runs in the browser:
[Leitweg-ID prüfen](https://marisstella.app/einvoice-preflight/leitweg-id-pruefen.html).
`leitweg-id-bench.mjs` reproduces the table, and the page's test fails if a
result changes.

**Update, 2026-11-28: credit notes, corrections and the German "Gutschrift".**
Corrections go out as e-invoices too: § 31 Abs. 5 UStDV asks for a document
"spezifisch und eindeutig auf die Rechnung bezogen", in the same form as the
invoice. The word trips people up. In the VAT act a *Gutschrift* is a
self-billed invoice the customer issues by prior agreement (§ 14 Abs. 2
Satz 5 UStG, type code 389), and it must say "Gutschrift" (§ 14 Abs. 4
Satz 1 Nr. 10 UStG); the seller's own refund or correction is a credit note,
type code 381 ([§ 14 UStG](https://www.gesetze-im-internet.de/ustg_1980/__14.html)
and [§ 31 UStDV](https://www.gesetze-im-internet.de/ustdv_1980/__31.html),
read 2026-11-28).

We took our example invoice and its credit note and changed one thing at a
time: the type code, the reference to the corrected invoice (BT-25), the
sign of the amounts. Twelve files, each checked with the official EN 16931
and KoSIT XRechnung rules and with our own checks. The official rules passed
a 381 with no reference to the invoice it corrects (our `INV-033` flags it)
and only warned on a 384 without one (BR-DE-26). A 381 with every amount
negated, which tells the buyer they owe another 398.50 euro instead of being
refunded, passed every rule, ours included. Peppol BIS Billing 3.0 allows a
negative credit-note total so a credit note can balance a whole negative
invoice ([Peppol BIS 3.0](https://docs.peppol.eu/poacc/billing/3.0/bis/),
read 2026-11-28), so no rule can call it wrong; it has to be checked against
the invoice it corrects. A file whose root and type code disagree (a
CreditNote with 380, an Invoice with 381) is rejected (BR-CL-01).

The table, the code list and a checklist are on the German page
[Gutschrift als E-Rechnung](https://marisstella.app/einvoice-preflight/gutschrift-e-rechnung.html);
`gutschrift-bench.mjs` reproduces it, and the page's test fails if a result
changes.

**Update, 2026-11-29: which formats you may still send in 2027 and 2028.**
The question we are asked most is not about profiles but about dates: "do I
already need this?" The answer turns on three things, and the BMF's FAQ
(question 11, re-read directly on 2026-11-27) states each. In 2025 and 2026
every issuer may still send a "sonstige Rechnung": paper always, a PDF by
email only if the customer agrees. For supplies made in 2027 the same holds
only for a business whose Gesamtumsatz in 2026 was at most 800,000 euro; above
that, invoices to German business customers must be e-invoices, and only an
existing EDI procedure may run to the end of 2027. From 2028 the turnover line
is gone. Two exceptions stay: a Kleinunternehmer under § 19 UStG (§ 34a UStDV)
and an invoice of at most 250 euro gross (§ 33 UStDV), the latter not for a
reverse-charge supply under § 13b UStG, which catches small construction jobs
between contractors.

We wrote those rules as one small function (`pflicht-2027.mjs`) and put it on
a German page that answers for your own case in the browser, with the full
decision table the same function prints:
[E-Rechnung Pflicht 2027](https://marisstella.app/einvoice-preflight/e-rechnung-pflicht-2027.html).
Its test pins each row to the engine and the boundary to the euro (800,000
inside, 800,000.01 not). It does not know about down payments, tax-exempt
supplies or a VAT group; those go to your adviser.

**Update, 2026-11-29: which mistake gives which BR-DE code, and which only
warn.** A rejected XRechnung comes back with a code such as BR-DE-15 and one
terse German sentence from KoSIT. We took the creator's example XRechnung 3.0
(UBL), which passes every rule, and put in 19 common mistakes one at a time,
each checked with the official EN 16931 and KoSIT Schematron. Eleven were
rejected: a missing buyer reference (BR-DE-15), seller contact, phone, email,
either post code, payment means (BR-DE-1), a SEPA transfer with no account
(BR-DE-23-a), no VAT ID or tax number (BR-DE-16), a Skonto line written
`PROZENT=2` instead of `2.00` (BR-DE-18) and two attachments with one file
name (BR-DE-22). Seven only warned, so the file passes the validator: an IBAN
with a wrong check digit (BR-DE-19), a phone number "k. A." (BR-DE-27), an
email written `billing(at)…` (BR-DE-28), the outdated XRechnung 2.3
identifier (BR-DE-21), type code 383 (BR-DE-17), a corrected invoice (384)
that names no earlier invoice (BR-DE-26) and a German date 15.10.2026 in UBL
(BR-TMP-6, which a schema check rejects as well). A missing delivery date
gave only an information note (BR-DE-TMP-32), though § 14 UStG asks for it.
Five of the 19 (the Skonto format, duplicate attachment names, "k. A.", the
384 without a reference and the missing delivery date) are caught only by the
official rules, not by our own extra checks, which is why the checker runs
both.

The table, and every one of the 61 KoSIT codes with a line on what to do, is
on the German page
[XRechnung-Fehler](https://marisstella.app/einvoice-preflight/xrechnung-fehler.html);
`xrechnung-fehler-bench.mjs` reproduces it, and the page's test fails if a
result or a KoSIT code changes.

**Update, 2026-11-29: progress and final invoices in construction.** A
subcontractor bills a job in stages: progress invoices (Abschlagsrechnungen),
then a final invoice (Schlussrechnung) that settles them. XRechnung lists
type codes for these, 875, 876 and 877, besides the partial invoice 326. The
creator now writes all four (`type_code`), and names each progress invoice a
final invoice settles in its own BT-25 reference (`preceding_invoices`). We
wrote one invented job (50,000 euro net at 19 %) with each code as
XRechnung in UBL and CII and as Peppol BIS, to a buyer in Germany and one in
Austria. Every file passed the official rules, except 326 to the Austrian
buyer, which Peppol's PEPPOL-EN16931-P0112 rejects because it allows 326 only
between two German parties. The measurement also found a bug of ours: our
own extra checks refused 875 and 876 as unknown codes (INV-032) although the
official rules take them. They now know every code in the official BR-CL-01
lists. Then the final invoice, settling two paid progress invoices six ways:
one that bills the whole job again, and one that deducts the progress
invoices net instead of gross, both passed every rule. The only mistake
caught was a prepaid amount the amount due ignores (BR-CO-16). The rules check
that the totals add up, not that the earlier invoices were deducted, so that
check is yours. The creator now warns when a final invoice deducts nothing.

The tables are on the German page
[Abschlagsrechnung als E-Rechnung](https://marisstella.app/einvoice-preflight/abschlagsrechnung-e-rechnung.html);
`abschlagsrechnung-bench.mjs` reproduces them.

**Update, 2026-11-29: reverse charge for construction work (§ 13b UStG).** A
drywall or electrical sub working for a general contractor usually bills
without VAT: the contractor owes it (§ 13b Abs. 2 Nr. 4 UStG), and the
invoice must say "Steuerschuldnerschaft des Leistungsempfängers" (§ 14a
Abs. 5). In XRechnung that is VAT category AE at 0 %. We wrote one invented
drywall invoice (7,930 euro net) and changed one thing at a time, thirteen
ways. The official rules rejected an AE invoice whose customer had neither a
VAT ID (USt-IdNr.) nor a register number (BR-AE-02). On paper, a customer's
name and address was enough. Our own extra checks said nothing about it, so
they now do (INV-068, with the explanation in the paid copy in four
languages), and the creator refuses such a draft. The rules also rejected a
seller with only a Steuernummer (BR-CO-26), AE at 19 % and AE with no reason
at all. They passed a Bauleistung billed at 19 % or marked exempt (E): the
file cannot say whether § 13b applies, and VAT stated in error is owed anyway
(§ 14c UStG). They also passed any wording of the reason, the VATEX code alone
included.

The table is on the German page
[§ 13b UStG als E-Rechnung](https://marisstella.app/einvoice-preflight/e-rechnung-reverse-charge-13b.html);
`reverse-charge-bench.mjs` reproduces it.

**Update, 2026-11-30: mistakes in the PDF, not in the invoice.** A ZUGFeRD
file is two things: a PDF/A-3 page to read and an XML attachment to book. We
took one ZUGFeRD EN 16931 invoice from our own writer (a joinery billing a
hotel, 12,592 euro net) and changed one thing at a time, thirteen ways, the
kind of change a PDF tool, an export setting or a hand edit makes. The
official EN 16931 Schematron (and, for the XRECHNUNG profile, KoSIT's rules)
reads only the XML. So a renamed attachment ("rechnung.xml" instead of
`factur-x.xml`), a missing PDF/A-3 marker, a missing AFRelationship, MIME
type or `/AF` entry, and PDF metadata that name a different profile than the
XML all passed it without a word. Our envelope checks report each of them
(PDF-001 to PDF-006). A wrong total in the XML was rejected (BR-CO-15) even
though the page was right. A page showing 1,450 euro a cabinet over an XML
saying 1,405 passed everything, ours included: nobody reads the drawn page,
and the XML is the part that counts. An encrypted PDF, a PDF with no XML and a
ZUGFeRD 1.0 file are not read at all, and the checker says why.

The measurement found a bug of ours. PDF-005, the missing MIME type, never
fired on a file whose embedded-file dictionary nests a `/Params` dictionary
(size and dates), which is how most writers, our own included, write it. Its
test only used a bare dictionary. It now reads the whole dictionary up to the
stream, in the free checker and the paid copy.

The table is on the German page
[ZUGFeRD-Fehler](https://marisstella.app/einvoice-preflight/zugferd-fehler.html);
`zugferd-bench.mjs` reproduces it, and the page's test fails if a result
changes. Not in the table: MINIMUM and BASIC WL, because relabelling a full
EN 16931 XML would not make a real file of either profile.

This is not tax advice. Whether a particular invoice must be an e-invoice
depends on the transaction and the dates above; your tax adviser decides.
