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

**Still saying 27a for other expenses** (free tools, not a bet; each is "broken", so a fix is allowed
work, and each has tests that pin the old label):
- `ventures/ai-bookkeeper/taxforms.mjs` (+ test), `ventures/reseller-books/books.mjs`
- `ventures/expense-tracker/calc.mjs` (+ test)
- `ventures/freelancer-schedule-c-categorizer/calc.mjs` (+ test),
  `ventures/self-employed-schedule-c-categorizer/calc.mjs` (+ test), `ventures/freelancer-tax-pack/calc.mjs`
- `ventures/babysitting-business-kit/taxes.mjs` (+ test), `docs/posts/2026-10-30-babysitting-taxes.md`
- `ventures/1099k-reconciliation-worksheet/calc.mjs` and README

Make the line follow the tax year (27a only for 2024 and earlier) rather than replacing the string,
unless the tool only ever shows the current year. Payapps and the other bets' code did not match
`line 27a` in a `git grep` on 2026-12-02.
