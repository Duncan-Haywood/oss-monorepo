// Where the vehicle information goes (services/books/vehicle.ts): a statement for each additional vehicle
// attached to the return, or Form 4562 Part V when Form 4562 is required for another reason. Rules from the
// Instructions for Schedule C, line 9 and line 13 (2024 to 2026 editions, read 2026-12-06).
import { describe, expect, it } from "vitest";
import { type DepAsset, depreciationForYear } from "../../src/worker/services/books/depreciation";
import {
  form4562Reasons,
  PART_IV_STATEMENT_RULE,
  partIVForm4562Warning,
} from "../../src/worker/services/books/vehicle";

const asset = (over: Partial<DepAsset>): DepAsset => ({
  id: "a1",
  date: "2026-03-10",
  amountCents: 420_000,
  vendor: "Camera shop",
  memo: "Camera",
  method: "bonus",
  recoveryYears: 5,
  businessUsePct: 100,
  ...over,
});

describe("form4562Reasons", () => {
  it("is empty with nothing depreciated", () => {
    expect(form4562Reasons(null, 2026)).toEqual([]);
    expect(form4562Reasons(depreciationForYear([], 2026), 2026)).toEqual([]);
  });

  it("names depreciation on equipment placed in service in the year", () => {
    const dep = depreciationForYear([asset({})], 2026);
    expect(form4562Reasons(dep, 2026)).toEqual([
      "depreciation on 1 piece of equipment placed in service in 2026",
    ]);
  });

  it("names a section 179 deduction", () => {
    const dep = depreciationForYear([asset({ method: "section_179" })], 2026, {
      profitBefore179Cents: 5_000_000,
    });
    expect(form4562Reasons(dep, 2026)).toContain("a section 179 deduction");
  });

  it("is empty when only earlier years' equipment is still depreciated (not listed property)", () => {
    // A 2025 purchase with no bonus still has MACRS in 2026, but was not placed in service in 2026.
    const dep = depreciationForYear([asset({ date: "2025-03-10", method: "no_bonus" })], 2026);
    expect(dep.line13Cents).toBeGreaterThan(0);
    expect(form4562Reasons(dep, 2026)).toEqual([]);
  });
});

describe("partIVForm4562Warning", () => {
  it("is null when Form 4562 is not required or no business miles are logged", () => {
    expect(partIVForm4562Warning(2026, [], 1200, 1)).toBeNull();
    expect(partIVForm4562Warning(2026, ["a section 179 deduction"], 0, 1)).toBeNull();
  });

  it("sends the vehicles to Form 4562 Part V", () => {
    const w = partIVForm4562Warning(2026, ["a section 179 deduction"], 1200, 2);
    expect(w).toContain("Form 4562 is required");
    expect(w).toContain("each of the 2 vehicles on Form 4562 Part V");
    expect(w).toContain("Section B");
  });
});

it("quotes the Schedule C instructions on the statement", () => {
  expect(PART_IV_STATEMENT_RULE).toContain(
    "attach a statement with the information requested in Schedule C, Part IV, for each additional vehicle",
  );
});
