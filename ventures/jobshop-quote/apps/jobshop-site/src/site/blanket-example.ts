// The arithmetic behind the /how-to-quote-a-blanket-order guide. A buyer sends an RFQ for a year's
// parts taken in monthly releases. The page prices the CNC guide's made-up bracket (./quote-example)
// three ways and the figures come from here, so the prose, the table and the tests cannot disagree:
//
//   1. per release: every release is its own run, a quote line at the release quantity with the
//      packing and shipping of that release as an extra per lot;
//   2. run once and hold: one run of the whole year, with what holding the finished parts costs the
//      shop (money tied up in them while they wait, and the shelf they sit on) and the packing and
//      shipping of every release typed in as extras on that one line;
//   3. the mistake: the yearly quantity's plain price each (no holding, no release shipping), while the
//      shop actually runs release-sized lots.
//
// Which of 1 and 2 is cheaper depends on the part: running once saves releases − 1 setups and costs
// the holding. The page prints the monthly carrying rate where the two meet for this part.
//
// Job Shop Quote has no "blanket order" switch; the page says so and shows how those lines go on a
// quote. apps/jobshop-quote/test/unit/site-blanket-example.test.ts prices both lines with the real
// costing engine (apps/jobshop-quote/src/shared/costing.ts) and checks every figure to the cent. The
// inputs are made up for illustration (labelled so on the page), never presented as industry figures.

import { type LineBreak, type LineSpec, normalLine, priceLine } from "./rush-example";

export interface BlanketAssumptions {
  /** Parts the buyer forecasts for the year. */
  annualParts: number;
  /** Equal releases the year is taken in (monthly here). */
  releases: number;
  /** Packing, paperwork and the carrier for one release, per release. */
  shipPerReleaseCents: number;
  /** What money tied up in finished stock costs the shop a month, basis points of the stock's cost. */
  carryingBpsPerMonth: number;
  /** Shelf space, bins and counting for the held stock, per month it is held. */
  storagePerMonthCents: number;
  /** The release after which the buyer stops taking parts, for the exposure example. */
  cancelAfterRelease: number;
}

/**
 * The made-up blanket: 1,200 brackets a year, taken as 12 monthly releases of 100. Packing and the
 * carrier $45 a release, money in stock at 1% a month, storage $30 a month. Invented to show the
 * arithmetic.
 */
export const BLANKET: BlanketAssumptions = {
  annualParts: 1_200,
  releases: 12,
  shipPerReleaseCents: 4_500,
  carryingBpsPerMonth: 100,
  storagePerMonthCents: 3_000,
  cancelAfterRelease: 6,
};

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));

export function releaseQuantity(b: BlanketAssumptions = BLANKET): number {
  if (!Number.isInteger(b.releases) || b.releases < 1)
    throw new Error("releases are a whole number");
  const q = b.annualParts / b.releases;
  if (!Number.isInteger(q)) throw new Error("the year splits into equal whole releases");
  return q;
}

/**
 * Months the average held part waits on the shelf when the whole year is run before the first release
 * ships and one release goes out each month: the first release waits 0 months, the last
 * releases − 1, so the average is (releases − 1) / 2.
 */
export function averageMonthsHeld(b: BlanketAssumptions = BLANKET): number {
  return (b.releases - 1) / 2;
}

/** Way 1: one release, priced as its own run. The order is `releases` of these. */
export function releaseLine(b: BlanketAssumptions = BLANKET): LineSpec {
  return {
    ...normalLine(),
    quantities: [releaseQuantity(b)],
    extras: [
      { label: "Pack and ship the release", perPartCents: 0, lotCents: b.shipPerReleaseCents },
    ],
  };
}

export interface HoldingCost {
  /** The cost (before markup) of the year's run with no extras: what sits on the shelf. */
  stockCostCents: number;
  carryingCents: number;
  storageCents: number;
}

/**
 * What holding the year's parts costs: the run's cost (material, setups, run, finish, before markup)
 * × the monthly carrying rate × the average months held, and storage for each month stock is on the
 * shelf (releases − 1 months).
 */
