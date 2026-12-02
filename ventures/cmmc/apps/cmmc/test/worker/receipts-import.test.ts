// Receiving log import: preview without writing, apply matching suppliers by name (never creating
// one), deliveries already in the log left alone (so the log's own export reads back as no change),
// the figures working out from the imported rows, the plan gate, roles and tenants.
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

interface Preview {
  changes: { line: number; supplierName: string; daysLate: number | null; rejectedQty: number }[];
  alreadyListed: number;
  unknownSuppliers: { name: string; rows: number }[];
  issues: { line: number | null; message: string }[];
  existing: number;
  applied: boolean;
}
interface ReceiptList {
  total: number;
  items: { supplierName: string; poRef: string; dueOn: string | null; rejectedQty: number }[];
  performance: { supplierId: string; receipts: number; onTimePct: number | null; late: number }[];
}

async function addSupplier(t: Tenant, name: string) {
  return json<{ id: string }>(
    api(path(t, "/suppliers"), {
      method: "POST",
      as: t.userId,
      json: { name, infoFlowed: "fci", requiredLevel: "l1_self" },
    }),
    201,
  );
}
const send = (t: Tenant, body: Record<string, unknown>, as = t.userId) =>
  api(path(t, "/supplier-receipts/import"), { method: "POST", as, json: body });
const list = (t: Tenant) => json<ReceiptList>(api(path(t, "/supplier-receipts"), { as: t.userId }));

const LOG = [
  "Date Received,Vendor,PO,Item,Promised,Qty,Qty Rejected,NCR",
  `${daysAgo(30)},ACME ANODIZING,PO 1042,7731-02,${daysAgo(33)},40,2,NCR-0004`,
  `${daysAgo(20)},Acme Anodizing,PO 1050,7731-03,${daysAgo(18)},20,0,`,
  `${daysAgo(10)},Steel Depot,PO 1061,4140 plate,,2,0,`,
  `${daysAgo(9)},Steel Depot,PO 1062,4140 bar,,3,0,`,
].join("\n");

describe("receiving log import", () => {
  it("previews without writing, then adds the deliveries of suppliers on the tab", async () => {
    const t = await setupTenant();
    const acme = await addSupplier(t, "Acme Anodizing");
    const preview = await json<Preview>(send(t, { csv: LOG }));
    expect(preview.applied).toBe(false);
    expect(preview.changes.map((c) => [c.line, c.supplierName, c.daysLate])).toEqual([
      [2, "Acme Anodizing", 3],
      [3, "Acme Anodizing", -2],
    ]);
    expect(preview.unknownSuppliers).toEqual([{ name: "Steel Depot", rows: 2 }]);
    expect(
      preview.issues.some((i) => /"Steel Depot" is not on the Suppliers tab/.test(i.message)),
    ).toBe(true);
    expect((await list(t)).total).toBe(0);

    const applied = await json<Preview>(send(t, { csv: LOG, apply: true }));
    expect(applied.applied).toBe(true);
    const after = await list(t);
    expect(after.total).toBe(2);
    expect(after.performance).toEqual([
      expect.objectContaining({ supplierId: acme.id, receipts: 2, late: 1, onTimePct: 50 }),
    ]);
    // No supplier was created from a receiving row.
    const suppliers = await json<{ items: { name: string }[] }>(
      api(path(t, "/suppliers"), { as: t.userId }),
    );
    expect(suppliers.items.map((s) => s.name)).toEqual(["Acme Anodizing"]);

    // The same file again, and the log's own export, change nothing.
    const again = await json<Preview>(send(t, { csv: LOG }));
    expect(again.changes).toEqual([]);
    expect(again.alreadyListed).toBe(2);
    const exported = await (
      await api(path(t, "/supplier-receipts/export.csv"), { as: t.userId })
    ).text();
    const back = await json<Preview>(send(t, { csv: exported, apply: true }));
    expect(back.changes).toEqual([]);
    expect(back.alreadyListed).toBe(2);
    expect((await list(t)).total).toBe(2);
  });

  it("previews on every plan; adding needs Level 2 + Quality; viewers cannot import", async () => {
    const t = await setupTenant("owner", "Shop", "level2");
    await addSupplier(t, "Acme Anodizing");
    expect((await json<Preview>(send(t, { csv: LOG }))).changes).toHaveLength(2);
    const res = await send(t, { csv: LOG, apply: true });
    expect(res.status).toBe(402);
    expect((await list(t)).total).toBe(0);

    const q = await setupTenant();
    const viewer = await createTestUser("Viewer");
    await addToOrg(q.orgId, viewer.id, "viewer");
    expect((await send(q, { csv: LOG }, viewer.id)).status).toBe(403);
  });

  it("never matches another org's supplier", async () => {
    const a = await setupTenant();
    const b = await setupTenant();
    await addSupplier(a, "Acme Anodizing");
    const p = await json<Preview>(send(b, { csv: LOG, apply: true }));
    expect(p.changes).toEqual([]);
    expect(p.unknownSuppliers.map((u) => u.name).sort()).toEqual(["ACME ANODIZING", "Steel Depot"]);
    expect((await list(a)).total).toBe(0);
    expect((await list(b)).total).toBe(0);
  });
});
