// QuickBooks Online (services/quickbooks.ts, docs/QUICKBOOKS.md): an admin connects the shop's
// company through Intuit's OAuth (the fake gateway in tests), and an estimator sends a won quote as
// an invoice at its quoted breaks. Refused: a quote not won, no connection, a quantity never quoted,
// a line with several breaks and no pick, another currency's books, a second send, the wrong role,
// and anything across shops.
import type {
  QuickBooksCustomersDto,
  QuickBooksItemsDto,
  QuickBooksStatusDto,
  QuoteDetailDto,
  QuoteQuickBooksDto,
} from "@shared/api";
import type { CostInputs } from "@shared/costing";
import type { CreatedCustomerLinkDto } from "@shared/customer-link";
import { fakeQuickBooks, fakeQuickBooksSettings } from "@worker/ports/accounting";
import { afterEach, describe, expect, it } from "vitest";
import { addMember, api, BASE, json, seedRateCard, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;

afterEach(() => {
  fakeQuickBooksSettings.value = "USD";
});

async function quoteWith(t: Tenant, lines: { partNumber: string; inputs: Partial<CostInputs> }[]) {
  const q = await json<QuoteDetailDto>(
    api(t.path("/quotes"), {
      method: "POST",
      as: t.userId,
      json: { customerCompany: "Example Robotics LLC" },
    }),
    201,
  );
  for (const l of lines) {
    await json(
      api(t.path(`/quotes/${q.id}/lines`), {
        method: "POST",
        as: t.userId,
        json: {
          partNumber: l.partNumber,
          revision: "B",
          description: "Motor bracket",
          inputs: l.inputs,
        },
      }),
      201,
    );
  }
  await json(api(t.path(`/quotes/${q.id}/send`), { method: "POST", as: t.userId }));
  return json<QuoteDetailDto>(api(t.path(`/quotes/${q.id}`), { as: t.userId }));
}

const win = (t: Tenant, id: string) =>
  json(
    api(t.path(`/quotes/${id}/outcome`), {
      method: "POST",
      as: t.userId,
      json: { outcome: "won", poNumber: "PO-7781" },
    }),
  );

/** Connect through the fake Intuit page: start as `as`, then follow the callback as the same user. */
async function connect(t: Tenant, as = t.userId) {
  const { url } = await json<{ url: string }>(
    api(t.path("/quickbooks/connect"), { method: "POST", as }),
  );
  const res = await api(url.replace(BASE, ""), { as, redirect: "manual" });
  expect(res.status).toBe(302);
  return res.headers.get("Location") ?? "";
}

const status = (t: Tenant) =>
  json<QuickBooksStatusDto>(api(t.path("/quickbooks"), { as: t.userId }));

const send = (t: Tenant, quoteId: string, choices: unknown[] = [], as = t.userId) =>
  api(t.path(`/quotes/${quoteId}/quickbooks`), { method: "POST", as, json: { choices } });

/** Save a bill-to for the quote's customer, as the quote page's address card does. */
const saveBillTo = (t: Tenant, quoteId: string, billTo: string) =>
  json(
    api(t.path(`/quotes/${quoteId}/customer-address`), {
      method: "PUT",
      as: t.userId,
      json: { billTo, shipTo: "" },
    }),
  );

const booksOf = async (t: Tenant) => {
  const realmId = (await status(t)).connection?.realmId ?? "";
  return fakeQuickBooks.books(realmId);
};

async function setup() {
  const t = await setupTenant();
  const r = await seedRateCard(t);
  const one = (quantities: number[]): Partial<CostInputs> => ({
    quantities,
    material: { materialId: r.al, blank: { shape: "weight", weightLb: 1 }, partsPerStock: null },
    operations: [{ machineId: r.mill, label: "OP10", setupMinutes: 30, cycleMinutesPerPart: 2 }],
  });
  return { t, r, one };
}

describe("QuickBooks connection", () => {
  it("connects through Intuit's consent for an admin, and disconnects", async () => {
    const { t } = await setup();
    expect((await status(t)).connection).toBeNull();
    expect((await status(t)).available).toBe(true);
    const location = await connect(t);
    expect(location).toBe(`/app/${t.orgId}/rate-card?quickbooks_connected=1#quickbooks`);
    const s = await status(t);
    expect(s.mode).toBe("fake");
    expect(s.connection?.realmId).toMatch(/^9130\d+$/);

    const revokedBefore = fakeQuickBooks.revoked.length;
    const after = await json<QuickBooksStatusDto>(
      api(t.path("/quickbooks"), { method: "DELETE", as: t.userId }),
    );
    expect(after.connection).toBeNull();
    expect(fakeQuickBooks.revoked.length).toBe(revokedBefore + 1);
  });

  it("lets only owners and admins connect, and a state works once, for the user who started it", async () => {
    const { t } = await setup();
    const estimator = await addMember(t.orgId, "estimator");
    const viewer = await addMember(t.orgId, "viewer");
    for (const as of [estimator, viewer]) {
      expect((await api(t.path("/quickbooks/connect"), { method: "POST", as })).status).toBe(403);
      expect((await api(t.path("/quickbooks"), { method: "DELETE", as })).status).toBe(403);
    }
    const admin = await addMember(t.orgId, "admin");
    const { url } = await json<{ url: string }>(
      api(t.path("/quickbooks/connect"), { method: "POST", as: admin }),
    );
    // Another member following the admin's link gets nothing, and the state is spent.
    const stolen = await api(url.replace(BASE, ""), { as: estimator, redirect: "manual" });
    expect(stolen.headers.get("Location")).toBe("/app?quickbooks_error=unknown_state");
    const replay = await api(url.replace(BASE, ""), { as: admin, redirect: "manual" });
    expect(replay.headers.get("Location")).toBe("/app?quickbooks_error=unknown_state");
    expect((await status(t)).connection).toBeNull();
  });

  it("is per shop: another shop's member cannot read or change it", async () => {
    const { t } = await setup();
    await connect(t);
    const other = await setupTenant();
    expect((await api(t.path("/quickbooks"), { as: other.userId })).status).toBe(404);
    expect(
      (await api(t.path("/quickbooks/connect"), { method: "POST", as: other.userId })).status,
    ).toBe(404);
    expect((await status(other)).connection).toBeNull();
  });
});

describe("a won quote as a QuickBooks invoice", () => {
  it("bills each part at its quoted break with the PO, once", async () => {
    const { t, one } = await setup();
    const q = await quoteWith(t, [
      { partNumber: "BRK-1001", inputs: one([50]) },
      { partNumber: "SPC-220", inputs: one([10, 100]) },
    ]);
    await win(t, q.id);
    await connect(t);
    const [brk, spc] = q.lines;
    const spc100 = spc?.breaks?.find((b) => b.quantity === 100);
    const brk50 = brk?.breaks?.[0];
    if (!brk || !spc || !spc100 || !brk50) throw new Error("lines not priced");

    const before = await json<QuoteQuickBooksDto>(
      api(t.path(`/quotes/${q.id}/quickbooks`), { as: t.userId }),
    );
    expect(before.invoice).toBeNull();
    expect(before.connected).toBe(true);
    expect(before.docNumber).toBe(`Q${q.quoteNumber}`);
    expect(before.memo).toBe(`Your PO PO-7781. Work order 1001. Per our quote Q-${q.quoteNumber}.`);

    // SPC-220 was quoted at 10 and 100: without a pick it is refused by name.
    const unpicked = await send(t, q.id);
    expect(unpicked.status).toBe(400);
    expect(await unpicked.text()).toContain("SPC-220");
    // A quantity never quoted is refused, never priced.
    const unquoted = await send(t, q.id, [{ lineId: spc.id, quantity: 60 }]);
    expect(unquoted.status).toBe(400);
    expect(await unquoted.text()).toContain("not quoted at a quantity of 60");

    const sent = await json<QuoteQuickBooksDto>(send(t, q.id, [{ lineId: spc.id, quantity: 100 }]));
    expect(sent.invoice?.docNumber).toBe(`Q${q.quoteNumber}`);
    expect(sent.invoice?.totalCents).toBe(brk50.totalCents + spc100.totalCents);
    expect(sent.invoice?.lines.map((l) => [l.partNumber, l.quantity])).toEqual([
      ["BRK-1001", 50],
      ["SPC-220", 100],
    ]);

    const books = await booksOf(t);
    const invoice = [...books.invoices.values()].find((i) => i.docNumber === `Q${q.quoteNumber}`);
    expect(invoice?.totalCents).toBe(sent.invoice?.totalCents);
    expect(invoice?.customerMemo).toBe(
      `Your PO PO-7781. Work order 1001. Per our quote Q-${q.quoteNumber}.`,
    );
    // No bill-to saved: none is sent, so QuickBooks fills in the customer's own.
    expect(invoice?.billAddr).toBeUndefined();
    expect(invoice?.shipAddr).toBeUndefined();
    expect(invoice?.lines).toEqual([
      expect.objectContaining({
        description: "BRK-1001 Rev B, Motor bracket",
        qty: 50,
        unitPriceCents: brk50.unitPriceCents,
        amountCents: brk50.totalCents,
      }),
      expect.objectContaining({
        description: "SPC-220 Rev B, Motor bracket",
        qty: 100,
        unitPriceCents: spc100.unitPriceCents,
        amountCents: spc100.totalCents,
      }),
    ]);
    const customer = books.customers.get(invoice?.customerId ?? "");
    expect(customer?.displayName).toBe("Example Robotics LLC");
    const item = books.items.get(invoice?.lines[0]?.itemId ?? "");
    expect(item?.name).toBe("Machined parts");

    // Once only.
    const again = await send(t, q.id, [{ lineId: spc.id, quantity: 100 }]);
    expect(again.status).toBe(409);
    expect(books.invoices.size).toBe(1);
    // Disconnecting keeps the record of what was sent.
    await json(api(t.path("/quickbooks"), { method: "DELETE", as: t.userId }));
    const kept = await json<QuoteQuickBooksDto>(
      api(t.path(`/quotes/${q.id}/quickbooks`), { as: t.userId }),
    );
    expect(kept.invoice?.docNumber).toBe(`Q${q.quoteNumber}`);
    expect(kept.connected).toBe(false);
  });

  it("uses the breaks the customer accepted online and leaves off what they did not order", async () => {
    const { t, one } = await setup();
    const q = await quoteWith(t, [
      { partNumber: "BRK-1001", inputs: one([10, 100]) },
      { partNumber: "SPC-220", inputs: one([10, 100]) },
    ]);
    const link = await json<CreatedCustomerLinkDto>(
      api(t.path(`/quotes/${q.id}/customer-links`), { method: "POST", as: t.userId }),
      201,
    );
    const token = decodeURIComponent(link.url.split("/q/")[1] ?? "");
    const first = q.lines[0]?.id ?? "";
    await json(
      api(`/api/quote-links/${encodeURIComponent(token)}/respond`, {
        method: "POST",
        json: {
          decision: "accept",
          name: "Sam Buyer",
          poNumber: "PO-4471",
          choices: [{ lineId: first, quantity: 100 }],
        },
      }),
    );
    await connect(t);
    const info = await json<QuoteQuickBooksDto>(
      api(t.path(`/quotes/${q.id}/quickbooks`), { as: t.userId }),
    );
    expect(info.accepted).toEqual([{ lineId: first, quantity: 100 }]);
    const sent = await json<QuoteQuickBooksDto>(send(t, q.id));
    expect(sent.invoice?.lines.map((l) => [l.partNumber, l.quantity])).toEqual([["BRK-1001", 100]]);
    expect(sent.invoice?.totalCents).toBe(
      q.lines[0]?.breaks?.find((b) => b.quantity === 100)?.totalCents,
    );
  });

  it("is refused before the win, without a connection, for a viewer, and across shops", async () => {
    const { t, one } = await setup();
    const q = await quoteWith(t, [{ partNumber: "BRK-1001", inputs: one([25]) }]);
    await connect(t);
    const early = await send(t, q.id);
    expect(early.status).toBe(409);
    expect(await early.text()).toContain("won quote");
    await win(t, q.id);
    const viewer = await addMember(t.orgId, "viewer");
    expect((await send(t, q.id, [], viewer)).status).toBe(403);
    // A viewer may read what would be sent.
    expect((await api(t.path(`/quotes/${q.id}/quickbooks`), { as: viewer })).status).toBe(200);
    const other = await setupTenant();
    expect((await api(t.path(`/quotes/${q.id}/quickbooks`), { as: other.userId })).status).toBe(
      404,
    );
    expect((await send(t, q.id, [], other.userId)).status).toBe(404);
    // Another shop's own path to this quote id finds nothing either.
    expect((await api(other.path(`/quotes/${q.id}/quickbooks`), { as: other.userId })).status).toBe(
      404,
    );

    await json(api(t.path("/quickbooks"), { method: "DELETE", as: t.userId }));
    const unconnected = await send(t, q.id);
    expect(unconnected.status).toBe(409);
    expect(await unconnected.text()).toContain("Connect QuickBooks first");
  });

  it("refuses books kept in another currency, and sends once they match", async () => {
    const { t, one } = await setup();
    const q = await quoteWith(t, [{ partNumber: "BRK-1001", inputs: one([25]) }]);
    await win(t, q.id);
    await connect(t);
    fakeQuickBooksSettings.value = "CAD";
    const res = await send(t, q.id);
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("keeps its books in CAD");
    expect((await booksOf(t)).invoices.size).toBe(0);
    fakeQuickBooksSettings.value = "USD";
    expect((await send(t, q.id)).status).toBe(200);
  });

  it("reuses an invoice already in QuickBooks under the quote's number only at the same total", async () => {
    const { t, one } = await setup();
    const q = await quoteWith(t, [{ partNumber: "BRK-1001", inputs: one([25]) }]);
    await win(t, q.id);
    await connect(t);
    const books = await booksOf(t);
    const income = await books.ensureAccount({ name: "Sales", accountType: "Income" });
    const item = await books.ensureItem({
      name: "Other",
      type: "Service",
      incomeAccountId: income.id,
    });
    const c = await books.upsertCustomer({ displayName: "Someone Else" });
    await books.createInvoice({
      customerId: c.id,
      docNumber: `Q${q.quoteNumber}`,
      lines: [{ itemId: item.id, amountCents: 100 }],
    });
    const res = await send(t, q.id);
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("for a different amount");
    expect(books.invoices.size).toBe(1);
  });
});

// The send uses the customer's name as the shop's books spell it (docs/QUICKBOOKS.md, "Customer
// names as your books spell them"), the same name the import files use: typed on the card or
// remembered, else the quote's company.
describe("the send's customer, as the books name it", () => {
  const card = (t: Tenant, id: string) =>
    json<QuoteQuickBooksDto>(api(t.path(`/quotes/${id}/quickbooks`), { as: t.userId }));
  const sendAs = (t: Tenant, id: string, customerName: string) =>
    api(t.path(`/quotes/${id}/quickbooks`), {
      method: "POST",
      as: t.userId,
      json: { choices: [], customerName },
    });
  const customerOf = async (t: Tenant, sent: QuoteQuickBooksDto) => {
    const books = await booksOf(t);
    const inv = [...books.invoices.values()].find((i) => i.docNumber === sent.invoice?.docNumber);
    return books.customers.get(inv?.customerId ?? "");
  };
  async function twoWon() {
    const { t, one } = await setup();
    const a = await quoteWith(t, [{ partNumber: "BRK-1001", inputs: one([25]) }]);
    const b = await quoteWith(t, [{ partNumber: "BRK-1002", inputs: one([25]) }]);
    await win(t, a.id);
    await win(t, b.id);
    await connect(t);
    return { t, a, b };
  }

  it("uses the name remembered from a file, and an existing customer as it is", async () => {
    const { t, a, b } = await twoWon();
    const books = await booksOf(t);
    const existing = await books.upsertCustomer({
      displayName: "Example Robotics, LLC",
      companyName: "Example Robotics",
      email: "ap@example.com",
    });
    // Typed once, on a download for the other quote.
    const file = await api(t.path(`/quotes/${b.id}/quickbooks.csv`), {
      method: "POST",
      as: t.userId,
      json: { choices: [], dueDays: 30, customerName: "Example Robotics, LLC" },
    });
    expect(file.status).toBe(200);
    expect((await card(t, a.id)).booksCustomer).toBe("Example Robotics, LLC");

    const upserts = books.calls.filter((c) => c.method === "upsertCustomer").length;
    const sent = await json<QuoteQuickBooksDto>(send(t, a.id));
    const customer = await customerOf(t, sent);
    expect(customer?.id).toBe(existing.id);
    // Found, not upserted: the shop's record keeps its own company name and email.
    expect(books.calls.filter((c) => c.method === "upsertCustomer").length).toBe(upserts);
    expect(customer).toMatchObject({ companyName: "Example Robotics", email: "ap@example.com" });
    // No second customer under the quote's spelling.
    expect([...books.customers.values()].map((c) => c.displayName)).toEqual([
      "Example Robotics, LLC",
    ]);
  });

  it("adds a name typed on the send, with the quote's company, and remembers it", async () => {
    const { t, a, b } = await twoWon();
    const sent = await json<QuoteQuickBooksDto>(sendAs(t, a.id, "  Example   Robotics West "));
    expect(await customerOf(t, sent)).toMatchObject({
      displayName: "Example Robotics West",
      companyName: "Example Robotics LLC",
    });
    // Remembered for the customer's next quote, sent or downloaded.
    expect((await card(t, b.id)).booksCustomer).toBe("Example Robotics West");
    const next = await json<QuoteQuickBooksDto>(send(t, b.id));
    expect((await customerOf(t, next))?.displayName).toBe("Example Robotics West");
  });

  it("goes back to the quote's company on a blank name, and forgets the remembered one", async () => {
    const { t, a, b } = await twoWon();
    await json(sendAs(t, a.id, "Example Robotics West"));
    const sent = await json<QuoteQuickBooksDto>(sendAs(t, b.id, ""));
    expect((await customerOf(t, sent))?.displayName).toBe("Example Robotics LLC");
    expect((await card(t, a.id)).booksCustomer).toBeNull();
  });

  it("sends a Customer:Job name to the job QuickBooks has, and never creates one", async () => {
    const { t, a } = await twoWon();
    const books = await booksOf(t);
    const missing = await sendAs(t, a.id, "Example Robotics:Line 4 retrofit");
    expect(missing.status).toBe(409);
    expect(await missing.text()).toContain('no customer or job named \\"Line 4 retrofit\\"');
    expect(books.customers.size).toBe(0);
    expect(books.invoices.size).toBe(0);
    // A refused send remembers nothing.
    expect((await card(t, a.id)).booksCustomer).toBeNull();

    // QuickBooks Online keeps a job's own name unique; the fake stands one in by that name.
    const job = await books.upsertCustomer({ displayName: "Line 4 retrofit" });
    const sent = await json<QuoteQuickBooksDto>(
      sendAs(t, a.id, "Example Robotics:Line 4 retrofit"),
    );
    expect((await customerOf(t, sent))?.id).toBe(job.id);
    expect(books.customers.size).toBe(1);
    expect((await card(t, a.id)).booksCustomer).toBe("Example Robotics:Line 4 retrofit");
  });

  it("refuses a name over 41 characters", async () => {
    const { t, a } = await twoWon();
    const res = await sendAs(t, a.id, "x".repeat(42));
    expect(res.status).toBe(400);
    expect((await booksOf(t)).invoices.size).toBe(0);
  });
});

describe("the company's customer list for the send card", () => {
  const customers = (t: Tenant, as = t.userId) => api(t.path("/quickbooks/customers"), { as });

  it("lists customers and jobs by full name for estimators, after a connection", async () => {
    const { t } = await setup();
    expect((await customers(t)).status).toBe(409);
    await connect(t);
    const books = await booksOf(t);
    const acme = await books.upsertCustomer({
      displayName: "Example Robotics, LLC",
      companyName: "Example Robotics",
    });
    books.addJob(acme.id, "Line 4 retrofit");
    await books.upsertCustomer({ displayName: "Zed Machine" });
    const estimator = await addMember(t.orgId, "estimator");
    const d = await json<QuickBooksCustomersDto>(customers(t, estimator));
    expect(d).toEqual({
      customers: [
        { name: "Example Robotics, LLC", company: "Example Robotics", job: false },
        { name: "Example Robotics, LLC:Line 4 retrofit", company: null, job: true },
        { name: "Zed Machine", company: null, job: false },
      ],
      truncated: false,
    });
    // Reading the list changes nothing in the books.
    expect(books.customers.size).toBe(3);
  });

  it("is refused for a viewer and across shops", async () => {
    const { t } = await setup();
    await connect(t);
    const viewer = await addMember(t.orgId, "viewer");
    expect((await customers(t, viewer)).status).toBe(403);
    const other = await setupTenant();
    const res = await api(t.path("/quickbooks/customers"), { as: other.userId });
    expect(res.status).toBe(404);
  });

  it("sends to a job picked from the list", async () => {
    const { t, one } = await setup();
    const q = await quoteWith(t, [{ partNumber: "BRK-1001", inputs: one([25]) }]);
    await win(t, q.id);
    await connect(t);
    const books = await booksOf(t);
    const acme = await books.upsertCustomer({ displayName: "Example Robotics, LLC" });
    const job = books.addJob(acme.id, "Line 4 retrofit");
    const { customers: list } = await json<QuickBooksCustomersDto>(customers(t));
    const picked = list.find((c) => c.job)?.name ?? "";
    const sent = await json<QuoteQuickBooksDto>(
      api(t.path(`/quotes/${q.id}/quickbooks`), {
        method: "POST",
        as: t.userId,
        json: { choices: [], customerName: picked },
      }),
    );
    const inv = [...books.invoices.values()].find((i) => i.docNumber === sent.invoice?.docNumber);
    expect(inv?.customerId).toBe(job.id);
    expect(books.customers.size).toBe(2);
  });
});

describe("the shop's own QuickBooks item and income account", () => {
  const setItem = (t: Tenant, itemId: string | null, as = t.userId) =>
    api(t.path("/quickbooks/item"), { method: "PUT", as, json: { itemId } });
  const items = (t: Tenant, as = t.userId) => api(t.path("/quickbooks/items"), { as });

  async function withSaleItems(t: Tenant) {
    const books = await booksOf(t);
    const machining = await books.ensureAccount({
      name: "Machining Income",
      accountType: "Income",
    });
    const own = await books.ensureItem({
      name: "CNC machining",
      type: "Service",
      incomeAccountId: machining.id,
    });
    // An Inventory item, as QuickBooks Plus companies have: never a choice for quote lines.
    books.items.set("inv-1", {
      id: "inv-1",
      syncToken: "0",
      name: "Bar stock",
      type: "Inventory",
      incomeAccountId: machining.id,
    });
    return { books, own, machining };
  }

  it("lists the company's sale items, saves a choice, and bills won quotes with it", async () => {
    const { t, one } = await setup();
    const q = await quoteWith(t, [{ partNumber: "BRK-1001", inputs: one([25]) }]);
    await win(t, q.id);
    await connect(t);
    const { books, own, machining } = await withSaleItems(t);

    const listed = await json<QuickBooksItemsDto>(items(t));
    expect(listed.current).toBeNull();
    expect(listed.defaultItemName).toBe("Machined parts");
    expect(listed.defaultAccountName).toBe("Sales of Product Income");
    expect(listed.items).toEqual([
      { id: own.id, name: "CNC machining", type: "Service", incomeAccountName: "Machining Income" },
    ]);
    expect((await status(t)).connection?.invoiceItem).toEqual({
      id: null,
      name: "Machined parts",
      custom: false,
    });

    const saved = await json<QuickBooksItemsDto>(setItem(t, own.id));
    expect(saved.current).toEqual({ id: own.id, name: "CNC machining" });
    expect((await status(t)).connection?.invoiceItem).toEqual({
      id: own.id,
      name: "CNC machining",
      custom: true,
    });

    expect((await send(t, q.id)).status).toBe(200);
    const invoice = [...books.invoices.values()][0];
    expect(invoice?.lines.map((l) => l.itemId)).toEqual([own.id]);
    // The default item and account were never created.
    expect(await books.findItemByName("Machined parts")).toBeNull();
    expect(await books.findAccountByName("Sales of Product Income")).toBeNull();
    expect(books.items.get(own.id)?.incomeAccountId).toBe(machining.id);
  });

  it("goes back to Machined parts on null", async () => {
    const { t, one } = await setup();
    const q = await quoteWith(t, [{ partNumber: "BRK-1001", inputs: one([25]) }]);
    await win(t, q.id);
    await connect(t);
    const { books, own } = await withSaleItems(t);
    await json(setItem(t, own.id));
    const cleared = await json<QuickBooksItemsDto>(setItem(t, null));
    expect(cleared.current).toBeNull();
    expect((await send(t, q.id)).status).toBe(200);
    const invoice = [...books.invoices.values()][0];
    expect(books.items.get(invoice?.lines[0]?.itemId ?? "")?.name).toBe("Machined parts");
  });

  it("refuses an unknown, inactive or Inventory item, and refuses the send if the item went inactive", async () => {
    const { t, one } = await setup();
    const q = await quoteWith(t, [{ partNumber: "BRK-1001", inputs: one([25]) }]);
    await win(t, q.id);
    await connect(t);
    const { books, own } = await withSaleItems(t);

    const unknown = await setItem(t, "no-such-item");
    expect(unknown.status).toBe(400);
    expect(await unknown.text()).toContain("not in QuickBooks");
    const inventory = await setItem(t, "inv-1");
    expect(inventory.status).toBe(400);
    expect(await inventory.text()).toContain("Inventory item");

    await json(setItem(t, own.id));
    books.inactiveItems.add(own.id);
    const res = await send(t, q.id);
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("is no longer active in QuickBooks");
    expect(books.invoices.size).toBe(0);
    expect(
      (await json<QuoteQuickBooksDto>(api(t.path(`/quotes/${q.id}/quickbooks`), { as: t.userId })))
        .invoice,
    ).toBeNull();
  });

  it("is an admin's choice, per shop, and forgotten when another company is connected", async () => {
    const { t } = await setup();
    await connect(t);
    const { own } = await withSaleItems(t);
    const estimator = await addMember(t.orgId, "estimator");
    expect((await items(t, estimator)).status).toBe(403);
    expect((await setItem(t, own.id, estimator)).status).toBe(403);
    const other = await setupTenant();
    expect((await setItem(t, own.id, other.userId)).status).toBe(404);
    expect((await items(t, other.userId)).status).toBe(404);
    // The other shop has no connection of its own.
    const theirs = await setItem(other, own.id, other.userId);
    expect(theirs.status).toBe(409);

    await json(setItem(t, own.id));
    // Reconnecting (the fake gives a new company each time) falls back to the default.
    await connect(t);
    expect((await status(t)).connection?.invoiceItem.custom).toBe(false);
    expect((await json<QuickBooksItemsDto>(items(t))).current).toBeNull();
  });
});

describe("Won quote as a QuickBooks import file", () => {
  const csv = (t: Tenant, quoteId: string, body: unknown, as = t.userId) =>
    api(t.path(`/quotes/${quoteId}/quickbooks.csv`), { method: "POST", as, json: body });

  it("downloads the planned invoice without a connection, for any member, and records nothing", async () => {
    const { t, one } = await setup();
    const q = await quoteWith(t, [
      { partNumber: "BRK-1001", inputs: one([50]) },
      { partNumber: "SPC-220", inputs: one([10, 100]) },
    ]);
    const [brk, spc] = q.lines;
    const spc100 = spc?.breaks?.find((b) => b.quantity === 100);
    const brk50 = brk?.breaks?.[0];
    if (!brk || !spc || !spc100 || !brk50) throw new Error("lines not priced");

    // Not won yet: refused.
    expect((await csv(t, q.id, { choices: [], dueDays: 30 })).status).toBe(409);
    await win(t, q.id);

    const info = await json<QuoteQuickBooksDto>(
      api(t.path(`/quotes/${q.id}/quickbooks`), { as: t.userId }),
    );
    expect(info.connected).toBe(false);
    expect(info.defaultDueDays).toBe(30);

    const unpicked = await csv(t, q.id, { choices: [], dueDays: 30 });
    expect(unpicked.status).toBe(400);
    expect(await unpicked.text()).toContain("SPC-220");
    expect((await csv(t, q.id, { choices: [], dueDays: 400 })).status).toBe(400);

    const viewer = await addMember(t.orgId, "viewer");
    const res = await csv(
      t,
      q.id,
      { choices: [{ lineId: spc.id, quantity: 100 }], dueDays: 15 },
      viewer,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("Content-Disposition")).toContain(
      `invoice-Q${q.quoteNumber}-quickbooks.csv`,
    );
    const rows = (await res.text())
      .replace(/^\uFEFF/, "")
      .trim()
      .split("\r\n");
    expect(rows[0]).toBe(
      "Invoice No,Customer,Invoice Date,Due Date,Product/Service,Description,Qty,Rate,Amount,Message on invoice",
    );
    const dollars = (c: number) => (c / 100).toFixed(2);
    const memo = `Your PO PO-7781. Work order 1001. Per our quote Q-${q.quoteNumber}.`;
    expect(rows.slice(1).map((r) => r.split(",").slice(4, 9))).toEqual([
      ["Machined parts", '"BRK-1001 Rev B', ' Motor bracket"', "50", dollars(brk50.unitPriceCents)],
      [
        "Machined parts",
        '"SPC-220 Rev B',
        ' Motor bracket"',
        "100",
        dollars(spc100.unitPriceCents),
      ],
    ]);
    for (const r of rows.slice(1)) {
      expect(r.startsWith(`Q${q.quoteNumber},Example Robotics LLC,`)).toBe(true);
      expect(r.endsWith(`,${memo}`)).toBe(true);
      const [, , invoiceDate, dueDate] = r.split(",");
      expect(invoiceDate).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
      const [m, d, y] = (invoiceDate ?? "").split("/").map(Number);
      const due = new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, (d ?? 1) + 15));
      const mm = String(due.getUTCMonth() + 1).padStart(2, "0");
      const dd = String(due.getUTCDate()).padStart(2, "0");
      expect(dueDate).toBe(`${mm}/${dd}/${due.getUTCFullYear()}`);
    }
    expect(rows[1]).toContain(`,${dollars(brk50.totalCents)},`);
    expect(rows[2]).toContain(`,${dollars(spc100.totalCents)},`);

    // Nothing recorded: the quote can still be sent through the API later.
    const after = await json<QuoteQuickBooksDto>(
      api(t.path(`/quotes/${q.id}/quickbooks`), { as: t.userId }),
    );
    expect(after.invoice).toBeNull();
  });

  it("is per shop", async () => {
    const { t, one } = await setup();
    const q = await quoteWith(t, [{ partNumber: "BRK-1001", inputs: one([50]) }]);
    await win(t, q.id);
    const other = await setupTenant();
    const res = await api(t.path(`/quotes/${q.id}/quickbooks.csv`), {
      method: "POST",
      as: other.userId,
      json: { choices: [], dueDays: 30 },
    });
    expect(res.status).toBe(404);
    const own = await api(other.path(`/quotes/${q.id}/quickbooks.csv`), {
      method: "POST",
      as: other.userId,
      json: { choices: [], dueDays: 30 },
    });
    expect(own.status).toBe(404);
  });
});

