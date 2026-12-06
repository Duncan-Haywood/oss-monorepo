// The suspect and counterfeit parts register (AS9100D 8.1.4): the D1 round trip with numbering, checks
// and the CSV, the save rules, tenants, the plan gate and roles (only admins delete).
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

interface Item {
  id: string;
  ref: string;
  awareOn: string;
  reportBy: string;
  check: string;
  checkText: string;
  closedOn: string | null;
}
interface List {
  today: string;
  nextRef: string;
  summary: { total: number; open: number; problems: number; byCheck: Record<string, number> };
  items: Item[];
}

const item = (p: Record<string, unknown> = {}) => ({
  awareOn: daysAgo(5),
  item: "17-4 PH bar 1 in",
  why: "Heat number does not match the mill cert",
  quarantine: "MRB cage",
  ...p,
});
const add = (t: Tenant, body: Record<string, unknown>, as = t.userId) =>
  api(path(t, "/suspect-parts"), { method: "POST", as, json: body });
const list = (t: Tenant, as = t.userId) => json<List>(api(path(t, "/suspect-parts"), { as }));

describe("suspect and counterfeit parts register", () => {
  it("numbers rows, works out the checks and exports the CSV", async () => {
    const t = await setupTenant();
    const a = await json<Item>(add(t, item()), 201);
    expect(a.ref).toBe("CF-001");
    await json(add(t, item({ quarantine: "", supplier: "Broker Co" })), 201);
    await json(add(t, item({ ref: "CF-010", awareOn: daysAgo(70) })), 201);
    const l = await list(t);
    expect(l.nextRef).toBe("CF-011");
    expect(l.summary).toMatchObject({ total: 3, open: 3, problems: 3 });
    const byRef = Object.fromEntries(l.items.map((i) => [i.ref, i]));
    expect(byRef["CF-001"]?.check).toBe("due");
    expect(byRef["CF-002"]?.check).toBe("notHeld");
    expect(byRef["CF-010"]?.checkText).toBe("Notice past the 60 days");

    const closed = await json<Item>(
      api(path(t, `/suspect-parts/${a.id}`), {
        method: "PATCH",
        as: t.userId,
        json: {
          notifiedOn: daysAgo(4),
          gidepOn: daysAgo(3),
          disposition: "destroyed",
          closedOn: daysAgo(1),
        },
      }),
    );
    expect(closed.closedOn).toBe(daysAgo(1));
    const after = await list(t);
    expect(after.items.at(-1)?.ref).toBe("CF-001");
    expect(after.items.at(-1)?.check).toBe("closed");
    expect(after.summary.open).toBe(2);

    const res = await api(path(t, "/suspect-parts/export.csv"), { as: t.userId });
    expect(res.status).toBe(200);
    const csv = await res.text();
    expect(csv.split("\r\n")[0]).toContain("Report no.,Date aware,Item,Supplier");
    expect(csv).toContain("Broker Co");
  });

  it("refuses rows the rules do not allow, and a number already in use", async () => {
    const t = await setupTenant();
    const bad = await add(t, item({ disposition: "used", closedOn: daysAgo(1) }));
    expect(bad.status).toBe(400);
    expect(await bad.text()).toContain("shown authentic");
    expect((await add(t, item({ notifiedOn: daysAgo(9) }))).status).toBe(400);
    expect((await add(t, item({ why: "" }))).status).toBe(400);
    await json(add(t, item({ ref: "CF-005" })), 201);
    expect((await add(t, item({ ref: "CF-005" }))).status).toBe(409);
  });

  it("keeps tenants apart", async () => {
    const t = await setupTenant();
    const other = await setupTenant("owner", "Other Shop");
    const a = await json<Item>(add(t, item()), 201);
    expect((await list(other)).summary.total).toBe(0);
    // The other org's number space is its own.
    expect((await json<Item>(add(other, item()), 201)).ref).toBe("CF-001");
    const patch = await api(path(other, `/suspect-parts/${a.id}`), {
      method: "PATCH",
      as: other.userId,
      json: { quarantine: "" },
    });
    expect(patch.status).toBe(404);
    const del = await api(path(other, `/suspect-parts/${a.id}`), {
      method: "DELETE",
      as: other.userId,
    });
    expect(del.status).toBe(404);
    expect((await list(t)).summary.total).toBe(1);
  });

  it("is readable on every plan; recording needs Level 2 + Quality; only admins delete", async () => {
    for (const plan of [null, "level2"]) {
      const t = await setupTenant("owner", "Shop", plan);
      const res = await add(t, item());
      expect(res.status).toBe(402);
      expect(await res.text()).toContain("needs the Level 2 + Quality plan");
      expect((await list(t)).summary.total).toBe(0);
    }
    const t = await setupTenant();
    const a = await json<Item>(add(t, item()), 201);
    const viewer = await createTestUser("Viewer");
    await addToOrg(t.orgId, viewer.id, "viewer");
    const editor = await createTestUser("Editor");
    await addToOrg(t.orgId, editor.id, "editor");
    expect((await list(t, viewer.id)).summary.total).toBe(1);
    expect((await add(t, item(), viewer.id)).status).toBe(403);
    await json(add(t, item(), editor.id), 201);
    const editorDel = await api(path(t, `/suspect-parts/${a.id}`), {
      method: "DELETE",
      as: editor.id,
    });
    expect(editorDel.status).toBe(403);
    await json(api(path(t, `/suspect-parts/${a.id}`), { method: "DELETE", as: t.userId }));
    expect((await list(t)).summary.total).toBe(1);
  });
});

