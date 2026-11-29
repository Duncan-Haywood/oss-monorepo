// The arithmetic behind the /how-to-quote-laser-cutting guide. The page prints a worked example
// whose figures come from here, so the prose, the table and the tests cannot disagree. Two parts:
//
// 1. The estimator's own times, worked out before anything is typed into a quote: the path length of
//    each profile plus a lead-in at its pierce, each profile at the cut speed the assist gas gives
//    (holes slower than the outside), a pierce time per pierce, a part-number etch at the marking
//    speed, and the consumables as a nozzle cost per pierce plus the assist gas per beam-on minute.
//    The same part is priced twice, cut with oxygen and with nitrogen: the speeds, the pierce time,
//    the gas cost and the edge work after the laser all change with the gas.
// 2. The price, following Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts):
//    the part's share of the sheet priced by the pound with a scrap allowance for the skeleton and a
//    supplier minimum, one machine rate per operation, the consumables as a per-part extra, breaking
//    the parts out of their tabs and cleaning the edges on a bench, an outside powder coat with a lot
//    minimum, markups and a line minimum.
//
// apps/jobshop-quote/test/unit/site-laser-example.test.ts prices EXAMPLE with each gas through the real
// engine and checks every figure to the cent. The inputs are made up for illustration (labelled so on
// the page), never presented as industry figures. The one physical constant is the density of steel.

import { startsFor } from "./quote-example";
import { upToHundredth } from "./waterjet-example";
import { STEEL_LB_PER_IN3 } from "./welding-example";

export { STEEL_LB_PER_IN3 };

export interface LaserMachine {
  name: string;
  hourlyRateCents: number;
  /** Null: setups bill at the hourly rate. */
  setupRateCents: number | null;
}

export interface LaserOperation {
  label: string;
  /** Index into LaserExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface LaserProfile {
  label: string;
  /** How many of this profile one part has; each is its own pierce. */
  count: number;
  /** Path length of one, inches. */
  lengthIn: number;
}

/** What changes with the assist gas. */
export interface LaserGas {
  name: string;
  /** Cut speed for each profile, in the order of LaserExample.profiles, inches per minute. */
  speedsInPerMin: number[];
  /** Seconds the head spends piercing before each profile. */
  pierceSeconds: number;
  /** Gas bought per minute the beam is cutting or piercing. */
  gasPerBeamMinuteCents: number;
  /** Bench minutes a part after the laser: break out the tabs, and whatever the cut edge needs. */
  benchMinutesPerPart: number;
  /** What the bench does with this gas's edge, for the operation label. */
  benchWork: string;
}

export interface LaserExample {
  partName: string;
  quantities: number[];
  profiles: LaserProfile[];
  /** Lead-in per pierce, inches of extra path at the profile's speed. */
  leadInIn: number;
  /** Nozzle and protective window cost divided by their life in pierces. */
  nozzlePerPierceCents: number;
  /** Part number etched at marking power: no pierce and, priced here, no gas. */
  etch: { label: string; lengthIn: number; speedInPerMin: number };
  gases: LaserGas[];
  laser: { machine: number; setupMinutes: number };
  bench: { machine: number };
  /** The part's share of the sheet: its outline plus the spacing to its neighbours in the nest. */
  blank: { lengthIn: number; widthIn: number; thicknessIn: number };
  materialName: string;
  densityLbPerIn3: number;
  pricePerLbCents: number;
  /** The skeleton and the sheet's edge, on top of the part's share. */
  scrapBps: number;
  materialMinimumCents: number;
  machines: LaserMachine[];
  finishingName: string;
  finishingPerPartCents: number;
  finishingLotChargeCents: number;
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
}

export interface LaserBreak {
  quantity: number;
  starts: number;
  materialCents: number;
  setupCents: number;
  runCents: number;
  finishingCents: number;
  extrasCents: number;
  costCents: number;
  markupCents: number;
  minimumAdjustmentCents: number;
  unitPriceCents: number;
  totalCents: number;
}

export interface LaserProfileTime {
  label: string;
  speedInPerMin: number;
  /** count × (length + lead-in), inches. */
  pathIn: number;
  minutesExact: number;
  /** Rounded up to the hundredth, as typed into the quote. */
  minutes: number;
}