describe("Won quote as a QuickBooks Desktop IIF file", () => {
  const iif = (t: Tenant, quoteId: string, body: unknown, as = t.userId) =>
    api(t.path(`/quotes/${quoteId}/quickbooks.iif`), { method: "POST", as, json: body });

  it("downloads a balanced IIF invoice in the shop's names, for any member, and records nothing", async () => {
    const { t, one } = await setup();
    const q = await quoteWith(t, [
      { partNumber: "BRK-1001", inputs: one([50]) },
      { partNumber: "SPC-220", inputs: one([10, 100]) },
    ]);
    const [brk, spc] = q.lines;
    const spc100 = spc?.breaks?.find((b) => b.quantity === 100);
    const brk50 = brk?.breaks?.[0];
    if (!brk || !spc || !spc100 || !brk50) throw new Error("lines not priced");

    expect((await iif(t, q.id, { choices: [], dueDays: 30 })).status).toBe(409);
    await win(t, q.id);
    const unpicked = await iif(t, q.id, { choices: [], dueDays: 30 });
    expect(unpicked.status).toBe(400);
    expect(await unpicked.text()).toContain("SPC-220");
    // Longer than QuickBooks Desktop keeps: refused by the schema, never cut short.
    expect(
      (
        await iif(t, q.id, {
          choices: [{ lineId: spc.id, quantity: 100 }],
          dueDays: 30,
          customerName: "C".repeat(42),
        })
      ).status,
    ).toBe(400);

    const viewer = await addMember(t.orgId, "viewer");
    const res = await iif(
      t,
      q.id,
      {
        choices: [{ lineId: spc.id, quantity: 100 }],
        dueDays: 15,
        customerName: "Example Robotics",
        incomeAccount: "Sales:Machining",
        terms: "Net 15",
      },
      viewer,
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Disposition")).toContain(
      `invoice-Q${q.quoteNumber}-quickbooks-desktop.iif`,
    );
    const rows = (await res.text())
      .trimEnd()
      .split("\r\n")
      .map((r) => r.split("\t"));
    expect(rows.map((r) => r[0])).toEqual([
      "!TRNS",
      "!SPL",
      "!ENDTRNS",
      "TRNS",
      "SPL",
      "SPL",
      "ENDTRNS",
    ]);
    const dollars = (c: number) => (c / 100).toFixed(2);
    expect(rows[3]?.[5]).toBe("Example Robotics");
    expect(rows[3]?.[6]).toBe(dollars(brk50.totalCents + spc100.totalCents));
    expect(rows[3]?.[8]).toBe(
      `Your PO PO-7781. Work order 1001. Per our quote Q-${q.quoteNumber}.`,
    );
    expect(rows[4]?.slice(4, 13)).toEqual([
      "Sales:Machining",
      "Example Robotics",
      `-${dollars(brk50.totalCents)}`,
      `Q${q.quoteNumber}`,
      "BRK-1001 Rev B, Motor bracket",
      "N",
      "-50",
      dollars(brk50.unitPriceCents),
      "Machined parts",
    ]);
    expect(rows[5]?.[10]).toBe("-100");
    // The terms go on the TRNS row by the due date, as the shop's Terms list names them.
    expect(rows[0]?.slice(11, 13)).toEqual(["DUEDATE", "TERMS"]);
    expect(rows[3]?.[12]).toBe("Net 15");
    // No bill-to saved for this customer: the address columns stay blank.
    expect(rows[3]?.slice(13)).toEqual(["", "", "", "", ""]);
    expect(rows[3]).toHaveLength(rows[0]?.length ?? 0);

    const after = await json<QuoteQuickBooksDto>(
      api(t.path(`/quotes/${q.id}/quickbooks`), { as: t.userId }),
    );
    expect(after.invoice).toBeNull();
  });

  it("is per shop", async () => {
    const { t, one } = await setup();
    const q = await quoteWith(t, [{ partNumber: "BRK-1001", inputs: one([50]) }]);
    await win(t, q.id);
    const other = await setupTenant();
    expect((await iif(other, q.id, { choices: [], dueDays: 30 })).status).toBe(404);
  });

  it("writes the customer's saved bill-to under the company in ADDR1 to ADDR5", async () => {
    const { t, one } = await setup();
    const q = await quoteWith(t, [{ partNumber: "BRK-1001", inputs: one([50]) }]);
    await win(t, q.id);
    await saveBillTo(t, q.id, "12 Mill Road\nSpringfield, OH 45501");
    const res = await iif(t, q.id, { choices: [], dueDays: 30 });
    expect(res.status).toBe(200);
    const rows = (await res.text())
      .trimEnd()
      .split("\r\n")
      .map((r) => r.split("\t"));
    expect(rows[0]?.slice(13)).toEqual(["ADDR1", "ADDR2", "ADDR3", "ADDR4", "ADDR5"]);
    expect(rows[3]?.slice(13)).toEqual([
      "Example Robotics LLC",
      "12 Mill Road",
      "Springfield, OH 45501",
      "",
      "",
    ]);
  });

  it("refuses terms longer than QuickBooks Desktop keeps", async () => {
    const { t, one } = await setup();
    const q = await quoteWith(t, [{ partNumber: "BRK-1001", inputs: one([50]) }]);
    await win(t, q.id);
    const res = await iif(t, q.id, { choices: [], dueDays: 30, terms: "T".repeat(32) });
    expect(res.status).toBe(400);
  });
});

