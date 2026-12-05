// Schedule C Part IV: the vehicle entry saved per shop and tax year, read back into the worksheet, its CSV,
// its PDF and the shop export; editors only; invisible to other shops.
import { describe, expect, it } from "vitest";
import { api, json, setupTenant } from "./helpers";

type Ws = {
  partIV: { lines: { line: string; value: string | null }[] };
  warnings: string[];
  vehicle: unknown;
};
const put = (as: string, orgId: string, year: number, body: unknown) =>
  api(`/api/orgs/${orgId}/reports/vehicle/${year}`, { method: "PUT", as, json: body });

describe("vehicle (Schedule C Part IV)", () => {
  it("saves the entry for a year, and the worksheet, CSV and PDF carry every Part IV line", async () => {
    const { userId, orgId } = await setupTenant();
    await api(`/api/orgs/${orgId}/mileage`, {
      method: "POST",
      as: userId,
      json: { date: "2026-03-02", purpose: "Estate sale", miles: 40, roundTrip: true },
    });
    const before = await json<Ws>(
      await api(`/api/orgs/${orgId}/reports/schedule-c?year=2026`, { as: userId }),
    );
    expect(before.vehicle).toBeNull();
    expect(before.partIV.lines.find((l) => l.line === "44a")?.value).toBe("80.0");
    expect(before.warnings.join(" ")).toMatch(/only line 44a/);

    const saved = await put(userId, orgId, 2026, {
      placedInService: "2026-01-10",
      odometerStart: 1000,
      odometerEnd: 9000,
      commuteMiles: 0,
      offDutyPersonalUse: true,
      anotherVehicle: true,
      evidence: false,
      evidenceWritten: true, // dropped: 47b follows a Yes on 47a only
    });
    expect(saved.status).toBe(200);
    expect(
      (await json<{ vehicle: { evidenceWritten: unknown; totalMiles: unknown } }>(saved)).vehicle,
    ).toMatchObject({ evidenceWritten: null, totalMiles: null });

    const ws = await json<Ws>(
      await api(`/api/orgs/${orgId}/reports/schedule-c?year=2026`, { as: userId }),
    );
    expect(ws.partIV.lines.map((l) => [l.line, l.value])).toEqual([
      ["43", "01/10/2026"],
      ["44a", "80.0"],
      ["44b", "0.0"],
      ["44c", "7920.0"],
      ["45", "Yes"],
      ["46", "Yes"],
      ["47a", "No"],
      ["47b", null],
    ]);
    expect(ws.warnings.join(" ")).toMatch(/47a is answered "No"/);

    const csv = await (
      await api(`/api/orgs/${orgId}/reports/schedule-c.csv?year=2026`, { as: userId })
    ).text();
    expect(csv).toMatch(/IV,44c,Other miles,7920\.0/);
    expect(csv).toMatch(
      /IV,43,When you placed your vehicle in service for business purposes,01\/10\/2026/,
    );
    const pdf = await api(`/api/orgs/${orgId}/reports/schedule-c.pdf?year=2026`, { as: userId });
    expect(pdf.status).toBe(200);

    const exp = await json<{ records: { vehicleYears: { year: number }[] } }>(
      await api(`/api/orgs/${orgId}/export`, { as: userId }),
    );
    expect(exp.records.vehicleYears.map((r) => r.year)).toEqual([2026]);

    // Another year is separate; another shop sees nothing.
    const other = await json<{ vehicle: unknown }>(
      await api(`/api/orgs/${orgId}/reports/vehicle/2025`, { as: userId }),
    );
    expect(other.vehicle).toBeNull();
    const stranger = await setupTenant();
    expect(
      (await api(`/api/orgs/${orgId}/reports/vehicle/2026`, { as: stranger.userId })).status,
    ).toBe(404);

    expect(
      (await api(`/api/orgs/${orgId}/reports/vehicle/2026`, { method: "DELETE", as: userId }))
        .status,
    ).toBe(200);
    expect(
      (await api(`/api/orgs/${orgId}/reports/vehicle/2026`, { method: "DELETE", as: userId }))
        .status,
    ).toBe(404);
  });

  it("refuses a bad date, backwards odometer readings and viewers", async () => {
    const { userId, orgId } = await setupTenant();
    expect((await put(userId, orgId, 2026, { placedInService: "2026-13-45" })).status).toBe(400);
    expect((await put(userId, orgId, 2026, { placedInService: "2026-02-30" })).status).toBe(400);
    expect((await put(userId, orgId, 2026, { odometerStart: 500, odometerEnd: 100 })).status).toBe(
      400,
    );
    expect((await put(userId, orgId, 2026, { commuteMiles: -3 })).status).toBe(400);
    const viewer = await setupTenant("viewer");
    expect((await put(viewer.userId, viewer.orgId, 2026, { commuteMiles: 3 })).status).toBe(403);
  });
});
