# Band Tour Profit Planner

Free, browser-only tour and gig budget for touring bands, solo acts and DJs.
List each show (miles, expected paid attendance, ticket price, venue deal, merch,
nights stayed) and your costs (van cost per mile, rooms, per diems, crew, agent
cut); it works out the venue fee under flat, door and versus deals, merch net,
profit per show and for the tour, the smallest attendance that breaks even, the
venue fee to ask for to hit a profit target, a half/75%/125% attendance
sensitivity, a keep / on-the-way / drop verdict per date, and each member's
share. Exports CSV and plain text. Nothing is uploaded.

**Live tool:** https://marisstella.app/band-tour-profit-planner/

Open `index.html`. No build step, no dependencies. `node --test` runs the suite.

- `calc.mjs` - show and settings parsers, deal model, profit model, bisection
  for break-even attendance, ask calculator, a consistency check, exports.
- `usage.mjs` - local-only feature counters with an opt-out.
- `how-to-budget-a-band-tour.html` - step-by-step guide.

## Known gaps

From quality audit round 144 ([`2026-12-05-band-tour-profit-planner.json`](../../portfolio/quality/audits/2026-12-05-band-tour-profit-planner.json)):

- Per diem and rooms are charged per show, not per tour day: off days and drive-only days cost nothing.
- One commission field, on the venue fee only; a manager's cut of merch is not modelled.
- Ticket fees and sales tax taken off the gross before a door split are not modelled (enter them in the deal's expenses).
- The 60 cents/mile van default is uncited.
- The on-the-way verdict boundary and the drop-savings figure are untested.

**No warranty.** Free and as-is; planning arithmetic, not tax, legal or contract
advice. Check every figure against your contracts.

**Privacy.** Everything runs in your browser; shows and figures are never
uploaded. Anonymous feature counts stay in local storage and can be switched off.

FSL-1.1-MIT licence, see `LICENSE`.
