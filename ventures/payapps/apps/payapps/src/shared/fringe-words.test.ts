import { describe, expect, it } from "vitest";
import { guessFringeCategory } from "./ca-ecpr";
import { PENSION_PLAN_WORDS } from "./fringe-words";
import { guessFringeKind } from "./il-ctp";
import { njPlanKind } from "./nj-cpr";
import { guessSupplementType } from "./ny-cpr";
import { guessWaBenefitType } from "./wa-cpr";

// Every state's guess of a fringe plan's type: a union local's number is not a 401(k).
const guessers: [string, (s: string) => string, string][] = [
  ["WA", guessWaBenefitType, "pension"],
  ["CA", guessFringeCategory, "pension"],
  ["NY", guessSupplementType, "Pension"],
  ["NJ", njPlanKind, "pension"],
  ["IL", guessFringeKind, "pension"],
];

describe("fringe plan guesses across state exports", () => {
  for (const [state, guess, pension] of guessers) {
    it(`${state}: 401(k) is a pension, Local 401 is not`, () => {
      expect(guess("401(k) plan")).toBe(pension);
      expect(guess("Company 401k match")).toBe(pension);
      expect(guess("NEBF Pension")).toBe(pension);
      expect(guess("IBEW Local 401 Training Trust")).not.toBe(pension);
      expect(guess("UA Local 1401 Apprenticeship Fund")).not.toBe(pension);
      expect(guess("Laborers Local 401 Health and Welfare")).not.toBe(pension);
    });
  }

  it("the shared words", () => {
    expect(PENSION_PLAN_WORDS.test("solo 401 (k)")).toBe(true);
    expect(PENSION_PLAN_WORDS.test("local 401 vacation")).toBe(false);
  });
});
