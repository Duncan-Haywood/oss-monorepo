// The receiving log (ISO 9001 8.4): deliveries recorded against the org's own suppliers, each
// supplier's figures over the last year, the CSV, the quality objective feed and the management
// review's supplier input, the plan gate, roles, tenants and the supplier delete cascading.
import { describe, expect, it } from "vitest";
import { addToOrg, api, createTestUser, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;
const path = (t: Tenant, p: string) => `/api/orgs/${t.orgId}${p}`;

async function json<T>(res: Response | Promise<Response>, status = 200): Promise<T> {
  const r = await res;
  expect(r.status, await r.clone().text()).toBe(status);
  return (await r.json()) as T;
}

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
function monthsAgo(n: number) {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - n);
  return d.toISOString().slice(0, 7);
}

interface Receipt {
  id: string;
  supplierId: string;
  poRef: string;
  dueOn: string | null;
  receivedOn: string;
  quantity: number;
  rejectedQty: number;
}
interface ReceiptList {
  today: string;
  window: { from: string; to: string };
  total: number;
  items: (Receipt & { supplierName: string })[];
  performance: {
    supplierId: string;
    receipts: number;
    onTimePct: number | null;
    acceptedPct: number | null;
    late: number;
    rejectedWithoutNcr: number;
  }[];
}

/** An FCI-only Level 1 supplier: recordable on every plan, so the plan tests isolate the log's gate. */
async function addSupplier(t: Tenant, name = "Acme Anodizing") {
  return json<{ id: string }>(
    api(path(t, "/suppliers"), {
      method: "POST",
      as: t.userId,
      json: { name, infoFlowed: "fci", requiredLevel: "l1_self" },
    }),
    201,
  );
}
const log = (t: Tenant, body: Record<string, unknown>, as = t.userId) =>
  api(path(t, "/supplier-receipts"), { method: "POST", as, json: body });
const list = (t: Tenant, q = "", as = t.userId) =>
  json<ReceiptList>(api(path(t, `/supplier-receipts${q}`), { as }));

