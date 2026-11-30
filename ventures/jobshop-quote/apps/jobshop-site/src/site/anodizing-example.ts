// The arithmetic behind the /how-to-quote-anodizing guide. The page prints a worked example whose
// figures come from here, so the prose, the tables and the tests cannot disagree. Three parts:
//
// 1. The estimator's own figures, worked out before anything is typed into a quote: the anodized area
//    from the part's size, the current one part draws at the shop's current density, how many parts a
//    load holds (the lesser of the rack spots and what the rectifier can drive), each part's share of a
//    load through the line and through the dye and seal tanks, and the power and chemistry a part uses.
//    Job Shop Quote does not compute these (it has no surface-area reader or tank model); the page says
//    so.
// 2. The price, following Job Shop Quote's costing engine (apps/jobshop-quote/src/shared/costing.ts)
//    for anodizing the customer's parts: customer-supplied material (no material line), one machine
//    rate per operation, the bath check and the dye colour check and first-piece coating check as
//    setups, plugs, power, chemistry and dye as per-part extras (marked up at the material rate), a
//    strip-and-redo allowance as fallout, and a line minimum that plays the part of a lot charge.
// 3. The load check: how many loads the starts at each break need, and the line minutes run against
//    the minutes the per-part share charges, so the page can show where a part-load loses money.
//
// apps/jobshop-quote/test/unit/site-anodizing-example.test.ts prices EXAMPLE with the real engine,
// both finishes, and checks every break to the cent. The inputs are made up for illustration (labelled
// so on the page), never presented as industry figures, a bath recipe or a specification's numbers.
// The only physics is electrical: amps = area × current density, watts = amps × volts.

import { startsFor } from "./quote-example";

export interface AnodizeMachine {
  name: string;
  hourlyRateCents: number;
}

export interface AnodizeFinish {
  /** Short name used in the table heading. */
  label: string;
  /** The finish as the quote names it. */
  name: string;
  /** Minutes a load spends in the dye tank (0 for clear), added to the seal tank's minutes. */
  dyeLoadMinutes: number;
  /** Colour check on a test coupon before the first load, once per job (0 for clear). */
  dyeSetupMinutes: number;
  /** Dye used per square foot anodized, cents (0 for clear). */
  dyeCentsPerFt2: number;
}