describe('a partial shipment\'s invoice (docs/QUICKBOOKS.md, "Billing a partial shipment")', () => {
  const file = (t: Tenant, quoteId: string, kind: "csv" | "iif", body: unknown) =>
    api(t.path(`/quotes/${quoteId}/quickbooks.${kind}`), {
      method: "POST",
      as: t.userId,
      json: body,
    });

  it("bills the pieces shipped at the ordered price, numbered by shipment, in both files", async () => {
    const { t, one } = await setup();
    const q = await quoteWith(t, [{ partNumber: "SPC-220", inputs: one([10, 100]) }]);
    const spc = q.lines[0];
    const b100 = spc?.breaks?.find((b) => b.quantity === 100);
    if (!spc || !b100) throw new Error("line not priced");
    await win(t, q.id);
    const choices = [{ lineId: spc.id, quantity: 100, shipped: 60 }];

    // A partial shipment needs its number, so two shipments never share an invoice.
    const unnumbered = await file(t, q.id, "csv", { choices, dueDays: 30 });
    expect(unnumbered.status).toBe(400);
    expect(await unnumbered.text()).toContain("Number this shipment");
    expect((await file(t, q.id, "csv", { choices, dueDays: 30, shipment: 0 })).status).toBe(400);
    const over = await file(t, q.id, "csv", {
      choices: [{ lineId: spc.id, quantity: 100, shipped: 120 }],
      dueDays: 30,
      shipment: 1,
    });
    expect(over.status).toBe(400);
    expect(await over.text()).toContain("more than the 100 ordered");

    const res = await file(t, q.id, "csv", { choices, dueDays: 30, shipment: 1 });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Disposition")).toContain(
      `invoice-Q${q.quoteNumber}-S1-quickbooks.csv`,
    );
    const row =
      (await res.text())
        .replace(/^\uFEFF/, "")
        .trim()
        .split("\r\n")[1] ?? "";
    const dollars = (c: number) => (c / 100).toFixed(2);
    expect(row.startsWith(`Q${q.quoteNumber}-S1,`)).toBe(true);
    expect(row).toContain("(60 of 100 ordered)");
    expect(row).toContain(
      `,60,${dollars(b100.unitPriceCents)},${dollars(b100.unitPriceCents * 60)},`,
    );
    expect(row).toContain("Shipment 1.");

    // The rest ships: its own number, the same price each.
    const rest = await file(t, q.id, "iif", {
      choices: [{ lineId: spc.id, quantity: 100, shipped: 40 }],
      dueDays: 30,
      shipment: 2,
    });
    expect(rest.status).toBe(200);
    expect(rest.headers.get("Content-Disposition")).toContain(`invoice-Q${q.quoteNumber}-S2-`);
    const iif = new TextDecoder("windows-1252").decode(await rest.arrayBuffer());
    expect(iif).toContain(`Q${q.quoteNumber}-S2`);
    expect(iif).toContain("(40 of 100 ordered)");
    expect(iif).toContain(dollars(b100.unitPriceCents * 40));
  });

  it("is refused by the connected send, which bills the whole order once", async () => {
    const { t, one } = await setup();
    await connect(t);
    const q = await quoteWith(t, [{ partNumber: "BRK-1001", inputs: one([50]) }]);
    const brk = q.lines[0];
    if (!brk) throw new Error("line missing");
    await win(t, q.id);
    const partial = await send(t, q.id, [{ lineId: brk.id, quantity: 50, shipped: 20 }]);
    expect(partial.status).toBe(409);
    expect(await partial.text()).toContain("import file");
    const info = await json<QuoteQuickBooksDto>(
      api(t.path(`/quotes/${q.id}/quickbooks`), { as: t.userId }),
    );
    expect(info.invoice).toBeNull();
    // Every piece shipping is the whole order: the send goes through.
    const whole = await send(t, q.id, [{ lineId: brk.id, quantity: 50, shipped: 50 }]);
    expect(whole.status).toBe(200);
  });
});

