// More than one vehicle in a tax year: entries per vehicle (`?vehicle=N`), trips tagged to a vehicle (typed or
// imported), Part IV on the form for vehicle 1 and a statement for the rest in the worksheet, CSV, PDF and
// mileage log. A shop that never names a vehicle sees what it always did.
import { describe, expect, it } from "vitest";
import { api, json, setupTenant } from "./helpers";

type Part = {
  vehicle: number;
  name: string | null;
  lines: { line: string; value: string | null }[];
};
type Ws = {
  businessMiles: number;
  partIV: Part;
  partIVStatement: Part[];
  vehicles: { vehicle: number; name: string | null }[];
  vehicle: { vehicle: number } | null;
  warnings: string[];
};
const line = (p: Part | undefined, n: string) => p?.lines.find((l) => l.line === n)?.value;

describe("vehicles (Schedule C Part IV, more than one)", () => {
  it("splits trips by vehicle: form for vehicle 1, statement for vehicle 2", async () => {
    const { userId, orgId } = await setupTenant();
    const base = `/api/orgs/${orgId}`;
    const trip = (body: Record<string, unknown>) =>
      api(`${base}/mileage`, { method: "POST", as: userId, json: body });
    expect(
      (await trip({ date: "2026-03-02", purpose: "Estate sale", miles: 40, roundTrip: true }))
        .status,
    ).toBe(201);
    expect(
      (await trip({ date: "2026-04-10", purpose: "Pallet pickup", miles: 55.5, vehicle: 2 }))
        .status,
    ).toBe(201);
    const imported = await api(`${base}/mileage/import`, {
      method: "POST",
      as: userId,
      json: {
        fileName: "van.csv",
        vehicle: 2,
        trips: [{ date: "2026-05-01", purpose: "Auction", milesTenths: 120 }],
      },
    });
    expect(imported.status).toBe(201);

    const put = (vehicle: number, body: unknown) =>
      api(`${base}/reports/vehicle/2026?vehicle=${vehicle}`, {
        method: "PUT",
        as: userId,
        json: body,
      });
    expect((await put(1, { name: "Civic", totalMiles: 9000, commuteMiles: 0 })).status).toBe(200);
    const two = await put(2, {
      name: "  Transit ",
      placedInService: "2026-04-01",
      totalMiles: 3000,
    });
    expect(two.status).toBe(200);
    const twoBody = await json<{ vehicle: { name: string }; vehicles: unknown[] }>(two);
    expect(twoBody.vehicle.name).toBe("Transit");
    expect(twoBody.vehicles).toHaveLength(2);

    const ws = await json<Ws>(await api(`${base}/reports/schedule-c?year=2026`, { as: userId }));
    expect(ws.businessMiles).toBe(147.5); // 80 + 55.5 + 12: line 9 counts every vehicle
    expect(ws.partIV.vehicle).toBe(1);
    expect(line(ws.partIV, "44a")).toBe("80.0");
    expect(line(ws.partIV, "44c")).toBe("8920.0");
    expect(ws.partIVStatement.map((p) => [p.vehicle, p.name])).toEqual([[2, "Transit"]]);
    expect(line(ws.partIVStatement[0], "44a")).toBe("67.5");
    expect(line(ws.partIVStatement[0], "43")).toBe("04/01/2026");
    expect(ws.vehicle?.vehicle).toBe(1);
    expect(ws.warnings.join(" ")).toMatch(/Part IV, Vehicle 2 \(Transit\): lines? 44b/);

    const csv = await (
      await api(`${base}/reports/schedule-c.csv?year=2026`, { as: userId })
    ).text();
    expect(csv).toMatch(/IV,44a,Business miles,80\.0/);
    expect(csv).toMatch(/IV statement,44a,Vehicle 2 \(Transit\): Business miles,67\.5/);
    const pdf = await api(`${base}/reports/schedule-c.pdf?year=2026`, { as: userId });
    expect(pdf.status).toBe(200);
    const log = await (
      await api(`${base}/reports/mileage-log.csv?year=2026`, { as: userId })
    ).text();
    expect(log).toMatch(/Vehicle 1 80\.0, Vehicle 2 67\.5/);

    const list = await json<{ items: { vehicle: number }[] }>(
      await api(`${base}/mileage?from=2026-01-01&to=2026-12-31`, { as: userId }),
    );
    expect(list.items.map((t) => t.vehicle).sort()).toEqual([1, 2, 2]);

    // Removing vehicle 2's entry keeps its trips (and their statement part, now blank).
    expect(
      (await api(`${base}/reports/vehicle/2026?vehicle=2`, { method: "DELETE", as: userId }))
        .status,
    ).toBe(200);
    const after = await json<Ws>(await api(`${base}/reports/schedule-c?year=2026`, { as: userId }));
    expect(after.vehicles.map((v) => v.vehicle)).toEqual([1]);
    expect(line(after.partIVStatement[0], "44a")).toBe("67.5");
    expect(line(after.partIVStatement[0], "43")).toBeNull();
  });

  it("refuses a vehicle number outside 1 to 5", async () => {
    const { userId, orgId } = await setupTenant();
    const base = `/api/orgs/${orgId}`;
    expect(
      (
        await api(`${base}/mileage`, {
          method: "POST",
          as: userId,
          json: { date: "2026-03-02", purpose: "Thrift run", miles: 4, vehicle: 6 },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await api(`${base}/reports/vehicle/2026?vehicle=0`, {
          method: "PUT",
          as: userId,
          json: { commuteMiles: 1 },
        })
      ).status,
    ).toBe(400);
  });

  it("sends the vehicles to Form 4562 Part V when this year's equipment needs Form 4562", async () => {
    // Instructions for Schedule C, line 9: Part IV only for a seller not required to file Form 4562.
    const { userId, orgId } = await setupTenant();
    const base = `/api/orgs/${orgId}`;
    expect(
      (
        await api(`${base}/mileage`, {
          method: "POST",
          as: userId,
          json: { date: "2026-03-02", purpose: "Estate sale", miles: 40 },
        })
      ).status,
    ).toBe(201);
    const first = await json<Ws>(await api(`${base}/reports/schedule-c?year=2026`, { as: userId }));
    expect(first.warnings.join(" ")).not.toMatch(/Form 4562 Part V/);

    const r = await api(`${base}/expenses`, {
      method: "POST",
      as: userId,
      json: { date: "2026-02-10", category: "equipment", amountCents: 400_000, vendor: "Camera" },
    });
    const { id } = await json<{ id: string }>(r);
    expect(
      (
        await api(`${base}/expenses/${id}/depreciation`, {
          method: "PATCH",
          as: userId,
          json: { method: "bonus", recoveryYears: 5, businessUsePct: 100 },
        })
      ).status,
    ).toBe(200);
    const ws = await json<Ws & { partIVForm4562: string[] }>(
      await api(`${base}/reports/schedule-c?year=2026`, { as: userId }),
    );
    expect(ws.partIVForm4562).toEqual([
      "depreciation on 1 piece of equipment placed in service in 2026",
    ]);
    expect(ws.warnings.join(" ")).toMatch(/the vehicle on Form 4562 Part V instead/);
  });

  it("puts the instructions' sentence above the statement in the CSV", async () => {
    const { userId, orgId } = await setupTenant();
    const base = `/api/orgs/${orgId}`;
    for (const vehicle of [1, 2]) {
      await api(`${base}/mileage`, {
        method: "POST",
        as: userId,
        json: { date: "2026-03-02", purpose: "Pickup", miles: 10, vehicle },
      });
    }
    const csv = await (
      await api(`${base}/reports/schedule-c.csv?year=2026`, { as: userId })
    ).text();
    expect(csv).toMatch(/IV statement,,Where it goes,,"The Instructions for Schedule C \(line 9\)/);
  });
});
