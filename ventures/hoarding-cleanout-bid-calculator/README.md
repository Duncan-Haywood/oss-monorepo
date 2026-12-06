# Hoarding Cleanout Bid Calculator

A free browser tool for hoarding and heavy-clutter cleanout contractors: **enter the space, the work rate and your costs, and get a price, the crew days and containers the job needs, a per-cubic-yard rate for the change-order clause, and how far the real pile can exceed your walkthrough estimate before the price stops covering cost**. Nothing is uploaded.

**Live tool:** https://marisstella.app/hoarding-cleanout-bid-calculator/

After using this, you can now **bid a cleanout from the volume, the whole crew days and the containers it really takes, and write an overrun rate into the contract**, which used to take a per-square-foot special and a guess at how full the house was.

## Use

1. Open `index.html`, enter the floor area, ceiling height, how full the space is, what the client keeps, the sanitising area, the work rates, crew, containers, dump fees, risk allowance, margin and minimum, then click Price this job.
2. Pure logic is in `calc.mjs` (`plan()`, `jobCost()`, `debrisYards()`, `breakEvenMultiple()`, `changeOrderPerYd()`, `encodeShare()`); tests: `node --test`.

Modelled: debris volume from floor area, ceiling height and fill; person-hours to sort and carry out per cubic yard; sanitising minutes per 100 sq ft; whole crew days after drive and setup; whole containers at a load percent; dump fees by the ton; gear and equipment per day; a risk allowance; margin as a share of the price and a minimum charge; the volume overrun the quote can absorb; the change-order rate; a volume sensitivity table; a share link. Not modelled: sales tax, permits, licences and insurance, hazardous-waste rules and disposal, pest or mould treatment, recycling credits, valuables found, client financing, time with the client and family.
Not legal, tax or financial advice, and not a statement of what your regulators require. No warranty; see the page footer. FSL-1.1-MIT licensed (`LICENSE`).

## Known gaps (quality audit 2026-12-06)

From [`portfolio/quality/audits/2026-12-06-hoarding-cleanout-bid-calculator.json`](../../portfolio/quality/audits/2026-12-06-hoarding-cleanout-bid-calculator.json). A blank labour rate is refused since PR #21867; these stay open:

- Blank haul, dump-fee, mobilisation and minimum-charge fields still price as $0 rather than asking.
- What the client keeps gets no sorting labour, though a hoarding job sorts everything with the family.
- No dump-run model for operators who haul their own 15 to 20 cu yd trucks (trip and unload time, per-load or per-yard tipping fees).
- No labour-burden line, and no regulated-waste or bloodborne-pathogen (OSHA 29 CFR 1910.1030) cost line; biohazard sits in the risk percentage.
- The default work and weight rates are unsourced examples.
