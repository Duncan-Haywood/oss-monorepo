// The arithmetic behind the /how-to-quote-plating guide. The page prints a worked example whose
// figures come from here, so the prose, the tables and the tests cannot disagree. Three parts:
//
// 1. The estimator's own figures, worked out before anything is typed into a quote: a barrel job's
//    parts are counted by weight and priced per hundred, so the page works out one hundred pins' area
//    and weight, how many hundreds a barrel load holds (the lesser of the barrel's weight limit and what
//    the rectifier can drive), the minutes under current to reach the coating thickness (Faraday's law),
//    the zinc the coating holds, each hundred's share of a load through the line and through the bake
//    oven, and the power, chemistry and chromate a hundred uses. Job Shop Quote does not compute these
//    (it has no surface-area reader, plating-rate or barrel model); the page says so.
// 2. The price, following Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts)
//    for plating the customer's parts: customer-supplied material (no material line), one machine rate
//    per operation, the bath check and the first-piece thickness check as setups, zinc, power,
//    chemistry and chromate as per-unit extras (marked up at the material rate), a rework-and-loss
//    allowance as fallout, and a line minimum that plays the part of a lot charge.
// 3. The load check: how many barrel loads the starts at each break need, and the line minutes run
//    against the minutes the per-hundred share charges.
//
// apps/jobshop-quote/test/unit/site-plating-example.test.ts prices EXAMPLE with the real engine, both
// variants, and checks every break to the cent. The inputs are made up for illustration (labelled so on
// the page), never presented as industry figures, a bath recipe or a specification's numbers. The only
// physics is Faraday's law, steel's and zinc's densities and amps × volts.

import { startsFor } from "./quote-example";

/** Faraday's constant, coulombs per mole of electrons. */
export const FARADAY = 96_485.33;
/** Zinc: molar mass g/mol, electrons per atom deposited, density g/cm³. */
export const ZINC = { molarMass: 65.38, electrons: 2, densityGcm3: 7.14 } as const;
/** Carbon steel, pounds per cubic inch. */
export const STEEL_LB_PER_IN3 = 0.284;
export const CM2_PER_FT2 = 929.0304;
export const CM3_PER_IN3 = 16.387064;
export const G_PER_LB = 453.59237;

export interface PlateMachine {
  name: string;
  hourlyRateCents: number;
}

export interface PlateOperation {
  label: string;
  /** Index into PlatingExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface PlateExtra {
  label: string;
  perPartCents: number;
}

export interface PlatingExample {
  partName: string;
  /** A plain steel pin: a cylinder plated on every face. */
  pin: { diameterIn: number; lengthIn: number };
  /** Parts in one quoted unit: the quote is per hundred. */
  partsPerUnit: number;
  /** Quantities in units (hundreds). */
  quantities: number[];
  /** Coating thickness to reach, inches. */
  thicknessIn: number;
  /** Amps per square foot the shop runs the barrel at. */
  currentDensityAsf: number;
  /** Share of the current that deposits zinc (the rest makes hydrogen), 0 to 1. */
  cathodeEfficiency: number;
  /** Barrel voltage while plating, for the power figure. */
  tankVolts: number;
  /** What the rectifier can deliver to one barrel, amps. */
  rectifierAmps: number;
  /** The most work the barrel takes, pounds. */
  barrelLoadLb: number;
  powerCentsPerKwh: number;
  /** Zinc anode metal, cents a pound. */
  zincCentsPerLb: number;
  /** Cleaner, pickle acid and bath additions per square foot plated, cents. */
  chemistryCentsPerFt2: number;
  /** Trivalent chromate topcoat per square foot, cents. */
  chromateCentsPerFt2: number;
  load: { machine: number; minutesPerUnit: number };
  line: {
    machine: number;
    /** Bath analysis and Hull cell check before the job, once. */
    bathCheckMinutes: number;
    /** Clean, pickle, rinses, chromate and dry around the plating step, per load. */
    otherStepsMinutes: number;
  };
  bake: {
    machine: number;
    /** Loading the oven and setting and recording the cycle, once per job. */
    setupMinutes: number;
    /** Hours at temperature the purchase order's specification names (made up here). */
    cycleHours: number;
    /** The most the oven's trays hold, pounds. */
    capacityLb: number;
  };
  /** Unload, dry, inspect, count by weight and pack; the first-piece thickness check as its setup. */
  finish: { machine: number; firstPieceCheckMinutes: number; minutesPerUnit: number };
  machines: PlateMachine[];
  /** Units reworked or lost in the barrel, basis points of the units started. */
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
}