describe("the saved bill-to on the QuickBooks Online invoice", () => {
  it("sends it as BillAddr, the company on the first line, and a 5-line address alone", async () => {
    const { t, one } = await setup();
    const q = await quoteWith(t, [{ partNumber: "BRK-1001", inputs: one([50]) }]);
    await win(t, q.id);
    await connect(t);
    await saveBillTo(t, q.id, "Accounts Payable\n12 Mill Road\nSpringfield, OH 45501");
    const sent = await json<QuoteQuickBooksDto>(send(t, q.id));
    const books = await booksOf(t);
    const invoice = [...books.invoices.values()].find(
      (i) => i.docNumber === sent.invoice?.docNumber,
    );
    expect(invoice?.billAddr).toEqual([
      "Example Robotics LLC",
      "Accounts Payable",
      "12 Mill Road",
      "Springfield, OH 45501",
    ]);

    // A full five lines leaves no room for the company: the address goes alone, never cut.
    const q2 = await quoteWith(t, [{ partNumber: "BRK-2002", inputs: one([10]) }]);
    await win(t, q2.id);
    await saveBillTo(
      t,
      q2.id,
      "Attn: AP\nBuilding 3\n12 Mill Road\nSuite 400\nSpringfield, OH 45501",
    );
    const sent2 = await json<QuoteQuickBooksDto>(send(t, q2.id));
    const invoice2 = [...books.invoices.values()].find(
      (i) => i.docNumber === sent2.invoice?.docNumber,
    );
    expect(invoice2?.billAddr).toEqual([
      "Attn: AP",
      "Building 3",
      "12 Mill Road",
      "Suite 400",
      "Springfield, OH 45501",
    ]);
  });

  it("shows the card the same lines before the send, and none when no address is saved", async () => {
    const { t, one } = await setup();
    const q = await quoteWith(t, [{ partNumber: "BRK-1001", inputs: one([50]) }]);
    await win(t, q.id);
    const card = () =>
      json<QuoteQuickBooksDto>(api(t.path(`/quotes/${q.id}/quickbooks`), { as: t.userId }));
    expect((await card()).billTo).toEqual([]);

    await saveBillTo(t, q.id, "Accounts Payable\n12 Mill Road\nSpringfield, OH 45501");
    const before = (await card()).billTo;
    expect(before).toEqual([
      "Example Robotics LLC",
      "Accounts Payable",
      "12 Mill Road",
      "Springfield, OH 45501",
    ]);
    // What the card promised is what the invoice got.
    await connect(t);
    const sent = await json<QuoteQuickBooksDto>(send(t, q.id));
    const invoice = [...(await booksOf(t)).invoices.values()].find(
      (i) => i.docNumber === sent.invoice?.docNumber,
    );
    expect(invoice?.billAddr).toEqual(before);
  });
});

