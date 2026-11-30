// The sample rate card: what a new shop with an empty rate card can start from, so the sample RFQ
// (shared/sample-rfq.ts) and a first real RFQ have machines, materials and finishes to price with.
//
// The rows cover exactly what the sample RFQ asks for (a 3-axis mill and a lathe, 6061-T6 aluminum
// plate and 303 stainless bar, clear anodize and passivation), so its parts match a material and a
// finish as soon as the card is added. The densities are the alloys' published nominal values. The
// rates and prices are made up for the sample: round numbers, not a survey or a market price, and
// the app says so on every row and on every quote line that uses one until the shop sets its own.
// Any edit to a row (except retiring it) makes it the shop's own (services/ratecard).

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
