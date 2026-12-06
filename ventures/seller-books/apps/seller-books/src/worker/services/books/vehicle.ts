// Schedule C Part IV, "Information on your vehicle", for one tax year. Line 44a (business miles) comes from
// the mileage log; the rest is what the seller types in about the vehicle (table `vehicle_year`):
//  - 43: the date the vehicle was placed in service for business;
//  - 44b: commuting miles; 44c: other miles, which is the year's total miles less 44a and 44b (the total is
//    typed in, or the odometer readings at the start and end of the year give it);
//  - 45, 46, 47a, 47b: yes or no.
// The form asks for Part IV only from someone claiming car or truck expenses on line 9 who is not required
// to file Form 4562.
// A worksheet, not a filing and not tax advice.
//
// More than one vehicle (up to MAX_VEHICLES): each trip names its vehicle, and each vehicle has its own entry.
// Part IV has room for one, so the worksheet puts the lowest-numbered vehicle on the form and the others in a
// statement with the same lines (buildPartIVs), attached to the return: the Instructions for Schedule C
// (2024, 2025 and 2026 editions, line 9, read 2026-12-06) say "If you used more than one vehicle during the
// year, attach a statement with the information requested in Schedule C, Part IV, for each additional
// vehicle." The same paragraph sends a seller who is required to file Form 4562 for any other reason to
// Form 4562 Part V instead of Part IV; Form 4562 is required for depreciation on property placed in service
// in the year, depreciation on listed property, or a section 179 deduction (line 13 instructions). The
// worksheet knows the first and last of those from the equipment it depreciates (form4562Reasons) and says
// so; listed property it cannot tell, since it does not know what each piece of equipment is.
// Line labels match the 2026 Schedule C (read 2026-12-06).

import type { DepResult } from "./depreciation";

/** The Schedule C instructions' sentence on more than one vehicle, quoted where the statement is shown. */
export const PART_IV_STATEMENT_RULE =
  'The Instructions for Schedule C (line 9) say: "If you used more than one vehicle during the year, attach a statement with the information requested in Schedule C, Part IV, for each additional vehicle." A seller who must file Form 4562 for any other reason gives the vehicle information on Form 4562 Part V instead.';

/**
 * Why Form 4562 is required this year, from the equipment the worksheet depreciates (the Schedule C line 13
 * instructions: depreciation on property placed in service in the year, or a section 179 deduction). Empty
 * when neither applies or nothing is depreciated. Listed property (the third reason) is not detected.
 */
export function form4562Reasons(dep: DepResult | null | undefined, year: number): string[] {
  if (!dep) return [];
  const reasons: string[] = [];
  const placed = dep.rows.filter(
    (r) => r.date.startsWith(`${year}-`) && ((r.bonusCents ?? 0) > 0 || (r.macrsCents ?? 0) > 0),
  );
  if (placed.length > 0) {
    reasons.push(
      `depreciation on ${placed.length === 1 ? "1 piece" : `${placed.length} pieces`} of equipment placed in service in ${year}`,
    );
  }
  if (dep.section179ElectedCents > 0) reasons.push("a section 179 deduction");
  return reasons;
}

/**
 * The warning when this year's books need Form 4562 and car or truck expenses are claimed: Part IV is then
 * not the place for the vehicle information, Form 4562 Part V is (Schedule C Part IV heading; line 9
 * instructions). Null when Form 4562 is not required or no business miles are logged.
 */
export function partIVForm4562Warning(
  year: number,
  reasons: string[],
  businessMiles: number,
  vehicles: number,
): string | null {
  if (reasons.length === 0 || businessMiles <= 0) return null;
  const which = vehicles > 1 ? `each of the ${vehicles} vehicles` : "the vehicle";
  return `Part IV: the books for ${year} claim ${reasons.join(" and ")}, so Form 4562 is required, and Schedule C Part IV is only for a seller who is not required to file it. Give the information for ${which} on Form 4562 Part V instead: for a vehicle on the standard mileage rate, lines 24a and 24b (this worksheet's 47a and 47b), columns (a) to (c) of Section A (type, date placed in service, business-use percentage), and Section B, which has a column for each vehicle (up to six) with this worksheet's 44a, 44b and 44c, their total, 45 and 46, plus whether the vehicle was used mainly by a more-than-5% owner. Line 9 does not change. A worksheet, not tax advice; ask your preparer.`;
}

export interface VehicleInput {
  /** Line 43, YYYY-MM-DD; null = not entered. */
  placedInService: string | null;
  /** Odometer readings, in miles (one decimal place); null = not entered. */
  odometerStart: number | null;
  odometerEnd: number | null;
  /** Every mile driven on the vehicle in the year; null = use the odometer readings. */
  totalMiles: number | null;
  /** Line 44b; null = not entered. */
  commuteMiles: number | null;
  /** Lines 45, 46, 47a, 47b; null = not answered. */
  offDutyPersonalUse: boolean | null;
  anotherVehicle: boolean | null;
  evidence: boolean | null;
  evidenceWritten: boolean | null;
}

/** How many vehicles a shop can log in one year. */
export const MAX_VEHICLES = 5;

