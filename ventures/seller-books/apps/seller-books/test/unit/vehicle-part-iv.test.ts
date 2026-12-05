// Schedule C Part IV from the mileage log and the seller's vehicle entry (services/books/vehicle.ts).
import { describe, expect, it } from "vitest";
import {
  buildPartIV,
  odometerMiles,
  type VehicleInput,
} from "../../src/worker/services/books/vehicle";

const blank: VehicleInput = {
  placedInService: null,
  odometerStart: null,
  odometerEnd: null,
  totalMiles: null,
  commuteMiles: null,
  offDutyPersonalUse: null,
  anotherVehicle: null,
  evidence: null,
  evidenceWritten: null,
};
const full: VehicleInput = {
  placedInService: "2026-02-15",
  odometerStart: 41_200,
  odometerEnd: 53_700.5,
  totalMiles: null,
  commuteMiles: 0,
  offDutyPersonalUse: true,
  anotherVehicle: false,
  evidence: true,
  evidenceWritten: true,
};
const log = { businessMiles: 2_310.4, trips: 87, firstTrip: "2026-03-02" };
const value = (p: ReturnType<typeof buildPartIV>, line: string) =>
  p.lines.find((l) => l.line === line)?.value;

describe("Schedule C Part IV", () => {
  it("fills every line from a complete entry, 44c from the odometer", () => {
    const p = buildPartIV(2026, full, log);
    expect(p.lines.map((l) => [l.line, l.value])).toEqual([
      ["43", "02/15/2026"],
      ["44a", "2310.4"],
      ["44b", "0.0"],
      ["44c", "10190.1"], // 12,500.5 - 2,310.4 - 0
      ["45", "Yes"],
      ["46", "No"],
      ["47a", "Yes"],
      ["47b", "Yes"],
    ]);
    expect(p.totalSource).toBe("odometer");
    expect(p.warnings).toEqual([]);
  });

  it("with no entry, keeps line 44a and says what is left", () => {
    const p = buildPartIV(2026, null, log);
    expect(value(p, "44a")).toBe("2310.4");
    expect(value(p, "43")).toBeNull();
    expect(value(p, "44c")).toBeNull();
    expect(p.warnings.join(" ")).toMatch(/only line 44a/);
    // No miles and no entry: nothing to warn about.
    expect(
      buildPartIV(2026, null, { businessMiles: 0, trips: 0, firstTrip: null }).warnings,
    ).toEqual([]);
  });

  it("names the blank lines of a partial entry; 47b only after a Yes on 47a", () => {
    const p = buildPartIV(2026, { ...blank, totalMiles: 9000, evidence: true }, log);
    expect(p.warnings.join(" ")).toMatch(/lines 43, 44b, 45, 46, 47b still blank/);
    expect(value(p, "44c")).toBe("6689.6");
    expect(p.lines.find((l) => l.line === "44c")?.note).toMatch(/no commuting miles entered/);
    const no = buildPartIV(2026, { ...full, evidence: false, evidenceWritten: true }, log);
    expect(value(no, "47b")).toBeNull();
    expect(no.warnings.join(" ")).toMatch(
      /47a is answered "No", but this shop has 87 business trips/,
    );
  });

  it("a typed total wins over the odometer, with a note when they differ", () => {
    const p = buildPartIV(2026, { ...full, totalMiles: 12_000 }, log);
    expect(p.totalSource).toBe("typed");
    expect(value(p, "44c")).toBe("9689.6");
    expect(p.warnings.join(" ")).toMatch(/differs from the odometer readings, which give 12500\.5/);
  });

  it("refuses to fill 44c when business and commuting miles exceed the total", () => {
    const p = buildPartIV(
      2026,
      { ...full, odometerEnd: null, totalMiles: 2_000, commuteMiles: 100 },
      log,
    );
    expect(value(p, "44c")).toBeNull();
    expect(p.warnings.join(" ")).toMatch(/are more than the 2000\.0 miles/);
  });

  it("checks line 43 against the year and the first logged trip", () => {
    expect(
      buildPartIV(2026, { ...full, placedInService: "2027-01-05" }, log).warnings.join(" "),
    ).toMatch(/after 2026/);
    expect(
      buildPartIV(2026, { ...full, placedInService: "2026-04-01" }, log).warnings.join(" "),
    ).toMatch(/first business trip in 2026 is logged on 2026-03-02/);
    const earlier = buildPartIV(2026, { ...full, placedInService: "2023-06-01" }, log);
    expect(earlier.warnings).toEqual([]);
    expect(earlier.lines[0]?.note).toMatch(/first year the car is used in the business/);
  });

  it("odometer miles: missing or backwards readings give none", () => {
    expect(odometerMiles({ odometerStart: 10, odometerEnd: 25.25 })).toBe(15.3);
    expect(odometerMiles({ odometerStart: 10, odometerEnd: null })).toBeNull();
    expect(odometerMiles({ odometerStart: 30, odometerEnd: 10 })).toBeNull();
    expect(buildPartIV(2026, { ...full, odometerStart: 60_000 }, log).warnings.join(" ")).toMatch(
      /lower than the one at the start/,
    );
  });
});
