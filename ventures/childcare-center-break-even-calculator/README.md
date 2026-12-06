# Childcare Center Break-Even Calculator

A free browser calculator for daycare and childcare center owners: classrooms, licensing ratios, tuition, wages and rent become monthly profit, break-even enrollment, the ratio cliffs where one more child forces another teacher, and the tuition increase that would close a gap. Entirely client-side; nothing is uploaded.

**Live tool:** https://marisstella.app/childcare-center-break-even-calculator/

After using this, you can now **see how many children you actually need and which enrollment steps lose money**, which used to mean a spreadsheet that averaged staffing as if teachers were hired by the child.

- Staffing is a step function: `ceil(enrolled / ratio)` teachers per group, times a coverage factor for long open hours and absences.
- Break-even is found by scanning uniform occupancy 0-100%; the occupancy ladder shows the sawtooth.

Scope: arithmetic on the user's own numbers; does not know state licensing rules. Not legal, tax or financial advice.

Run the tests: `node --test 'ventures/childcare-center-break-even-calculator/**/*.test.mjs'`

## Known gaps

From the 2026-12-05 quality audit ([`portfolio/quality/audits/2026-12-05-childcare-center-break-even-calculator.json`](../../portfolio/quality/audits/2026-12-05-childcare-center-break-even-calculator.json)):

- The page has exactly three classroom groups; a center with more age groups has to merge rooms.
- Tuition is billed 52 weeks a year and teachers work 5 days a week; neither is an input.
- A typed 0 for hours open or collection falls back to 10 h and 100%.

Fixed in the same round: break-even now reports both the first fill level with profit at or above zero and the level from which every higher fill is profitable, with a finding when a ratio cliff separates them.
