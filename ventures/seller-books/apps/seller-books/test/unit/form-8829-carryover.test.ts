// The rules for which earlier year's Form 8829 carries into this one, and the worksheet's note on it.
import { describe, expect, it } from "vitest";
import type { Form8829Input } from "../../src/worker/services/books/form-8829";
import {
  CARRYOVER_LOOKBACK_YEARS,
  carryoverWarnings,
  type EarlierYear,
  findPriorCarryover,
} from "../../src/worker/services/books/form-8829-carryover";

const years = (m: Record<number, EarlierYear>) => {
  const asked: number[] = [];
  return {
    asked,
    read: async (y: number) => {
      asked.push(y);
      return m[y] ?? { kind: "none" as const };
    },
  };
};

const regular = (op: number, dep: number): Form8829Input => ({
  itemizes: false,
  mortgageInterestCents: 0,
  realEstateTaxesCents: 0,
  insuranceCents: 0,
  rentCents: 0,
  repairsCents: 0,
  utilitiesCents: 0,
  otherCents: 0,
  directRepairsCents: 0,
  carryoverOperatingCents: op,
  carryoverDepreciationCents: dep,
  depreciation: null,
});

describe("findPriorCarryover", () => {
  it("takes last year's lines 43 and 44", async () => {
    const r = years({ 2025: { kind: "form8829", line43Cents: 71_000, line44Cents: 61_536 } });
    expect(await findPriorCarryover(2026, r.read)).toEqual({
      fromYear: 2025,
      operatingCents: 71_000,
      depreciationCents: 61_536,
      heldThrough: [],
      mileageRateCents: null,
    });
    expect(r.asked).toEqual([2025]);
  });

  it("steps back over simplified-method years, which hold the carryover", async () => {
    const r = years({
      2025: { kind: "simplified" },
      2024: { kind: "simplified" },
      2023: { kind: "form8829", line43Cents: 5_000, line44Cents: 0 },
    });
    expect(await findPriorCarryover(2026, r.read)).toEqual({
      fromYear: 2023,
      operatingCents: 5_000,
      depreciationCents: 0,
      heldThrough: [2024, 2025],
      mileageRateCents: null,
    });
  });

  it("passes on the rate the earlier year's car expense was priced at", async () => {
    const r = years({
      2025: { kind: "simplified" },
      2024: { kind: "form8829", line43Cents: 6_000, line44Cents: 0, mileageRateCents: 20 },
    });
    expect(await findPriorCarryover(2026, r.read)).toMatchObject({
      fromYear: 2024,
      heldThrough: [2025],
      mileageRateCents: 20,
    });
  });

  it("stops at a year with no entry, a Form 8829 that carried nothing, or the lookback", async () => {
    expect(
      await findPriorCarryover(
        2026,
        years({ 2024: { kind: "form8829", line43Cents: 1, line44Cents: 1 } }).read,
      ),
    ).toBeNull();
    expect(
      await findPriorCarryover(
        2026,
        years({ 2025: { kind: "form8829", line43Cents: 0, line44Cents: 0 } }).read,
      ),
    ).toBeNull();
    const all: Record<number, EarlierYear> = {};
    for (let y = 2000; y < 2026; y++) all[y] = { kind: "simplified" };
    const r = years(all);
    expect(await findPriorCarryover(2026, r.read)).toBeNull();
    expect(r.asked).toHaveLength(CARRYOVER_LOOKBACK_YEARS);
  });
});

describe("carryoverWarnings", () => {
  const prior = {
    fromYear: 2025,
    operatingCents: 71_000,
    depreciationCents: 61_536,
    heldThrough: [],
    mileageRateCents: null,
  };

  it("says nothing on a year with no entry or with matching lines 25 and 31", () => {
    expect(carryoverWarnings(2026, null, false, prior)).toEqual([]);
    expect(carryoverWarnings(2026, regular(71_000, 61_536), true, prior)).toEqual([]);
  });

  it("flags lines 25 and 31 that differ, and a simplified year that cannot use it", () => {
    expect(carryoverWarnings(2026, regular(0, 61_536), true, prior)[0]).toMatch(
      /carries \$710\.00 \(line 43\) and \$615\.36 \(line 44\), but 2026's lines 25 and 31 are \$0\.00 and \$615\.36/,
    );
    expect(
      carryoverWarnings(2026, undefined, true, {
        ...prior,
        fromYear: 2024,
        heldThrough: [2025],
      })[0],
    ).toMatch(
      /held through 2025 by the simplified method\. The simplified method cannot use it in 2026/,
    );
  });

  it("names a saved rate behind the earlier year's figures, and stays quiet about the IRS table", () => {
    expect(
      carryoverWarnings(2026, regular(0, 0), true, { ...prior, mileageRateCents: 20 })[0],
    ).toMatch(
      /\(line 44\) \(its car expense at the 20 cents a mile saved with your 2025 estimated-tax figures\), but/,
    );
    expect(carryoverWarnings(2026, regular(0, 0), true, prior)[0]).not.toMatch(/cents a mile/);
  });
});
