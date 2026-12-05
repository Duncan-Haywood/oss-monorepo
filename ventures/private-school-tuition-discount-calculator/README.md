# Private School Tuition Discount Calculator

Free, browser-only calculator for independent-school business offices and board
finance committees. Enter the sticker price and the students in each
financial-aid group. It shows the **discount rate**, net tuition revenue and per
student, break-even enrolment, the highest award at which one more student still
adds money, and what a tuition increase really brings in when aid is held in
dollars or grows with the price, with a lost-families assumption.

**Live tool:** https://marisstella.app/private-school-tuition-discount-calculator/

Open `index.html` over any static server (ES module page). No build step, no
dependencies. `node --test *.test.mjs` runs the suite.

- `calc.mjs` - net tuition, discount rate, break-even, scenarios, exports.
- `usage.mjs` - local-only feature counters with an opt-out.
- `tuition-discount-rate-explained.html` - guide whose worked example the tests recompute.

**No warranty.** Free and as-is; arithmetic on the numbers you type, not financial,
accounting or enrolment advice. **Privacy.** Everything runs in your browser; nothing is uploaded.

FSL-1.1-MIT licence, see `LICENSE`.

## Known gaps

From the [2026-12-05 quality audit](../../portfolio/quality/audits/2026-12-05-private-school-tuition-discount-calculator.json) (round 147). Fixed in PR #21647: a cleared field was read as 0, two untested rules now have tests, and the page now states its assumptions. Still open:

- **Aid types are not separated.** There is one award per group. Need-based aid, merit aid and remission can be entered as separate groups, but the result does not report the need-based rate and the total discount apart.
- **One sticker price.** Divisional tuition (lower, middle and upper school, or day and boarding) cannot be entered.
- **Even attrition.** Families lost to an increase are taken evenly from every group. Aided families probably leave faster when awards are held flat, so the held-aid surplus is optimistic. The page now says so, but does not model it.
- **No aid-budget mode.** You cannot enter a target discount rate or an aid budget, and the increases are fixed at 0, 2, 4, 6 and 8%.
- **Uncited threshold.** The "above 40%" note has no source.
