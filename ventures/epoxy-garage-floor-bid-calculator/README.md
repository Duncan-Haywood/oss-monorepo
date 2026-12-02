# Epoxy Garage Floor Bid Calculator

A free browser calculator for garage-floor coating contractors. It prices an
epoxy, flake, metallic, or 1-day polyaspartic job the way the trade actually
bids one — grind hours, flake load, waste, cracks, and the drive — and shows
the margin before the price goes out.

**Live tool:** https://marisstella.app/epoxy-garage-floor-bid-calculator/

**After using this, you can now send a two-car flake number that includes the
grind and the bags, which used to take a copied $4/sq ft special and a guess.**

**Open [`index.html`](index.html) directly in a browser**, or serve this
directory statically. It is a self-contained, zero-dependency page: no build
step, no network calls, no accounts. It is live at the URL above, and you can host your own copy by serving this directory as static files.

```bash
# Serve it locally
npx http-server ventures/epoxy-garage-floor-bid-calculator -p 8080
# Run the tests
cd ventures/epoxy-garage-floor-bid-calculator && node --test
```

## The problem it solves

Homeowners search “how much to charge for an epoxy garage floor” and shops
answer with a flyer number. Two mistakes lose money:

1. A **$4/sq ft special** that only degreases. Full diamond grind on a 400 sq
   ft two-car is often as many hours as the coats. Skipping mechanical prep is
   how the job comes back as hot-tire pickup and peel.
2. **Guessing flake as a couple of bags.** Full-broadcast flake is typically
   0.15–0.25 lb per square foot. Waste on the billable area, not the tape
   measure, is what the kit invoice matches.

Polyaspartic is a third trap: shops add a flat premium to an epoxy number.
The kit is more expensive; coat hours drop; the grind does not. See
[`how-much-to-charge-for-an-epoxy-garage-floor.html`](how-much-to-charge-for-an-epoxy-garage-floor.html)
and
[`how-much-to-charge-for-polyaspartic-garage-floor.html`](how-much-to-charge-for-polyaspartic-garage-floor.html).

This is a different job from a concrete pour (cubic yards) and from interior
flooring (LVP / hardwood / tile). The unit of work is a profiled slab plus a
coating system.

## How it works

1. **Slab.** Width × length, or a 1-/2-/3-car preset. Waste applies to the
   coating kit and flake, not to the moisture barrier (that goes on the
   concrete once) and not to labour (waste is material left in the tray).
2. **Prep hours.** Square feet ÷ grind or etch rate. Degrease-only is flagged
   on flake, metallic, and polyaspartic jobs.
3. **Coat hours.** Slab square feet ÷ coat rate × coats, plus one more coat
   when a moisture barrier goes down. The kit $/sq ft is for the system's
   own coat count; overriding the count scales the kit with it.
4. **Patch.** Cracks and pits as extra hours and extra fill.
5. **Travel.** Round-trip miles ÷ mph × loaded wage, plus $/mile.
6. **Loaded labor.** Wage × (1 + payroll burden %).
7. **Price.** Direct cost (labor, vehicle, kit, flake, patch, other), then
   overhead as a markup on that direct cost, then price = cost ÷ (1 − margin),
   because margin is a share of the number you send.

It reports price per square foot, effective hourly rate, flake pounds, the
hour split, and the **walk-away price**. Enter a flyer number to see whether
it is under water. **Copy bid summary** pastes a plain-text draft.

The arithmetic lives in [`calc.mjs`](calc.mjs) with no DOM or network
dependency. See [`calc.test.mjs`](calc.test.mjs).

See also: [this calculator vs. a flat rate per square foot](vs-a-flat-rate-per-square-foot.html)
and [this calculator vs. CoatingOS](vs-coatingos.html).

### Worked example

The figures on [the flat-rate page](vs-a-flat-rate-per-square-foot.html) come
from this job, and `vs-a-flat-rate-per-square-foot.test.mjs` recomputes them:
a 2-car (20×20, 400 sq ft) slab, solid-color 2-coat epoxy at the default kit
and rates, no cracks or pits, no moisture barrier, $45/h wage, 22% burden,
$40 other job cost, 30 round-trip miles at 35 mph and $0.85/mile, 15%
overhead and a 35% target margin.

| prep | prep h | coat h | walk-away | bid at 35% | margin left by a $4/sq ft ($1,600) flyer |
|---|---|---|---|---|---|
| degrease only | 1.60 | 2.67 | $1,119 | $1,722 | 30% |
| full diamond grind | 5.00 | 2.67 | $1,334 | $2,052 | 17% |

## Privacy

Nothing is uploaded. Every figure stays in the browser. The only thing stored
is an anonymous local tally of which features were used and the current date,
in `localStorage` under `epoxy-garage-floor-bid-usage` — never the slab,
wages, costs, or prices. It is opt-out from the footer, and it is skipped
automatically when the browser sends Do Not Track or Global Privacy Control.
See [`usage.mjs`](usage.mjs) and [`portfolio/usage/`](../../portfolio/usage/README.md).

Events counted: `bid_calculated`, `garage_size_changed`, `system_changed`,
`prep_changed`, `moisture_toggled`, `proposed_price_compared`,
`summary_copied`.

## Limitations

- Single currency and no tax or permit handling.
- One slab per bid. Multi-bay commercial floors and decorative borders are
  out of scope for v0.
- Starting kit prices and grind rates are ballpark figures, not coverage
  guarantees or a surface-profile specification.
- No moisture-test interpretation and no product-warranty language.
- Known gaps from [quality audit round 50](../../portfolio/quality/audits/2026-11-12-epoxy-garage-floor-bid-calculator.json):
  - Kit cost is a flat $/sq ft, with no solids, mils or gallons behind it,
    so the tool cannot produce a material order. The polyaspartic default
    ($4.25/sq ft) is about three times a build-up from a typical data sheet.
  - Travel is one round trip for one person whatever the system, so a
    two-day epoxy job costs the same to reach as a one-day polyaspartic
    one. The time the polyaspartic guide sells never shows in the price.
  - Fixed 2026-12-02 (a later round re-audits): coat hours ran on the
    waste-inflated area, the moisture barrier carried no labour, and a coat
    count override changed hours but not the kit. The example bid moved from
    $1,743/$2,073 to $1,722/$2,052.

## Disclaimer

**No warranty.** This tool is provided free and as-is, without warranty of
any kind, express or implied. It is not legal, tax, financial, engineering,
or business advice, and it does not replace a qualified professional.
**You are responsible for reviewing and verifying its output before relying
on it**, and for meeting any obligation it helps you prepare for. To the
maximum extent permitted by law, the authors accept no liability for any
loss or damage arising from its use.

FSL-1.1-MIT licensed — see [`LICENSE`](LICENSE).
