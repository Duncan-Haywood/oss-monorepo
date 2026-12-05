// The getting-started checklist (shared/getting-started.ts, services/getting-started.ts): computed on
// read from the shop's own rows; the sample RFQ and its quotes never count; another shop's work never
// counts; every member can read it.
import type { QuoteDetailDto, RfqDetailDto } from "@shared/api";
import type { GettingStarted, GettingStartedStep } from "@shared/getting-started";
import { quotes } from "@worker/db/schema";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { addMember, api, json, seedRateCard, setupTenant, testDb } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;

const read = (t: Tenant, as = t.userId) =>
  json<GettingStarted>(api(t.path("/getting-started"), { as }));

const step = (g: GettingStarted, key: GettingStartedStep["key"]) =>
  g.steps.find((s) => s.key === key);

const newQuote = (t: Tenant, body: unknown) =>
  json<QuoteDetailDto>(api(t.path("/quotes"), { method: "POST", as: t.userId, json: body }), 201);

const confirm = async (t: Tenant, rfqId: string, partIds: string[]) => {
  for (const id of partIds) {
    await json(
      api(t.path(`/rfqs/${rfqId}/parts/${id}`), {
        method: "PATCH",
        as: t.userId,
        json: { confirmed: true },
      }),
    );
  }
};

const markStatus = (id: string, status: "sent" | "won") =>
  testDb().update(quotes).set({ status }).where(eq(quotes.id, id));

describe("getting started", () => {
  it("opens at 0 of 4 for a new shop, pointing at the rate card", async () => {
    const t = await setupTenant();
    const g = await read(t);
    expect(g).toMatchObject({ requiredDone: 0, requiredTotal: 4, complete: false });
    expect(step(g, "rate-card")).toMatchObject({ done: false, target: { page: "rate-card" } });
    // Tests run with the fake QuickBooks gateway, so the step is offered.
    expect(step(g, "quickbooks")).toMatchObject({ done: false, optional: true });
  });

  it("does not count the sample RFQ or a quote made from it, even sent", async () => {
    const t = await setupTenant();
    await seedRateCard(t);
    const sample = await json<RfqDetailDto>(
      api(t.path("/rfqs/sample"), { method: "POST", as: t.userId }),
      201,
    );
    await confirm(
      t,
      sample.id,
      sample.parts.map((p) => p.id),
    );
    const q = await newQuote(t, { rfqId: sample.id });
    await markStatus(q.id, "sent");
    const g = await read(t);
    expect(step(g, "rate-card")?.done).toBe(true);
    expect(step(g, "rate-card")?.detail).toBe("1 machine, 2 materials and 2 finishes on the card.");
    expect(step(g, "rfq")).toMatchObject({ done: false });
    expect(step(g, "rfq")?.detail).toContain("The sample RFQ does not count");
    expect(step(g, "quote")?.done).toBe(false);
    expect(step(g, "send")?.done).toBe(false);
    expect(g.requiredDone).toBe(1);
  });

  it("follows a real RFQ to a draft, then a sent and won quote, and stays inside the shop", async () => {
    const t = await setupTenant();
    const other = await setupTenant();
    await seedRateCard(t);
    const rfq = await json<RfqDetailDto>(
      api(t.path("/rfqs"), {
        method: "POST",
        as: t.userId,
        json: { subject: "Brackets for Acme", bodyText: "Please quote 25 pcs of BR-1." },
      }),
      201,
    );
    let g = await read(t);
    expect(step(g, "rfq")).toMatchObject({ done: true, detail: "Brackets for Acme is in." });
    expect(step(g, "quote")?.target).toEqual({ page: "rfq", rfqId: rfq.id });

    await json(
      api(t.path(`/rfqs/${rfq.id}/parts`), {
        method: "POST",
        as: t.userId,
        json: { partNumber: "BR-1", quantities: [25], confirmed: true },
      }),
      201,
    );
    const q = await newQuote(t, { rfqId: rfq.id });
    g = await read(t);
    expect(step(g, "quote")?.done).toBe(true);
    expect(step(g, "send")?.target).toEqual({ page: "quote", quoteId: q.id });

    await markStatus(q.id, "sent");
    g = await read(t);
    expect(g).toMatchObject({ requiredDone: 4, complete: true });
    expect(step(g, "outcome")?.target).toEqual({ page: "quote", quoteId: q.id });

    await markStatus(q.id, "won");
    expect(step(await read(t), "outcome")?.done).toBe(true);

    // The other shop sees none of it.
    const o = await read(other);
    expect(o.requiredDone).toBe(0);
    expect(step(o, "rfq")?.done).toBe(false);
  });

  it("counts a quote made by hand, without an RFQ", async () => {
    const t = await setupTenant();
    await newQuote(t, { customerCompany: "Walk-in customer" });
    expect(step(await read(t), "quote")?.done).toBe(true);
  });

  it("is readable by a viewer and counts the team once someone joins", async () => {
    const t = await setupTenant();
    const viewer = await addMember(t.orgId, "viewer");
    const g = await read(t, viewer);
    expect(step(g, "team")).toMatchObject({ done: true, detail: "2 people in the shop." });
    expect((await api(t.path("/getting-started"))).status).toBe(401);
  });
});
