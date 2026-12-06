// A customer's payment terms (services/customer-terms.ts, shared/customer-terms.ts): saved from the
// Customers page, listed and exported there, and used by every QuickBooks invoice to that customer:
// the single quote card's default due days and Desktop terms, and in a batch file each invoice's
// due date and TERMS, while customers with nothing saved keep the card's. Estimators save, viewers
// read; a customer the shop never quoted is a 404; never across shops.
import type { InvoiceBatchDto, QuoteDetailDto, QuoteQuickBooksDto } from "@shared/api";
import type { CostInputs } from "@shared/costing";
import type { CustomerTermsDto } from "@shared/customer-terms";
import type { CustomersDto } from "@shared/customers";
import { describe, expect, it } from "vitest";
import { addMember, api, json, seedRateCard, setupTenant } from "./helpers";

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
      json: { partNumber: "BRK-1001", revision: "B", description: "Bracket", inputs },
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
  const a = await wonQuote(t, "Example Robotics LLC", inputs);
  const b = await wonQuote(t, "Northwind Fab", inputs);
  return { t, a, b, inputs };
}

const saveTerms = (t: Tenant, body: { company: string; terms: string }, as = t.userId) =>
  api(t.path("/customers/terms"), { method: "PUT", as, json: body });
const customers = (t: Tenant, as = t.userId) =>
  json<CustomersDto>(api(t.path("/customers"), { as }));

/** "MM/DD/YYYY" + n days, as the import files write dates. */
function plusDays(us: string, n: number): string {
  const [m, d, y] = us.split("/").map(Number);
  const t = new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1) + n * 86_400_000);
  return `${String(t.getUTCMonth() + 1).padStart(2, "0")}/${String(t.getUTCDate()).padStart(2, "0")}/${t.getUTCFullYear()}`;
}