export interface PlateBreak {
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

/** What a station actually runs at one break against what the per-unit share charges for. */
export interface PlateLoadCheck {
  quantity: number;
  starts: number;
  loads: number;
  /** Units in the last load. */
  lastLoadUnits: number;
  minutesRun: number;
  chargedMinutes: number;
  /** Minutes run but not charged (negative: charged for more than ran). */
  shortMinutes: number;
  shortCents: number;
}

export interface PlateVariantResult {
  label: string;
  baked: boolean;
  operations: PlateOperation[];
  breaks: PlateBreak[];
}

export interface PlateResult {
  areaIn2PerPart: number;
  areaFt2PerUnit: number;
  weightLbPerPart: number;
  weightLbPerUnit: number;
  ampsPerUnit: number;
  unitsByWeight: number;
  unitsByAmps: number;
  unitsPerLoad: number;
  /** "weight" when the barrel's weight limit sets the load, "amps" when the rectifier does. */
  loadLimit: "weight" | "amps";
  /** Coating built per minute at the current density and efficiency, inches. */
  inchesPerMinute: number;
  plateMinutesExact: number;
  /** Minutes under current, rounded up to the whole minute. */
  plateMinutes: number;
  loadCycleMinutes: number;
  lineMinutesExact: number;
  lineMinutes: number;
  unitsPerBake: number;
  bakeMinutesExact: number;
  bakeMinutes: number;
  zincGramsPerUnit: number;
  kwhPerUnit: number;
  zincCents: number;
  powerCents: number;
  chemistryCents: number;
  chromateCents: number;
  extras: PlateExtra[];
  extrasPerUnitCents: number;
  /** The line's share, worked per single part instead of per hundred, to show the rounding. */
  perPartLineMinutesExact: number;
  perPartLineMinutes: number;
  variants: PlateVariantResult[];
  loads: PlateLoadCheck[];
  bakeLoads: PlateLoadCheck[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
/** The app's rule for typed times shown here: minutes rounded UP to the hundredth. */
export const upToHundredth = (min: number) => Math.ceil(min * 100 - 1e-9) / 100;

/** Every face of a plain pin: the side plus both ends. */
export function pinAreaIn2(p: PlatingExample["pin"]): number {
  const r = p.diameterIn / 2;
  return Math.PI * p.diameterIn * p.lengthIn + 2 * Math.PI * r * r;
}

export function pinVolumeIn3(p: PlatingExample["pin"]): number {
  const r = p.diameterIn / 2;
  return Math.PI * r * r * p.lengthIn;
}

/**
 * Faraday's law: inches of zinc built per minute at a current density (amps per square foot) and a
 * cathode efficiency. thickness rate = J × efficiency × M ÷ (n × F × ρ).
 */
export function zincInchesPerMinute(asf: number, efficiency: number): number {
  const ampsPerCm2 = asf / CM2_PER_FT2;
  const cmPerSecond =
    (ampsPerCm2 * efficiency * ZINC.molarMass) / (ZINC.electrons * FARADAY * ZINC.densityGcm3);
  return (cmPerSecond * 60) / 2.54;
}

function loadCheck(
  quantity: number,
  starts: number,
  perLoad: number,
  cycleMinutes: number,
  chargedPerUnit: number,
  rateCents: number,
): PlateLoadCheck {
  const loads = Math.ceil(starts / perLoad);
  const lastLoadUnits = starts - (loads - 1) * perLoad;
  const minutesRun = loads * cycleMinutes;
  const chargedMinutes = Math.round(starts * chargedPerUnit * 100) / 100;
  const shortMinutes = Math.round((minutesRun - chargedMinutes) * 100) / 100;
  return {
    quantity,
    starts,
    loads,
    lastLoadUnits,
    minutesRun,
    chargedMinutes,
    shortMinutes,
    shortCents: roundCents((shortMinutes / 60) * rateCents),
  };
}

export function pricePlatingExample(e: PlatingExample): PlateResult {
  if (e.currentDensityAsf <= 0 || e.rectifierAmps <= 0)
    throw new Error("current density and rectifier amps are above 0");
  if (!(e.cathodeEfficiency > 0 && e.cathodeEfficiency <= 1))
    throw new Error("cathode efficiency is above 0 and at most 1");
  if (e.partsPerUnit < 1) throw new Error("a unit holds at least one part");
  const areaIn2PerPart = pinAreaIn2(e.pin);
  const areaFt2PerUnit = (areaIn2PerPart * e.partsPerUnit) / 144;
  const weightLbPerPart = pinVolumeIn3(e.pin) * STEEL_LB_PER_IN3;
  const weightLbPerUnit = weightLbPerPart * e.partsPerUnit;
  const ampsPerUnit = areaFt2PerUnit * e.currentDensityAsf;
  const unitsByWeight = Math.floor(e.barrelLoadLb / weightLbPerUnit + 1e-9);
  const unitsByAmps = Math.floor(e.rectifierAmps / ampsPerUnit + 1e-9);
  const unitsPerLoad = Math.min(unitsByWeight, unitsByAmps);
  if (unitsPerLoad < 1) throw new Error("a barrel load holds at least one unit");
  const loadLimit = unitsByWeight <= unitsByAmps ? "weight" : "amps";
  const inchesPerMinute = zincInchesPerMinute(e.currentDensityAsf, e.cathodeEfficiency);
  const plateMinutesExact = e.thicknessIn / inchesPerMinute;
  const plateMinutes = Math.ceil(plateMinutesExact - 1e-9);
  const loadCycleMinutes = plateMinutes + e.line.otherStepsMinutes;
  const lineMinutesExact = loadCycleMinutes / unitsPerLoad;
  const lineMinutes = upToHundredth(lineMinutesExact);
  const unitsPerBake = Math.floor(e.bake.capacityLb / weightLbPerUnit + 1e-9);
  if (unitsPerBake < 1) throw new Error("the oven holds at least one unit");
  const bakeCycleMinutes = e.bake.cycleHours * 60;
  const bakeMinutesExact = bakeCycleMinutes / unitsPerBake;
  const bakeMinutes = upToHundredth(bakeMinutesExact);
  const coatingCm3PerUnit = areaIn2PerPart * e.partsPerUnit * e.thicknessIn * CM3_PER_IN3;
  const zincGramsPerUnit = coatingCm3PerUnit * ZINC.densityGcm3;
  const kwhPerUnit = (ampsPerUnit * e.tankVolts * (plateMinutes / 60)) / 1000;
  const zincCents = roundCents((zincGramsPerUnit / G_PER_LB) * e.zincCentsPerLb);
  const powerCents = roundCents(kwhPerUnit * e.powerCentsPerKwh);
  const chemistryCents = roundCents(areaFt2PerUnit * e.chemistryCentsPerFt2);
  const chromateCents = roundCents(areaFt2PerUnit * e.chromateCentsPerFt2);
  const extras: PlateExtra[] = [
    { label: "Zinc", perPartCents: zincCents },
    { label: "Power", perPartCents: powerCents },
    { label: "Chemistry", perPartCents: chemistryCents },
    { label: "Chromate", perPartCents: chromateCents },
  ];
  const extrasPerUnitCents = extras.reduce((s, x) => s + x.perPartCents, 0);
  const perPartLineMinutesExact = loadCycleMinutes / (unitsPerLoad * e.partsPerUnit);
  const perPartLineMinutes = upToHundredth(perPartLineMinutesExact);

  const baseOps: PlateOperation[] = [
    {
      label: "Weigh, count and load the barrel",
      machine: e.load.machine,
      setupMinutes: 0,
      cycleMinutesPerPart: e.load.minutesPerUnit,
    },
    {
      label: "Clean, pickle, plate and chromate (bath check as setup)",
      machine: e.line.machine,
      setupMinutes: e.line.bathCheckMinutes,
      cycleMinutesPerPart: lineMinutes,
    },
  ];
  const finishOp: PlateOperation = {
    label: "Unload, inspect, count by weight and pack",
    machine: e.finish.machine,
    setupMinutes: e.finish.firstPieceCheckMinutes,
    cycleMinutesPerPart: e.finish.minutesPerUnit,
  };
  const bakeOp: PlateOperation = {
    label: "Relief bake (oven loading as setup)",
    machine: e.bake.machine,
    setupMinutes: e.bake.setupMinutes,
    cycleMinutesPerPart: bakeMinutes,
  };
  const variant = (label: string, baked: boolean): PlateVariantResult => {
    const operations = baked ? [...baseOps, bakeOp, finishOp] : [...baseOps, finishOp];
    const breaks = e.quantities.map((quantity): PlateBreak => {
      const starts = startsFor(quantity, e.falloutBps);
      // The customer's parts: no material line.
      const materialCents = 0;
      let setupCents = 0;
      let runCents = 0;
      for (const op of operations) {
        const rate = e.machines[op.machine]?.hourlyRateCents;
        if (rate === undefined) throw new Error(`no machine ${op.machine}`);
        setupCents += roundCents((op.setupMinutes / 60) * rate);
        runCents += roundCents((op.cycleMinutesPerPart / 60) * rate * starts);
      }
      const finishingCents = 0;
      // The engine charges an extra per unit shipped (the quantity), not per unit started.
      const extrasCents = extrasPerUnitCents * quantity;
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
    return { label, baked, operations, breaks };
  };
  const lineRate = e.machines[e.line.machine]?.hourlyRateCents ?? 0;
  const bakeRate = e.machines[e.bake.machine]?.hourlyRateCents ?? 0;
  const starts = e.quantities.map((q) => startsFor(q, e.falloutBps));
  return {
    areaIn2PerPart,
    areaFt2PerUnit,
    weightLbPerPart,
    weightLbPerUnit,
    ampsPerUnit,
    unitsByWeight,
    unitsByAmps,
    unitsPerLoad,
    loadLimit,
    inchesPerMinute,
    plateMinutesExact,
    plateMinutes,
    loadCycleMinutes,
    lineMinutesExact,
    lineMinutes,
    unitsPerBake,
    bakeMinutesExact,
    bakeMinutes,
    zincGramsPerUnit,
    kwhPerUnit,
    zincCents,
    powerCents,
    chemistryCents,
    chromateCents,
    extras,
    extrasPerUnitCents,
    perPartLineMinutesExact,
    perPartLineMinutes,
    variants: [variant("As plated", false), variant("Plated and baked", true)],
    loads: e.quantities.map((q, i) =>
      loadCheck(q, starts[i] ?? q, unitsPerLoad, loadCycleMinutes, lineMinutes, lineRate),
    ),
    bakeLoads: e.quantities.map((q, i) =>
      loadCheck(q, starts[i] ?? q, unitsPerBake, bakeCycleMinutes, bakeMinutes, bakeRate),
    ),
  };
}

/**
 * The made-up job on the page: customer-supplied plain steel pins, 1/4 in × 1-1/2 in, barrel zinc
 * plated with a clear trivalent chromate, quoted per hundred at 1,000, 10,000 and 100,000 pins, as
 * plated and with a hydrogen embrittlement relief bake after plating. Every rate, current, voltage,
 * efficiency, thickness, bake time, price and time here is invented to show the arithmetic; labor markup
 * is 0 because the shop rates are taken to hold the margin already.
 */
export const EXAMPLE: PlatingExample = {
  partName: "pin",
  pin: { diameterIn: 0.25, lengthIn: 1.5 },
  partsPerUnit: 100,
  quantities: [10, 100, 1_000],
  thicknessIn: 0.0003,
  currentDensityAsf: 8,
  cathodeEfficiency: 0.75,
  tankVolts: 9,
  rectifierAmps: 150,
  barrelLoadLb: 40,
  powerCentsPerKwh: 14,
  zincCentsPerLb: 180,
  chemistryCentsPerFt2: 25,
  chromateCentsPerFt2: 20,
  load: { machine: 0, minutesPerUnit: 0.5 },
  line: { machine: 1, bathCheckMinutes: 20, otherStepsMinutes: 30 },
  bake: { machine: 2, setupMinutes: 10, cycleHours: 4, capacityLb: 400 },
  finish: { machine: 0, firstPieceCheckMinutes: 15, minutesPerUnit: 1 },
  machines: [
    { name: "Bench", hourlyRateCents: 5_500 },
    { name: "Barrel line", hourlyRateCents: 8_500 },
    { name: "Bake oven", hourlyRateCents: 3_000 },
  ],
  falloutBps: 200,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 0,
  minimumLineCents: 25_000,
};
