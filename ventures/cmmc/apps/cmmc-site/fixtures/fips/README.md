# fixtures/fips: sources for the FIPS-validated encryption page

Read 29 Nov 2026 for `/fips-validated-encryption-cmmc` (`src/fips.mjs`). `test/fips.test.mjs` pins each
file's sha256 and finds every quotation on the page in one of them, word for word (whitespace folded).

| File | Source | How it was made |
|---|---|---|
| `cfr-32-170.21.txt` | 32 CFR 170.21, `https://www.ecfr.gov/api/versioner/v1/full/2026-11-01/title-32.xml?part=170&section=170.21` | XML tags stripped, one paragraph per line (the versioner API needs `Accept-Encoding: gzip`) |
| `cfr-32-170.24.txt` | 32 CFR 170.24, same API and date, `section=170.24` | same |
| `nist-cmvp-overview.txt` | `https://csrc.nist.gov/projects/cryptographic-module-validation-program` | page text from "Welcome to the CMVP" to "Status of CMVP validation effort", whitespace folded, one sentence per line |
| `nist-cmvp-validated-modules.txt` | `https://csrc.nist.gov/projects/cryptographic-module-validation-program/validated-modules` | text from "The validated modules search provides" to "The algorithms, protocols," |
| `nist-cmvp-fips-140-3-transition.txt` | `https://csrc.nist.gov/projects/fips-140-3-transition-effort` | text from "The Transition of FIPS 140-3 has Begun" to the end of the schedule table |
| `nist-sp-800-171r2-3.13.11.txt` | NIST SP 800-171 Rev. 2 PDF, `https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-171r2.pdf` | `pdftotext -layout`, requirement 3.13.11 and its discussion, line breaks and the "FIPS-/validated" hyphen break joined |

On the three CMVP pages, the spaces HTML extraction leaves around link text (`revoked ,`, `( bound module )`)
were removed; no word was changed.
