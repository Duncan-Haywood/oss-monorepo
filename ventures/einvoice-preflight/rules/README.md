# Rule pages: e-invoice validation errors explained (EN, DE, FR, NL)

One page per high-traffic validation rule, in English (`en/`), German (`de/`)
and French (`fr/`), and in Dutch (`nl/`) for the EN 16931 and Peppol rules,
plus a hub per language and a language chooser (`index.html`). Dutch was added
on 2026-11-27 for Belgium, where Peppol e-invoicing between businesses has been
required since 1 January 2026, and for Dutch Peppol users; the BR-DE rules
concern German invoices only and stay in three languages. Served at `/einvoice-preflight/rules/`. People search the exact
rule id or message a portal or access point sent back ("BR-DE-15",
"Das Element Buyer reference (BT-10) muss übermittelt werden",
"PEPPOL-EN16931-R003"); each page answers what it means, the usual causes, how
to fix it, a minimal corrected XML snippet, and links the free checker. A paid
fix-and-explain service is linked as in development (early access) at
`/industries/eu-e-invoicing/`.

Covered: every BR-DE rule in the KoSIT XRechnung Schematron, every EN 16931 BR-nn and
BR-CO rule (since 2026-12-04) and every BR-DEC rule (since 2026-12-05), and 203 EN 16931 and Peppol BIS rules in all (with the six BR-CL code-list rules of 2026-12-06). The first were the rules that guard the fields
and sums invoices most often get wrong (15 added on 2026-11-29 in `data/en16931-b.json`: a missing line, VAT
category or breakdown, the seller's VAT number, rates on S and AE lines, the
reverse-charge and intra-community identifiers, delivery date and country, one E
breakdown, an empty IBAN, the document type code, BT-7 with BT-8, an empty
invoicing period; each explanation written from the rule's `test` expression in
both syntaxes). That selection is our judgement from the rules the checker's examples
and fixes hit, not a measured ranking of search volume.

Core fields (added 2026-11-30, `data/en16931-c.json`, all four languages): the 21 EN 16931 rules that
say a mandatory field is there, BR-01 to BR-15 (specification id, number, issue date, type code,
currency, seller and buyer name, address and country, the four totals) and BR-21 to BR-26 (line id,
quantity, unit code, net amount, item name, net price). The last test in `rules.test.mjs` takes away
each field from `../examples/ubl-invoice.xml` (made plain EN 16931) or `../examples/cii-invoice.xml`
and asserts exactly which rules fire, and that the snippets put back make the file clean. Writing them
turned up what the messages do not say: in UBL, BR-06 and BR-07 read only
`cac:PartyLegalEntity/cbc:RegistrationName`, so a name in `cac:PartyName` alone fails; a missing address
fires BR-08 (BR-10) alone in UBL but BR-08 with BR-09 (BR-10 with BR-11) in CII, whose country rule runs
from the document root; CII's BR-03 counts only a date with `format="102"`; BR-12 to BR-15 run inside
`cac:LegalMonetaryTotal`, so a file with no totals group at all draws BR-CO-15 and none of them; and
each missing total also breaks its sum rule (BR-12 with BR-CO-10, BR-15 with BR-CO-16), a missing
quantity BR-23 and a missing price BR-27.