/** A saved vehicle entry with its number and the seller's name for it. */
export interface VehicleEntry extends VehicleInput {
  vehicle: number;
  name: string | null;
}

/** "Vehicle 2" or "Vehicle 2 (2018 Transit)". */
export const vehicleLabel = (vehicle: number, name: string | null) =>
  name ? `Vehicle ${vehicle} (${name})` : `Vehicle ${vehicle}`;

export interface PartIVLine {
  line: "43" | "44a" | "44b" | "44c" | "45" | "46" | "47a" | "47b";
  label: string;
  /** What goes on the line as text (a date, miles, "Yes" or "No"); null = blank, the seller fills it in. */
  value: string | null;
  note?: string;
}

export interface PartIV {
  lines: PartIVLine[];
  /** The year's total miles used for line 44c, and where it came from; null when neither was entered. */
  totalMiles: number | null;
  totalSource: "typed" | "odometer" | null;
  /** Line 44c as a number; null when the total is not known. */
  otherMiles: number | null;
  warnings: string[];
}

export const PART_IV_LABELS: Record<PartIVLine["line"], string> = {
  "43": "When you placed your vehicle in service for business purposes",
  "44a": "Business miles",
  "44b": "Commuting miles",
  "44c": "Other miles",
  "45": "Was your vehicle available for personal use during off-duty hours?",
  "46": "Do you (or your spouse) have another vehicle available for personal use?",
  "47a": "Do you have evidence to support your deduction?",
  "47b": 'If "Yes," is the evidence written?',
};

const miles1 = (n: number) => n.toFixed(1);
const yesNo = (b: boolean | null) => (b == null ? null : b ? "Yes" : "No");
/** YYYY-MM-DD as the form's MM/DD/YYYY. */
export const formDate = (iso: string) =>
  `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The odometer's miles for the year, or null when a reading is missing or they go backwards. */
export function odometerMiles(
  v: Pick<VehicleInput, "odometerStart" | "odometerEnd">,
): number | null {
  if (v.odometerStart == null || v.odometerEnd == null) return null;
  const d = v.odometerEnd - v.odometerStart;
  return d >= 0 ? Math.round(d * 10) / 10 : null;
}

/**
 * Part IV from the year's logged business miles and the seller's vehicle entry (null = none saved).
 * `firstTrip` is the earliest logged business trip in the year, used to check line 43.
 */
export function buildPartIV(
  year: number,
  vehicle: VehicleInput | null,
  log: { businessMiles: number; trips: number; firstTrip: string | null },
  /** Names the vehicle in warnings when there is more than one ("Part IV, Vehicle 2 (Transit)"). */
  who?: string,
): PartIV {
  const warnings: string[] = [];
  const v = vehicle;
  const business = Math.round(log.businessMiles * 10) / 10;

  const odo = v ? odometerMiles(v) : null;
  if (v && v.odometerStart != null && v.odometerEnd != null && odo == null) {
    warnings.push(
      `Part IV: the odometer reading at the end of ${year} (${miles1(v.odometerEnd)}) is lower than the one at the start (${miles1(v.odometerStart)}). Check both readings.`,
    );
  }
  let totalMiles: number | null = null;
  let totalSource: PartIV["totalSource"] = null;
  if (v?.totalMiles != null) {
    totalMiles = v.totalMiles;
    totalSource = "typed";
    if (odo != null && Math.abs(odo - v.totalMiles) >= 0.05) {
      warnings.push(
        `Part IV: the total of ${miles1(v.totalMiles)} miles you typed in differs from the odometer readings, which give ${miles1(odo)} miles. Line 44c uses the total you typed in.`,
      );
    }
  } else if (odo != null) {
    totalMiles = odo;
    totalSource = "odometer";
  }

  const commute = v?.commuteMiles ?? null;
  let otherMiles: number | null = null;
  if (totalMiles != null) {
    const other = Math.round((totalMiles - business - (commute ?? 0)) * 10) / 10;
    if (other < 0) {
      warnings.push(
        `Part IV: ${miles1(business)} business miles${commute ? ` and ${miles1(commute)} commuting miles` : ""} are more than the ${miles1(totalMiles)} miles the vehicle was driven in ${year}. Check the total (or the odometer readings) and the mileage log: a trip may be logged twice, or a round trip marked as one when its miles already cover both ways.`,
      );
    } else {
      otherMiles = other;
    }
  }

  // Line 43.
  let note43: string | undefined;
  if (v?.placedInService && ISO_DATE.test(v.placedInService)) {
    const pis = v.placedInService;
    if (Number(pis.slice(0, 4)) > year) {
      warnings.push(
        `Part IV line 43: the vehicle was placed in service on ${pis}, after ${year}. A vehicle not yet in business use in ${year} has no line 9 deduction for that year; check the date.`,
      );
    } else if (log.firstTrip && log.firstTrip < pis) {
      warnings.push(
        `Part IV line 43: the first business trip in ${year} is logged on ${log.firstTrip}, before the vehicle was placed in service for business on ${pis}. Check the date, or whether those trips were in another vehicle.`,
      );
    }
    if (Number(pis.slice(0, 4)) < year) {
      note43 =
        "In business use before this year. To use the standard mileage rate for a car you own, it generally has to be chosen in the first year the car is used in the business (IRS Publication 463); if you deducted actual expenses for it before, ask your preparer before using the rate.";
    }
  }

  const evidenceWritten = v?.evidence === true ? yesNo(v.evidenceWritten) : null;
  if (v?.evidence === false && log.trips > 0) {
    warnings.push(
      `Part IV line 47a is answered "No", but this shop has ${log.trips} business trip${log.trips === 1 ? "" : "s"} logged for ${year}, each with its date, purpose and miles. Check the answer.`,
    );
  }

  if (business > 0 && v == null) {
    warnings.push(
      `Part IV: only line 44a (business miles) is filled in. Enter the vehicle's details for ${year} on the worksheet page (the date it went into business use, its total and commuting miles, and lines 45 to 47b) to complete the part.`,
    );
  } else if (business > 0 && v) {
    const missing: string[] = [];
    if (!v.placedInService) missing.push("43");
    if (commute == null) missing.push("44b");
    if (totalMiles == null) missing.push("44c (the year's total miles)");
    if (v.offDutyPersonalUse == null) missing.push("45");
    if (v.anotherVehicle == null) missing.push("46");
    if (v.evidence == null) missing.push("47a");
    else if (v.evidence && v.evidenceWritten == null) missing.push("47b");
    if (missing.length) {
      warnings.push(
        `Part IV: line${missing.length === 1 ? "" : "s"} ${missing.join(", ")} still blank for ${year}.`,
      );
    }
  }

  const lines: PartIVLine[] = [
    {
      line: "43",
      label: PART_IV_LABELS["43"],
      value: v?.placedInService ? formDate(v.placedInService) : null,
      ...(note43 ? { note: note43 } : {}),
    },
    {
      line: "44a",
      label: PART_IV_LABELS["44a"],
      value: miles1(business),
      note: `From the mileage log: ${log.trips} trip${log.trips === 1 ? "" : "s"}.`,
    },
    { line: "44b", label: PART_IV_LABELS["44b"], value: commute == null ? null : miles1(commute) },
    {
      line: "44c",
      label: PART_IV_LABELS["44c"],
      value: otherMiles == null ? null : miles1(otherMiles),
      ...(otherMiles != null && totalMiles != null
        ? {
            note: `${miles1(totalMiles)} miles in all${totalSource === "odometer" ? " (odometer)" : ""}, less 44a${commute != null ? " and 44b" : ""}${commute == null ? "; no commuting miles entered" : ""}.`,
          }
        : {}),
    },
    { line: "45", label: PART_IV_LABELS["45"], value: yesNo(v?.offDutyPersonalUse ?? null) },
    { line: "46", label: PART_IV_LABELS["46"], value: yesNo(v?.anotherVehicle ?? null) },
    { line: "47a", label: PART_IV_LABELS["47a"], value: yesNo(v?.evidence ?? null) },
    { line: "47b", label: PART_IV_LABELS["47b"], value: evidenceWritten },
  ];
  const named = who ? warnings.map((w) => w.replace(/^Part IV/, `Part IV, ${who}`)) : warnings;
  return { lines, totalMiles, totalSource, otherMiles, warnings: named };
}

