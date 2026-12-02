# The robot designs are closed (2026-12-02)

Owner, 2026-12-02, on the three robot designs listed under "Hardware" on
`https://marisstella.app/products/`: "i think we close these either sell
designs and product set up or try to get products going ourselves. i don't
mean stop them i mean close them".

**Closed, not stopped.** The designs stay in the repository and work on them
continues; what changed is the licence and the offer.

| Design | Venture | Was | Now |
|---|---|---|---|
| Tennis Robots (ball machine with catch net, ball-collecting rover) | `ventures/open-tennis-robots` | FSL-1.1-MIT, "build and change it" | all rights reserved |
| Floor Robots (vacuum, mop, combo on one chassis) | `ventures/open-floor-robots` | FSL-1.1-MIT, "build it, sell it under your own brand" | all rights reserved |
| Robot Mower (wire-free RTK mower) | `ventures/open-robot-mower` | FSL-1.1-MIT, "build it, sell it under your own brand" | all rights reserved |

The house plans (`ventures/open-house-plans`) and the research programmes are
not part of this decision and stay open.

## What changed

- Each venture's `LICENSE` is the portfolio's all-rights-reserved notice
  (`licences/ALL-RIGHTS-RESERVED`): source visible, no licence granted;
  building, copying or selling needs a written agreement. The three ventures
  moved from the `mit-commons` track to `proprietary` in `transition.py`
  (`OVERRIDES`), so `relicense_arr.py` covers them like the paid apps.
- Pages, READMEs, `llms.txt`, package metadata and tests say so. The
  display names lose "Open" (Robot Mower, Floor Robots, Tennis Robots); the
  URLs and directory names stay, so links and search rankings keep working.
- The browser planners and simulators stay free to try: they are the front
  door to the designs.
- `https://marisstella.app/hardware/` offers two routes per design: a
  manufacturer asks about licensing by email (`hello@marisstella.app`, private,
  unlike the public feedback form), or a business says it would use one.

## What cannot change

Versions already published under MIT or FSL-1.1-MIT keep that licence at
those commits, and each FSL release still turns MIT two years after it
shipped. Anyone may build from those versions under their terms. Closing
covers work from the change on, so the value to protect is in what comes next:
built and tested prototypes, test data, the production setup (supplier list,
fixtures, QA plan, compliance file), and firmware past the published version.
Those are what a licensee pays for and what an old commit does not contain.

## The two routes

**1. Sell the design and production setup to a manufacturer.** A one-off
design licence or a royalty per unit. What a buyer wants that an unbuilt
design lacks: a working prototype, test results, a costed BOM with real
supplier quotes, and a compliance path. Licensing an untested design is a hard
sale; each step below raises what it is worth.

**2. Make the product ourselves.** Contract fabrication and assembly, sold
direct (`goals.md`, "Open hardware: real hardware companies, long term").
Higher margin, but every purchase order, supplier account, inventory spend,
insurance and certification decision is the owner's (Hard limits).

Both routes start the same way: build and test one prototype. Until one
exists, the honest offer is "design available to license, unbuilt".

## Recommendation (agent's judgment, for the owner to overturn)

From `hardware-bets.md` (2026-11-24 scores, out of 30): tennis 18 (rank 8),
mower 16 (rank 11), floor 14 (rank 12). None is a top hardware bet, and the
software bets in `bets.md` come first for the $10k MRR goal.

- **Tennis Robots first.** The collector is the most finished design (v0.2,
  a complete fab package and assembly guide), has the lightest certification
  burden of the three, and has priced competitors to license to or undercut
  (sources in `hardware-bets.md`, row 8). Next step: a prototype build
  quote from a contract fab, for the owner to approve or not.
- **Robot Mower and Floor Robots: license-only, no spend.** Both are sized for
  homes, not for the commercial buyers on the hardware page; a commercial
  version is not designed, and their machine-safety burden is the heaviest.
  Keep the pages up for licensing enquiries and do no build work until an
  enquiry or a bet re-ranking says otherwise.

## Owner-only steps

- Approve or decline any prototype spend (Hard limits: the owner's money).
- Sign any licence agreement with a manufacturer.
- Supplier, insurance and certification accounts if route 2 goes ahead.