Allowances, charges, periods, payee and items (added 2026-11-30, `data/en16931-d.json`, all four
languages): BR-31 to BR-33 and BR-36 to BR-38 (document-level allowance and charge: amount, VAT
category, reason), BR-CO-11 and BR-CO-12 (their sums), BR-41 to BR-44 (line allowance and charge),
BR-29 and BR-30 (invoice and line period end before start), BR-17 (payee name, not the seller), BR-48
(VAT rate in each breakdown), BR-55 (preceding invoice number) and BR-64, BR-65 (item identifier and
classification schemes). The last test in `rules.test.mjs` adds each piece to
`../examples/ubl-invoice.xml` (made plain EN 16931) or `../examples/cii-invoice.xml` with the totals
redone, takes one thing away and asserts exactly what fires, and that the snippets make the file clean.
Writing them turned up what the messages do not say: BR-CO-05 to BR-CO-08 (reason code and text agree)
have the test `true()` in validation-1.3.17, so they never fire (the test asserts that too); BR-33,
BR-38, BR-42 and BR-44 always fire with BR-CO-21 to -24, which run the same test, and an empty reason
element passes both; a discount entered only in the totals fails BR-CO-11 and BR-CO-13; a payee that
names the seller, or has only an identifier, fails BR-17 and in UBL also UBL-SR-19 to -21; an empty
preceding invoice number passes BR-55 in UBL and fails it in CII; an allowance code (95) on a charge is
BR-CL-20; a scheme written as a word ("GTIN", "CPV") fails BR-CL-21 or BR-CL-13 instead of BR-64 or
BR-65; and plain EN 16931 does not check that a line's net amount was reduced by its discount (Peppol's
R120 does).

The rest of the core rules (added 2026-12-04, `data/en16931-g.json`, all four languages): with these
22 (BR-CO-20 landed separately in `data/en16931-d.json`), every BR-nn and BR-CO rule of EN 16931 has a page (the last test in `rules.test.mjs` fails if one
is missing; the VAT-category -03, -04, -06 and -07 rules, BR-B, BR-IG, BR-IP, and most BR-CL
rules have none yet). The seller tax representative (BR-18, -19, -20, -56), gross price
(BR-28), VAT breakdown amounts and category (BR-45, -46, -47), card number (BR-51), supporting
document reference (BR-52), VAT accounting currency (BR-53), item attribute (BR-54), delivery country
(BR-57), and BR-CO-05 to -08, -20 and -21 to -24. The test puts each mistake into
`../examples/ubl-invoice.xml` (made plain EN 16931) and `../examples/cii-invoice.xml` and asserts
exactly what fires, and that every snippet is clean. Writing them turned up what the messages do not
say: BR-51 counts characters, so `411111******1111` fails like the full number, and it is a warning
in UBL (message BT-87) but fatal in CII (message BT-97, a typo for BT-87); in CII BR-53 also refuses a
tax currency equal to the invoice currency, which UBL accepts, and a missing amount adds BR-DEC-15; a
missing tax representative address is BR-19 alone in UBL but BR-19 with BR-20 in CII; an empty tax
representative VAT number passes BR-56 in UBL (BR-CO-09 fires) but fails it in CII; an empty delivery
country is BR-CL-14 in UBL and BR-57 with BR-CL-14 in CII; an empty item attribute value passes BR-54;
EN 16931 accepts a gross price of 150.00 less 20.00 next to a net price of 100.00 (Peppol's
PEPPOL-EN16931-R046 refuses it); a breakdown's missing amount always brings its category's sum rules.
BR-CO-05 to -08 never fire (test `true()`); their pages say so and point to the rule that does.
The paid edition's templates (`../../einvoice-pro/apps/einvoice-preflight/pro/explain-catalog-official.mjs`)
are rebuilt from these files, so a paying user gets the same explanation for these 22 rules.

Decimals (added 2026-12-05, `data/en16931-f.json`, all four languages): the other 20 BR-DEC rules
(BR-DEC-23 was already in `data/en16931.json`), so every EN 16931 two-decimal rule has a page: the
document-level allowance and charge amounts and bases (BR-DEC-01, -02, -05, -06), the totals
(BR-DEC-09 to -18), the VAT breakdown (BR-DEC-19, -20) and the line allowance and charge amounts and
bases (BR-DEC-24, -25, -27, -28). The test "decimal (BR-DEC) pages' claims hold" puts a third decimal
into each amount of `../examples/ubl-invoice.xml` and `../examples/cii-invoice.xml` and asserts exactly
which rules fire. What it turned up: these rules count the characters after the point, so a trailing
zero (12.500) fails, and UBL adds UBL-DT-01 on the same amount; but BR-DEC-13 and BR-DEC-15 (the VAT
totals) never fire in UBL, because their test compares `@currencyID` with a `cbc:DocumentCurrencyCode`
child that `cbc:TaxAmount` does not have (UBL-DT-01 catches the decimals instead), and in CII those two
compare values, so 48.500 passes and only a real third decimal fails.

