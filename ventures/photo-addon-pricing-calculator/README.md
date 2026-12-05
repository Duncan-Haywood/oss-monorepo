# Photo Package Add-On Pricing Calculator

Independent wedding and event photographers can use this free browser-local calculator to find real net profit for one package add-on — an extra hour of coverage, a second shooter, an album/print upgrade, an engagement session — after the photographer's own shoot/cull/edit time (valued at their target hourly rate) and gear depreciation/wear are netted out, then compare two or three add-on options by how much each pays per hour above your target rate, not just their headline price. **After using this, you can tell which of two add-ons priced differently is actually worth offering, which used to mean a guess about how much culling and editing time a "quick" add-on quietly generated.**

**Live tool:** https://marisstella.app/photo-addon-pricing-calculator/

Open `index.html` directly, or serve this directory with `python3 -m http.server`. The deterministic calculation works with no account, API key, upload, or paid dependency.

## Why a flat add-on price is the wrong number to judge it by

A $300 "extra hour" or a $450 "second shooter" can still pay less than the photographer's own target rate once the real costs come out — costs that never appear on an invoice the way a subcontractor payment does:

- **Culling and editing are not free, and they are usually the biggest cost.** An extra hour of shooting routinely generates one to two hours of culling and editing on top of it — time a round headline price rarely counts.
- **A second shooter's fee is easy to check against the price charged; the primary photographer's extra editing hours from that second shooter's take are not**, because nothing invoices for them the way a subcontractor payment does.
- **Gear depreciation and wear run on every add-on that uses a body, lens, or flash, whether or not the client ever sees a line item for it.**
- **An add-on priced by comparing to what other studios charge can still lose money on this studio's own cost structure** — the two numbers only agree by coincidence.

The comparison table then answers the question one add-on's profit can't: given two or three real add-on options, which one pays the most per hour above the photographer's target rate?

## Known gaps

From [quality round 151](../../portfolio/quality/audits/2026-12-05-photo-addon-pricing-calculator.json):

- No card-processing fee (about 3% of the invoice) and no sales tax on physical goods such as albums. Add them to the gear/other cost line yourself for now.
- "Culling and editing runs one to two times the shoot hours" is a rule of thumb with no cited survey. Enter your own hours.
- A cleared field counts as 0 rather than raising an error.
- The comparison table is filled by retyping figures from the calculator, and an add-on with no hours of your own time has no per-hour figure.

## Privacy and usage

Everything runs in your browser. Your add-on figures are saved locally on this device so you don't retype them; your add-on comparison rows are never uploaded and are cleared on refresh by design. We count anonymous local feature events only (`addon-priced`, `addons-compared`, `link-copied`, `reset`, `sponsor_link_clicked`), with a visible opt-out. Do Not Track and Global Privacy Control disable counting automatically. No add-on names, prices, or figures are recorded. The counter is not sent to the maintainers.

## Disclaimer

**No warranty.** This tool is provided free and as-is, without warranty of any kind, express or implied. It is not legal or business advice, and it does not replace a qualified professional. **You are responsible for reviewing and verifying its output before relying on it**, and for meeting any obligation it helps you prepare for. To the maximum extent permitted by law, the authors accept no liability for any loss or damage arising from its use.

This calculator produces arithmetic observations from numbers you supply. It does not do tax planning, business-entity formation, or contract review — verify all of that independently. It does not audit your books or replace your own liability or gear insurance, your signed client contract, or your accountant.

FSL-1.1-MIT licensed. See `LICENSE`.
