# eBay Transaction Report Analyzer

A free browser tool for eBay sellers: **drop in your Seller Hub Transaction
report and see where every sale went, and which items make money.** The file is
read in the browser; nothing is uploaded. Independent of eBay and not
affiliated with it.

**Live tool:** https://marisstella.app/ebay-transaction-report-analyzer/

After using this, you can now **see what final value fees, Promoted Listings,
international and performance fees, refunds and under-charged shipping actually
cost, and the profit per item once you enter what each one cost you**, which
used to mean a hand-built pivot table or connecting a third-party app to your
seller account.

## Input

- **Transaction report** (required): Seller Hub → Reports → Downloads →
  Transaction report. Columns matched by name: `Transaction creation date`,
  `Type`, `Order number`, `Net amount`, `Item ID`, `Item title`, `Custom label`,
  `Quantity`, `Item subtotal`, `Shipping and handling`, the fee columns
  (`Final Value Fee - fixed`/`variable`, `Very high "not as described" fee`,
  `Below standard performance fee`, `International fee`) and `Description`.
  The metadata lines above the header row are skipped.
- **Unit costs** (optional): `item title (or custom label / item number),cost`
  lines, or typed into the table.

Unreadable rows are listed with a line number and reason, never dropped
silently. Rows the tool does not recognise go to an "other" bucket, and any
amount the fee columns do not explain (seller-collected tax, rounding) is an
explicit "adjustments" line, so the waterfall always ties to `Net amount`.

## Model

Each row lands in exactly one bucket (sale, refund, final value fee,
international, performance, Promoted Listings, listing, subscription, disputes,
labels, credit, other); payouts and transfers are excluded. Per item, each
order's net is split across its items by what the buyer paid, joined on the
order number; an item is its Item ID plus custom label, so each variation of a
listing keeps its own cost; charges with no order number stay at store level. The take rate
excludes shipping labels and disputes. Not modelled: your time, packaging, income
tax, labels bought outside eBay, currency conversion, other sales channels.

### Known gaps

Found by the [2026-12-05 quality audit](../../portfolio/quality/audits/2026-12-05-ebay-transaction-report-analyzer.json):

- A Promoted Listings fee is split across every item in its order, not charged to the promoted Item ID.
- The final value fee eBay credits back on a refund is netted into "Refunds", so refunds read smaller and the
  take rate larger than the buyer refund and the net fee would show.
- Payouts are totalled but not shown or reconciled, and gross sales are not adjusted to the Form 1099-K figure.
- A fee column the tool does not read (a regulatory operating fee, for example) lands in "Adjustments" and is
  left out of the take rate. Rows with fewer than three cells are dropped without being listed. Slash dates
  are read month-first.

Column names and row types were written from eBay's documented export layout,
not from a live account (see `VENTURE.yaml`).

## Run / test

```
node --test
```

Open `index.html` through any static server (ES modules need `http://`).
