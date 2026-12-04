# Turo Host Payout Calculator

A free calculator that turns one Turo trip's price into a host's actual
payout under Turo's 2026 earnings-plan structure: a flat 70/80/90% host
share by plan in most US markets, and a **plan x booking-window matrix** in
Turo's nine variable-share markets (Austin, Dallas, Detroit, Las Vegas, Maui, Philadelphia, Phoenix, San Diego, Seattle). Compares the same trip across all
three earnings plans (Peace of Mind, Balanced, More Earnings) and all four
booking windows (0-2, 3-13, 14-27, 28+ days ahead), and projects a
monthly/annual estimate from a stated trip frequency. Entirely client-side;
nothing is uploaded.

**Live tool:** https://marisstella.app/turo-host-payout-calculator/

After using this, you can now **see the exact dollar payout Turo's plan and
booking-window choice cost or earned you on a specific trip**, which used to
mean reading Turo's own host-share tables and doing the percentage math by
hand for every quote.

## Why this exists

"How much does Turo actually take?" no longer has a one-number answer. Turo
restructured US host earnings around March 2026 into three named earnings
plans. In most US markets each plan pays a flat share (70/80/90%). In nine
variable-share markets (Austin, Dallas, Detroit, Las Vegas, Maui, Philadelphia, Phoenix, San Diego, Seattle) the host share also depends on how far ahead of
the trip the guest booked — a trip booked last-minute pays a meaningfully
lower share than the identical trip booked a month out, under every plan,
and the share locks in at booking time. Every existing "Turo fee calculator"
this portfolio's screening pass could find assumes the old single-percentage
model. This tool models the actual matrix, so a host can see the real dollar
trade-off between plans (host share vs. damage-responsibility cap) and the
real dollar value of booking timing, instead of reasoning from a single
remembered percentage.

## Try it

Open [`index.html`](index.html), enter a trip price, pick your plan and
booking window, and click **Calculate my payout**.

## What it calculates

All in [`calc.mjs`](calc.mjs), pure functions with no dependencies:

- **`computeTripPayout`** — one trip's split-eligible amount (trip price plus
  any extra-mileage, late-return, and additional-usage fees — all three are
  split at the host share, not just the headline trip price), the host share
  for the chosen plan/booking-window cell, the host's payout, Turo's cut, and
  a per-day figure.
- **`comparePlans`** — the same trip and booking window, priced under all
  three earnings plans, with each plan's damage-responsibility cap alongside
  the payout so the trade-off is visible, not just the percentage.
- **`compareBookingWindows`** — the same trip and plan, priced across all
  four booking windows, so the dollar value of booking timing is explicit.
- **`estimateMonthly`** — a deliberately simple linear projection (this
  trip's payout times a stated trip count), not a booked-calendar forecast.

The host-share matrix in the nine variable-share markets (elsewhere in the US
only the 3-13 day column applies, whatever the booking window; source:
help.turo.com, "Earnings and host share" and "Earnings plans - In brief | US
hosts", checked 2026-11-13; quality audit
`portfolio/quality/audits/2026-11-13-turo-host-payout-calculator.json`):

| Plan (damage-responsibility cap) | 0-2 days | 3-13 days | 14-27 days | 28+ days |
|---|---|---|---|---|
| Peace of Mind ($250) | 65% | 70% | 75% | 80% |
| Balanced ($1,500) | 75% | 80% | 85% | 90% |
| More Earnings ($2,750) | 85% | 90% | 95% | 100% |

The rates are fixed in `calc.mjs` (you choose plan, window and market, not
the percentages) and are not a guarantee — Turo has changed this exact structure more than once
within 2026 alone, so the output is a starting point to check against your
own Turo Host Hub, **never a guarantee of what you will actually be paid.**

## Disclaimers

Not affiliated with, endorsed by, or sponsored by Turo. This is not
financial or business advice, and it is not a guarantee of your actual
payout — verify current rates in your own Turo Host Hub before relying on
this, the same as any free, best-effort tool.

Optional [GitHub Sponsors](https://github.com/sponsors/Duncan-Haywood) never
changes what this tool does.

## Privacy

Everything runs in your browser. The numbers you enter are **never
uploaded** — there is no server component at all. Anonymous feature events
(`payout-calculated`, `example-loaded`) are counted in `localStorage` only,
never transmitted, never tied to your identity. Do Not Track and Global
Privacy Control are honoured, and a button on the page turns counting off
entirely.

## Development

```sh
node --test '*.test.mjs'
```

## Status

Quality audit `portfolio/quality/audits/2026-11-13-turo-host-payout-calculator.json`:
its main finding (the booking-window matrix applied to every US host, though
Turo uses it only in nine markets) is fixed by the market setting, and its
last open gap is closed: the delivery fee and Extras income can be entered
and are split at the host share, as Turo does for US trips booked on or after
2026-10-08. Known gap: trips booked before that date paid a flat 90% of
delivery and Extras, which the tool does not model (the page says to add it by
hand).

`stage: prototype` in [`VENTURE.yaml`](VENTURE.yaml). The payout, plan, and
booking-window logic and its test suite are done; no external user contact
has happened yet — see `kill_criteria` in `VENTURE.yaml`.

## Save and share

Trip details are saved in your own browser (`localStorage`) after each
calculation, and **Copy shareable link** carries them in the URL fragment
(`#...`, never sent to a server) so a co-host can open the same trip. A shared
link replaces the recipient's saved draft rather than patching it
(`share.mjs`, `share.test.mjs`). **Clear** removes the draft.
