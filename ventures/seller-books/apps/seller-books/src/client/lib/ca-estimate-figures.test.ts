import { describe, expect, it } from "vitest";
import {
  CA_EMPTY,
  type CaSaved,
  caFromSaved,
  caIsEmpty,
  caToSaved,
  countOf,
} from "./ca-estimate-figures";

const SAVED: CaSaved = {
  resident: true,
  caAgi: -1200,
  itemized: 0,
  dependents: 2,
  extraPersonal: 1,
  priorYearTax: 0,
  priorYearAgi: 151000.25,
  withholding: 300,
  paid: [450.5, 0, 0, 0],
};

describe("California estimated-tax figures", () => {
  it("round-trip through the boxes, keeping a typed zero where zero means something", () => {
    const typed = caFromSaved(SAVED);
    expect(typed.on).toBe(true);
    // Zero last year's tax and zero itemized are answers, not blanks.
    expect(typed.priorYearTax).toBe("0");
    expect(typed.itemized).toBe("0");
    expect(typed.caAgi).toBe("-1200");
    expect(typed.paid).toEqual(["450.5", "", "", ""]);
    expect(caToSaved(typed)).toEqual(SAVED);
  });

  it("reads what a seller types: commas, dollar signs, blanks, negatives where they cannot be", () => {
    const s = caToSaved({
      ...CA_EMPTY,
      on: true,
      priorYearTax: "$1,234.50",
      withholding: "-50",
      itemized: "abc",
      dependents: "2.7",
      extraPersonal: "9",
      paid: ["$100", "", "-3", "1,000"],
    });
    expect(s.priorYearTax).toBe(1234.5);
    expect(s.withholding).toBe(0);
    expect(s.itemized).toBeNull();
    expect(s.caAgi).toBeNull();
    expect(s.dependents).toBe(2);
    expect(s.extraPersonal).toBe(4);
    expect(s.paid).toEqual([100, 0, 0, 1000]);
  });

  it("counts empty only when nothing is typed and the box is unticked", () => {
    expect(caIsEmpty(CA_EMPTY)).toBe(true);
    expect(caIsEmpty({ ...CA_EMPTY, on: true })).toBe(false);
    expect(caIsEmpty({ ...CA_EMPTY, paid: ["", "", "", " 5"] })).toBe(false);
    expect(countOf("")).toBe(0);
    expect(countOf("25")).toBe(20);
  });
});
