# UK Statutory Maternity Pay calculator (2026/27)

Free, private browser tool: enter the expected due date, average weekly earnings and employment start to see the qualifying week, the 26-week and earnings tests, the 39-week SMP schedule, grouped into periods at one weekly rate, with April uprating, and the matching 2-week Statutory Paternity Pay.

**Live tool:** https://marisstella.app/uk-statutory-maternity-pay-calculator/

After using this, a small employer or bookkeeper knows whether an employee qualifies and the weekly SMP for each period, which used to mean reading several GOV.UK pages and a spreadsheet.

Open `index.html`. Tests: `node --test 'ventures/uk-statutory-maternity-pay-calculator/**/*.test.mjs'`.

**No warranty.** Free and as-is; not legal or payroll advice. Rates written from memory; verify on GOV.UK. See `VENTURE.yaml`.

## Known gaps

From [quality audit round 150](../../portfolio/quality/audits/2026-12-05-uk-statutory-maternity-pay-calculator.json): weeks from April 2027 still use the 2026/27 rate (the 2027/28 rate is proposed, not yet confirmed here); 90% of AWE is rounded to the nearest penny, not up; no employer recovery figure (92%, or 103% with Small Employers' Relief); SPP uses the mother's earnings and can start before the birth with no warning; tests miss the LEL boundary.
