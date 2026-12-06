# E-invoice fix-and-explain: roadmap

Bet #3 in oss-monorepo `portfolio/monetization/bets.md`: German and French SMEs and their
accountants, ahead of the issuing mandates (Germany: prior-year turnover above €800k from
1 January 2027, everyone from 1 January 2028; France: SMEs from 1 September 2027). The
marketing site is `apps/einvoice-site`. Rules for this app: `pro/README.md` and the root
`CLAUDE.md` (validity is decided by deterministic code only; the model only explains).

## Done

- Sammelrechnung front door and delivery-note reference (2026-12-04, e-rechnung-sammelrechnung): the creator
  writes BT-16 (`despatch_reference`, UBL `DespatchDocumentReference`, CII `DespatchAdviceReferencedDocument`)
  and, in CII, the line note BT-127 it already wrote in UBL; both editions, the form field on the creator
  pages ("Lieferschein-Nr."). Free page `e-rechnung-sammelrechnung.html` measures 13 ways to carry three
  delivery notes (`sammelrechnung-bench.mjs`): only three references in a UBL header are rejected (UBL-SR-03).
  Not done: three references in a CII header pass every official rule and the built-in checks too; a
  built-in warning for it was left out because rule numbers INV-080/081 are taken by open PRs and would
  collide while main is frozen. The paid layer's explanation catalogue has no entry for UBL-SR-03,
  UBL-CR-529 or CII-SR-173 yet (not checked).
- Every EN 16931 decimal rule explained without a model (2026-12-05, br-dec-rule-pages): the 20 BR-DEC rules
  that had no text (document allowance and charge amounts and bases, the totals, the VAT breakdown, line
  allowance and charge amounts and bases) gained free rule pages in EN/DE/FR/NL
  (`ventures/einvoice-preflight/rules/data/en16931-f.json`), and `pro/explain-catalog-official.mjs` now holds
  242 official rules (was 222). Of the 223 EN 16931 rule ids, 148 now have a template (was 128); 75 still fall
  back to the checker's English message without a model key. Each claim is checked under the official rules in
  UBL and CII (free edition `rules/rules.test.mjs`, "decimal (BR-DEC) pages"), which found that BR-DEC-13 and
  BR-DEC-15 can never fire in UBL (their XPath looks for `cbc:DocumentCurrencyCode` under `cbc:TaxAmount`), so
  UBL-DT-01 is what reports those decimals, and that in CII they compare values (48.500 passes). Next by the
  same measure: the VAT-category allowance and charge rules (BR-AE/E/G/IC/IG/IP/O/S/Z-03, -04, -06, -07,
  about 36) and BR-CO-25 (BR-CO-20 to -24 are done, entry below), which together would bring EN 16931 to about 185 of 223.

- Lieferschein, Vertrag und Projekt (2026-12-06, e-rechnung-lieferschein): the free edition's UBL and CII readers
  read BT-16 (Lieferschein), BT-15 (Wareneingang), BT-12 (Vertrag) and BT-11 (Projekt), the viewer shows them, the
  creator writes them (BT-11 in a UBL credit note as an AdditionalDocumentReference typed 50) and the new INV-090
  flags one that is empty, a placeholder or over 70 characters; `lieferschein-bench.mjs` measured an empty BT-16
  passing every official rule. The § 13b creator example now carries its Bauvorhaben in BT-11, not BT-13. INV-090 is
  in `pro/explain-catalog.mjs` and `-nl.mjs`. Ported to this copy the same day (port-generate): `ubl.mjs` and
  `cii.mjs` read the four references, `generate.mjs` writes them, `reference.mjs` raises INV-090, `create.html`
  has Contract (BT-12) and Project (BT-11) fields beside the delivery note, and the error-code page has the INV-090
  row (`document-references.test.mjs`). The BT-6 ISO 4217 list check (INV-071, BR-CL-05) came over with it. Not
  ported: the free viewer (this copy has none) and the Python CLI's readers.

- Allowance and charge reason codes and line periods explained without a model (2026-12-02,
  br-co-allowance-reason-pages): BR-CL-19 (allowance reason, UNCL 5189), BR-CL-20 (charge reason, UNCL 7161)
  and BR-CO-20 (line period with no date) gained free rule pages in EN/DE/FR/NL
  (`ventures/einvoice-preflight/rules/data/en16931-cl.json`, `en16931-d.json`), and BR-CO-21 to -24, which run
  exactly BR-33/-38/-42/-44's test on the same context, are explained with that page's text and linked to it
  (`TWINS` in `pro/build-official-catalog.mjs`; `pro/explain.mjs` follows `page`). `pro/explain-catalog-official.mjs`
  holds 222 ids (was 215). Each page claim is checked under the official rules in UBL and CII (free edition
  `rules/rules.test.mjs`, "allowance and charge reason-code pages"); `pro/explain-official.test.mjs` compares each
  twin's context and test with its page rule's in `plain/en16931-ubl.json`, `-cii.json` and `-1.3.8-ubl.json`. Code
  names come from OpenPeppol's `structure/codelist/UNCL5189.xml` and `UNCL7161.xml` (peppol-bis-invoice-3, master,
  read 2026-12-02); they showed the BR-33 page's "100 special agreement" was wrong (100 is Special rebate, 64
  Special agreement), fixed in four languages. Not done: BR-CL-07, -08, -13, -15, -21, -26 have no page; native
  reads of the DE/FR/NL texts; BR-CO-05 to -08 (always true) are not explained, as they never fire.

- Document-level allowances and charges in the paid layer (2026-12-03, pro-allowance-rules): the built-in INV rules fold
  header discounts and surcharges into the net total (INV-014) but never read their VAT category or the stated
  allowance and charge totals, so a file that failed BR-32, BR-37, BR-CO-11 or BR-CO-12 came back clean unless the
  official rules were installed (the gap the Skonto and Rundungsdifferenz entries below name). `pro/rules.mjs` now
  adds `PRO-ALW-001` (an allowance or charge with no VAT category; allowances or charges with no BT-107 / BT-108,
  with the total to add) and checks BT-107 / BT-108 exactly in `PRO-SUM-001`; line-level and price-level allowances
  and commented-out blocks are skipped. Explanations in EN/DE/FR/NL. `pro/allowance-rules.test.mjs` builds 48
  variants (UBL and CII; allowances and charges with a category, none, or a category with no code; negative
  amounts; totals exact, one euro off or missing) and requires the same BR-32/37/CO-11/CO-12 findings, one per
  finding, as the official EN 16931 Schematron (`plain-node.mjs`): 48 of 48 agree. The site's "our own checks" line
  says so in EN/DE/FR/NL. Not done: line-level allowances (BG-27/28: BR-41/42/43/44) and the allowance base and
  percentage (BR-CO-21..) are not in the paid layer; no repair pass adds the missing total or category.
- Preiseinheit in der E-Rechnung (2026-12-02, e-rechnung-preiseinheit): a German front-door page in the free edition,
  `e-rechnung-preiseinheit.html`, for a price per 100 units (base quantity BT-149, unit BT-150). `preiseinheit-bench.mjs`
  turns the creator's example's second line into 400 screws at 12.50 per 100 and changes one thing at a time, in UBL
  and CII (9 variants): three correct forms pass; no official XRechnung rule recomputes the line net, so a missing base
  quantity, base 0 and base -100 pass them (INV-012 catches them); a stray base quantity on a per-piece price and a base
  unit unlike the quantity's passed every check, built-in too. New INV-081 warning (`units.mjs` `inspectBaseQuantity`,
  both editions) names both readings of the net. Linked from the German checker and the Rabatt page, error-code page,
  sitemap, llms.txt/llms-answers.txt. INV-081 is explained in EN/DE/FR/NL in the paid catalogue (`pro/explain-catalog*.mjs`) and on both
  editions' error-code pages. Not done: the gross price (BT-148) with its own base quantity is not measured; the Python CLI is silent on it.
- Lieferadresse in der E-Rechnung and XR-017/XR-018 (2026-12-05, e-rechnung-lieferadresse): a German
  front-door page in the free edition, `e-rechnung-lieferadresse.html`, for a deliver-to address (BG-13,
  BG-15) such as a building site. `lieferadresse-bench.mjs` writes the creator's example invoice twelve
  ways in UBL and CII: four correct forms pass; the official rules refuse no post code, no city, post code
  and city in one field (BR-DE-11, BR-DE-10), no country (BR-57), "Deutschland" for DE (BR-CL-14) and a
  GLN with scheme "GLN" (BR-CL-26); the address only in a note, and the site as the buyer's address, pass
  everything. The checker's own rules flagged none of the six: the UBL and CII readers did not read BG-15.
  Both editions now read it (`delivery_address`: city, post code, country) and the XRechnung profile adds
  `XR-017` (city or post code missing) and `XR-018` (country missing or not two capital letters), with
  explanations in en/de/fr/nl in the paid catalog. Tests: `e-rechnung-lieferadresse.test.mjs` (page rows
  bound to the bench), `profile.test.mjs` in both editions. Not done: BR-CL-26 (delivery location id
  scheme) as a built-in rule; BR-57/BR-CL-14 for profiles other than XRechnung (the rule ids live in the
  XRechnung profile to avoid clashing with open PRs' INV numbers); a fix that splits "21335 Lüneburg".
- VAT category codes outside EN 16931 and INV-079 (2026-12-05, vat-category-code-list): closes the "code AA
  caught only by the official rules" gap the mixed-rates entry below left. `tax.mjs` `inspectVatCategoryCodes`
  (same file in both editions, wired into both `checks.mjs`) reports an error on a line, VAT breakdown row or
  document allowance/charge whose category is not one of the ten codes BR-CL-17/18 take from UNCL 5305 (S, Z, E,
  AE, K, G, O, L, M, B) or is written in lower case, with its own wording for AA ("lower rate": use S with 7), H,
  a rate written as the code (19) and any other code; one finding per distinct code. Only on EN 16931 documents
  (BT-24 starts `urn:cen.eu:en16931:2017`, not `#conformant` Factur-X Extended, not CIUS-PT, whose rules take
  other codes); Peppol PINT, national formats and JSON drafts without BT-24 are left alone. Measured:
  `steuersaetze-bench.mjs`'s AA case moved from "keine Meldung" to INV-079 (the page's table and text updated,
  bound by `steuersaetze.test.mjs`, which also unit-tests the scope). Explained in EN/DE/FR (`pro/explain-catalog.mjs`)
  and NL, listed on both error-code pages and in the free `llms.txt`. The BR-CL-17/18 fix text in
  `schematron-fixes.mjs` named nine codes and now names B too. Not done: the Python CLI does not report INV-079
  (nor INV-078); `rules/en/br-co-04.html` still lists nine codes (generated from the rules data); native reads of
  the new DE/FR/NL strings.
