# Swim Lesson Profit and Pool Rental Calculator

A free browser tool for independent swim instructors and small swim schools that rent pool time: **enter private, semi-private and group lesson prices, class sizes, pool rental per hour, instructor pay and cancellations, and get profit per lesson and per pool hour, the price each format needs for your target margin, the swimmers per class you need to break even, and what empty rented hours cost**. Nothing is uploaded.

**Live tool:** https://marisstella.app/swim-lesson-pool-rental-profit-calculator/

After using this, you can now **choose which lesson format earns a rented pool hour best and what a swim lesson has to cost to clear your target margin once the pool minutes it uses are counted**, and see what the empty rented hours and fixed costs take off the week, which used to take a spreadsheet and a guess. The target-margin price is per lesson: it covers the lesson's own pool minutes, instructor, supplies and card fee, not the empty hours or the monthly fixed cost, so with empty hours the week as a whole clears less than that margin (19.6% instead of 35% on the example).

## Use

1. Open `index.html`, enter a typical week's classes, the pool rental and instructor pay, then click Work out the pool.
2. Pure logic is in `calc.mjs` (`plan()`, `formatLine()`, `poolHours()`, `volumeTable()`, `encodeShare()`); tests: `node --test`.

Modelled: three lesson formats with classes per week, swimmers per class, price and minutes, cancellations (revenue and supplies fall, instructor and pool minutes do not), pool rental for class minutes plus the cost of rented-but-empty hours, instructor pay, supplies, card fee, weekly fixed cost, a target-margin price per format, break-even swimmers per class, profit per pool hour, a volume table, a share link. Not modelled: tips (ignored on purpose), lifeguard or deck staff beyond the instructor, insurance and certification beyond the fixed figure, sales tax, advertising, make-up lessons, closures, income tax.
Not legal, tax or financial advice. No warranty; see the page footer. FSL-1.1-MIT licensed (`LICENSE`).
