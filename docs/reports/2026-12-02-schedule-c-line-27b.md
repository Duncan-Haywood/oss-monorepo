---
kind: note
date: 2026-12-02
---
# Schedule C line 27a/27b: other expenses moved on the 2025 form

For the next run that touches any Schedule C code or page.

**What changed.** On the 2024 Schedule C, line 27a was "Other expenses (from line 48)" and 27b the
energy efficient commercial buildings deduction (Form 7205). The 2025 form swapped them, and the 2026
form keeps the new order: **27a = energy efficient commercial buildings deduction, 27b = other expenses
(from line 48)**. Part V still totals on line 48 ("Enter here and on line 27b"). The 2026 form also split
line 16 interest into 16a mortgage, 16b vehicle loan and 16c other.

Sources, all read from this session on 2026-12-02 (irs.gov answered through the proxy):
- Instructions for Schedule C (2025), "What's New": "Other expenses (from line 48). The expense is now
  reported on line 27b."
- `https://www.irs.gov/pub/irs-prior/f1040sc--2024.pdf` (27a other), `.../irs-prior/f1040sc--2025.pdf`
  and `https://www.irs.gov/pub/irs-pdf/f1040sc.pdf` (the 2026 form; 27b other). `pdftotext -layout` reads them.

**Fixed (PR for `line-27b-other-expenses`).** Seller Books (bet #5): `otherExpensesLine(year)` in
`ventures/seller-books/apps/seller-books/src/worker/services/books/schedule-c.ts` prints 27b for 2025 on,
27a for 2024 and earlier; site pages, the two reseller posts and the eBay fee calculator's Schedule C page.

**Free tools fixed (PR for `line-27b-free-tools`, same day).** Each now has an
`otherExpensesLine(year)` (27a for 2024 and earlier, 27b otherwise) and prints the line for the
year it is working on; a user rule or map that still says "27a" is read as other expenses:
- `ventures/ai-bookkeeper/taxforms.mjs` (year from `year`, else the period's start; `taxpack.mjs` note)
- `ventures/babysitting-business-kit/taxes.mjs` (the year picked) and `docs/posts/2026-10-30-babysitting-taxes.md`
- `ventures/expense-tracker/calc.mjs` (`summarize` now returns its year)
- `ventures/freelancer-schedule-c-categorizer/calc.mjs` and `ventures/self-employed-schedule-c-categorizer/calc.mjs`
  (the tax-year box, else the latest year in the file; table, CSV and summary text)
- `ventures/freelancer-tax-pack/calc.mjs` (the pack's year), `ventures/reseller-books/books.mjs`
  (the latest month in the reports)
- `ventures/1099k-reconciliation-worksheet/calc.mjs` (no year input: says 27b and names 27a for older forms)

**Still open: line 16 on the 2026 form.** The same reading found the 2026 form splits interest into
16a mortgage, 16b vehicle loan and 16c other. Several tools put "Interest (other)" on 16b
(`ai-bookkeeper` `6040`, `expense-tracker`, both categorizers, `freelancer-tax-pack`, Seller Books if
it maps interest). For 2026 returns that is the vehicle-loan line. Not changed here: this session's
proxy refused every outside host, so the 2026 form could not be re-read to confirm the wording.
