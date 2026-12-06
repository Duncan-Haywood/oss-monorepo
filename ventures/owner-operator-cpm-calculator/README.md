# Owner Operator Cost Per Mile Calculator

A free browser calculator for independent owner-operators. It costs a week of
running — loaded miles, deadhead, fuel, the truck note, insurance, and
per-mile reserves — and shows the all-in cost per mile plus the **loaded rate
that actually covers the empty ones**.

**Live tool:** https://marisstella.app/owner-operator-cpm-calculator/

**Open [`index.html`](index.html) directly in a browser**, or serve this
directory statically. It is a self-contained, zero-dependency page: no build
step, no network calls, no accounts. It is live at the URL above, and you can host your own copy by serving this directory as static files.

```bash
# Serve it locally
npx http-server ventures/owner-operator-cpm-calculator -p 8080
# Run the tests
cd ventures/owner-operator-cpm-calculator && node --test
```

## The problem it solves

After using this, you can now see whether a posted loaded rate covers *this
week's* empty miles and settlement, which used to take a spreadsheet that
most operators never finish before they book the load.

Brokers quote dollars per loaded mile. The truck burns diesel on every mile,
and the note is due whether the trailer is full. A $2.00 offer on 1,800
loaded miles with 450 empty miles is $3,600 gross — $1.60 per *total* mile
before factoring. After a 3% factor it is $1.55. If all-in cost is $1.57,
the load that looked 40 cents fat is underwater.

The second thing that sinks a week is treating last month's average CPM as
this week's number. Truck payment and insurance do not shrink when you run
1,600 miles instead of 2,400. Fixed cost per mile goes up; a rate that
covered the long week does not cover the short one.

This is a different job from an LTL *freight-class* estimator (that tool is
for shippers classifying freight). This page is for the person who owns the
truck and has to decide whether to take the load.

## How it works

1. **Total miles.** Loaded + empty. Empty includes deadhead, bobtail, and
   unpaid repositioning.
2. **Fuel.** Total miles ÷ MPG × diesel price. Fuel is incurred on every mile.
3. **Per-mile reserves.** Maintenance, tires, tolls, DEF, and anything else
   that follows miles.
4. **Weekly fixed cost.** Truck/trailer payment, insurance, permits/IFTA/ELD,
   and other monthly overhead, converted with 52/12 weeks — not a flat 4,
   which understates the note by about 8%.
5. **All-in CPM.** Weekly cost ÷ total miles.
6. **Break-even loaded rate.** Weekly cost ÷ loaded miles. That is the number
   It is before factoring: compare it to an offer's effective rate (after
   factoring), or divide it by (1 − factoring %) before comparing it to a
   posted rate. At the starting figures, $2.00 before factoring is $2.06
   posted at 3%.
7. **Optional offer.** Posted loaded rate minus factoring, scored against the
   same cost base. The result also shows how many loaded miles that offer
   must pay to cover this week's cost; it uses the settled rate after
   factoring, not the posted rate.
8. **Optional tax reserve.** Nobody withholds for a self-employed operator,
   so the profit above is pre-tax. Enter the share of profit you set aside
   for self-employment and income tax and the page shows the reserve and what
   is left. **The percentage is yours** — it depends on filing status, state,
   deductions, and the per-diem election, so entering one for you would be a
   claim about what you owe. Leave it at 0 and every figure behaves as it did
   before this existed.
9. **Optional target take-home.** Solves for the loaded rate that leaves that
   much after costs, factoring, *and* the reserve. With a reserve set, the
   target is what you keep, so the rate is grossed up to reach it: at a 25%
   reserve, wanting $800 means clearing $1,067 pre-tax, which is $2.51/mi
   rather than the $2.35/mi that clears $800 before tax.
8. **Detention, layover, and lumper.** Same week twice: miles and the note
   only versus those settlement lines. Detention and layover can take the
   same factor as the miles. Unreimbursed lumper is extra weekly cost. On
   the starting week, $2.00 after 3% loses $32.96 miles-only; 6 hours at
   $50 minus a $75 lumper flips the week to +$183.04.

**Copy week summary** turns the result into plain text you can paste into a
note or a message to dispatch.

The arithmetic lives in [`calc.mjs`](calc.mjs) with no DOM or network
dependency. See [`calc.test.mjs`](calc.test.mjs).

[`deadhead-miles.html`](deadhead-miles.html) is the same conversion in
search-query words: how empty miles cut a loaded rate.
[`does-detention-pay-cover-the-wait.html`](does-detention-pay-cover-the-wait.html)
is the detention / lumper comparison.

## Privacy

Nothing is uploaded. Every figure stays in the browser. The only thing stored
is an anonymous local tally of which features were used and the current date,
in `localStorage` under `owner-operator-cpm-usage` — never miles, fuel prices,
the truck note, or offered rates. It is opt-out from the footer, and it is
skipped automatically when the browser sends Do Not Track or Global Privacy
Control. See [`usage.mjs`](usage.mjs) and
[`portfolio/usage/`](../../portfolio/usage/README.md).

Events counted: `week_calculated`, `offer_compared`, `summary_copied`,
`accessorials_compared`, `tax_reserve_set`. The last one records only that a
reserve or take-home target was edited — never the percentage, which would
say something about the operator's tax position.

## Limitations

- Single currency.
- **The tax reserve is arithmetic on a percentage you supply, not a tax
  calculation.** It does not know your filing status, state, deductions,
  per-diem election, quarterly-estimate schedule, or any other income, and it
  does not tell you what to reserve. A loss reserves nothing rather than
  implying a refund — whether a loss offsets other income is exactly the
  judgement this page does not make. Ask a tax preparer for your number.
- One week at a time. Multi-stop trips are not modeled; detention, layover
  and lumper are their own lines. The "detention hours to cover" figure is
  measured against the miles-only hole and does not yet count an
  unreimbursed lumper (quality audit 2026-12-03).
- Starting figures are a typical solo dry-van week, not a benchmark.
- Factoring is a flat percent of gross. Some factors also charge a fuel-card
  or wire fee; put those in other fixed or other per-mile.

## Disclaimer

This free tool is not legal, tax, financial, or business advice, and it does
not tell anyone what rate to accept or what a lane should pay. Outputs are
arithmetic on the user's own inputs. Verify every figure against real fuel
receipts, insurance, and notes, and against a qualified professional, before
relying on it or booking a load. To the maximum extent permitted by law, the
authors accept no liability for loss or damage arising from its use.

FSL-1.1-MIT licensed — see [`LICENSE`](LICENSE).

## Host your own copy

You do not need the author's site. Fork the repository and run your own:

- **Docker:** `docker compose up -d`, then open <http://localhost:8080> (`Dockerfile` is nginx plus the site's files).
- **Fly.io:** `fly launch --copy-config --no-deploy --dockerfile Dockerfile`, then `fly deploy` (`fly.toml`).
- **Render:** deploy from your fork with `render.yaml` (static site, no paid plan needed).
- Nothing runs on the author's accounts, and nothing you type reaches a server. The Docker image has not been built in the session that added these files, so build it once and open the page before relying on it. Tests: `node --test deploy.test.mjs`.
