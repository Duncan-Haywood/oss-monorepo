// Work order numbers (services/quotes/work-order.ts): a won quote gets the next number after the
// shop's highest all-digit one (1001 first), or the one the shop types; the number stays with the
// job through a lost-then-won correction, a typed number another job has is refused, a customer's
// online acceptance gives one, each shop counts on its own, and the traveler, packing slip and
// shop load print it. A shop's series (settings: prefix and number to count from) sets where the
// count starts and which numbers move it.
import type { QuoteDetailDto, ShopSettingsDto } from "@shared/api";
import type { CostInputs } from "@shared/costing";
import type { CreatedCustomerLinkDto } from "@shared/customer-link";
import { quotes } from "@worker/db/schema";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { addMember, api, json, seedRateCard, setupTenant, testDb } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;

async function sentQuote(t: Tenant, mill: string) {
  const inputs: Partial<CostInputs> = {
    quantities: [25],
    customerSuppliedMaterial: true,
    material: null,
    operations: [{ machineId: mill, label: "OP10 mill", setupMinutes: 30, cycleMinutesPerPart: 6 }],
  };
  const q = await json<QuoteDetailDto>(
    api(t.path("/quotes"), {
      method: "POST",
      as: t.userId,
      json: { customerCompany: "Example Robotics LLC" },
    }),
    201,
  );
  await json(
    api(t.path(`/quotes/${q.id}/lines`), {
      method: "POST",
      as: t.userId,
      json: { partNumber: "BRK-1001", inputs },
    }),
    201,
  );
  return json<QuoteDetailDto>(
    api(t.path(`/quotes/${q.id}/send`), { method: "POST", as: t.userId }),
  );
}

const outcome = (t: Tenant, id: string, body: Record<string, unknown>) =>
  api(t.path(`/quotes/${id}/outcome`), { method: "POST", as: t.userId, json: body });

const win = (t: Tenant, id: string, extra: Record<string, unknown> = {}) =>
  json<QuoteDetailDto>(outcome(t, id, { outcome: "won", poNumber: "PO-7781", ...extra }));

const text = async (res: Response) => new TextDecoder("latin1").decode(await res.arrayBuffer());

