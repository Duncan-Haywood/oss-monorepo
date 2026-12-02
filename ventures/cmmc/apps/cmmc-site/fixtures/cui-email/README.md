# fixtures/cui-email: sources for the "how to send CUI by email" page

Read 1 Dec 2026 for `/how-to-send-cui-by-email` (`src/cui-email.mjs`). `test/cui-email.test.mjs` pins each
file's sha256 and finds every quotation on the page in a saved source, word for word (whitespace folded).
The page also quotes DFARS 252.204-7012 from `fixtures/dfars/` and 32 CFR 2002.20 from `fixtures/cui/`
(hashes pinned by their own pages' tests).

| File | Source | How it was made |
|---|---|---|
| `cfr-32-2002.14.txt` | 32 CFR 2002.14 Safeguarding, `https://www.ecfr.gov/api/versioner/v1/full/2026-11-01/title-32.xml?part=2002&section=2002.14` (needs `Accept-Encoding: gzip`) | XML tags stripped, one paragraph per line |
| `nist-sp-800-171r2-3.13.8-3.1.3.txt` | NIST SP 800-171 Rev. 2 PDF, `https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-171r2.pdf` | `pdftotext -layout`; requirement 3.13.8 with its discussion, and 3.1.3 with the first paragraph of its discussion; line breaks joined, the page-footer line dropped, the hyphen breaks "export-/controlled" and "packet-/filtering" joined |
