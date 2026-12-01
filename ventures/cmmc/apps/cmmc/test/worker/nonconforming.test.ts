// Nonconforming parts (ISO 9001 8.7): the NCR log through the API. Logging, disposition, re-inspection
// and closing, a corrective action raised from an NCR, the management review's nonconformities input
// counting the log, the CSV, the plan gate, roles and tenants.
import { describe, expect, it } from "vitest";
import { addToOrg, api, createTestUser, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;
const path = (t: Tenant, p: string) => `/api/orgs/${t.orgId}${p}`;

async function json<T>(res: Response | Promise<Response>, status = 200): Promise<T> {
  const r = await res;
  expect(r.status, await r.clone().text()).toBe(status);
  return (await r.json()) as T;
}

const day = (offsetDays: number) =>
  new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);

interface Ncr {
  id: string;
  ref: string;
  status: string;
  reminders: string[];
  correctiveActionRef: string;
  closedOn: string | null;
}

const body = (over: Record<string, unknown> = {}) => ({
  foundOn: day(-3),
  source: "in_process",
  partNumber: "BRKT-114",
  partRev: "C",
  jobRef: "J5512",
  quantity: 6,
  description: "Bore Ø12.00 +0.02/-0 measured 11.97",
  containment: "Tagged red",
  ...over,
});
const create = (t: Tenant, b: unknown, as = t.userId) =>
  api(path(t, "/ncrs"), { method: "POST", as, json: b });
const patch = (t: Tenant, id: string, b: unknown, as = t.userId) =>
  api(path(t, `/ncrs/${id}`), { method: "PATCH", as, json: b });
const list = (t: Tenant, as = t.userId) =>
  json<{ items: Ncr[]; repeats: { part: string; ncrs: number }[] }>(api(path(t, "/ncrs"), { as }));

