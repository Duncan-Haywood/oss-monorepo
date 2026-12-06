// Business startup costs (section 195), saved once per shop: the year the business began deducts up to
// $5,000 and each year amortizes the rest, as Part V rows on the worksheet; editors only, invisible to other
// shops, and in the shop's data export.
import { describe, expect, it } from "vitest";
import { api, json, setupTenant } from "./helpers";

type Line = { line: string; label: string; amountCents: number | null };
type Ws = { lines: Line[]; otherExpenses: Line[]; warnings: string[] };

const put = (as: string, orgId: string, body: unknown) =>
  api(`/api/orgs/${orgId}/reports/startup-costs`, { method: "PUT", as, json: body });
const worksheet = async (as: string, orgId: string, year: number) =>
  json<Ws>(await api(`/api/orgs/${orgId}/reports/schedule-c?year=${year}`, { as }));
const startupRows = (ws: Ws) =>
  ws.otherExpenses.filter((l) => /startup/.test(l.label)).map((l) => l.amountCents);

describe("startup costs (section 195)", () => {
  it("saves the total and the day it began, and the worksheet deducts and amortizes it", async () => {
    const { userId, orgId } = await setupTenant();
    const empty = await json<{ total: number | null; began: string | null }>(
      await api(`/api/orgs/${orgId}/reports/startup-costs`, { as: userId }),
    );
    expect(empty).toEqual({ total: null, began: null });
    expect(startupRows(await worksheet(userId, orgId, 2026))).toEqual([]);

    const saved = await put(userId, orgId, { total: 7200, began: "2026-04-15" });
    expect(saved.status).toBe(200);
    expect(await json(saved)).toEqual({ total: 7200, began: "2026-04-15" });

    const y1 = await worksheet(userId, orgId, 2026);
    expect(startupRows(y1)).toEqual([500_000, 11_000]);
    expect(y1.lines.find((l) => l.line === "27b")?.amountCents).toBe(511_000);
    expect(y1.warnings.join(" ")).toMatch(/Form 4562, Part VI/);
    expect(startupRows(await worksheet(userId, orgId, 2027))).toEqual([14_667]);
    expect(startupRows(await worksheet(userId, orgId, 2025))).toEqual([]);

    const exported = await (await api(`/api/orgs/${orgId}/export`, { as: userId })).text();
    expect(exported).toContain('"startupCosts"');

    await put(userId, orgId, { total: 908.97, began: "2026-04-15" });
    expect(startupRows(await worksheet(userId, orgId, 2026))).toEqual([90_897]);

    const del = await api(`/api/orgs/${orgId}/reports/startup-costs`, {
      method: "DELETE",
      as: userId,
    });
    expect(del.status).toBe(200);
    expect(
      (await api(`/api/orgs/${orgId}/reports/startup-costs`, { method: "DELETE", as: userId }))
        .status,
    ).toBe(404);
    expect(startupRows(await worksheet(userId, orgId, 2026))).toEqual([]);
  });

  it("refuses a negative total or a bad date", async () => {
    const { userId, orgId } = await setupTenant();
    expect((await put(userId, orgId, { total: -1, began: "2026-04-15" })).status).toBe(400);
    expect((await put(userId, orgId, { total: 10, began: "April 2026" })).status).toBe(400);
    expect((await put(userId, orgId, { total: 10, began: "2026-13-01" })).status).toBe(400);
    // A day the calendar does not have is refused like every other date field (schemas.ts isoDate).
    expect((await put(userId, orgId, { total: 10, began: "2026-02-31" })).status).toBe(400);
    expect((await put(userId, orgId, { total: 10, began: "0026-04-15" })).status).toBe(400);
    expect((await put(userId, orgId, { total: 10 })).status).toBe(400);
  });

  it("viewers can read but not save; another shop sees nothing", async () => {
    const viewer = await setupTenant("viewer");
    expect((await put(viewer.userId, viewer.orgId, { total: 1, began: "2026-01-01" })).status).toBe(
      403,
    );
    const a = await setupTenant();
    const b = await setupTenant();
    await put(a.userId, a.orgId, { total: 500, began: "2026-02-01" });
    for (const method of ["GET", "PUT", "DELETE"] as const) {
      const res = await api(`/api/orgs/${a.orgId}/reports/startup-costs`, {
        method,
        as: b.userId,
        ...(method === "PUT" ? { json: { total: 1, began: "2026-01-01" } } : {}),
      });
      expect(res.status, method).toBe(404);
    }
    expect(startupRows(await worksheet(b.userId, b.orgId, 2026))).toEqual([]);
    expect(startupRows(await worksheet(a.userId, a.orgId, 2026))).toEqual([50_000]);
  });
});
