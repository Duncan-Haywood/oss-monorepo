# INV-067 in the free edition and the CLI, on FeRD's and FNFE's own samples (2026-11-30)

**Question.** Does the free page and the Python CLI now warn on a ZUGFeRD / Factur-X MINIMUM or BASIC WL
file between German businesses (INV-067, ported from the paid edition), and stay quiet otherwise?

**Files.** The 11 MINIMUM and BASIC WL PDFs in the `correct` tree of the public ZUGFeRD corpus
(github.com/ZUGFeRD/corpus, read 2026-11-30; not copied into this repository): FeRD's ZUGFeRD 2.0 MINIMUM
(intarsys), four ZUGFeRD 2.1 samples (symtrax: MINIMUM and BASIC WL, "Rechnung"/"Einfach" and
"Buchungshilfe"), and FNFE-MPE's six French Factur-X examples (FR, DOM, UE; MINIMUM and BASIC WL).

**Run.** `preflightDocuments()` (the page's built-in route) and `python3 -m einvoice_preflight <pdf> --format json`
on each file, before and after this change; INV-067 counted.

| file | seller -> buyer | page before | page after | CLI before | CLI after |
|---|---|---|---|---|---|
| zugferd_2p0_MINIMUM | DE -> DE | 0 | 1 | read error | 1 |
| zugferd_2p1_MINIMUM_Buchungshilfe | DE -> DE | 0 | 1 | read error | 1 |
| zugferd_2p1_BASIC-WL_Buchungshilfe | DE -> DE | 0 | 1 | read error | 1 |
| zugferd_2p1_MINIMUM_Rechnung | DE -> FR | 0 | 0 | read error | 0 |
| zugferd_2p1_BASIC-WL_Einfach | DE -> FR | 0 | 0 | read error | 0 |
| FNFE Facture_{FR,DOM,UE}_{MINIMUM,BASICWL} (6) | FR -> FR / EU | 0 | 0 | 0 | 0 |

**Result.** INV-067 on 3 of 3 German-to-German files after (0 before), 0 of 8 controls (two German
sellers billing a French buyer, six French sellers), page and CLI agreeing on all 11.

**Found on the way.** The CLI could not read any of FeRD's five German samples: they open with a licence
comment of 4-6 KB, and the CLI looked for the root element in the first 2 KB (`detect_syntax`) or
4 KB (the PDF attachment sniffer), so it said "none of them is UBL or CrossIndustryInvoice XML" or
sent the CII file to the UBL reader. The page had the same fault fixed earlier (`facturx.mjs`,
`looksLikeInvoiceXml`). Now `facturx.py`'s `xml_head` skips a BOM, the declaration, processing
instructions and comments (up to 256 KB) for all three sniffers, including the DOCTYPE refusal,
which had the same 4 KB window; a prolog longer than 256 KB is refused. `eval/page-cli-parity.mjs`
on the 104 shipped files: unchanged.

**Not measured.** Real senders' MINIMUM files (only the specification bodies' samples were run).
Tests: `de-profile.test.mjs`, `tests/test_de_profile.py` (8, incl. the long prolog).