- Official rule families explained without a model (2026-12-04, official-rule-families): the quality audit's open
  claims gap (Known gaps below) measured: of the 1,796 rule ids in the six EN 16931, XRechnung and Peppol
  Schematron files the paid edition runs, 202 had a model-free text, so in a deployment with no model key the
  other 1,594 came back as the checker's English message. Most of them are syntax-binding rules that say the
  same thing about a different element (UBL-CR "should not include the …", CII-SR/CII-DT "should not be
  present" / "shall not be used", UBL-SR/CII-SR "shall occur maximum once", BR-DEC decimals).
  `pro/explain-families.mjs` writes one EN/DE/FR/NL text per family, fills in only the name the official
  message gives (rejecting anything but a plain element, attribute or BT name), follows the finding's severity
  (a warning says it does not reject the invoice on its own; 40 of the CII-SR "should not be present" checks are
  fatal), and marks the text as general. Now 1,517 of 1,796 ids (84%) are explained without a model, 351 of
  the 588 fatal ones. `pro/explain-families.test.mjs` (5) walks every family check in the compiled Schematron
  and holds coverage at 1,300 or more, checks each text quotes only the message's own name and adds no number.
  Not done: the 279 left (DE-R, the national Peppol rules DK/SE/IS/GR/NO/IT, BR-IG/IP/AE/E/G/IC/S/Z/O VAT
  categories, the rest of BR-CO, PEPPOL-COMMON); native reads of the DE/FR/NL family texts.

- Payment terms past year 9999 ported from the free edition (2026-12-01, port-terms; free PR #21116): a
  `payment.terms_days` so large the issue date plus it falls after 9999-12-31 (or past what a JS Date holds)
  now returns INV-054 telling the user to correct `terms_days`, instead of "Set due_date to NaN-NaN-NaN" or a
  five-digit year the checker itself rejects; an expected date before year 1000 keeps four year digits. Ported
  with the red team's tests (`terms.test.mjs`, the ABA prefix and DK/LI bank-code boundaries in `bic.test.mjs`,
  an array period in `period.test.mjs`); `edition_drift.py --slug einvoice-preflight` now reports no drift.
  The ES/HU/MC/PT/SM two-slice bank-code cases from the free `bic.test.mjs` followed on 2026-12-02 (PR #21241).
- Margin scheme (§ 25a UStG) and INV-083 (2026-12-04, e-rechnung-differenzbesteuerung): the free German front-door
  page `ventures/einvoice-preflight/e-rechnung-differenzbesteuerung.html` for used-car dealers and second-hand,
  art and antiques traders (category E, "Gebrauchtgegenstände/Sonderregelung", VATEX-EU-F; a dealer invoice changed
  16 ways, `differenz-bench.mjs`, bound by `differenzbesteuerung.test.mjs`). The car under AE with the reverse-charge
  code (advice found online), missing statutory wording and a mismatched scheme code passed every official rule:
  `tax.mjs` `inspectMarginScheme` now warns (INV-083) in both editions, explained in EN/DE/FR/NL. UBL and CII
  breakdown rows now carry their own exemption reason. INV-075 no longer calls a listed VATEX code in lower case an
  error (BR-CL-22 upper-cases it; now a warning). Not done: whether the e-invoice mandate covers § 25a sales could
  not be read from the session (BMF letter and statute sites blocked), so the page says so instead of answering;
  AE or S with no scheme wording and the margin shown as a 19 % line still pass everything; the Python CLI does not
  report INV-083; native German read of the page.
- Mixed 7 % and 19 % rates and INV-078 (2026-12-02, e-rechnung-mehrere-steuersaetze): the free German front-door
  page `ventures/einvoice-preflight/e-rechnung-mehrere-steuersaetze.html` (one VAT breakdown row per rate; a discount
  or shipping charge on the whole invoice split between the rates; a bookshop invoice changed 14 ways,
  `steuersaetze-bench.mjs`, bound by `steuersaetze.test.mjs`). The measurement found the rate written as 0.07, a 5 %
  rate and a blended 12.66 % line passing every check, built-in and official: `tax.mjs` `inspectGermanVatRates` now
  warns (INV-078) on a German seller's S rate other than 7 or 19 (5 and 16 in the second half of 2020), in both
  editions, explained in EN/DE/FR/NL in the paid catalogue. Not done: (code AA is caught built-in since 2026-12-05, INV-079, entry above); a discount or shipping booked at one rate passes everything; native German read of the page.
  (The Python CLI reports INV-078 since 2026-12-04, python-inv-078: `tax.py`, word-for-word parity with `tax.mjs`
  tested under Node.)

- Facture électronique pour les experts-comptables (2026-12-01, facture-electronique-expert-comptable): a French
  front-door page for the bet's paying buyer, `facture-electronique-expert-comptable.html` in the free edition,
  the counterpart of `e-rechnung-steuerberater.html`. `expert-comptable-bench.mjs` reruns the five French benches
  (mentions-2026, micro-entrepreneur, avoir, facture-btp, facture-acompte) and keeps the 42 cases their own pages
  call wrong: 28 rejected by the official EN 16931 + BR-FR rules, 1 flagged by the built-in check only (buyer
  SIREN missing without the BAR note), 2 warnings only (INV-066, INV-070), 11 passing every rule (operation
  category, VAT-on-debits option, delivery address, negative cancellation with no reference, 20 % VAT on a
  reverse-charge site, retention as a discount, a final invoice charging the deposit again or deducting it net).
  Those 11 are the page's review list, the case for a per-client review service; the test binds the table and
  counts to the bench. Linked from six French pages, the sitemap and llms.txt. Not done: no new French legal
  source was read (no outside host reachable); the page restates only what the five source pages cite, and the
  dashboard has no "relecture" checklist per client yet (waits on demand).
- SEPA direct debit (2026-12-01, e-rechnung-lastschrift): the creator writes payment means 59 with BG-19 (mandate
  reference BT-89, creditor identifier BT-90, customer IBAN BT-91) in UBL and CII and leaves the seller's IBAN out
  (BR-DE-25-b); both readers read BG-19; INV-087 refuses a creditor ID (ISO 7064 mod 97-10) or debited IBAN with bad
  check digits and warns on a 59 without the three details; explain catalog entries in en/de/fr/nl. Both editions
  (`directdebit.test.mjs`). German front-door page `ventures/einvoice-preflight/e-rechnung-lastschrift.html`, bound to
  `lastschrift-bench.mjs` (9 files): the official rules let through a missing mandate reference and a mistyped
  creditor ID and only note a mistyped customer IBAN (BR-DE-20). Not done: the create form (`create-form.mjs`) has
  no direct-debit fields yet (JSON and API drafts only), the CSV import has no columns for them, the Python CLI does
  not run INV-087, and no repair in `pro/fixes.mjs` (a typo has no one right answer to repair to).
- Tax-exempt lines and INV-075 (2026-12-01, e-rechnung-steuerfrei): the free front-door page
  `ventures/einvoice-preflight/e-rechnung-steuerfrei.html` (when § 4 UStG supplies need an e-invoice, quoting § 14 Abs. 2
  UStG and UStAE 14.1 as amended on 15 Oct 2025; a mixed E + 19 % invoice changed 14 ways, `steuerfrei-bench.mjs`,
  bound by `steuerfrei.test.mjs`). The measurement found a made-up VATEX code (`VATEX-DE-4-14`) failing BR-CL-22 while
  the built-in checks said nothing: `tax.mjs` `inspectExemptionReasonCodes` now reports INV-075 against the 106 codes
  in `vatex-codes.mjs` (a test fails if BR-CL-22 in `plain/en16931-ubl.json` drifts), in both editions, with
  EN/DE/FR/NL explanations in the paid catalogue. Not done: Z with an exemption reason (BR-Z-10) and O beside other
  categories (BR-O-02/-11/-12) are still caught only by the official rules; a VATEX code that contradicts the reason
  text (education code, medical reason) is caught by nothing; native German read of the page.
- Rent and standing invoices (2026-12-01, e-rechnung-vermietung): German front-door page
  `ventures/einvoice-preflight/e-rechnung-vermietung.html` for landlords and property managers (exempt residential
  letting vs. commercial rent with the § 9 option, the Dauerrechnung, the lease as attachment), bound by its test to
  `vermietung-bench.mjs`: a commercial rent XRechnung written 8 ways. A start-only period passes every official rule
  (BR-CO-19), end before start is BR-29, an exempt line without reason BR-E-10, no period only BR-DE-TMP-32. Fix in
  both editions: INV-042 refused a start-only (or end-only) period the official rules accept; it is now a warning,
  and the paid explanations (en/de/fr/nl) say one date alone is allowed. Not done: legal points read from ETL's
  summary, not the BMF letter (bundesfinanzministerium.de 503 from this session); no UBL variant of the bench; no
  check that a Dauerrechnung says it is one.
- Facture électronique pour les experts-comptables (2026-12-01, facture-electronique-expert-comptable): a French
  front-door page for the bet's paying buyer, `facture-electronique-expert-comptable.html` in the free edition,
  the counterpart of `e-rechnung-steuerberater.html`. `expert-comptable-bench.mjs` reruns the five French benches
  (mentions-2026, micro-entrepreneur, avoir, facture-btp, facture-acompte) and keeps the 42 cases their own pages
  call wrong: 28 rejected by the official EN 16931 + BR-FR rules, 1 flagged by the built-in check only (buyer
  SIREN missing without the BAR note), 2 warnings only (INV-066, INV-070), 11 passing every rule (operation
  category, VAT-on-debits option, delivery address, negative cancellation with no reference, 20 % VAT on a
  reverse-charge site, retention as a discount, a final invoice charging the deposit again or deducting it net).
  Those 11 are the page's review list, the case for a per-client review service; the test binds the table and
  counts to the bench. Linked from six French pages, the sitemap and llms.txt. Not done: no new French legal
  source was read (no outside host reachable); the page restates only what the five source pages cite, and the
  dashboard has no "relecture" checklist per client yet (waits on demand).
- Kleinbetragsrechnung und E-Rechnung (2026-12-01, e-rechnung-kleinbetragsrechnung): a German front-door page in
  the free edition, `e-rechnung-kleinbetragsrechnung.html`, for invoices up to 250 euro gross (§ 33 UStDV), which
  may stay paper or PDF. `kleinbetrag-bench.mjs` writes a complete 142.80 euro XRechnung and ZUGFeRD (CII) and leaves
  out one § 33 omission at a time: no invoice number BR-02, no buyer BR-07/BR-10/BR-11, no VAT ID or tax number
  BR-CO-26/BR-S-02 (+BR-DE-16 as XRechnung), no BT-10 BR-DE-15 and no payment means BR-DE-1 (XRechnung only), no
  delivery date only BR-DE-TMP-32 (information); the § 33 fields alone fail nine rules as XRechnung, six as
  ZUGFeRD. The page's test binds every row. Linked from the German checker, Pflicht 2027, Kleinunternehmer page,
  sitemap, llms.txt/llms-answers.txt; the customer rules post gained a section. Not done: the built-in rules miss a
  ZUGFeRD file with no VAT ID and no tax number (only the official BR-CO-26/BR-S-02 catch it); the statute and BMF
  FAQ were not re-read on 2026-12-01 (both refused the session), so the page cites the 2026-11-28 reading.
- Bestellnummer in der E-Rechnung (2026-12-03, e-rechnung-bestellnummer): a German front-door page in the free
  edition, `e-rechnung-bestellnummer.html`, for the buyer's purchase order number (BT-13), the seller's order number
  (BT-14) and the per-line order reference (BT-132). `bestellnummer-bench.mjs` takes the creator's example (Leitweg-ID
  plus PO-77) and changes one thing at a time, in UBL and CII (13 variants, one UBL-only): no official rule refuses
  any of them; only an empty order number is flagged, by INV-048. Fix found by the bench: the CII reader (both
  editions' `cii.mjs`) dropped an empty `IssuerAssignedID`, so INV-048 fired for UBL but not CII; it now keeps "".
  The page's test binds every row; the paid edition has `cii-empty-order.test.mjs`. Linked from the German checker and
  the Leitweg-ID page (which named BT-13 "Auftragsreferenz"; now "Bestellreferenz"), sitemap, llms.txt and
  llms-answers.txt. Not done: two BT-13s, a UBL OrderReference without cbc:ID and an out-of-sequence OrderReference
  pass the built-in and KoSIT Schematron rules; the KoSIT XSD stage was not run here, and the readers silently take
  the first order number (a built-in cardinality/sequence check for UBL/CII headers would catch all three).
- Bankverbindung in der E-Rechnung (2026-12-05, e-rechnung-bankverbindung): a German front-door page in the free
  edition, `e-rechnung-bankverbindung.html`, for the payment instructions (BG-16: BT-81 means code, BT-84 IBAN,
  BT-86 BIC). `bankverbindung-bench.mjs` places 17 variants byte for byte into the creator's example, in UBL and
  CII: three correct forms and spaced IBAN groups pass; the official rules refuse no payment means (BR-DE-1), 30/58
  without an IBAN (BR-DE-23-a, plus BR-61 in UBL, CII-SR-470 in CII) and a means written as a word (BR-CL-16). A
  wrong IBAN check digit, a placeholder IBAN, a short IBAN and a bare account number only get the official warning
  BR-DE-19 and pass; the built-in INV-024/025 refuse them. Fix found by the bench: the CII reader (both editions'
  `cii.mjs`) never read BICID, so a 9-character BIC passed CII silently while UBL got INV-026; it now reads it as
  `ubl.mjs` does (test in both `cii.test.mjs`). The page's test binds every row. Sitemap, llms.txt and
  llms-answers.txt updated. Not done: a lower-case IBAN gets BR-DE-19 from the official rules and nothing built-in;
  means code 1 ("not defined") with an IBAN passes everything; direct debit (59) is PR #21268's page; the Python
  reader has no BIC either; linked from the Skonto page.
- Rabatt in der E-Rechnung (2026-12-01, e-rechnung-rabatt): a German front-door page in the free edition,
  `e-rechnung-rabatt.html`, for a discount or charge on the whole invoice (BG-20/BG-21). `rabatt-bench.mjs` takes the
  creator's example with a 20.00 EUR allowance at 19 % and changes one thing at a time, in UBL and CII (14 variants):
  four correct forms and a discount line with quantity -1 pass; the official rules refuse eight (BR-33/BR-CO-21,
  BR-CL-19, BR-32, BR-CO-11, BR-CO-13/15, BR-S-08/09/BR-CO-17, BR-27); a percentage that does not match the amount
  passes them all and only INV-051 sees it. Fix found by the bench: the CII reader (both editions' `cii.mjs`) dropped
  ReasonCode, BasisAmount and CalculationPercent, so a CII allowance with only code 95 got a false INV-052 and a
  wrong percentage went unflagged; it now reads them as `ubl.mjs` does. The page's test binds every row. Linked from
  the German checker and the Skonto page, sitemap, llms.txt/llms-answers.txt; the customer rules post gained a
  section. Not done: the built-in rules still miss a word in the code field (BR-CL-19), an allowance with no VAT
  category (BR-32) and a missing allowance total (BR-CO-11), which only the official rules catch; line-level
  discounts (BG-27) are not measured; the Python reader already merged ReasonCode into the reason but has no
  base/percent check for CII either (not checked).
- Peppol Netherlands rules explained without a model (2026-12-01, peppol-nl-rule-pages): NL-R-001 to -009,
  the rules OpenPeppol runs for a seller with a Dutch address, gained free rule pages in EN/DE/FR/NL
  (`ventures/einvoice-preflight/rules/data/peppol-nl.json`) and `pro/explain-catalog-official.mjs` now holds 215
  official rules (was 206), so a Dutch client's rejected Peppol invoice is explained with no model key. Each claim
  is checked under the official Peppol 3.0.22 rules in UBL and CII (free edition `rules/rules.test.mjs`, "Peppol
  Netherlands"): NL-R-001/-002/-003/-007/-009 read only the seller's country, -004/-005/-008 need both parties
  Dutch, payment means 31 and 42 fail -008, a nine-digit KVK passes -003 with the warning PEPPOL-COMMON-R054.
  Not done: the NLCIUS rule set (`plain/nlcius-*.json`, the Dutch CIUS) has no pages; the rest of
  Peppol's country rules (DE-R, DK-R, SE-R, NO-R, IS-R, IT-R, GR-R) have none either; native reads of the texts.

- Rundungsdifferenz in der E-Rechnung (2026-12-01, e-rechnung-rundung): a German front-door page in the free
  edition, `e-rechnung-rundungsdifferenz.html`, for the rounding errors a gross-priced trade invoice runs into.
  `rundung-bench.mjs` writes one correct XRechnung (UBL and CII) and fifteen rounding habits: one cent off in any
  total fails BR-CO-10/14/15/16; BR-CO-17 tolerates per-line, truncated and even a 0.50 VAT typo (at exactly 1.00
  UBL refuses, CII does not); unit prices rounded without recomputing lines pass every official rule (INV-012 only);
  cash rounding passes with BT-114. The page's test binds every row and figure. The bench found a false BR-CO-16 on a
  correct CII file with a rounding amount (fontoxpath doubles: 219.93 + 0.02 != 219.95): `slackTest` now loosens
  equalities inside bare brackets too (`unwrapBrackets`), in both editions' `plain-schematron.mjs`, with tests.
  Linked from the German checker, XRechnung-Fehler (via its builder), Skonto page, sitemap, llms.txt; the customer
  rules post gained a section. Not done: the built-in rules do not count decimals (BR-DEC) or compare BT-106 with
  the lines (BR-CO-10); the official rules, which the page's button turns on, catch both.
- Code-list rules explained without a model, part 2 (2026-12-06, br-cl-pages-part-2, re-landed from PR #21667): the
  last six EN 16931 code-list rules without a page (BR-CL-07 object scheme, -08 note subject, -13 item
  classification list, -15 country of origin, -21 item standard identifier scheme, -26 delivery location
  scheme; -19 and -20 came with br-co-allowance-reason-pages) gained free rule pages in EN/DE/FR/NL (`ventures/einvoice-preflight/rules/data/en16931-cl.json`),
  so all 20 BR-CL rules the EN 16931 Schematron fires have a page, and `pro/explain-catalog-official.mjs` explains
  them in the paid edition with no model key. Code names come from OpenPeppol's code list pages (UNCL 1153,
  5189, 7143, 7161, ICD, ISO 3166), whose lists match the rules' own exactly. Each claim is checked on changed
  example invoices under the official rules, in UBL and CII (free edition `rules/rules.test.mjs`, "code-list
  pages"): ZZZ passes as a charge reason and fails as an allowance reason; XK fails and 1A passes for Kosovo;
  UBL's BR-CL-08 reads the first two # anywhere in a note, so `Batch #A1B# delivered` fails and `#AAIX#` is
  not checked; 0088 passes BR-CL-21 (only the list is checked). Not done: native reads of the new DE/FR/NL texts.
- Code-list rules explained without a model (2026-12-01, official-code-list-explain): narrows the "long tail
  beyond the 194" Not done of the official-rule-templates entry below. Twelve EN 16931 code-list rules
  (BR-CL-03, -04, -05, -06, -10, -11, -16, -17, -18, -22, -24, -25: currency, VAT date code, party and register
  scheme, payment means, VAT category, VATEX, attachment MIME, electronic-address scheme) gained free rule pages in
  EN/DE/FR/NL (`ventures/einvoice-preflight/rules/data/en16931-cl.json`), and `pro/build-official-catalog.mjs`
  carries them into `pro/explain-catalog-official.mjs` (206 official rules, was 194), so a deployed paid edition
  with no model key now explains them. Each claim is checked on 37 changed example invoices under the official
  rules (free edition `rules/rules.test.mjs`, "code-list pages"): case fails everywhere but BR-CL-22, AA is no EN
  16931 category, SEPA passes BR-CL-10 for the seller only, 35 passes BR-CL-06 in UBL and fails in CII. Not done:
  BR-CL-07, -08, -13, -15, ~~-19, -20~~ (2026-12-02, br-co-allowance-reason-pages), -21, -26 have no page (done 2026-12-06, br-cl-pages-part-2); native
  reads of the DE/FR/NL texts.

- Official rules explained without a model (2026-12-01, official-rule-templates): closes the quality audit's
  medium claims defect (`portfolio/quality/audits/2026-12-01-einvoice-pro.json`: 0 of 154 templates covered
  an official BR-*/BR-DE-*/PEPPOL-* id, so in the deployed product, which has no model key, the exact code an
  accountant was sent came back as the checker's text). `pro/build-official-catalog.mjs` turns the free
  edition's 194 rule-page explanations (`ventures/einvoice-preflight/rules/data`) into
  `pro/explain-catalog-official.mjs`; `explain.mjs` uses it after the in-house templates and before the model,
  with a notice that the text is general and its figures are examples, and a link to the full page in the
  language shown (workspace and printable view, `rulePage`, only to `https://marisstella.app/einvoice-preflight/rules/`).
  Also: a KoSIT BR-DE message is no longer called English in the fallback notice (the audit's low defect), and
  a rule id such as `constructor` no longer crashes the template lookup (it read `Object.prototype`). Tests:
  `pro/explain-official.test.mjs` (7; the first fails when the module drifts from the data). Not done: the
  long tail beyond the 194 (code-list BR-CL-*, the rest of BR-CO and Peppol) still needs a model; Polish text
  for official rules; native reads of the DE/FR/NL page texts (they are the free pages' own).

- Plateformes agréées, the official list counted (2026-12-01, liste-plateformes-agreees): a French front-door
  page in the free edition, `plateforme-agreee-facture-electronique.html`, for the search every French SME makes
  before choosing its platform. It counts the DGFiP's XLSX of operators that passed every condition (page
  modified 2026-11-23, read 2026-12-01): 159 operators, 116 with a French address and 43 abroad, 147 registered
  by 1 September 2026, by month; what a platform does and the "solution compatible" difference in the DGFiP's
  wording; what to ask one; and the checker for a file before it reaches the platform. Counts in
  `plateformes-agreees-liste.json`, bound to the page by its test; no operator ranked, contacted or copied.
  Linked from the French checker, the France guide, sitemap and llms.txt; the BR-FR post gained a section.
  Not done: the second list (complete files awaiting interoperability tests) returned an HTML page instead of
  its XLSX, so it is not counted; the counts are a snapshot, refreshed by hand.
- Client list import (2026-12-01, client-list-import): an accountant imports the firm's client list from a CSV
  export (DATEV, any spreadsheet) instead of typing one form per client. `pro/client-import.mjs` reads EN/DE/FR/NL/PL
  headers, comma/semicolon/tab, quotes, a BOM, and Windows-1252 in the page; country from the VAT id when the column
  is empty; problems listed by line, never guessed. `POST /v1/clients/import` (`?dryRun=1` previews), matched by
  reference then name, skipped or updated with non-empty values, new clients capped at the plan; the workspace card
  previews before it writes, in five languages. einvoice-site's accountants page says so in EN/DE/FR/NL. 10 tests
  (`pro/client-import.test.mjs`). pro/README.md "Importing the client list". Not done: native reads of the new
  DE/FR/NL/PL strings; ~~no Excel (.xlsx) file, only CSV~~ (Excel .xlsx read since 2026-12-01, accountant-client-dashboard-xlsx-import: the first visible sheet, read in the page with no library, row numbers kept; pro/README.md "Excel workbooks"; not yet tried on a file Microsoft Excel itself saved); not tried on a real DATEV export (headers taken from
  DATEV's documented column names as the agent knows them). Size words `micro`/`mikro`/`TPE` keep the `micro` class added by
  pl-smallest-wave-client-size.

- Poland's smallest KSeF wave (2026-12-01, pl-smallest-wave-client-size): closes the "Poland's smallest wave
  is not placed" Not done of the start-date entry below. A third size class, `micro` (invoiced sales up to
  PLN 10,000 a month, gross), gives a Polish client 1 January 2027 instead of 1 April 2026, so the dashboard,
  its CSV and the summary email count those clients as starting within 180 days (31 days on 2026-12-01).
  `pro/mandate.mjs` (`micro`, `microLimit`, `hasMicro`; `micro` reads as `small` outside Poland),
  `PATCH`/`POST /v1/clients` accept it, the workspace picker offers it for PL only, labelled in
  EN/DE/FR/PL/NL (`web/workspace-lib.mjs` `MICRO_LIMITS`, `sizeChoices`). 5 new tests and 3 extended
  (`pro/mandate.test.mjs`, which ties the date and limit to `whichapplies.mjs`'s note and the Poland page).
  Not done: native reads of the new DE/FR/PL/NL labels; the PLN 450 single-invoice rule is not a client
  class and is not placed.

- Each client's e-invoicing start date (2026-12-01, accountant-client-dashboard-mandate-dates): the firm
  sets a size class per client (`large`/`small`, never a turnover figure) and the dashboard, its CSV and the
  summary email show when each client must start issuing e-invoices (DE, FR, ES, PL, AE, OM by size; BE one
  date), with counts of clients starting within 180 days and of clients with no size set. `pro/mandate.mjs`,
  checked against the free tool's `whichapplies.mjs`; `PATCH /v1/clients/:id`; `clients.size` added on start
  in the SQL stores; Privacy Policy and DPA Annex I.B list the field (version 2026-12-01, EN/DE/FR). 13 new
  tests (`pro/mandate.test.mjs`). pro/README.md "Each client's e-invoicing start date". Not done: native
  reads of the new DE/FR/NL/PL strings; Poland's smallest wave (monthly sales) is not placed.

- Final invoices in the summary email (2026-11-30, digest-final-invoice-jobs): closes the first "Not done" of
  the final-invoice history entry below. `pro/digest.mjs` adds a line in DE/FR/EN/NL/PL with how many final
  invoices' deductions need checking and their PRO-JOB rule ids (most frequent first, ids only: the dashboard
  caps each client's open jobs, so no per-rule count that could undercount); never a file name. A client that
  needs attention only for a job gets "Clients that need attention: 1." instead of "with 0 invoice(s) still
  failing", and the email no longer says nothing is open. 1 new test (`pro/digest.test.mjs`). Not done: native
  reads of the new Dutch and Polish lines.

- Final invoices in the history, the dashboard, Dutch and Polish (2026-11-30, final-invoice-jobs-nl-pl-history):
  the "Open" of the 2026-11-29 final-invoice entry. `PRO-JOB-001`..`006` in Dutch ("eindfactuur",
  "voorschotfactuur") and Polish ("faktura końcowa", "faktura zaliczkowa", the list kept in the
  nominative), amounts in nl-NL / pl-PL format; each batch run now stores its jobs (`RunJob`: file
  names, status, rule ids, a missing BT-25 counted not named; a `runs.jobs` column added on start in
  the SQL stores); the workspace history lists them; the dashboard puts a client whose final invoice
  deducts wrong under "needs attention" even when every file passes, with a "Final invoices to check"
  column in the table and the CSV (five languages), closed by re-checking the corrected file under its
  name. 6 new tests (`pro/progress.test.mjs`, `pro/dashboard.test.mjs`, `pro/store-contract.test.mjs`
  round-trip on all four stores). Not done: native reads of
  the Dutch and Polish texts (Next 5, 7); the summary email's job count landed in digest-final-invoice-jobs.

- Attachment repair (2026-11-30, attachment-repair): closes the Attachments entry's "Not done". `repair-attachments.mjs`
  fixes what the file itself determines, on attachments INV-073/074 flagged: the MIME code from the content's
  signature (PDF, PNG, JPEG) or a code only written wrong (`application/PDF`, `image/jpg`), base64 written as a
  `data:` URL, URL-safe or unpadded, a missing file name from the reference (BT-122), repeated or case-only names
  given `-2` (BR-DE-22), and TypeCode 916 on a CII document with none, inserted in schema order. Runs first in
  `repairUbl` and `repairCii` (so `/v1/repair`, the CLI, the page's Repair button and Factur-X PDFs get it) and as
  the workspace's seventh safe fix, `attachments` (`pro/fixes.mjs`, re-validated like the others). Never guessed:
  a ZIP container, an old Office file, a missing reference, another CII TypeCode, a file that needs converting;
  each is said in `skipped`. Tests: `repair-attachments.test.mjs` (8), `pro/fixes.test.mjs` (+3). Paid edition
  only. Measured on the free edition's 16-file attachment bench (`eval/anhang-repair.mjs`): 7 of 12 mistakes
  repaired, 5 left for a person, 0 new findings, the 4 correct files unchanged. Not measured on real files with
  broken attachments (none at hand), nor against the official Schematron after the repair.
- Attachments (2026-11-30, e-rechnung-anhang): INV-073 (an attachment the official rules refuse: a MIME code
  outside BR-CL-24's six, no mimeCode or filename, no BT-122 reference (BR-52), a repeated file name in an
  XRechnung (BR-DE-22)) and the INV-074 warning (content not base64, content that does not match its MIME code,
  names differing only in case, a CII document without TypeCode 916), in both copies; the readers keep
  `attachments` (BG-24 only). Explanations in en/de/fr and nl. Measured on the free edition's `anhang-bench.mjs`
  for `e-rechnung-anhang.html`. The repair pass renames and retypes attachments since attachment-repair (above); it never converts one.
- Belgian structured communication (2026-11-30, peppol-belgique): INV-031 now checks a payment reference
  written `+++123/4567/89002+++` (or between `***`, or 3/4/5 digits with slashes) for twelve digits and the
  mod-97 check digits (97 for 0), in both JS copies and the Python package; INV-031's explanation names the
  Belgian form in en/de/fr/nl. Measured on the free edition's `peppol-belgique-bench.mjs` for the French
  page `facture-peppol-belgique.html`: the official Peppol 3.0.22 and 3.1.0 rules pass both typos silently.
  Not done: a bare twelve-digit BT-83 is not read as a structured communication (it can be any reference);
  the repair pass does not recompute the check digits (the right reference is the seller's, not ours).
- Invoices in another currency (2026-11-30, e-rechnung-fremdwaehrung): INV-071 (BT-6 without a VAT total in
  that currency, EN 16931 BR-53; or a BT-6 that is not an uppercase ISO 4217 code, BR-CL-05) and the INV-072
  warning (a second VAT total with no BT-6), in both copies; the readers keep `tax_currency` and
  `tax_amount_currencies`. Explanations in en/de/fr (`pro/explain-catalog.mjs`) and nl. Measured on the free
  edition's `fremdwaehrung-bench.mjs` for `e-rechnung-fremdwaehrung.html`. Not done: the repair pass does not
  add a missing BT-111 (it needs the seller's exchange rate, which no file carries).
- INV-070 negation and VATEX-EU-IC fix ported from the free edition (2026-11-30, port-tax; free PR #20689):
  "no reverse charge", "kein Reverse-Charge", "pas d'autoliquidation" or "reverse charge: not applicable"
  under E or O no longer warns, and a K line coded VATEX-EU-IC is not told to recode as AE; `cii.mjs` now
  reads `ExemptionReasonCode` like `ubl.mjs`, so CII files get the same answer. Tests in `tax.test.mjs`
  and `reverse-charge-category.test.mjs` (UBL and CII), plus the red team's mutant guards.
- BMF kind of error on German results (2026-11-30, e-rechnung-steuerberater): `checkInvoice` returns
  `bmf: { kind, items }` on every XRechnung-profile result: format (a sonstige Rechnung, Rn. 6a),
  pflichtangabe with the § 14 Abs. 4 Satz 1 UStG numbers touched, unbeachtlich (Rn. 35a), unklar or ok,
  from `bmf-fehlerart.mjs` (copied from the free edition, which has the CLI, the bench and the page
  `e-rechnung-steuerberater.html`). `pro/bmf-kind.test.mjs`. Next, if accountants ask: sort the
  workspace batch view by it and show the numbers in German.
- PDF-005 on real writers (2026-11-30, zugferd-fehler): the missing-MIME-type check never fired when the
  embedded file's dictionary nests `/Params` (size, dates), as most writers and the Factur-X writer
  write it; `pdf-envelope.mjs` reads the dictionary up to `stream`, same fix as the free edition, whose
  `zugferd-fehler.html` page measured it. `pdf-envelope.test.mjs` covers the nested case.

- Creator form, part 2 (2026-11-30, creator-form-part-2): `create.html` runs on `create-form.mjs`,
  ported from the free edition, instead of its own inline script. The form now offers what the engine
  took that morning: the France profile and its section (billing mode BT-23, PMD/PMT/AAB notes, VAT on
  debits BT-8, deliver-to address), SIREN rows for seller (BT-30) and buyer (BT-47), the seller ID, a
  type select (invoice, credit note, 326, 386, 875 to 877) and the earlier invoices a final invoice
  settles (BT-25). Paid-only: a discount percent and reason on each line, written as a line allowance
  (BG-27, with BT-138 percent and the base; `lineDraft`), which the free engine does not take; the
  default example shows one (handbooks less 10 %). The HR section stays. Checked in Chromium against
  `pro/serve.mjs`: default example (UBL, line allowance), France as CII and Factur-X PDF (S1, PMD,
  SIREN in the XML), an 875 with two preceding invoices, Croatia: all created with no preflight
  finding; no horizontal scroll at 390 px. `page-create.test.mjs` 8 tests.

- France on the convert screen (2026-11-30, port-generate-creator): the workspace's PDF-to-e-invoice
  screen builds with the creator's France profile (engine ported the same day, port-creator-doc-types,
  PR #20551, below). `POST /v1/convert` also takes `france`, so the reader marks the BR-FR fields still
  missing (billing mode, seller SIREN); the screen shows a SIREN / registration row for both parties
  under every profile and, under France only, the billing mode (BT-23) and the three coded notes
  PMD/PMT/AAB, pre-filled with the creator's texts (or a note the PDF carried) and editable
  (`withProfileDefaults`, `draftForBuild` in `pro/web/workspace-lib.mjs`; labels in en/de/fr/pl/nl).
  Tests: `pro/workspace-france.test.mjs`, `pro/convert-france.test.mjs` (the French test PDF read
  with `profile=france`, completed and built as a France Factur-X that the server's check passes), and
  `generate-type-codes.test.mjs` (the free edition's acompte and 2026-mentions assertions, plus the
  BT-113/BT-25 pairing warnings and line discounts under France). Next, if accountants ask: read the
  SIREN and the billing mode from the PDF instead of asking for them.

- Port from the free edition, fourth pass (2026-11-30, port-breakdown-checks-2026-11-30): a UBL or
  CII file that ends with an element still open (cut off in a download, mail transfer or save) is
  refused with a plain message (`assertCompleteXml` in `ubl.mjs`, called by both readers; it used to
  reach the reader as a half tree); an amount with a decimal comma (`350,00`, `1.234,56`) on the
  official-rules route is an XML-VALUE-01 that names the comma and the point form instead of blaming a
  space (`plain-schematron.mjs`); a breakdown row whose tax has the sign opposite taxable x rate is
  never inside the BR-CO-17 margin, so it stays blocking (`breakdown.mjs`, the paid side's own BT-24
  scoping kept); the mandate calendar refuses "31 Feb" and reads full month names; the
  `whichapplies.mjs` CLI refuses a blank turnover. Tests appended to `cii.test.mjs`,
  `plain-schematron.test.mjs`, `br-co-17-tolerance.test.mjs`, `mandate-calendar.test.mjs`,
  `whichapplies.test.mjs`. Left on purpose: `national-sniff.mjs`, `abrasf.mjs` and `facturx.mjs`
  (the paid copies already use the shared `xml-text.mjs` helpers, the newer form), the free
  edition's `cenRules` scoping (the paid side scopes by BT-24, decided 2026-11-28), the zero-rate
  margin (BR-Z/E/AE-09 want 0 exactly) and the free-only pages (`page-engine.mjs`, page builders).
- INV-070 and French trade units (2026-11-30, facture-electronique-btp, in the same PR as the free edition):
  a reverse-charge reason (autoliquidation, § 13b UStG, VATEX-EU-AE) with no category AE anywhere is a
  warning, explained in EN/DE/FR/NL (`tax.mjs` `inspectReverseChargeCategory`); "ens", "u", "fft",
  "m.l." read as SET, C62, LS, MTR and "ml" refused as ambiguous (`units.mjs`,
  `reverse-charge-category.test.mjs`).
- Port from the free edition (2026-11-30, port-fr-units-rules): INV-069 (a line unit that is not a
  UN/ECE Rec 20/21 code, BR-CL-23; `units.mjs` and `unit-codes-data.mjs`, read by the UBL and CII
  parsers), FR-009 (SIRET where BR-FR-32 wants the SIREN), FR-010 (BR-FR-04's type code list) and
  the BT-23 billing mode for FR-008, each with en/de/fr/nl explanations in `pro/`;
  `port-fr-units.test.mjs`. Not ported: the free creator's trade-unit form changes and the pages.
- The creator's half of that port (2026-11-30, einvoice-edition-drift-fr009-fr010-inv069): `generate.mjs`
  reads units through `units.mjs`, so any of BR-CL-23's 2,162 codes is written as typed and a trade word
  wins over a code ("m" a metre); an XRechnung draft with no buyer city or post code now warns before it
  fails BR-DE-8/9 (every such file in the free edition's handwerker bench failed both).
  `creator-units.test.mjs`. Still drifted then: `assertCompleteXml` and the breakdown, page-engine and
  plain-schematron edits (`platform/ci/edition_drift.py --slug einvoice-preflight --limit 0`); the
  creator's rest was ported the same day (port-creator-doc-types, below).
- Import of oss-monorepo `ventures/einvoice-preflight` at `8e9e26d5e5e8` (2026-11-24, PR #26,
  merged 2026-11-26), with the licence review in `PROVENANCE.md`.
- Paid layer `pro/` (PR #26): DE/FR/EN explanation templates for every built-in rule id,
  a guarded model fallback for the long tail, four deterministic `PRO-*` rules, the safe-fix
  whitelist with diffs and re-validation, accountant workspace (clients, batches, run
  history with hashes only), metered API with hashed keys and quotas, checkout dark.
- Explanations on `claude-haiku-5-5` by default (2026-11-26, cheapest-model rule); the
  refusal fallback beta only for models that offer one (`pro/llm.test.mjs`).
- SQLite store `pro/sql-store.mjs` (2026-11-26): `SqlStore`, the same methods as `MemoryStore`,
  on `node:sqlite` (`PRO_DB_FILE`) or a D1 binding; quotas are one conditional UPDATE; one contract
  suite with the cross-account tests runs on all four stores (`pro/store-contract.test.mjs`).
- Hosting decided (2026-11-26, `docs/HOSTING.md`): one Node process + SQLite now, since the official
  Schematron needs `node:fs` and Saxon; the D1 driver keeps a Worker split open.
- The paid layer on Cloudflare Workers + D1 (2026-11-26, `worker/`, docs/HOSTING.md "On
  Cloudflare Workers"): the same handler through a fetch adapter (`pro/fetch-adapter.mjs`), the
  SqlStore on D1, the official rules on the plain route with the rule sets embedded
  (`worker/build.mjs`); 42 of 42 example files answer identically to the Node host
  (`eval/worker-parity-2026-11-26.md`), 2.0 MB gzipped, 40-440 ms CPU per invoice, so Workers
  Paid, which the account already has: no container host or new card needed.
- Marketing site `apps/einvoice-site` (PR #20, merged 2026-11-26): DE/FR/EN, deadlines
  from cited official pages, double opt-in early access.
- Billing through `packages/billing`, dark (2026-11-26, [docs/BILLING.md](docs/BILLING.md)):
  the site's tiers (Firm S/M/L, €19/€29/€49 a month) as the app's plans, with a test that they
  match the site and a 40% margin floor at full allowance; Paddle checkout bound by a signed
  one-time token, signature-verified webhook to the account's plan (idempotent, out-of-order and
  takeover events ignored, 7-day past_due grace), customer portal, public `GET /v1/billing/plans`;
  Paddle catalog as code (`billing/paddle-catalog.json`, EUR; packages/billing now takes EUR).
- Metering as the site promises (2026-11-26): an invoice counts once per account and month by
  the SHA-256 of its bytes (re-checks, duplicates in a batch and base64 copies are free, even at
  the limit), "explained" counts once per invoice per month that needed the model; all four
  stores (`meterDocuments`, `unmeterDocuments`, `meterExplained`, contract-tested), usage headers
  on every metered response.
- Workspace page, part 1 (2026-11-26): `GET /app` (pro/web/, DE/FR/EN, no build, strict CSP, DOM
  from text nodes only): public trial sign-up `POST /v1/signup` (terms box required; per-IP and
  daily caps; `PUBLIC_SIGNUP=off`), sign-in by API key, plan and usage meters with upgrade buttons,
  clients, drag-and-drop batches split to the API's caps, explanations, fixed file and diff
  downloads, history. Tested in Node (`pro/signup.test.mjs`, `pro/workspace-lib.test.mjs`) and
  driven in Chromium (sign up, add client, three files incl. a Factur-X PDF, download the fix).
- The paid API in a container (2026-11-26): `Dockerfile.pro`, built from the repository root,
  ships `pro/` and `packages/billing/src` and starts `pro/serve.mjs`, one process on one port
  for the free pages, `/app` and the paid API, with the SQLite file on a `/data` volume. The free
  JSON API stays off (`FREE_API=on` serves it). `pro/serve.test.mjs`; the runtime stage was built
  and run with Docker (sign-up, a check, data kept across a restart; `docs/HOSTING.md`).
- Site and app say the same thing (2026-11-26, Next 3): the site's "What is checked, and what is
  not" lists (DE/FR/EN), its "Fix, carefully" step and the API page's sample now describe the
  service as it runs. Three claims were made true in the app rather than cut: `PRO-DE-001` (a
  ZUGFeRD / Factur-X MINIMUM or BASIC WL file from a German seller is not an e-invoice, BMF FAQ;
  read from the parsed invoice, so PDFs too), `profile=auto` (the workspace's "Detect from the
  file" used to apply no profile at all: now XRechnung or Peppol from the file's BT-24, France when
  seller and buyer are both French, reported as `profileDetected`), and the workspace asks for the
  official Schematron (`schematron=1`) and shows on each result which rules ran. Cut from the site:
  "file structure against the format's schema" (no UBL/CII XSD runs; now listed as not checked),
  and the fixes the whitelist never makes (totals, wrong code lists). `pro/profile-scope.test.mjs`
  and a server test; the workspace was driven in Chromium on a MINIMUM file and an XRechnung file.

- `scripts/import-venture.mjs` flags NOTICE files (root included) and bundler-extracted
  `*.LICENSE.txt` / `*.LICENSE` licence text, not only nested `LICENSE`/`COPYING` (2026-11-26,
  scripts-import-venture-mjs). Run over this app it finds `plain/NOTICE.txt` and the three
  `plain/*.LICENSE.txt` files the import's hand review already covered in `PROVENANCE.md`;
  wall-framing-takeoff has none.

- Polish KSeF, part 1 (2026-11-26, polish-ksef-part-1-pl-explanations): every FA(3) rule the
  checker emits (PL-001..PL-025, 23 ids) has a deterministic template in English, German, French
  and Polish (`pro/explain-catalog-ksef.mjs`), so a KSeF file no longer falls back to the
  checker's English text or spends a model call; `lang=pl` on `/v1/check` and batches, and PL in
  the workspace's explanation-language picker. A Polish request for a non-KSeF rule gets the
  English template with a Polish notice; the model guard also refuses Polish validity claims.
  Texts claim a KSeF refusal only where the checker does (schema, transport, date, duplicate).
  `pro/explain-ksef.test.mjs` runs all six FA(3) examples through the paid pipeline in four
  languages. The Polish text is the agent's, not yet read by a native speaker.
- Accountant client dashboard, part 1 (2026-11-26, accountant-client-dashboard-part-1): `GET
  /v1/dashboard` and the workspace's "At a glance" table: every client's status (needs attention, OK,
  not checked lately, never checked), last check, pass rate, still-failing invoices with their rules,
  the most frequent rules, attention first, over 7 to 365 days; a CSV per client in DE/FR/EN. From the
  run history only, unmetered (`pro/dashboard.mjs`, pro/README.md "At a glance").
- Polish KSeF, part 2, the workspace in Polish (2026-11-26, polish-ksef-part-2-workspace-ui-pl):
  every string on `/app` in Polish (a PL button, picked from the browser language), the sign-in and
  confirmation emails, and the dashboard CSV's headings; Polish readers get the English legal texts,
  which govern (`pro/workspace-pl.test.mjs`). Drafted by the agent, not yet read by a native speaker.
- PDF to ZUGFeRD, part 1 (2026-11-26, pdf-to-zugferd-part-1-draft-from-text): `POST /v1/convert`
  reads a plain PDF invoice's text layer (`pro/pdf-text.mjs`, positioned lines and table cells) and
  returns the creator's draft (`pro/pdf-draft.mjs`) with the source line of every value; IBANs by
  mod-97 at the registered length, VAT IDs by `vat.mjs`, rows only when quantity x price = amount,
  the PDF's printed totals as the cross-check, § 13b / § 19 / 293 B / intra-EU wording to the VAT
  category; no model. Chromium, LibreOffice and the creator's own PDFs read back complete and the
  resulting Factur-X passes the checker (`pro/pdf-draft.test.mjs`); pro/README.md "PDF to ZUGFeRD".
- PDF to ZUGFeRD, part 2, discounts, charges and pages (2026-11-26,
  pdf-to-zugferd-part-2-allowances-multipage): discount and charge lines between the rows and the
  total become document-level allowances and charges (BG-20/21) with the PDF's wording, each at the
  VAT rate the printed per-rate VAT proves (else left in `missing`); page and section subtotals with
  rows after them carry forward and are checked against the rows above; LibreOffice layouts
  (wrapped labels, rate and amount in one cell, stacked party blocks). Six new PDFs (Chromium and
  LibreOffice) read completely and pass the checker as Factur-X (`pro/pdf-draft-part2.test.mjs`).

- PDF to ZUGFeRD, part 2 (2026-11-26, pdf-to-zugferd-part-2-workspace-screen): the workspace's
  "PDF to e-invoice" screen: drop a PDF, every value beside the line it was read from, confirm the
  marked ones, fill what is missing, edit the lines, then build and check Factur-X / CII / UBL
  (`POST /v1/convert/build`, one unit by the XML's hash). The download is locked until every mark
  is confirmed and the totals match the PDF. DE/FR/EN/PL (Polish unreviewed); einvoice-site's "From a
  PDF" step in three languages; pro/README.md "Part 2: the convert screen".

- PDF to ZUGFeRD, part 3, row discounts (2026-11-26, pdf-to-zugferd-part-3-line-discounts): a
  table with a Rabatt / Remise / Discount column has its rows read as quantity x price less a
  percent or an amount, only where exactly one reading comes out to the cent, and the draft line
  carries it as a line allowance (BG-27). The creator writes line allowances and charges (BG-27/28)
  in UBL and CII for every profile; no new finding under the EN 16931, XRechnung and Peppol rules
  (`generate-line-allowances.test.mjs`); new fixture `rechnung-zeilenrabatt-de` (Chromium and
  LibreOffice) passes the checker as Factur-X (`pro/pdf-draft-part3.test.mjs`).

- PDF to ZUGFeRD, part 3, a row's discount editable (2026-11-26,
  pdf-to-zugferd-part-3-row-discount-edit): the convert screen's line table has a Rabatt / Remise /
  Discount / Rabat column before the VAT rate, showing what the reader found ("10 %" or an amount).
  Typing "12 %" or "5,00" rewrites the line allowance (BG-27) and keeps the PDF's own word for it as
  the reason; blank removes it; anything else is shown as unreadable and "Build" waits, nothing is
  guessed. A line with several allowances shows them read-only. A changed discount is caught by the
  totals check against the PDF as before. Also fixed: a "null" printed under the line table on
  invoices with no whole-invoice discount. `pro/convert-discount.test.mjs`; driven in Chromium on
  `rechnung-zeilenrabatt-de` (cells read, bad input blocks Build, 12 % shows the net/VAT/total
  mismatch, back to 10 % clears it).

- PDF to ZUGFeRD, part 3, saved to a client's history (2026-11-26,
  pdf-to-zugferd-part-3-save-to-history): after an unlocked build the convert screen offers "Save to
  history" for one of the account's clients; `POST /v1/convert/build` with `clientId` records the
  server's own build and check as a one-file run (`origin: "convert"`, format, XML hash), not charged
  again, other accounts' clients refused before metering (`pro/convert-history.test.mjs`, memory and
  SQLite; driven in Chromium).

- PDF to ZUGFeRD, part 3, a discount on its own line under its row (2026-11-26,
  pdf-to-zugferd-part-3-discount-own-line): "abzgl. 8 % Rabatt  -85,44 €" printed beneath a row is
  that row's line allowance (BG-27), a Zuschlag line its charge (BG-28), when only the row's wrapped
  description stands between them and another row follows; under the last row only when its percent
  fits that row to the cent or the rows above set the pattern. Before, such a line ended the table and
  every later row was lost. New fixture `rechnung-positionsrabatt-de` (Chromium and LibreOffice)
  reads completely and passes the checker as Factur-X (`pro/pdf-draft-part3-own-line.test.mjs`);
  the convert screen shows a row's charge read-only in its discount cell.

- Polish KSeF, part 2, the Poland page on einvoice-site (2026-11-26, polish-ksef-site-page):
  `/en/deadlines/poland/`, `/de/fristen/polen/`, `/fr/echeances/pologne/`, in the nav, the home
  page's deadlines and "checked" list, the early-access form's countries and llms.txt. Five KSeF
  dates (receiving 1 Feb 2026; issuing 1 Feb 2026 above PLN 200m, 1 Apr 2026 for the rest; the
  PLN 10,000-a-month relief to 31 Dec 2026; everyone from 1 Jan 2027) and three rules (FA(3), no
  invoice without a KSeF number, foreign sellers without a Polish establishment, foreign buyers
  get a PDF with a QR code), each read directly from ksef.podatki.gov.pl on 2026-11-26. The page
  says we do not send to KSeF. `test/build.test.mjs` (+1).

- BR-CO-17 rounding margin on the built-in route (2026-11-27, br-co-17-rounding-tolerance): a VAT
  breakdown row less than one currency unit off taxable x rate on a document declaring EN 16931 or a
  CIUS of it (BT-24 `urn:cen.eu:en16931:...`) is an INV-038 *warning*, not a blocking error, and the
  tax total (INV-018) may equal the rows' sum, as CEN's Schematron 1.3.x accepts (VAT rounded per
  line). The 2026-11-19 quality audit found 80 of 80 such files blocked here and passed by CEN, so a
  paying accountant would have been told to "fix" valid invoices. A unit or more off, a total that
  is neither reading, a zero rate, and PINT/ZATCA/national formats keep the exact test. The paid
  explanation has its own DE/FR/EN text for the warning ("no change is needed"); the Python CLI stays
  silent there (no warning severity). `br-co-17-tolerance.test.mjs`, `tests/test_br_co_17.py`,
  `pro/explain.test.mjs`.

- Belgium page on einvoice-site (2026-11-27, belgium-site-page): `/en/deadlines/belgium/`,
  `/de/fristen/belgien/`, `/fr/echeances/belgique/`, in the nav, the home page's deadlines and "checked"
  list (the 0208 enterprise-number check and Peppol BIS rules), the early-access form's countries and
  llms.txt. Five dates (B2G from 1 March 2024; receiving and issuing B2B over Peppol in Peppol BIS from
  1 January 2026; the general tolerance to 31 March 2026; the self-billing tolerance to 30 June 2026)
  and three rules (the fallback when the buyer cannot receive, who is not covered, e-reporting planned
  for 2028 but not yet law), each read directly from efacture.belgium.be on 2026-11-27. The page says
  we are not a Peppol access point. `test/build.test.mjs` (+1).

- Readable view (2026-11-27, einvoice-readable-view): `POST /v1/view` and a button on each workspace
  result give the checked invoice as a printable HTML page, every field with its BT number and every
  finding marked on its field and explained in the reader's language (`pro/view.mjs`, pro/README.md
  "The readable view"); metered as a check, so free for a file already checked that month. einvoice-site's
  "What fix-and-explain does" lists it in all four languages, and its llms.txt names it.

- Free-edition repair fixes ported (2026-11-27, free-fixes-to-paid-repair): a CII file whose kept
  line total had a decimal comma ("960,00") was "repaired" here by dropping the line and rewriting
  1,190.00 EUR to 47.60; `repair-cii/-ubl/-facturx/-cli.mjs` now match the free tree (refuse or skip
  with a reason, never NaN; xref dictionaries past 4 KB; a BR-CO-17 warning is sendable), with
  `repair-fuzz.test.mjs` and the remainder-10 BG/CZ VAT test. `einvoice-pro-ci.yml` now installs
  slimdom and fontoxpath, so 134 official-route tests run there instead of skipping. Still-unported
  free fixes: docs/reports/2026-11-27-einvoice-free-paid-drift.md (oss-monorepo).

- XRechnung extension third-party payments (2026-11-28, xrechnung-extension-third-party-payments): a
  valid German extension invoice with third-party payments (BG-DEX-09, e.g. mobile payment collected for
  another provider) was told its amount due was wrong (INV-029); now BR-DEX-09's amount due (gross -
  prepaid + rounding + the payments) applies in extension files, a standard file whose total only works
  with them is told why, and the xrechnung profile checks BR-DEX-10 to -14 as XR-010 and XR-011
  (README, "Third-party payments in the extension"). The suite's last INV-029 false positive is gone.

- Skonto in BT-20 (2026-11-28, skonto-br-de-18): KoSIT's BR-DE-18 tests only payment-terms lines that
  begin with "#", so Skonto in words or a `SKONTO#…` line without its leading "#" passed the official rules
  and no buyer system could read it; `XR-013` (a warning, both copies) now reports both and names the line
  to add, explained from templates in EN/DE/FR/NL. The creator (`generate.mjs`, also the PDF converter's
  writer) trimmed the line break BR-DE-18 needs after a Skonto line, so a correct line came out failing; it
  now keeps it (`paymentTermsText`). The UBL and CII readers carry BT-20 as `payment.terms_note`. The paid
  `skonto-form` safe fix rewrites slips of writing (decimal comma, lower case, spaces, a missing "#" at
  either end, two entries on one line, no closing break) and leaves Skonto in words to a human.
  `skonto.test.mjs` here; `ventures/einvoice-preflight/skonto-bench.mjs` measures 16 forms in UBL and CII.

- § 14 UStG items the official rules pass (2026-11-30, e-rechnung-pflichtangaben): of 17 mandatory-item
  gaps taken out of one valid XRechnung, the official rules let three through (no delivery date, only an
  information note BR-DE-TMP-32; no seller street; no buyer street) and refused a Steuernummer-only seller
  (BR-CO-26) that the built-in rules missed. Both copies now report `XR-014` and `XR-016` (warnings) and
  `XR-015` (error, BR-CO-26), explained in EN/DE/FR/NL; BR-CO-26 and XR-015 sort as "unbeachtlich" in the
  BMF classifier, since the tax number meets § 14 Abs. 4 Nr. 2. `ventures/einvoice-preflight/pflichtangaben-bench.mjs`
  measures it; `e-rechnung-pflichtangaben.html` is the German front-door page.

- Client upload links (2026-12-01, listed here, below the dated order, to keep it out of the top-of-list merge conflicts; accountant-client-dashboard-client-upload-link): the firm gives each client a
  private link (`/app/upload#t=...`, 1 to 365 days, 90 by default, one per client, stored as SHA-256, shown once)
  and the client drops its invoices there without an account, instead of emailing them; each file is checked with
  the built-in texts (no model, no fixes), metered to the firm's plan like a batch and saved to the client's history
  marked "sent by the client", so the dashboard and summary email count it. Workspace card to create, replace and
  stop a link; the client's page in DE/FR/EN/NL; public requests capped per IP; one 404 for every dead link; the
  Privacy Policy (EN/DE/FR) updated. `pro/upload-link.test.mjs` (6) and the store contract on all four backends.
  pro/README.md "Client upload links". Not done: native reads of the new strings. Both pages driven in Chromium (README).

- Upload link emailed from the workspace (2026-12-05, client-upload-link-email; built, switched off): the card's
  "Create and email" makes the link and sends it to the client in one step, in the client's language (preset from
  its country), with the firm's confirmed sign-in address as the contact; 409 without one, 20 a firm per 24 hours,
  checks before the link is made, `emailed: false` with the link to copy if the send fails, the address never
  stored. Off unless `UPLOAD_LINK_EMAIL=true`: the client's address makes Resend a sub-processor of Customer
  Personal Data, and the DPA (4.2) promises 30 days' notice first. `pro/upload-link.test.mjs` (+2), driven in
  Chromium (German card, on and off). Not done: the Annex III and Privacy Policy entries and the notice, then the
  switch (pro/README.md, "Emailing the link"); native reads of the email in DE/FR/NL/PL.

## Must do before a public launch

- Owner: the licence decision on the third-party rule sets in `plain/` (EUPL-1.2, MPL-2.0,
  Apache-2.0, LGPL-3.0, and the Croatian set with no stated licence; `PROVENANCE.md`) before
  any paid release that ships or serves them.
- Owner: Paddle secrets and a notification destination ([docs/BILLING.md](docs/BILLING.md),
  "Turning it on"); a domain; the operator name and contact on the site's privacy pages.
- Launch review done 2026-11-27 ([docs/LAUNCH-REVIEW.md](docs/LAUNCH-REVIEW.md),
  einvoice-pro-launch-review): margins re-derived on the Worker, no model key at launch, legal pages
  read against the code; fixed in the same PR: Croatian and ZATCA sets kept out of the Worker build
  (`worker/build.mjs` EXCLUDED, as PROVENANCE.md asked), a file naming a missing add-on answered
  "unavailable" instead of passing on the EU base, `/app/notices` for the EUPL/MPL/Apache/MIT/OFL
  notices, Terms §2 and §3 (Dutch, Polish, the converter), an error log cut to 200 characters.
  **The first deploy waits on two owner items** (LAUNCH-REVIEW.md section 4): a postal address for an
  Impressum (§ 5 DDG, LCEN art. 6 III), then an `/app/impressum` page from it; and a GDPR Art. 27 EU
  representative, named in the Privacy Policy and DPA.
- A native German and a native French reviewer for the explanation templates and the site
  copy (both say they are unreviewed); a native Polish reviewer for the KSeF templates and the
  workspace page's Polish text before KSeF is marketed in Polish.
- ~~Re-check each official deadline source directly~~ done 2026-11-27
  (launch-re-check-each-official-deadline): every German and French statement re-read against the
  BMF and impots.gouv.fr text itself, two wordings corrected, all sources `checkedVia: "direct"`
  (einvoice-site README, "Germany and France, read directly on 2026-11-27"; the quote behind every
  statement in `apps/einvoice-site/docs/SOURCE-RECHECK-2026-11-27.md`).

- Dutch explanations, part 1 (2026-11-27, dutch-explanations-part-1): the wedge in bets.md promises
  "plain German, French or Dutch", and the app had no Dutch. Every rule except the KSeF ones (111 ids)
  now has a Dutch template (`pro/explain-catalog-nl.mjs`, formal "u", neutral standard Dutch);
  `lang=nl` on `/v1/check`, batches, convert and the dashboard CSV (Dutch headings and statuses); NL in
  the workspace's explanation-language picker; Dutch AI and checker notices, the model's system prompt
  names Belgium and the Netherlands, and the guard refuses Dutch validity claims ("is geldig", "voldoet
  aan ...") but lets "voldoet niet" through. `pro/explain-nl.test.mjs` holds every Dutch text to the
  English one's placeholders, codes, BT numbers, URNs and amounts, and runs the example files through the
  paid pipeline in Dutch. einvoice-site now says "German, French, Dutch or English" where it describes
  explanations. Drafted by the agent, not yet read by a native speaker.
- Dutch, part 2 (2026-11-27, dutch-part-2-part-1-done-2026-11): the workspace page itself in Dutch
  (`web/app.js`: every page string, the PDF-to-e-invoice card and its field labels, NL in the language
  switcher, picked from an `nl-*` browser language and remembered), both sign-in emails in Dutch
  (`pro/email.mjs`), prices written "€ 19,50", and Dutch readers get the English legal texts with a line
  saying the English text governs (no Dutch translation exists). The country hint reads "NL, BE, …" and
  the e-invoice address hint names the Belgian (0208) and Dutch (0106) Peppol schemes.
  `pro/workspace-nl.test.mjs` holds every Dutch table to the English keys and placeholders. Checked in
  Chromium with an `nl-BE` locale: sign-up, the signed-in workspace and the converter card render in
  Dutch with no page errors. Drafted by the agent, not yet read by a native speaker.

- Metered validation API, part 1 (2026-11-27, metered-validation-api-part-1-vendor-plan): the site's
  vendor offer as the `api` plan (€1.40 per 1,000 invoices validated, €0.04 per invoice with errors
  explained, €19 minimum credited; rates tested equal to the site's `API_METER`); invoices with errors
  counted once a month in all four stores; `GET /v1/billing/usage`, `meter` on `/v1/account` and
  `x-usage-amount-cents`; month-end settlement `POST /v1/admin/usage/settle` that bills the usage above
  the minimum once as a Paddle one-time charge (packages/billing `chargeUsage`, fake and Paddle,
  contract-tested); margin per unit tested at the minimum and the caps (pro/README.md "The metered
  API plan", docs/BILLING.md).
- Metered validation API, the OpenAPI document (2026-12-01, metered-validation-api-openapi): vendors on
  the `api` plan get `GET /v1/openapi.json`, an OpenAPI 3.1 description of every customer route
  (public, no key, CORS open), to generate a client or import into Postman; operator and webhook
  routes left out. `pro/openapi.test.mjs` fails when a `/v1` route in server.mjs is undocumented,
  when a documented operation is not routed, or when a real check's answer has keys the schema
  lacks. einvoice-site's API page says so in EN/DE/FR/NL, and llms.txt names it (pro/README.md
  "The OpenAPI document"). Field-by-field response schemas done 2026-12-01
  (openapi-response-schemas): plans, account, usage statement, keys, clients, runs, dashboard, the
  PDF converter's draft and the build result, checked against real answers by a strict validator
  in `pro/openapi-schemas.test.mjs`; the site's API paragraph says so in EN/DE/FR/NL. The batch's
  `jobs` (`Job`, `JobInvoice`, `JobFinding`: amounts in cents, PRO-JOB rules, never blocking) and
  `/v1/legal` (`Legal`, `LegalDoc`, the Impressum's `complete`/`missing`) done 2026-12-03
  (openapi-jobs-legal-schemas), checked against real batches with a missing deduction, a matched
  one and a BT-25 outside the batch; the test's validator now also checks `additionalProperties`
  maps (the legal translations). Not done: native reads of the DE/FR/NL paragraph.
- Metered validation API, part 2a (2026-11-27, metered-validation-api-part-2-explain-off): `explain=0`
  on checks, batches and converter builds: the same verdict and findings with the checker's own
  English text, no fixes, `explained: false`, billed as a validation unit even when the file fails;
  a later explained check of the file marks it once; `explain=0&fix=1` refused before metering
  (pro/README.md "The metered API plan", `pro/metered-api.test.mjs`).

- Metered validation API, part 2b (2026-11-27, metered-api-site-vendor-page): einvoice-site's API page
  in all three languages now matches the shipped `api` plan: a validation-only section naming
  `explain=0` with its response shape and billing (a failing file stays a validation unit,
  `explain=0&fix=1` refused), how usage is counted and billed (one unit per file and month by
  SHA-256, the minimum paid in advance and credited, usage above it charged once with the next
  renewal, `x-usage-amount-cents`, `GET /v1/billing/usage`, the safety caps), and the early-access
  form on the page itself with "software vendor" pre-selected. The old "billed monthly in arrears"
  line, wrong for the minimum, is gone from the page and corrected in docs/PRICING.md.

- Metered validation API, part 2c (2026-11-27, metered-api-settle-schedule): the month-end settlement
  runs by itself on the Worker. `SettleClock`, a SQLite Durable Object (`worker/settle-clock.mjs`;
  binding and migration in `wrangler.jsonc`), is armed by the first request to an isolate and wakes
  every 6 hours; from 06:00 UTC on the 1st it calls `settleUsage` for the closed month (up to three
  months of catch-up after a gap) and records the month. An alarm, not a cron trigger, because the
  account's 5 are in use (`platform/ci/cron_budget.py`). The claim per account and month still makes
  a re-run, or the admin endpoint at the same time, answer "already". Billing dark: logged, nothing
  stored. `USAGE_SETTLEMENT=off` stops it. Tested against the real billing on the fake provider
  (`worker/settle-clock.test.mjs`), bundled by `wrangler deploy --dry-run` (both bindings listed),
  and run in workerd with `wrangler dev`: the alarm fired 60 s after the first request and logged
  `usage_settlement.unavailable` for 2026-10 with billing dark.

- einvoice-site in Dutch (2026-11-27, einvoice-site-dutch): the marketing site's fourth language, every
  page under `/nl/` (home, boekhouders, api, prijzen, the four deadline pages, vroege-toegang, privacy
  and the form-flow pages), Belgium first for Flemish accountants, each deadline text in Dutch, the
  sign-up email in Dutch, and a D1 migration so the form stores `nl`. Drafted by the agent, not yet read
  by a native speaker (einvoice-site README, "Dutch").

- Accountant client dashboard, part 2 (2026-11-27, accountant-client-dashboard-part-2-email-digest):
  the dashboard as an opt-in weekly or monthly email to the confirmed sign-in address
  (`pro/digest.mjs`, DE/FR/EN/NL/PL): counts and rule ids only, never a client's name or ids, so the
  mail provider stays outside the DPA's customer data; `PUT /v1/account/digest` and a select in the
  workspace's sign-in email panel; sent by `POST /v1/admin/digest/send` (ADMIN_TOKEN), once per
  account and ISO week or month, a failed send retried on the next call, 40 sends a call. Privacy
  Policy 2026-11-27 (EN/DE/FR) names the new use. Off until the owner sets the mailer
  (`RESEND_API_KEY`). pro/README.md "The client summary email".
- Accountant client dashboard, part 3 (2026-11-27, accountant-client-dashboard-part-3-digest-schedule):
  the summary email's schedule, shipped off. `DigestClock`, a second SQLite Durable Object
  (`worker/digest-clock.mjs`, binding `DIGEST_CLOCK`, migration `v2`; an alarm because the account's
  cron triggers are used up), runs hourly and calls the same `sendDigests` as the admin endpoint:
  weekly from 07:00 UTC Monday, monthly from 07:00 UTC on the 1st, each up to 2 or 3 days late and
  no later. The store's claims keep it to one email per account and period; failed sends are
  retried on the next two runs, then the period closes; over 40 sends the next run is a minute
  away. It sends nothing, and is not even armed, unless the Worker variable `DIGEST_SCHEDULE` is
  `on`: an unattended send is the owner's call. 9 tests (`worker/digest-clock.test.mjs`), bundled by
  `wrangler deploy --dry-run` (three bindings listed).

- Leitweg-ID form warning (2026-11-28, leitweg-id-pruefen): `XR-012`, a warning when the buyer
  reference is a valid Leitweg-ID once a "Leitweg-ID:" label is dropped or its spaces, dots or slashes
  are made hyphens, or a run of digits that passes MOD 97-10; explained from templates in EN/DE/FR/NL
  (`leitweg-form.test.mjs`). Measured on the free tool (`ventures/einvoice-preflight/leitweg-id-bench.mjs`):
  the official EN 16931 and KoSIT rules flag 1 of 11 buyer-reference mistakes (the missing one,
  BR-DE-15). Front door: the German page `leitweg-id-pruefen.html` with an in-browser check-digit field.
- § 13b UStG als E-Rechnung (2026-11-29, e-rechnung-reverse-charge-13b, front door): the German page
  `ventures/einvoice-preflight/e-rechnung-reverse-charge-13b.html` (a construction sub's reverse-charge
  XRechnung, category AE; § 13b Abs. 2 Nr. 4, § 14a Abs. 5 and § 14c Abs. 1 UStG quoted) and
  `reverse-charge-bench.mjs`, thirteen variants measured: the official rules reject a customer with no
  VAT ID or register number (BR-AE-02), which the built-in checks missed, so INV-068 now reports it in
  both copies (explained here in en/de/fr/nl) and both creators refuse such a draft; they also reject
  a Steuernummer-only seller (BR-CO-26, built-in still silent: NEXT.md's BR-CO-26 item), AE at 19 %
  and AE with no reason; they pass a Bauleistung at 19 % or as E, and any wording of the reason.
- Gutschrift als E-Rechnung (2026-11-28, gutschrift-e-rechnung, front door): the German page
  `ventures/einvoice-preflight/gutschrift-e-rechnung.html` (Gutschrift under § 14 Abs. 2 Satz 5 UStG vs
  the seller's credit note, codes 380/381/384/389) and `gutschrift-bench.mjs`, twelve credit-note files
  measured: the official rules pass a 381 with no BT-25 (only INV-033 flags it) and a 381 with negated
  amounts (nothing flags it; Peppol BIS allows a negative credit-note total), warn on a 384 without
  BT-25 (BR-DE-26), and reject a root/code mismatch (BR-CL-01). Next item 9 below if accountants ask.

- MINIMUM and BASIC WL between German businesses (2026-11-29, de-minimum-basicwl): `INV-067`, a
  warning on a ZUGFeRD / Factur-X file whose BT-24 ends in `minimum` or `basicwl` (ZUGFeRD 2.0's
  `urn:zugferd.de:2p0:*` too) when the seller is in Germany (country, else the VAT prefix) and the
  buyer is not shown abroad (MINIMUM carries no buyer address). The BMF does not count these
  profiles as an E-Rechnung (UStAE 14.1 Abs. 14 Satz 4, BMF letter 15 Oct 2025; FAQ question 7), so
  the file is a sonstige Rechnung, allowed only in the transition. Measured before: a German MINIMUM
  file got no word of this on either profile option. Explained in EN/DE/FR/NL; on the error-code
  page; 4 tests in `de-profile.test.mjs`. The same in the free edition and its Python CLI: done
  2026-11-30 (de-minimum-basicwl-free-edition; `ventures/einvoice-preflight/de-profile.mjs`, `de_profile.py`).

- Negated credit note (2026-11-29, negated-credit-note): `INV-066`, a warning on a credit note (381)
  whose gross total is negative, read from the gross first so a credit note with prepayments above its
  total is not warned, and left alone when the note names a negative invoice from the same seller in
  the batch (a negative credit reversing it). Runs on a single file as a batch of one; explained in
  EN/DE/FR/NL. 5 tests in `creditlink.test.mjs`, one on the bench's own case 4 (the creator's XRechnung
  credit note with every amount negated): the official EN 16931 and KoSIT rules pass it, this warns.

- German "E-Rechnung Pflicht 2027" front door (2026-11-29, e-rechnung-pflicht-2027): the free tool's
  `pflicht-2027.mjs` turns the year of the supply, the issuer's prior-year Gesamtumsatz (800,000 euro for
  2027), recipient and the § 33 / § 34a UStDV exceptions (not under § 13b) into which formats may still be
  sent (e-invoice, paper, PDF with consent, non-e-invoice EDI), each rule quoting BMF FAQ question 11. The
  page `e-rechnung-pflicht-2027.html` evaluates it in the browser and prints its decision table, bound by
  `e-rechnung-pflicht-2027.test.mjs`. The answer engine is free; the paid workspace is the step after "yes".

- German "XRechnung-Fehler" front door (2026-11-29, xrechnung-fehler): `xrechnung-fehler-bench.mjs` puts
  19 common mistakes one at a time into the creator's XRechnung 3.0 UBL and checks each with the official
  EN 16931 + KoSIT Schematron: 11 rejected, 7 only warned (invalid IBAN, phone "k. A.", email without @,
  the 2.3 identifier, 383, 384 without BT-25, a German date), 1 information (no delivery date); 5 are seen
  only by the official rules. `build-xrechnung-fehler-page.mjs` writes `xrechnung-fehler.html` from it and
  from the compiled KoSIT rules (all 61 codes with a plain-German line, each BR-DE code linked to its
  `rules/de/` page); `xrechnung-fehler-page.test.mjs` fails on a moved result or an unexplained new code.
  BR-TMP and BR-DEX-01, -09, -15 pages followed the same day (below). Open: the measured "only warned" cases are a
  candidate paid-tier warning ("passes KoSIT, a recipient may still reject").

- Facture d'acompte and French "Facture d'acompte électronique" front door (2026-11-29,
  facture-acompte-electronique): the free creator writes type 386 and, under the France profile, refuses
  326 and 875-877, which `facture-acompte-bench.mjs` measured rejected by BR-FR-04 (the free copy wrote them
  silently since the entry below); built-in FR-010 mirrors BR-FR-04's list. A French final invoice that
  deducts nothing, or deducts the deposit net, passes every official rule, as in Germany. Open: port FR-010
  when the paid copy gets the France profile; the paid-tier deposit-matching check below covers French
  factures d'acompte too (same upload, BT-25 numbers against the deposit invoices' totals); built-in XR-007
  blocks 386/383 where KoSIT's BR-DE-17 only warns.

- Construction invoice types and German "Abschlagsrechnung als E-Rechnung" front door (2026-11-29,
  abschlagsrechnung-e-rechnung): the creator takes `type_code` (380, 326, 875, 876, 877) and
  `preceding_invoices` (each a BT-25 reference, UBL `cac:BillingReference`, CII
  `ram:InvoiceReferencedDocument`), warns on a 876/877 that deducts nothing, and the German, English and
  French forms offer them. Fix: the built-in type-code map (`document.mjs`) lacked 875, 876 and nine
  other codes of the official BR-CL-01 lists, so valid Abschlagsrechnungen failed INV-032.
  `abschlagsrechnung-bench.mjs` measures: every code passes XRechnung UBL/CII and Peppol except 326 to an
  Austrian buyer (PEPPOL-EN16931-P0112); a final invoice that deducts nothing, or deducts net instead of
  gross, passes every rule; only BR-CO-16 catches a prepaid amount the due amount ignores. Open: a
  paid-tier check that reads the progress invoices themselves (the accountant uploads the job's
  invoices together) and says whether the final one deducts them, which no Schematron can. Also open: `document.mjs` maps a few codes (262, 296 and others) to a different kind than UBL's BR-CL-01 lists them under; left as it was.

- French "Avoir et facture électronique" front door, FR-011 / FR-012, CII credit-note kinds (2026-11-29,
  avoir-facture-electronique): `avoir-bench.mjs` (free copy) measures 14 credit-note files (11 CII, 3 UBL)
  under EN 16931 + BR-FR. Rejected: no reference or no BT-26 date (BR-FR-CO-05), 384 without reference
  (BR-FR-CO-04), 383 (BR-FR-04), UBL root/code mismatch (BR-CL-01). Passed everything: a credit note
  with negated amounts, a negative 380 citing nothing. Fixes in both copies: the built-in France profile
  now has FR-011 (credit note reference without its date; waits when lines carry references) and
  FR-012 (corrective invoice without reference), with en/de/fr/nl templates here; the CII reader takes
  the document kind from the type code (261, 396, 502, 503 credit notes, 383 debit note), where only
  381 counted, so a valid 261 failed INV-034; CII and UBL readers keep the BT-26 date as
  `original_invoice_date`. Open: a warning for a credit note with negated amounts on the France
  profile (the paid INV-066 covers the German case; not measured here), and for a negative 380 citing no
  invoice.

- XRechnung BR-TMP and extension rule pages (2026-11-29, xrechnung-br-dex-rule-pages): ten pages in
  EN/DE/FR in the free front door's `rules/` (every BR-TMP rule, BR-DEX-01, -09, -15), each claim
  asserted under the official rules in `rules/rules.test.mjs`; `xrechnung-fehler.html` links them.
  Measured: BR-TMP-3 fails `1` vs `1.0`; the extension's `application/xml` attachment still fails
  BR-CL-24, and a BR-DEX-09-correct amount due with a third-party payment fails BR-CO-16 (both core
  rules do not know the extension). Candidate paid-tier explanation: say which of a conflicting pair
  the recipient's validator is likely to run. Open: BR-DEX-02 to -08 and -10 to -14.

- Peppol rule pages, batch 2 (2026-11-30, peppol-rule-pages-b): ten pages in EN/DE/FR/NL in the free
  front door's `rules/` (`data/peppol-b.json`) for Belgian Peppol senders: PEPPOL-EN16931-R002, -R040,
  -R041, -R042, -R044, -R061, -R110, -R111, -R130 and PEPPOL-COMMON-R043. Each claim is asserted on a
  Belgian Peppol UBL and a Peppol CII invoice under the official 3.0.22 rules (`rules/rules.test.mjs`,
  last test). Measured, not in the messages: CII's R002 has no German exception and refuses one note with
  a subject code; R040's 0.02 slack and a 0.1 percentage failing; R044 refusing `False`; R061 reading the
  CII mandate from the payment terms. Two Dutch example VAT numbers (`BE0123456789`, a failing mod-97 sum)
  corrected. Candidate paid-tier fix: rewrite a 0.1 percentage to 10 and merge multiple notes into one
  (both safe and mechanical). Open: PEPPOL-EN16931-R005, -R054, -R055, -R080, -R100, -R101 and the
  country rules (DK-R, SE-R, NL-R).

- Free-edition checker fixes ported (2026-11-28, einvoice-pro-free-fixes): strict ISO dates in one
  `parseIsoDate`, one cent-rounding helper with the 10^13-unit fix, credit-note gross read as the CLI
  reads it, a negative invoice's sign on the header base, Verifactu chain findings matched by the whole
  record id, a 400 for a wrong-typed batch name, and INV-038's fix with two decimals. 6 free tests that
  failed on this copy now pass here (docs/reports/2026-11-27-einvoice-free-paid-drift.md, "2026-11-28").

- Final invoice against its progress invoices (2026-11-29, final-invoice-deductions): the "Open"
  paid-tier check from abschlagsrechnung-e-rechnung. A batch with a Schlussrechnung (877) or
  Teilschlussrechnung (876) returns `jobs`: the final invoice read with the 875/326 invoices it
  settles (every BT-25, now kept as `preceding_invoices` by `ubl.mjs`/`cii.mjs`), `PRO-JOB-001`..`006`
  (deducts nothing, net instead of gross, another amount, named but not uploaded, uploaded but not
  named, matches as BT-113 or minus lines), DE/FR/EN, a card per job in the workspace, never blocking
  (`pro/progress.mjs`, `pro/progress.test.mjs`, pro/README.md "Final invoices and progress
  invoices"). Open: the free tool's `abschlagsrechnung-e-rechnung.html` pointing at it once the
  workspace is deployed (jobs in the history and dashboard, and NL/PL text, done 2026-11-30, below).

- Creator document types, France profile, BT-8 and deliver-to address (2026-11-30, port-creator-doc-types):
  the free edition's creator work of 2026-11-28/29 ported into `generate.mjs` and `facturx-pdf.mjs`, so
  `POST /v1/generate`, the CLI and the PDF converter's writer have it: `type_code` 326 and the construction
  codes 875, 876, 877 (XRechnung's BR-DE-17 list; a final invoice may name each progress invoice it settles,
  `preceding_invoices`, BG-3 repeated, and warns when it deducts nothing), the French facture d'acompte 386
  (BR-FR-04's other codes refused under `profile: "france"`; 386 warns in XRechnung), the `france` profile
  (SIREN as BT-30/BT-47, billing mode BT-23, PMD/PMT/AAB notes, also as Factur-X), VAT on debits
  (`vat_on_debits`, BT-8: 3 in UBL, 5 in CII) and a full deliver-to address (`delivery_address` with name and
  second street line, BG-15; the XRechnung BR-DE-10/11 fallback to the buyer's address kept). Reverse charge
  (AE) now also takes the buyer's legal registration (BR-AE-02). The paid-only creator features (HR-CIUS,
  line allowances, BR-CL-23 units) are unchanged. Tests: `generate-doc-types.test.mjs` (17),
  `generate-france.test.mjs` (11, ported). Not done (closed: the fields landed on `create.html` in PR #20565, creator-form-part-2): the fields on `create.html` (the free edition moved its
  form into `create-form.mjs`; Next item below).

## Known gaps (quality audit 2026-12-01)

From [`2026-12-01-einvoice-pro.json`](../../../../portfolio/quality/audits/2026-12-01-einvoice-pro.json),
the first audit of the paid edition (claims 2, the only gate it missed):

Closed since (2026-12-01): the official rules are explained without a model (official-rule-templates,
official-code-list-explain: 206 rules in DE/FR/NL/EN; the long tail of BR-CO and Peppol still needs a
model, see the Done entries); the German fallback notice no longer says "Englisch" for KoSIT's German
BR-DE messages (`CHECKER_NOTICE_ORIGINAL`). And (audit-gaps-sample-pack): the sample audit pack is
built with the official rules and refuses to build without them; `examples/ubl-invoice.xml` now carries
a seller contact, the buyer's post code and a delivery date, so it passes KoSIT's rules (it failed
BR-DE-2 and BR-DE-9 while the pack called it PASS); the stale discount comment is gone; the XRechnung
CII invoice and credit note carry a Leitweg-ID with valid check digits (`04011000-12345-03`, was `-34`),
and einvoice-site's worked example puts its one wrong digit on that (`-04`). The same fixes are in the
free edition. `auditpack.test.mjs` holds both clean examples to zero official errors. Open: the site copy
still promises plain text for every BR-* rule (`apps/einvoice-site/content/i18n/*.mjs`); soften it or
template the rest of BR-CO and Peppol. Narrowed 2026-12-04 (official-rule-families): 1,517 of 1,796 official
ids now have model-free text (was 202); 279 remain, listed in that Done entry.
**Closed 2026-12-04** (einvoice-rule-pages-br-co), both halves: the rest of BR-CO and of the core
BR-nn rules (21 here: BR-18 to -20, -28, -45 to -47, -51 to -54, -56, -57, BR-CO-05 to -08, -21 to -24; BR-CO-20 had landed in PR #21317) now
have public rule pages in all four languages, each claim checked under the official rules
(`ventures/einvoice-preflight/rules/data/en16931-g.json`, `rules/README.md`), so the official templates
here went to 265 rules with the BR-DEC and BR-CL pages from PRs #21629 and #21807 (BR-CO-21 to -24 no longer borrow BR-33/38/42/44's text, re-landed 2026-12-06); and the site's "Explain" bullet in all four languages now names what
is explained in plain language (our checks and the official rules written up) and says any other rule
comes with at least its official message. Still without a template: the VAT-category -03, -04, -06,
-07 rules, BR-B, BR-IG, BR-IP, most BR-CL rules, and the rest of Peppol.

Closed the same day: comments no longer feed the PRO scanners (an old PayableAmount in a comment
failed a valid invoice), and BR-CO-16 with a non-zero rounding amount has a test.
- Worked example on einvoice-site (2026-12-01, site-sample-report): `/de/beispiel/`, `/fr/exemple/`,
  `/en/example/`, `/nl/voorbeeld/` show the paid pipeline's real output for one sample XRechnung (four
  everyday mistakes put into `examples/xrechnung-cii-invoice.xml`): 6 findings explained in the page's
  language, the 2 safe fixes (`currency-case`, `date-format`) as a diff, the 3 findings left for a person
  (Leitweg-ID check digits, seller phone, time of supply), the BMF kind of error, and the upload and corrected
  file to download. `apps/einvoice-site/build-sample.mjs` writes `content/sample-report.json`;
  `test/sample.test.mjs` (5 tests) regenerates it and fails on any drift. Linked from every page's navigation.
  Not done: native reads of the new DE/FR/NL copy; an example with the official Schematron's findings
  (needs the rules installed at build time); a Factur-X / French example.

## Next (by what stands between the bet and a paying accountant)

1. Hosting, part 3 (part 2 done 2026-11-26: the Worker + D1 build, and the manual deploy workflow
   `einvoice-preflight-deploy.yml` with `worker/provision.mjs`, which creates the `einvoice-pro` D1
   database in the EU jurisdiction, writes the deploy config, syncs the Paddle catalog and secrets,
   generates `CHECKOUT_SECRET` once and smoke-tests the pages; Cloudflare named as the hosting
   sub-processor in the Privacy Policy and the DPA's Annex I.B, II and III in all three languages,
   invocation logs off; docs/HOSTING.md "Deploying"; the Impressum page `/app/impressum` in EN, DE
   and FR with a production sign-up guard until its details are filled, done 2026-11-27,
   `pro/provider.mjs`, LAUNCH-REVIEW.md section 4): the owner supplies the Impressum address, the
   LLC's representative and a GDPR Art. 27 EU representative (ask `einvoice-provider-identification`),
   a run writes them into `pro/provider.mjs`, and the workflow runs once (Cloudflare
   secrets are already shared with the other apps); then add `einvoice-pro` to `set-admins.yml`'s
   `apps`, re-read CPU per check from Workers Metrics, and point einvoice-site's CTA at the
   Worker's `/app`. A D1-backed sign-up cap if trial abuse shows up (the in-memory one is per
   isolate). The Node container (`Dockerfile.pro`) stays the alternative and the only Saxon route.
2. Workspace page, part 2 (part 1 done 2026-11-26: `/app` with trial sign-up, key sign-in, clients,
   batches, explanations, fixed file and diff downloads, history; API keys on the page and the
   Terms and Privacy Policy linked at sign-up with the accepted version recorded, done 2026-11-26,
   `pro/legal/`, pro/README.md "The workspace page"; email sign-in, a confirmed address and a
   one-time link that issues a new key, done 2026-11-26, pro/README.md "Email sign-in", off until
   the owner sets `RESEND_API_KEY` and a sending domain; the data processing agreement, GDPR Art. 28
   with the 2021/914 SCCs, incorporated by the Terms and served at `/app/dpa`, done 2026-11-26,
   pro/README.md "The workspace page"; German and French versions of the three legal pages, the
   English text governing, done 2026-11-26, pro/README.md "Translations"): check the DPA's SCC
   clause choices against EUR-Lex once it answers (403 at the proxy again on 2026-11-26), and the
   German and French SCC terms against the official language versions there;
   the host is named (Cloudflare, 2026-11-26, item 1); and the einvoice-site CTA pointing at `/app`
   once the deploy has run.
3. XSD schema validation: CII D16B done 2026-11-26 (`cii-xsd.mjs`, rules CII-001..007, for
   EN 16931 files and their CIUSes, namespaces included; 499 of 499 verdicts agree with xmllint;
   README, "CII schema (XSD) validation"). UBL 2.1 done 2026-11-26 (`build-ubl-schema.mjs` from
   the OASIS UBL-2.1.zip, which docs.oasis-open.org served this time, SHA-256 pinned;
   `ubl-xsd.mjs`, UBL-XSD-01..07 on every UBL file; same verdict as xmllint on 38 of 38 files and
   21,719 of 21,726 mutated ones, the 7 being base64 that libxml2 accepts and Xerces refuses,
   `eval/ubl-xsd-2026-11-26.md`). Both are "checked" on einvoice-site in all three languages.
   Factur-X MINIMUM, BASIC WL and EXTENDED done 2026-11-26 (`build-facturx-schema.mjs` from the
   Factur-X 1.0.9 XSDs, picked by BT-24 in `cii-xsd.mjs`; CII-005 also refuses undeclared attributes;
   1,199 of 1,199 mutants agree with xmllint, `eval/facturx-xsd-2026-11-26.md`). The French
   EXTENDED-CTC-FR schema done 2026-11-26 (the full UN/CEFACT D22B set akretion ships as
   `cii-extended-ctc-fr`, read by `build-facturx-schema.mjs`, picked by BT-24; 5 of 5 FNFE-MPE
   examples and 1,499 of 1,499 mutants agree with xmllint, same eval file). Next: the XRechnung
   extension's schema, if German files declaring it turn up.
4. Accountant client dashboard, part 4 (part 3, the schedule, done 2026-11-27 and off until the
   owner sets `DIGEST_SCHEDULE=on`, below): client names in the email only with the DPA Annex III change and the 30-day
   notice (pro/README.md "The client summary email"); and the failing rules grouped by the
   invoice's seller once the run history stores a seller id (today it keeps hashes and rule ids
   only; a seller VAT id would be personal data under the DPA, so it needs the Annex I update in the
   same PR), if accountants ask.
5. Polish KSeF, part 3 (part 1 done 2026-11-26: PL templates in four languages, `lang=pl`; part 2:
   the workspace in Polish and the einvoice-site Poland page, both done 2026-11-26): the
   native-speaker read of the Polish templates and workspace (Must do above), and a Polish-language
   version of einvoice-site, only if Polish accountants are a market worth the site's space (bets.md
   lists KSeF as a growth path, not the wedge; the form's country boxes now count PL requests).
6. PDF to ZUGFeRD, part 3 (parts 1 and 2 done 2026-11-26: `POST /v1/convert`, the workspace's
   convert screen with build, check and a download locked until the totals match, and discounts and
   charges below the table and rows continued across pages; row discounts from a discount column
   done 2026-11-26; a row's discount editable on the convert screen and saving the converted invoice
   to a client's history, both done 2026-11-26; a discount printed on its own line under its row
   done 2026-11-26; a description over several lines and across a page break, and rows in m³ and t,
   done 2026-11-26): scans (OCR) if customers send them.
7. Dutch, part 2 (part 1 done 2026-11-27: every non-KSeF rule explained in Dutch, `lang=nl`): a
   native speaker's read of `pro/explain-catalog-nl.mjs` and the workspace's Dutch strings (Flemish and
   Netherlands usage; part 2, the workspace page and emails, done 2026-11-27; einvoice-site in Dutch,
   every page under `/nl/` written for Belgian accountants, done 2026-11-27, einvoice-site README
   "Dutch"): the same native read for `apps/einvoice-site/content/i18n/nl.mjs`, and the Dutch pages'
   CTA pointed at the workspace once the deploy has run.
8. Metered validation API, part 2 (part 1 done 2026-11-27; `explain=0` plain validation done
   2026-11-27; the settlement on a schedule, a Durable Object alarm since no cron trigger is left,
   done 2026-11-27, below): the einvoice-site API page's link to the `api` plan's sign-up
   once the deploy has run (the page itself, done 2026-11-27, below).
9. Negated credit note, part 3, if accountants ask (part 1, `INV-066`, done 2026-11-29, below; part 2,
   the free tool's checker and its Python CLI warn too and `gutschrift-e-rechnung.html` says so, done
   2026-11-29, negated-credit-note-free, with the Python CLI treating a warning as non-blocking in every
   output format): INV-066 checked on real ERP credit notes once accountants share them (only
   hand-written and generated files are tested).