describe("the saved ship-to on the QuickBooks Online invoice", () => {
  it("sends it as ShipAddr under the company, and ships to the bill-to when none is saved", async () => {
    const { t, one } = await setup();
    const q = await quoteWith(t, [{ partNumber: "BRK-1001", inputs: one([50]) }]);
    await win(t, q.id);
    await connect(t);
    await json(
      api(t.path(`/quotes/${q.id}/customer-address`), {
        method: "PUT",
        as: t.userId,
        json: {
          billTo: "12 Mill Road\nSpringfield, OH 45501",
          shipTo: "Dock 3, 40 Canal Rd\nSpringfield, OH 45502",
        },
      }),
    );
    const sent = await json<QuoteQuickBooksDto>(send(t, q.id));
    const books = await booksOf(t);
    const invoice = [...books.invoices.values()].find(
      (i) => i.docNumber === sent.invoice?.docNumber,
    );
    expect(invoice?.billAddr).toEqual([
      "Example Robotics LLC",
      "12 Mill Road",
      "Springfield, OH 45501",
    ]);
    expect(invoice?.shipAddr).toEqual([
      "Example Robotics LLC",
      "Dock 3, 40 Canal Rd",
      "Springfield, OH 45502",
    ]);

    // The ship-to cleared: the parts go to the bill-to, as the packing slip says.
    const q2 = await quoteWith(t, [{ partNumber: "BRK-2002", inputs: one([10]) }]);
    await win(t, q2.id);
    await saveBillTo(t, q2.id, "12 Mill Road\nSpringfield, OH 45501");
    const sent2 = await json<QuoteQuickBooksDto>(send(t, q2.id));
    const invoice2 = [...books.invoices.values()].find(
      (i) => i.docNumber === sent2.invoice?.docNumber,
    );
    expect(invoice2?.shipAddr).toEqual(invoice2?.billAddr);
  });
});