describe("customer payment terms", () => {
  it("saves terms from the Customers page under any spelling, lists and exports them, blank forgets", async () => {
    const { t } = await shop();
    const saved = await json<CustomerTermsDto>(
      saveTerms(t, { company: "  example robotics   llc ", terms: "  Net\t45 " }),
    );
    expect(saved).toMatchObject({ company: "Example Robotics LLC", terms: "Net 45", dueDays: 45 });
    const list = await customers(t);
    const key = list.customers.find((c) => c.company === "Example Robotics LLC")?.key ?? "";
    expect(list.paymentTerms).toEqual({ [key]: "Net 45" });

    const csv = await (await api(t.path("/customers/customers.csv"), { as: t.userId })).text();
    const lines = csv
      .replace(/^\uFEFF/, "")
      .trim()
      .split("\r\n");
    expect(lines[0]?.endsWith(",Ship to,Payment terms,Merged from")).toBe(true);
    expect(lines.find((l) => l.startsWith("Example Robotics LLC,"))?.endsWith(",Net 45,")).toBe(
      true,
    );
    expect(lines.find((l) => l.startsWith("Northwind Fab,"))?.endsWith(",,")).toBe(true);

    // Terms naming no days are kept as written; their due days are null.
    expect(
      await json<CustomerTermsDto>(
        saveTerms(t, { company: "Northwind Fab", terms: "2% 10th Prox" }),
      ),
    ).toMatchObject({ terms: "2% 10th Prox", dueDays: null });

    const gone = await json<CustomerTermsDto>(
      saveTerms(t, { company: "Example Robotics LLC", terms: "  " }),
    );
    expect(gone).toMatchObject({ terms: null, dueDays: null, updatedAt: null });
    expect(Object.values((await customers(t)).paymentTerms)).toEqual(["2% 10th Prox"]);
  });

  it("refuses terms QuickBooks cannot name, a customer never quoted, viewers and other shops", async () => {
    const { t } = await shop();
    expect((await saveTerms(t, { company: "Northwind Fab", terms: "x".repeat(32) })).status).toBe(
      400,
    );
    expect((await saveTerms(t, { company: "Never Quoted Co", terms: "Net 30" })).status).toBe(404);
    const viewer = await addMember(t.orgId, "viewer");
    expect((await saveTerms(t, { company: "Northwind Fab", terms: "Net 30" }, viewer)).status).toBe(
      403,
    );
    const other = await setupTenant();
    expect((await saveTerms(other, { company: "Northwind Fab", terms: "Net 30" })).status).toBe(
      404,
    );
    expect(
      (
        await api(t.path("/customers/terms"), {
          method: "PUT",
          as: other.userId,
          json: { company: "Northwind Fab", terms: "Net 30" },
        })
      ).status,
    ).toBe(404);
  });

  it("makes the saved terms the single quote card's due days and Desktop terms", async () => {
    const { t, a, b } = await shop();
    const card = (id: string) =>
      json<QuoteQuickBooksDto>(api(t.path(`/quotes/${id}/quickbooks`), { as: t.userId }));
    expect(await card(a.id)).toMatchObject({ defaultDueDays: 30, customerTerms: null });
    await json(saveTerms(t, { company: "Example Robotics LLC", terms: "Net 60" }));
    await json(saveTerms(t, { company: "Northwind Fab", terms: "Due on receipt" }));
    expect(await card(a.id)).toMatchObject({ defaultDueDays: 60, customerTerms: "Net 60" });
    expect(await card(b.id)).toMatchObject({ defaultDueDays: 0, customerTerms: "Due on receipt" });
    // Terms naming no days keep the shop's default.
    await json(saveTerms(t, { company: "Northwind Fab", terms: "2% 10th Prox" }));
    expect(await card(b.id)).toMatchObject({ defaultDueDays: 30, customerTerms: "2% 10th Prox" });
  });

  it("gives each customer in a batch file its own saved terms, the card's for the rest", async () => {
    const { t, a, b } = await shop();
    await json(saveTerms(t, { company: "Example Robotics LLC", terms: "Net 45" }));
    const listed = await json<InvoiceBatchDto>(
      api(t.path("/quotes/invoice-batch"), { as: t.userId }),
    );
    expect(
      Object.fromEntries(listed.items.map((i) => [i.customerCompany, i.paymentTerms])),
    ).toEqual({ "Example Robotics LLC": "Net 45", "Northwind Fab": null });

    // Online CSV: Example Robotics is due in 45 days, Northwind at the card's 15.
    const csv = await (
      await api(t.path("/quotes/quickbooks-batch.csv"), {
        method: "POST",
        as: t.userId,
        json: { quoteIds: [a.id, b.id], dueDays: 15 },
      })
    ).text();
    const rows = csv
      .replace(/^\uFEFF/, "")
      .trim()
      .split("\r\n")
      .map((r) => r.split(","));
    const head = rows[0] ?? [];
    const at = (r: string[], name: string) => r[head.indexOf(name)] ?? "";
    expect(rows.slice(1).map((r) => [at(r, "Customer"), at(r, "Due Date")])).toEqual([
      ["Example Robotics LLC", plusDays(at(rows[1] ?? [], "Invoice Date"), 45)],
      ["Northwind Fab", plusDays(at(rows[2] ?? [], "Invoice Date"), 15)],
    ]);

    // Desktop IIF: the saved terms name Example Robotics' TERMS; Northwind takes the card's.
    const iif = (
      await (
        await api(t.path("/quotes/quickbooks-batch.iif"), {
          method: "POST",
          as: t.userId,
          json: { quoteIds: [a.id, b.id], dueDays: 15, terms: "Net 15" },
        })
      ).text()
    )
      .trimEnd()
      .split("\r\n")
      .map((r) => r.split("\t"));
    const trnsHead = iif.find((r) => r[0] === "!TRNS") ?? [];
    const trns = iif.filter((r) => r[0] === "TRNS");
    const col = (name: string) => trnsHead.indexOf(name);
    expect(
      trns.map((r) => [
        r[col("NAME")],
        r[col("TERMS")],
        r[col("DUEDATE")] ===
          plusDays(r[col("DATE")] ?? "", r[col("TERMS")] === "Net 45" ? 45 : 15),
      ]),
    ).toEqual([
      ["Example Robotics LLC", "Net 45", true],
      ["Northwind Fab", "Net 15", true],
    ]);
  });

  it("gives a spelling merged into another customer that customer's terms, and saves under it", async () => {
    const { t, a, inputs } = await shop();
    const alias = await wonQuote(t, "Example Robotics", inputs);
    const card = (id: string) =>
      json<QuoteQuickBooksDto>(api(t.path(`/quotes/${id}/quickbooks`), { as: t.userId }));
    const merge = (body: { from: string; into?: string }, method: "POST" | "DELETE") =>
      json<CustomersDto>(api(t.path("/customers/merge"), { method, as: t.userId, json: body }));

    await json(saveTerms(t, { company: "Example Robotics LLC", terms: "Net 60" }));
    expect(await card(alias.id)).toMatchObject({ customerTerms: null });
    await merge({ from: "Example Robotics", into: "Example Robotics LLC" }, "POST");
    expect(await card(alias.id)).toMatchObject({ defaultDueDays: 60, customerTerms: "Net 60" });
    const batch = await json<InvoiceBatchDto>(
      api(t.path("/quotes/invoice-batch"), { as: t.userId }),
    );
    expect(batch.items.find((i) => i.quoteId === alias.id)?.paymentTerms).toBe("Net 60");

    // Saving under the merged spelling changes the customer's own terms, so both quotes follow.
    await json(saveTerms(t, { company: "Example Robotics", terms: "Net 45" }));
    expect(await card(a.id)).toMatchObject({ customerTerms: "Net 45" });
    expect(Object.values((await customers(t)).paymentTerms)).toEqual(["Net 45"]);

    // Undone, the spelling has no terms of its own again.
    await merge({ from: "Example Robotics" }, "DELETE");
    expect(await card(alias.id)).toMatchObject({ customerTerms: null });
  });
});
