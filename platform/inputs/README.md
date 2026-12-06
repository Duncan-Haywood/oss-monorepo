# platform/inputs

One tested parser for what people type or upload: amounts, dates and CSV
(`parse.mjs`, no dependencies, browser and Node). It exists because the
2026-11-10 quality audits found 133 of 901 defects in input handling, the
same few bugs copied from venture to venture (backlog P131).

| Function | Behaviour (tested in `parse.test.mjs`) |
|---|---|
| `parseAmount(text, { decimal, required, percent })` | `"1,200"`, `"$1,200.50"`, `"(50)"`, `"1 200"` read right; `"1,2"`, `"12abc"` and a blank are errors, never 0 or a default |
| `parseDate(text, order)` | ISO and month-name dates need no order; `03/04/2026` needs `"DMY"` or `"MDY"`, and impossible days are errors |
| `detectDateOrder(values)` | the order a column proves (a part above 12), or `null` so the page asks |
| `parseCsv(text, { delimiter })` | RFC 4180 quotes and escapes, CRLF/LF/CR, BOM, guessed delimiter, an unclosed quote reported with its line |

Each returns `{ value, error }` (`parseCsv`: `{ rows, delimiter, error }`), so
a page has to say something about a bad field.

A venture page served on its own can't import `../../platform/`: copy
`parse.mjs` into the venture unchanged and import the copy; tests can import
either.

## Checking the copies that already exist

```
node platform/inputs/parse.mjs --sweep [--json] [--fail] [slug ...]
```

imports every venture module that exports `parseAmount`, `parseNumber`,
`parseNum` or `toNumber` and runs `checkNumberParser` on it. The cases are
relative to the copy's own reading of `"1200"`, so a copy that returns cents
passes when it is consistent. A finding is a question, not always a bug: a
strict file-format checker (camt.053, MT940) may rightly refuse a thousands
comma or a currency sign, and a report column's blank may rightly be 0.
First sweep, 2026-12-06: 128 copies checked, 85 differ on at least one case
(9 thousands comma, 44 currency sign, 6 minus sign, 38 blank read as a
number, 40 trailing junk read as a number).

Tests: `node --test platform/inputs/parse.test.mjs`.