Code lists, part 2 (added 2026-12-05, `data/en16931-cl.json`, all four languages): BR-CL-07 (the
invoiced object's scheme, UNTDID 1153), BR-CL-08 (a note's subject code, UNTDID 4451), BR-CL-13 (an
item classification's list, UNTDID 7143), BR-CL-15 (an item's country of origin), BR-CL-21 (an item's standard identifier
scheme) and BR-CL-26 (the delivery location's scheme); with BR-CL-19 and -20 (allowance and charge
reason codes, added with the BR-CO allowance pages), 20 code-list rules in all. The code names on
the pages were read from OpenPeppol's code list pages, whose lists match the rules' own exactly. The
code-list test in `rules.test.mjs` changes the two example invoices and checks each page's claim under
the official rules. What it found that the messages leave out: in UBL, BR-CL-08 reads the first two `#`
signs anywhere in a note, so a batch written `#A1B#` in the middle of the text fails, and a
four-letter code between them is not checked at all; ZZZ is a valid charge reason but not an
allowance reason; Kosovo's widely used XK fails BR-CL-15, while 1A (and XI for Northern Ireland)
passes, as UK and EL fail; BR-CL-21 and -26 check only that the scheme is on the ISO 6523 list,
so 0088 (a GLN) passes as an item's scheme; and a missing scheme passes BR-CL-07 and -26 (BR-64 still
requires one for an item's standard identifier).

Peppol Netherlands (added 2026-12-01, `data/peppol-nl.json`, all four languages): NL-R-001 to
NL-R-009, the rules OpenPeppol runs for a seller with a Dutch address (credit note's invoice
reference, seller, buyer and tax representative addresses, KVK or OIN legal identifiers, payment
instructions, the six allowed payment means codes, an order line reference with no order number).
The last test in `rules.test.mjs` makes a clean Dutch-to-Dutch invoice from
`../examples/ubl-invoice.xml` (and `../examples/cii-invoice.xml`) and asserts what fires. What the
messages do not say: NL-R-001, -002, -003, -007 and -009 look only at the seller's country, so a
Belgian buyer's invoice fails NL-R-007 the same way, while NL-R-004, -005 and -008 need both parties
Dutch; payment means 31 and 42 fail NL-R-008; a street in a second address line fails NL-R-002 and
an empty post code element is PEPPOL-EN16931-R008 instead; NL-R-003 checks only an identifier that
is there, and a nine-digit KVK number passes it with the warning PEPPOL-COMMON-R054.

VAT categories (added 2026-11-30, `data/en16931-e.json`, all four languages): the 32 rules that tie a VAT
category to the file's numbers, for E (exempt, which German Kleinunternehmer use under § 19 UStG), AE
(reverse charge), K (intra-community supply, BR-IC), G (export), O (not subject to VAT) and Z (zero
rated): BR-AE-01, -08, -09; BR-E-02, -05, -08, -09; BR-G-01, -02, -05, -08, -09, -10; BR-IC-01, -05,
-08, -09, -10; BR-O-01, -02, -05, -08 to -12; BR-Z-01, -02, -05, -08, -09; and BR-S-10. The last test
in `rules.test.mjs` builds a one-line invoice in each category from `../examples/ubl-invoice.xml` and
`../examples/cii-invoice.xml`, checks it is clean, puts in each mistake and asserts exactly what fires,
and that every snippet makes the file clean. Writing them turned up what the messages do not say: a
tax number (BT-32, scheme FC) satisfies BR-E-02 and BR-Z-02 but then BR-CO-26 wants BT-29 or BT-30,
while BR-G-02 and BR-IC-02 accept only a VAT number; an O line with rate 0 fails BR-O-05 (the rate must
be absent) and BR-O-02 also refuses the buyer's VAT number; the -08 sums are exact in UBL and allow under
1.00 in CII, except BR-O-08, exact in both; a breakdown entry with no line of its category fails -01 in
CII but only -08 in UBL; in CII BR-O-11 and BR-O-12 run the same test and fire together; an empty
exemption reason passes BR-IC-10, BR-G-10 and BR-O-10 in both syntaxes, while BR-S-10 fails even an
empty one; a non-zero -09 tax amount also fails BR-CO-17 and BR-CO-14 or BR-CO-15.