/** One vehicle's Part IV lines, for the form (the first) or the statement (the rest). */
export interface VehiclePartIV extends PartIV {
  vehicle: number;
  name: string | null;
  businessMiles: number;
  trips: number;
}

/**
 * Part IV for every vehicle that has business trips in the year or a saved entry, lowest number first. The
 * first goes on the form; the rest are the statement. With no trips and no entries it is vehicle 1 alone,
 * blank, as before vehicles were numbered.
 */
export function buildPartIVs(
  year: number,
  entries: VehicleEntry[],
  trips: { date: string; miles: number; vehicle: number }[],
): VehiclePartIV[] {
  const nums = new Set<number>([...entries.map((e) => e.vehicle), ...trips.map((t) => t.vehicle)]);
  if (nums.size === 0) nums.add(1);
  const sorted = [...nums].sort((a, b) => a - b);
  const many = sorted.length > 1;
  return sorted.map((n) => {
    const entry = entries.find((e) => e.vehicle === n) ?? null;
    const mine = trips.filter((t) => t.vehicle === n);
    const businessMiles = Math.round(mine.reduce((s, t) => s + t.miles, 0) * 10) / 10;
    const firstTrip = mine.reduce<string | null>(
      (min, t) => (min == null || t.date < min ? t.date : min),
      null,
    );
    const name = entry?.name ?? null;
    const p = buildPartIV(
      year,
      entry,
      { businessMiles, trips: mine.length, firstTrip },
      many ? vehicleLabel(n, name) : undefined,
    );
    if (many) {
      const l44a = p.lines.find((l) => l.line === "44a");
      if (l44a) l44a.note = `${l44a.note} ${vehicleLabel(n, name)} only.`;
    }
    return { ...p, vehicle: n, name, businessMiles, trips: mine.length };
  });
}
