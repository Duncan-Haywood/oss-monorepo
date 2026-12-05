// The arithmetic behind the /how-to-quote-tooling-and-nre guide. The page prints a made-up part that
// needs a dedicated fixture and a custom form tool, and prices that tooling three ways: as its own
// one-time (NRE) line, folded into the part's lot, and spread per part over the customer's forecast.
// Every figure comes from here, so the prose, the tables and the tests cannot disagree.
//
// Lines are priced with ./rush-example's priceLine, the subset of the costing engine the rush and
// minimum-charge guides use. In the app the tooling is ordinary inputs: designing and cutting the
// fixture are setup-only operations (on an engineering rate and the mill), the fixture plate and the
// bought form tool are extras per lot. apps/jobshop-quote/test/unit/site-tooling-example.test.ts prices
// every line here with the real engine (apps/jobshop-quote/src/shared/costing.ts) and checks each break
// to the cent. The inputs are made up for illustration (labelled so on the page), never presented as
// industry figures.

import { EXAMPLE as BASE } from "./quote-example";
import { type LineBreak, type LineSpec, priceLine } from "./rush-example";

/** The quantities the part line quotes. */
export const PART_QUANTITIES = [25, 100, 250] as const;

/** The customer's forecast: parts a year, released in lots of this size. Made up. */
export const FORECAST = { annualParts: 1_000, lotSize: 250 } as const;

/** The made-up engineering rate for fixture design and CAM (a desk, not a spindle). */
export const ENGINEERING_RATE_CENTS = 9_500;

const MILL = { name: BASE.machineName, hourlyRateCents: BASE.hourlyRateCents };
const ENGINEERING = {
  name: "Engineering (design and CAM)",
  hourlyRateCents: ENGINEERING_RATE_CENTS,
};

/** One piece of tooling as it goes on a quote: setup-only operations and bought items per lot. */
export interface ToolingItem {
  label: string;
  /** Operations with setup minutes only (index 0 = mill, 1 = engineering in TOOLING_MACHINES). */
  operations: { label: string; machine: 0 | 1; setupMinutes: number }[];
  /** Bought for this job once, cents (the shop's cost, before markup). */
  boughtCents: number;
  boughtLabel: string;
}

export const TOOLING_MACHINES = [MILL, ENGINEERING];

/**
 * The made-up tooling: a dedicated fixture plate for the second operation (the thin wall will not
 * hold in a vise without distorting) and a ground form tool for the O-ring groove.
 */
export const TOOLING: readonly ToolingItem[] = [
  {
    label: "Op 2 fixture",
    operations: [
      { label: "Design the fixture, program it", machine: 1, setupMinutes: 120 },
      { label: "Cut the fixture plate, fit and prove it", machine: 0, setupMinutes: 150 },
    ],
    boughtCents: 18_500,
    boughtLabel: "Fixture plate, dowels and clamps",
  },
  {
    label: "Groove form tool",
    operations: [],
    boughtCents: 34_000,
    boughtLabel: "Custom ground form tool (bought)",
  },
];

/** The part itself, without any tooling: the same mill, material and anodizer as the CNC guide. */
export const PART: LineSpec = {
  quantities: [...PART_QUANTITIES],
  blank: { lengthIn: 3.5, widthIn: 3.5, thicknessIn: 1.25 },
  materialName: BASE.materialName,
  densityLbPerIn3: BASE.densityLbPerIn3,
  pricePerLbCents: BASE.pricePerLbCents,
  scrapBps: BASE.scrapBps,
  materialMinChargeCents: BASE.materialMinChargeCents,
  machines: [...TOOLING_MACHINES],
  operations: [
    {
      label: "Program and first-article check",
      machine: 0,
      setupMinutes: 60,
      cycleMinutesPerPart: 0,
    },
    { label: "Op 1: face, bore, profile", machine: 0, setupMinutes: 30, cycleMinutesPerPart: 9 },
    {
      label: "Op 2 on the fixture: thin wall, groove",
      machine: 0,
      setupMinutes: 20,
      cycleMinutesPerPart: 7,
    },
    { label: "Deburr and inspect", machine: 0, setupMinutes: 0, cycleMinutesPerPart: 3 },
  ],
  finishing: {
    name: BASE.finishingName,
    perPartCents: BASE.finishingPerPartCents,
    lotChargeCents: BASE.finishingLotChargeCents,
  },
  extras: [],
  falloutBps: BASE.falloutBps,
  laborMarkupBps: BASE.laborMarkupBps,
  materialMarkupBps: BASE.materialMarkupBps,
  outsideServiceMarkupBps: BASE.outsideServiceMarkupBps,
  minimumLineCents: BASE.minimumLineCents,
};

const toolingOperations = (tooling: readonly ToolingItem[]) =>
  tooling.flatMap((t) =>
    t.operations.map((o) => ({ ...o, label: `${t.label}: ${o.label}`, cycleMinutesPerPart: 0 })),
  );