France (added 2026-11-29, `data/br-fr.json`): 13 of FNFE-MPE's BR-FR rules, the ones the
approved platforms apply since the 2026 reform, in English and French only (`SOURCES.brfr.required`):
BR-FR-01, -02, -04, -05, -08, -10, -11, -12, -13, -21, -CO-04, -CO-05, -CO-07. FNFE files several
checks under one rule code (`BR-FR-12_BT-49`); a page is per code, taken from the head of the
message, not the check id, because one check's id and message disagree (`BR-FR-08_BT-151-2` is a
BR-FR-15 message). The page quotes FNFE's French messages (UBL and CII) and, on the English page,
our translation from `../plain/br-fr-en.json`. `pages.mjs` maps each check id to its page
(`ALIASES`), so a BR-FR finding in the checker links to it. A test in `rules.test.mjs`
runs FNFE's own example invoice (`../fixtures/fr-fnfe/uc1-en16931-ubl.xml`) with one thing
changed and asserts which BR-FR rules fire, so each page's claims hold. Writing them turned up two
things the message does not say: BR-FR-21 passes a buyer address that is the SIRET (it begins with
the SIREN) and passes when the buyer's SIREN is absent (`starts-with` an empty string; BR-FR-11
fires instead), and an already-paid framework (S2) that exempts a past due date from BR-FR-CO-07
brings in BR-FR-CO-09 (prepaid amount equal to the total, nothing left to pay).

Peppol batch 2 (added 2026-11-30, `data/peppol-b.json`, all four languages): PEPPOL-EN16931-R002
(notes), -R040, -R041, -R042 (allowance and charge percentage and base), -R044 (price charge), -R061
(direct debit mandate), -R110, -R111 (line periods), -R130 (price base quantity unit) and
PEPPOL-COMMON-R043 (Belgian enterprise number, scheme 0208), chosen for Belgian senders on Peppol since
1 January 2026. The last test in `rules.test.mjs` makes `../examples/ubl-invoice.xml` a Belgian Peppol
invoice (and `../examples/cii-invoice.xml` a Peppol CII one), puts each mistake in and asserts what
fires and what passes. Writing them turned up what the messages do not say: in CII, R002 has no German
exception and refuses even one note that carries a subject code; R040 allows 0.02 of difference and a
percentage written as a fraction (0.1) fails it; R044 refuses `False` with a capital; R061 looks for
the CII mandate in the payment terms, not the payment means; R110 and R111 run only when the invoice
period has that start or end date. Two Dutch examples elsewhere (`cvd-co.json`, `en16931-b.json`) gave
`BE0123456789`, which fails the mod-97 sum, and now give `BE0123456749`.

