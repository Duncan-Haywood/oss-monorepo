// Customer names as the shop's QuickBooks spells them (services/quickbooks-customers.ts,
// docs/QUICKBOOKS.md "Customer names as your books spell them"): typed once on a quote's card or
// the batch card, remembered per customer, and used in every later import file, single or batch,
// Online CSV or Desktop IIF. Blank forgets it; a refused download remembers nothing.
import type { InvoiceBatchDto, QuoteDetailDto, QuoteQuickBooksDto } from "@shared/api";
import type { CostInputs } from "@shared/costing";
import { describe, expect, it } from "vitest";
import { api, json, seedRateCard, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;

async function wonQuote(t: Tenant, customerCompany: string, inputs: Partial<CostInputs>) {
  const q = await json<QuoteDetailDto>(
    api(t.path("/quotes"), { method: "POST", as: t.userId, json: { customerCompany } }),
    201,
  );
  await json(
    api(t.path(`/quotes/${q.id}/lines`), {
      method: "POST",
      as: t.userId,
      json: { partNumber: "BRK-1", revision: "A", description: "Bracket", inputs },
    }),
    201,
  );
  await json(api(t.path(`/quotes/${q.id}/send`), { method: "POST", as: t.userId }));
  await json(
    api(t.path(`/quotes/${q.id}/outcome`), {
      method: "POST",
      as: t.userId,
      json: { outcome: "won", poNumber: "PO-1" },
    }),
  );
  return q;
}

async function shop() {
  const t = await setupTenant();
  const r = await seedRateCard(t);
  const inputs: Partial<CostInputs> = {
    quantities: [10],
    material: { materialId: r.al, blank: { shape: "weight", weightLb: 1 }, partsPerStock: null },
    operations: [{ machineId: r.mill, label: "OP10", setupMinutes: 30, cycleMinutesPerPart: 2 }],
  };
  const a = await wonQuote(t, "Example Robotics", inputs);
  const a2 = await wonQuote(t, "example  robotics", inputs);
  const long = await wonQuote(t, "Very Long Precision Aerospace Components Incorporated", inputs);
  return { t, inputs, a, a2, long };
}

const post = (t: Tenant, path: string, body: unknown) =>
  api(t.path(path), { method: "POST", as: t.userId, json: body });
const list = (t: Tenant) =>
  json<InvoiceBatchDto>(api(t.path("/quotes/invoice-batch"), { as: t.userId }));
const card = (t: Tenant, id: string) =>
  json<QuoteQuickBooksDto>(api(t.path(`/quotes/${id}/quickbooks`), { as: t.userId }));
/** The customer cell of each CSV data row. */
const csvCustomers = async (res: Response) =>
  (await res.text())
    .replace(/^\uFEFF/, "")
    .trim()
    .split("\r\n")
    .slice(1)
    .map((r) => /^[^,]*,("(?:[^"]|"")*"|[^,]*)/.exec(r)?.[1]);
/** The NAME column of each IIF TRNS row. */
const iifCustomers = async (res: Response) =>
  (await res.text())
    .trimEnd()
    .split("\r\n")
    .map((r) => r.split("\t"))
    .filter((r) => r[0] === "TRNS")
    .map((r) => r[5]);

describe("customer names as the books spell them", () => {
  it("remembers a name typed on one quote for the customer's other quotes and the batch", async () => {
    const { t, a, a2 } = await shop();
    expect((await card(t, a.id)).booksCustomer).toBeNull();
    const one = await post(t, `/quotes/${a.id}/quickbooks.csv`, {
      choices: [],
      dueDays: 30,
      customerName: "Example Robotics, LLC",
    });
    expect(one.status).toBe(200);
    expect(await csvCustomers(one)).toEqual(['"Example Robotics, LLC"']);
    // The other quote's customer differs only in case and spacing: same customer.
    expect((await card(t, a2.id)).booksCustomer).toBe("Example Robotics, LLC");
    const desktop = await post(t, `/quotes/${a2.id}/quickbooks.iif`, { choices: [], dueDays: 30 });
    expect(await iifCustomers(desktop)).toEqual(["Example Robotics, LLC"]);
    const by = new Map((await list(t)).items.map((i) => [i.quoteId, i]));
    expect(by.get(a.id)?.booksCustomer).toBe("Example Robotics, LLC");
    const batch = await post(t, "/quotes/quickbooks-batch.iif", {
      quoteIds: [a.id, a2.id],
      dueDays: 30,
    });
    expect(await iifCustomers(batch)).toEqual(["Example Robotics, LLC", "Example Robotics, LLC"]);
  });

  it("names a long customer on the batch card, so Desktop takes the file, and keeps the name", async () => {
    const { t, a, long } = await shop();
    const refused = await post(t, "/quotes/quickbooks-batch.iif", {
      quoteIds: [a.id, long.id],
      dueDays: 30,
    });
    expect(refused.status).toBe(400);
    expect(await refused.text()).toContain("Customer names in your QuickBooks");
    const ok = await post(t, "/quotes/quickbooks-batch.iif", {
      quoteIds: [a.id, long.id],
      dueDays: 30,
      customerNames: [{ customer: long.customerCompany, name: "Very Long Precision" }],
    });
    expect(ok.status).toBe(200);
    expect(await iifCustomers(ok)).toEqual(["Example Robotics", "Very Long Precision"]);
    // Remembered: the next file needs nothing typed, Online's too.
    const csv = await post(t, "/quotes/quickbooks-batch.csv", {
      quoteIds: [long.id],
      dueDays: 30,
    });
    expect(await csvCustomers(csv)).toEqual(["Very Long Precision"]);
    expect((await card(t, long.id)).booksCustomer).toBe("Very Long Precision");
  });

  it("forgets a name typed blank, and remembers nothing from a refused download", async () => {
    const { t, a, long } = await shop();
    await post(t, `/quotes/${a.id}/quickbooks.iif`, {
      choices: [],
      dueDays: 30,
      customerName: "Example Robotics, LLC",
    });
    expect((await card(t, a.id)).booksCustomer).toBe("Example Robotics, LLC");
    const blank = await post(t, `/quotes/${a.id}/quickbooks.csv`, {
      choices: [],
      dueDays: 30,
      customerName: "",
    });
    expect(await csvCustomers(blank)).toEqual(["Example Robotics"]);
    expect((await card(t, a.id)).booksCustomer).toBeNull();

    // Refused (the long customer has no short name): the name typed for a is not saved.
    const refused = await post(t, "/quotes/quickbooks-batch.iif", {
      quoteIds: [a.id, long.id],
      dueDays: 30,
      customerNames: [{ customer: "Example Robotics", name: "ER" }],
    });
    expect(refused.status).toBe(400);
    expect((await card(t, a.id)).booksCustomer).toBeNull();
  });

  it("ignores names for customers not in the file, and is per shop", async () => {
    const { t, a } = await shop();
    const res = await post(t, "/quotes/quickbooks-batch.csv", {
      quoteIds: [a.id],
      dueDays: 30,
      customerNames: [{ customer: "Northwind Fab", name: "Northwind" }],
    });
    expect(res.status).toBe(200);
    await post(t, `/quotes/${a.id}/quickbooks.csv`, {
      choices: [],
      dueDays: 30,
      customerName: "Example Robotics, LLC",
    });
    const other = await setupTenant();
    const r = await seedRateCard(other);
    const b = await wonQuote(other, "Example Robotics", {
      quantities: [10],
      material: { materialId: r.al, blank: { shape: "weight", weightLb: 1 }, partsPerStock: null },
      operations: [{ machineId: r.mill, label: "OP10", setupMinutes: 30, cycleMinutesPerPart: 2 }],
    });
    expect((await card(other, b.id)).booksCustomer).toBeNull();
    expect((await list(other)).items[0]?.booksCustomer).toBeNull();
  });
});
