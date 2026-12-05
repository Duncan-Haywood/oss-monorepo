# fixtures/itar: sources for the ITAR vs CMMC page

Read 29 Nov 2026 for `/itar-vs-cmmc` (`src/itar-cmmc.mjs`). `test/itar-cmmc.test.mjs` pins each file's
sha256 and finds every quotation on the page in one of them, word for word (whitespace folded).

| File | Source | How it was made |
|---|---|---|
| `cfr-22-120.33.txt`, `-120.50`, `-120.54`, `-120.56`, `-120.62`, `-120.63` | 22 CFR 120 (ITAR), `https://www.ecfr.gov/api/versioner/v1/full/2026-11-01/title-22.xml?part=120&section=<n>` | XML tags stripped, one paragraph per line (the versioner API needs `Accept-Encoding: gzip`) |
| `cfr-22-122.1.txt` | 22 CFR 122.1, same API and date, `part=122&section=122.1` | same |
| `cfr-15-734.13.txt`, `cfr-15-734.18.txt` | 15 CFR 734 (EAR), same API and date, `title-15.xml?part=734&section=<n>` | same |
| `cui-registry-export-controlled.txt` | `https://www.archives.gov/cui/registry/category-detail/export-control` ("last reviewed on May 8, 2025") | page text from "CUI Category: Export Controlled" to the "last reviewed" line, one cell per line |

The registry's authority table still cites the pre-2022 ITAR number 22 CFR 120.21; the page quotes only the category
description and banner, not that table.