XRechnung BR-TMP and extension rules (added 2026-11-29, `data/br-tmp-dex.json`, English, German and
French): every BR-TMP rule (BR-TMP-2 to -7 and -CVD-01; they run on every XRechnung, not only an
extension) and three BR-DEX rules of the XRechnung extension: BR-DEX-01 (attachment MIME codes), -09
(amount due with third-party payments) and -15 (sub-invoice lines in CII). BR-DEX-02 to -08 and -10
to -14 have no page yet. The last test in `rules.test.mjs` puts each mistake into
`../examples/ubl-invoice.xml` or `../examples/cii-invoice.xml` (made an XRechnung) and asserts what
fires. Writing them turned up three things the messages do not say: BR-TMP-3 compares the gross and
net base quantities as text, so `1` and `1.0` are rejected, and a unit code on the net price alone
passes although the message says it must then be on the gross price too; an `application/xml`
attachment, which the BR-DEX-01 message allows in the extension, still fails the core rule BR-CL-24
in the same run; and an extension invoice whose amount due includes a third-party payment, as
BR-DEX-09 requires, fails BR-CO-16, which knows nothing of those payments. The pages say so and tell
the reader to ask the recipient how its validator treats extension files.

## How it is built

```sh
node rules/build.mjs          # from ventures/einvoice-preflight; rewrites en/, de/, fr/, nl/, index.html
node --test rules/rules.test.mjs
```

- `data/*.json`: our explanations, one entry per rule (format in
  `data/SCHEMA.md`). Edit these, then rebuild.
- The official message, severity and syntaxes (UBL, CII) are read from the
  compiled official Schematron in `../plain/` at build time, never typed by hand.
- `build.mjs`, `SOURCES`: the release each rule set is cited as, with the
  upstream commit `../plain/manifest.json` records. The test fails if the
  compiled sets are rebuilt from another commit, so the citation on every page
  is updated with them.

## Sources and licences

| Rules | Source | Version cited | Licence |
|---|---|---|---|
| BR-DE-* | [KoSIT xrechnung-schematron](https://github.com/itplr-kosit/xrechnung-schematron/tree/v2.6.0) | v2.6.0 (for XRechnung 3.0). The compiled set is from master `7e3ddbe`, one commit after the tag, which changed only CHANGELOG.md and build.xml | Apache-2.0 |
| BR-*, BR-CO-*, BR-S-* ... | [ConnectingEurope eInvoicing-EN16931](https://github.com/ConnectingEurope/eInvoicing-EN16931/tree/validation-1.3.17) (CEN/TC 434) | validation-1.3.17 (`6e35e0a`) | EUPL-1.2 |
| PEPPOL-EN16931-* | [OpenPEPPOL peppol-bis-invoice-3](https://github.com/OpenPEPPOL/peppol-bis-invoice-3/tree/3.0.22) | 3.0.22 (`38d693d`) | MPL-2.0 |
| BR-FR-* | [FNFE-MPE France_RFE](https://github.com/fnfempe/France_RFE/tree/97ba0f3d4ef2abed5780e9490d5c3a2be832ab1d), BR-FR Schematron (XP Z12-012) | 1.4.0.04 (`97ba0f3`) | Apache-2.0 |

The tag-to-commit mapping was read with `git ls-remote` on 2026-11-24. Each page
quotes only the one official message of its rule, with the source named and
linked; the explanation, causes, fix and XML are this project's own (FSL-1.1-MIT, the venture's licence). Not
tax or legal advice: the pages say what a rule checks and how a file passes it,
never which VAT treatment applies to a sale.

## Tests (`rules.test.mjs`)

- every rule id exists in the official rule set version its page cites;
- the cited commits equal `../plain/manifest.json`;
- the whole BR-DE set is covered and at least 30 EN 16931 / Peppol rules;
- every entry has title, meaning, 2-5 causes and 2-5 fix steps in English, German and French, and every
  EN 16931 and Peppol entry also in Dutch, with the same number of causes and steps as the English and
  every business term, rule id, element name, URN and amount the English names (the Dutch text was
  written by an agent and has not been read by a native speaker);
- a page's hreflang alternates are exactly the languages its rule has;
- every XML snippet is a well-formed fragment with the right syntax's prefixes;
- the committed pages equal what `build.mjs` writes;
- each page quotes the official message, links its source, the checker and early access, carries the disclaimer and hreflang alternates, and has no price claim;
- titles at most 70 characters, FAQ markup matches visible headings.
