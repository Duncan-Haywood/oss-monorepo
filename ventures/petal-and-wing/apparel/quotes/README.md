# Maker quotes

`python3 tools/rfq.py quotes <quotes.json>` writes one file per piece here
(`<piece>.json`, `{"piece", "quotes": [...]}`). Each quote line keeps the RFQ
reference, maker ref, date, route, qty, options, unit price, setup, lead time,
MOQ, fabric sourcing, the quoted unit cost and our estimate at the time.
Re-merging the same RFQ, maker and line replaces the old entry.

- This folder is in a **public repository**. Commit only quotes a maker has
  agreed may be shared, or set `PW_QUOTES_DIR` (or `--quotes-dir`) to a
  private folder outside the tree. No client names or measurements are stored
  here, only the order reference.
- Only real, written quotes go here. Files marked `"_example": true` (such as
  `examples/sample-quotes.example.json`) are refused.
- Amounts are USD, as in `environments.json`.