describe("suspect parts report dates in the due-dates calendar", () => {
  it("adds one count-only event per open item's report date", async () => {
    const t = await setupTenant();
    const a = await json<Item>(add(t, item({ supplier: "Broker Co", lot: "H12345" })), 201);
    await json(
      add(t, item({ awareOn: daysAgo(10), notifiedOn: daysAgo(9), gidepOn: daysAgo(9) })),
      201,
    );
    const res = await api(path(t, "/affirmations/calendar.ics"), { as: t.userId });
    expect(res.status).toBe(200);
    const ics = (await res.text()).replace(/\r\n /g, "");
    const reportBy = (await list(t)).items.find((i) => i.id === a.id)?.reportBy ?? "missing";
    expect(ics).toContain(`DTSTART;VALUE=DATE:${reportBy.replace(/-/g, "")}`);
    expect(ics).toContain("SUMMARY:Suspect parts report due: 1 item");
    expect(ics.match(/SUMMARY:Suspect parts report due/g)).toHaveLength(1);
    for (const secret of ["Broker Co", "H12345", "17-4 PH", "CF-001"])
      expect(ics).not.toContain(secret);
  });
});

describe("suspect parts: receipts and NCRs from the same PO or lot", () => {
  it("lists them on the register, scoped to the tenant", async () => {
    const t = await setupTenant();
    const other = await setupTenant();
    const supplierFor = async (tt: Tenant) =>
      json<{ id: string }>(
        api(path(tt, "/suppliers"), {
          method: "POST",
          as: tt.userId,
          json: { name: "Acme Metals", infoFlowed: "fci", requiredLevel: "l1_self" },
        }),
        201,
      );
    const receipt = (tt: Tenant, supplierId: string, body: Record<string, unknown>) =>
      json(
        api(path(tt, "/supplier-receipts"), {
          method: "POST",
          as: tt.userId,
          json: { supplierId, poRef: "PO 1042", receivedOn: daysAgo(20), quantity: 20, ...body },
        }),
        201,
      );
    const acme = await supplierFor(t);
    await receipt(t, acme.id, {});
    await receipt(t, acme.id, { rejectedQty: 2, ncrRef: "NCR-0001", receivedOn: daysAgo(15) });
    await receipt(t, acme.id, { poRef: "PO 9999" });
    await json(
      api(path(t, "/ncrs"), {
        method: "POST",
        as: t.userId,
        json: {
          foundOn: daysAgo(15),
          source: "receiving",
          partNumber: "17-4 bar",
          quantity: 2,
          description: "Heat H7781 does not match the cert",
          supplier: "Acme Metals",
        },
      }),
      201,
    );
    // Another workspace's records on the same PO never show up.
    const theirs = await supplierFor(other);
    await receipt(other, theirs.id, {});

    await json(add(t, item({ supplier: "acme metals", poRef: "po 1042", lot: "H7781" })), 201);
    await json(add(t, item({ poRef: "", lot: "" })), 201);
    const l = await json<{
      items: (Item & {
        related: {
          receipts: { followUp: string | null }[];
          ncrs: { ref: string; via: string; open: boolean }[];
          followUps: number;
        };
      })[];
    }>(api(path(t, "/suspect-parts"), { as: t.userId }));
    const byRef = Object.fromEntries(l.items.map((i) => [i.ref, i]));
    const hit = byRef["CF-001"]?.related;
    expect(hit?.receipts.map((r) => r.followUp)).toEqual(["accepted", null]);
    expect(hit?.ncrs).toMatchObject([{ ref: "NCR-0001", via: "receipt", open: true }]);
    expect(hit?.followUps).toBe(2);
    expect(byRef["CF-002"]?.related).toEqual({ receipts: [], ncrs: [], followUps: 0 });
  });
});
