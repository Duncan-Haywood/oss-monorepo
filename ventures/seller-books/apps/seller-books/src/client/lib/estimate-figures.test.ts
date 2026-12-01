import { describe, expect, it } from "vitest";
import { EMPTY, fromSaved, isEmpty, type Saved, toSaved } from "./estimate-figures";

const SAVED: Saved = {
  filing: "hoh",
  wages: 41000.5,
  otherIncome: -120,
  withholding: 0,
  priorYearTax: 0,
  priorAgiOver150k: true,
  priorYearAgi: -2500,
  mileageRate: 0,
  qbiLossCarryforward: 0,
  seHealthInsurance: 6400.5,
  seRetirement: 0,
  paid: [900, 0, 900.25, 0],
};

describe("estimated-tax figures", () => {
  it("round-trips the saved figures, keeping a typed zero for last year's tax and the rate", () => {
    const typed = fromSaved(SAVED);
    expect(typed.withholding).toBe("");
    expect(typed.priorYearTax).toBe("0");
    expect(typed.mileageRate).toBe("0");
    expect(typed.priorYearAgi).toBe("-2500");
    // A typed zero QBI loss (the return showed none) stays zero, not "from the books".
    expect(typed.qbiLossCarryforward).toBe("0");
    expect(typed.paid).toEqual(["900", "", "900.25", ""]);
    expect(toSaved(typed)).toEqual(SAVED);
  });

  it("reads what a seller types: commas, dollar signs, blanks and half-typed text", () => {
    const s = toSaved({
      ...EMPTY,
      wages: "$52,000.50",
      priorYearTax: "",
      mileageRate: "",
      paid: ["1,200", "abc", "-5", " "],
    });
    expect(s.wages).toBe(52000.5);
    expect(s.priorYearTax).toBeNull();
    expect(s.mileageRate).toBeNull();
    expect(s.qbiLossCarryforward).toBeNull();
    expect(s.paid).toEqual([1200, 0, 0, 0]);
  });

  it("reads figures saved before the AGI box as no AGI typed", () => {
    const { priorYearAgi: _, ...old } = SAVED;
    expect(fromSaved(old).priorYearAgi).toBe("");
    expect(toSaved(fromSaved(old)).priorYearAgi).toBeNull();
  });

  it("reads figures saved before the health insurance and retirement boxes as none", () => {
    const { seHealthInsurance: _h, seRetirement: _r, ...old } = SAVED;
    const typed = fromSaved(old);
    expect(typed.seHealthInsurance).toBe("");
    expect(typed.seRetirement).toBe("");
    expect(toSaved(typed)).toMatchObject({ seHealthInsurance: 0, seRetirement: 0 });
    expect(fromSaved(SAVED).seHealthInsurance).toBe("6400.5");
    expect(toSaved({ ...EMPTY, seRetirement: "-50" }).seRetirement).toBe(0);
  });

  it("knows an untouched page", () => {
    expect(isEmpty(EMPTY)).toBe(true);
    expect(isEmpty({ ...EMPTY, wages: "1" })).toBe(false);
  });
});
