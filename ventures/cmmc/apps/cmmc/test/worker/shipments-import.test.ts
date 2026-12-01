// On-time delivery from a shipments export (src/shared/shipments-import.ts) read into a typed quality
// objective: the preview, applying it, replacing a typed month, months before the first month, the
// fed-objective refusal, roles and tenants.
import { describe, expect, it } from "vitest";
import { addToOrg, api, createTestUser, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;
const path = (t: Tenant, p: string) => `/api/orgs/${t.orgId}${p}`;

async function json<T>(res: Response | Promise<Response>, status = 200): Promise<T> {
  const r = await res;
  expect(r.status, await r.clone().text()).toBe(status);
  return (await r.json()) as T;
}

function monthsAgo(n: number) {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - n);
  return d.toISOString().slice(0, 7);
}

interface Preview {
  columns: Record<string, string | null>;
  months: {
    month: string;
    shipped: number;
    onTime: number;
    value: number;
    note: string;
    met: boolean;
    replaces: number | null;
  }[];
  customers: { name: string; key: string; lines: number }[];
  notShipped: number;
  issues: { line: number | null; message: string }[];
  applied: boolean;
  objective?: { results: { month: string; value: number; note: string }[] };
}

const objective = (t: Tenant, over: Record<string, unknown> = {}) =>
  json<{ id: string }>(
    api(path(t, "/quality-objectives"), {
      method: "POST",
      as: t.userId,
      json: {
        title: "On-time delivery",
        measure: "Lines shipped by the promised date / lines shipped",
        unit: "%",
        direction: "at_least",
        target: 95,
        owner: "Dana",
        startMonth: monthsAgo(3),
        ...over,
      },
    }),
    201,
  );

const a = monthsAgo(1);
const b = monthsAgo(2);
const old = monthsAgo(6);
const CSV = [
  "Sales Order,Customer,Promised Date,Ship Date",
  `SO-1,Acme Aero,${b}-05,${b}-04`,
  `SO-2,Acme Aero,${b}-10,${b}-12`,
  `SO-3,Blue Ridge,${a}-03,${a}-03`,
  `SO-4,Blue Ridge,${a}-08,${a}-08`,
  `SO-5,Acme Aero,${old}-08,${old}-08`,
  `SO-6,Acme Aero,${a}-20,`,
].join("\n");

const send = (t: Tenant, id: string, body: Record<string, unknown>, as = t.userId) =>
  api(path(t, `/quality-objectives/${id}/shipments-import`), { method: "POST", as, json: body });

describe("on-time delivery from a shipments export", () => {
  it("previews each ended month, then writes them as the objective's results", async () => {
    const t = await setupTenant();
    const o = await objective(t);
    await json(
      api(path(t, `/quality-objectives/${o.id}/results/${b}`), {
        method: "PUT",
        as: t.userId,
        json: { value: 80, note: "typed" },
      }),
    );
    const p = await json<Preview>(send(t, o.id, { csv: CSV }));
    expect(p.applied).toBe(false);
    expect(p.columns.promisedOn).toBe("Promised Date");
    expect(p.notShipped).toBe(1);
    expect(p.months.map((m) => [m.month, m.onTime, m.shipped, m.value, m.met, m.replaces])).toEqual(
      [
        [b, 1, 2, 50, false, 80],
        [a, 2, 2, 100, true, null],
      ],
    );
    expect(p.issues.map((i) => i.message).join(" ")).toContain(
      `before this objective's first month`,
    );
    // Nothing written by a preview.
    const before = await json<{ items: { results: { value: number }[] }[] }>(
      api(path(t, "/quality-objectives"), { as: t.userId }),
    );
    expect(before.items[0]?.results.map((r) => r.value)).toEqual([80]);

    const done = await json<Preview>(send(t, o.id, { csv: CSV, apply: true }));
    expect(done.applied).toBe(true);
    expect(done.objective?.results.map((r) => [r.month, r.value])).toEqual([
      [b, 50],
      [a, 100],
    ]);
    expect(done.objective?.results[0]?.note).toContain("late: SO-2 (promised");
    // The management review's objectives read the same results.
    const again = await json<Preview>(send(t, o.id, { csv: CSV }));
    expect(again.months.map((m) => m.replaces)).toEqual([50, 100]);
  });

  it("takes one customer and a grace window", async () => {
    const t = await setupTenant();
    const o = await objective(t);
    const p = await json<Preview>(send(t, o.id, { csv: CSV, customer: "acme aero", graceDays: 2 }));
    expect(p.customers.map((c) => c.name)).toEqual(["Acme Aero", "Blue Ridge"]);
    expect(p.months.map((m) => [m.month, m.value])).toEqual([[b, 100]]);
    expect(p.months[0]?.note).toContain("for Acme Aero");
    expect((await send(t, o.id, { csv: CSV, graceDays: 31 })).status).toBe(400);
  });

  it("refuses an objective that fills from a record, and a file with no shipments", async () => {
    const t = await setupTenant();
    const fed = await objective(t, {
      feed: "ncr_count",
      unit: "NCRs",
      direction: "at_most",
      target: 2,
    });
    expect((await send(t, fed.id, { csv: CSV })).status).toBe(409);
    const o = await objective(t);
    const empty = await json<Preview>(send(t, o.id, { csv: "Order,Customer\nA,Acme" }));
    expect(empty.months).toEqual([]);
    expect((await send(t, o.id, { csv: "Order,Customer\nA,Acme", apply: true })).status).toBe(400);
  });

  it("lets viewers do nothing and keeps tenants apart", async () => {
    const t = await setupTenant();
    const o = await objective(t);
    const viewer = await createTestUser("Viewer");
    await addToOrg(t.orgId, viewer.id, "viewer");
    expect((await send(t, o.id, { csv: CSV }, viewer.id)).status).toBe(403);
    const other = await setupTenant();
    expect((await send(other, o.id, { csv: CSV, apply: true })).status).toBe(404);
  });
});