const toolingExtras = (tooling: readonly ToolingItem[]) =>
  tooling.map((t) => ({ label: t.boughtLabel, perPartCents: 0, lotCents: t.boughtCents }));

/**
 * Method 1: the tooling as its own quote line, quantity 1. No material and no finishing of its own
 * (the engine test prices it with customer-supplied material: nothing bought by the pound), no fallout.
 */
export function nreLine(
  part: LineSpec = PART,
  tooling: readonly ToolingItem[] = TOOLING,
): LineSpec {
  return {
    ...part,
    quantities: [1],
    blank: { lengthIn: 0, widthIn: 0, thicknessIn: 0 },
    pricePerLbCents: 0,
    materialMinChargeCents: 0,
    operations: toolingOperations(tooling),
    finishing: { name: "None", perPartCents: 0, lotChargeCents: 0 },
    extras: toolingExtras(tooling),
    falloutBps: 0,
  };
}

/** Method 2: the tooling folded into the part line, so every quantity break carries all of it. */
export function inLotLine(
  part: LineSpec = PART,
  tooling: readonly ToolingItem[] = TOOLING,
): LineSpec {
  return {
    ...part,
    operations: [...part.operations, ...toolingOperations(tooling)],
    extras: [...part.extras, ...toolingExtras(tooling)],
  };
}

/** What the tooling costs the shop before markup: the NRE line's cost. */
export function toolingCostCents(
  part: LineSpec = PART,
  tooling: readonly ToolingItem[] = TOOLING,
): number {
  const [b] = priceLine(nreLine(part, tooling));
  if (!b) throw new Error("the NRE line quotes quantity 1");
  return b.costCents;
}

/**
 * Method 3: the tooling's cost spread over the forecast, an extra per part rounded up to the cent.
 * The extra takes the material markup like any extra, so the cost (not the marked-up price) is
 * spread, and the markup is applied once.
 */
export function spreadLine(
  part: LineSpec = PART,
  tooling: readonly ToolingItem[] = TOOLING,
  annualParts: number = FORECAST.annualParts,
): LineSpec {
  const perPartCents = Math.ceil(toolingCostCents(part, tooling) / annualParts);
  return {
    ...part,
    extras: [
      ...part.extras,
      {
        label: `Tooling, spread over ${annualParts.toLocaleString("en-US")} parts`,
        perPartCents,
        lotCents: 0,
      },
    ],
  };
}

export interface MethodRow {
  quantity: number;
  part: LineBreak;
  inLot: LineBreak;
  spread: LineBreak;
}

export interface ToolingQuote {
  nre: LineBreak;
  toolingCostCents: number;
  spreadPerPartCents: number;
  rows: MethodRow[];
}

export function toolingQuote(
  part: LineSpec = PART,
  tooling: readonly ToolingItem[] = TOOLING,
): ToolingQuote {
  const [nre] = priceLine(nreLine(part, tooling));
  if (!nre) throw new Error("the NRE line quotes quantity 1");
  const plain = priceLine(part);
  const inLot = priceLine(inLotLine(part, tooling));
  const spreadSpec = spreadLine(part, tooling);
  const spread = priceLine(spreadSpec);
  const rows = plain.map((p, i) => {
    const a = inLot[i];
    const s = spread[i];
    if (!a || !s) throw new Error("every method quotes the same quantities");
    return { quantity: p.quantity, part: p, inLot: a, spread: s };
  });
  return {
    nre,
    toolingCostCents: nre.costCents,
    spreadPerPartCents: spreadSpec.extras.at(-1)?.perPartCents ?? 0,
    rows,
  };
}

/** What the customer has paid toward the tooling after each released lot, by method. */
export interface RecoveryRow {
  orders: number;
  /** Parts shipped so far. */
  parts: number;
  nreCents: number;
  /** If the tooling stays on the line and is charged again on every repeat order. */
  inLotCents: number;
  spreadCents: number;
}

/**
 * Recovery toward the tooling, order by order, at the forecast's lot size. For the in-lot method a
 * repeat order copied from the last quote charges the tooling again (the hazard the page names); the
 * figure is what the tooling lines add to the lot's total, markup included. For the spread method it is
 * the per-part extra with its markup, times the parts shipped.
 */
export function recovery(
  part: LineSpec = PART,
  tooling: readonly ToolingItem[] = TOOLING,
  orders = 5,
  lotSize: number = FORECAST.lotSize,
): RecoveryRow[] {
  const q = toolingQuote({ ...part, quantities: [lotSize] }, tooling);
  const [row] = q.rows;
  if (!row) throw new Error("no lot-size row");
  const inLotPerOrder = row.inLot.totalCents - row.part.totalCents;
  const spreadPerOrder = row.spread.totalCents - row.part.totalCents;
  return Array.from({ length: orders }, (_, i) => {
    const n = i + 1;
    return {
      orders: n,
      parts: n * lotSize,
      nreCents: q.nre.totalCents,
      inLotCents: inLotPerOrder * n,
      spreadCents: spreadPerOrder * n,
    };
  });
}
