---
title: "E-invoice rejected for a missing VAT number, delivery country or wrong document code: what the rule checks"
seo_title: "BR-IC-12, BR-AE-02, BR-S-02, BR-CL-01: e-invoice errors explained"
date: 2026-11-29
tags: [for-customers, einvoice-preflight, e-invoicing, xrechnung, peppol, factur-x, accountants]
description: "EN 16931 e-invoice rules explained in four languages from the official tests: cross-border, reverse charge, credit notes, mandatory fields, discounts, freight."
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

## Update, 2026-11-30: discounts, freight, periods and the payee

Nineteen more pages in all four languages, for the rules invoices with a
discount or a freight charge most often break: `BR-31` to `BR-33` (a
discount on the whole invoice needs an amount, a VAT category and a
reason), `BR-36` to `BR-38` (the same for a charge such as freight),
`BR-CO-11` and `BR-CO-12` (the two sums), `BR-41` to `BR-44` (discounts and
charges on one line), `BR-29` and `BR-30` (a period that ends before it
starts), `BR-17` (the payee), `BR-48` (the VAT rate in each breakdown),
`BR-55` (the number of the invoice a credit note corrects) and `BR-64`,
`BR-65` (the scheme of an item's barcode number or classification code).
That makes 100 EN 16931 and Peppol rules with a page. Again a test runs
every claim through the official rules. What it turned up:

- **Four rules that never fire.** `BR-CO-05` to `BR-CO-08` ask that a
  discount's or charge's reason code and text mean the same thing. In the
  official rules their test is `true()`: a discount coded 104 and labelled
  "Discount" passes. Nothing checks that for you.
- **The reason rules come in pairs, and an empty reason passes.** A
  discount with no reason fails `BR-33` and `BR-CO-21`, which run the same
  test; likewise `BR-38` with `BR-CO-22`, `BR-42` with `BR-CO-23` and
  `BR-44` with `BR-CO-24`. Both only check that a reason element exists, so
  an empty one passes.
- **A discount entered only in the totals fails twice.** Lowering the net
  total and writing 50.00 as the sum of allowances, with no allowance group
  behind it, fails `BR-CO-11` and `BR-CO-13`. A discount with no amount or
  no VAT category also breaks the VAT breakdown of its rate (`BR-S-08`).
- **A payee who is the seller is refused.** `BR-17` fails a payee group
  that names the seller itself, or gives only an identifier; in UBL it
  brings `UBL-SR-19`, `-20` and `-21` with it. If the seller is paid, the
  payee group is simply left out.
- **UBL and CII differ on an empty invoice number.** A credit note whose
  reference to the original invoice has an empty number passes `BR-55` in
  UBL (the rule checks that the element exists) and fails it in CII.
- **A line discount nobody subtracts.** Plain EN 16931 does not check that
  a line's net amount was reduced by its discount; Peppol's
  `PEPPOL-EN16931-R120` does.

Try it: drop an invoice into the
[checker](https://duncan-haywood.github.io/oss-monorepo/einvoice-preflight/), tick "Also run the
official EN 16931 Schematron", and each official finding links to its page.
It runs in the browser; the file stays on your machine.

## Update, 2026-11-30: the VAT category rules

Thirty-two more pages in all four languages, for the rules that tie an
invoice's VAT category to its numbers: exempt (`E`, the category German
Kleinunternehmer use under § 19 UStG), reverse charge (`AE`),
intra-community supply (`K`, the `BR-IC` rules), export outside the EU
(`G`), not subject to VAT (`O`) and zero rated (`Z`), plus `BR-S-10`. Each
category has the same handful of checks: exactly one breakdown entry
(`-01`), the seller's tax number (`-02`), a line rate of 0 (`-05`), a
taxable amount that matches the lines (`-08`), a tax amount of 0 (`-09`)
and an exemption reason (`-10`). That makes 132 EN 16931 and Peppol rules
with a page. The test builds a one-line invoice in each category, in UBL
and CII, checks it is clean, puts in each mistake and asserts exactly which
rules fire. What it turned up:

- **A Kleinunternehmer's Steuernummer is enough for `BR-E-02`, but not on
  its own.** The rule accepts the tax number (BT-32) in place of a VAT
  number; the same file then fails `BR-CO-26` until it also carries a
  seller identifier or a commercial register number. An exporter has no
  such way out: `BR-G-02` wants the VAT number itself.
- **"Not subject to VAT" is the strict one.** An `O` line must have no
  rate at all (0 fails `BR-O-05`), the invoice must carry no VAT number on
  either side, the buyer's included (`BR-O-02`), and no other category may
  appear on the same invoice (`BR-O-11`, `BR-O-12`).
- **UBL and CII disagree on the sums.** In UBL the taxable amount of an
  `E`, `AE`, `K`, `G`, `O` or `Z` entry must match its lines to the cent;
  CII lets a difference under 1.00 pass, except for `O`, which is exact in
  both. (For standard rate, `BR-S-08`, it is the other way round.)
- **A breakdown entry with no line behind it** fails `-01` in CII but only
  the sum rule `-08` in UBL.
- **An empty exemption reason passes.** `BR-IC-10`, `BR-G-10` and
  `BR-O-10` only check that the element exists, in both syntaxes, while on
  a standard-rate entry even an empty one fails `BR-S-10`.
- **A forgotten tax amount fails three rules.** A non-zero tax amount in
  any of these categories fails its `-09`, `BR-CO-17`, and `BR-CO-14` or
  `BR-CO-15`, depending on whether the totals were raised to match.

Which category a sale belongs in is a question for the seller and their
tax adviser; the pages say what the rules check once the file names one.

## Update, 2026-11-30: invoices in another currency

A German or French business that bills a Swiss, British or American
customer in their currency is often asked to show the VAT in euros as well.
EN 16931 has two fields for it: the VAT accounting currency (BT-6,
`TaxCurrencyCode`) and the VAT total in that currency (BT-111, a second
`TaxTotalAmount` or `cac:TaxTotal`). We wrote one XRechnung in US dollars
eleven ways, right and wrong, and ran each through the official EN 16931
and XRechnung rules (the German page
[E-Rechnung in Fremdwährung](https://duncan-haywood.github.io/oss-monorepo/einvoice-preflight/e-rechnung-fremdwaehrung.html)
has the table; `fremdwaehrung-bench.mjs` makes it):

- **BT-6 without BT-111 is refused** (`BR-53`, always with `BR-DEC-15`,
  whose decimals check finds no amount in the tax currency). That is the
  file you get when the software has EUR set as the tax currency but no
  exchange rate. Our own checks did not see it before; **INV-071** now does.
- **BT-111 without BT-6 passes every rule**, yet nothing in the file says
  the euro figure is the VAT. The checker now warns (**INV-072**).
- **The euro VAT in a free-text note passes**, because no rule reads notes.
- **A wrong exchange rate passes.** We copied the dollar VAT across as
  the euro figure; no validator can tell, ours included, because the rate
  has no field.
- **An unrounded euro VAT (41.773) is refused** (`BR-DEC-15`), and so is a
  currency written `$`, `usd` or `eur` (`BR-CL-03`, `-04`, `-05`).

Whether a given invoice must show the VAT in euros, and at which rate, is a
question for the seller's tax adviser; the page measures how the file
carries it. The paid edition explains INV-071 and INV-072 in English,
German, French and Dutch.

## Update, 2026-11-30: the Belgian structured communication

Belgian invoices carry the payment reference as a *communication
structurée* / *gestructureerde mededeling*: twelve digits written
`+++123/4567/89002+++`, the last two the first ten modulo 97 (97 when that
is 0). In a Peppol BIS file it sits in the payment reference (BT-83,
`cbc:PaymentID`). We had the creator write a Peppol invoice between two
Walloon companies with one mistake at a time
(`peppol-belgique-bench.mjs`, ten files) and ran each through the
official rules. A structured communication with two digits swapped
(`+++123/4567/89020+++`) and one with eleven digits both passed Peppol BIS
3.0.22 and 3.1.0 without a message, like a mistyped IBAN does: the file
is delivered and the mistake only shows when the transfer cannot be matched
to the invoice. The built-in check now reads the written-out forms
(between `+++` or `***`, or 3/4/5 digits with slashes), checks the length
and the check digits, and reports INV-031 with the digits the first ten
need; a bare run of twelve digits is left alone, since it can be any
reference. The rest of the table (the enterprise number as Peppol address,
the VAT number, the buyer reference) matches the Dutch page's.

The measurement and the Belgian dates, in French:
[Facture Peppol en Belgique : la vérifier avant l'envoi](https://duncan-haywood.github.io/oss-monorepo/einvoice-preflight/facture-peppol-belgique.html).
The paid edition's INV-031 explanation now names the Belgian form in
English, German, French and Dutch.

## Update, 2026-11-30: attachments (time sheets, measurement sheets, delivery notes)

A tradesperson's paper invoice often carried the time sheet or the
measurement sheet as extra pages. In an e-invoice they travel inside the
file as supporting documents (BG-24): a reference (BT-122), a description,
and either a link (BT-124) or the file itself, base64-encoded with a MIME
code and a file name (BT-125). We attached files to one XRechnung (CII)
sixteen ways and ran each through the official EN 16931 and XRechnung rules
(the German page
[Anhänge in der E-Rechnung](https://duncan-haywood.github.io/oss-monorepo/einvoice-preflight/e-rechnung-anhang.html)
has the table; `anhang-bench.mjs` makes it):

- **A PDF, an .xlsx, a CSV or a plain link passes.**
- **Eight mistakes are refused, and the whole invoice goes with them:**
  `image/jpg` (the registered type is `image/jpeg`), `application/PDF` in
  capitals, a Word file and a ZIP (all `BR-CL-24`, which allows only PDF,
  PNG, JPEG, CSV, .xlsx and .ods), two files with the same name
  (`BR-DE-22`), no file name or no MIME code (`CII-DT-106`, `CII-DT-105`),
  and a document with no reference (`BR-52`). Our own checks read no
  attachment before; **INV-073** now refuses the same eight.
- **Four pass every official rule, because no rule opens the file:**
  broken base64, a Word file labelled `application/pdf`, two names that
  differ only in case (one overwrites the other when saved on Windows or
  macOS), and a CII document without `TypeCode` 916. The checker now reads
  the first bytes of each attachment and warns (**INV-074**).

No rule we ran sets a size limit; a receiving portal or mailbox may. The
paid edition explains INV-073 and INV-074 in English, German, French and
Dutch.

## Update, 2026-12-01: rounding differences (BR-CO-10 to BR-CO-17)

A trade business that prices gross (2.5 hours at 66.00, sealing tape at 4.99,
silicone at 8.99, a book at 12.99, VAT included) has to turn those prices into
net amounts, and that is where the cent goes missing. A German page,
[Rundungsdifferenz in der E-Rechnung](https://duncan-haywood.github.io/oss-monorepo/einvoice-preflight/e-rechnung-rundungsdifferenz.html),
takes that invoice as the free creator writes it (net prices to four decimals,
gross total exactly the shelf prices) and rounds it fifteen other ways, in
UBL and CII (`rundung-bench.mjs`, bound to the page by its test). What it
found:

- **One cent off in any total is refused.** Line total, VAT total, gross
  total or amount due one cent away fails BR-CO-10, BR-CO-14, BR-CO-15 or
  BR-CO-16.
- **The VAT per rate is tolerated up to one currency unit.** BR-CO-17 accepts
  VAT rounded per line (33.05 instead of 33.04), truncated, and even a typo of
  0.50. At exactly 1.00 the UBL version of the rule refuses and the CII version
  does not. The checker warns on any difference (INV-038).
- **No official rule checks quantity times price.** Unit prices rounded to
  cents with the line amounts left alone pass every official rule; only the
  checker's own INV-012 sees it.
- **A 5-cent cash rounding** passes with the rounding amount (BT-114) and
  fails BR-CO-16 without it.

The measurement also found a bug in the checker. A correct CII invoice with a
rounding amount was refused under BR-CO-16 because the official rules run in
the browser on floating-point numbers, where 219.93 + 0.02 is not exactly
219.95. The checker already loosened such equalities by 1e-7 when they stood
alone or in a plain `or` chain; CII's BR-CO-16 wraps each alternative in its
own brackets, which the loosening did not look inside. It does now, in the
free and the paid edition, and can still only clear a finding, never raise
one.

Not covered: the checker's own rules do not count decimals (four-decimal
line amounts, a three-decimal VAT amount) or compare the header line total
with the lines; the official rules catch all three, so the page's button
always turns them on.

## Update, 2026-12-01: discounts and charges on the whole invoice

A discount on the whole invoice is its own record in an e-invoice (BG-20,
with a reason or reason code, a VAT category and rate), and three totals must
already include it. A German page,
[Rabatt in der E-Rechnung](https://duncan-haywood.github.io/oss-monorepo/einvoice-preflight/e-rechnung-rabatt.html),
measures fourteen ways of writing a 20 euro discount, in UBL and CII
(`rabatt-bench.mjs`):

- **Refused by the official rules:** no reason and no code (`BR-33`,
  `BR-CO-21`), a word in the code field (`BR-CL-19`), no VAT category
  (`BR-32`), a missing allowance total (`BR-CO-11`), a net total or VAT
  breakdown not reduced by the discount (`BR-CO-13`, `BR-S-08`), the wrong VAT
  rate (`BR-S-08`), and a discount line with a negative price (`BR-27`).
- **Passes:** code `95` without text, a discount line with quantity -1, and
  a percentage that does not match the amount (15 % of 200 with an amount of
  20). No official rule recomputes the percentage; the checker does
  (`INV-051`).
- **Fixed along the way:** the checker read the reason code, base and
  percentage only from UBL files, so in CII it called a code-only discount
  "no reason" and missed the wrong percentage. Both syntaxes now give the same
  result in every row.

## Update, 2026-12-01: small invoices up to 250 euro (§ 33 UStDV)

German invoices whose gross total is at most 250 euro (Kleinbetragsrechnungen,
§ 33 UStDV) may stay paper or PDF after the 2027 and 2028 deadlines, and need
far fewer details: no invoice number, no customer name, no tax number, no
delivery date. A German page,
[Kleinbetragsrechnung und E-Rechnung](https://duncan-haywood.github.io/oss-monorepo/einvoice-preflight/e-rechnung-kleinbetragsrechnung.html),
measures what happens when such an invoice goes out as an e-invoice anyway.
`kleinbetrag-bench.mjs` writes a complete 142.80 euro XRechnung and ZUGFeRD
(EN 16931, CII) and leaves out one thing § 33 does not require at a time:

- **No invoice number** fails `BR-02`; **no customer** fails `BR-07`,
  `BR-10` and `BR-11`; **no VAT ID or tax number** fails `BR-CO-26` and
  `BR-S-02` (and `BR-DE-16` as XRechnung). Both formats.
- **No buyer reference** (`BR-DE-15`) and **no payment means** (`BR-DE-1`)
  fail as XRechnung only.
- **No delivery date** gives only an information message as XRechnung
  (`BR-DE-TMP-32`) and nothing as ZUGFeRD.
- **Only the § 33 fields** fails nine official rules as XRechnung and six as
  ZUGFeRD.

The relief in § 33 is about what a paper or PDF invoice must say; an
e-invoice has to meet EN 16931 whatever its amount.

## Update, 2026-12-01: the date of supply (Leistungsdatum)

German law asks every invoice over 250 euro for the date of supply
(§ 14 Abs. 4 Satz 1 Nr. 6 UStG; the calendar month is enough, § 31 Abs. 4
UStDV). A German page,
[Leistungsdatum in der E-Rechnung](https://duncan-haywood.github.io/oss-monorepo/einvoice-preflight/e-rechnung-leistungsdatum.html),
measures what the official rules make of it. `leistungsdatum-bench.mjs`
writes a 450 euro monthly maintenance invoice as XRechnung and ZUGFeRD
(EN 16931, CII) eleven ways:

- **No date at all passes.** As XRechnung there is an information message
  (`BR-DE-TMP-32`), as ZUGFeRD nothing. A note saying "Leistungsdatum
  entspricht Rechnungsdatum" gets the same information message.
- **A date six weeks after the invoice passes**, and so does a period with
  a start and no end.
- **Refused:** a period ending before it starts (`BR-29`), an empty period
  (`BR-CO-19`), a line period ending before it starts (`BR-30`) and a
  delivery date written `14.10.2026` where CII wants `20261014`
  (`CII-DT-097`).

The checker's own rules caught only the first of those four. They now catch
all of them, in CII and UBL: `INV-043` for a reversed line period, `INV-042`
for an empty period and the new `INV-076` for a date that is not a date.

## Update, 2026-12-01: the code lists (BR-CL)

A `BR-CL` rule fires when a field's value is not on the official list it
must come from. The official message names only the list
("UNCL4461", "ISO 6523 ICD"), not what was wrong. Twelve more of them now
have a page in English, German, French and Dutch (`BR-CL-03` to `-06`,
`-10`, `-11`, `-16` to `-18`, `-22`, `-24`, `-25`), and we ran 37 changed
copies of the checker's example invoices through the official EN 16931
rules to check each page's claims (`rules/rules.test.mjs`, "code-list
pages"):

- **Case matters, except once.** `eur` fails the currency rule (`BR-CL-04`),
  `s` fails the VAT category (`BR-CL-17`), `em` fails the electronic
  address scheme (`BR-CL-25`), and `application/PDF` fails the attachment
  type (`BR-CL-24`). Only the VAT exemption reason code (`BR-CL-22`) ignores
  case: `vatex-eu-ae` passes.
- **A word where a number belongs fails.** `SEPA` as the payment means
  (`BR-CL-16`; SEPA credit transfer is `58`, and `058` fails too), `GLN` as
  a party identifier scheme (`BR-CL-10`; it is `0088`), `HRB` as a company
  register scheme (`BR-CL-11`). A German Handelsregister number has no
  scheme code: leave the attribute off and the rule does not fire.
- **The two scheme lists are not the same list.** `9930` (German VAT
  number) and `EM` (email) are electronic-address codes: right on
  `cbc:EndpointID`, wrong on a party identifier. SEPA is accepted as an
  identifier scheme for the seller (a creditor identifier), not the buyer.
- **AA is not a VAT category in EN 16931.** UNCL 5305 has it for a reduced
  rate; the European norm keeps ten codes, and a reduced rate is `S` with its
  own percentage.
- **The VAT date code differs by syntax.** `35` (delivery date) passes in
  UBL and fails in CII, where the delivery date is `29`.

The paid edition gives the same explanations with no AI model behind it, so
an accountant who gets a `BR-CL-16` from a client's portal reads what to
change, in their language. Eight code-list rules (`BR-CL-07`, `-08`, `-13`,
`-15`, `-19`, `-20`, `-21`, `-26`) still had no page then; they have one since
2026-12-05 (below).

## Update, 2026-12-05: the last eight code lists

`BR-CL-07` (the scheme of an invoiced object such as a meter or a project),
`BR-CL-08` (a note's subject code), `BR-CL-13` (an item classification's
list), `BR-CL-15` (an item's country of origin), `BR-CL-19` and `-20`
(allowance and charge reason codes), `BR-CL-21` (an item's standard
identifier scheme) and `BR-CL-26` (a delivery location's scheme) now have
pages in all four languages, so every `BR-CL` rule the EN 16931 rules fire
has one. The code names come from OpenPeppol's published code lists, whose
lists match the rules' own exactly. Again each claim was checked by
changing the example invoices and running the official rules:

- **ZZZ works on a freight charge, not on a discount.** "Mutually defined"
  is in the charge list (UNTDID 7161) and missing from the 19 allowance
  codes EN 16931 keeps (UNTDID 5189). A discount is `95`; a charge with
  `95` fails `BR-CL-20`. With no code at all, the reason text alone passes.
- **Kosovo is 1A, not XK.** Many systems use `XK`; the official list fails
  it and accepts `1A`. `UK` and `EL` (the Greek VAT prefix) fail too: the
  codes are `GB` (`XI` for Northern Ireland) and `GR`.
- **A # in a UBL note can fail the invoice.** UBL has no field for a note's
  subject, so it is written as `#AAI#` at the start. The rule reads the
  first two `#` signs anywhere in the note: `Batch #A1B# delivered` fails
  `BR-CL-08`, while a four-letter code between them is not checked at all.
- **Names where codes belong.** `CPV` and `UNSPSC` fail as classification
  lists (the codes are `STI` and `TST`); `GTIN`, `EAN` and `160` fail as an
  item scheme (it is `0160`), `GLN` and `88` as a delivery location scheme
  (`0088`). Those two rules check only that the code is on the list, so
  `0088` also passes as an item's scheme.

## Update, 2026-12-01: rent and standing invoices (Dauerrechnung)

German residential lettings are usually VAT-exempt (§ 4 Nr. 12 UStG), and
an exempt letting generally needs no invoice, so no e-invoice. A landlord
who opted to charge VAT on commercial premises (§ 9 UStG) does invoice the
tenant, on the same 2027/2028 deadlines as everyone else, and one standing
invoice for the first period is generally enough (as summarised by ETL,
read today; the BMF letter itself was not reachable from here). We wrote one
commercial rent XRechnung (CII) eight ways and ran each through the official
rules (the German page
[E-Rechnung bei Vermietung](https://duncan-haywood.github.io/oss-monorepo/einvoice-preflight/e-rechnung-vermietung.html)
has the table; `vermietung-bench.mjs` makes it):

- **A period with a start date and no end passes every official rule.**
  EN 16931 asks only for one of the two dates (`BR-CO-19`), which is what an
  open-ended standing invoice needs; the lease attached as a PDF passes too.
- **Refused:** a period that ends before it starts (`BR-29`), and an exempt
  flat (category E) on the same invoice without an exemption reason
  (`BR-E-10`); with the reason it passes.
- **Only an information note:** no period and no delivery date at all
  (`BR-DE-TMP-32`), even when the month is written in the line text.

The measurement found a fault in our own checker: **INV-042 refused the
open-ended period** that the official rules accept. It is a warning now,
saying the case is allowed, in both the free and the paid edition; a period
with no date, or a date that is not one, is still refused.

## Update, 2026-12-01: invoicing from the Netherlands (NL-R)

A Peppol invoice from a seller with a Dutch address meets nine more rules,
`NL-R-001` to `NL-R-009`, which OpenPeppol runs on behalf of the Dutch
e-invoicing rules (NLCIUS). Each now has a page in English, German, French
and Dutch, and we ran changed copies of a Dutch-to-Dutch example invoice
through the official Peppol BIS 3.0.22 rules, in UBL and CII, to check each
page's claims (`rules/rules.test.mjs`, "Peppol Netherlands"):

- **Some rules look only at the seller.** A Dutch seller's credit note must
  name the invoice it corrects (`NL-R-001`), its own address needs a
  street, a city and a post code (`NL-R-002`), and any amount still due
  needs payment instructions (`NL-R-007`). The buyer's country makes no
  difference to these three: a Belgian buyer's invoice fails `NL-R-007` the
  same way.
- **Some need both parties in the Netherlands.** The buyer's address
  (`NL-R-004`), the buyer's legal identifier (`NL-R-005`) and the payment
  means code (`NL-R-008`) are checked only between two Dutch parties, so a
  customer record that passes for a Belgian buyer can fail for a Dutch one.
- **31 is not a bank transfer here.** Between two Dutch parties only `30`,
  `48`, `49`, `57`, `58` and `59` pass. `31` and `42`, codes other countries
  accept for a transfer, fail, and so do `1`, `10`, `97` and `ZZZ`. Use `58`
  for a SEPA credit transfer; `49` and `59` (direct debit) then also need
  the mandate reference (`PEPPOL-EN16931-R061`).
- **The legal identifier is a KVK or OIN number, not the VAT number.** If a
  legal registration identifier is given, its scheme must be `0106` (KVK)
  or `0190` (OIN). The VAT number, `0208` or no scheme at all fails
  `NL-R-003`. A nine-digit KVK number passes `NL-R-003` and draws Peppol's
  warning `PEPPOL-COMMON-R054`; leaving the identifier out is not checked
  by these rules at all.
- **A second address line is not a street.** `NL-R-002` wants the street
  element itself. A street typed into an additional street name or an
  address line fails, and an empty post code element fails a different
  rule (`PEPPOL-EN16931-R008`, no empty elements).
- **An order line reference needs the order number.** A line that cites
  the buyer's order line fails `NL-R-009` unless the invoice header also
  carries the order reference.

The paid edition gives the same explanations with no AI model behind it,
now for 215 official rules. We did not run the separate NLCIUS rule set
(`plain/nlcius-*.json`, the Dutch CIUS) against these pages;
the pages cite the Peppol rules only.

## Update, 2026-12-01: tax-exempt lines (category E, BR-E, BR-CL-22)

Doctors' practices, training providers, insurance brokers and landlords bill
some or all of their work as VAT exempt. In Germany, work exempt under
§ 4 Nr. 8 to 29 UStG needs no invoice at all (§ 14 Abs. 2 Satz 2 UStG), so
no e-invoice either. But the Ministry of Finance's letter of 15 October 2025
says an invoice that mixes exempt and taxable lines must be an e-invoice,
and so must one for supplies exempt under § 4 Nr. 1 to 7. We took a mixed
invoice from an occupational-health practice (twelve check-ups as exempt,
category E with the reason and the code `VATEX-EU-132-1C`, three reports at
19 %), changed it fourteen ways and ran each file through the official
EN 16931 and XRechnung rules
([page, in German](https://duncan-haywood.github.io/oss-monorepo/einvoice-preflight/e-rechnung-steuerfrei.html);
`steuerfrei-bench.mjs`):

- **A made-up VATEX code rejects the whole invoice.** The VATEX list is
  built from the articles of the EU VAT Directive and has no German codes.
  `VATEX-DE-4-14` failed `BR-CL-22`, and the checker's own rules said
  nothing about it until this measurement. They now report it as
  `INV-075`, and when the code is a listed one with a space inside, they
  name the code it should be. (Corrected 2026-12-04: a listed code in lower
  case passes `BR-CL-22`, which compares it in capitals; see below.) The paid edition explains the rule
  in four languages.
- **A zero rate is not an exemption.** Category `Z` with an exemption reason
  failed `BR-Z-10`. The same line as `Z` with no reason passed, which means
  an exempt supply can be booked as zero-rated and pass every rule.
- **No rule checks whether the supply is really exempt.** An exempt
  check-up billed at 19 % passed. So did the code for education next to a
  reason that cites medical care. The only mismatch the checker reports is a
  reverse-charge code under category E (`INV-070`, a warning).
- **The wording is free.** "steuerfrei" with no section number satisfies
  `BR-E-10` just as a full reason does. A reason with no text at all fails
  it.

Not done: the checker's own rules still say nothing about `Z` with a reason
or `O` beside other categories. The official rules, which run beside them,
catch both.

## Update, 2026-12-02: discount and freight reason codes (BR-CL-19, BR-CL-20, BR-CO-20)

A discount or a freight charge can carry a reason code as well as a reason
in words. The two lists are different: discounts take numbers from UNCL 5189,
charges take capital-letter codes from UNCL 7161. Two of the eight code-list
rules the last update left without a page cover these lists, and they now have
pages in English, German, French and Dutch. A third new page covers a line's
billing period with no dates (`BR-CO-20`). We ran each claim through the
official EN 16931 rules, in UBL and CII (`rules/rules.test.mjs`, "allowance
and charge reason-code pages"):

- **The indicator decides which list applies.** `FC` (freight service) on a
  record whose charge indicator is `false` fails `BR-CL-19`. `95` (discount)
  on one marked `true` fails `BR-CL-20`. Decide which the record really is
  (an amount taken off is an allowance, one added is a charge), then pick
  the code from that list.
- **Words go in the reason, not the code.** `Discount`, `SKONTO` and
  `Freight` in the code field fail. The same words in the reason text pass,
  with no code at all. A leading zero (`095`) and lower case (`fc`) fail.
- **Nothing checks that code and text agree.** Code `95` with the text
  "Freight" passes: the rules meant to check this (`BR-CO-05` to `-08`)
  always pass.
- **Four rules come in pairs.** `BR-CO-21` to `-24` run exactly the test of
  `BR-33`, `-38`, `-42` and `-44` on the same elements, so a discount with no
  reason fails both rules of its pair. The paid edition now explains
  `BR-CO-21` to `-24` with the matching page instead of passing them to a
  model. A test compares the two rules' official tests in both syntaxes.
- **A line period needs a date.** An empty `cac:InvoicePeriod` on a line,
  or one holding only a description code, fails `BR-CO-20`. A start date
  alone or an end date alone passes.
- **Corrected along the way:** the `BR-33` page said code `100` means
  "special agreement". In the UNCL 5189 list OpenPeppol publishes, `100` is
  "Special rebate" and `64` is "Special agreement". All four languages are
  fixed.

Six code-list rules (`BR-CL-07`, `-08`, `-13`, `-15`, `-21`, `-26`) still
have no page.
## Update, 2026-12-02: a price per 100 pieces (base quantity, BT-149)

Wholesale and trade invoices often price screws per 100, paper per 1,000
sheets or gravel per tonne. In an e-invoice that is the price base quantity
(BT-149, with its unit BT-150), and the line net is quantity times price
divided by it. A German page,
[Preiseinheit in der E-Rechnung](https://duncan-haywood.github.io/oss-monorepo/einvoice-preflight/e-rechnung-preiseinheit.html),
measures nine ways of writing 400 screws at 12.50 euro per 100, in UBL and
CII (`preiseinheit-bench.mjs`):

- **No official XRechnung rule recomputes a line net.** A price of 12.50
  with the base quantity left out (which reads as 5,000 euro, stated as 50),
  a base quantity of 0 and one of -100 all passed the KoSIT rules. The
  checker's own line check (`INV-012`) refuses all three. Peppol BIS does
  have rules here (`PEPPOL-EN16931-R121`, base above zero; `R130`, same unit
  as the quantity), and so does PINT for the UAE (`ibr-147-ae`).
- **Passed everything, the checker included:** a base quantity of 100 on a
  price that was already per piece, and a base quantity in kilograms on a
  quantity in pieces. Both now get a warning (`INV-081`) that names both
  readings of the line.
- **A forgotten base quantity in the net** (400 × 12.50 = 5,000) fails the
  official rules only in the sums (`BR-CO-10`, `BR-S-08`), with no word about
  the line that caused it.

## Court fees and other pass-through amounts (durchlaufende Posten)

A law firm that pays a court fee in its client's name passes it on without
VAT: German law keeps such amounts out of the consideration (§ 10 Abs. 1
UStG; Article 79(c) of the EU VAT Directive). EN 16931 has no VAT category
for them, so software writes them in several ways. We took a firm's invoice
(1,200 euro fee at 19 %, 438 euro court fee), wrote the court fee ten ways
and ran each file through the official EN 16931 and XRechnung rules
([page, in German](https://duncan-haywood.github.io/oss-monorepo/einvoice-preflight/e-rechnung-durchlaufende-posten.html);
`durchlaufende-posten-bench.mjs`):

- **Exempt (`E`) at 0 % with a reason passes**, as a line or as a
  document-level charge, with or without the code `VATEX-EU-79-C` (the
  VATEX code for Article 79(c)).
- **"Not subject to VAT" (`O`) beside the fee is rejected** four times over
  (`BR-O-02`, `-05`, `-11`, `-12`): `O` may only stand alone. The checker's
  own rules said nothing about it, which closes the gap left open in the
  section above. They now report it as `INV-084`, and the paid edition
  explains it in four languages.
- **The creator's own stand-alone `O` invoice failed XRechnung's
  `BR-DE-14`** (and the Peppol twin `DE-R-014`): its VAT breakdown row had
  no rate. EN 16931 allows that, but the German rules want a rate in every
  row. The creator now writes 0 there for XRechnung and Peppol.
- **19 % and zero-rated (`Z`) pass every rule.** Neither is right. With
  19 % shown, the firm owes the 83.22 euro of VAT on the invoice
  (§ 14c Abs. 1 UStG).
- **An amount only in the note, added to the amount due, is rejected**
  (`BR-CO-16`): every amount the customer pays has to be in the totals.

Not done: `Z` with a reason still has no built-in finding (the official
rules catch it). Whether an amount really was paid in the customer's name
is outside what any file check can see.

## Update, 2026-12-05: two decimals (BR-DEC)

Every amount on an EN 16931 invoice except prices may have at most two
decimals, and each amount has its own rule: BR-DEC-01 to BR-DEC-28. Only
BR-DEC-23 (the line net amount) had a page; the other twenty now do, in all
four languages, from the document discount and its base to the amount due.
The paid fix-and-explain edition uses the same texts, so these findings are
now explained there without a language model.

What the official tests say, checked by putting a third decimal into each
amount of a clean UBL and a clean CII invoice:

- **A trailing zero fails.** The rules count the characters after the
  point, so `350.000` fails just as `349.999` does, though it is the same
  amount. In UBL the same amount also draws `UBL-DT-01`.
- **Two of them can never fire in UBL.** BR-DEC-13 (total VAT, BT-110) and
  BR-DEC-15 (total VAT in the accounting currency, BT-111) compare the tax
  amount's currency with a `cbc:DocumentCurrencyCode` *inside* the tax
  amount, which no file has. A UBL invoice with `48.505` as its VAT total
  gets `UBL-DT-01`, `BR-CO-14` and `BR-CO-15`, but no BR-DEC-13.
- **In CII those two compare values instead.** `48.500` passes BR-DEC-13
  there; only a real third decimal such as `48.505` fails.

The usual cause is the same everywhere: a percentage or a rate applied and
written unrounded (3 % of 1234.56 written as 37.0368; 19 % of 255.29 as
48.5051), or a sum built before its parts were rounded. Round each part to
cents first, then build the sums from the rounded parts, and the BR-CO sum
rules hold as well.

The [rule pages](https://duncan-haywood.github.io/oss-monorepo/einvoice-preflight/rules/)
now cover 176 EN 16931 and Peppol rules. Of the 223 rule ids in the EN 16931
artefacts, 148 have a written explanation; the next batch is the VAT
category rules for allowances and charges (BR-S-03, BR-S-04 and their
siblings). Not tax advice: the pages say what a rule checks and how to make
the file pass.

## Update, 2026-12-04: used goods under the margin scheme (§ 25a UStG)

Used-car dealers, second-hand shops and antiques and art dealers often pay
VAT only on their margin. Their invoice shows no VAT, and § 14a Abs. 6 UStG
asks for a set wording instead: "Gebrauchtgegenstände/Sonderregelung" for
second-hand goods. EN 16931 has no field for this. The scheme goes under
category `E` at 0 %, with the wording as the reason and the code
`VATEX-EU-F` (Peppol rejects that code under any other category,
`PEPPOL-EN16931-P0109`). We took a dealer's invoice (a used van under the
margin scheme, new winter wheels at 19 %), changed it sixteen ways and ran
each file through the official EN 16931 and XRechnung rules
([page, in German](https://duncan-haywood.github.io/oss-monorepo/einvoice-preflight/e-rechnung-differenzbesteuerung.html);
`differenz-bench.mjs`):

- **The reverse-charge code passes.** One guide we found online recommends
  `VATEX-EU-AE`. With category `AE`, the file passed every official rule,
  although it tells the buyer they owe the VAT. The checker now warns
  (`INV-083`) when the scheme's wording or code sits under any category
  other than `E`. With no hint of the scheme in the file, it cannot tell.
- **The wording is not checked.** "Differenzbesteuert nach § 25a UStG" and
  "steuerfrei" next to `VATEX-EU-F` both passed. `INV-083` now warns when a
  German seller gives the code or cites § 25a without the statutory
  wording. It also warns when the wording and the code name different
  schemes, such as the works-of-art code on a car.
- **Showing the margin VAT passes too.** The margin split off as its own
  19 % line passed every check. It also tells the buyer the dealer's
  purchase price.
- **A bug in our own checker.** We had treated a listed code in lower
  case (`vatex-eu-f`) as an error the official rules reject. They don't:
  `BR-CL-22` upper-cases the code before it compares. It is now a warning.

Not done: whether the e-invoice mandate covers margin-scheme sales. The
sources we could read disagree, and the Ministry of Finance's letter and the
statute sites could not be opened from the session, so the page says that
instead of answering.