export function holdingCost(b: BlanketAssumptions = BLANKET): HoldingCost {
  const [plain] = priceLine({ ...normalLine(), quantities: [b.annualParts], extras: [] });
  if (!plain) throw new Error("the year's run prices");
  return {
    stockCostCents: plain.costCents,
    carryingCents: roundCents(
      plain.costCents * (b.carryingBpsPerMonth / 10_000) * averageMonthsHeld(b),
    ),
    storageCents: b.storagePerMonthCents * (b.releases - 1),
  };
}

/** Way 2: the year run once, held, and shipped release by release. */
export function holdLine(b: BlanketAssumptions = BLANKET): LineSpec {
  const h = holdingCost(b);
  return {
    ...normalLine(),
    quantities: [b.annualParts],
    extras: [
      {
        label: `Pack and ship ${b.releases} releases`,
        perPartCents: 0,
        lotCents: b.shipPerReleaseCents * b.releases,
      },
      { label: "Money tied up in held stock", perPartCents: 0, lotCents: h.carryingCents },
      { label: "Storage while held", perPartCents: 0, lotCents: h.storageCents },
    ],
  };
}

export interface BlanketComparison {
  releaseQuantity: number;
  release: LineBreak;
  hold: LineBreak;
  holding: HoldingCost;
  /** Way 1: the year as `releases` runs, the release line's total times the releases. */
  perReleaseYearCents: number;
  /** Way 2: the hold line's total. */
  holdYearCents: number;
  /** Way 1 minus way 2: what running once saves the buyer, before risk. */
  holdSavesCents: number;
  /** Way 3: the year's plain price each (one run, no extras) charged for parts run a release at a time. */
  mistake: LineBreak;
  mistakeYearCents: number;
  /** The shop's own cost of way 1's runs (cost before markup, times the releases). */
  perReleaseCostCents: number;
  /** Way 3's price minus the cost of the runs actually made: below 0, the shop loses money. */
  mistakeMarginCents: number;
  /** Setups paid per year by way 1 against way 2. */
  setupsPerReleaseYearCents: number;
  setupsHoldYearCents: number;
  /** Parts still on the shelf if the buyer stops after `cancelAfterRelease`, and their cost. */
  strandedParts: number;
  strandedCostCents: number;
}

export function compareBlanket(b: BlanketAssumptions = BLANKET): BlanketComparison {
  const [release] = priceLine(releaseLine(b));
  const [hold] = priceLine(holdLine(b));
  if (!release || !hold) throw new Error("both lines price");
  const perReleaseYearCents = release.totalCents * b.releases;
  const holdYearCents = hold.totalCents;
  const [mistake] = priceLine({ ...normalLine(), quantities: [b.annualParts], extras: [] });
  if (!mistake) throw new Error("the plain year line prices");
  const mistakeYearCents = mistake.totalCents;
  const perReleaseCostCents = release.costCents * b.releases;
  if (b.cancelAfterRelease < 0 || b.cancelAfterRelease >= b.releases)
    throw new Error("the buyer stops before the last release");
  const strandedParts = b.annualParts - b.cancelAfterRelease * releaseQuantity(b);
  // The held parts' share of the run's cost (no extras, before markup), at its cost each.
  const holding = holdingCost(b);
  const strandedCostCents = roundCents((holding.stockCostCents / b.annualParts) * strandedParts);
  return {
    releaseQuantity: releaseQuantity(b),
    release,
    hold,
    holding,
    perReleaseYearCents,
    holdYearCents,
    holdSavesCents: perReleaseYearCents - holdYearCents,
    mistake,
    mistakeYearCents,
    perReleaseCostCents,
    mistakeMarginCents: mistakeYearCents - perReleaseCostCents,
    setupsPerReleaseYearCents: release.setupCents * b.releases,
    setupsHoldYearCents: hold.setupCents,
    strandedParts,
    strandedCostCents,
  };
}

/**
 * The highest whole monthly carrying rate, in basis points, at which running once and holding is still
 * no dearer for the year than running every release (null if even 0 is dearer). Searched up to 10% a
 * month, priced through the same lines, so it is what the app would quote at that rate.
 */
export function breakEvenCarryingBps(b: BlanketAssumptions = BLANKET): number | null {
  let best: number | null = null;
  for (let bps = 0; bps <= 1_000; bps++) {
    const c = compareBlanket({ ...b, carryingBpsPerMonth: bps });
    if (c.holdYearCents <= c.perReleaseYearCents) best = bps;
    else break;
  }
  return best;
}
