// The customer list (routes/org/customers.ts): every quoted customer with its saved address, and
// saving an address by the customer's name without opening a quote. The quote page reads the same
// row; names the shop never quoted are refused; viewers read; other shops see nothing.
import type { QuoteDetailDto } from "@shared/api";
import type { CustomerAddressDto } from "@shared/customer-address";
import type { CustomerListDto } from "@shared/customers";
import { describe, expect, it } from "vitest";
import { addMember, api, json, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;

const newQuote = (t: Tenant, customerCompany: string) =>
  json<QuoteDetailDto>(
    api(t.path("/quotes"), { method: "POST", as: t.userId, json: { customerCompany } }),
    201,
  );

const list = (t: Tenant, as = t.userId) => api(t.path("/customers"), { as });

const save = (
  t: Tenant,
  body: { company: string; billTo: string; shipTo?: string },
  as = t.userId,
) => api(t.path("/customers/address"), { method: "PUT", as, json: body });

describe("customer list", () => {
  it("lists quoted customers once each and saves an address by name", async () => {
    const t = await setupTenant();
    const first = await newQuote(t, "example robotics llc");
    const second = await newQuote(t, "Example Robotics LLC");
    await newQuote(t, "Other Co");

    let customers = await json<CustomerListDto>(list(t));
    expect(customers.items).toHaveLength(2);
    expect(customers.withoutAddress).toBe(2);
    const robotics = customers.items.find((r) => r.company === "Example Robotics LLC");
    expect(robotics).toMatchObject({ quotes: 2, won: 0, lastQuoteId: second.id, billTo: [] });

    const saved = await json<CustomerAddressDto>(
      save(t, { company: "  EXAMPLE robotics LLC", billTo: "100 Main St\nSpringfield, OH 45501" }),
    );
    expect(saved.billTo).toEqual(["100 Main St", "Springfield, OH 45501"]);

    // The quote page reads the address saved from the list.
    const onQuote = await json<CustomerAddressDto>(
      api(t.path(`/quotes/${first.id}/customer-address`), { as: t.userId }),
    );
    expect(onQuote.billTo).toEqual(["100 Main St", "Springfield, OH 45501"]);

    customers = await json<CustomerListDto>(list(t));
    expect(customers.withoutAddress).toBe(1);
    expect(customers.items.find((r) => r.company === "Example Robotics LLC")?.billTo).toEqual([
      "100 Main St",
      "Springfield, OH 45501",
    ]);

    // Both blank forgets it.
    await json(save(t, { company: "Example Robotics LLC", billTo: "", shipTo: "" }));
    customers = await json<CustomerListDto>(list(t));
    expect(customers.withoutAddress).toBe(2);
  });

  it("refuses unknown names, bad input, viewers' saves and other shops", async () => {
    const t = await setupTenant();
    await newQuote(t, "Example Robotics LLC");
    expect((await save(t, { company: "Never Quoted Inc", billTo: "1 Rd" })).status).toBe(404);
    expect((await save(t, { company: "   ", billTo: "1 Rd" })).status).toBe(400);
    expect(
      (await save(t, { company: "Example Robotics LLC", billTo: "a\nb\nc\nd\ne\nf" })).status,
    ).toBe(400);

    const viewer = await addMember(t.orgId, "viewer");
    expect((await list(t, viewer)).status).toBe(200);
    expect(
      (await save(t, { company: "Example Robotics LLC", billTo: "1 Rd" }, viewer)).status,
    ).toBe(403);

    const other = await setupTenant();
    expect((await json<CustomerListDto>(list(other))).items).toEqual([]);
    expect((await save(other, { company: "Example Robotics LLC", billTo: "1 Rd" })).status).toBe(
      404,
    );
    expect((await list(t, other.userId)).status).toBeGreaterThanOrEqual(403);
  });
});
