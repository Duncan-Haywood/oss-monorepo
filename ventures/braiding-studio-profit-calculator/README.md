# Braiding Studio Profit Calculator

A free browser tool for independent braiding studio owners: **enter your knotless, cornrow and twist prices, chair minutes, supplies, no-show rate, rent, equipment, retail attach and commission, and get profit per style and per chair hour, the price each service needs for your target margin, break-even styles per week, what no-shows cost, and what the same chair nets you braiding it yourself, employing a braider on commission, or renting it by the week**. Nothing is uploaded.

**Live tool:** https://marisstella.app/braiding-studio-profit-calculator/

After using this, you can now **decide whether to braid, employ or rent out a chair, and what a braiding appointment has to cost to clear your target margin once rent and empty slots are counted**, which used to take a spreadsheet and a guess.

## Use

1. Open `index.html`, enter the week's bookings, the chair's costs and the commission and booth-rent options, then click Work out the chair.
2. Pure logic is in `calc.mjs` (`plan()`, `serviceLine()`, `chairModes()`, `breakEven()`, `fixedCosts()`, `encodeShare()`); tests: `node --test`.

Modelled: three services with weekly bookings, price, chair minutes and supplies, a no-show rate (empty slots earn nothing and load the owner's time onto the styles that show), the owner's hourly value, rent and equipment spread to a weekly fixed cost, edge-control and oil retail attach margin, a target-margin price per service (owner-braided and employed), profit per chair hour, break-even styles per week, no-show cost per week and year, an employed braider on commission plus payroll extras against a flat booth rent with the equal-rent and equal-commission points, a volume table, a share link. Not modelled: tips (ignored on purpose), the owner's pay beyond the hourly figure, sales tax, card fees, insurance, licenses, advertising, a braider who books fewer clients, minimum wage for an employed braider's hours, income tax.
Not legal, tax or financial advice. No warranty; see the page footer. FSL-1.1-MIT licensed (`LICENSE`).
