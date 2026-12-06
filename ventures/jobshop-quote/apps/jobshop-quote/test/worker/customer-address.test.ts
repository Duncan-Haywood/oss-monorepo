// A customer's saved bill-to and ship-to (services/customer-addresses.ts): typed once on a quote,
// read back on every quote to the same customer (case and spacing ignored), printed on the quote PDF
// under the company, used as the packing slip's ship-to when none is typed; forgotten when both are
// blank; several ship-tos, one picked on the slip with `addr`; estimators save, viewers read;
// refused when too long or too many and across shops.
import type { QuoteDetailDto } from "@shared/api";
import type { CustomerAddressDto } from "@shared/customer-address";
import { describe, expect, it } from "vitest";
import { addMember, api, json, seedRateCard, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;

const newQuote = (t: Tenant, customerCompany: string) =>
  json<QuoteDetailDto>(
    api(t.path("/quotes"), { method: "POST", as: t.userId, json: { customerCompany } }),
    201,
  );

const address = (t: Tenant, quoteId: string, as = t.userId) =>
  api(t.path(`/quotes/${quoteId}/customer-address`), { as });

const saveAddress = (
  t: Tenant,
  quoteId: string,
  body: { billTo: string; shipTo?: string },
  as = t.userId,
) => api(t.path(`/quotes/${quoteId}/customer-address`), { method: "PUT", as, json: body });

const text = async (res: Response) => new TextDecoder("latin1").decode(await res.arrayBuffer());

describe("customer address", () => {
  it("is saved per customer and read back on another quote to them", async () => {
    const t = await setupTenant();
    const a = await newQuote(t, "Example Robotics LLC");
    const empty = await json<CustomerAddressDto>(address(t, a.id));
    expect(empty).toMatchObject({ billTo: [], shipTo: [], updatedAt: null });

    const saved = await json<CustomerAddressDto>(
      saveAddress(t, a.id, {
        billTo: "  100 Main St \n\nSpringfield,   OH 45501\r\n",
        shipTo: "Dock 3\n12 Plant Rd\nSpringfield, OH 45502",
      }),
    );
    expect(saved.billTo).toEqual(["100 Main St", "Springfield, OH 45501"]);
    expect(saved.shipTo).toEqual(["Dock 3", "12 Plant Rd", "Springfield, OH 45502"]);
    expect(saved.updatedAt).not.toBeNull();

    const b = await newQuote(t, "  example robotics   llc ");
    const again = await json<CustomerAddressDto>(address(t, b.id));
    expect(again.billTo).toEqual(saved.billTo);
    expect(again.shipTo).toEqual(saved.shipTo);

    const other = await newQuote(t, "Other Customer Inc");
    expect((await json<CustomerAddressDto>(address(t, other.id))).billTo).toEqual([]);

    // Both blank forgets it.
    const gone = await json<CustomerAddressDto>(saveAddress(t, b.id, { billTo: " ", shipTo: "" }));
    expect(gone).toMatchObject({ billTo: [], shipTo: [], updatedAt: null });
    expect((await json<CustomerAddressDto>(address(t, a.id))).billTo).toEqual([]);
  });

  it("prints the bill-to on the quote PDF and ships to the saved address", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    const q = await newQuote(t, "Example Robotics LLC");
    await json(saveAddress(t, q.id, { billTo: "100 Main St\nSpringfield, OH 45501" }));
    await json(
      api(t.path(`/quotes/${q.id}/lines`), {
        method: "POST",
        as: t.userId,
        json: {
          partNumber: "BRK-1001",
          revision: "B",
          inputs: {
            quantities: [50],
            material: { materialId: r.ss, blank: null, partsPerStock: 20 },
            operations: [
              { machineId: r.mill, label: "OP10", setupMinutes: 90, cycleMinutesPerPart: 6 },
            ],
          },
        },
      }),
      201,
    );
    const draftPdf = await text(await api(t.path(`/quotes/${q.id}/pdf`), { as: t.userId }));
    expect(draftPdf).toContain("Prepared for");
    expect(draftPdf).toContain("100 Main St");
    expect(draftPdf).toContain("Springfield, OH 45501");

    await json(api(t.path(`/quotes/${q.id}/send`), { method: "POST", as: t.userId }));
    await json(
      api(t.path(`/quotes/${q.id}/outcome`), {
        method: "POST",
        as: t.userId,
        json: { outcome: "won", poNumber: "PO-7781" },
      }),
    );
    // No ship-to saved: the slip ships to the bill-to, under the company name.
    let slip = await text(await api(t.path(`/quotes/${q.id}/shipment.pdf`), { as: t.userId }));
    expect(slip).toContain("Example Robotics LLC");
    expect(slip).toContain("100 Main St");

    // A saved ship-to wins over the bill-to; a typed one wins over both.
    await json(
      saveAddress(t, q.id, { billTo: "100 Main St\nSpringfield, OH 45501", shipTo: "Dock 3" }),
    );
    slip = await text(await api(t.path(`/quotes/${q.id}/shipment.pdf`), { as: t.userId }));
    expect(slip).toContain("Dock 3");
    expect(slip).not.toContain("100 Main St");
    slip = await text(
      await api(t.path(`/quotes/${q.id}/shipment.pdf?to=Will%20call`), { as: t.userId }),
    );
    expect(slip).toContain("Will call");
    expect(slip).not.toContain("Dock 3");

    // Several ship-tos: the first is the default, `addr` picks another, a typed one still wins,
    // and a number past the saved list is refused rather than shipped to another dock.
    const several = await json<CustomerAddressDto>(
      saveAddress(t, q.id, {
        billTo: "100 Main St\nSpringfield, OH 45501",
        shipTo: "Dock 3\n \nPlant 2\n400 River Rd\n\n\nPlater Inc dock",
      }),
    );
    expect(several.shipTos).toEqual([["Dock 3"], ["Plant 2", "400 River Rd"], ["Plater Inc dock"]]);
    expect(several.shipTo).toEqual(["Dock 3"]);
    expect((await json<CustomerAddressDto>(address(t, q.id))).shipTos).toEqual(several.shipTos);
    slip = await text(await api(t.path(`/quotes/${q.id}/shipment.pdf`), { as: t.userId }));
    expect(slip).toContain("Dock 3");
    expect(slip).not.toContain("Plant 2");
    slip = await text(await api(t.path(`/quotes/${q.id}/shipment.pdf?addr=2`), { as: t.userId }));
    expect(slip).toContain("Plant 2");
    expect(slip).toContain("400 River Rd");
    expect(slip).toContain("Example Robotics LLC");
    expect(slip).not.toContain("Dock 3");
    slip = await text(
      await api(t.path(`/quotes/${q.id}/shipment.pdf?addr=3&to=Will%20call`), { as: t.userId }),
    );
    expect(slip).toContain("Will call");
    expect(slip).not.toContain("Plater Inc dock");
    expect(
      (await api(t.path(`/quotes/${q.id}/shipment.pdf?addr=4`), { as: t.userId })).status,
    ).toBe(409);
    expect(
      (await api(t.path(`/quotes/${q.id}/shipment.pdf?addr=0`), { as: t.userId })).status,
    ).toBe(400);

    // The sent PDF is the one that went out, whatever is saved later.
    await json(saveAddress(t, q.id, { billTo: "9 New Rd" }));
    const sent = await text(await api(t.path(`/quotes/${q.id}/pdf`), { as: t.userId }));
    expect(sent).toContain("100 Main St");
    expect(sent).not.toContain("9 New Rd");
  });

  it("refuses bad input, viewers' saves and other shops", async () => {
    const t = await setupTenant();
    const q = await newQuote(t, "Example Robotics LLC");
    expect((await saveAddress(t, q.id, { billTo: "a\nb\nc\nd\ne\nf" })).status).toBe(400);
    expect((await saveAddress(t, q.id, { billTo: "x".repeat(71) })).status).toBe(400);
    expect((await saveAddress(t, q.id, { billTo: "ok", shipTo: "y".repeat(71) })).status).toBe(400);
    const eleven = Array.from({ length: 11 }, (_, i) => `Dock ${i}`).join("\n\n");
    expect((await saveAddress(t, q.id, { billTo: "ok", shipTo: eleven })).status).toBe(400);

    const viewer = await addMember(t.orgId, "viewer");
    expect((await address(t, q.id, viewer)).status).toBe(200);
    expect((await saveAddress(t, q.id, { billTo: "100 Main St" }, viewer)).status).toBe(403);

    const other = await setupTenant();
    expect((await address(other, q.id)).status).toBe(404);
    expect((await saveAddress(other, q.id, { billTo: "100 Main St" })).status).toBe(404);
    expect((await address(t, q.id, other.userId)).status).toBeGreaterThanOrEqual(403);
  });
});
