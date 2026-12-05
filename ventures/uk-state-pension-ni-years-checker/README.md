# UK State Pension NI years checker (2026/27)

Free, private browser tool: enter your birth date and the qualifying years on your GOV.UK State Pension forecast. It works out your State Pension age (66 to 68), the years you will reach, and whether buying voluntary Class 3 National Insurance years for recent gaps pays back: cost, extra weekly pension, payback period, the 10-year minimum cliff and the six-year deadline for each gap year.

**Live tool:** https://marisstella.app/uk-state-pension-ni-years-checker/

After using this, someone with gaps in their National Insurance record knows whether paying to fill them is worth it and by when, instead of reading several GOV.UK pages and phoning the Future Pension Centre blind.

Open `index.html`. Tests: `node --test 'ventures/uk-state-pension-ni-years-checker/**/*.test.mjs'`.

## Known gaps

From the [2026-12-05 quality audit](../../portfolio/quality/audits/2026-12-05-uk-state-pension-ni-years-checker.json)
(the contracted-out forecast, Class 2 and starting-amount defects it found are fixed):

- For births 6 April 1977 to 5 April 1978 the law sets a fixed date per birth band
  (6 May 2044 to 6 March 2046, Pensions Act 2007); the tool approximates it as 67 plus
  N months, which can be a month off.
- The default Class 3 cost is the 2025/26 rate for every gap year; the rate due depends
  on the year and when you pay.
- In the 10-year-minimum case the "years to reach the minimum" text and the per-year
  average can overstate what one bought year adds.

**No warranty.** Free and as-is; not tax or financial advice. Rates written from memory (verify on GOV.UK). See `VENTURE.yaml`.