describe("receiving log", () => {
  it("logs deliveries and works out each supplier's on-time and accepted figures", async () => {
    const t = await setupTenant();
    const acme = await addSupplier(t);
    const heat = await addSupplier(t, "Hot Spot Heat Treat");
    await json(
      log(t, {
        supplierId: acme.id,
        poRef: "PO 1042",
        dueOn: daysAgo(10),
        receivedOn: daysAgo(12),
        quantity: 50,
      }),
      201,
    );
    await json(
      log(t, {
        supplierId: acme.id,
        poRef: "PO 1050",
        receivedOn: daysAgo(5),
        quantity: 50,
        rejectedQty: 5,
      }),
      201,
    );
    await json(
      log(t, {
        supplierId: heat.id,
        dueOn: daysAgo(3),
        receivedOn: daysAgo(3),
        quantity: 20,
        rejectedQty: 1,
        ncrRef: "NCR-0004",
      }),
      201,
    );
    // Over a year ago: listed, but outside the figures' window.
    await json(log(t, { supplierId: heat.id, receivedOn: daysAgo(400), quantity: 1 }), 201);

    const l = await list(t);
    expect(l.total).toBe(4);
    expect(l.items.map((r) => [r.supplierName, r.receivedOn])).toEqual([
      ["Hot Spot Heat Treat", daysAgo(3)],
      ["Acme Anodizing", daysAgo(5)],
      ["Acme Anodizing", daysAgo(12)],
      ["Hot Spot Heat Treat", daysAgo(400)],
    ]);
    expect(l.performance).toEqual([
      expect.objectContaining({
        supplierId: acme.id,
        receipts: 2,
        late: 0,
        onTimePct: 100,
        acceptedPct: 95,
        rejectedWithoutNcr: 1,
      }),
      expect.objectContaining({
        supplierId: heat.id,
        receipts: 1,
        onTimePct: 100,
        acceptedPct: 95,
        rejectedWithoutNcr: 0,
      }),
    ]);
    // Late by three days, once the promised date is corrected.
    const late = l.items.find((r) => r.poRef === "PO 1050") as Receipt;
    const fixed = await json<Receipt>(
      api(path(t, `/supplier-receipts/${late.id}`), {
        method: "PATCH",
        as: t.userId,
        json: { dueOn: daysAgo(8) },
      }),
    );
    expect(fixed.dueOn).toBe(daysAgo(8));
    const again = await list(t);
    expect(again.performance[0]).toMatchObject({ supplierId: acme.id, onTimePct: 50, late: 1 });

    // One supplier's deliveries only.
    expect((await list(t, `?supplierId=${heat.id}`)).items).toHaveLength(2);

    const csv = await api(path(t, "/supplier-receipts/export.csv"), { as: t.userId });
    expect(csv.headers.get("Content-Type")).toContain("text/csv");
    const lines = (await csv.text()).trim().split("\r\n");
    expect(lines).toHaveLength(5);
    expect(lines[2]).toBe(`${daysAgo(5)},Acme Anodizing,PO 1050,,${daysAgo(8)},3,50,5,,`);
  });

  it("refuses bad rows, another org's supplier, and edits that would break a row", async () => {
    const t = await setupTenant();
    const s = await addSupplier(t);
    const other = await setupTenant();
    const theirs = await addSupplier(other, "Their Plater");
    expect((await log(t, { supplierId: s.id, receivedOn: daysAgo(-2), quantity: 1 })).status).toBe(
      400,
    );
    expect(
      (await log(t, { supplierId: s.id, receivedOn: daysAgo(1), quantity: 3, rejectedQty: 4 }))
        .status,
    ).toBe(400);
    expect((await log(t, { supplierId: s.id, receivedOn: daysAgo(1), quantity: 0 })).status).toBe(
      400,
    );
    // Another org's supplier is not found, so nothing is written against it.
    expect(
      (await log(t, { supplierId: theirs.id, receivedOn: daysAgo(1), quantity: 1 })).status,
    ).toBe(404);
    const r = await json<Receipt>(
      log(t, { supplierId: s.id, receivedOn: daysAgo(1), quantity: 3 }),
      201,
    );
    const bad = await api(path(t, `/supplier-receipts/${r.id}`), {
      method: "PATCH",
      as: t.userId,
      json: { rejectedQty: 9 },
    });
    expect(bad.status).toBe(400);
    const moved = await api(path(t, `/supplier-receipts/${r.id}`), {
      method: "PATCH",
      as: t.userId,
      json: { supplierId: theirs.id },
    });
    expect(moved.status).toBe(404);
    // The other org neither sees nor deletes this org's receipt.
    expect((await list(other)).total).toBe(0);
    const del = await api(path(other, `/supplier-receipts/${r.id}`), {
      method: "DELETE",
      as: other.userId,
    });
    expect(del.status).toBe(404);
    expect((await list(t)).total).toBe(1);
  });

  it("is readable on every plan; logging needs Level 2 + Quality; viewers only read", async () => {
    for (const plan of [null, "level2"]) {
      const t = await setupTenant("owner", "Shop", plan);
      const s = await addSupplier(t);
      const res = await log(t, { supplierId: s.id, receivedOn: daysAgo(1), quantity: 1 });
      expect(res.status).toBe(402);
      expect(await res.text()).toContain("needs the Level 2 + Quality plan");
      expect((await list(t)).total).toBe(0);
    }
    const t = await setupTenant();
    const s = await addSupplier(t);
    const viewer = await createTestUser("Viewer");
    await addToOrg(t.orgId, viewer.id, "viewer");
    expect((await list(t, "", viewer.id)).total).toBe(0);
    expect(
      (await log(t, { supplierId: s.id, receivedOn: daysAgo(1), quantity: 1 }, viewer.id)).status,
    ).toBe(403);
  });

  it("goes with its supplier when the supplier is deleted", async () => {
    const t = await setupTenant();
    const s = await addSupplier(t);
    await json(log(t, { supplierId: s.id, receivedOn: daysAgo(1), quantity: 1 }), 201);
    await json(api(path(t, `/suppliers/${s.id}`), { method: "DELETE", as: t.userId }));
    expect((await list(t)).total).toBe(0);
  });

  it("fills a quality objective's months and the management review's supplier input", async () => {
    const t = await setupTenant();
    const s = await addSupplier(t);
    const m2 = monthsAgo(2);
    const m1 = monthsAgo(1);
    await json(
      log(t, { supplierId: s.id, dueOn: `${m2}-10`, receivedOn: `${m2}-09`, quantity: 10 }),
      201,
    );
    await json(
      log(t, {
        supplierId: s.id,
        poRef: "PO 7",
        dueOn: `${m1}-10`,
        receivedOn: `${m1}-14`,
        quantity: 10,
        rejectedQty: 2,
      }),
      201,
    );
    const o = await json<{ results: { month: string; value: number; note: string }[] }>(
      api(path(t, "/quality-objectives"), {
        method: "POST",
        as: t.userId,
        json: {
          title: "Supplier on-time delivery",
          measure: "Deliveries on time / deliveries promised",
          unit: "%",
          direction: "at_least",
          target: 95,
          owner: "Dana",
          startMonth: m2,
          feed: "sup_on_time",
        },
      }),
      201,
    );
    expect(o.results.map((r) => [r.month, r.value])).toEqual([
      [m2, 100],
      [m1, 0],
    ]);
    expect(o.results[1]?.note).toContain("late: Acme Anodizing PO 7 (4 d)");

    const review = await json<{ facts: Record<string, string[]> }>(
      api(path(t, "/reviews"), {
        method: "POST",
        as: t.userId,
        json: { heldOn: daysAgo(0), periodFrom: `${m2}-01`, periodTo: daysAgo(0) },
      }),
      201,
    );
    expect(review.facts.suppliers).toEqual(
      expect.arrayContaining([
        "Receiving log: 2 deliveries from 1 supplier in the period; 1 of the 2 with a promised date on time (50%).",
        "Rejected at receiving: 2 of 20 pieces (10%) on 1 delivery (Acme Anodizing).",
      ]),
    );
  });
});
