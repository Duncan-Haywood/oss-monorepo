import { describe, expect, it } from "vitest";
import { federalHolidays } from "./federal-holidays";

describe("federalHolidays", () => {
  it("lists 2026's eleven on the days they are observed", () => {
    expect(federalHolidays(2026).map((h) => h.on)).toEqual([
      "2026-01-01",
      "2026-01-19",
      "2026-02-16",
      "2026-05-25",
      "2026-06-19",
      "2026-07-03", // July 4th is a Saturday
      "2026-09-07",
      "2026-10-12",
      "2026-11-11",
      "2026-11-26",
      "2026-12-25",
    ]);
  });

  it("puts a Saturday New Year's Day in the year before", () => {
    expect(federalHolidays(2027).at(-1)).toEqual({ on: "2027-12-31", name: "New Year's Day" });
    expect(federalHolidays(2028)[0]?.name).not.toBe("New Year's Day");
  });
});
