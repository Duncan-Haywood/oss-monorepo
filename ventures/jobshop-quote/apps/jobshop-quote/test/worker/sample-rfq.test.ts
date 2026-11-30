// The sample RFQ (shared/sample-rfq.ts, services/rfq createSampleRfq / removeSampleRfq): a new shop
// opens it on an empty RFQ list, already read into parts by rules (no model call, no allowance); a
// quote made from it is never emailed or sent to QuickBooks; removing it takes its quotes with it and
// gives the first real quote the first quote number.
import type { BillingDto, QuoteDetailDto, RfqDetailDto, RfqDto } from "@shared/api";
import type { CostInputs } from "@shared/costing";
import { testFakes } from "@worker/context";
import { afterEach, describe, expect, it } from "vitest";
import { addMember, api, json, seedRateCard, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;

afterEach(() => {
  testFakes.llmHandlers.clear();
});

const trySample = (t: Tenant, as = t.userId) => api(t.path("/rfqs/sample"), { method: "POST", as });

const rfqList = async (t: Tenant) =>
  (await json<{ items: RfqDto[] }>(api(t.path("/rfqs"), { as: t.userId }))).items;

async function sentSampleQuote(t: Tenant, rfq: RfqDetailDto) {
  const rates = await seedRateCard(t);
  const rfqId = rfq.id;
  for (const p of rfq.parts) {
    await json(
      api(t.path(`/rfqs/${rfqId}/parts/${p.id}`), {
        method: "PATCH",
        as: t.userId,
        json: { confirmed: true },
      }),
    );
  }
  const q = await json<QuoteDetailDto>(
    api(t.path("/quotes"), { method: "POST", as: t.userId, json: { rfqId } }),
    201,
  );
  const inputs: Partial<CostInputs> = {
    quantities: [10],
    customerSuppliedMaterial: true,
    material: null,
    operations: [
      { machineId: rates.mill, label: "OP10 mill", setupMinutes: 30, cycleMinutesPerPart: 6 },
    ],
  };
  for (const line of q.lines) {
    await json(
      api(t.path(`/quotes/${q.id}/lines/${line.id}`), {
        method: "PATCH",
        as: t.userId,
        json: { inputs },
      }),
    );
  }
  return json<QuoteDetailDto>(
    api(t.path(`/quotes/${q.id}/send`), { method: "POST", as: t.userId }),
  );
}

describe("sample RFQ", () => {
  it("opens already read into parts, by rules, with no model call and none of the allowance", async () => {
    const t = await setupTenant();
    testFakes.llmHandlers.set("rfq.extract", () => {
      throw new Error("the sample must not reach the model");
    });
    const r = await json<RfqDetailDto>(trySample(t), 201);
    expect(r).toMatchObject({
      isSample: true,
      status: "extracted",
      customerCompany: "Sample Fluid Power Co.",
      customerEmail: "sam.rivera@example.com",
      extractionWarnings: [],
    });
    expect(r.subject).toContain("Sample RFQ");
    expect(r.parts.map((p) => [p.partNumber, p.quantities])).toEqual([
      ["SMP-1001", [10, 50, 100]],
      ["SMP-2002", [250]],
    ]);
    expect(r.allowance.counted).toBe(0);
    const billing = await json<BillingDto>(api(t.path("/billing"), { as: t.userId }));
    expect(billing.usage.rfqsThisMonth).toBe(0);

    // Re-extract reads it by rules again.
    const again = await json<RfqDetailDto>(
      api(t.path(`/rfqs/${r.id}/extract`), { method: "POST", as: t.userId }),
    );
    expect(again.parts).toHaveLength(2);
    expect(again.allowance.counted).toBe(0);
  });

  it("is one per shop: asking again opens the same one", async () => {
    const t = await setupTenant();
    const a = await json<RfqDetailDto>(trySample(t), 201);
    const b = await json<RfqDetailDto>(trySample(t), 201);
    expect(b.id).toBe(a.id);
    expect((await rfqList(t)).map((r) => [r.id, r.isSample])).toEqual([[a.id, true]]);
  });

  it("matches the shop's rate card where it can", async () => {
    const t = await setupTenant();
    const rates = await seedRateCard(t);
    const r = await json<RfqDetailDto>(trySample(t), 201);
    expect(r.parts[0]).toMatchObject({ materialId: rates.al, finishingOpIds: [rates.anodize] });
    expect(r.parts[1]).toMatchObject({ materialId: rates.ss });
  });

  it("is for estimators; a viewer cannot open or remove one", async () => {
    const t = await setupTenant();
    const viewer = await addMember(t.orgId, "viewer");
    expect((await trySample(t, viewer)).status).toBe(403);
    const r = await json<RfqDetailDto>(trySample(t), 201);
    const del = await api(t.path(`/rfqs/${r.id}`), { method: "DELETE", as: viewer });
    expect(del.status).toBe(403);
  });

  it("never emails a quote made from it, nor its follow-up, nor sends it to QuickBooks", async () => {
    const t = await setupTenant();
    const r = await json<RfqDetailDto>(trySample(t), 201);
    const q = await sentSampleQuote(t, r);
    expect(q.status).toBe("sent");

    const email = await api(t.path(`/quotes/${q.id}/email`), {
      method: "POST",
      as: t.userId,
      json: { to: "sam.rivera@example.com", message: "Quote attached." },
    });
    expect(email.status).toBe(409);
    expect(await email.text()).toContain("sample RFQ");

    const followUp = await api(t.path(`/quotes/${q.id}/follow-up-email`), {
      method: "POST",
      as: t.userId,
      json: { to: "sam.rivera@example.com", message: "Any news?", nextOn: null },
    });
    expect(followUp.status).toBe(409);
    expect(await followUp.text()).toContain("not emailed");

    await json(
      api(t.path(`/quotes/${q.id}/outcome`), {
        method: "POST",
        as: t.userId,
        json: { outcome: "won", poNumber: "PO-1" },
      }),
    );
    const qbo = await api(t.path(`/quotes/${q.id}/quickbooks`), {
      method: "POST",
      as: t.userId,
      json: { choices: [] },
    });
    expect(qbo.status).toBe(409);
    expect(await qbo.text()).toContain("not sent to QuickBooks");
  });

  it("is removed with its quotes, and the first real quote is numbered as a new shop's", async () => {
    const t = await setupTenant();
    const r = await json<RfqDetailDto>(trySample(t), 201);
    const q = await sentSampleQuote(t, r);
    expect(q.quoteNumber).toBe(1001);

    await json(api(t.path(`/rfqs/${r.id}`), { method: "DELETE", as: t.userId }));
    expect(await rfqList(t)).toEqual([]);
    expect((await api(t.path(`/quotes/${q.id}`), { as: t.userId })).status).toBe(404);

    const real = await json<QuoteDetailDto>(
      api(t.path("/quotes"), {
        method: "POST",
        as: t.userId,
        json: { customerCompany: "A real customer" },
      }),
      201,
    );
    expect(real.quoteNumber).toBe(1001);
    // A new sample can be opened again after removing the last.
    expect((await trySample(t)).status).toBe(201);
  });

  it("keeps quote numbering when a real quote exists, and never removes a real RFQ", async () => {
    const t = await setupTenant();
    await json<QuoteDetailDto>(
      api(t.path("/quotes"), { method: "POST", as: t.userId, json: { customerCompany: "Real" } }),
      201,
    );
    const r = await json<RfqDetailDto>(trySample(t), 201);
    await sentSampleQuote(t, r);
    await json(api(t.path(`/rfqs/${r.id}`), { method: "DELETE", as: t.userId }));
    const next = await json<QuoteDetailDto>(
      api(t.path("/quotes"), { method: "POST", as: t.userId, json: { customerCompany: "Real 2" } }),
      201,
    );
    expect(next.quoteNumber).toBe(1003);

    const realRfq = await json<RfqDetailDto>(
      api(t.path("/rfqs"), {
        method: "POST",
        as: t.userId,
        json: { bodyText: "Part number: X-1\nQty: 5" },
      }),
      201,
    );
    expect(realRfq.isSample).toBe(false);
    const del = await api(t.path(`/rfqs/${realRfq.id}`), { method: "DELETE", as: t.userId });
    expect(del.status).toBe(409);
  });

  it("is the shop's own: another shop cannot read or remove it", async () => {
    const t = await setupTenant();
    const other = await setupTenant();
    const r = await json<RfqDetailDto>(trySample(t), 201);
    expect((await api(other.path(`/rfqs/${r.id}`), { as: other.userId })).status).toBe(404);
    const del = await api(other.path(`/rfqs/${r.id}`), { method: "DELETE", as: other.userId });
    expect(del.status).toBe(404);
    expect((await api(t.path(`/rfqs/${r.id}`), { as: t.userId })).status).toBe(200);
  });
});
