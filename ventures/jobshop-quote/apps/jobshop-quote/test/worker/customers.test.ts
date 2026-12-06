// Customers (services/customers.ts): every company the shop has quoted, with counts, value and the
// saved address; the address edited from the list; the CSV; estimators save, viewers read; never
// across shops.
import type { QuoteDetailDto } from "@shared/api";
import type { CustomerAddressDto } from "@shared/customer-address";
import type { CustomersDto } from "@shared/customers";
import { describe, expect, it } from "vitest";
import { addMember, api, json, seedRateCard, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;

async function newQuote(t: Tenant, customerCompany: string, customerContact?: string) {
  const q = await json<QuoteDetailDto>(
    api(t.path("/quotes"), { method: "POST", as: t.userId, json: { customerCompany } }),
    201,
  );
  if (customerContact)
    await json(
      api(t.path(`/quotes/${q.id}`), { method: "PATCH", as: t.userId, json: { customerContact } }),
    );
  return q;
}

async function sentQuote(t: Tenant, company: string, mill: string) {
  const q = await newQuote(t, company);
  await json(
    api(t.path(`/quotes/${q.id}/lines`), {
      method: "POST",
      as: t.userId,
      json: {
        partNumber: "BRK-1001",
        revision: "A",
        inputs: {
          quantities: [10],
          material: null,
          customerSuppliedMaterial: true,
          operations: [
            { machineId: mill, label: "OP10", setupMinutes: 60, cycleMinutesPerPart: 6 },
          ],
        },
      },
    }),
    201,
  );
  await json(api(t.path(`/quotes/${q.id}/send`), { method: "POST", as: t.userId }));
  return q.id;
}

const list = (t: Tenant, as = t.userId) => json<CustomersDto>(api(t.path("/customers"), { as }));

const saveAddress = (
  t: Tenant,
  body: { company: string; billTo: string; shipTo?: string },
  as = t.userId,
) => api(t.path("/customers/address"), { method: "PUT", as, json: body });

describe("customers", () => {
  it("lists each customer once with counts, value and win rate", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    const won = await sentQuote(t, "Example Robotics LLC", r.mill);
    await json(
      api(t.path(`/quotes/${won}/outcome`), {
        method: "POST",
        as: t.userId,
        json: { outcome: "won", poNumber: "PO-1" },
      }),
    );
    await sentQuote(t, " example  robotics llc", r.mill);
    await newQuote(t, "Sample Aero Inc", "Pat Buyer");

    const dto = await list(t);
    expect(dto.truncated).toBe(false);
    expect(dto.customers.map((c) => c.company).sort()).toEqual([
      "Sample Aero Inc",
      "example robotics llc",
    ]);
    const ex = dto.customers.find((c) => c.key === "example robotics llc");
    expect(ex).toMatchObject({ quotes: 2, open: 1, won: 1, lost: 0, winRate: 1 });
    expect(ex?.wonCents).toBeGreaterThan(0);
    expect(ex?.openCents).toBeGreaterThan(0);
    expect(ex?.recent).toHaveLength(2);
    const aero = dto.customers.find((c) => c.key === "sample aero inc");
    expect(aero).toMatchObject({ quotes: 1, drafts: 1, contact: "Pat Buyer", winRate: null });
  });

  it("saves an address from the list that the quote's card then reads", async () => {
    const t = await setupTenant();
    const q = await newQuote(t, "Example Robotics LLC");
    const saved = await json<CustomerAddressDto>(
      saveAddress(t, {
        company: "EXAMPLE ROBOTICS  LLC",
        billTo: "100 Main St\nSpringfield, OH 45501",
        shipTo: "Dock 3\n\nPlant 2\n400 River Rd",
      }),
    );
    expect(saved).toMatchObject({ company: "Example Robotics LLC", shipTo: ["Dock 3"] });
    expect(saved.shipTos).toEqual([["Dock 3"], ["Plant 2", "400 River Rd"]]);
    const card = await json<CustomerAddressDto>(
      api(t.path(`/quotes/${q.id}/customer-address`), { as: t.userId }),
    );
    expect(card.billTo).toEqual(["100 Main St", "Springfield, OH 45501"]);
    const [c] = (await list(t)).customers;
    expect(c?.billTo).toEqual(["100 Main St", "Springfield, OH 45501"]);
    expect(c?.shipTo).toEqual(["Dock 3"]);
    expect(c?.shipTos).toEqual([["Dock 3"], ["Plant 2", "400 River Rd"]]);

    // Too long is refused, never cut; a company never quoted is a 404.
    expect(
      (await saveAddress(t, { company: "Example Robotics LLC", billTo: "x".repeat(71) })).status,
    ).toBe(400);
    expect((await saveAddress(t, { company: "Never Quoted Co", billTo: "1 Road" })).status).toBe(
      404,
    );
  });

  it("lets viewers read but not save, and never shows another shop's customers", async () => {
    const t = await setupTenant();
    await newQuote(t, "Example Robotics LLC");
    const viewer = await addMember(t.orgId, "viewer");
    expect((await list(t, viewer)).customers).toHaveLength(1);
    expect(
      (await saveAddress(t, { company: "Example Robotics LLC", billTo: "1 Road" }, viewer)).status,
    ).toBe(403);

    const other = await setupTenant();
    expect((await list(other)).customers).toEqual([]);
    expect(
      (await saveAddress(other, { company: "Example Robotics LLC", billTo: "1 Road" })).status,
    ).toBe(404);
    // A member of one shop cannot read the other's list.
    expect((await api(t.path("/customers"), { as: other.userId })).status).toBe(404);
  });

  it("exports the list as CSV, formula text defused", async () => {
    const t = await setupTenant();
    await newQuote(t, "=HYPERLINK(1) Inc");
    await newQuote(t, "Example Robotics LLC");
    await json(
      saveAddress(t, {
        company: "Example Robotics LLC",
        billTo: "100 Main St\nSpringfield, OH",
        shipTo: "Dock 3\n\nPlant 2\nDayton, OH",
      }),
    );
    const res = await api(t.path("/customers/customers.csv"), { as: t.userId });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toContain("text/csv");
    const csv = await res.text();
    const lines = csv
      .replace(/^\uFEFF/, "")
      .trim()
      .split("\r\n");
    expect(lines[0]).toMatch(/^Customer,Contact,Email,Quotes/);
    expect(lines).toHaveLength(3);
    expect(csv).toContain("'=HYPERLINK(1) Inc");
    expect(csv).toContain('"100 Main St, Springfield, OH"');
    // Several ship-tos share the one column, "; " between them.
    expect(csv).toContain('"Dock 3; Plant 2, Dayton, OH"');
  });

  it("merges two spellings of one customer, shares the address, and undoes it", async () => {
    const t = await setupTenant();
    const r = await seedRateCard(t);
    const won = await sentQuote(t, "Beta Inc", r.mill);
    await json(
      api(t.path(`/quotes/${won}/outcome`), {
        method: "POST",
        as: t.userId,
        json: { outcome: "won", poNumber: "PO-7" },
      }),
    );
    const machining = await newQuote(t, "Beta Machining");
    await newQuote(t, "Gamma Aero");
    await json(saveAddress(t, { company: "Beta Machining", billTo: "2 New Rd\nDayton, OH" }));
    const merge = (from: string, into: string, as = t.userId) =>
      api(t.path("/customers/merge"), { method: "POST", as, json: { from, into } });
    const unmerge = (from: string, as = t.userId) =>
      api(t.path("/customers/merge"), { method: "DELETE", as, json: { from } });

    const dto = await json<CustomersDto>(merge(" beta  INC", "Beta Machining"));
    expect(dto.customers.map((c) => c.company).sort()).toEqual(["Beta Machining", "Gamma Aero"]);
    const beta = dto.customers.find((c) => c.key === "beta machining");
    expect(beta).toMatchObject({ quotes: 2, won: 1, drafts: 1, mergedFrom: ["Beta Inc"] });
    expect(beta?.billTo).toEqual(["2 New Rd", "Dayton, OH"]);
    // The won quote's card, still spelled "Beta Inc", reads the merged customer's address.
    const card = await json<CustomerAddressDto>(
      api(t.path(`/quotes/${won}/customer-address`), { as: t.userId }),
    );
    expect(card).toMatchObject({ company: "Beta Inc", billTo: ["2 New Rd", "Dayton, OH"] });
    // A quote is never renamed by a merge.
    const sent = await json<QuoteDetailDto>(api(t.path(`/quotes/${won}`), { as: t.userId }));
    expect(sent.customerCompany).toBe("Beta Inc");
    // Saving from the old spelling's quote saves the customer's one address.
    await json(
      api(t.path(`/quotes/${won}/customer-address`), {
        method: "PUT",
        as: t.userId,
        json: { billTo: "3 Third St", shipTo: "" },
      }),
    );
    const after = await json<CustomerAddressDto>(
      api(t.path(`/quotes/${machining.id}/customer-address`), { as: t.userId }),
    );
    expect(after.billTo).toEqual(["3 Third St"]);
    const csv = await (await api(t.path("/customers/customers.csv"), { as: t.userId })).text();
    expect(csv.split("\r\n")[0]).toMatch(/,Merged from$/);
    expect(csv).toContain(",Beta Inc\r\n");

    // Merging Beta Machining on into Gamma takes Beta Inc along; the reverse is refused.
    const chained = await json<CustomersDto>(merge("Beta Machining", "Gamma Aero"));
    expect(chained.customers).toHaveLength(1);
    expect(chained.customers[0]?.mergedFrom).toEqual(["Beta Inc", "Beta Machining"]);
    expect((await merge("Gamma Aero", "Beta Inc")).status).toBe(409);

    const undone = await json<CustomersDto>(unmerge("Beta Machining"));
    expect(undone.customers.map((c) => c.company).sort()).toEqual(["Beta Machining", "Gamma Aero"]);
    expect(undone.customers.find((c) => c.key === "gamma aero")?.mergedFrom).toEqual(["Beta Inc"]);
    expect((await unmerge("Beta Machining")).status).toBe(404);
  });

  it("refuses bad merges, viewers and another shop's customers", async () => {
    const t = await setupTenant();
    await newQuote(t, "Beta Inc");
    await newQuote(t, "Beta Machining");
    const merge = (body: unknown, as = t.userId, tenant = t) =>
      api(tenant.path("/customers/merge"), { method: "POST", as, json: body });
    expect((await merge({ from: "Beta Inc", into: "beta inc " })).status).toBe(400);
    expect((await merge({ from: "Beta Inc", into: "Nobody LLC" })).status).toBe(404);
    expect((await merge({ from: "Beta Inc" })).status).toBe(400);
    expect((await merge({ from: "Beta Inc", into: "Beta Machining", x: 1 })).status).toBe(400);
    const viewer = await addMember(t.orgId, "viewer");
    expect((await merge({ from: "Beta Inc", into: "Beta Machining" }, viewer)).status).toBe(403);
    expect(
      (
        await api(t.path("/customers/merge"), {
          method: "DELETE",
          as: viewer,
          json: { from: "Beta Inc" },
        })
      ).status,
    ).toBe(403);
    const other = await setupTenant();
    await newQuote(other, "Beta Inc");
    expect(
      (await merge({ from: "Beta Inc", into: "Beta Machining" }, other.userId, other)).status,
    ).toBe(404);
    // The first shop's merge never shows in the other's list.
    await json(merge({ from: "Beta Inc", into: "Beta Machining" }));
    expect((await list(other)).customers[0]?.mergedFrom).toEqual([]);
  });
});
