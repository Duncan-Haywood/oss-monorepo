// NCR log import: preview without writing, apply keeping the shop's own NCR numbers and numbering the
// rest after them, a corrective action linked only when it is in this log, numbers already in the log
// left alone (so the log's own export reads back as no change), the plan gate, roles, audit and tenants.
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
  changes: {
    ref: string;
    refFrom: string;
    status: string;
    disposition: string | null;
    correctiveActionRef: string;
  }[];
  alreadyListed: number;
  issues: { line: number | null; message: string }[];
  existing: number;
  applied: boolean;
}
interface NcrList {
  items: {
    id: string;
    ref: string;
    status: string;
    correctiveActionRef: string;
    dispositionNotes: string;
  }[];
}

const send = (t: Tenant, body: Record<string, unknown>, as = t.userId) =>
  api(path(t, "/ncrs/import"), { method: "POST", as, json: body });
const list = (t: Tenant) => json<NcrList>(api(path(t, "/ncrs"), { as: t.userId }));

const d1 = daysAgo(60);
const d2 = daysAgo(59);
const d3 = daysAgo(58);
const LOG = [
  "NCR,Found on,Found,Part number,Job / PO,Quantity,Description,Disposition,Disposition by,Disposition on,Re-inspected on,Re-inspected by,Corrective action,Closed on",
  `NCR-0007,${d1},In process,SHAFT-9,J5520,2,OD undersize,Rework,Pat,${d2},${d3},Lee,CA-0001,${d3}`,
  `,${d1},Final,SHAFT-9,J5520,1,Burr,Scrap,Pat,${d2},,,CAR 23-5,`,
  `,${d2},Receiving,,J5531,10,Wrong alloy cert,,,,,,,`,
].join("\n");

describe("NCR log import", () => {
  it("previews without writing, then adds the log with its own numbers", async () => {
    const t = await setupTenant();
    // A corrective action already in this workspace, for the file's CA-0001 to link to.
    const first = await json<{ id: string }>(
      api(path(t, "/ncrs"), {
        method: "POST",
        as: t.userId,
        json: {
          foundOn: d1,
          source: "in_process",
          partNumber: "X",
          quantity: 1,
          description: "Seed",
        },
      }),
      201,
    );
    await json(
      api(path(t, `/ncrs/${first.id}/corrective-action`), {
        method: "POST",
        as: t.userId,
        json: {},
      }),
      201,
    );

    const p = await json<Preview>(send(t, { csv: LOG }));
    expect(p.applied).toBe(false);
    expect(p.changes.map((c) => [c.ref, c.refFrom, c.status, c.correctiveActionRef])).toEqual([
      ["NCR-0007", "file", "closed", "CA-0001"],
      ["NCR-0008", "numbered", "ready_to_close", ""],
      ["NCR-0009", "numbered", "awaiting_disposition", ""],
    ]);
    expect(
      p.issues.some((i) => i.line === 3 && /CAR 23-5.*not in this workspace/.test(i.message)),
    ).toBe(true);
    expect((await list(t)).items).toHaveLength(1);

    const applied = await json<Preview>(send(t, { csv: LOG, apply: true }));
    expect(applied.applied).toBe(true);
    const by = Object.fromEntries((await list(t)).items.map((n) => [n.ref, n]));
    expect(Object.keys(by).sort()).toEqual(["NCR-0001", "NCR-0007", "NCR-0008", "NCR-0009"]);
    expect(by["NCR-0007"]).toMatchObject({ status: "closed", correctiveActionRef: "CA-0001" });
    expect(by["NCR-0008"]?.dispositionNotes).toContain(
      "Corrective action in the imported log: CAR 23-5",
    );

    // Logging by hand counts on after the imported numbers.
    const next = await json<{ ref: string }>(
      api(path(t, "/ncrs"), {
        method: "POST",
        as: t.userId,
        json: { foundOn: d3, source: "other", jobRef: "J1", quantity: 1, description: "New" },
      }),
      201,
    );
    expect(next.ref).toBe("NCR-0010");

    // The log's own export reads back as no change.
    const exported = await api(path(t, "/ncrs/export.csv"), { as: t.userId });
    const round = await json<Preview>(send(t, { csv: await exported.text(), apply: true }));
    expect(round).toMatchObject({ alreadyListed: 5, applied: false });
    expect(round.changes).toHaveLength(0);

    const log = await json<{ items: { action: string }[] }>(
      api(path(t, "/audit-log"), { as: t.userId }),
    );
    expect(log.items.filter((e) => e.action === "nonconforming_report.import")).toHaveLength(1);
  });

  it("previews on every plan; adding needs Level 2 + Quality", async () => {
    for (const plan of [null, "level2"]) {
      const t = await setupTenant("owner", "Shop", plan);
      const p = await json<Preview>(send(t, { csv: LOG }));
      expect(p.changes).toHaveLength(3);
      const res = await send(t, { csv: LOG, apply: true });
      expect(res.status).toBe(402);
      expect((await list(t)).items).toEqual([]);
    }
  });

  it("keeps viewers out and tenants apart", async () => {
    const t = await setupTenant();
    const viewer = await createTestUser("Viewer");
    await addToOrg(t.orgId, viewer.id, "viewer");
    expect((await send(t, { csv: LOG }, viewer.id)).status).toBe(403);
    const other = await setupTenant("owner", "Other shop");
    expect((await send(t, { csv: LOG }, other.userId)).status).toBe(404);
    await json<Preview>(send(t, { csv: LOG, apply: true }));
    expect((await list(other)).items).toEqual([]);
  });
});
