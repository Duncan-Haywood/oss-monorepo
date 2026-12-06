// More than one vehicle in a year: Part IV for each, the first on the form and the rest on the statement
// (services/books/vehicle.ts, buildPartIVs), and the mileage log's Vehicle column (year-end.ts).
import { describe, expect, it } from "vitest";
import {
  buildPartIVs,
  type VehicleEntry,
  vehicleLabel,
} from "../../src/worker/services/books/vehicle";
import { mileageLog } from "../../src/worker/services/books/year-end";

const entry = (vehicle: number, over: Partial<VehicleEntry> = {}): VehicleEntry => ({
  vehicle,
  name: null,
  placedInService: "2026-01-02",
  odometerStart: null,
  odometerEnd: null,
  totalMiles: 10_000,
  commuteMiles: 0,
  offDutyPersonalUse: true,
  anotherVehicle: true,
  evidence: true,
  evidenceWritten: true,
  ...over,
});
const v44 = (p: { lines: { line: string; value: string | null }[] }, line: string) =>
  p.lines.find((l) => l.line === line)?.value;

describe("buildPartIVs", () => {
  it("is vehicle 1 alone, blank, with no trips and no entries", () => {
    const [only, ...rest] = buildPartIVs(2026, [], []);
    expect(rest).toEqual([]);
    expect(only?.vehicle).toBe(1);
    expect(v44(only!, "44a")).toBe("0.0");
    expect(only?.warnings).toEqual([]);
  });

  it("keeps one vehicle's lines and warnings exactly as before", () => {
    const [p] = buildPartIVs(
      2026,
      [entry(1)],
      [
        { date: "2026-03-01", miles: 12.5, vehicle: 1 },
        { date: "2026-04-01", miles: 30, vehicle: 1 },
      ],
    );
    expect(v44(p!, "44a")).toBe("42.5");
    expect(v44(p!, "44c")).toBe("9957.5");
    expect(p!.lines.find((l) => l.line === "44a")?.note).toBe("From the mileage log: 2 trips.");
  });

  it("splits business miles by vehicle and names each in its warnings", () => {
    const parts = buildPartIVs(
      2026,
      [entry(1, { name: "Civic" }), entry(2, { name: "Transit", totalMiles: 50 })],
      [
        { date: "2026-03-01", miles: 20, vehicle: 1 },
        { date: "2026-03-02", miles: 80, vehicle: 2 },
        { date: "2026-03-03", miles: 15.5, vehicle: 2 },
      ],
    );
    expect(parts.map((p) => [p.vehicle, p.name, p.businessMiles, p.trips])).toEqual([
      [1, "Civic", 20, 1],
      [2, "Transit", 95.5, 2],
    ]);
    expect(v44(parts[0]!, "44c")).toBe("9980.0");
    expect(parts[1]!.lines.find((l) => l.line === "44a")?.note).toMatch(
      /2 trips\. Vehicle 2 \(Transit\) only\./,
    );
    // 95.5 business miles in a vehicle driven 50 in all: the warning names that vehicle, not the other.
    expect(parts[0]!.warnings).toEqual([]);
    expect(parts[1]!.warnings).toHaveLength(1);
    expect(parts[1]!.warnings[0]).toMatch(/^Part IV, Vehicle 2 \(Transit\): 95\.5 business miles/);
  });

  it("gives a vehicle with trips and no entry its own blank part and its own nudge", () => {
    const parts = buildPartIVs(
      2026,
      [entry(1)],
      [
        { date: "2026-03-01", miles: 20, vehicle: 1 },
        { date: "2026-05-01", miles: 7, vehicle: 3 },
      ],
    );
    expect(parts.map((p) => p.vehicle)).toEqual([1, 3]);
    expect(parts[1]!.warnings.join(" ")).toMatch(/^Part IV, Vehicle 3: only line 44a/);
    expect(v44(parts[1]!, "43")).toBeNull();
  });

  it("checks line 43 against each vehicle's own first trip", () => {
    const parts = buildPartIVs(
      2026,
      [entry(1, { placedInService: "2026-01-02" }), entry(2, { placedInService: "2026-06-01" })],
      [
        { date: "2026-02-01", miles: 5, vehicle: 1 }, // before vehicle 2 went into service: fine
        { date: "2026-07-01", miles: 5, vehicle: 2 },
      ],
    );
    expect(parts.flatMap((p) => p.warnings)).toEqual([]);
  });

  it("labels a vehicle by number, with its name when it has one", () => {
    expect(vehicleLabel(2, null)).toBe("Vehicle 2");
    expect(vehicleLabel(2, "Transit")).toBe("Vehicle 2 (Transit)");
  });
});

describe("mileage log with more than one vehicle", () => {
  const trip = (date: string, milesTenths: number, vehicle?: number) => ({
    date,
    purpose: "Sourcing",
    startPlace: null,
    endPlace: null,
    milesTenths,
    roundTrip: false,
    ...(vehicle ? { vehicle } : {}),
  });

  it("is unchanged for one vehicle", () => {
    const one = mileageLog(2026, [trip("2026-03-01", 100), trip("2026-03-02", 50, 1)], 70);
    expect(one.rows[3]).not.toContain("Vehicle");
    expect(one.rows.flat().join(" ")).toMatch(/business miles on the 2026 worksheet \(Part IV/);
  });

  it("adds a Vehicle column and each vehicle's miles", () => {
    const log = mileageLog(
      2026,
      [trip("2026-03-01", 100, 1), trip("2026-03-02", 255, 2), trip("2026-03-03", 50, 2)],
      70,
    );
    expect(log.rows[3]?.at(-1)).toBe("Vehicle");
    expect(log.rows[4]?.at(-1)).toBe("Vehicle 1");
    expect(log.rows[5]?.at(-1)).toBe("Vehicle 2");
    expect(log.miles).toBe(40.5);
    expect(log.rows.flat().join(" ")).toMatch(/Vehicle 1 10\.0, Vehicle 2 30\.5\./);
  });
});
