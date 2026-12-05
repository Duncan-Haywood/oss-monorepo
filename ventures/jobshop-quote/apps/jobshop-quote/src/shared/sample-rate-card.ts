// The sample rate card: what a new shop with an empty rate card can start from, so the sample RFQ
// (shared/sample-rfq.ts) and a first real RFQ have machines, materials and finishes to price with.
//
// The rows cover exactly what the sample RFQ asks for (a 3-axis mill and a lathe, 6061-T6 aluminum
// plate and 303 stainless bar, clear anodize and passivation), so its parts match a material and a
// finish as soon as the card is added. The densities are the alloys' published nominal values. The
// rates and prices are made up for the sample: round numbers, not a survey or a market price, and
// the app says so on every row and on every quote line that uses one until the shop sets its own.
// Any edit to a row (except retiring it) makes it the shop's own (services/ratecard).

import type { Blank } from "./costing";
import type { MachineKind } from "./enums";

export interface SampleMachine {
  name: string;
  kind: MachineKind;
  hourlyRateCents: number;
  defaultSetupMinutes: number;
}

export interface SampleMaterial {
  name: string;
  pricingBasis: "per_lb";
  pricePerLbCents: number;
  densityLbPerIn3: number;
  scrapBps: number;
  minChargeCents: number;
}

export interface SampleFinishing {
  name: string;
  perPartCents: number;
  lotChargeCents: number;
  outsideService: boolean;
  leadDays: number;
}

export const SAMPLE_MACHINES: readonly SampleMachine[] = [
  { name: "3-axis mill", kind: "mill_3axis", hourlyRateCents: 100_00, defaultSetupMinutes: 60 },
  { name: "CNC lathe", kind: "lathe", hourlyRateCents: 90_00, defaultSetupMinutes: 45 },
];

/**
 * Hours a day each sample machine runs on the shop load (one 8-hour shift, Monday to Friday), so a
 * quote from the sample RFQ shows a lead time instead of "set its hours per day". Made up like the
 * rates; the shop changes it on the shop load page.
 */
export const SAMPLE_MACHINE_HOURS_PER_DAY = 8;

export const SAMPLE_MATERIALS: readonly SampleMaterial[] = [
  {
    name: "6061-T6 aluminum plate",
    pricingBasis: "per_lb",
    pricePerLbCents: 5_00,
    // 2.70 g/cm³ (nominal for 6061).
    densityLbPerIn3: 0.0975,
    scrapBps: 1000,
    minChargeCents: 25_00,
  },
  {
    name: "303 stainless bar",
    pricingBasis: "per_lb",
    pricePerLbCents: 8_00,
    // 8.00 g/cm³ (nominal for 303).
    densityLbPerIn3: 0.289,
    scrapBps: 1000,
    minChargeCents: 25_00,
  },
];

export const SAMPLE_FINISHING: readonly SampleFinishing[] = [
  {
    name: "Clear anodize Type II",
    perPartCents: 2_00,
    lotChargeCents: 150_00,
    outsideService: true,
    leadDays: 5,
  },
  {
    name: "Passivate",
    perPartCents: 1_00,
    lotChargeCents: 100_00,
    outsideService: true,
    leadDays: 5,
  },
];

/** Said wherever a sample row is shown: the rate card, its notice and a quote line using one. */
export const SAMPLE_RATE_WORDS =
  "made up for the sample (round numbers, not a market price), not your shop's";

interface Flagged {
  id: string;
  name: string;
  isSample?: boolean;
}

/**
 * The note a draft quote line shows while any machine, material or finish it uses still carries a
 * sample rate, or null. The line still prices; the note keeps a made-up rate from reaching a
 * customer unnoticed.
 */