describe("nonconforming parts", () => {
  it("logs, dispositions, re-inspects and closes an NCR", async () => {
    const t = await setupTenant();
    const n = await json<Ncr>(create(t, body()), 201);
    expect(n.ref).toBe("NCR-0001");
    expect(n.status).toBe("awaiting_disposition");

    // Closing without a disposition is refused.
    expect((await patch(t, n.id, { closedOn: day(0) })).status).toBe(400);
    const reworked = await json<Ncr>(
      patch(t, n.id, { disposition: "rework", dispositionBy: "QA", dispositionOn: day(-2) }),
    );
    expect(reworked.status).toBe("awaiting_reinspection");
    expect((await patch(t, n.id, { closedOn: day(0) })).status).toBe(400);
    await json(patch(t, n.id, { reinspectedOn: day(-1), reinspectedBy: "Lee" }));
    const closed = await json<Ncr>(patch(t, n.id, { closedOn: day(0) }));
    expect(closed.status).toBe("closed");

    // Closed is kept as closed: only a reopen gets through, and it cannot be deleted.
    expect((await patch(t, n.id, { quantity: 7 })).status).toBe(409);
    expect((await api(path(t, `/ncrs/${n.id}`), { method: "DELETE", as: t.userId })).status).toBe(
      409,
    );
    const reopened = await json<Ncr>(patch(t, n.id, { closedOn: null, quantity: 7 }));
    expect(reopened.status).toBe("ready_to_close");

    // Numbers keep counting.
    expect((await json<Ncr>(create(t, body()), 201)).ref).toBe("NCR-0002");
  });

  it("raises one corrective action from an NCR and the review counts the log", async () => {
    const t = await setupTenant();
    const n = await json<Ncr>(create(t, body({ source: "customer_return", quantity: 2 })), 201);
    expect(n.reminders.some((r) => r.includes("corrective action"))).toBe(true);
    await json(create(t, body({ quantity: 4 })), 201);

    const raised = await json<{ correctiveAction: { ref: string; source: string }; ncr: Ncr }>(
      api(path(t, `/ncrs/${n.id}/corrective-action`), { method: "POST", as: t.userId, json: {} }),
      201,
    );
    expect(raised.correctiveAction.source).toBe("customer_return");
    expect(raised.ncr.correctiveActionRef).toBe(raised.correctiveAction.ref);
    expect(
      (
        await api(path(t, `/ncrs/${n.id}/corrective-action`), {
          method: "POST",
          as: t.userId,
          json: {},
        })
      ).status,
    ).toBe(409);
    // An NCR that opened a corrective action is kept.
    expect((await api(path(t, `/ncrs/${n.id}`), { method: "DELETE", as: t.userId })).status).toBe(
      409,
    );

    const { repeats } = await list(t);
    expect(repeats).toMatchObject([{ part: "BRKT-114", ncrs: 2 }]);

    const review = await json<{ facts: Record<string, string[]> }>(
      api(path(t, "/reviews"), { method: "POST", as: t.userId, json: { heldOn: day(0) } }),
      201,
    );
    const lines = review.facts.nonconformities ?? [];
    expect(lines).toContain(
      "2 nonconforming-part reports (NCRs) logged in the period, 6 pieces in all (1 returned by customers, 1 in process).",
    );
    expect(
      lines.some((l) => l.startsWith("Parts with more than one NCR in the period: BRKT-114")),
    ).toBe(true);

    const csv = await api(path(t, "/ncrs/export.csv"), { as: t.userId });
    expect(csv.status).toBe(200);
    expect(csv.headers.get("Content-Type")).toContain("text/csv");
    expect((await csv.text()).trim().split("\r\n")).toHaveLength(3);
  });

  it("keeps a cost per NCR, totals it for the year and the review, and writes it in the CSV", async () => {
    const t = await setupTenant();
    const a = await json<Ncr & { costCents: number | null }>(
      create(t, body({ costCents: 48000 })),
      201,
    );
    expect(a.costCents).toBe(48000);
    const b = await json<Ncr & { costCents: number | null }>(create(t, body()), 201);
    expect(b.costCents).toBeNull();
    // Adding a disposition leaves the cost alone; a PATCH sets it and null clears it.
    const disp = await json<Ncr & { costCents: number | null }>(
      patch(t, a.id, { disposition: "scrap", dispositionBy: "QA", dispositionOn: day(-1) }),
    );
    expect(disp.costCents).toBe(48000);
    await json(patch(t, b.id, { costCents: 2550 }));
    expect((await patch(t, b.id, { costCents: -1 })).status).toBe(400);
    expect((await patch(t, b.id, { costCents: 1.5 })).status).toBe(400);
    expect((await create(t, body({ costCents: "480" }))).status).toBe(400);

    const got = await json<{
      cost: { ncrs: number; costed: number; totalCents: number; byMonth: { cents: number }[] };
    }>(api(path(t, "/ncrs"), { as: t.userId }));
    expect(got.cost).toMatchObject({ ncrs: 2, costed: 2, totalCents: 50550 });
    expect(got.cost.byMonth.length).toBeGreaterThanOrEqual(12);
    expect(got.cost.byMonth.reduce((s, m) => s + m.cents, 0)).toBe(50550);

    const review = await json<{ facts: Record<string, string[]> }>(
      api(path(t, "/reviews"), { method: "POST", as: t.userId, json: { heldOn: day(0) } }),
      201,
    );
    expect(review.facts.nonconformities).toContain(
      "Cost of nonconforming parts recorded on 2 of 2 NCRs: 505.50 in all (scrap 480.00, not decided 25.50). Costliest parts: BRKT-114 505.50.",
    );

    await json(patch(t, b.id, { costCents: null }));
    const csv = await (await api(path(t, "/ncrs/export.csv"), { as: t.userId })).text();
    const rows = csv.trim().split("\r\n");
    expect(rows[0]).toContain(",Cost,");
    expect(rows.some((r) => r.includes(",480.00,"))).toBe(true);
  });

  it("validates the body", async () => {
    const t = await setupTenant();
    expect((await create(t, body({ quantity: 0 }))).status).toBe(400);
    expect((await create(t, body({ quantity: 1.5 }))).status).toBe(400);
    expect((await create(t, body({ source: "somewhere" }))).status).toBe(400);
    expect((await create(t, body({ foundOn: day(2) }))).status).toBe(400);
    expect((await create(t, body({ partNumber: "", jobRef: "" }))).status).toBe(400);
    expect(
      (
        await create(
          t,
          body({ disposition: "return_to_supplier", dispositionBy: "QA", dispositionOn: day(-1) }),
        )
      ).status,
    ).toBe(400);
  });

  it("is readable on every plan; recording needs Level 2 + Quality", async () => {
    for (const plan of [null, "level2"]) {
      const t = await setupTenant("owner", "Shop", plan);
      await list(t);
      const res = await create(t, body());
      expect(res.status).toBe(402);
      expect(await res.text()).toContain("needs the Level 2 + Quality plan");
    }
  });

  it("lets viewers read but not write, and keeps tenants apart", async () => {
    const t = await setupTenant();
    const viewer = await createTestUser("Viewer");
    await addToOrg(t.orgId, viewer.id, "viewer");
    const n = await json<Ncr>(create(t, body()), 201);
    expect((await list(t, viewer.id)).items).toHaveLength(1);
    expect((await create(t, body(), viewer.id)).status).toBe(403);
    expect((await patch(t, n.id, { quantity: 2 }, viewer.id)).status).toBe(403);

    const other = await setupTenant();
    expect((await list(other)).items).toEqual([]);
    expect((await patch(other, n.id, { quantity: 2 })).status).toBe(404);
    expect((await api(`/api/orgs/${t.orgId}/ncrs`, { as: other.userId })).status).toBe(404);
  });
});
