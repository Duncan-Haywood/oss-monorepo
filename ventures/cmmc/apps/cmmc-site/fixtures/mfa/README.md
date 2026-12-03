# fixtures/mfa: sources for the CMMC MFA page

Read 3 Dec 2026 for `/cmmc-mfa-requirements` (`src/mfa.mjs`). `test/mfa.test.mjs` pins the file's sha256 and
finds every quotation on the page in a saved source, word for word (whitespace folded). The page also quotes
32 CFR 170.21 and 170.24 from `fixtures/fips/` (hashes pinned by `test/fips.test.mjs`).

| File | Source | How it was made |
|---|---|---|
| `nist-sp-800-171r2-3.5.3.txt` | NIST SP 800-171 Rev. 2 PDF, `https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-171r2.pdf` (PDF sha256 `298bdbfcf6a4890a564b225c893230a0b32b2e69e3b98dd898aaeb1d544c5e12`) | `pdftotext -layout`; requirement 3.5.3 with its discussion and footnotes 24 and 25, the Appendix B glossary entries for local access, network access, privileged account, privileged user and remote access, and requirement 3.7.5 with its discussion; line breaks joined, page headers and footers dropped, section labels (`DISCUSSION`, `FOOTNOTE 24`, `GLOSSARY (APPENDIX B)`) ours |
