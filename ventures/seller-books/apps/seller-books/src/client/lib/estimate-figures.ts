// The estimated-tax page's own figures: as typed (strings, so a half-typed "1,2" survives) and as the
// settings API stores them (dollars). Shared by the page and its unit test.
import type { Filing } from "@shared/estimated-tax";

export type { Filing };

export interface Inputs {
  filing: Filing;
  wages: string;
  otherIncome: string;
  withholding: string;
  priorYearTax: string;
  priorAgiOver150k: boolean;
  /** Last year's AGI as typed; when filled it decides the 110% rule and the checkbox is not shown. */
  priorYearAgi: string;
  mileageRate: string;
  paid: [string, string, string, string];
}

export const EMPTY: Inputs = {
  filing: "single",
  wages: "",
  otherIncome: "",
  withholding: "",
  priorYearTax: "",
  priorAgiOver150k: false,
  priorYearAgi: "",
  mileageRate: "",
  paid: ["", "", "", ""],
};

export const num = (s: string) => {
  const v = Number(s.replace(/[$,\s]/g, ""));
  return s.trim() && Number.isFinite(v) ? v : null;
};

/** The figures as the settings API carries them (dollars; `paid` one per due date). */
export interface Saved {
  filing: Filing;
  wages: number;
  otherIncome: number;
  withholding: number;
  priorYearTax: number | null;
  priorAgiOver150k: boolean;
  /** Absent in figures saved before the AGI box existed. */
  priorYearAgi?: number | null;
  mileageRate: number | null;
  paid: [number, number, number, number];
}

const text = (n: number | null) => (n == null || n === 0 ? "" : String(n));

export function fromSaved(s: Saved): Inputs {
  return {
    filing: s.filing,
    wages: text(s.wages),
    otherIncome: text(s.otherIncome),
    withholding: text(s.withholding),
    priorYearTax: s.priorYearTax == null ? "" : String(s.priorYearTax),
    priorAgiOver150k: s.priorAgiOver150k,
    priorYearAgi: s.priorYearAgi == null ? "" : String(s.priorYearAgi),
    mileageRate: s.mileageRate == null ? "" : String(s.mileageRate),
    paid: s.paid.map(text) as Inputs["paid"],
  };
}

export function toSaved(i: Inputs): Saved {
  return {
    filing: i.filing,
    wages: num(i.wages) ?? 0,
    otherIncome: num(i.otherIncome) ?? 0,
    withholding: num(i.withholding) ?? 0,
    priorYearTax: num(i.priorYearTax),
    priorAgiOver150k: i.priorAgiOver150k,
    priorYearAgi: num(i.priorYearAgi),
    mileageRate: num(i.mileageRate),
    paid: i.paid.map((p) => Math.max(0, num(p) ?? 0)) as Saved["paid"],
  };
}

export const isEmpty = (i: Inputs) => JSON.stringify(i) === JSON.stringify(EMPTY);
