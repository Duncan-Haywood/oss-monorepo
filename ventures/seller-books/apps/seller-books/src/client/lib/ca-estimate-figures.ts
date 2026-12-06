// The California card's figures on the estimated-tax page (routes/ca-estimate-card.tsx): as typed (strings,
// so a half-typed "1,2" survives) and as `/reports/estimated-tax/california/:year` stores them (dollars).
// Shared by the card and its unit test.
import { num } from "./estimate-figures";

export interface CaInputs {
  on: boolean;
  caAgi: string;
  itemized: string;
  dependents: string;
  extraPersonal: string;
  priorYearTax: string;
  priorYearAgi: string;
  withholding: string;
  paid: [string, string, string, string];
}

export const CA_EMPTY: CaInputs = {
  on: false,
  caAgi: "",
  itemized: "",
  dependents: "",
  extraPersonal: "",
  priorYearTax: "",
  priorYearAgi: "",
  withholding: "",
  paid: ["", "", "", ""],
};

/** As the API carries them. */
export interface CaSaved {
  resident: boolean;
  caAgi: number | null;
  itemized: number | null;
  dependents: number;
  extraPersonal: number;
  priorYearTax: number | null;
  priorYearAgi: number | null;
  withholding: number;
  paid: [number, number, number, number];
}

/** A count box: whole, from 0 up to `max`; blank or unreadable is 0. */
export const countOf = (s: string, max = 20) => {
  const n = num(s);
  return n == null ? 0 : Math.max(0, Math.min(max, Math.floor(n)));
};

const money = (s: string) => num(s);
const atLeast0 = (s: string) => {
  const v = num(s);
  return v == null ? null : Math.max(0, v);
};

export function caToSaved(i: CaInputs): CaSaved {
  return {
    resident: i.on,
    caAgi: money(i.caAgi),
    itemized: atLeast0(i.itemized),
    dependents: countOf(i.dependents),
    // Two filers, each blind and 65 or older: four at most.
    extraPersonal: countOf(i.extraPersonal, 4),
    priorYearTax: atLeast0(i.priorYearTax),
    priorYearAgi: money(i.priorYearAgi),
    withholding: atLeast0(i.withholding) ?? 0,
    paid: i.paid.map((p) => atLeast0(p) ?? 0) as CaSaved["paid"],
  };
}

const text = (v: number | null) => (v == null ? "" : String(v));
// A zero that only means "nothing typed" comes back as a blank box.
const blankZero = (v: number) => (v === 0 ? "" : String(v));

export function caFromSaved(s: CaSaved): CaInputs {
  return {
    on: s.resident,
    caAgi: text(s.caAgi),
    itemized: text(s.itemized),
    dependents: blankZero(s.dependents),
    extraPersonal: blankZero(s.extraPersonal),
    priorYearTax: text(s.priorYearTax),
    priorYearAgi: text(s.priorYearAgi),
    withholding: blankZero(s.withholding),
    paid: s.paid.map(blankZero) as CaInputs["paid"],
  };
}

/** Nothing typed and the box unticked: nothing worth moving from the browser to the shop. */
export const caIsEmpty = (i: CaInputs) =>
  !i.on &&
  [
    i.caAgi,
    i.itemized,
    i.dependents,
    i.extraPersonal,
    i.priorYearTax,
    i.priorYearAgi,
    i.withholding,
    ...i.paid,
  ].every((v) => v.trim() === "");
