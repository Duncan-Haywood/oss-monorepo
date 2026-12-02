# 1099-K Reconciliation Worksheet

A free browser worksheet for gig and marketplace sellers — Etsy, eBay,
Poshmark, Mercari, Depop, Whatnot, StockX, or any other marketplace or
payment app — that reconciles one or more Form 1099-K Box 1a gross-payment
totals down to an estimated net profit (before self-employment tax and other deductions). Enter each platform's Box
1a figure, back out refunds and any sales tax the marketplace collected and
remitted on your behalf, subtract your own costs, and see a per-platform
and combined result. Entirely client-side; nothing is uploaded.

**Live tool:** https://marisstella.app/1099k-reconciliation-worksheet/

After using this, you can now **see what each 1099-K's gross figure
actually reconciles to as net profit, per platform and combined**, which
used to mean either guessing, overpaying tax on the raw gross amount, or
redoing the same subtraction by hand for every marketplace separately.

## Why this exists

Form 1099-K Box 1a is a **gross** figure. The IRS's own General
Instructions for Forms 1099-K define it as the gross amount of reportable
transactions "without regard to any adjustments for credits, cash
equivalents, discounts, fees, refunds, or other amounts" — and under
marketplace-facilitator laws now in effect everywhere that levies sales
tax, a large marketplace also collects and remits sales tax on a seller's
behalf, money that commonly still counts toward that same gross total even
though it was never the seller's income. Neither of those is a matter of
opinion; both are structural facts about how the form is defined and how
marketplaces report.

The result: sellers open a January 1099-K and see a number thousands of
dollars higher than what they actually made, with no reconciliation
provided anywhere on the form itself — a genuinely confusing, recurring
experience discussed every filing season across seller communities (see
`VENTURE.yaml` for the named channels).

## Try it

Open [`index.html`](index.html), add a row per 1099-K you received (or
click **Load an example**), and see the reconciled result update per row
and combined across every platform. Export the worksheet as a CSV to keep
or hand to whoever prepares your return, or click **Copy share link** to
hand the whole worksheet — every platform row, not just the totals — to a
tax preparer, bookkeeper, or spouse as a URL that reopens with the same
rows filled in. Opening a shared link replaces whatever is saved in that
browser, since the recipient is looking at someone else's worksheet, not
resuming their own.

## What it calculates

All in [`calc.mjs`](calc.mjs), pure functions with no dependencies:

- **`reconcileRow`** — for one platform: backs Box 1a down to an adjusted
  gross receipts figure (subtracting refunds and marketplace-remitted
  sales tax), then subtracts costs (fees, cost of goods sold, shipping) to
  estimate net profit. Raises a high-severity finding if the entered
  adjustments exceed Box 1a (a data-entry check), a medium finding if
  non-income adjustments are an unusually large share of Box 1a, and an
  info finding if the platform shows an estimated loss.
- **`reconcileAll`** — reconciles every row, totals the result, and always
  raises a "this is a worksheet, not a filing" disclosure on any non-empty
  worksheet — the same always-on-disclosure pattern this portfolio's
  `quarterly-estimated-tax-calendar` uses, so the output can never be
  mistaken for a completed determination.
- **`toCsv`** — the reconciled worksheet as an exportable CSV, ending with
  a Schedule C block (`scheduleCLines`) a preparer can key from: line 1,
  line 2, line 4, line 10 and Part V, per the Instructions for Schedule C.

[`share.mjs`](share.mjs) encodes the row list into a URL fragment for the
**Copy share link** button, and decodes one back on load. Unlike this
portfolio's fixed-field share modules, the row count here is unbounded, so
the whole array rides as one JSON payload rather than as indexed query
fields — each row is still independently validated and coerced the same
way `reconcileRow` treats its own input, capped at 25 rows against a
pathologically long crafted link.

Every output is a **reconciliation worksheet to verify, never a filed
amount or a determination of the filer's actual tax liability** — the
user remains the filer and the decision-maker.

## Disclaimers

This is not tax, legal, or financial advice, and it does not replace a
qualified tax professional. Verify every figure against the platform's own
1099-K and payout statements before relying on it, the same as any free,
best-effort tool.

Optional [GitHub Sponsors](https://github.com/sponsors/Duncan-Haywood) never
changes what this tool does.

## Privacy

Everything runs in your browser. The numbers you enter are **never
uploaded** — there is no server component at all. A shared link encodes
your rows into this page's own URL fragment, which is never included in
any network request, so nothing leaves your browser when you share it.
Anonymous feature events (`row_added`, `row_removed`, `csv_exported`,
`example_loaded`, `link_copied`) are counted in `localStorage` only, never
transmitted, never tied to your identity. Do Not Track and Global Privacy
Control are honoured, and a button on the page turns counting off
entirely.

## Development

```sh
node --test
```

## Status

`stage: prototype` in [`VENTURE.yaml`](VENTURE.yaml). The reconciliation
arithmetic and CSV export are done and tested; no external user contact has
happened yet — see `kill_criteria` in `VENTURE.yaml`.

## Known gaps

From quality round 106 ([audit](../../portfolio/quality/audits/2026-11-23-1099k-reconciliation-worksheet.json)). Fixed in that round: the loss finding now says a personal-item loss is not deductible (Schedule 1 lines 8z/24z), and the FAQ no longer says the full Box 1a need not be reported. Still open:

- No way to mark a row as personal items, reimbursements, gifts or a 1099-K received in error, so the worksheet still computes a business result for them.
- Negative values from a share link or browser storage silently become 0.

Fixed on 2026-11-29 (quality fix session): the CSV ends with a Schedule C block (line 1 gross receipts at the full box 1a total, line 2 refunds, line 4 COGS, line 10 fees, Part V shipping (line 27b on the 2025 form on, 27a before; corrected 2026-12-02), and the marketplace-remitted sales tax named as inside line 1 rather than assigned a line); the TOTAL line now foots, because adjusted receipts are no longer floored at zero (an impossible row shows its negative figure and the high finding); the TOTAL line fills every column; tests now pin the combined costs and every CSV cell (the three surviving mutants are caught); "1,200" and "$1,200.50" are read as amounts.