export interface LaserResult {
  gas: LaserGas;
  pierces: number;
  /** Every profile's path plus its lead-ins, inches. */
  pathIn: number;
  profileTimes: LaserProfileTime[];
  pierceMinutesExact: number;
  pierceMinutes: number;
  /** Beam-on minutes a part with gas flowing: every profile and every pierce. */
  beamMinutes: number;
  etchMinutes: number;
  /** Laser minutes a part: the beam plus the etch. */
  laserMinutes: number;
  nozzleCents: number;
  gasCentsExact: number;
  /** Per part: nozzle per pierce plus gas per beam minute, rounded to the cent. */
  consumablesCents: number;
  blankWeightLb: number;
  operations: LaserOperation[];
  breaks: LaserBreak[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;

export function priceLaserExample(e: LaserExample, gasIndex: number): LaserResult {
  const gas = e.gases[gasIndex];
  if (!gas) throw new Error(`no gas ${gasIndex}`);
  if (e.profiles.length === 0) throw new Error("the laser cuts at least one profile");
  if (gas.speedsInPerMin.length !== e.profiles.length)
    throw new Error("the gas gives one cut speed per profile");
  if (
    gas.speedsInPerMin.some((s) => s <= 0) ||
    e.profiles.some((p) => p.count < 1 || p.lengthIn <= 0)
  )
    throw new Error("every profile has a length, a count and a cut speed above 0");
  const pierces = e.profiles.reduce((s, p) => s + p.count, 0);
  const profileTimes = e.profiles.map((p, i) => {
    const speedInPerMin = gas.speedsInPerMin[i] as number;
    const pathIn = p.count * (p.lengthIn + e.leadInIn);
    const minutesExact = pathIn / speedInPerMin;
    return {
      label: p.label,
      speedInPerMin,
      pathIn,
      minutesExact,
      minutes: upToHundredth(minutesExact),
    };
  });
  const pathIn = profileTimes.reduce((s, t) => s + t.pathIn, 0);
  const pierceMinutesExact = (pierces * gas.pierceSeconds) / 60;
  const pierceMinutes = upToHundredth(pierceMinutesExact);
  const beamMinutes = profileTimes.reduce((s, t) => s + t.minutes, pierceMinutes);
  const etchMinutes = upToHundredth(e.etch.lengthIn / e.etch.speedInPerMin);
  const nozzleCents = pierces * e.nozzlePerPierceCents;
  const gasCentsExact = beamMinutes * gas.gasPerBeamMinuteCents;
  const consumablesCents = roundCents(nozzleCents + gasCentsExact);
  const b = e.blank;
  const blankWeightLb = b.lengthIn * b.widthIn * b.thicknessIn * e.densityLbPerIn3;

  const m = e.laser.machine;
  const operations: LaserOperation[] = [
    {
      label: `Laser (${gas.name}): load the sheet, ${pierces} ${pierces === 1 ? "pierce" : "pierces"}`,
      machine: m,
      setupMinutes: e.laser.setupMinutes,
      cycleMinutesPerPart: pierceMinutes,
    },
    ...profileTimes.map((t) => ({
      label: `Laser (${gas.name}): cut ${t.label}`,
      machine: m,
      setupMinutes: 0,
      cycleMinutesPerPart: t.minutes,
    })),
    {
      label: `Laser: etch ${e.etch.label}`,
      machine: m,
      setupMinutes: 0,
      cycleMinutesPerPart: etchMinutes,
    },
    {
      label: `Bench: ${gas.benchWork}`,
      machine: e.bench.machine,
      setupMinutes: 0,
      cycleMinutesPerPart: gas.benchMinutesPerPart,
    },
  ];

  const breaks = e.quantities.map((quantity) => {
    const starts = startsFor(quantity, e.falloutBps);
    const materialCents = Math.max(
      roundCents(blankWeightLb * starts * e.pricePerLbCents * (1 + pct(e.scrapBps))),
      e.materialMinimumCents,
    );
    let setupCents = 0;
    let runCents = 0;
    for (const op of operations) {
      const machine = e.machines[op.machine];
      if (!machine) throw new Error(`no machine ${op.machine}`);
      setupCents += roundCents(
        (op.setupMinutes / 60) * (machine.setupRateCents ?? machine.hourlyRateCents),
      );
      runCents += roundCents((op.cycleMinutesPerPart / 60) * machine.hourlyRateCents * starts);
    }
    const finishingCents = Math.max(e.finishingPerPartCents * starts, e.finishingLotChargeCents);
    // The engine charges an extra per part shipped (the quantity), not per part started.
    const extrasCents = consumablesCents * quantity;
    const costCents = materialCents + setupCents + runCents + finishingCents + extrasCents;
    const markupCents =
      roundCents(materialCents * pct(e.materialMarkupBps)) +
      roundCents((setupCents + runCents) * pct(e.laborMarkupBps)) +
      roundCents(finishingCents * pct(e.outsideServiceMarkupBps)) +
      roundCents(extrasCents * pct(e.materialMarkupBps));
    const priced = costCents + markupCents;
    const minimumAdjustmentCents = Math.max(0, e.minimumLineCents - priced);
    const unitPriceCents = Math.ceil((priced + minimumAdjustmentCents) / quantity);
    return {
      quantity,
      starts,
      materialCents,
      setupCents,
      runCents,
      finishingCents,
      extrasCents,
      costCents,
      markupCents,
      minimumAdjustmentCents,
      unitPriceCents,
      totalCents: unitPriceCents * quantity,
    };
  });
  return {
    gas,
    pierces,
    pathIn,
    profileTimes,
    pierceMinutesExact,
    pierceMinutes,
    beamMinutes,
    etchMinutes,
    laserMinutes: beamMinutes + etchMinutes,
    nozzleCents,
    gasCentsExact,
    consumablesCents,
    blankWeightLb,
    operations,
    breaks,
  };
}

/**
 * The cut alone, per part, in cents: laser minutes at the laser's rate, the consumables and the bench
 * minutes at the bench's rate, each rounded to the cent. With benchMinutes given, the bench time is
 * replaced (the page uses it for a part that is not painted, where the oxide edge can stay).
 */
export function cutCostPerPartCents(
  e: LaserExample,
  r: LaserResult,
  benchMinutes?: number,
): number {
  const laser = e.machines[e.laser.machine];
  const bench = e.machines[e.bench.machine];
  if (!laser || !bench) throw new Error("the example has a laser and a bench");
  const minutes = benchMinutes ?? r.gas.benchMinutesPerPart;
  return (
    roundCents((r.laserMinutes / 60) * laser.hourlyRateCents) +
    r.consumablesCents +
    roundCents((minutes / 60) * bench.hourlyRateCents)
  );
}

/**
 * The made-up job on the page: a 10 gauge (0.135 in) mild steel mounting plate, 8 × 5 in with 1/2 in
 * corner radii, six 13/32 in holes and one 1/2 in wide slot 2 in long, with its part number etched,
 * cut on a fiber laser, broken out of its tabs, and powder coated by a vendor; quoted at 1, 50 and 500,
 * cut once with oxygen and once with nitrogen. Every rate, speed and price here is invented to show the
 * arithmetic; labor markup is 0 because the shop rates are taken to hold the margin already.
 */
export const EXAMPLE: LaserExample = {
  partName: "mounting plate",
  quantities: [1, 50, 500],
  profiles: [
    // 2 × (7 + 4) in of straight sides plus four quarter circles of 1/2 in radius: 22 + π ≈ 25.14 in.
    { label: "the outside profile", count: 1, lengthIn: 25.14 },
    // π × 13/32 in ≈ 1.28 in each.
    { label: "six 13/32 in holes", count: 6, lengthIn: 1.28 },
    // Two straight sides of 1.5 in plus two half circles of 1/4 in radius: 3 + π/2 ≈ 4.57 in.
    { label: "the 1/2 × 2 in slot", count: 1, lengthIn: 4.57 },
  ],
  leadInIn: 0.1,
  nozzlePerPierceCents: 1,
  etch: { label: "the part number", lengthIn: 2.5, speedInPerMin: 200 },
  gases: [
    {
      name: "oxygen",
      speedsInPerMin: [100, 35, 60],
      pierceSeconds: 1,
      gasPerBeamMinuteCents: 8,
      benchMinutesPerPart: 2.5,
      benchWork: "break out the tabs, strip the oxide off the cut edges for the powder coat",
    },
    {
      name: "nitrogen",
      speedsInPerMin: [180, 70, 110],
      pierceSeconds: 0.4,
      gasPerBeamMinuteCents: 90,
      benchMinutesPerPart: 0.75,
      benchWork: "break out the tabs",
    },
  ],
  laser: { machine: 0, setupMinutes: 15 },
  bench: { machine: 1 },
  blank: { lengthIn: 8.375, widthIn: 5.375, thicknessIn: 0.135 },
  materialName: "10 ga mild steel sheet",
  densityLbPerIn3: STEEL_LB_PER_IN3,
  pricePerLbCents: 65,
  scrapBps: 1_500,
  materialMinimumCents: 3_000,
  machines: [
    { name: "Fiber laser", hourlyRateCents: 16_500, setupRateCents: null },
    { name: "Bench", hourlyRateCents: 6_000, setupRateCents: null },
  ],
  finishingName: "Powder coat (outside vendor)",
  finishingPerPartCents: 325,
  finishingLotChargeCents: 12_500,
  falloutBps: 0,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 1_500,
  minimumLineCents: 10_000,
};

/** What a DXF of the part gives: the profiles' path length (no lead-ins) and one pierce per contour. */
export function dxfMeasures(e: LaserExample): { cutLengthIn: number; pierceCount: number } {
  return {
    cutLengthIn: e.profiles.reduce((s, p) => s + p.count * p.lengthIn, 0),
    pierceCount: e.profiles.reduce((s, p) => s + p.count, 0),
  };
}

/**
 * The minutes Job Shop Quote's "Cut from DXF" suggestion gives for the part: the DXF's cut length at
 * one speed (the shop's speed for the material) plus each pierce, rounded up to the hundredth
 * (suggestCuttingOperation in apps/jobshop-quote/src/shared/costing.ts; the test checks the two agree).
 */
export function dxfSuggestionMinutes(
  e: LaserExample,
  speedInPerMin: number,
  pierceSeconds: number,
): number {
  const d = dxfMeasures(e);
  return upToHundredth(d.cutLengthIn / speedInPerMin + (d.pierceCount * pierceSeconds) / 60);
}
