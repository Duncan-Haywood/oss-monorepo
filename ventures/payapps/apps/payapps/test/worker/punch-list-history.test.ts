// Punch list changes in the job history through the HTTP API on a local D1: an item added, a
// pasted list, fixed, accepted, disputed, an edit and a delete each leave a row; the sample job none.
import type { ProjectDto, PunchItemDto } from "@shared/api/types";
import { describe, expect, it } from "vitest";
import { api, call, setupTenant } from "./helpers";

async function job() {
  const { orgId, userId: as } = await setupTenant("owner");
  const created = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      name: "Riverside Clinic",
      gcName: "Harbor Builders",
      originalContractSumCents: 5_000_000,
    },
  });
  return { as, base: `/api/orgs/${orgId}/projects/${created.id}` };
}

describe("punch list job history", () => {
  it("records each punch item change as a sentence in the history CSV", async () => {
    const { as, base } = await job();
    const item = await call<PunchItemDto>(`${base}/punch-list`, {
      method: "POST",
      as,
      expect: 201,
      json: { description: "Scuffed door frame", location: "Room 104", source: "gc" },
    });
    await call(`${base}/punch-list/bulk`, {
      method: "POST",
      as,
      expect: 201,
      json: { items: [{ description: "Touch up paint" }, { description: "Caulk sink" }] },
    });
    const path = `${base}/punch-list/${item.id}`;
    await call(path, {
      method: "PATCH",
      as,
      json: { completedOn: "2026-01-05", completedBy: "Luis" },
    });
    await call(path, {
      method: "PATCH",
      as,
      json: { acceptedOn: "2026-01-06", acceptedBy: "Dana Ortiz" },
    });
    await call(path, { method: "PATCH", as, json: { location: "Room 105" } });
    const other = (await call<{ items: PunchItemDto[] }>(`${base}/punch-list`, { as })).items[1];
    await call(`${base}/punch-list/${other?.id}`, {
      method: "PATCH",
      as,
      json: { disputeNote: "Painter's damage" },
    });
    await call(`${base}/punch-list/${other?.id}`, { method: "DELETE", as });

    const csv = await (await api(`${base}/history.csv`, { as })).text();
    for (const line of [
      "Punch item P-001 added (Room 104): Scuffed door frame",
      "Punch list: 2 items added at once (P-002 to P-003)",
      "Punch item P-001: marked fixed on 2026-01-05, by Luis",
      "Punch item P-001: accepted by the GC on 2026-01-06, by Dana Ortiz",
      "Punch item P-001 changed: location",
      "Punch item P-002: marked not ours: Painter's damage",
      "Punch item P-002 deleted: Touch up paint",
    ]) {
      expect(csv).toContain(line);
    }
  });
});