export function sampleRateNote(
  inputs: {
    material: { materialId: string } | null;
    operations: { machineId: string }[];
    finishing: { opId: string }[];
  },
  card: { machines: Flagged[]; materials: Flagged[]; finishingOps: Flagged[] },
): string | null {
  const names: string[] = [];
  const add = (rows: Flagged[], id: string | undefined) => {
    const row = id ? rows.find((r) => r.id === id) : undefined;
    if (row?.isSample && !names.includes(row.name)) names.push(row.name);
  };
  add(card.materials, inputs.material?.materialId);
  for (const op of inputs.operations) add(card.machines, op.machineId);
  for (const f of inputs.finishing) add(card.finishingOps, f.opId);
  if (names.length === 0) return null;
  const list =
    names.length === 1
      ? names[0]
      : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `This line uses sample rates for ${list}: ${SAMPLE_RATE_WORDS}. Set your own on the rate card, then Re-price.`;
}

// ---- Sample routings: the sample RFQ's parts priced with nothing typed ----
//
// The sample rate card gives the sample RFQ's parts a material and a finish, but a line still needs a
// blank to weigh and an operation with a cycle time before it prices, so a visitor had to invent
// both to see a priced quote. These are the blank and the operations a quote made from the sample
// RFQ starts with. Like the rates, the sizes and times are made up for the sample (plausible round
// numbers for a small bracket and a turned spacer, not a time study), and every operation's label
// says "sample time" so it is never mistaken for the shop's own estimate.

/** Appended to each sample operation's label. */
export const SAMPLE_TIME_WORDS = "sample time";

export interface SampleOperation {
  kind: MachineKind;
  label: string;
  setupMinutes: number;
  cycleMinutesPerPart: number;
}

export interface SampleRouting {
  blank: Blank;
  operations: readonly SampleOperation[];
}

/** Keyed by the sample RFQ's part numbers (shared/sample-rfq.ts). */
export const SAMPLE_ROUTINGS: Readonly<Record<string, SampleRouting>> = {
  // Valve mounting bracket from 6061 plate: a 4 x 2.5 x 0.5 in blank, two setups on the mill.
  "SMP-1001": {
    blank: { shape: "rect", lengthIn: 4, widthIn: 2.5, thicknessIn: 0.5 },
    operations: [
      {
        kind: "mill_3axis",
        label: "Op 10 profile, pockets and holes",
        setupMinutes: 60,
        cycleMinutesPerPart: 8,
      },
      {
        kind: "mill_3axis",
        label: "Op 20 flip, face to thickness",
        setupMinutes: 30,
        cycleMinutesPerPart: 3,
      },
    ],
  },
  // Spacer, 0.75 OD x 0.50 long, from 303 bar: 3/4 in bar, 0.125 in left for facing and cut-off.
  "SMP-2002": {
    blank: { shape: "round", diameterIn: 0.75, lengthIn: 0.625 },
    operations: [
      {
        kind: "lathe",
        label: "Op 10 turn, drill, part off",
        setupMinutes: 45,
        cycleMinutesPerPart: 1.5,
      },
    ],
  },
};

/**
 * The blank and operations a quote line made from the sample RFQ starts with, on the shop's active
 * machines (a sample row of the right kind first, else any machine of that kind). An operation
 * whose kind the shop has no machine for is left out. Null for a part number the sample does not
 * have.
 */
export function sampleLineDefaults(
  partNumber: string | null,
  machines: readonly { id: string; kind: string; isSample: boolean }[],
): {
  blank: Blank;
  operations: {
    machineId: string;
    label: string;
    setupMinutes: number;
    cycleMinutesPerPart: number;
  }[];
} | null {
  const routing = partNumber ? SAMPLE_ROUTINGS[partNumber] : undefined;
  if (!routing) return null;
  const operations = [];
  for (const op of routing.operations) {
    const ofKind = machines.filter((m) => m.kind === op.kind);
    const machine = ofKind.find((m) => m.isSample) ?? ofKind[0];
    if (!machine) continue;
    operations.push({
      machineId: machine.id,
      label: `${op.label} (${SAMPLE_TIME_WORDS})`,
      setupMinutes: op.setupMinutes,
      cycleMinutesPerPart: op.cycleMinutesPerPart,
    });
  }
  return { blank: routing.blank, operations };
}
