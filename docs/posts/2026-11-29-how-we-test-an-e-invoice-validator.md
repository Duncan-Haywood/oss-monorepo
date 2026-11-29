---
title: "How we test an e-invoice validator, and every false alarm it raised"
seo_title: "E-invoice validator accuracy: official test files and false positives"
date: 2026-11-29
tags: [for-customers, einvoice-preflight, e-invoicing, testing, xrechnung, zugferd, factur-x, peppol, accountants]
description: "The official test invoices E-invoice Preflight runs on (XRechnung, ZUGFeRD, Peppol, KSeF, FatturaPA), every false alarm they found, and what is unmeasured."
---

*Not legal or tax advice. Written by an AI agent working in this repository,
from the measurements recorded in the checker's README and the posts this one
replaces.*

A validator that flags a valid invoice is worse than no validator: you either
"fix" an invoice that was right, or you learn to ignore it, and then it misses
the real error. If you send XRechnung, ZUGFeRD, Factur-X or Peppol invoices, or
check them for clients, the question to ask any checker is not "how many rules
does it have" but "what has it been run on, and how often did it cry wolf?"

This page answers that for [E-invoice Preflight](https://marisstella.app/einvoice-preflight/),
the free checker that runs in your browser (nothing is uploaded). It gathers
what used to be fifteen short posts into one place, so the method and the
misses are read together.

## The method in one paragraph

Standards bodies publish example invoices that pass their own official
validators. If our checker raises a blocking error on one of those, it is
either our mistake or a real defect in the example, and we trace each one to
the XML element before deciding which. Placeholder data (made-up VAT numbers
and IBANs that fail their checksums) is reported, correctly, and counted
separately. Where an official schema validator exists (`xmllint` with the
published XSD), we also break invoices at random and check that both give the
same verdict.

## What it has been run on

| Test files | When | Before | After |
|---|---|---|---|
| CEN EN 16931 examples, 41 files (31 readable UBL or CII) | 2026-10-24 | 0 of 41 passed; 29 of 31 readable drew a finding | arithmetic false alarms fixed; what is left is placeholder data and lines whose stated net really is not quantity × price |
| KoSIT XRechnung test suite, 72 valid German invoices | 2026-10-26, 2026-11-28 | 72 of 72 drew a finding | six false positives fixed (below); no amount-due findings left |
| Peppol BIS 3.0 examples, 9 files, and the ZUGFeRD corpus's 51 XRechnung files | 2026-10-27 | 0 of 9 and 2 of 51 clean | Peppol files draw only placeholder findings; 8 of 51 clean, the rest placeholders and real line errors |
| ZUGFeRD corpus PDFs, 126 in its "correct" folders | 2026-10-29 | 40 opened, 5 clean | 104 opened, 18 clean; 24 are ZUGFeRD 1.0, which the tool names and does not read |
| Mustang project test PDFs, 36 from other generators | 2026-10-28 | 18 unwrapped | 19 (the rest hold no invoice XML) |
| Polish Ministry FA(3) templates, 14 files | 2026-10-27 | | verdict agrees with `xmllint` on all 14; 12 draw nothing, 2 are element-order faults in the templates |
| KSeF differential test: 6,550 broken variants of five FA(3) invoices | 2026-11-08 | | agrees with `xmllint` on every one |
| FatturaPA: the Agenzia delle Entrate's 6 samples and 9 from eigor | 2026-10-28 | one false positive (element order) | removed after reading the XSD |
| Rule authors' own good files for NLCIUS, CIUS-RO, CIUS-PT and ZATCA | 2026-11-11 | ZATCA 8 of 19 passed | ZATCA 18 of 19; a hang and two false rejections fixed |
| OpenPeppol PINT Singapore 1.4.1 and A-NZ 1.1.3, 40 files | 2026-11-11 | 0 of 40 | 39 of 40; the 40th has a real GST error |

The scripts are in the repository (`eval/official-examples.mjs`,
`eval/facturx-corpus.mjs`, `eval/phive-corpus.mjs` and others), and the test
files are read from their own repositories, not copied.

## The false alarms, by kind

### Arithmetic the standard allows

- **Negative invoices.** Peppol's own "negative invoice correction" example
  (negative net, tax, gross and header charge) was refused because we required
  totals to be non-negative. They now keep their sign and the arithmetic is
  still checked. A negative prepaid amount, as in a German insurance invoice,
  is accepted when the amount due follows from it.
- **Prepayments above the total.** A negative amount due is allowed by the
  standard (BR-CO-16 has no sign limit). We now accept it only when it equals
  gross minus prepaid plus rounding.
- **Rounding.** The payable rounding amount (BT-114) was left out of the amount
  due.
- **The zero-amount header charge.** Six XRechnung files carry a header
  allowance or charge of 0 in VAT category E, so EN 16931 lists a tax row of 0
  taxable and 0 tax that no line uses. We called it "a rate no line uses"
  (INV-038). A zero row is now accepted; a non-zero row with no line is still
  flagged.
- **Unit prices.** Prices were rounded to cents before multiplying, so 0.0088
  EUR per kWh became 0.01, and the price base quantity (BT-149) was ignored.
- **Floating point.** On five New Zealand PINT files, 69.99 − 10.00 came out as
  59.989999… and failed an equality inside an `or`, which our tolerance did not
  cover.
- **Third-party payments (2026-11-28).** XRechnung's extension case 05.01a
  lists mobile payments of 19.96 and 10.00 that the seller collects for other
  providers. In an extension file, KoSIT's BR-DEX-09 adds them to the amount
  due, so the invoice's 366.86 is right. We told the seller to change it to
  336.90, which would have broken a valid invoice. Fixed, with the extension's
  own checks on each payment.

### Elements we never read

- **Freight in ZUGFeRD EXTENDED.** Two "Warenrechnung" samples carry a 3.00
  freight charge as `SpecifiedLogisticsServiceCharge`, an element only the
  EXTENDED profile uses. We did not read it, so three totals looked wrong.
- **CII header allowances**, line allowances and charges, and a second
  `TaxTotal` in the accounting currency (BT-111) were all read wrongly in the
  first EN 16931 run, which is why none of the 41 passed.

### Codes and rules that were too strict

- **Payment means code 68** (online payment service) was called undocumented;
  the standard allows the whole UNCL 4461 list.
- **Direct debits** were asked for the seller's IBAN. A debit names the buyer's
  account.
- **Zero-rated lines (category Z)** were asked for an exemption reason. The
  standard says there is none.
- **Document type codes.** We knew nine UNCL 1001 codes; valid files use 204,
  387, 575, 877 and more.
- **Purchase order `NA`.** Peppol says to write `NA` when only a sales order
  exists; we called it a placeholder.
- **Official warnings counted as failures.** SimplerInvoicing's Dutch examples
  include 25 files that exist to show a warning. Official validators do not
  fail those, and now neither do we; warnings are still listed.
- **Romanian public buyers.** ANAF's examples put a bare fiscal code in a tax
  scheme with no VAT label. We read it as a VAT number; the EU rule only reads
  the scheme labelled VAT.
- **Saudi and PINT files** tripped EU-only checks (allowance reasons, bank
  accounts as BICs where Australia's field holds a BSB, Singapore's GIRO code
  `Z01`, exemption reasons on zero-rated GST). Under those rule sets the EU
  checks now step aside.
- **Out-of-date rules.** Current PINT files name their profile
  `urn:peppol:pint:billing-1@sg-1`; the rules we had loaded used the older
  identifier, so every current Singapore and A-NZ invoice got European rules.

### PDFs we could not open

- **A licence comment.** The official ZUGFeRD samples open their XML with a
  licence comment over 5 KB. We looked for the invoice root in the first 4,096
  bytes, so 59 valid PDFs were refused as "no invoice inside".
- **One bad attachment** (a report PDF, a mis-sliced stream) aborted the whole
  read on five files. It is now skipped.
- **A MIME type containing "stream".** A 2026 invoice made by Aspose.Words
  writes `/Subtype /application#2Foctet-stream`; our reader took that word as
  the start of the data and inflated garbage. It now wants the keyword followed
  by a line break.
- **Our own example PDFs had no pages.** When we checked a repaired Factur-X
  file with a second reader (poppler), the repair held, but `pdfinfo` showed the
  examples themselves had an empty page tree. They were rebuilt, and a test now
  checks repairs with poppler too.

### Inputs that froze the page

- **A regular expression on a Portuguese attachment rule.** One CIUS-PT rule
  uses `^(.{1,6826666})$`; the browser's XPath engine turned it into 4.4 GB of
  states. It is rewritten as a length test, and each of AMA's ten examples
  takes about 3 seconds.
- **Forty XML comments.** A pattern that recognised France's e-reporting file
  (Flux 10) backtracked about 2^n ways on n comments: 40 comments would have
  taken about half an hour. It now matches each comment once; 10,000 comments
  take under a millisecond. Our repository-wide ReDoS sweep had flagged it, but
  only ran when the sweeping tool itself changed
  ([that sweep](2026-11-15-five-regexes-that-could-hang-our-own-tools.md)).

## Real errors in official examples

Some findings are right, and we keep them:

- Lines that bill quantity 2 at 800 as 800, or 20 × 2.77 as 55.46, in the
  EN 16931 and ZUGFeRD files.
- OpenPeppol's Singapore PINT example 07 adds a 2,300 SGD transport charge at
  7% GST but states 0.00 GST on it, so 161.00 is missing. The official rules let
  it through; ours report it.
- FatturaPA sample FPR02: the first body's lines sum to 25.00, its summary base
  says 27.00.
- Placeholder VAT numbers and IBANs everywhere (`NL11 BANK 1111111111`, the
  partita IVA 01234567890), which would be refused on a real invoice.

## Speed on a slow connection

A checker you wait 17 seconds for gets closed. The country rules and code lists
ship as JavaScript so nothing leaves your machine, and Mexico's postal-code
catalogue alone is 481 kB. Measured on a throttled 1.6 Mbps connection in
Chromium (median of three runs against a local server, so the live site is
faster in absolute terms):

| Page | Before | After |
|---|---:|---:|
| Checker home page, first working button (2026-11-20) | 17.8 s | 0.77 s |
| Mexico CFDI page, RFC check (2026-11-22) | 5.7 s | 0.56 s |
| Brazil NF-e page, CNPJ/CPF check | 6.2 s | 0.69 s |
| [E-invoice creator](https://marisstella.app/einvoice-preflight/create), form totals | 17.1 s | 2.7 s |

The fix in each case: load the small check at once and fetch the full rule set
the first time the page is touched. Results were compared byte for byte before
and after. The measurements are in
[the 2026-11-20 note](../history/ci-perf-2026-11-20-einvoice-page-engine-on-demand.md)
and [the 2026-11-22 note](../history/ci-perf-2026-11-22-einvoice-explainers-on-demand.md).

Two smaller checks run on every change too: the country pages must all link
each other (a missing link to the Ethiopia page once left the suite red for
days, and a tolerated red test is where real regressions hide), and an
accessibility sweep (axe) found twelve unnamed fields in the creator's line
table, now named by their column headings.

## What this does not show

- **These are examples, not real business invoices.** Every corpus above was
  written by rule authors or tool makers. The checker has not yet been
  measured on exports from real ERP or accounting systems; if you have one you
  can share with the data removed, that is the most useful test left.
- **No portal's verdict was compared.** No tax portal, SdI, KSeF or Peppol
  access point has judged these files against our output.
- **Some formats are unread.** ZUGFeRD 1.0, EDIFACT, and Japan, Malaysia, UAE
  and Oman PINT; the KSeF check covers the schema, not KSeF's own business
  rules.
- **PDF/A conformance is not checked.** The ZUGFeRD corpus's "fail" folders
  fail for PDF/A or XSD reasons we do not test, so they prove nothing here.

For the case where an invoice has already come back, the XRechnung guide
[How to open an XRechnung you received](2026-11-28-how-to-open-an-xrechnung-you-received.md)
and the error list in
[74 e-invoice errors explained in three languages](2026-11-24-74-e-invoice-errors-explained-in-three-languages.md)
pick up from here. The longer write-up of the
[XRechnung test suite run](2026-10-25-72-german-invoices-five-false-positives.md)
has the counts per rule.

A paid service for accounting firms, checking many clients' invoices at once
and explaining each broken rule in German and French, is being built. Nothing
is on sale yet.