export interface AnodizeOperation {
  label: string;
  /** Index into AnodizingExample.machines. */
  machine: number;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface AnodizeExtra {
  label: string;
  perPartCents: number;
}

export interface AnodizingExample {
  partName: string;
  alloy: string;
  /** A machined block anodized on every outside face. */
  block: { lengthIn: number; widthIn: number; heightIn: number };
  quantities: number[];
  /** Amps per square foot of part the shop runs this coating at. */
  currentDensityAsf: number;
  /** Tank voltage over the anodize step, for the power figure. */
  tankVolts: number;
  /** What the rectifier can deliver, amps, after headroom for the racks. */
  rectifierAmps: number;
  /** Spots on the racks that go into one load. */
  rackSpotsPerLoad: number;
  powerCentsPerKwh: number;
  /** Acid, cleaner, etch and seal chemistry used per square foot anodized, cents. */
  chemistryCentsPerFt2: number;
  finishes: AnodizeFinish[];
  mask: { machine: number; plugs: number; minutesPerPlug: number; plugCents: number };
  rack: { machine: number; minutesPerPart: number };
  line: {
    machine: number;
    /** Bath temperature and titration check before the job, once. */
    bathCheckMinutes: number;
    /** One load through clean, etch, desmut, anodize and the rinses. */
    loadCycleMinutes: number;
    /** Of that, minutes under current in the anodize tank. */
    anodizeMinutes: number;
  };
  seal: { machine: number; loadCycleMinutes: number };
  /** Unrack, pull the plugs, inspect and pack; the first-piece coating thickness check as its setup. */
  finish: { machine: number; firstPieceCheckMinutes: number; minutesPerPart: number };
  machines: AnodizeMachine[];
  /** Parts stripped and anodized again, basis points of the parts started. */
  falloutBps: number;
  laborMarkupBps: number;
  materialMarkupBps: number;
  outsideServiceMarkupBps: number;
  minimumLineCents: number;
}

export interface AnodizeBreak {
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

/** What the line actually runs at one break against what the per-part share charges for. */
export interface LoadCheck {
  quantity: number;
  starts: number;
  loads: number;
  /** Parts in the last load. */
  lastLoadParts: number;
  lineMinutes: number;
  chargedMinutes: number;
  /** Line minutes run but not charged (negative: charged for more than ran). */
  shortMinutes: number;
  shortCents: number;
}

export interface AnodizeFinishResult {
  finish: AnodizeFinish;
  dyeCents: number;
  /** Dye and seal minutes per part (seal only for clear), rounded up to the hundredth. */
  dyeSealMinutesExact: number;
  dyeSealMinutes: number;
  operations: AnodizeOperation[];
  extras: AnodizeExtra[];
  /** All per-part extras, each rounded to the cent, summed. */
  extrasPerPartCents: number;
  breaks: AnodizeBreak[];
}

export interface AnodizeResult {
  areaIn2: number;
  areaFt2: number;
  ampsPerPart: number;
  partsByAmps: number;
  partsPerLoad: number;
  /** "amps" when the rectifier sets the load, "spots" when the racks do. */
  loadLimit: "amps" | "spots";
  maskMinutes: number;
  lineMinutesExact: number;
  lineMinutes: number;
  kwhPerPart: number;
  powerCents: number;
  chemistryCents: number;
  plugsCents: number;
  finishes: AnodizeFinishResult[];
  loads: LoadCheck[];
}

const roundCents = (x: number) => Math.round(x + Number.EPSILON * Math.sign(x));
const pct = (bps: number) => bps / 10_000;
/** The app's rule for typed times shown here: minutes rounded UP to the hundredth. */
export const upToHundredth = (min: number) => Math.ceil(min * 100 - 1e-9) / 100;

/** Every outside face of a rectangular block. */
export function blockAreaIn2(b: AnodizingExample["block"]): number {
  return 2 * (b.lengthIn * b.widthIn + b.lengthIn * b.heightIn + b.widthIn * b.heightIn);
}

function priceFinish(
  e: AnodizingExample,
  finish: AnodizeFinish,
  shared: Omit<AnodizeResult, "finishes" | "loads">,
): AnodizeFinishResult {
  const dyeCents = roundCents(shared.areaFt2 * finish.dyeCentsPerFt2);
  const dyeSealMinutesExact =
    (finish.dyeLoadMinutes + e.seal.loadCycleMinutes) / shared.partsPerLoad;
  const dyeSealMinutes = upToHundredth(dyeSealMinutesExact);
  const operations: AnodizeOperation[] = [
    {
      label: "Plug threads and holes",
      machine: e.mask.machine,
      setupMinutes: 0,
      cycleMinutesPerPart: shared.maskMinutes,
    },
    {
      label: "Rack",
      machine: e.rack.machine,
      setupMinutes: 0,
      cycleMinutesPerPart: e.rack.minutesPerPart,
    },
    {
      label: "Clean, etch and anodize (bath check as setup)",
      machine: e.line.machine,
      setupMinutes: e.line.bathCheckMinutes,
      cycleMinutesPerPart: shared.lineMinutes,
    },
    {
      label: finish.dyeLoadMinutes > 0 ? "Dye and seal (colour check as setup)" : "Seal",
      machine: e.seal.machine,
      setupMinutes: finish.dyeSetupMinutes,
      cycleMinutesPerPart: dyeSealMinutes,
    },
    {
      label: "Unrack, unplug, inspect and pack",
      machine: e.finish.machine,
      setupMinutes: e.finish.firstPieceCheckMinutes,
      cycleMinutesPerPart: e.finish.minutesPerPart,
    },
  ];
  const extras: AnodizeExtra[] = [
    { label: "Plugs", perPartCents: shared.plugsCents },
    { label: "Power", perPartCents: shared.powerCents },
    { label: "Chemistry", perPartCents: shared.chemistryCents },
  ];
  if (dyeCents > 0) extras.push({ label: "Dye", perPartCents: dyeCents });
  const extrasPerPartCents = extras.reduce((s, x) => s + x.perPartCents, 0);
  const breaks = e.quantities.map((quantity) => {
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
    // The engine charges an extra per part shipped (the quantity), not per part started.
    const extrasCents = extrasPerPartCents * quantity;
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
    finish,
    dyeCents,
    dyeSealMinutesExact,
    dyeSealMinutes,
    operations,
    extras,
    extrasPerPartCents,
    breaks,
  };
}

export function priceAnodizingExample(e: AnodizingExample): AnodizeResult {
  if (e.currentDensityAsf <= 0 || e.rectifierAmps <= 0)
    throw new Error("current density and rectifier amps are above 0");
  if (e.rackSpotsPerLoad < 1) throw new Error("a load holds at least one part");
  if (e.line.anodizeMinutes > e.line.loadCycleMinutes)
    throw new Error("the anodize step is part of the load cycle");
  const areaIn2 = blockAreaIn2(e.block);
  const areaFt2 = areaIn2 / 144;
  const ampsPerPart = areaFt2 * e.currentDensityAsf;
  const partsByAmps = Math.floor(e.rectifierAmps / ampsPerPart + 1e-9);
  if (partsByAmps < 1) throw new Error("the rectifier cannot drive one part");
  const partsPerLoad = Math.min(partsByAmps, e.rackSpotsPerLoad);
  const loadLimit = partsByAmps < e.rackSpotsPerLoad ? "amps" : "spots";
  const maskMinutes = upToHundredth(e.mask.plugs * e.mask.minutesPerPlug);
  const lineMinutesExact = e.line.loadCycleMinutes / partsPerLoad;
  const lineMinutes = upToHundredth(lineMinutesExact);
  const kwhPerPart = (ampsPerPart * e.tankVolts * (e.line.anodizeMinutes / 60)) / 1000;
  const powerCents = roundCents(kwhPerPart * e.powerCentsPerKwh);
  const chemistryCents = roundCents(areaFt2 * e.chemistryCentsPerFt2);
  const plugsCents = roundCents(e.mask.plugs * e.mask.plugCents);
  const shared = {
    areaIn2,
    areaFt2,
    ampsPerPart,
    partsByAmps,
    partsPerLoad,
    loadLimit,
    maskMinutes,
    lineMinutesExact,
    lineMinutes,
    kwhPerPart,
    powerCents,
    chemistryCents,
    plugsCents,
  } as const;
  const lineRate = e.machines[e.line.machine]?.hourlyRateCents ?? 0;
  const loads = e.quantities.map((quantity): LoadCheck => {
    const starts = startsFor(quantity, e.falloutBps);
    const n = Math.ceil(starts / partsPerLoad);
    const lastLoadParts = starts - (n - 1) * partsPerLoad;
    const lineRun = n * e.line.loadCycleMinutes;
    const chargedMinutes = Math.round(starts * lineMinutes * 100) / 100;
    const shortMinutes = Math.round((lineRun - chargedMinutes) * 100) / 100;
    return {
      quantity,
      starts,
      loads: n,
      lastLoadParts,
      lineMinutes: lineRun,
      chargedMinutes,
      shortMinutes,
      shortCents: roundCents((shortMinutes / 60) * lineRate),
    };
  });
  return { ...shared, finishes: e.finishes.map((f) => priceFinish(e, f, shared)), loads };
}

/**
 * The made-up job on the page: a 6061 housing machined by the customer, every outside face anodized,
 * four tapped holes plugged, quoted at 12, 96 and 400 in clear and in black. The rectifier, not the
 * racks, sets the load. Every rate, current, voltage, price and time here is invented to show the
 * arithmetic; labor markup is 0 because the shop rates are taken to hold the margin already.
 */
export const EXAMPLE: AnodizingExample = {
  partName: "housing",
  alloy: "6061-T6 aluminum",
  block: { lengthIn: 5, widthIn: 3, heightIn: 1.25 },
  quantities: [12, 96, 400],
  currentDensityAsf: 18,
  tankVolts: 16,
  rectifierAmps: 300,
  rackSpotsPerLoad: 60,
  powerCentsPerKwh: 14,
  chemistryCentsPerFt2: 30,
  finishes: [
    {
      label: "Clear",
      name: "Clear anodize",
      dyeLoadMinutes: 0,
      dyeSetupMinutes: 0,
      dyeCentsPerFt2: 0,
    },
    {
      label: "Black",
      name: "Black anodize",
      dyeLoadMinutes: 15,
      dyeSetupMinutes: 15,
      dyeCentsPerFt2: 40,
    },
  ],
  mask: { machine: 0, plugs: 4, minutesPerPlug: 0.25, plugCents: 5 },
  rack: { machine: 0, minutesPerPart: 1.5 },
  line: { machine: 1, bathCheckMinutes: 20, loadCycleMinutes: 80, anodizeMinutes: 50 },
  seal: { machine: 2, loadCycleMinutes: 25 },
  finish: { machine: 0, firstPieceCheckMinutes: 15, minutesPerPart: 1.5 },
  machines: [
    { name: "Bench", hourlyRateCents: 6_000 },
    { name: "Anodize line", hourlyRateCents: 9_500 },
    { name: "Dye and seal tanks", hourlyRateCents: 7_000 },
  ],
  falloutBps: 400,
  laborMarkupBps: 0,
  materialMarkupBps: 2_000,
  outsideServiceMarkupBps: 0,
  minimumLineCents: 25_000,
};