describe("work order numbers", () => {
  it("numbers wins in order from 1001, and keeps a job's number through corrections", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    const a = await sentQuote(t, r.mill);
    const b = await sentQuote(t, r.mill);
    const c = await sentQuote(t, r.mill);

    expect(a.workOrderNumber).toBeNull();
    expect((await win(t, a.id)).workOrderNumber).toBe("1001");
    expect((await win(t, b.id)).workOrderNumber).toBe("1002");

    // Corrected to lost and back: same number, and it was never handed to another job meanwhile.
    const lost = await json<QuoteDetailDto>(outcome(t, a.id, { outcome: "lost", reason: "price" }));
    expect(lost.status).toBe("lost");
    expect(lost.workOrderNumber).toBe("1001");
    expect((await win(t, c.id)).workOrderNumber).toBe("1003");
    expect((await win(t, a.id)).workOrderNumber).toBe("1001");
    // Winning again with a blank field keeps it.
    expect((await win(t, a.id, { workOrderNumber: "  " })).workOrderNumber).toBe("1001");
  });

  it("takes the shop's own number, counts on from it, and refuses one another job has", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    const a = await sentQuote(t, r.mill);
    const b = await sentQuote(t, r.mill);
    const c = await sentQuote(t, r.mill);
    const d = await sentQuote(t, r.mill);

    expect((await win(t, a.id, { workOrderNumber: " 0099 " })).workOrderNumber).toBe("0099");
    expect((await win(t, b.id)).workOrderNumber).toBe("0100");
    // A number with letters is the shop's own and does not move the count.
    expect((await win(t, c.id, { workOrderNumber: "WO-24  117" })).workOrderNumber).toBe(
      "WO-24 117",
    );
    expect((await win(t, d.id)).workOrderNumber).toBe("0101");

    // Taken by another job: refused, and a sent quote stays sent with no number.
    const e = await sentQuote(t, r.mill);
    const clash = await outcome(t, e.id, { outcome: "won", workOrderNumber: "0099" });
    expect(clash.status).toBe(409);
    expect(await clash.text()).toContain("Work order 0099 is already on Q-1001");
    const still = await json<QuoteDetailDto>(api(t.path(`/quotes/${e.id}`), { as: t.userId }));
    expect(still.status).toBe("sent");
    expect(still.workOrderNumber).toBeNull();

    // Retyping a job's own number is fine; a bad one is refused before anything is saved.
    expect((await win(t, a.id, { workOrderNumber: "0099" })).workOrderNumber).toBe("0099");
    for (const bad of ["-12", "12-", "WO<1>", "x".repeat(33)]) {
      const res = await outcome(t, e.id, { outcome: "won", workOrderNumber: bad });
      expect(res.status, bad).toBe(400);
    }
  });

  it("numbers from the shop's prefix and start, counting only that series", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    const settings = (body: unknown, as = t.userId) =>
      api(t.path("/settings"), { method: "PATCH", as, json: body });
    const [a, b, c, d, e] = [
      await sentQuote(t, r.mill),
      await sentQuote(t, r.mill),
      await sentQuote(t, r.mill),
      await sentQuote(t, r.mill),
      await sentQuote(t, r.mill),
    ];
    // Before the series: plain numbers, as before.
    expect((await win(t, a.id)).workOrderNumber).toBe("1001");
    const saved = await json<ShopSettingsDto>(
      settings({ workOrderPrefix: " WO- ", workOrderStart: "0500" }),
    );
    expect(saved).toMatchObject({ workOrderPrefix: "WO-", workOrderStart: "0500" });
    // 1001 has no prefix, so it does not count: the series starts at its own first number.
    expect((await win(t, b.id)).workOrderNumber).toBe("WO-0500");
    // A typed number in the series moves the count; one with letters after the prefix does not.
    await win(t, c.id, { workOrderNumber: "WO-0740" });
    await win(t, d.id, { workOrderNumber: "WO-9999X" });
    expect((await win(t, e.id)).workOrderNumber).toBe("WO-0741");
    // Clearing the series goes back to plain numbers, after the highest plain one.
    const cleared = await json<ShopSettingsDto>(
      settings({ workOrderPrefix: null, workOrderStart: null }),
    );
    expect(cleared).toMatchObject({ workOrderPrefix: null, workOrderStart: null });
    const f = await sentQuote(t, r.mill);
    expect((await win(t, f.id)).workOrderNumber).toBe("1002");
    // Refused: a prefix that could not start a number, a start that is not digits, a non-admin.
    expect((await settings({ workOrderPrefix: "-WO" })).status).toBe(400);
    expect((await settings({ workOrderStart: "12a" })).status).toBe(400);
    const estimator = await addMember(t.path().split("/").pop() ?? "", "estimator");
    expect((await settings({ workOrderPrefix: "J" }, estimator)).status).toBe(403);
  });

  it("previews the next number for a series as typed, without giving it out", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    const preview = (q: string, as = t.userId) =>
      api(t.path(`/settings/work-order-preview${q}`), { as });
    const next = async (q: string) => (await json<{ next: string }>(preview(q))).next;
    // Nothing won yet: the default first number, or the typed series' start.
    expect(await next("")).toBe("1001");
    expect(await next("?prefix=WO-&start=0500")).toBe("WO-0500");
    const a = await sentQuote(t, r.mill);
    await win(t, a.id, { workOrderNumber: "WO-0740" });
    // Unsaved series: counted from the shop's own work orders, the start winning when higher.
    expect(await next("?prefix=WO-&start=0500")).toBe("WO-0741");
    expect(await next("?prefix=WO-&start=2000")).toBe("WO-2000");
    expect(await next("?prefix=%20WO-%20")).toBe("WO-0741");
    expect(await next("?prefix=26-")).toBe("26-1001");
    // Asking reserves nothing: the next win under the saved series gets the previewed number.
    await json(
      api(t.path("/settings"), { method: "PATCH", as: t.userId, json: { workOrderPrefix: "WO-" } }),
    );
    expect(await next("?prefix=WO-")).toBe("WO-0741");
    const b = await sentQuote(t, r.mill);
    expect((await win(t, b.id)).workOrderNumber).toBe("WO-0741");
    expect(await next("?prefix=WO-")).toBe("WO-0742");
    // Refused the way the save refuses it; any member may look.
    expect((await preview("?prefix=-WO")).status).toBe(400);
    expect((await preview("?start=12a")).status).toBe(400);
    const estimator = await addMember(t.path().split("/").pop() ?? "", "estimator");
    expect((await preview("?prefix=WO-", estimator)).status).toBe(200);
  });

  it("counts each shop on its own", async () => {
    const t1 = await setupTenant();
    const t2 = await setupTenant();
    const r1 = await seedRateCard(t1);
    const r2 = await seedRateCard(t2);
    const a = await sentQuote(t1, r1.mill);
    const b = await sentQuote(t2, r2.mill);
    await win(t1, a.id, { workOrderNumber: "5000" });
    // The same number is free in another shop, and the other shop starts at 1001.
    expect((await win(t2, b.id, { workOrderNumber: "5000" })).workOrderNumber).toBe("5000");
    const b2 = await sentQuote(t2, r2.mill);
    const b3 = await sentQuote(t1, r1.mill);
    expect((await win(t2, b2.id)).workOrderNumber).toBe("5001");
    expect((await win(t1, b3.id)).workOrderNumber).toBe("5001");
    const rows = await testDb()
      .select({ wo: quotes.workOrderNumber })
      .from(quotes)
      .where(eq(quotes.id, a.id))
      .all();
    expect(rows[0]?.wo).toBe("5000");
  });

  it("a customer's online acceptance gives the job the next number", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    const a = await sentQuote(t, r.mill);
    await win(t, a.id);
    const q = await sentQuote(t, r.mill);
    const link = await json<CreatedCustomerLinkDto>(
      api(t.path(`/quotes/${q.id}/customer-links`), { method: "POST", as: t.userId }),
      201,
    );
    const token = decodeURIComponent(link.url.split("/q/")[1] ?? "");
    const line = q.lines[0];
    if (!line) throw new Error("no line");
    await json(
      api(`/api/quote-links/${encodeURIComponent(token)}/respond`, {
        method: "POST",
        json: {
          decision: "accept",
          name: "Sam Buyer",
          email: "sam@robotics.example",
          poNumber: "PO-4471",
          choices: [{ lineId: line.id, quantity: 25 }],
        },
      }),
    );
    const after = await json<QuoteDetailDto>(api(t.path(`/quotes/${q.id}`), { as: t.userId }));
    expect(after).toMatchObject({ status: "won", workOrderNumber: "1002" });
  });

  it("prints on the traveler and packing slip, and leads the job on shop load", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    const q = await sentQuote(t, r.mill);
    await win(t, q.id, { workOrderNumber: "J-2207" });

    const trav = await api(t.path(`/quotes/${q.id}/traveler.pdf`), { as: t.userId });
    expect(trav.status).toBe(200);
    expect(await text(trav)).toContain("Work order: J-2207");

    const slip = await api(t.path(`/quotes/${q.id}/shipment.pdf`), { as: t.userId });
    expect(slip.status).toBe(200);
    expect(await text(slip)).toContain("Work order: J-2207");

    const load = await json<{ jobs: { id: string; label: string }[] }>(
      api(t.path("/shop-load"), { as: t.userId }),
    );
    expect(load.jobs.find((j) => j.id === q.id)?.label).toBe("WO J-2207 · Q-1001");
  });
});
