# Apiary Profit Planner

A free browser tool for beekeepers who sell. Enter your colonies, winter loss,
honey yield, prices and costs. It projects colonies, honey, nuc sales and
pollination income year by year, re-runs your plan at 10-60% winter loss,
compares honey-only against nucs and pollination, and finds the colony count
where the yard covers its fixed costs. Entirely client-side; nothing is uploaded.

**Live tool:** https://marisstella.app/apiary-profit-planner/

After using this, you can **see whether expanding, selling nucs or renting
colonies actually pays**, instead of guessing from honey alone.

## Try it

Open [`index.html`](index.html) and click **Project my apiary**.

## The model

All in [`calc.mjs`](calc.mjs), pure functions, no dependencies. Each year:
winter loss removes colonies; each survivor makes `splitRate` new colonies (some
fail); new colonies fill the yard up to its limit and the surplus is sold as
nucs. Only survivors make honey. Costs are per-colony husbandry, queens, jars,
fixed costs and equipment depreciation; new equipment is counted as cash when
bought, and only for growth past the most hives the yard has had (a dead
colony's boxes take the next split). Break-even models one colony in a yard
kept at its size: splits replace losses and the rest are sold as nucs. Profit per hour uses hours per colony plus selling and splitting time.

## Known gaps

From the [2026-12-05 quality audit](../../portfolio/quality/audits/2026-12-05-apiary-profit-planner.json)
(the equipment and break-even defects it found are fixed):

- The 30% loss default is labelled "winter loss" but the model has no summer loss,
  so it stands for annual loss; recent US surveys (Auburn / Apiary Inspectors of
  America) report annual losses of about 40% to 56%.
- The $4.50/lb bulk default is above the USDA NASS 2024 all-sales average (about $2.69/lb).
- Depreciation of the starting equipment never ends after its life; splits carry no
  husbandry cost in their first year; boxes sold with nucs are not costed; two hours
  per split is fixed in code.

## What this does not cover

Colony health, disease and mites, swarming, forage, registration and inspection,
food-safety and labelling, insurance, and tax. Planning arithmetic, not advice.

## License and privacy

FSL-1.1-MIT. No warranty; not legal, tax, accounting or financial advice. Nothing
leaves your browser; usage counts are local, opt-out-able and honour Do Not
Track.

## Run the tests

```
node --test
```
